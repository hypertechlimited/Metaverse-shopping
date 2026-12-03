import { describe, expect, it } from 'vitest';

import { availableFor, lineDetail, maxAddable, switchVariant } from '../../src/commerce/cartDepth.js';
import { addToCart } from '../../src/commerce/cart.js';

const stock = { 'waiwai-5pack': 10, 'ilam-tea-250g': 3 };

/** @param {Array<[string, number, number]>} entries @param {Record<string, number>} map @returns {import('../../src/commerce/cart.js').CartLine[]} */
function linesFrom(entries, map) {
  /** @type {import('../../src/commerce/cart.js').CartLine[]} */
  let lines = [];
  for (const [id, vIdx, qty] of entries) {
    for (let i = 0; i < qty; i += 1) {
      const result = addToCart(lines, map, id, vIdx, 1);
      if (!result.ok) throw new Error(`fixture add failed: ${id} v${vIdx}`);
      lines = result.lines;
    }
  }
  return lines;
}

describe('availableFor', () => {
  it('returns full stock for an untouched SKU', () => {
    expect(availableFor([], stock, 'waiwai-5pack')).toBe(10);
  });

  it('subtracts committed qty across all variant lines of the SKU', () => {
    const lines = linesFrom([['waiwai-5pack', 0, 3], ['waiwai-5pack', 1, 2]], stock);
    expect(availableFor(lines, stock, 'waiwai-5pack')).toBe(5);
  });

  it('floors at zero when the jhola is somehow over-committed', () => {
    const lines = linesFrom([['ilam-tea-250g', 0, 3]], stock);
    expect(availableFor(lines, { 'ilam-tea-250g': 2 }, 'ilam-tea-250g')).toBe(0);
  });

  it('treats unknown ids as zero stock', () => {
    expect(availableFor([], {}, 'ghost-sku')).toBe(0);
  });
});

describe('maxAddable', () => {
  it('equals available stock for the requested variant', () => {
    expect(maxAddable([], stock, 'waiwai-5pack', 1)).toBe(10);
  });

  it('accounts for existing lines of every variant', () => {
    const lines = linesFrom([['waiwai-5pack', 0, 4]], stock);
    expect(maxAddable(lines, stock, 'waiwai-5pack', 1)).toBe(6);
  });

  it('throws for an unknown variant through catalog validation', () => {
    expect(() => maxAddable([], stock, 'waiwai-5pack', 9)).toThrow();
  });
});

describe('switchVariant', () => {
  it('moves the whole line to the other variant and drops the empty source', () => {
    const lines = linesFrom([['waiwai-5pack', 0, 3]], stock);
    const result = switchVariant(lines, stock, 'waiwai-5pack', 0, 1);
    expect(result.ok).toBe(true);
    expect(result.lines).toEqual([{ id: 'waiwai-5pack', vIdx: 1, qty: 3 }]);
  });

  it('merges into an existing target line', () => {
    const lines = linesFrom([['waiwai-5pack', 0, 3], ['waiwai-5pack', 1, 2]], stock);
    const result = switchVariant(lines, stock, 'waiwai-5pack', 0, 1);
    expect(result.ok).toBe(true);
    expect(result.lines).toEqual([{ id: 'waiwai-5pack', vIdx: 1, qty: 5 }]);
  });

  it('moves a partial qty and keeps both lines', () => {
    const lines = linesFrom([['waiwai-5pack', 0, 5]], stock);
    const result = switchVariant(lines, stock, 'waiwai-5pack', 0, 1, 2);
    expect(result.ok).toBe(true);
    expect(result.lines).toEqual([
      { id: 'waiwai-5pack', vIdx: 0, qty: 3 },
      { id: 'waiwai-5pack', vIdx: 1, qty: 2 },
    ]);
  });

  it('never changes the per-SKU committed sum', () => {
    const lines = linesFrom([['waiwai-5pack', 0, 7]], stock);
    const result = switchVariant(lines, stock, 'waiwai-5pack', 0, 1, 4);
    if (!result.ok) throw new Error('switch rejected');
    const total = result.lines.reduce((sum, line) => (line.id === 'waiwai-5pack' ? sum + line.qty : sum), 0);
    expect(total).toBe(7);
  });

  it('preserves other SKUs untouched', () => {
    const lines = linesFrom([['waiwai-5pack', 0, 2], ['ilam-tea-250g', 0, 1]], stock);
    const result = switchVariant(lines, stock, 'waiwai-5pack', 0, 1);
    if (!result.ok) throw new Error('switch rejected');
    expect(result.lines).toContainEqual({ id: 'ilam-tea-250g', vIdx: 0, qty: 1 });
  });

  it('rejects when there is no source line', () => {
    const result = switchVariant([], stock, 'waiwai-5pack', 0, 1);
    expect(result.ok).toBe(false);
  });

  it('rejects a move larger than the source line', () => {
    const lines = linesFrom([['waiwai-5pack', 0, 2]], stock);
    expect(switchVariant(lines, stock, 'waiwai-5pack', 0, 1, 3).ok).toBe(false);
  });

  it('rejects a zero or negative move', () => {
    const lines = linesFrom([['waiwai-5pack', 0, 2]], stock);
    expect(switchVariant(lines, stock, 'waiwai-5pack', 0, 1, 0).ok).toBe(false);
    expect(switchVariant(lines, stock, 'waiwai-5pack', 0, 1, -1).ok).toBe(false);
  });

  it('rejects an over-committed input cart instead of amplifying it', () => {
    expect(switchVariant([{ id: 'ilam-tea-250g', vIdx: 0, qty: 5 }], { 'ilam-tea-250g': 3 }, 'ilam-tea-250g', 0, 1).ok).toBe(false);
  });

  it('throws for unknown variants via catalog validation', () => {
    expect(() => switchVariant([], stock, 'waiwai-5pack', 0, 9)).toThrow();
    expect(() => switchVariant([], stock, 'waiwai-5pack', -1, 1)).toThrow();
  });
});

describe('lineDetail', () => {
  it('returns variant label, unit price, and line total', () => {
    expect(lineDetail({ id: 'waiwai-5pack', vIdx: 1, qty: 2 })).toEqual({ label: '12-pack', unitPrice: 220, lineTotal: 440 });
  });

  it('throws for an unknown variant', () => {
    expect(() => lineDetail({ id: 'waiwai-5pack', vIdx: 7, qty: 1 })).toThrow();
  });
});
