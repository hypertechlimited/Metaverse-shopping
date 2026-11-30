export const PINCH = {
  minSpanPx: 24,
};

/**
 * Orbit-radius mapping for a pinch gesture: spreading the fingers zooms in
 * (radius shrinks), pinching closed zooms out. Pure math — clamping to the
 * shared d-pad radius limits happens at the call site via `clampOrbitRadius`.
 *
 * @param {number} startRadius orbit radius captured when the second finger landed
 * @param {number} startSpanPx distance between the two pointers at gesture start
 * @param {number} spanPx current distance between the two pointers
 * @returns {number} unclamped orbit radius
 */
export function pinchRadius(startRadius, startSpanPx, spanPx) {
  if (!Number.isFinite(startRadius) || !Number.isFinite(startSpanPx) || !Number.isFinite(spanPx)) return startRadius;
  if (startSpanPx < PINCH.minSpanPx || spanPx < PINCH.minSpanPx) return startRadius;
  return (startRadius * startSpanPx) / spanPx;
}

/**
 * Two-pointer pinch tracker over Pointer Events. Captures both pointers so
 * fingers sliding off the element keep reporting; `pointercancel` ends the
 * gesture with zero mutation. The single-pointer drag stream must suppress
 * itself while `isPinching()` is true.
 *
 * @param {HTMLElement} element
 * @param {{ getRadius: () => number, onZoom: (radius: number) => void }} handlers
 * @returns {{ isPinching: () => boolean, dispose: () => void }}
 */
export function createPinchZoom(element, { getRadius, onZoom }) {
  /** @type {Map<number, { x: number, y: number }>} */
  const pointers = new Map();
  let startSpanPx = 0;
  let startRadius = 0;

  const span = () => {
    const points = [...pointers.values()];
    return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
  };

  /** @param {PointerEvent} event */
  function onDown(event) {
    if (pointers.size >= 2) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    element.setPointerCapture(event.pointerId);
    if (pointers.size === 2) {
      startSpanPx = span();
      startRadius = getRadius();
    }
  }

  /** @param {PointerEvent} event */
  function onMove(event) {
    const point = pointers.get(event.pointerId);
    if (!point || pointers.size !== 2) return;
    point.x = event.clientX;
    point.y = event.clientY;
    const nextSpan = span();
    if (nextSpan >= PINCH.minSpanPx && startSpanPx >= PINCH.minSpanPx) {
      onZoom(pinchRadius(startRadius, startSpanPx, nextSpan));
    }
  }

  /** @param {PointerEvent} event */
  function onUp(event) {
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);
    if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
    startSpanPx = 0;
  }

  element.addEventListener('pointerdown', onDown);
  element.addEventListener('pointermove', onMove);
  element.addEventListener('pointerup', onUp);
  element.addEventListener('pointercancel', onUp);

  return {
    isPinching() {
      return pointers.size === 2 && startSpanPx > 0;
    },
    dispose() {
      element.removeEventListener('pointerdown', onDown);
      element.removeEventListener('pointermove', onMove);
      element.removeEventListener('pointerup', onUp);
      element.removeEventListener('pointercancel', onUp);
      pointers.clear();
      startSpanPx = 0;
    },
  };
}
