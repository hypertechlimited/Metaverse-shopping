# M9 Execution Plan — Label Atlas & Catalog v2

Status: **binding plan** (pre-implementation). Design input: `docs/RETAIL-DESIGN.md` §1.3 (front-label decals, chosen option 1) and §5 (inspired-by packaging constraint + M9 pipeline sketch).
Sequencing: after M8 (the reticle/tap-inspect pick path rides the same facing proxies the labels decorate); closes the merchandising trilogy M6 → M7 → M9.

## 1. Goal

Give the 17 SKUs real packaging faces: one 2048² procedural label atlas, one merged decal mesh
draped over every hero facing's front plane (+1 draw call total), a gloss band baked into the
atlas so printed faces catch light, 96² UI thumbnails drawn by the **same** painter (3D↔UI
parity by construction), and a catalog v2 price refresh from researched Nepali retail sources
with the four pinned anchors preserved. Zero runtime network fetches, zero payload growth
(atlas is canvas-drawn), zero render-loop allocation.

## 2. Research findings (2026-11-28, web pass)

- **Sugar 1 kg:** nubrimart.com Kathmandu daily grocery list shows sugar ≈ **Rs 94/kg** — the
  catalog's ₹95 is confirmed within ₹1. Keep.
- **Mustard oil:** Kathmandu Post (2026-09-13) / Nepal Retail Traders Association reporting
  puts refined mustard oil in a volatile **Rs 410–460/L** band after supply disruption. The
  catalog's ₹280/1L is materially stale → re-anchor 1L ≈ ₹380, 2L ≈ ₹740 (2L keeps a small
  per-liter discount vs the band midpoint).
- **Musuro dal 1 kg:** kiranaghar.com.np Rs 138, aafnaipasal.com Rs 148 (regular grades),
  deutiorganic Rs 230 (organic premium). Catalog's ₹190 sits above every regular-grade
  listing → re-anchor 1kg ≈ ₹165, 2kg ≈ ₹320 (2kg keeps the current ~5.5% bulk discount).
- **Jeera masino rice 25 kg:** Kathmandu Post market listing band **Rs 2,500–2,700/25kg**
  (premium grain). Our Marsyangdi 5 kg ₹310 anchor is plausible for a medium-grain local
  brand (₹310 × 5 ≈ ₹1,550/25kg equivalent — medium grade, correctly below the jeera-masino
  premium band). Anchor stays; the 25 kg variant ₹1,450 stays below the premium band.
- **Ethnic/diaspora SKUs** (gundruk, sukuti, masyaura, gungdi ghee) have no standardized
  retail listings; the documented rule (RETAIL-DESIGN §5) stays: plausible and anchored,
  not scraped live. Prices unchanged.
- **Packaging-legal rule re-confirmed:** inspired-by color language + Devanagari lettering
  only; no trademark logos, no exact brand artwork; real brand names as *text* remain
  nominative use.

## 3. Current-state audit (code facts)

- `world/products.js` builds **one vertex-colored merged mesh per zone** for hero facings
  (4 draw calls) plus one `InstancedMesh` per shape class for extra facings; proxies carry
  `userData.product`. Hero facing center = `(x + hero[0], baseY, front + hero[1])` with
  `hero = facingSlots(shape, plan)[0]`; slots step toward −z, rack zones front at
  `RACK_FRONT_Z`.
- Shape front faces differ in size **and orientation**: pouch 0.3 × 0.36 (+z face), box
  0.26 × 0.18 (+z), bottle Ø0.18 (curved), sack/pot/bundle cylinders (curved), **bar lies
  flat** — its readable face is the top (+y), so the decal must be orientation-aware.
- `setStock()` counts instances and marks zones dirty on 0-crossing; `rebuildZone()` merges
  the zone mesh. **Both paths mutate hero geometry — the decal bucket must rebuild in both.**
- `world/shelfTags.js` is the atlas precedent: one 2048² canvas → texture (SRGBColorSpace,
  anisotropy ≤ 8, mipmaps), merged UV-region quads, `loadDevanagariFont().then(redraw)`,
  `restyle(tokens)`, explicit dispose.
- `world/art.js` provides `makeArt`, `makeTexture`, `loadDevanagariFont` (vendored
  same-origin woff2) — all reused, nothing new at the IO layer.
- `world/thumbs.js` holds the `THUMBS` spec table (shape/body/accent per art key) +
  `drawThumb` painter; `main.js imageFor()` renders 96²→dataURL for drawer/inspector/bill.
- `ui/landing.js` deal chips derive from `sku.variants[0].price` — no hardcoded prices to
  fix in the UI.
- `tests/unit/catalog.test.js` hardcodes every variant price (parity target = CATALOG.md);
  `tests/golden/perf.spec.js` pins `DRAW_CALL_BUDGET = 88` (GUIDELINES.md line 40).

## 4. Design decisions (hardened)

**D1 — One merged decal mesh for all hero facings** (not per-zone): a single
`PlaneGeometry`-merged mesh with per-quad UV regions from the atlas → exactly **+1 draw
call** regardless of zone/style. Budget raised **88 → 90 doc-first** (this commit);
measured expectation: traditional 84, modern 85, supermart 89 — all ≤ 90.

**D2 — Atlas 2048², 8×8 grid of 256² cells, deterministic painter.** Every canvas op
derives from a seeded `mulberry32` PRNG whose seed is a stable hash of the art key —
no `Math.random()`, so the atlas is byte-identical across loads (AC). SRGBColorSpace,
mipmaps on, anisotropy ≤ 8, `RepeatWrapping` — same rules as every repo canvas texture.

**D3 — Decal placement:** thin quad ~3 mm in front of the facing's front plane, ~95% of
the front-face size, plus `polygonOffset` on the decal material as belt-and-braces against
z-fighting. Orientation-aware: pouch/box face +z; bar faces +y (top); cylinders keep their
curved vertex-colored body and get the label as a flat card hovering at the front — read
as a hang-tag / wrap band, the correct pasal idiom for sack/pot/bottle goods.

**D4 — `drawLabel(ctx, rect, sku, options)` painter per art key:** label card background
derived from `THUMBS[art].body`, accent band from `accent`, one hand-built motif per art
key (noodle waves, tea hills, ghee pot, rice sheaf, salt diamond, sugar crystals, dal dots,
turmeric swirl, chili flame, masyaura bundle, gundruk leaf, sukuti strips, oil drop,
chiura flakes, soap bubble, candle flame, matches spark), short Devanagari display text
(`nameNp`), variant weight label, and a **baked gloss band** (RETAIL-DESIGN §1.3 option 3)
— light response is free with the same texture.

**D5 — Thumbnails from the same painter:** `imageFor` renders `drawLabel` at 96² into the
existing dataURL cache. `THUMBS` stays the shape/body/accent spec source; the old
`drawThumb` falls out of the hot path. Parity AC: unit test asserts both paths call the
same painter with the same spec (pure-function contract; node env has no canvas).

**D6 — Catalog v2 refresh:** only the two stale staples move — `musuro-dal-1kg`
190 → **165** (2kg 370 → **320**), `toriko-tel-1l` 280 → **380** (2L 540 → **740**).
The four pinned anchors (waiwai ₹95, ilam tea ₹180, gungdi ghee ₹420, Marsyangdi ₹310)
stay; salt ₹25, sugar ₹95, and all ethnic SKUs stay. `docs/CATALOG.md` gains a v2 section
with sources + dates and the volatility note for mustard oil; `tests/unit/catalog.test.js`
hardcodes update in the **same PR** (doc-change-first parity rule).

## 5. Budgets

| Item | Before | After |
|---|---|---|
| Draw-call budget (`perf.spec.js` / GUIDELINES.md) | ≤ 88 | **≤ 90** (doc-first, this commit) |
| Measured: traditional / modern / supermart | 83 / 84 / 88 | 84 / 85 / 89 (verify in T7) |
| Payload | ≤ 5 MB | unchanged (atlas is procedural canvas) |
| Render-loop allocation | zero | zero (atlas drawn once at boot + font redraw) |

## 6. Execution steps

1. **T1 — Docs first (this commit):** this plan; GUIDELINES.md budget row 88 → 90 with M9
   rationale; `perf.spec.js DRAW_CALL_BUDGET = 90`; CATALOG.md v2 price section with
   cited sources.
2. **T2 — `src/world/labels.js`:** `LABEL_ATLAS` constants (2048², cell 256, 8×8),
   `labelCellRect(index)`, mulberry32 + art-key hash, 17 motif painters, `drawLabel`,
   `buildLabelAtlas(renderer)` → texture (makeTexture reuse) + font-load redraw.
3. **T3 — `world/products.js` integration:** merged decal mesh over hero facings, decal
   rebuild hooked into `rebuildZone` and the `setStock` 0-crossing path, dispose path.
   Labels stay style-independent (fixture restyle does not touch packaging).
4. **T4 — `main.js imageFor`:** switch to 96² `drawLabel` thumbs (same dataURL cache
   pattern); drawer/inspector/bill verified visually.
5. **T5 — Catalog v2:** `commerce/catalog.js` dal + oil prices; `tests/unit/catalog.test.js`
   hardcodes; CATALOG.md already updated in T1.
6. **T6 — `tests/unit/labels.test.js`:** cell-rect math, UV mapping bounds, seeded-RNG
   determinism, all-17-art-key coverage, thumb/atlas painter parity contract.
7. **T7 — Gates:** `tsc --noEmit --checkJs` → `vitest run` → full Playwright suite
   (perf: traditional ≤ 90; merchandising/interaction/resilience regressions from decal
   geometry).
8. **T8 — New golden + vision review:** close-up shelf screenshot (Back Rack or Counter
   pose) asserting decal visibility; vision review: packaging faces legible, light-correct,
   no AI-slop lettering.
9. **T9 — As-built:** this doc §10; TASKS.md M9 → done with measured numbers; local
   commits; **ask before push** (AGENTS.md).

## 7. Risks & mitigations

- **Z-fighting decal vs facing front:** 3 mm offset + `polygonOffset` + depthWrite tuned;
  golden close-up proves it visually.
- **Font-load race:** atlas redraws on `loadDevanagariFont().then(...)` exactly like
  `shelfTags.js`; first frame shows Latin fallback, not broken glyphs.
- **Bar-shape flat front:** orientation-aware quad placement (D3) — the bar's readable
  face is +y; unit test pins the orientation table.
- **Determinism drift:** no `Math.random()` in the painter; unit test asserts two builds
  produce identical spec outputs from the same seed input.
- **Stock-empty rebuild:** decal bucket rebuilds in both `rebuildZone` and the `setStock`
  0-crossing path — covered by a focused unit test on the products module's pure parts.
- **Budget miss:** if a style measures > 90, the raise is revisited doc-first — never a
  silent bump.

## 8. Acceptance criteria (supersedes the M9 summary in TASKS.md)

1. Label atlas deterministic (seeded PRNG, no `Math.random`), SRGBColorSpace, anisotropy
   ≤ 8, +≤ 2 draw calls (built as +1); no runtime network fetches.
2. Thumbnails and 3D front faces render from the same painter — parity unit test green.
3. Catalog v2 table committed with sources cited; pricing unit tests updated in the same PR;
   four pinned anchors unchanged.
4. Draw-call budget raised doc-first to ≤ 90; measured traditional/modern/supermart ≤ 90.
5. Golden: close-up shelf screenshot — packaging faces legible, light-correct, vision
   review passed.
6. Zero render-loop allocation; stock-emptied facings lose their decal (stock truth).

## 9. As-built (2026-11-28, T1–T9 complete)

- **`world/labels.js` (T2):** `LABELS` constants (2048² atlas, 256² cells, 8×8, thumb 96,
  uvInset 2 px, decal offset 3 mm, frontScale 0.95); `labelCellRect` / `labelUvRect` pure
  grid + flipY uv math with inset; `hashSeed` (FNV-1a) → `mulberry32` seeded PRNG — no
  `Math.random` anywhere; `LABEL_MOTIFS` — 17 hand-built motif painters keyed by art key;
  `drawLabelCell(ctx, rect, sku, rng)` paints card (body→paper mix 0.72) → accent band →
  motif → Devanagari `nameNp` → baked gloss band → weight label; `drawLabelAtlas` draws all
  17 cells in catalog order; `buildLabelAtlas(renderer?)` → `makeTexture` (SRGB,
  anisotropy ≤ 8, ClampToEdge) with a font-load redraw and a no-DOM fail-soft path for
  node-env unit tests.
- **`world/products.js` (T3):** `buildProducts(scene, renderer?)` adds ONE merged decal
  mesh (`product-labels`, MeshStandardMaterial map = atlas, transparent, polygonOffset −1,
  castShadow off) — exactly +1 draw call. `decalQuad` per placement reads
  `LABEL_PLACEMENTS[shape]` (orientation table: pouch/box face +z, bar faces +y via
  rotateX(−π/2), sack/pot/bottle/bundle get proud front cards); UV sub-rects per SKU cell.
  Decal rebuild hooked into `rebuildZone`'s callers: `setStock` calls `rebuildDecals()`
  when any zone went dirty (0-crossing truth), plus once at build. All-empty case hides
  the mesh instead of merging zero geometries. Fixed a latent pre-existing bug the new
  test exposed: `rebuildZone` crashed on `mergeGeometries([])` when an entire zone sold
  out — now builds an empty `BufferGeometry`. Dispose covers mesh/material/texture.
- **`main.js imageFor` (T4):** keyed by skuId now (drawer + inspector call sites updated);
  renders `drawLabelCell` at 96² through the same dataURL cache — 3D↔UI parity by
  construction. `world/thumbs.js` reduced to the `THUMBS` spec table (drawThumb/finish
  painter removed — subtraction test).
- **Catalog v2 (T5):** musuro dal 1kg 190→**165** / 2kg 370→**320**; mustard oil 1L
  280→**380** / 2L 540→**740**. Four pinned anchors untouched; landing chips re-anchored
  automatically via `variants[0].price`; `catalog.test.js` hardcodes + the ₹190 → ₹165
  hover-tip assertion in `tests/golden/interaction.spec.js` updated in the same PR.
- **Tests (T6):** `tests/unit/labels.test.js` — 19 tests: atlas constants, hash/PRNG
  determinism + divergence, cell-rect tiling without overlap, uv bounds/flipY/inset,
  cell-index uniqueness, painter contract over a recording stub ctx (all 17 art keys,
  deterministic op traces, thumbnail-scale run, atlas-wide 2 × fillText per cell),
  mixHex, placement table (bar = +y, pouch dz 0.07), and products decal integration
  (merged mesh, sell-out drops 17→16 quads and restores, all-empty hides mesh).
- **Gates (T7):** `tsc --noEmit` clean; vitest **435/435** (44 files); Playwright full
  suite green across chunked runs (boot, landing, enter, architecture, labelAtlas,
  commerce, bill, merchandising, interaction, reticle, perf, polish, presence,
  resilience, fixtureStyles). `fixtureStyles.spec.js` inline budgets 88 → 90 (same
  doc-first raise). Payload unchanged (procedural atlas).
- **Golden (T8):** `tests/golden/labelAtlas.spec.js` — decal quads = 17 stocked / 16 with
  `sakkhar-1kg` sold out (mesh visible both ways, zero console errors), Back Rack
  close-up screenshots. Vision review: labels attached and legible (Devanagari readable),
  no z-fighting/floating, warm tungsten light correct; drawer thumbs zoom-checked —
  distinct label colors/motifs per product.
- **Net:** +1 draw call; measured ledger **traditional 84 / modern 85 / supermart 89**
  of budget 90 (exactly the §5 prediction). 0 payload growth, 0 render-loop allocation.

## 10. Sources (catalog v2)

- nubrimart.com — Kathmandu daily grocery list: sugar ≈ Rs 94/kg (checked 2026-11-28).
- Kathmandu Post, 2026-09-13, "Retailers' Association price bulletin" — refined mustard oil
  Rs 410–460/L band (volatile; supply-disruption reporting); jeera masino rice
  Rs 2,500–2,700/25 kg premium band.
- kiranaghar.com.np — musuro dal 1 kg Rs 138 (checked 2026-11-28).
- aafnaipasal.com — musuro dal 1 kg Rs 148 (checked 2026-11-28).
- deutiorganic.com — organic musuro 1 kg Rs 230 (premium reference only, not adopted).
