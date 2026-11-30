import { describe, it, expect } from 'vitest';
import { RETICLE, reticleHitStable, createReticle } from '../../src/ui/reticle.js';

describe('reticle constants', () => {
  it('stays a small center dot (indicator, not a touch control)', () => {
    expect(RETICLE.sizePx).toBeLessThanOrEqual(8);
    expect(RETICLE.ringSizePx).toBeGreaterThan(RETICLE.sizePx);
  });

  it('grace angle is small enough to feel attached to the view', () => {
    expect(RETICLE.hitGraceDeg).toBeGreaterThan(0);
    expect(RETICLE.hitGraceDeg).toBeLessThanOrEqual(5);
  });

  it('camera-dirty epsilons are strict enough to gate hover raycasts per frame', () => {
    expect(RETICLE.cameraMoveEpsilon).toBeGreaterThan(0);
    expect(RETICLE.cameraMoveEpsilon).toBeLessThan(0.05);
    expect(RETICLE.cameraTurnDegEpsilon).toBeGreaterThan(0);
    expect(RETICLE.cameraTurnDegEpsilon).toBeLessThanOrEqual(2);
  });
});

describe('reticleHitStable (hover hysteresis)', () => {
  it('any current hit is stable', () => {
    expect(reticleHitStable(false, true, 90)).toBe(true);
    expect(reticleHitStable(true, true, 0)).toBe(true);
  });

  it('without a previous hit, a miss is not stable', () => {
    expect(reticleHitStable(false, false, 0)).toBe(false);
  });

  it('a miss within the grace angle of the last hit persists', () => {
    expect(reticleHitStable(true, false, 0)).toBe(true);
    expect(reticleHitStable(true, false, 1.9)).toBe(true);
  });

  it('a miss beyond the grace angle clears', () => {
    expect(reticleHitStable(true, false, 2.1)).toBe(false);
    expect(reticleHitStable(true, false, 45)).toBe(false);
  });

  it('treats a non-finite yaw delta as beyond grace (fail closed)', () => {
    expect(reticleHitStable(true, false, Number.NaN)).toBe(false);
  });
});

describe('createReticle', () => {
  it('exposes the factory for the browser golden path; pure logic carries the node contract', () => {
    expect(typeof createReticle).toBe('function');
  });
});
