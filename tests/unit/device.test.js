import { describe, it, expect } from 'vitest';
import {
  DEVICE_POLICY,
  classifyDevice,
  fovForViewport,
  isLowEnd,
  basePixelRatioFor,
  shadowSizeForTier,
  detectDeviceProfile,
} from '../../src/engine/device.js';

describe('classifyDevice', () => {
  it('fine pointers are desktops at any window size', () => {
    expect(classifyDevice({ pointer: 'fine', shortSidePx: 390 })).toBe('desktop');
    expect(classifyDevice({ pointer: 'fine', shortSidePx: 2160 })).toBe('desktop');
  });

  it('coarse pointers split phone vs tablet at 600 px on the short side', () => {
    expect(classifyDevice({ pointer: 'coarse', shortSidePx: 390 })).toBe('phone');
    expect(classifyDevice({ pointer: 'coarse', shortSidePx: 599 })).toBe('phone');
    expect(classifyDevice({ pointer: 'coarse', shortSidePx: 600 })).toBe('tablet');
    expect(classifyDevice({ pointer: 'coarse', shortSidePx: 1024 })).toBe('tablet');
  });

  it('rejects unknown pointers and non-positive short sides', () => {
    expect(() => classifyDevice({ pointer: /** @type {any} */ ('mouse'), shortSidePx: 390 })).toThrow();
    expect(() => classifyDevice({ pointer: 'coarse', shortSidePx: 0 })).toThrow();
    expect(() => classifyDevice({ pointer: 'coarse', shortSidePx: Number.NaN })).toThrow();
  });
});

describe('fovForViewport', () => {
  it('desktops keep the composed 60° at every aspect', () => {
    expect(fovForViewport('desktop', 1.6)).toBe(60);
    expect(fovForViewport('desktop', 0.5)).toBe(60);
  });

  it('portrait touch aspects widen by the fixed boost', () => {
    expect(fovForViewport('phone', 390 / 844)).toBe(DEVICE_POLICY.fov.base + DEVICE_POLICY.fov.portraitBoost);
    expect(fovForViewport('tablet', 820 / 1180)).toBe(DEVICE_POLICY.fov.base + DEVICE_POLICY.fov.portraitBoost);
  });

  it('landscape touch aspects keep the base FOV', () => {
    expect(fovForViewport('phone', 844 / 390)).toBe(DEVICE_POLICY.fov.base);
    expect(fovForViewport('tablet', 1180 / 820)).toBe(DEVICE_POLICY.fov.base);
  });

  it('the 0.9 boundary is landscape and the result never exceeds max', () => {
    expect(fovForViewport('phone', DEVICE_POLICY.portraitAspect)).toBe(DEVICE_POLICY.fov.base);
    expect(fovForViewport('phone', 0.89)).toBeLessThanOrEqual(DEVICE_POLICY.fov.max);
  });

  it('rejects non-positive aspects and unknown classes', () => {
    expect(() => fovForViewport('phone', 0)).toThrow();
    expect(() => fovForViewport('phone', Number.NaN)).toThrow();
    expect(() => fovForViewport(/** @type {any} */ ('fridge'), 1.6)).toThrow();
  });
});

describe('isLowEnd', () => {
  it('flags low deviceMemory and few cores', () => {
    expect(isLowEnd({ memoryGb: 4, cores: 8 })).toBe(true);
    expect(isLowEnd({ memoryGb: null, cores: 2 })).toBe(true);
  });

  it('passes healthy profiles and missing sensors', () => {
    expect(isLowEnd({ memoryGb: 8, cores: 8 })).toBe(false);
    expect(isLowEnd({ memoryGb: null, cores: null })).toBe(false);
  });

  it('ignores zero or malformed readings', () => {
    expect(isLowEnd({ memoryGb: 0, cores: 0 })).toBe(false);
    expect(isLowEnd({ memoryGb: Number.NaN, cores: 2.5 })).toBe(false);
  });
});

describe('basePixelRatioFor', () => {
  it('caps low-end devices at 1.25 and standard devices at 2', () => {
    expect(basePixelRatioFor(3, true)).toBe(DEVICE_POLICY.lowEnd.dprCap);
    expect(basePixelRatioFor(3, false)).toBe(DEVICE_POLICY.standardDprCap);
  });

  it('never upscales below the cap', () => {
    expect(basePixelRatioFor(1, false)).toBe(1);
    expect(basePixelRatioFor(1.25, true)).toBe(1.25);
  });

  it('rejects non-positive ratios', () => {
    expect(() => basePixelRatioFor(0, false)).toThrow();
    expect(() => basePixelRatioFor(Number.NaN, false)).toThrow();
  });
});

describe('shadowSizeForTier', () => {
  it('walks the quality ladder down per governor tier', () => {
    expect(shadowSizeForTier(0)).toBe(2048);
    expect(shadowSizeForTier(1)).toBe(1536);
    expect(shadowSizeForTier(2)).toBe(1024);
    expect(shadowSizeForTier(3)).toBe(1024);
  });

  it('clamps out-of-range tiers to the ladder ends', () => {
    expect(shadowSizeForTier(-1)).toBe(2048);
    expect(shadowSizeForTier(9)).toBe(1024);
  });

  it('accepts custom ladders and rejects malformed input', () => {
    expect(shadowSizeForTier(1, [512, 256])).toBe(256);
    expect(shadowSizeForTier(1.7)).toBe(1536);
    expect(() => shadowSizeForTier(Number.NaN)).toThrow();
    expect(() => shadowSizeForTier(0, [])).toThrow();
  });
});

describe('detectDeviceProfile', () => {
  /** @param {{ matches: boolean }} [coarse] @returns {(query: string) => { matches: boolean }} */
  const matchMediaFake = (coarse = { matches: false }) => (/** @type {string} */ query) => {
    if (query !== '(pointer: coarse)') throw new Error(`unexpected query: ${query}`);
    return coarse;
  };

  it('classifies a mid-range coarse phone as low-end from deviceMemory', () => {
    const profile = detectDeviceProfile(
      { deviceMemory: 4, hardwareConcurrency: 8 },
      matchMediaFake({ matches: true }),
      { width: 390, height: 844 },
    );
    expect(profile.pointer).toBe('coarse');
    expect(profile.deviceClass).toBe('phone');
    expect(profile.shortSidePx).toBe(390);
    expect(profile.lowEnd).toBe(true);
    expect(Object.isFrozen(profile)).toBe(true);
  });

  it('classifies a fine-pointer desktop as healthy without sensors', () => {
    const profile = detectDeviceProfile({}, matchMediaFake(), { width: 1440, height: 900 });
    expect(profile.pointer).toBe('fine');
    expect(profile.deviceClass).toBe('desktop');
    expect(profile.memoryGb).toBeNull();
    expect(profile.cores).toBeNull();
    expect(profile.lowEnd).toBe(false);
  });

  it('classifies a coarse tablet by the short side, not the long side', () => {
    const profile = detectDeviceProfile(
      { deviceMemory: 8, hardwareConcurrency: 8 },
      matchMediaFake({ matches: true }),
      { width: 1180, height: 820 },
    );
    expect(profile.deviceClass).toBe('tablet');
    expect(profile.lowEnd).toBe(false);
  });

  it('rejects degenerate viewports', () => {
    expect(() => detectDeviceProfile({}, matchMediaFake(), { width: 0, height: 900 })).toThrow();
    expect(() => detectDeviceProfile({}, matchMediaFake(), /** @type {any} */ (null))).toThrow();
  });
});
