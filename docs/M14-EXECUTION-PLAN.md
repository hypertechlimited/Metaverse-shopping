# M14 Execution Plan — Night Galli: Living Neighbor Environment

Status: **binding plan** (pre-implementation). Design input: `docs/PREMIUM-PASS.md` (facades stage R2, IBL grade R5) and `docs/RETAIL-DESIGN.md` (galli as the protagonist, not a backdrop).
Sequencing: after M11 (clean milestone on `main`); first milestone to treat the **street at night** as a first-class view, not a lighting afterthought.

## 1. Goal

Add a third mood `night` — starry valley sky, moon key light, deep-indigo fog — and make the neighbor houses *live* in it: deterministic lit windows (warm tungsten vs cool TV glow), three non-shadow spill lights, a marigold string-light line along the pasal eaves, and mood-aware bloom. The Dusk preset today leaves every neighbor window a dead black hole; night is the scene's best chance at atmosphere and currently misses every cue. Zero runtime dependencies, zero network fetches, ≤ 4 added draw calls, ≤ ~6 KB source payload.

## 2. Research findings (2026-12-03 web pass)

- **Emission & bloom (Don McCurdy, 2024-04-27, donmccurdy.com/2024/04/27/emission-and-bloom):** emissive surfaces intended to bloom must carry *higher total luminance than the surrounding scene*, in open-domain [0, ∞) linear values; place a real light at the emissive location so it illuminates neighbors; keep tone mapping on from the start. Our chain (RenderPass → UnrealBloomPass → OutputPass) reads bloom pre-tone-map, so emissive intensity > 1 is exactly the sanctioned path.
- **Selective bloom (paprika3d.com selective-bloom guide):** one composer, threshold below 1, emissive materials pushed past it — ordinary lit surfaces stay below threshold and never bloom; no second composer, no layers, and the depth buffer already hides glow behind walls.
- **Night grade reference (studio-environment-lighting skill table):** night ambient is a *desaturated blue at low strength* (0.05–0.2) so shadows stay readable but not black; FogExp2 ≈ `0x1b2238` @ 0.035 separates depth planes; every practical light needs a visible source — an emissive mesh **plus** a real light just outside it.
- **Light budget (iErcann Three.js performance guide):** a shadow-casting PointLight costs ~6 extra scene renders — never use them here; Point/Spot are for local accents only, 2–4 lights per view. Spill lights must be `castShadow = false`.
- **Lit-window pattern (threejs-sims-house-builder #759):** "a house with a lamp on inside shows dark windows from the street … nothing says anyone's home" — the fix is a warm emissive on the pane, with per-house character (some rooms lit, some not, one TV flicker).
- **Cultural grounding:** Tihar bhailo string lights, diyos at thresholds, the tungsten shop bulb — all already exist as repo precedents (`culture.js` diyo flicker, `atmosphere.js` tungsten point). Night amplifies existing cultural props; no new asset class, no imported models.

## 3. Current-state audit (code facts)

- `world/theme.js` — `MOODS` holds `day` + `dusk` only; `applyMood()` swaps sky texture, PMREM env, fog, hemisphere, one directional sun (shared shadow frustum ±7). `setStyleLighting()` overlays fixture tokens on any mood.
- `world/layout.js:96` pins `@typedef MoodName 'day' | 'dusk'`; `CAMERA_PRESETS` has a `Dusk` entry with `mood: 'dusk'`; `main.js:539` and `main.js:766` call `theme.setMood(preset.mood ?? 'day')`.
- `world/art.js` — `drawSky(ctx, w, h, palette)` is fully parametric (`SKY_COLORS`, `DUSK_SKY_COLORS`); sun disc, halo, two ridge layers, streak + puff clouds. A night palette + stars + moon fits the existing painter contract.
- `world/facades.js` — 8 neighbor blocks ≥ 11.5 units out, **3 draw calls** (bodies, windows, roofs); windows merge into one dark `MeshStandardMaterial` (color `0x241409`, roughness 0.6, **no emissive**) — at night they read as dead holes.
- `world/atmosphere.js` — one tungsten interior point light (intensity 9, distance 9) + dust motes; `world/culture.js` — diyo with layered-sine flicker mutating `light.intensity` and flame material per frame (the sanctioned animated-light precedent; zero allocation in the loop).
- `engine/post.js` — bloom only on the high tier (strength 0.32 / radius 0.5 / threshold 0.82), **mood-unaware**; the low tier (CI SwiftShader, small phones) has no bloom, so night must read through emissive color alone, never through glow.
- Budgets: `tests/golden/perf.spec.js` pins `DRAW_CALL_BUDGET = 96` (ledger 91 @ DPR-1 with the hero mesh + night stage — the 96 raise was documented doc-first in upstream M12.5 but its `perf.spec.js` pin was left at 90; this milestone moves the pin); payload wire model 518 KB; `AGENTS.md` hard rules bind (layout is the single geometry truth, no comments, no render-loop allocation, dispose everything).
- **Doc drift found:** `docs/TESTING.md` §Layer 4 said "budget ≤ 80" while tests pinned 90 (now 96) — corrected inside M14 (doc-only, no behavior change).

## 4. Design decisions (binding)

- **D1 — Night sky in `art.js`:** `NIGHT_SKY_COLORS` (indigo zenith `#0d1626`, horizon `#2a3550`, ridges `#10182a`, moon core `#f2f6ff` with a tight cool halo at `glowX 0.24` — opposite the day sun) and ~140 deterministic `hash01()` stars above the ridge line, drawn inside `drawSky`'s palette contract. Sky stays one canvas → background + PMREM IBL free, **0 draw calls**.
- **D2 — `MOODS.night` in `theme.js`:** exposure 0.9, fog `0x141a2e` @ 0.03, environmentIntensity 0.38, hemisphere sky `0x31406b` / ground `0x0e0a12` @ 0.5, moon key `0xa8c0ff` @ 0.55 from `[-6, 9, -4]` reusing the existing directional + shadow frustum. Grade bounds unit-tested: exposure ∈ (0.7, 1.2], fog < 0.035, env ∈ [0.3, 0.45].
- **D3 — Lit windows in `facades.js`:** `litWindowPlan()` — pure, deterministic per (block, row, col) via `hash01` — selects ~40 % of the 48 panes; per-pane warm `0xffc36b` vs cool TV `0xbfe8ff` by hash; merged into **one** mesh with a black base color + emissive @ intensity 2.2 (selective-bloom recipe). One pane per block with hash ≈ 0 is a "TV" that flickers its emissive via the diyo layered-sine pattern in `update(t)` — material mutation precedent exists, zero loop allocation. **1 draw call.**
- **D4 — Light spill, ≤ 3 point lights, never shadow-casting:** two new non-shadow point lights (warm at North A's street wall, cool at West C) whose intensity is mood-driven: 0 in day/dusk, lit in night. As-built amendment (CI evidence): lights at intensity 0 still cost every fragment a point-light shader loop, which doubled the scene's point-light count (2 → 4) and stalled the software-rasterizer CI goldens (FPS 0.0, INP 1800 ms, four 60 s test timeouts). The spills are now `visible = false` while intensity is 0 — day/dusk keeps main's exact light loop, night entry pays a one-time program recompile (~100 ms on hardware), the same trade `props.js` already makes with its software-rasterizer transmission fallback.
- **D5 — Pasal string lights:** marigold-and-warm-bulb string along both pedi eaves — merged wire + 12 additive glow quads, **2 draw calls**, gentle sine shimmer, collapsed under `prefers-reduced-motion`.
- **D6 — Mood-aware bloom in `post.js`:** per-mood bloom params (day 0.32/0.5/0.82 · dusk 0.42/0.5/0.78 · night 0.55/0.45/0.72) via `setMoodBloom(mood)`; null-safe when the chain failed to build; low tier unchanged (no bloom, night reads by emissive alone).
- **D7 — Fixture style × night clamp:** in `applyMood`, at night the `supermart`/`modern` style overlay is clamped (sun boost skipped, exposureBoost capped at 0.02) so no style selection can turn night into day. Unit-pinned.
- **D8 — UI & typing:** `MoodName` widens to `'day' | 'dusk' | 'night'` in `layout.js` (single source; `theme.js` imports the type); `CAMERA_PRESETS` gains `Night` at `[10.5, 2.6, 10.5]` looking across the street at the north/west facades; preset bar label `रात`.

## 5. Task breakdown

| # | Task | Files |
|---|---|---|
| T1 | Night sky palette + stars + moon painter | `src/world/art.js` |
| T2 | `MOODS.night` + moon key + night grade bounds | `src/world/theme.js`, `src/world/layout.js` |
| T3 | `litWindowPlan()` + merged emissive window mesh + TV flicker | `src/world/facades.js` |
| T4 | Two spill point lights, mood-driven intensity | `src/world/theme.js` |
| T5 | Eave string-light line + shimmer | `src/world/props.js` |
| T6 | Mood-aware bloom params | `src/engine/post.js`, `src/main.js` |
| T7 | Night preset + `रात` label + fixture clamp | `src/world/layout.js`, `src/ui/presetBar.js`, `src/world/fixtureStyles.js` |
| T8 | Unit tests + `night` golden spec + TESTING.md budget-drift fix | `tests/unit/*`, `tests/golden/*`, `docs/TESTING.md` |

## 6. Acceptance criteria

**Unit (vitest):**
- `MOODS.night` exists and passes the grade bounds of D2; `MoodName` accepts all three moods and rejects others.
- `litWindowPlan()` is deterministic (same seed → identical pane set twice), selects ≥ 8 and ≤ 24 panes, every selected pane belongs to a `FACADES` block, warm/cool split present.
- TV flicker function is pure, bounded, and periodic; reduced-motion collapses shimmer.
- Per-mood bloom params table matches D6; `setMoodBloom` is null-safe.
- Night + `supermart` clamp: effective exposure ≤ day exposure + 0.02.
- Draw-call budget test still green with the 4 added draws.

**Golden (Playwright, vision-reviewed per `docs/TESTING.md`):**
- `golden night`: open the `Night` preset — screenshot shows a star-and-moon sky, ≥ 3 neighbor houses with visibly lit windows (warm **and** cool tones), string lights on the eaves, readable (not black) shadows, zero console errors, draw calls ≤ 96. Reverting to `Dusk`/`Entrance` restores day-lit behavior (mood switch is lossless).

**Explicitly out of scope:** spotlight cones per window, light-cookie textures, WebGPU, rain/weather, any new runtime dependency, any file > 1 MB.

## 7. Verification

```bash
npx tsc --noEmit
npx vitest run
npx playwright test tests/golden/night.spec.js tests/golden/perf.spec.js
```

Vision review of the night golden against the AC above; CI gates the PR.
