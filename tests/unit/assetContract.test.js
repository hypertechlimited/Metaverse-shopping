import { describe, it, expect } from 'vitest';
import {
  ASSET_MANIFEST,
  heroSkuIds,
  heroTargetHeight,
  normalizePlan,
  validateManifest,
} from '../../src/world/assetContract.js';
import { CATALOG, getSku } from '../../src/commerce/catalog.js';
import { PRODUCT_SPOTS } from '../../src/world/layout.js';

describe('asset manifest', () => {
  it('manifest heroes exist in the catalog with product spots', () => {
    for (const skuId of heroSkuIds()) {
      expect(() => getSku(skuId)).not.toThrow();
      expect(PRODUCT_SPOTS[skuId]).toBeDefined();
    }
  });

  it('manifest urls are relative in-repo glb paths', () => {
    for (const url of Object.values(ASSET_MANIFEST)) {
      expect(url).toMatch(/^assets\/products\/[a-z0-9-]+\.glb$/);
    }
  });

  it('validateManifest accepts the shipped manifest', () => {
    expect(validateManifest(ASSET_MANIFEST)).toEqual({ ok: true, errors: [] });
  });

  it('validateManifest rejects unknown skus and escaping urls', () => {
    const result = validateManifest({
      'not-a-sku': 'assets/products/not-a-sku.glb',
      'gungdi-ghee': 'https://cdn.example.com/ghee.glb',
      'ilam-tea-250g': '../../secrets.glb',
      'toriko-tel-1l': '',
      'waiwai-5pack': '/absolute/path.glb',
    });
    expect(result.ok).toBe(false);
    expect(result.errors).toHaveLength(5);
  });
});

describe('heroTargetHeight', () => {
  it('matches the procedural shape height for each hero', () => {
    expect(heroTargetHeight('waiwai-5pack')).toBe(0.42);
    expect(heroTargetHeight('ilam-tea-250g')).toBe(0.42);
    expect(heroTargetHeight('gungdi-ghee')).toBe(0.26);
    expect(heroTargetHeight('marsyangdi-rice-5kg')).toBe(0.36);
    expect(heroTargetHeight('toriko-tel-1l')).toBe(0.44);
  });

  it('throws for skus outside the manifest catalog ids', () => {
    expect(() => heroTargetHeight('nope')).toThrow();
  });
});

describe('normalizePlan', () => {
  it('scales to the target height and drops the base onto y = 0', () => {
    const plan = normalizePlan(
      { min: { x: -0.2, y: 0.1, z: -0.15 }, max: { x: 0.2, y: 0.5, z: 0.15 } },
      0.42,
    );
    expect(plan.scale).toBeCloseTo(1.05, 5);
    expect(plan.offsetY).toBeCloseTo(-0.105, 5);
    expect(plan.offsetX).toBeCloseTo(0, 5);
    expect(plan.offsetZ).toBeCloseTo(0, 5);
  });

  it('centers off-axis geometry on x/z', () => {
    const plan = normalizePlan(
      { min: { x: 0, y: 0, z: 0.1 }, max: { x: 0.4, y: 0.4, z: 0.3 } },
      0.4,
    );
    expect(plan.scale).toBe(1);
    expect(plan.offsetX).toBeCloseTo(-0.2, 5);
    expect(plan.offsetZ).toBeCloseTo(-0.2, 5);
    expect(plan.offsetY).toBeCloseTo(0, 5);
  });

  it('falls back to identity for degenerate boxes', () => {
    const flat = normalizePlan({ min: { x: -1, y: 0, z: -1 }, max: { x: 1, y: 0, z: 1 } }, 0.42);
    expect(flat).toEqual({ scale: 1, offsetX: 0, offsetY: 0, offsetZ: 0 });
    const bad = normalizePlan({ min: { x: -1, y: 0, z: -1 }, max: { x: 1, y: 2, z: 1 } }, 0);
    expect(bad).toEqual({ scale: 1, offsetX: 0, offsetY: 0, offsetZ: 0 });
  });
});
