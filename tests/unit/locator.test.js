import { describe, it, expect } from 'vitest';
import { bearingDirection, describeWalk, locateSku, DIRECTION_LABELS } from '../../src/engine/locator.js';
import { CATALOG } from '../../src/commerce/catalog.js';
import { PRODUCT_SPOTS, ZONES } from '../../src/world/layout.js';

describe('bearing direction', () => {
  it('maps the eight compass sectors', () => {
    expect(bearingDirection(0, -1)).toBe(DIRECTION_LABELS.N);
    expect(bearingDirection(1, -1)).toBe(DIRECTION_LABELS.NE);
    expect(bearingDirection(1, 0)).toBe(DIRECTION_LABELS.E);
    expect(bearingDirection(1, 1)).toBe(DIRECTION_LABELS.SE);
    expect(bearingDirection(0, 1)).toBe(DIRECTION_LABELS.S);
    expect(bearingDirection(-1, 1)).toBe(DIRECTION_LABELS.SW);
    expect(bearingDirection(-1, 0)).toBe(DIRECTION_LABELS.W);
    expect(bearingDirection(-1, -1)).toBe(DIRECTION_LABELS.NW);
  });

  it('labels zero offset as north (already there)', () => {
    expect(bearingDirection(0, 0)).toBe(DIRECTION_LABELS.N);
  });

  it('labels are bilingual Devanagari-first', () => {
    for (const key of Object.keys(DIRECTION_LABELS)) {
      expect(DIRECTION_LABELS[key].np).toMatch(/\S/);
      expect(DIRECTION_LABELS[key].en).toMatch(/[a-z-]/);
    }
  });
});

describe('describeWalk', () => {
  it('reports distance to a tenth of a metre with a direction', () => {
    const walk = describeWalk(0, 0, 3, -4);
    expect(walk.distanceM).toBe(5);
    expect(walk.directionNp).toBe(DIRECTION_LABELS.NE.np);
    expect(walk.directionEn).toBe('north-east');
  });

  it('handles same-spot walks as 0 m', () => {
    expect(describeWalk(2, 2, 2, 2).distanceM).toBe(0);
  });
});

describe('locateSku', () => {
  it('covers every catalog SKU with a shelf spot and a known zone', () => {
    for (const sku of CATALOG) {
      const located = locateSku(sku.id, 0, 0);
      expect(located.spot).toEqual(PRODUCT_SPOTS[sku.id]);
      expect(located.zoneLabel).toBe(ZONES[sku.zone].label);
      expect(located.zoneNp).toBe(ZONES[sku.zone].np);
    }
  });

  it('reads the walk from the visitor position', () => {
    const spot = PRODUCT_SPOTS['gungdi-ghee'];
    const located = locateSku('gungdi-ghee', spot[0], spot[2]);
    expect(located.distanceM).toBe(0);
    const visitorEastOfShelf = locateSku('gungdi-ghee', spot[0] + 2, spot[2]);
    expect(visitorEastOfShelf.distanceM).toBe(2);
    expect(visitorEastOfShelf.directionNp).toBe(DIRECTION_LABELS.W.np);
  });

  it('rejects unknown SKUs', () => {
    expect(() => locateSku('moon-rock', 0, 0)).toThrow(/unknown sku/);
  });
});
