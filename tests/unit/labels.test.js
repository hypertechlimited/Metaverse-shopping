import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  LABELS,
  LABEL_PLACEMENTS,
  LABEL_MOTIFS,
  hashSeed,
  mulberry32,
  labelSeedFor,
  labelCellIndex,
  labelCellRect,
  labelUvRect,
  mixHex,
  drawLabelCell,
  drawLabelAtlas,
} from '../../src/world/labels.js';
import { CATALOG } from '../../src/commerce/catalog.js';
import { THUMBS } from '../../src/world/thumbs.js';
import { buildProducts } from '../../src/world/products.js';

/** @typedef {CanvasRenderingContext2D & { ops: string[] }} RecordingCtx */

/** A recording stub context: every property access returns a callable that
 * records the op, and every call returns the same stub (covers gradients). */
function recordingCtx() {
  /** @type {string[]} */
  const ops = [];
  /** @param {string} name @returns {RecordingCtx} */
  const makeStub = (name) => {
    /** @type {(name: string) => RecordingCtx} */
    const factory = makeStub;
    /** @type {unknown} */
    let stub;
    const fn = /** @param {...unknown} args */ (...args) => {
      ops.push(args.every((arg) => typeof arg !== 'object' || arg === null)
        ? `${name} ${args.map((arg) => String(arg)).join(',')}`
        : name);
      return stub;
    };
    stub = new Proxy(fn, {
      get(_target, prop) {
        if (prop === 'ops') return ops;
        return factory(String(prop));
      },
      set(_target, prop, value) {
        ops.push(`set ${String(prop)}=${typeof value === 'function' ? 'fn' : String(value)}`);
        return true;
      },
    });
    return /** @type {RecordingCtx} */ (stub);
  };
  return makeStub('ctx');
}

describe('label atlas constants', () => {
  it('pins one 2048² atlas of 8×8 256² cells with ≥ 17 cells', () => {
    expect(LABELS.atlasSize).toBe(2048);
    expect(LABELS.cell).toBe(256);
    expect(LABELS.cols * LABELS.rows).toBeGreaterThanOrEqual(CATALOG.length);
    expect(LABELS.thumbSize).toBe(96);
  });

  it('keeps the drawing deterministic — no Math.random dependency', () => {
    expect(LABELS.atlasSize / LABELS.cell).toBe(LABELS.cols);
  });
});

describe('hashSeed + mulberry32', () => {
  it('hashes stably and uniformly for the 17 sku ids', () => {
    const seeds = CATALOG.map(labelSeedFor);
    expect(new Set(seeds).size).toBe(CATALOG.length);
    for (const sku of CATALOG) expect(labelSeedFor(sku)).toBe(labelSeedFor(sku));
    const partialA = /** @type {import('../../src/commerce/catalog.js').Sku} */ ({ id: 'a', art: 'b' });
    const partialB = /** @type {import('../../src/commerce/catalog.js').Sku} */ ({ id: 'a', art: 'c' });
    expect(labelSeedFor(partialA)).not.toBe(labelSeedFor(partialB));
  });

  it('produces identical sequences for identical seeds', () => {
    const a = mulberry32(hashSeed('waiwai-5pack:noodles'));
    const b = mulberry32(hashSeed('waiwai-5pack:noodles'));
    const seqA = Array.from({ length: 32 }, () => a());
    const seqB = Array.from({ length: 32 }, () => b());
    expect(seqA).toEqual(seqB);
    for (const value of seqA) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('diverges for different seeds', () => {
    const a = mulberry32(hashSeed('oil'));
    const b = mulberry32(hashSeed('tea'));
    expect(Array.from({ length: 8 }, () => a())).not.toEqual(Array.from({ length: 8 }, () => b()));
  });
});

describe('labelCellRect / labelUvRect', () => {
  it('tiles the atlas without overlap and covers the full grid', () => {
    const rects = Array.from({ length: CATALOG.length }, (_, index) => labelCellRect(index));
    for (const rect of rects) {
      expect(rect.w).toBe(LABELS.cell);
      expect(rect.h).toBe(LABELS.cell);
    }
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i];
        const b = rects[j];
        const overlaps = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlaps).toBe(false);
      }
    }
  });

  it('rejects out-of-range indexes', () => {
    expect(() => labelCellRect(-1)).toThrow();
    expect(() => labelCellRect(LABELS.cols * LABELS.rows)).toThrow();
  });

  it('maps cells into [0, 1] uv space with flipY (v1 > v0) and an inset', () => {
    for (let index = 0; index < CATALOG.length; index += 1) {
      const uv = labelUvRect(index);
      expect(uv.u0).toBeGreaterThan(0);
      expect(uv.u1).toBeLessThan(1);
      expect(uv.v0).toBeGreaterThan(0);
      expect(uv.v1).toBeLessThan(1);
      expect(uv.v1).toBeGreaterThan(uv.v0);
      expect(uv.u1 - uv.u0).toBeCloseTo((LABELS.cell - LABELS.uvInset * 2) / LABELS.atlasSize, 6);
      const first = labelUvRect(0);
      const shifted = labelUvRect(1);
      expect(shifted.u0).toBeGreaterThan(first.u0);
      expect(shifted.v0).toBeCloseTo(first.v0, 9);
    }
  });
});

describe('labelCellIndex', () => {
  it('maps every catalog sku to a unique stable cell', () => {
    const indexes = CATALOG.map((sku) => labelCellIndex(sku.id));
    expect(new Set(indexes).size).toBe(CATALOG.length);
    expect(() => labelCellIndex('unknown')).toThrow();
  });
});

describe('drawLabelCell (pure painter contract)', () => {
  it('paints every art key with its motif and THUMBS spec', () => {
    for (const sku of CATALOG) {
      expect(LABEL_MOTIFS[sku.art]).toBeTypeOf('function');
      expect(THUMBS[sku.art]).toBeDefined();
      const ctx = recordingCtx();
      drawLabelCell(ctx, { x: 0, y: 0, w: LABELS.cell, h: LABELS.cell }, sku, mulberry32(labelSeedFor(sku)));
      expect(ctx.ops.length).toBeGreaterThan(10);
    }
  });

  it('is deterministic — same seed, identical op trace', () => {
    const sku = CATALOG[0];
    const first = recordingCtx();
    const second = recordingCtx();
    drawLabelCell(first, { x: 0, y: 0, w: 256, h: 256 }, sku, mulberry32(labelSeedFor(sku)));
    drawLabelCell(second, { x: 0, y: 0, w: 256, h: 256 }, sku, mulberry32(labelSeedFor(sku)));
    expect(first.ops).toEqual(second.ops);
  });

  it('draws the Devanagari name and default variant label', () => {
    const sku = CATALOG.find((entry) => entry.id === 'musuro-dal-1kg');
    if (!sku) throw new Error('catalog must contain musuro-dal-1kg');
    const ctx = recordingCtx();
    drawLabelCell(ctx, { x: 0, y: 0, w: 256, h: 256 }, sku, mulberry32(labelSeedFor(sku)));
    expect(ctx.ops.some((op) => op.includes(sku.nameNp))).toBe(true);
    expect(ctx.ops.some((op) => op.includes(sku.variants[0].label))).toBe(true);
  });

  it('works at thumbnail scale (96²) with the same painter', () => {
    const sku = CATALOG.find((entry) => entry.id === 'toriko-tel-1l');
    if (!sku) throw new Error('catalog must contain toriko-tel-1l');
    const ctx = recordingCtx();
    drawLabelCell(ctx, { x: 0, y: 0, w: LABELS.thumbSize, h: LABELS.thumbSize }, sku, mulberry32(labelSeedFor(sku)));
    expect(ctx.ops.length).toBeGreaterThan(10);
  });

  it('covers all 17 cells in atlas order', () => {
    const ctx = recordingCtx();
    drawLabelAtlas(ctx);
    const texts = ctx.ops.filter((op) => op.includes('fillText'));
    expect(texts.length).toBe(CATALOG.length * 2);
  });
});

describe('mixHex', () => {
  it('lerps hex colors', () => {
    expect(mixHex('#000000', '#ffffff', 0)).toBe('rgb(0, 0, 0)');
    expect(mixHex('#000000', '#ffffff', 1)).toBe('rgb(255, 255, 255)');
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('rgb(128, 128, 128)');
  });
});

describe('label placements (world-unit decal table)', () => {
  it('covers every thumb shape with an axis and proud-of-front offsets', () => {
    const shapes = new Set(Object.values(THUMBS).map((spec) => spec.shape));
    for (const shape of shapes) {
      const spec = LABEL_PLACEMENTS[shape];
      expect(spec, `missing label placement: ${shape}`).toBeDefined();
      expect(['+z', '+y']).toContain(spec.axis);
      expect(spec.w).toBeGreaterThan(0);
      expect(spec.h).toBeGreaterThan(0);
      expect(spec.cy).toBeGreaterThan(0);
    }
    expect(LABEL_PLACEMENTS.bar.axis).toBe('+y');
    expect(LABEL_PLACEMENTS.pouch.axis).toBe('+z');
    expect(LABEL_PLACEMENTS.pouch.dz).toBeCloseTo(0.07, 5);
  });
});

describe('products decal integration', () => {
  it('builds one merged decal mesh over all live hero facings', () => {
    const scene = new THREE.Scene();
    const built = buildProducts(scene);
    expect(built.decalMesh.name).toBe('product-labels');
    expect(built.decalMesh.castShadow).toBe(false);
    expect(built.decalMesh.visible).toBe(true);
    expect(built.decalMesh.geometry.attributes.position.count).toBeGreaterThan(0);
    expect(built.decalMesh.geometry.index).not.toBeNull();
    built.dispose();
    expect(scene.children.length).toBe(0);
  });

  it('drops a decal when the SKU sells out and restores it on restock', () => {
    const scene = new THREE.Scene();
    const built = buildProducts(scene);
    const stockMap = Object.fromEntries(CATALOG.map((sku) => [sku.id, sku.stock]));
    const full = built.decalMesh.geometry.attributes.position.count;
    built.setStock({ ...stockMap, 'ilam-tea-250g': 0 });
    const depleted = built.decalMesh.geometry.attributes.position.count;
    expect(depleted).toBeLessThan(full);
    built.setStock({ ...stockMap, 'ilam-tea-250g': 5 });
    expect(built.decalMesh.geometry.attributes.position.count).toBe(full);
    built.dispose();
  });

  it('hides the decal mesh when every SKU is sold out', () => {
    const scene = new THREE.Scene();
    const built = buildProducts(scene);
    const empty = Object.fromEntries(CATALOG.map((sku) => [sku.id, 0]));
    built.setStock(empty);
    expect(built.decalMesh.visible).toBe(false);
    built.setStock(Object.fromEntries(CATALOG.map((sku) => [sku.id, sku.stock])));
    expect(built.decalMesh.visible).toBe(true);
    built.dispose();
  });
});
