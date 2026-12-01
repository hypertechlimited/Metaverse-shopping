/**
 * Shelf locator — pure "where is it?" math over the single geometry truth in
 * `world/layout.js`. No DOM, no Three.js: the caller walks and highlights.
 * +x is east, -z is north (three.js ground plane).
 */

import { PRODUCT_SPOTS, ZONES } from '../world/layout.js';
import { getSku } from '../commerce/catalog.js';

/** @type {Record<string, { np: string, en: string }>} eight compass sectors */
export const DIRECTION_LABELS = {
  N: { np: 'उत्तर', en: 'north' },
  NE: { np: 'उत्तर-पूर्व', en: 'north-east' },
  E: { np: 'पूर्व', en: 'east' },
  SE: { np: 'दक्षिण-पूर्व', en: 'south-east' },
  S: { np: 'दक्षिण', en: 'south' },
  SW: { np: 'दक्षिण-पश्चिम', en: 'south-west' },
  W: { np: 'पश्चिम', en: 'west' },
  NW: { np: 'उत्तर-पश्चिम', en: 'north-west' },
};

/**
 * @param {number} dx east-west offset to the shelf
 * @param {number} dz north-south offset to the shelf
 * @returns {{ np: string, en: string }}
 */
export function bearingDirection(dx, dz) {
  if (dx === 0 && dz === 0) return DIRECTION_LABELS.N;
  const degrees = (Math.atan2(dx, -dz) * 180) / Math.PI;
  const normalized = (degrees + 360) % 360;
  const sector = Math.round(normalized / 45) % 8;
  const keys = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return DIRECTION_LABELS[keys[sector]];
}

/**
 * @param {number} fromX
 * @param {number} fromZ
 * @param {number} toX
 * @param {number} toZ
 * @returns {{ distanceM: number, directionNp: string, directionEn: string }}
 */
export function describeWalk(fromX, fromZ, toX, toZ) {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  const direction = bearingDirection(dx, dz);
  return {
    distanceM: Math.round(Math.hypot(dx, dz) * 10) / 10,
    directionNp: direction.np,
    directionEn: direction.en,
  };
}

/**
 * @param {string} id sku id
 * @param {number} fromX
 * @param {number} fromZ
 * @returns {{ spot: [number, number, number], zoneLabel: string, zoneNp: string, distanceM: number, directionNp: string, directionEn: string }}
 */
export function locateSku(id, fromX, fromZ) {
  const sku = getSku(id);
  const spot = PRODUCT_SPOTS[id];
  if (!spot) throw new Error(`no shelf spot for sku: ${id}`);
  const zone = ZONES[sku.zone];
  if (!zone) throw new Error(`unknown zone for sku: ${id}`);
  return {
    spot,
    zoneLabel: zone.label,
    zoneNp: zone.np,
    ...describeWalk(fromX, fromZ, spot[0], spot[2]),
  };
}
