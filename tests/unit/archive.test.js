import { describe, it, expect } from 'vitest';
import { createArchive } from '../../src/engine/archive.js';
import { initialStockMap } from '../../src/commerce/catalog.js';
import { initialMovements, restockMovement } from '../../src/commerce/ledger.js';

/** @returns {IDBFactory} minimal in-memory IndexedDB covering open/upgrade/put/getAll */
function fakeIdbFactory() {
  /** @type {Map<string, Map<string, unknown[]>>} */
  const databases = new Map();

  /** @param {Map<string, unknown[]>} stores @returns {any} */
  function makeDatabase(stores) {
    return {
      objectStoreNames: { contains: (/** @type {string} */ name) => stores.has(name) },
      createObjectStore: (/** @type {string} */ name) => { stores.set(name, []); },
      transaction: (/** @type {string} */ name) => {
        const rows = /** @type {unknown[]} */ (stores.get(name) ?? []);
        /** @param {unknown} value @returns {any} */
        const makeRequest = (value) => {
          const request = /** @type {any} */ ({ result: value, error: null });
          return request;
        };
        return {
          objectStore: () => ({
            put: (/** @type {unknown} */ value) => {
              rows.push(value);
              return makeRequest(value);
            },
            getAll: () => makeRequest([...rows]),
          }),
          set oncomplete(/** @type {() => void} */ handler) { queueMicrotask(handler); },
          onabort: null,
          onerror: null,
          error: null,
        };
      },
      close: () => {},
    };
  }

  return /** @type {IDBFactory} */ (/** @type {any} */ ({
    open: (/** @type {string} */ name) => {
      const request = /** @type {any} */ ({ result: null, error: null, onupgradeneeded: null, onsuccess: null, onblocked: null });
      queueMicrotask(() => {
        if (!databases.has(name)) databases.set(name, new Map());
        const stores = /** @type {Map<string, unknown[]>} */ (databases.get(name));
        const upgraded = stores.size === 0;
        request.result = makeDatabase(stores);
        if (upgraded && request.onupgradeneeded) request.onupgradeneeded({ target: request });
        queueMicrotask(() => request.onsuccess?.({ target: request }));
      });
      return request;
    },
  }));
}

/** @returns {IDBFactory} a factory whose open always fails */
function brokenIdbFactory() {
  return /** @type {IDBFactory} */ (/** @type {any} */ ({
    open: () => {
      const request = /** @type {any} */ ({ result: null, error: new Error('blocked'), onsuccess: null, onupgradeneeded: null, onblocked: null });
      queueMicrotask(() => request.onerror?.({ target: request }));
      return request;
    },
  }));
}

describe('archive without IndexedDB (memory fallback)', () => {
  it('keeps movements and bills in memory and reports persistence as failed', async () => {
    const archive = createArchive(null);
    const movements = initialMovements({ 'waiwai-5pack': 48 }, 1000);
    await expect(archive.appendMovements(movements)).resolves.toBe(false);
    await expect(archive.listMovements(10)).resolves.toEqual([
      { skuId: 'waiwai-5pack', kind: 'initial', delta: 48, ts: 1000 },
    ]);
    const bill = {
      orderId: 'SM-TEST1',
      dateIso: '2025-01-01T00:00:00.000Z',
      visitorName: 'Aarav',
      lines: [],
      summary: {
        subtotal: 95, qrDiscount: 0, namasteDiscount: 0, patanDiscount: 0,
        discountTotal: 0, deliveryFee: 50, total: 145, appliedPromos: [], rejectedPromos: [],
      },
    };
    await expect(archive.archiveBill(bill)).resolves.toBe(false);
    await expect(archive.listBills(5)).resolves.toEqual([bill]);
    archive.dispose();
  });

  it('lists movements latest-first and honours the limit', async () => {
    const archive = createArchive(null);
    await archive.appendMovements([
      restockMovement('waiwai-5pack', 3, 1000),
      restockMovement('waiwai-5pack', 4, 2000),
      restockMovement('ilam-tea-250g', 5, 3000),
    ]);
    const latest = await archive.listMovements(2);
    expect(latest.map((movement) => movement.ts)).toEqual([3000, 2000]);
    archive.dispose();
  });

  it('round-trips bills newest-first and deduplicates by orderId', async () => {
    const archive = createArchive(null);
    /** @param {string} orderId @param {string} dateIso */
    const bill = (orderId, dateIso) => ({
      orderId, dateIso, visitorName: '', lines: [],
      summary: { subtotal: 0, qrDiscount: 0, namasteDiscount: 0, patanDiscount: 0, discountTotal: 0, deliveryFee: 0, total: 0, appliedPromos: [], rejectedPromos: [] },
    });
    await archive.archiveBill(bill('SM-A', '2025-01-01T00:00:00.000Z'));
    await archive.archiveBill(bill('SM-B', '2025-02-01T00:00:00.000Z'));
    await archive.archiveBill(bill('SM-A', '2025-01-01T00:00:00.000Z'));
    const bills = await archive.listBills(10);
    expect(bills.map((entry) => entry.orderId)).toEqual(['SM-B', 'SM-A']);
    archive.dispose();
  });

  it('ignores malformed movements and bills', async () => {
    const archive = createArchive(null);
    await expect(archive.appendMovements([])).resolves.toBe(false);
    await expect(archive.archiveBill(/** @type {any} */ ({ nope: true }))).resolves.toBe(false);
    await expect(archive.listMovements()).resolves.toEqual([]);
    await expect(archive.listBills()).resolves.toEqual([]);
    archive.dispose();
  });
});

describe('archive on IndexedDB', () => {
  it('persists movements and bills across archive instances', async () => {
    const factory = fakeIdbFactory();
    const first = createArchive(factory);
    await first.appendMovements(initialMovements(initialStockMap(), 1000));
    await first.archiveBill({
      orderId: 'SM-TEST2',
      dateIso: '2025-03-01T00:00:00.000Z',
      visitorName: 'Sita',
      lines: [],
      summary: {
        subtotal: 95, qrDiscount: 0, namasteDiscount: 0, patanDiscount: 0,
        discountTotal: 0, deliveryFee: 50, total: 145, appliedPromos: [], rejectedPromos: [],
      },
    });
    first.dispose();

    const second = createArchive(factory);
    const movements = await second.listMovements(50);
    expect(movements).toHaveLength(17);
    expect(movements[0].kind).toBe('initial');
    const bills = await second.listBills(10);
    expect(bills.map((entry) => entry.orderId)).toEqual(['SM-TEST2']);
    second.dispose();
  });

  it('falls back to memory when the database cannot open', async () => {
    const archive = createArchive(brokenIdbFactory());
    const movements = [restockMovement('waiwai-5pack', 2, 1000)];
    await expect(archive.appendMovements(movements)).resolves.toBe(false);
    await expect(archive.listMovements(5)).resolves.toEqual(movements);
    archive.dispose();
  });
});
