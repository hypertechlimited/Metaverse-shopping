/**
 * Stock movement ledger — append-only history of how every unit entered or
 * left the pasal. Pure data over `(skuId, kind, delta, ts)`: no DOM, no
 * Three.js, no persistence (src/engine/archive.js owns storage). Operational
 * stock truth stays the `stockMap` in the store; the ledger is the replayable
 * audit trail that Phase S will later lift into Postgres.
 */

import { getSku } from './catalog.js';

/** @typedef {'initial' | 'restock' | 'sale'} MovementKind */

/** @typedef {{ skuId: string, kind: MovementKind, delta: number, ts: number }} Movement */

/** Low-stock highlight: current stock under 20% of the catalog initial. */
export const LOW_STOCK_RATIO = 0.2;

/** Upper bound for the displayed movement history slice. */
export const LEDGER_HISTORY_LIMIT = 50;

const MOVEMENT_KINDS = /** @type {const} */ ({ INITIAL: 'initial', RESTOCK: 'restock', SALE: 'sale' });

/**
 * @param {string} skuId
 * @param {MovementKind} kind
 * @param {number} delta signed integer — restock positive, sale negative
 * @param {number} ts epoch ms
 * @returns {Movement}
 */
export function makeMovement(skuId, kind, delta, ts) {
  getSku(skuId);
  if (kind !== MOVEMENT_KINDS.INITIAL && kind !== MOVEMENT_KINDS.RESTOCK && kind !== MOVEMENT_KINDS.SALE) {
    throw new Error(`unknown movement kind: ${kind}`);
  }
  if (!Number.isInteger(delta) || delta === 0) {
    throw new Error('movement delta must be a non-zero integer');
  }
  if (kind === MOVEMENT_KINDS.RESTOCK && delta < 0) {
    throw new Error('restock delta must be positive');
  }
  if (kind === MOVEMENT_KINDS.SALE && delta > 0) {
    throw new Error('sale delta must be negative');
  }
  if (!Number.isFinite(ts) || ts < 0) {
    throw new Error('movement ts must be a finite epoch');
  }
  return { skuId, kind, delta, ts };
}

/** @param {Record<string, number>} stockMap @param {number} ts @returns {Movement[]} one entry per stocked SKU, catalog order */
export function initialMovements(stockMap, ts) {
  /** @type {Movement[]} */
  const movements = [];
  for (const [skuId, delta] of Object.entries(stockMap)) {
    if (!Number.isInteger(delta) || delta <= 0) continue;
    try {
      movements.push(makeMovement(skuId, MOVEMENT_KINDS.INITIAL, delta, ts));
    } catch {
      continue;
    }
  }
  return movements;
}

/** @param {string} skuId @param {number} qty @param {number} ts @returns {Movement} */
export function restockMovement(skuId, qty, ts) {
  if (!Number.isInteger(qty) || qty < 1) {
    throw new Error('restock requires a positive integer qty');
  }
  return makeMovement(skuId, MOVEMENT_KINDS.RESTOCK, qty, ts);
}

/**
 * @param {Record<string, number>} stockDelta negative deltas from `checkoutCart`
 * @param {number} ts
 * @returns {Movement[]}
 */
export function saleMovements(stockDelta, ts) {
  /** @type {Movement[]} */
  const movements = [];
  for (const [skuId, delta] of Object.entries(stockDelta)) {
    if (!Number.isInteger(delta) || delta >= 0) continue;
    try {
      movements.push(makeMovement(skuId, MOVEMENT_KINDS.SALE, delta, ts));
    } catch {
      continue;
    }
  }
  return movements;
}

/**
 * Fail-soft rehydration of a persisted ledger: unknown SKUs, wrong kinds,
 * non-integer deltas and stale timestamps are dropped, order preserved.
 *
 * @param {unknown} raw
 * @returns {Movement[]}
 */
export function sanitizeMovements(raw) {
  if (!Array.isArray(raw)) return [];
  /** @type {Movement[]} */
  const movements = [];
  for (const entry of raw) {
    if (entry === null || typeof entry !== 'object') continue;
    const candidate = /** @type {Record<string, unknown>} */ (entry);
    try {
      movements.push(makeMovement(
        typeof candidate.skuId === 'string' ? candidate.skuId : '',
        /** @type {MovementKind} */ (candidate.kind),
        typeof candidate.delta === 'number' ? candidate.delta : Number.NaN,
        typeof candidate.ts === 'number' ? candidate.ts : Number.NaN,
      ));
    } catch {
      continue;
    }
  }
  return movements;
}

/** @param {Movement[]} movements @param {string} skuId @returns {Movement[]} */
export function movementsForSku(movements, skuId) {
  return movements.filter((movement) => movement.skuId === skuId);
}

/**
 * Replay the ledger on top of a base stock map — the integrity check that
 * goldens run: initial + restocks + sales must reproduce the stockMap.
 *
 * @param {Movement[]} movements chronological
 * @param {Record<string, number>} baseStockMap
 * @param {number} [maxStock] shelf cap applied to every SKU (99 per seedStockMap)
 * @returns {Record<string, number>}
 */
export function replayStock(movements, baseStockMap, maxStock = 99) {
  /** @type {Record<string, number>} */
  const replay = { ...baseStockMap };
  for (const movement of movements) {
    const current = replay[movement.skuId] ?? 0;
    replay[movement.skuId] = Math.min(maxStock, Math.max(0, current + movement.delta));
  }
  return replay;
}

/** @param {string} skuId @param {number} current @returns {boolean} */
export function isLowStock(skuId, current) {
  const sku = getSku(skuId);
  if (sku.stock <= 0) return false;
  return current < sku.stock * LOW_STOCK_RATIO;
}
