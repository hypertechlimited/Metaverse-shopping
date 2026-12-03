/**
 * Checkout depth — pure helpers over `(lines, stockMap)` beside `cart.js`.
 * No DOM, no Three.js: these answer "how much of this SKU can still go in the
 * jhola" and "move qty between a SKU's variant lines" without touching state.
 * Stock is per-SKU across all of a SKU's variants (schema-pinned in
 * docs/ARCHITECTURE.md), so every quantity decision here sums committed qty
 * across every line of the same id.
 */

import { getVariant, variantPrice } from './catalog.js';

/** @typedef {import('./cart.js').CartLine} CartLine */

/** @typedef {{ ok: true, lines: CartLine[] } | { ok: false, reason: 'oversell', lines: CartLine[] }} VariantSwitchResult */

/**
 * Units of `id` still free to commit: shelf stock minus everything already in
 * the jhola across all of the SKU's variant lines. Never negative.
 *
 * @param {CartLine[]} lines
 * @param {Record<string, number>} stockMap
 * @param {string} id
 * @returns {number}
 */
export function availableFor(lines, stockMap, id) {
  let committed = 0;
  for (const line of lines) {
    if (line.id === id) committed += line.qty;
  }
  return Math.max(0, (stockMap[id] ?? 0) - committed);
}

/**
 * Largest single add that keeps the per-SKU oversell guard satisfied. The
 * caller passes the variant being added so unknown ids/variants still throw
 * through catalog validation.
 *
 * @param {CartLine[]} lines
 * @param {Record<string, number>} stockMap
 * @param {string} id
 * @param {number} vIdx
 * @returns {number}
 */
export function maxAddable(lines, stockMap, id, vIdx) {
  getVariant(id, vIdx);
  return availableFor(lines, stockMap, id);
}

/**
 * Move `qty` units of `id` from one variant line to another of the same SKU.
 * The per-SKU committed sum is invariant by construction, so a switch can
 * never create an oversell that did not already exist — validation still runs
 * against the shelf so a corrupted input cart is rejected, not amplified.
 * Merges into an existing target line, drops a source line that reaches 0,
 * and keeps relative line order stable for display.
 *
 * @param {CartLine[]} lines
 * @param {Record<string, number>} stockMap
 * @param {string} id
 * @param {number} fromVIdx
 * @param {number} toVIdx
 * @param {number} [qty] defaults to the whole source line
 * @returns {VariantSwitchResult}
 */
export function switchVariant(lines, stockMap, id, fromVIdx, toVIdx, qty) {
  getVariant(id, fromVIdx);
  getVariant(id, toVIdx);
  const source = lines.find((line) => line.id === id && line.vIdx === fromVIdx);
  if (!source) return { ok: false, reason: 'oversell', lines };
  const move = qty ?? source.qty;
  if (!Number.isInteger(move) || move < 1 || move > source.qty) {
    return { ok: false, reason: 'oversell', lines };
  }
  let committed = 0;
  for (const line of lines) {
    if (line.id === id) committed += line.qty;
  }
  if (committed > (stockMap[id] ?? 0)) {
    return { ok: false, reason: 'oversell', lines };
  }
  /** @type {CartLine[]} */
  const next = [];
  for (const line of lines) {
    if (line.id !== id) {
      next.push(line);
      continue;
    }
    if (line.vIdx === fromVIdx) {
      const remaining = line.qty - move;
      if (remaining > 0) next.push({ id: line.id, vIdx: line.vIdx, qty: remaining });
      continue;
    }
    if (line.vIdx === toVIdx) {
      next.push({ id: line.id, vIdx: line.vIdx, qty: line.qty + move });
      continue;
    }
    next.push(line);
  }
  if (!next.some((line) => line.id === id && line.vIdx === toVIdx)) {
    next.push({ id, vIdx: toVIdx, qty: move });
  }
  return { ok: true, lines: next };
}

/**
 * Per-line display facts for the jhola list: the variant label, unit price,
 * and line total of one cart line. Read-only; pricing stays integer rupees.
 *
 * @param {CartLine} line
 * @returns {{ label: string, unitPrice: number, lineTotal: number }}
 */
export function lineDetail(line) {
  const variant = getVariant(line.id, line.vIdx);
  const unitPrice = variantPrice(line.id, line.vIdx);
  return { label: variant.label, unitPrice, lineTotal: unitPrice * line.qty };
}
