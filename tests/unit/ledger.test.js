import { describe, it, expect } from 'vitest';
import {
  makeMovement,
  initialMovements,
  restockMovement,
  saleMovements,
  sanitizeMovements,
  movementsForSku,
  replayStock,
  isLowStock,
  LOW_STOCK_RATIO,
  LEDGER_HISTORY_LIMIT,
} from '../../src/commerce/ledger.js';
import { initialStockMap, getSku } from '../../src/commerce/catalog.js';
import { checkoutCart } from '../../src/commerce/cart.js';

describe('movement construction', () => {
  it('builds a valid restock movement', () => {
    const movement = makeMovement('waiwai-5pack', 'restock', 12, 1700000000000);
    expect(movement).toEqual({ skuId: 'waiwai-5pack', kind: 'restock', delta: 12, ts: 1700000000000 });
  });

  it('rejects unknown SKUs', () => {
    expect(() => makeMovement('moon-rock', 'restock', 1, 1)).toThrow(/unknown sku/);
  });

  it('rejects unknown kinds', () => {
    expect(() => makeMovement('waiwai-5pack', /** @type {any} */ ('steal'), 1, 1)).toThrow(/movement kind/);
  });

  it('rejects zero and non-integer deltas', () => {
    expect(() => makeMovement('waiwai-5pack', 'restock', 0, 1)).toThrow(/non-zero integer/);
    expect(() => makeMovement('waiwai-5pack', 'restock', 1.5, 1)).toThrow(/non-zero integer/);
  });

  it('keeps restock positive and sale negative', () => {
    expect(() => makeMovement('waiwai-5pack', 'restock', -2, 1)).toThrow(/restock delta/);
    expect(() => makeMovement('waiwai-5pack', 'sale', 2, 1)).toThrow(/sale delta/);
    expect(() => makeMovement('waiwai-5pack', 'initial', -2, 1)).not.toThrow();
  });

  it('rejects non-finite timestamps', () => {
    expect(() => makeMovement('waiwai-5pack', 'sale', -1, Number.NaN)).toThrow(/epoch/);
  });
});

describe('initial and sale movements', () => {
  it('seeds one initial movement per stocked SKU in catalog order', () => {
    const stockMap = initialStockMap();
    const movements = initialMovements(stockMap, 1000);
    expect(movements).toHaveLength(17);
    expect(movements[0]).toEqual({ skuId: 'waiwai-5pack', kind: 'initial', delta: 48, ts: 1000 });
  });

  it('skips empty shelves when seeding initial movements', () => {
    const movements = initialMovements({ 'waiwai-5pack': 0, 'ilam-tea-250g': 20 }, 1000);
    expect(movements).toHaveLength(1);
    expect(movements[0].skuId).toBe('ilam-tea-250g');
  });

  it('derives sale movements from a checkout stockDelta', () => {
    const lines = [
      { id: 'waiwai-5pack', vIdx: 0, qty: 2 },
      { id: 'ilam-tea-250g', vIdx: 0, qty: 1 },
    ];
    const result = checkoutCart(lines, initialStockMap(), {});
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const movements = saleMovements(result.stockDelta, 2000);
    expect(movements).toEqual([
      { skuId: 'waiwai-5pack', kind: 'sale', delta: -2, ts: 2000 },
      { skuId: 'ilam-tea-250g', kind: 'sale', delta: -1, ts: 2000 },
    ]);
  });

  it('restock requires a positive integer qty', () => {
    expect(() => restockMovement('waiwai-5pack', 0, 1)).toThrow(/positive integer/);
    expect(restockMovement('waiwai-5pack', 5, 1).delta).toBe(5);
  });
});

describe('sanitizeMovements', () => {
  it('keeps valid entries in order', () => {
    const raw = [{ skuId: 'waiwai-5pack', kind: 'restock', delta: 3, ts: 5 }];
    expect(sanitizeMovements(raw)).toEqual([{ skuId: 'waiwai-5pack', kind: 'restock', delta: 3, ts: 5 }]);
  });

  it('drops unknown SKUs, kinds, deltas and malformed rows without throwing', () => {
    const raw = [
      null,
      'nope',
      { skuId: 'moon-rock', kind: 'restock', delta: 1, ts: 1 },
      { skuId: 'waiwai-5pack', kind: 'restock', delta: 0, ts: 1 },
      { skuId: 'waiwai-5pack', kind: 'gold', delta: 1, ts: 1 },
      { skuId: 'waiwai-5pack', kind: 'restock', delta: 1, ts: 'yesterday' },
      { skuId: 'waiwai-5pack', kind: 'restock', delta: 4, ts: 9 },
    ];
    expect(sanitizeMovements(raw)).toEqual([{ skuId: 'waiwai-5pack', kind: 'restock', delta: 4, ts: 9 }]);
  });

  it('returns an empty ledger for non-arrays', () => {
    expect(sanitizeMovements(undefined)).toEqual([]);
    expect(sanitizeMovements({ skuId: 'waiwai-5pack' })).toEqual([]);
  });
});

describe('ledger integrity — replay reproduces the stockMap', () => {
  it('replays initial + restock + sale onto the base map', () => {
    const base = initialStockMap();
    const restock = restockMovement('waiwai-5pack', 12, 1000);
    const saleLines = [{ id: 'waiwai-5pack', vIdx: 0, qty: 5 }];
    const checkout = checkoutCart(saleLines, base, {});
    if (!checkout.ok) throw new Error('checkout must succeed');
    const sales = saleMovements(checkout.stockDelta, 2000);
    const replay = replayStock([restock, ...sales], base);
    expect(replay['waiwai-5pack']).toBe(48 + 12 - 5);
    expect(replay['ilam-tea-250g']).toBe(getSku('ilam-tea-250g').stock);
  });

  it('clamps replays to the 0–99 shelf range', () => {
    const replay = replayStock(
      [restockMovement('waiwai-5pack', 200, 1), makeMovement('ilam-tea-250g', 'sale', -999, 2)],
      initialStockMap(),
    );
    expect(replay['waiwai-5pack']).toBe(99);
    expect(replay['ilam-tea-250g']).toBe(0);
  });

  it('filters movements per SKU', () => {
    const movements = [
      restockMovement('waiwai-5pack', 3, 1),
      restockMovement('ilam-tea-250g', 4, 2),
    ];
    expect(movementsForSku(movements, 'waiwai-5pack')).toHaveLength(1);
  });
});

describe('low-stock highlight', () => {
  it('uses 20% of the catalog initial as the threshold', () => {
    expect(LOW_STOCK_RATIO).toBe(0.2);
    expect(LEDGER_HISTORY_LIMIT).toBe(50);
    expect(isLowStock('gungdi-ghee', 1)).toBe(true);
    expect(isLowStock('gungdi-ghee', 2)).toBe(false);
    expect(isLowStock('waiwai-5pack', 9)).toBe(true);
    expect(isLowStock('waiwai-5pack', 10)).toBe(false);
  });
});
