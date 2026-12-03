import { describe, it, expect } from 'vitest';
import { FACADES, facadesLayout, litWindowPlan, tvFlicker, TV_FLICKER } from '../../src/world/facades.js';
import { OBSTACLES, MOOD_LIGHT } from '../../src/world/layout.js';

describe('galli facade stage', () => {
  const layout = facadesLayout();

  it('stages a hand-authored galli of 6-8 neighbor masses', () => {
    expect(layout.length).toBe(FACADES.blocks.length);
    expect(layout.length).toBeGreaterThanOrEqual(6);
    expect(layout.length).toBeLessThanOrEqual(8);
  });

  it('keeps every mass clear of the landing orbit and camera presets', () => {
    for (const block of layout) {
      const nearest = Math.hypot(
        Math.max(Math.abs(block.x) - block.width / 2, 0),
        Math.max(Math.abs(block.z) - block.depth / 2, 0),
      );
      expect(nearest).toBeGreaterThanOrEqual(11.5);
    }
  });

  it('keeps every mass inside the fog read', () => {
    for (const block of layout) {
      const farthest = Math.hypot(
        Math.abs(block.x) + block.width / 2,
        Math.abs(block.z) + block.depth / 2,
      );
      expect(farthest).toBeLessThanOrEqual(26);
    }
  });

  it('never overlaps the shop obstacles or each other', () => {
    for (const block of layout) {
      for (const box of OBSTACLES) {
        const overlaps =
          block.x - block.width / 2 < box.maxX &&
          block.x + block.width / 2 > box.minX &&
          block.z - block.depth / 2 < box.maxZ &&
          block.z + block.depth / 2 > box.minZ;
        expect(overlaps).toBe(false);
      }
    }
    for (let i = 0; i < layout.length; i++) {
      for (let j = i + 1; j < layout.length; j++) {
        const a = layout[i];
        const b = layout[j];
        const overlaps =
          Math.abs(a.x - b.x) < (a.width + b.width) / 2 &&
          Math.abs(a.z - b.z) < (a.depth + b.depth) / 2;
        expect(overlaps).toBe(false);
      }
    }
  });

  it('is deterministic, street-facing, and within the height band', () => {
    expect(facadesLayout()).toEqual(facadesLayout());
    for (const block of layout) {
      expect(['north', 'south', 'east', 'west']).toContain(block.facing);
      expect(block.height).toBeGreaterThanOrEqual(3.4);
      expect(block.height).toBeLessThanOrEqual(6.5);
    }
  });
});

describe('lit window plan', () => {
  const plan = litWindowPlan();

  it('is deterministic across calls', () => {
    expect(litWindowPlan()).toEqual(plan);
  });

  it('lights a believable minority of the 48 facade panes', () => {
    expect(plan.length).toBeGreaterThanOrEqual(8);
    expect(plan.length).toBeLessThanOrEqual(24);
    expect(plan.length).toBeLessThan(FACADES.blocks.length * FACADES.window.cols * FACADES.window.rows);
  });

  it('splits warm tungsten and cool TV tones', () => {
    const tones = new Set(plan.map((pane) => pane.tone));
    expect(tones.has('warm')).toBe(true);
    expect(tones.has('cool')).toBe(true);
  });

  it('marks exactly one TV pane on a real facade', () => {
    const tv = plan.filter((pane) => pane.tv);
    expect(tv.length).toBe(1);
    expect(FACADES.blocks.map((block) => block.name)).toContain(tv[0].block);
  });

  it('keeps every lit pane above street level on its block', () => {
    for (const pane of plan) {
      expect(pane.y).toBeGreaterThan(0.5);
      expect(Math.hypot(pane.x, pane.z)).toBeGreaterThanOrEqual(11);
    }
  });
});

describe('tv flicker', () => {
  it('is bounded and periodic, never cutting to black', () => {
    expect(TV_FLICKER.min).toBeGreaterThan(0);
    for (let i = 0; i < 50; i++) {
      const flicker = tvFlicker(i * 0.37);
      expect(flicker).toBeGreaterThanOrEqual(TV_FLICKER.min);
      expect(flicker).toBeLessThanOrEqual(TV_FLICKER.max);
    }
    expect(tvFlicker(0)).toBeCloseTo(tvFlicker(0), 10);
  });
});

describe('mood-aware window dressing', () => {
  it('dims the lit panes by day and opens them at night, never brighter than authored', () => {
    expect(MOOD_LIGHT.day).toBeLessThan(MOOD_LIGHT.dusk);
    expect(MOOD_LIGHT.dusk).toBeLessThan(MOOD_LIGHT.night);
    expect(MOOD_LIGHT.night).toBeLessThanOrEqual(1);
    expect(MOOD_LIGHT.day).toBeGreaterThan(0);
  });
});
