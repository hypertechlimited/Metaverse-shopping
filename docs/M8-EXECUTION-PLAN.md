# M8 Execution Plan — Aim-Dot Reticle & Mobile Touch UX

Status: **binding plan** (pre-implementation). Design input: `docs/RETAIL-DESIGN.md` §3–§4.
Sequencing: after M6 (reticle rides the M6 facing proxies); before M7/M9 visual layers.

## 1. Goal

Make the interaction model mode-aware and touch-complete: the raycast source switches
between pointer ray (desktop mouse) and camera-center ray (look-driven / touch), a
center-screen aim dot anchors the center ray, the hover tooltip re-anchors to the
reticle on desktop and becomes a bottom sheet on coarse pointers, tap-to-inspect walks
to a shelf and opens the inspector on arrival, pinch-zoom joins the landing/overview
orbit, and haptic ticks confirm add-to-jhola / checkout. Zero new draw calls, zero
payload material growth, zero render-loop allocation.

## 2. Research findings (2026-11-28, hardened pass)

- **Raycast cost:** hover raycasts against many objects are a documented Three.js frame
  hazard (50 → 10–20 FPS regressions reported); mitigations are dirty-on-change gating,
  restricted candidate lists, `recursive: false`, and a bounded `raycaster.far`.
- **Pointer Events contract:** browsers own panning/pinch by default and fire
  `pointercancel` when they claim a gesture — a JS pinch without `touch-action: none`
  on the gesture surface fails on real Android even when pointer-emulation tests pass.
  Pointer capture keeps both fingers tracked; cleanup must cover `pointerup` **and**
  `pointercancel`.
- **WCAG 2.5.1 (Level A):** every multipoint gesture (pinch) needs a single-pointer
  alternative that is not itself a drag (2.5.7). The d-pad zoom + ArrowUp/Down keyboard
  zoom already satisfy this; M8 documents the mapping and asserts it.
- **WCAG 2.5.2:** pointer actions actuate on the up-event; down-events only arm state.
- **Tap slop:** a 6 px click-vs-drag guard is mouse-calibrated; finger jitter at phone
  viewports exceeds it regularly (WCAG 2.2 target data converges on 24 px floor /
  44–48 px guidance; the repo targets 56 px for money-path controls).
- **Bottom sheets are a top a11y failure zone** (swipe-only dismissal, focus escaping
  behind the sheet). The 2025+ platform answer is the native `<dialog>`: free top layer,
  backdrop, semantics. Non-modal `show()` (not `showModal()`) keeps the 3D scene
  interactive — the sheet is a hover replacement, not a modal.
- **`navigator.vibrate` (2026):** Chromium-Android only, needs a prior user gesture,
  silent no-op on iOS/Safari/desktop — a fail-soft enhancement, never load-bearing.
- **Pointer Lock mouse-look** was considered and **deferred** (see §4 D6): hiding the
  cursor destroys the hover commerce path this milestone strengthens.

## 3. Current-state audit (code facts)

- One preallocated `Raycaster` + `pointerNdc` in `main.js`; hover resolves on
  `pointerDirty` only — pointer movement never updates after a touch ends, and the
  camera-center ray case does not exist.
- `pickAt()` builds a pointer-NDC ray only; `groundPointAt()` shares the raycaster with
  default `far` (unbounded).
- `hoverTip` is a pointer-follower (`offsetPx: 14`); `tipLines()` is pure and tested.
- `player.setPath()` has no arrival callback; arrival detection exists at
  `PLAYER.arrivalRadius` inside `update()`.
- Orbit zoom clamp shared by d-pad, keyboard, and drag: `clampOrbitRadius` + `DPAD`
  radius constants (`ui/dpad.js`); `#scene` already has `touch-action: none`.
- Coarse-pointer detection and haptics do not exist anywhere in `src/`.

## 4. Design decisions (hardened)

**D1 — Raycast gating.** Hover raycast runs only when dirty: `pointerDirty` (existing)
OR a new `cameraDirty` flag raised when the camera moved > 0.01 m or > 1° since the
last hover resolve. No per-frame raycast while walking a path.

**D2 — Bounded pick distance.** `PICK_MAX_DISTANCE = 4` m for product/NPC picking;
ground walk-to picking keeps the far plane. Kills inspect-through-walls noise.

**D3 — Gesture platform contract.** `touch-action: manipulation` on all HUD buttons
(kills the double-tap-zoom click delay); `#scene` keeps `touch-action: none`; the pinch
tracks both `pointerId`s with `setPointerCapture` and treats `pointercancel` as
"gesture over, zero mutation". Drag-orbit suppression while pinching (`isPinching()`).

**D4 — Pointer-gesture accessibility.** Tap-inspect actuates on `pointerup` only
(existing `click` flow already does). Coarse pointers get a 12 px tap slop
(`createPointerGuard(canvas, { maxTravelPx: coarse ? 12 : 6 })`). Single-pointer
alternatives table (asserted in tests): pinch-zoom → d-pad zoom buttons + ArrowUp/Down;
drag-turn → d-pad turn + A/D keys.

**D5 — Bottom sheet = native `<dialog>`, non-modal.** `show()` keeps the scene live;
explicit ≥ 56 px close button + `Esc` + tap-outside dismissal; `overscroll-behavior:
contain` on the sheet. Focus moves to the close button on open. No hand-rolled focus
trap, no `aria-modal`.

**D6 — Pointer Lock deferred.** Mouse-look would hide the cursor and destroy pointer
hover picking (the desktop commerce path). Recorded in `docs/ROADMAP.md` as a
considered-and-deferred M10+ option.

**D7 — Hover hysteresis.** When the center ray loses its hit but the camera yaw moved
< `RETICLE.hitGraceDeg` (2°) since the hit, the ring/tooltip persists. Eliminates
flicker at proxy edges while panning. Pure yaw-sequence logic, unit-tested.

**D8 — Haptic vocabulary.** Named patterns only: `HAPTICS.tick = 10` (add-to-jhola),
`HAPTICS.confirm = [15, 30, 15]` (checkout). DI'd navigator, capability-checked,
try/catch, never the only feedback channel.

## 5. Budgets

| Metric | Budget | M8 effect |
|---|---|---|
| Draw calls DPR-1 | ≤ 88 (current 83) | **+0** — DOM-only |
| Payload | ≤ 5 MB | ~+5 KB source (wire gate re-asserted) |
| Render-loop allocation | zero | reused raycaster/Vector2; fixed-size pointer map |
| Touch targets | money-path controls ≥ 56 px | audit table in §7 |

## 6. Execution steps

1. **T1 — `src/engine/haptics.js`**: `HAPTICS` vocabulary + `haptic(navigatorLike,
   pattern)` fail-soft; unit tests with fake navigators (missing API, throws, false).
2. **T2 — `src/ui/reticle.js`**: `RETICLE` constants + `createReticle(host)` →
   `setVisible(bool)` / `setHit(bool)` / `dispose()`; `#reticle` DOM dot, gold ring on
   hit, `pointer-events: none`, `aria-hidden`.
3. **T3 — `src/engine/gestures.js`**: `pinchRadius(startRadius, startSpanPx, spanPx)`
   pure mapping + `createPinchZoom(element, { getRadius, onZoom })` pointer tracker
   (capture, 2-entry map, `pointercancel`); unit tests for mapping + pinch clamping at
   the call site.
4. **T4 — `src/ui/bottomSheet.js`**: native `<dialog>` sheet (non-modal) fed by the
   same `tipLines()` payload; Esc + close button; unit tests for constants and line
   assembly parity with `hoverTip`.
5. **T5 — `hoverTip` anchor mode**: `createHoverTip(host, { anchor: 'pointer' |
   'center' })` — `center` switches to a CSS-anchored position above screen center;
   `move()` no-ops in anchored mode.
6. **T6 — `player.walkTo` arrival**: `setPath(points, onArrive?)` calls the callback
   when the final waypoint is reached; `clearPath()` and any manual input cancel it;
   unit tests for arrival + cancellation matrix.
7. **T7 — `main.js` wiring**: ray-source table (coarse → center; explore drag active →
   center; else pointer), `cameraDirty` gating, `PICK_MAX_DISTANCE`, reticle show/hit,
   sheet on coarse hover, tap-to-inspect (walk-to + inspector on arrival, cancel on any
   input/tour/drag), pinch wiring with `clampOrbitRadius`, haptic ticks in `runAdd` /
   `runCheckout`, coarse tap slop.
8. **T8 — `styles.css`**: `#reticle`, `.bottom-sheet`, `touch-action: manipulation` on
   buttons, 56 px money-path targets (preset bar buttons, sheet close).
9. **T9 — Golden tests**: `tests/golden/reticle.spec.js` — desktop reticle-hover
   screenshot (ring on product, hidden on landing); touch-emulated tap → walk-to →
   inspector-on-arrival; pinch changes orbit radius within `DPAD` clamps.
10. **T10 — Full gates**: `tsc --noEmit` → `vitest run` → `playwright test`; draw-call
    check at DPR-1 unchanged; vision review.

## 7. Touch-target audit (56 px money path)

| Control | Before | After |
|---|---|---|
| Preset bar buttons | 44 px min-height | **56 px** |
| Bottom-sheet close | — | **56 px** |
| D-pad / joystick | 56 px | unchanged |
| Catalog add / step / checkout | 56–64 px | unchanged (verified) |
| Deal chips (landing) | 44 px | unchanged — display surface, not money path; entries also reachable via the catalog drawer |

## 8. Risks & mitigations

- **Desktop regression** (pointer path powers 9 goldens): pointer-ray path untouched;
  reticle rendered only when the center ray is the source; full suite re-run.
- **Deferred-inspector surprise**: pending arrival inspection cancels on any movement
  input, drag, tour start, or second tap — unit-tested cancel matrix.
- **Pinch vs drag conflict**: drag callbacks no-op while `isPinching()`; pointer map
  cleared on `pointercancel`.
- **Haptics silent on iOS**: documented progressive enhancement; visual toast + badge
  remain the real feedback.
- **`<dialog>` styling reset**: `dialog` default styles neutralized in CSS; backdrop
  scroll-chaining contained.

## 9. Acceptance criteria (supersedes the M8 summary in TASKS.md)

1. Reticle never intercepts canvas pointers; hidden per mode matrix
   (landing/transition ✗, explore ✓ only when the center ray is the source); no pulse
   under reduced motion.
2. Zero per-frame allocation; hover raycast gated by `pointerDirty`/`cameraDirty`.
3. Tap-inspect golden under touch emulation: tap → walk-to → inspector opens on
   arrival; cancels on movement input.
4. Pinch-zoom clamped through `clampOrbitRadius` (shared `DPAD` constants); d-pad and
   keyboard remain equivalent single-pointer alternatives (2.5.1 table).
5. Haptic tick fires on add-to-jhola and checkout; silent no-op where unsupported.
6. Money-path touch targets ≥ 56 px (§7 table verified in golden screenshots).
7. Golden trio green: reticle-hover, touch tap-inspect, pinch.
