import { describe, it, expect } from 'vitest';
import { PINCH, pinchRadius, createPinchZoom } from '../../src/engine/gestures.js';
import { clampOrbitRadius, DPAD } from '../../src/ui/dpad.js';

/**
 * Minimal duck-typed element so the pinch tracker runs in the node test
 * environment — same pattern as the synthetic pointer-event input tests.
 */
/** @returns {any} minimal HTMLElement stand-in */
function fakeElement() {
  /** @type {Map<string, Array<(event: any) => void>>} */
  const listeners = new Map();
  const captured = new Set();
  return {
    captured,
    addEventListener(/** @type {string} */ type, /** @type {(event: any) => void} */ handler) {
      if (!listeners.has(type)) listeners.set(type, []);
      /** @type {Array<(event: any) => void>} */ (listeners.get(type)).push(handler);
    },
    removeEventListener(/** @type {string} */ type, /** @type {(event: any) => void} */ handler) {
      const list = /** @type {Array<(event: any) => void>} */ (listeners.get(type) ?? []);
      const index = list.indexOf(handler);
      if (index >= 0) list.splice(index, 1);
    },
    setPointerCapture(/** @type {number} */ id) {
      captured.add(id);
    },
    hasPointerCapture(/** @type {number} */ id) {
      return captured.has(id);
    },
    releasePointerCapture(/** @type {number} */ id) {
      captured.delete(id);
    },
    dispatch(/** @type {string} */ type, /** @type {any} */ event) {
      for (const handler of listeners.get(type) ?? []) handler(event);
    },
  };
}

/** @param {number} id @param {number} x @param {number} y */
const pointer = (id, x, y) => ({ pointerId: id, clientX: x, clientY: y });

describe('pinchRadius mapping', () => {
  it('spreading fingers zooms in (radius shrinks proportionally)', () => {
    expect(pinchRadius(9.8, 100, 200)).toBeCloseTo(4.9, 5);
  });

  it('closing fingers zooms out', () => {
    expect(pinchRadius(6.5, 200, 100)).toBeCloseTo(13, 5);
  });

  it('returns the start radius below the minimum span (gesture noise)', () => {
    expect(pinchRadius(9.8, PINCH.minSpanPx - 1, 200)).toBe(9.8);
    expect(pinchRadius(9.8, 100, PINCH.minSpanPx - 1)).toBe(9.8);
  });

  it('fails soft on non-finite input', () => {
    expect(pinchRadius(Number.NaN, 100, 200)).toBe(Number.NaN);
    expect(pinchRadius(9.8, Number.NaN, 200)).toBe(9.8);
    expect(pinchRadius(9.8, 100, Number.NaN)).toBe(9.8);
  });

  it('feeds the shared d-pad clamp so pinch never escapes the orbit limits', () => {
    const zoomedIn = clampOrbitRadius(pinchRadius(6.3, 100, 400));
    const zoomedOut = clampOrbitRadius(pinchRadius(12.4, 400, 100));
    expect(zoomedIn).toBe(DPAD.minRadius);
    expect(zoomedOut).toBe(DPAD.maxRadius);
  });
});

describe('createPinchZoom tracker', () => {
  it('zooms from a two-pointer gesture and reports once per move', () => {
    const element = fakeElement();
    /** @type {number[]} */
    const radii = [];
    const pinch = createPinchZoom(element, {
      getRadius: () => 9.8,
      onZoom: (radius) => radii.push(radius),
    });

    element.dispatch('pointerdown', pointer(1, 100, 300));
    expect(pinch.isPinching()).toBe(false);
    element.dispatch('pointerdown', pointer(2, 200, 300));
    expect(pinch.isPinching()).toBe(true);

    element.dispatch('pointermove', pointer(2, 300, 300));
    expect(radii).toEqual([4.9]);

    element.dispatch('pointerup', pointer(2, 300, 300));
    expect(pinch.isPinching()).toBe(false);
    expect(element.captured.has(2)).toBe(false);
  });

  it('ignores single-pointer movement', () => {
    const element = fakeElement();
    const pinch = createPinchZoom(element, { getRadius: () => 9.8, onZoom: () => {} });
    element.dispatch('pointerdown', pointer(1, 100, 300));
    element.dispatch('pointermove', pointer(1, 300, 300));
    expect(pinch.isPinching()).toBe(false);
  });

  it('ignores a third pointer while two are active', () => {
    const element = fakeElement();
    /** @type {number[]} */
    const radii = [];
    const pinch = createPinchZoom(element, {
      getRadius: () => 9.8,
      onZoom: (radius) => radii.push(radius),
    });
    element.dispatch('pointerdown', pointer(1, 100, 300));
    element.dispatch('pointerdown', pointer(2, 200, 300));
    element.dispatch('pointerdown', pointer(3, 150, 300));
    element.dispatch('pointermove', pointer(3, 400, 300));
    expect(radii).toEqual([]);
    expect(pinch.isPinching()).toBe(true);
  });

  it('ends with zero mutation on pointercancel', () => {
    const element = fakeElement();
    /** @type {number[]} */
    const radii = [];
    const pinch = createPinchZoom(element, {
      getRadius: () => 9.8,
      onZoom: (radius) => radii.push(radius),
    });
    element.dispatch('pointerdown', pointer(1, 100, 300));
    element.dispatch('pointerdown', pointer(2, 200, 300));
    element.dispatch('pointercancel', pointer(1, 100, 300));
    expect(pinch.isPinching()).toBe(false);
    element.dispatch('pointermove', pointer(2, 400, 300));
    expect(radii).toEqual([]);
  });

  it('restarts the baseline on a fresh gesture', () => {
    const element = fakeElement();
    /** @type {number[]} */
    const radii = [];
    createPinchZoom(element, {
      getRadius: () => 8,
      onZoom: (radius) => radii.push(radius),
    });
    element.dispatch('pointerdown', pointer(1, 100, 300));
    element.dispatch('pointerdown', pointer(2, 200, 300));
    element.dispatch('pointerup', pointer(1, 100, 300));
    element.dispatch('pointerup', pointer(2, 200, 300));
    element.dispatch('pointerdown', pointer(5, 100, 300));
    element.dispatch('pointerdown', pointer(6, 300, 300));
    element.dispatch('pointermove', pointer(6, 200, 300));
    expect(radii).toEqual([16]);
  });

  it('dispose removes every listener', () => {
    const element = fakeElement();
    /** @type {number[]} */
    const radii = [];
    const pinch = createPinchZoom(element, {
      getRadius: () => 9.8,
      onZoom: (radius) => radii.push(radius),
    });
    pinch.dispose();
    element.dispatch('pointerdown', pointer(1, 100, 300));
    element.dispatch('pointerdown', pointer(2, 200, 300));
    element.dispatch('pointermove', pointer(2, 300, 300));
    expect(radii).toEqual([]);
    expect(pinch.isPinching()).toBe(false);
  });
});
