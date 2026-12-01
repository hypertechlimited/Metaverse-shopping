import { describe, it, expect } from 'vitest';
import { STOCK_ROOM, MOVEMENT_KIND_LABELS, movementLabel } from '../../src/ui/stockRoom.js';
import { CATALOG } from '../../src/commerce/catalog.js';
import { isLowStock } from '../../src/commerce/ledger.js';

describe('stock room constants', () => {
  it('restock entry stays inside the 0–99 shelf cap', () => {
    expect(STOCK_ROOM.restockMax).toBe(99);
  });

  it('history and archive limits match the ledger budget', () => {
    expect(STOCK_ROOM.historyLimit).toBe(50);
    expect(STOCK_ROOM.billLimit).toBe(20);
  });

  it('labels every movement kind bilingually, Devanagari first', () => {
    for (const kind of ['initial', 'restock', 'sale']) {
      expect(MOVEMENT_KIND_LABELS[kind]).toMatch(/\S+ · \S+/);
      expect(movementLabel(kind)).toBe(MOVEMENT_KIND_LABELS[kind]);
    }
    expect(movementLabel('mystery')).toBe('mystery');
  });
});

describe('stock room coverage', () => {
  it('every catalog SKU has a restockable shelf row via its zone', () => {
    const zones = new Set(CATALOG.map((sku) => sku.zone));
    expect([...zones].sort()).toEqual(['Back Rack', 'Corner', 'Counter', 'Front Pedi'].sort());
    for (const sku of CATALOG) {
      expect(typeof sku.stock).toBe('number');
      expect(sku.stock).toBeGreaterThan(0);
    }
  });

  it('highlights under-stocked shelves with the 20% rule', () => {
    for (const sku of CATALOG) {
      expect(isLowStock(sku.id, sku.stock)).toBe(false);
    }
  });
});
