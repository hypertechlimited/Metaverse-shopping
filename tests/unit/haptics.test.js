import { describe, it, expect } from 'vitest';
import { HAPTICS, haptic } from '../../src/engine/haptics.js';

describe('haptic vocabulary', () => {
  it('tick is a short single pulse', () => {
    expect(HAPTICS.tick).toBe(10);
  });

  it('confirm is a bounded two-pulse pattern', () => {
    expect(Array.isArray(HAPTICS.confirm)).toBe(true);
    expect(HAPTICS.confirm).toEqual([15, 30, 15]);
    const total = HAPTICS.confirm.reduce((sum, ms) => sum + ms, 0);
    expect(total).toBeLessThanOrEqual(100);
  });
});

describe('haptic(navigator, pattern)', () => {
  it('returns false when the vibrate API is absent (iOS, desktop)', () => {
    expect(haptic({}, HAPTICS.tick)).toBe(false);
    expect(haptic(null, HAPTICS.tick)).toBe(false);
    expect(haptic(undefined, HAPTICS.tick)).toBe(false);
  });

  it('forwards the pattern and returns true when supported', () => {
    /** @type {number | number[] | null} */
    let seen = null;
    const navigatorLike = {
      vibrate: (/** @type {number | number[]} */ pattern) => {
        seen = pattern;
        return true;
      },
    };
    expect(haptic(navigatorLike, HAPTICS.tick)).toBe(true);
    expect(seen).toBe(10);
  });

  it('returns false when the implementation declines (false return)', () => {
    const navigatorLike = { vibrate: () => false };
    expect(haptic(navigatorLike, HAPTICS.tick)).toBe(false);
  });

  it('fails soft when the implementation throws', () => {
    const navigatorLike = {
      vibrate: () => {
        throw new Error('denied');
      },
    };
    expect(haptic(navigatorLike, HAPTICS.confirm)).toBe(false);
  });
});
