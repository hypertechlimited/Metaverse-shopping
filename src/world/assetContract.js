/**
 * Drop-in asset factory contract — the pure half of the authored-visual tier.
 *
 * Authored product assets are single-mesh binary glTF files (`.glb`) with
 * vertex colors (COLOR_0), one primitive, one material, no textures, and no
 * animations. They must be authored in meters, Y-up, base-center origin
 * (y = 0 at the resting surface, x/z centered), front facing +Z, and stay
 * within the footprint of the procedural `ThumbShape` they upgrade. The
 * runtime half (`world/productAssets.js`) loads them with the vendored
 * GLTFLoader and hands normalized geometries to `world/products.js`, which
 * swaps them over the procedural hero facings; any load failure leaves the
 * procedural visual in place (fail-soft, visual tier only).
 */

import { CATALOG } from '../commerce/catalog.js';
import { SHAPE_HEIGHTS } from './shelfPlanogram.js';
import { THUMBS } from './thumbs.js';

/** @type {Record<string, string>} sku id → relative glb url (Pages-subpath safe) */
export const ASSET_MANIFEST = {
  'waiwai-5pack': 'assets/products/waiwai-5pack.glb',
  'ilam-tea-250g': 'assets/products/ilam-tea-250g.glb',
  'gungdi-ghee': 'assets/products/gungdi-ghee.glb',
  'marsyangdi-rice-5kg': 'assets/products/marsyangdi-rice-5kg.glb',
  'toriko-tel-1l': 'assets/products/toriko-tel-1l.glb',
};

/** @returns {string[]} manifest sku ids in catalog order */
export function heroSkuIds() {
  return Object.keys(ASSET_MANIFEST);
}

/** @param {string} skuId @returns {number} target world height in meters for the authored hero */
export function heroTargetHeight(skuId) {
  const sku = CATALOG.find((entry) => entry.id === skuId);
  const spec = sku ? THUMBS[sku.art] : undefined;
  if (!spec) throw new Error(`no thumb spec for sku: ${skuId}`);
  return SHAPE_HEIGHTS[spec.shape];
}

/** @param {string} skuId @returns {string} catalog art key for the hero sku */
function skuArtKey(skuId) {
  const sku = CATALOG.find((entry) => entry.id === skuId);
  if (!sku) throw new Error(`unknown hero sku: ${skuId}`);
  return sku.art;
}

/**
 * Validates a manifest for runtime loading: ids must map to known heroes and
 * urls must be relative, in-repo paths (no protocol, no authority, no `..`).
 * @param {Record<string, string>} manifest
 * @returns {{ ok: boolean, errors: string[] }}
 */
export function validateManifest(manifest) {
  /** @type {string[]} */
  const errors = [];
  for (const [skuId, url] of Object.entries(manifest)) {
    try {
      skuArtKey(skuId);
    } catch {
      errors.push(`unknown hero sku: ${skuId}`);
      continue;
    }
    if (typeof url !== 'string' || url.length === 0) {
      errors.push(`empty url for: ${skuId}`);
      continue;
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith('//')) {
      errors.push(`absolute or protocol url for ${skuId}: ${url}`);
      continue;
    }
    if (url.includes('..') || url.startsWith('/')) {
      errors.push(`url escapes the repo for ${skuId}: ${url}`);
    }
  }
  return { ok: errors.length === 0, errors };
}

/** @typedef {{ min: { x: number, y: number, z: number }, max: { x: number, y: number, z: number } }} AssetBox */

/**
 * Pure normalization plan for an authored asset: uniform scale so the asset's
 * bbox height matches the target, plus a translation that drops the scaled
 * bbox onto the base plane (y = 0) and centers it on x/z. The factory bakes
 * this transform into the geometry before hand-off.
 * @param {AssetBox} box axis-aligned bbox of the loaded geometry
 * @param {number} targetHeight world height in meters
 * @returns {{ scale: number, offsetX: number, offsetY: number, offsetZ: number }}
 */
export function normalizePlan(box, targetHeight) {
  const height = box.max.y - box.min.y;
  if (!Number.isFinite(height) || height <= 0 || !Number.isFinite(targetHeight) || targetHeight <= 0) {
    return { scale: 1, offsetX: 0, offsetY: 0, offsetZ: 0 };
  }
  const scale = targetHeight / height;
  const offsetX = -((box.min.x + box.max.x) / 2) * scale;
  const offsetY = -box.min.y * scale;
  const offsetZ = -((box.min.z + box.max.z) / 2) * scale;
  return { scale, offsetX, offsetY, offsetZ };
}
