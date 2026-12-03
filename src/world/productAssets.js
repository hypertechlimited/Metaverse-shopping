/**
 * Authored-asset runtime — loads the `assetContract.js` manifest with the
 * vendored GLTFLoader, normalizes each result against the pure
 * `normalizePlan`, and hands out baked `BufferGeometry`s (base-center origin,
 * target height, vertex colors) for `world/products.js` to swap over the
 * procedural hero facings. Fail-soft: any load or parse failure resolves to
 * `null` for that sku so the procedural visual tier stays in place.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ASSET_MANIFEST, heroTargetHeight, normalizePlan, validateManifest } from './assetContract.js';

/** @typedef {{ load: () => Promise<{ loaded: string[], failed: string[] }>, geometryOf: (skuId: string) => THREE.BufferGeometry | null, dispose: () => void }} AssetFactory */

/**
 * @param {object} [spec]
 * @param {Record<string, string>} [spec.manifest] injectable manifest for tests
 * @returns {{
 *   load: () => Promise<{ loaded: string[], failed: string[] }>,
 *   geometryOf: (skuId: string) => THREE.BufferGeometry | null,
 *   dispose: () => void,
 * }}
 */
export function createProductAssetFactory(spec = {}) {
  const manifest = spec.manifest ?? ASSET_MANIFEST;
  /** @type {Map<string, THREE.BufferGeometry>} */
  const geometries = new Map();
  /** @type {THREE.Object3D[]} */
  const residue = [];
  let disposed = false;

  const check = validateManifest(manifest);
  if (!check.ok) return { load: async () => ({ loaded: [], failed: Object.keys(manifest) }), geometryOf: () => null, dispose: () => {} };

  const loader = new GLTFLoader();

  /** @param {string} skuId @param {string} url @returns {Promise<THREE.BufferGeometry | null>} */
  const loadOne = async (skuId, url) => {
    if (disposed) return null;
    try {
      const gltf = await loader.loadAsync(url);
      if (disposed) return null;
      const geometry = extractGeometry(gltf.scene);
      if (!geometry) return null;
      const plan = normalizePlan(boxOf(geometry), heroTargetHeight(skuId));
      geometry.scale(plan.scale, plan.scale, plan.scale);
      geometry.translate(plan.offsetX, plan.offsetY, plan.offsetZ);
      residue.push(gltf.scene);
      return geometry;
    } catch {
      return null;
    }
  };

  return {
    async load() {
      const settled = await Promise.allSettled(Object.entries(manifest).map(([skuId, url]) => loadOne(skuId, url)));
      /** @type {string[]} */
      const loaded = [];
      /** @type {string[]} */
      const failed = [];
      Object.keys(manifest).forEach((skuId, index) => {
        const result = settled[index];
        if (result && result.status === 'fulfilled' && result.value) {
          geometries.set(skuId, result.value);
          loaded.push(skuId);
        } else {
          failed.push(skuId);
        }
      });
      return { loaded, failed };
    },
    geometryOf(skuId) {
      return geometries.get(skuId) ?? null;
    },
    dispose() {
      disposed = true;
      for (const geometry of geometries.values()) geometry.dispose();
      geometries.clear();
      for (const scene of residue) disposeTree(scene);
      residue.length = 0;
    },
  };
}

/** @param {THREE.Object3D} root @returns {THREE.BufferGeometry | null} the first mesh geometry, else null */
function extractGeometry(root) {
  /** @type {THREE.BufferGeometry | null} */
  let found = null;
  root.traverse((child) => {
    const mesh = /** @type {THREE.Mesh} */ (child);
    if (!found && mesh.isMesh && mesh.geometry && mesh.geometry.attributes.position) found = mesh.geometry;
  });
  return found;
}

/** @param {THREE.BufferGeometry} geometry @returns {import('./assetContract.js').AssetBox} */
function boxOf(geometry) {
  geometry.computeBoundingBox();
  const box = /** @type {THREE.Box3} */ (geometry.boundingBox);
  return { min: box.min, max: box.max };
}

/** @param {THREE.Object3D} root */
function disposeTree(root) {
  root.traverse((child) => {
    const mesh = /** @type {THREE.Mesh} */ (child);
    if (mesh.isMesh) {
      mesh.geometry?.dispose();
      const material = /** @type {THREE.Material | THREE.Material[]} */ (mesh.material);
      if (Array.isArray(material)) for (const entry of material) entry.dispose();
      else material?.dispose();
    }
  });
}
