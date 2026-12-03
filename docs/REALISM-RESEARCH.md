# Realism & Expansion Research — Stack, Comparable Projects, Asset Pipeline, Environment Ambition

Status: **research pass, binding decisions marked ⚖** (2026-12-03, deep web pass; supersedes nothing — extends `docs/ROADMAP.md` and `docs/M14-EXECUTION-PLAN.md`; upstream M12.5 (#23) landed the five authored hero GLBs + vendored GLTFLoader while this research was open — §3 narrows accordingly).
Question answered: *what is our stack, what do the best comparable projects do, how do we create high-quality assets, how far can the environment realistically go, and what exactly do we ship?*

---

## 1. Stack audit — what we actually run today

| Layer | Today | Evidence-based verdict |
|---|---|---|
| Renderer | Vendored Three.js r187, WebGL2, ACES, PCFShadowMap, DPR ≤ 2 | Correct and current. WebGPU held for Phase A+ (see §5) |
| Scene code | Vanilla JS + JSDoc checked by `tsc --checkJs`, 61 modules, 0 runtime deps | The TS migration stays Phase S-coupled (ROADMAP decision holds) |
| Materials/textures | 100 % procedural canvas (`makeArt`) — brick, cobble, zinc, plaster, label atlas | Zero-network win; ceiling reached — see §4 |
| Post chain | EffectComposer → RenderPass → UnrealBloom → OutputPass, pixel-budget tier | Right shape; the realism gap is AO + reflections, not bloom |
| Lighting | 1 directional + hemisphere + PMREM IBL from procedural sky + 3–4 point accents | Matches the "2–4 lights + IBL" production norm |
| Commerce | Pure `commerce/` core, ledger, IndexedDB archive, Web Locks oversell guard | **Strongest part of the project — ahead of every comparable product** |
| Delivery | Static PWA, GitHub Pages, ≤ 5 MB wire budget, 501 unit + 38 golden tests | Test pyramid is unusual for this space — keep it |

**The honest gap list, in impact order:** (1) hero assets are boxes-with-textures, not authored meshes; (2) no screen-space AO — crevices read flat; (3) no reflections anywhere (wet street, jars, brass); (4) weather/time exist as moods but not as systems; (5) facade masses are untextured boxes at distance.

## 2. Comparable projects — what the market leaders teach

- **Obsess** (Ralph Lauren, Crate & Barrel Flatiron replica, e.l.f., J.Crew, Benefit Benemart; acquired by Infinite Reality 2025): *"It is built on WebGL, and we use Three.js as the library"* (Neha Singh, Building the Open Metaverse). Their platform is browser-first discovery wired into existing e-commerce — exactly our architecture. Lesson confirmed: **web + Three.js is the proven production stack for virtual retail; no native engine needed.**
- **The "doorway" lesson** (YesPress post-mortem): *the entrance experience matters as much as the décor* — our landing funnel with live 3D orbit is already the pattern they charge brands for.
- **2D vs CGI products** (The Interline): retailers ship either flat-lay photos mimicking 3D or true CGI models. Our 17 procedural SKUs with real packaging decals are already in the CGI camp — the gap is *mesh fidelity*, not concept.
- **Walmart Realm (Emperia), Tommy Hilfiger multi-platform** — theme-room stores, no real inventory simulation anywhere. **Our differentiator is inventory truth**: ledger, oversell guard, cross-tab consistency, stock-room ops. No comparable product has this. Protect it per the AGENTS focus order (inventory → product UI → visuals).
- **Commerce evidence**: AR/3D sessions lifted purchase likelihood 19.8 % across 806 k sessions (threejsresources 2026 configurator data) — visuals are a sales multiplier, which justifies the environment investment *after* the commerce core, never before.

**What we get from the comparison:** our commerce engine is ahead; our visual ceiling is behind; the expansion path is exactly the ROADMAP's Phase A order — now with researched specifics.

## 3. High-quality assets — the researched pipeline (revises Phase A)

The original ROADMAP line was "Blender → glTF + Draco, < 5 MB". The 2026 evidence changes the recipe:

- **Texture payload dominates, not geometry.** KTX2/Basis (`KHR_texture_basisu`) transcodes at load to the device's native GPU format (BC7 desktop / ASTC mobile) and *stays compressed in GPU memory* — a 2048² PBR set is ~48 MB uncompressed in VRAM vs a few hundred KB as KTX2 (abratabia.com GLTF guide; IGC asset-pipeline guide). A page that runs out of GPU memory on phones — our Tier-1 Android target — is exactly where KTX2 pays (paprika3d Draco/meshopt/KTX2 guide).
- **Meshopt over Draco for us**: fast decode, tiny decoder, GPU-friendly output, compresses further under Brotli — the recommended pairing when shipping KTX2 and many models (aetumi.app Draco-vs-Meshopt decision matrix). Draco only wins on huge static one-view meshes.
- **Make compression a deterministic CI step**, not a habit: `gltf-transform optimize in.glb out.glb --texture-compress ktx2` keyed off a naming convention (aetumi.app; utsubo 100-tips). Order per cinevva/2026: resize textures → quantize → meshopt → simplify → prune/weld/join.
- **Self-host every decoder** in `vendor/` with the same hash discipline as Three.js — never hotlink gstatic/unpkg (IGC guide). This is our existing zero-network rule applied to the new loaders (`GLTFLoader`, `KTX2Loader`, `MeshoptDecoder`, DRACO fallback).
- **Workflow**: Blender (source of truth, out of repo) → per-asset GLB budget (hero ≤ 300 KB, prop ≤ 100 KB, whole pass-in ≤ 2 MB against the 5 MB wire budget) → factory contract unchanged: every asset factory returns `{group, userData}` so GLB swaps are drop-in (ROADMAP Phase A commitment).

⚖ **Decision (Phase A revision):** Meshopt geometry + KTX2 textures via a CI `gltf-transform` step, self-hosted decoders vendored and hash-pinned, per-asset byte budgets enforced by the existing payload wire-model test extended to `public/assets/**`.

## 4. Environment realism ladder — ranked for OUR budget

Evidence: three.js visual encyclopedia (pass order: *bloom after SSAO, before grading*), Ben Houston's AAA-pipeline writeup (GTAO is the standard; SSR needs linear-HDR input pre-tonemap), vidar.games XeGTAO port, Maxime Heckel's volumetric post-processing guide, and the rain-alley demo (canvas neon + lit windows + CubeCamera wet asphalt + rain streaks + bloom) proving a moody street scene ships in exactly our stack.

| Rung | Technique | Cost | Verdict |
|---|---|---|---|
| R1 | **GTAOPass** screen-space AO on the high tier (Poisson-denoised, half-res) | ~1 extra pass; needs vendoring `GTAOPass` into `vendor/three/addons/` with hash pin | **Adopt — M15.** Biggest visual win per byte; fixes the flat-crevice read the vision audits keep flagging. Low tier keeps the baked contact decals |
| R2 | **Time-of-day as a system, not presets** — one `TimeOfDay` value drives sky palette, sun position, exposure, fog, window-light state continuously (M14's moods become stops on a dial) | Cheap — all existing levers | **Adopt — M15.** Culturally perfect: morning aarti → noon trade → dusk → Tihar night |
| R3 | **Monsoon weather mode** — rain streak particles, wet-cobble treatment (roughness map swap + env intensity lift + clearcoat sheen), occasional lightning flash via one mood pulse | Particles + material swap, no new passes | **Adopt — M16.** Kathmandu without monsoon is incomplete; the rain-alley demo proves the technique in our exact stack |
| R4 | **Reflections** — wet street via a single CubeCamera capture refreshed on mood/weather change (not per frame), brass/jar chrome via existing env | 1 cubemap render per change | **Adopt sparingly — M16.** Per-frame SSR/SSGI stays out (rough-surface SSGI is exponentially expensive — three.js forum SSGI thread) |
| R5 | **Volumetric light shafts** — upgrade the additive-plane shafts to a raymarched god-ray pass on the high tier only (Heckel technique; depth-reconstructed, fog-modulated) | 1 half-res raymarch pass | **Defer to Phase A+** — the additive planes already sell the effect; the pass only matters with truly thick atmosphere |
| R6 | **Authored hero meshes** (brass scale, gungdi, sacks, chiya, Pasale Dai) via §3 pipeline replacing box-built props | byte budget only | **Adopt — M15/M16**, drop-in via the factory contract (hero GLBs already shipped upstream in M12.5; props remain) |
| R7 | SSGI / TRAA / motion blur (`0beqz/realism-effects`) | Heavy, desktop-only, unmaintained risk | **Never on the main line** — vision demos, not commerce UX |

## 5. WebGPU / TSL — why we hold the line

2026 evidence: WebGPU covers ~70–84 % of page views but is still absent on Linux/Intel-Mac/Android Firefox; `WebGPURenderer` auto-falls back to WebGL2, **but EffectComposer-style passes are unsupported on the WebGPU backend** — our whole vendored post chain plus M14/M15 work would need a TSL node-post rewrite, and any un-ported custom shader silently runs the fallback (utsubo migration guide; IGC WebGPU guide; dubralex shipping notes). ⚖ **Decision: WebGL2 stays the only shipped renderer through M16.** TSL literacy is the prep item for Phase A+ (ROADMAP already demands the WebGL2 golden stays green forever — the evidence says that requirement is load-bearing, not conservative).

## 6. The main goal to ship

**Sagarmatha v1 = the full pasal commerce loop (inventory truth, checkout correctness, multi-user stock) running on Tier-1 Nepali devices, inside one street that feels alive across a full day.** Sequencing per the ROADMAP rule stays: Phase 0 goldens green → Phase S (Supabase real stock + presence) → Phase A (this research's §3–§4) → Phase P payments → Phase X voice/WebXR. The environment ambition is *not* a separate product — it is the skin that makes the commerce engine believable, and every rung above is gated by the same golden-test discipline.

## 7. Milestones this research produces

- **M15 — Asset Pipeline & Time-of-Day** (planned): vendored `GTAOPass` + high-tier AO; `TimeOfDay` dial unifying day/dusk/night; Meshopt+KTX2 CI pipeline with per-asset byte budgets (hero GLBs themselves already shipped upstream in M12.5 as vertex-color GLBs — the pipeline step upgrades their transport); payload test extended to assets.
- **M16 — Monsoon & Reflections** (planned): rain streaks + wet-street treatment + lightning pulse; mood-refreshed CubeCamera street reflections; remaining authored props; monsoon golden spec.
- Both defer to **M14 (Night Galli, PR #25)**, which lands the night mood stop of the `TimeOfDay` dial first.
