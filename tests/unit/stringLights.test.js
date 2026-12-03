import { describe, it, expect } from 'vitest';
import { stringLightPlan, STRING_LIGHTS } from '../../src/world/props.js';
import { OBSTACLES } from '../../src/world/layout.js';
import { ARCHITECTURE } from '../../src/world/architecture.js';

describe('eave string lights', () => {
  const plan = stringLightPlan();

  it('derives two pedi eave lines from the layout, deterministically', () => {
    expect(plan.length).toBe(2);
    expect(stringLightPlan()).toEqual(plan);
  });

  it('hangs outside the shop walls, under the awning line', () => {
    const back = /** @type {{ minX: number, maxX: number, minZ: number, maxZ: number }} */ (OBSTACLES.find((box) => box.name === 'Back Brick Wall'));
    const left = /** @type {{ minX: number, maxX: number, minZ: number, maxZ: number }} */ (OBSTACLES.find((box) => box.name === 'Left Brick Wall'));
    const eastLine = /** @type {{ axis: string, fixed: number, from: number, to: number }} */ (plan.find((line) => line.axis === 'z'));
    const southLine = /** @type {{ axis: string, fixed: number, from: number, to: number }} */ (plan.find((line) => line.axis === 'x'));
    expect(eastLine.fixed).toBeGreaterThan(back.maxX + ARCHITECTURE.pediDepth);
    expect(southLine.fixed).toBeGreaterThan(left.maxZ + ARCHITECTURE.pediDepth);
    expect(STRING_LIGHTS.y).toBeLessThan(ARCHITECTURE.awningOuterY);
    expect(STRING_LIGHTS.y).toBeGreaterThan(0);
  });

  it('strings a dense marigold-and-bulb line that never sags below head height', () => {
    expect(STRING_LIGHTS.bulbCount).toBeGreaterThanOrEqual(8);
    expect(STRING_LIGHTS.y - STRING_LIGHTS.sag - STRING_LIGHTS.bulbRadius).toBeGreaterThan(1.8);
    for (const line of plan) {
      expect(line.to).toBeGreaterThan(line.from);
    }
  });
});
