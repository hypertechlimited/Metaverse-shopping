export const RETICLE = {
  sizePx: 6,
  ringSizePx: 22,
  hitGraceDeg: 2,
  cameraMoveEpsilon: 0.01,
  cameraTurnDegEpsilon: 1,
};

/**
 * Hover hysteresis for the camera-center ray: when the ray loses its hit, the
 * ring/tooltip persists while the camera has turned less than the grace angle
 * since the last confirmed hit. Prevents flicker at proxy edges while panning.
 * Pure yaw-sequence logic — unit-tested without DOM.
 *
 * @param {boolean} hadHit true when the previous frame had a reticle hit
 * @param {boolean} hasHit true when the current frame has a reticle hit
 * @param {number} yawDeltaDeg absolute camera yaw change since the last resolve
 * @param {number} graceDeg
 * @returns {boolean} true when the reticle should display a hit
 */
export function reticleHitStable(hadHit, hasHit, yawDeltaDeg, graceDeg = RETICLE.hitGraceDeg) {
  if (hasHit) return true;
  if (!hadHit) return false;
  return Number.isFinite(yawDeltaDeg) && yawDeltaDeg < graceDeg;
}

/**
 * @param {HTMLElement} host
 * @returns {{ setVisible: (visible: boolean) => void, setHit: (hit: boolean) => void, isVisible: () => boolean, dispose: () => void }}
 */
export function createReticle(host) {
  const dot = document.createElement('div');
  dot.className = 'reticle';
  dot.id = 'reticle';
  dot.setAttribute('aria-hidden', 'true');
  dot.hidden = true;
  host.appendChild(dot);

  return {
    setVisible(visible) {
      dot.hidden = !visible;
      if (!visible) dot.classList.remove('is-hit');
    },
    setHit(hit) {
      dot.classList.toggle('is-hit', Boolean(hit) && !dot.hidden);
    },
    isVisible() {
      return !dot.hidden;
    },
    dispose() {
      dot.remove();
    },
  };
}
