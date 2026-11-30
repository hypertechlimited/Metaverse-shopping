import * as THREE from 'three';
import { CATALOG } from '../commerce/catalog.js';
import { THUMBS } from './thumbs.js';
import { DEVANAGARI_FONT_STACK, loadDevanagariFont, makeArt, makeTexture } from './art.js';

export const LABELS = {
  atlasSize: 2048,
  cell: 256,
  cols: 8,
  rows: 8,
  thumbSize: 96,
  uvInset: 2,
  offsetZ: 0.003,
  frontScale: 0.95,
  cardRadius: 0.05,
  cardMix: 0.72,
  nameSize: 0.11,
  nameY: 0.185,
  weightSize: 0.075,
  motifSize: 0.46,
  motifY: 0.47,
  bandH: 0.2,
  glossH: 0.3,
  ink: '#241610',
  paper: '#f7f1e3',
  gloss: 'rgba(255, 250, 236, 0.16)',
};

export const LABEL_PLACEMENTS = {
  pouch: { axis: '+z', w: 0.3, h: 0.36, cy: 0.18, dz: 0.07 },
  box: { axis: '+z', w: 0.26, h: 0.18, cy: 0.09, dz: 0.06 },
  bar: { axis: '+y', w: 0.24, h: 0.16, cy: 0.08, dz: 0 },
  sack: { axis: '+z', w: 0.26, h: 0.17, cy: 0.15, dz: 0.19 },
  pot: { axis: '+z', w: 0.24, h: 0.12, cy: 0.13, dz: 0.171 },
  bottle: { axis: '+z', w: 0.15, h: 0.18, cy: 0.16, dz: 0.093 },
  bundle: { axis: '+z', w: 0.16, h: 0.16, cy: 0.13, dz: 0.103 },
};

/** @param {string} key @returns {number} 32-bit FNV-1a hash */
export function hashSeed(key) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** @param {number} seed @returns {() => number} deterministic PRNG in [0, 1) */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** @param {import('../commerce/catalog.js').Sku} sku @returns {number} stable seed for the sku's label cell */
export function labelSeedFor(sku) {
  return hashSeed(`${sku.id}:${sku.art}`);
}

/** @param {string} skuId @returns {number} atlas cell index (catalog order) */
export function labelCellIndex(skuId) {
  const index = CATALOG.findIndex((entry) => entry.id === skuId);
  if (index < 0) throw new Error(`no label cell for sku: ${skuId}`);
  return index;
}

/** @param {number} index @param {number} [cols] @param {number} [rows] @param {number} [size] @returns {{ x: number, y: number, w: number, h: number }} atlas-pixel cell rect */
export function labelCellRect(index, cols = LABELS.cols, rows = LABELS.rows, size = LABELS.atlasSize) {
  if (index < 0 || index >= cols * rows) throw new Error(`label cell index out of range: ${index}`);
  const cell = size / cols;
  return { x: (index % cols) * cell, y: Math.floor(index / cols) * cell, w: cell, h: cell };
}

/** @param {number} index @param {number} [insetPx] @param {number} [cols] @param {number} [rows] @param {number} [size] @returns {{ u0: number, u1: number, v0: number, v1: number }} flipY uv sub-rect (v0 = bottom, v1 = top) */
export function labelUvRect(index, insetPx = LABELS.uvInset, cols = LABELS.cols, rows = LABELS.rows, size = LABELS.atlasSize) {
  const rect = labelCellRect(index, cols, rows, size);
  return {
    u0: (rect.x + insetPx) / size,
    u1: (rect.x + rect.w - insetPx) / size,
    v0: 1 - (rect.y + rect.h - insetPx) / size,
    v1: 1 - (rect.y + insetPx) / size,
  };
}

/** @param {string} a @param {string} b @param {number} t @returns {string} */
export function mixHex(a, b, t) {
  const parse = (/** @type {string} */ hex) => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
  const [r1, g1, b1] = parse(a);
  const [r2, g2, b2] = parse(b);
  const mix = (/** @type {number} */ x, /** @type {number} */ y) => Math.round(x + (y - x) * t);
  return `rgb(${mix(r1, r2)}, ${mix(g1, g2)}, ${mix(b1, b2)})`;
}

/** @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} w @param {number} h @param {number} r */
function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** @typedef {(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, rng: () => number, colors: { body: string, accent: string }) => void} MotifPainter */

/** @type {Record<string, MotifPainter>} */
export const LABEL_MOTIFS = {
  noodles(ctx, cx, cy, s, _rng, colors) {
    ctx.strokeStyle = colors.body;
    ctx.lineWidth = s * 0.11;
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i += 1) {
      const y = cy - s * 0.3 + (i * s * 0.2);
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.5, y);
      ctx.quadraticCurveTo(cx - s * 0.17, y - s * 0.16, cx + s * 0.17, y);
      ctx.quadraticCurveTo(cx + s * 0.42, y + s * 0.12, cx + s * 0.5, y - s * 0.04);
      ctx.stroke();
    }
  },
  tea(ctx, cx, cy, s, _rng, colors) {
    ctx.fillStyle = colors.body;
    ctx.beginPath();
    ctx.arc(cx - s * 0.3, cy + s * 0.28, s * 0.42, Math.PI, Math.PI * 2);
    ctx.arc(cx + s * 0.28, cy + s * 0.28, s * 0.52, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = colors.accent;
    ctx.beginPath();
    ctx.arc(cx + s * 0.34, cy - s * 0.34, s * 0.14, 0, Math.PI * 2);
    ctx.fill();
  },
  ghee(ctx, cx, cy, s, _rng, colors) {
    ctx.fillStyle = colors.body;
    ctx.beginPath();
    ctx.ellipse(cx, cy + s * 0.1, s * 0.42, s * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = colors.accent;
    ctx.beginPath();
    ctx.ellipse(cx, cy - s * 0.2, s * 0.3, s * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
  },
  rice(ctx, cx, cy, s, _rng, colors) {
    ctx.strokeStyle = colors.body;
    ctx.lineWidth = s * 0.05;
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i += 1) {
      const x = cx - s * 0.32 + i * s * 0.16;
      ctx.beginPath();
      ctx.moveTo(x, cy + s * 0.4);
      ctx.quadraticCurveTo(x + s * 0.04, cy, x + s * 0.09, cy - s * 0.42);
      ctx.stroke();
    }
    ctx.fillStyle = colors.accent;
    ctx.fillRect(cx - s * 0.38, cy + s * 0.12, s * 0.76, s * 0.12);
  },
  salt(ctx, cx, cy, s, _rng, colors) {
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = s * 0.09;
    ctx.beginPath();
    ctx.moveTo(cx, cy - s * 0.44);
    ctx.lineTo(cx + s * 0.44, cy);
    ctx.lineTo(cx, cy + s * 0.44);
    ctx.lineTo(cx - s * 0.44, cy);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = colors.accent;
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.1, 0, Math.PI * 2);
    ctx.fill();
  },
  sugar(ctx, cx, cy, s, rng, colors) {
    ctx.fillStyle = colors.accent;
    for (let i = 0; i < 9; i += 1) {
      const x = cx + (rng() - 0.5) * s * 0.8;
      const y = cy + (rng() - 0.5) * s * 0.8;
      const size = s * (0.09 + rng() * 0.07);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rng() * Math.PI);
      ctx.fillRect(-size / 2, -size / 2, size, size);
      ctx.restore();
    }
  },
  dal(ctx, cx, cy, s, rng, colors) {
    ctx.fillStyle = colors.body;
    for (let i = 0; i < 10; i += 1) {
      const x = cx + (rng() - 0.5) * s * 0.8;
      const y = cy + (rng() - 0.5) * s * 0.8;
      ctx.beginPath();
      ctx.ellipse(x, y, s * 0.08, s * 0.055, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  turmeric(ctx, cx, cy, s, _rng, colors) {
    ctx.strokeStyle = colors.body;
    ctx.lineWidth = s * 0.11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let a = 0; a <= Math.PI * 5; a += Math.PI / 12) {
      const r = s * 0.05 + a * s * 0.028;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (a === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  },
  chili(ctx, cx, cy, s, _rng, colors) {
    ctx.fillStyle = colors.body;
    ctx.beginPath();
    ctx.moveTo(cx + s * 0.06, cy - s * 0.46);
    ctx.quadraticCurveTo(cx + s * 0.5, cy - s * 0.1, cx + s * 0.1, cy + s * 0.34);
    ctx.quadraticCurveTo(cx - s * 0.12, cy + s * 0.18, cx - s * 0.2, cy - s * 0.14);
    ctx.quadraticCurveTo(cx - s * 0.14, cy - s * 0.4, cx + s * 0.06, cy - s * 0.46);
    ctx.fill();
    ctx.fillStyle = colors.accent;
    ctx.beginPath();
    ctx.ellipse(cx - s * 0.22, cy - s * 0.3, s * 0.09, s * 0.13, -0.6, 0, Math.PI * 2);
    ctx.fill();
  },
  masyaura(ctx, cx, cy, s, rng, colors) {
    ctx.fillStyle = colors.accent;
    for (let i = 0; i < 6; i += 1) {
      const x = cx + (rng() - 0.5) * s * 0.7;
      const y = cy + (rng() - 0.5) * s * 0.7;
      ctx.beginPath();
      ctx.arc(x, y, s * (0.11 + rng() * 0.05), 0, Math.PI * 2);
      ctx.fill();
    }
  },
  gundruk(ctx, cx, cy, s, _rng, colors) {
    ctx.fillStyle = colors.body;
    ctx.beginPath();
    ctx.ellipse(cx, cy, s * 0.22, s * 0.44, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = s * 0.05;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.14, cy + s * 0.4);
    ctx.quadraticCurveTo(cx, cy, cx + s * 0.14, cy - s * 0.4);
    ctx.stroke();
  },
  sukuti(ctx, cx, cy, s, _rng, colors) {
    ctx.fillStyle = colors.body;
    for (let i = 0; i < 3; i += 1) {
      const x = cx - s * 0.3 + i * s * 0.3;
      ctx.save();
      ctx.translate(x, cy);
      ctx.rotate(0.35);
      ctx.fillRect(-s * 0.06, -s * 0.4, s * 0.12, s * 0.8);
      ctx.restore();
    }
  },
  oil(ctx, cx, cy, s, _rng, colors) {
    ctx.fillStyle = colors.body;
    ctx.beginPath();
    ctx.arc(cx, cy + s * 0.12, s * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.2, cy - s * 0.1);
    ctx.quadraticCurveTo(cx, cy - s * 0.56, cx + s * 0.2, cy - s * 0.1);
    ctx.fill();
    ctx.fillStyle = colors.accent;
    ctx.beginPath();
    ctx.ellipse(cx - s * 0.11, cy + s * 0.04, s * 0.08, s * 0.13, 0.4, 0, Math.PI * 2);
    ctx.fill();
  },
  chiura(ctx, cx, cy, s, rng, colors) {
    ctx.fillStyle = colors.accent;
    for (let i = 0; i < 8; i += 1) {
      const x = cx + (rng() - 0.5) * s * 0.8;
      const y = cy + (rng() - 0.5) * s * 0.7;
      ctx.beginPath();
      ctx.ellipse(x, y, s * (0.09 + rng() * 0.06), s * 0.045, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  soap(ctx, cx, cy, s, _rng, colors) {
    ctx.fillStyle = colors.body;
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = s * 0.06;
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.26, Math.PI * 1.05, Math.PI * 1.6);
    ctx.stroke();
  },
  candle(ctx, cx, cy, s, _rng, colors) {
    ctx.fillStyle = colors.accent;
    ctx.fillRect(cx - s * 0.14, cy - s * 0.1, s * 0.28, s * 0.5);
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = s * 0.04;
    ctx.beginPath();
    ctx.moveTo(cx, cy - s * 0.1);
    ctx.lineTo(cx, cy - s * 0.18);
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.ellipse(cx, cy - s * 0.3, s * 0.08, s * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
  },
  matches(ctx, cx, cy, s, _rng, colors) {
    ctx.strokeStyle = colors.body;
    ctx.lineWidth = s * 0.08;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.1, cy + s * 0.44);
    ctx.lineTo(cx + s * 0.1, cy - s * 0.2);
    ctx.stroke();
    ctx.fillStyle = colors.body;
    ctx.beginPath();
    ctx.arc(cx + s * 0.12, cy - s * 0.28, s * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = s * 0.04;
    for (let i = 0; i < 5; i += 1) {
      const a = -Math.PI / 2 + (i - 2) * 0.45;
      ctx.beginPath();
      ctx.moveTo(cx + s * 0.12 + Math.cos(a) * s * 0.17, cy - s * 0.28 + Math.sin(a) * s * 0.17);
      ctx.lineTo(cx + s * 0.12 + Math.cos(a) * s * 0.3, cy - s * 0.28 + Math.sin(a) * s * 0.3);
      ctx.stroke();
    }
  },
};

/**
 * Pure drawing contract over a 2D context — renders one 256² atlas cell for a
 * SKU and is reused at 96² for UI thumbnails, so 3D labels and drawer thumbs
 * are identical by construction. Deterministic: every stochastic choice reads
 * the seeded PRNG, never Math.random.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ x: number, y: number, w: number, h: number }} rect
 * @param {import('../commerce/catalog.js').Sku} sku
 * @param {() => number} rng
 */
export function drawLabelCell(ctx, rect, sku, rng) {
  const spec = THUMBS[sku.art] ?? THUMBS.sugar;
  const card = mixHex(spec.body, LABELS.paper, LABELS.cardMix);
  const pad = rect.w * 0.045;
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();
  roundRectPath(ctx, rect.x + pad, rect.y + pad, rect.w - pad * 2, rect.h - pad * 2, rect.w * LABELS.cardRadius);
  ctx.fillStyle = card;
  ctx.fill();
  ctx.strokeStyle = LABELS.ink;
  ctx.lineWidth = Math.max(1, rect.w * 0.012);
  ctx.stroke();

  const bandY = rect.y + rect.h * (1 - LABELS.bandH);
  ctx.fillStyle = spec.accent;
  ctx.fillRect(rect.x + pad, bandY, rect.w - pad * 2, rect.y + rect.h - pad - bandY);

  ctx.fillStyle = LABELS.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(rect.h * LABELS.nameSize)}px ${DEVANAGARI_FONT_STACK}`;
  ctx.fillText(sku.nameNp, rect.x + rect.w / 2, rect.y + rect.h * LABELS.nameY, rect.w - pad * 4);

  const motif = LABEL_MOTIFS[sku.art] ?? LABEL_MOTIFS.sugar;
  motif(ctx, rect.x + rect.w / 2, rect.y + rect.h * LABELS.motifY, rect.w * LABELS.motifSize, rng, { body: spec.body, accent: spec.accent });

  const gloss = ctx.createLinearGradient(0, rect.y, 0, rect.y + rect.h * LABELS.glossH);
  gloss.addColorStop(0, LABELS.gloss);
  gloss.addColorStop(1, 'rgba(255, 250, 236, 0)');
  ctx.fillStyle = gloss;
  ctx.fillRect(rect.x + pad, rect.y + pad, rect.w - pad * 2, rect.h * LABELS.glossH);

  ctx.fillStyle = LABELS.paper;
  ctx.font = `700 ${Math.round(rect.h * LABELS.weightSize)}px ${DEVANAGARI_FONT_STACK}`;
  ctx.fillText(sku.variants[0].label, rect.x + rect.w / 2, bandY + (rect.y + rect.h - pad - bandY) / 2, rect.w - pad * 3);
  ctx.restore();
}

/** @param {CanvasRenderingContext2D} ctx */
export function drawLabelAtlas(ctx) {
  for (const sku of CATALOG) {
    drawLabelCell(ctx, labelCellRect(labelCellIndex(sku.id)), sku, mulberry32(labelSeedFor(sku)));
  }
}

/**
 * Boot-time label atlas: one canvas, one texture (SRGBColorSpace, anisotropy
 * ≤ 8), redrawn once the vendored Devanagari font resolves — decal meshes
 * reference the same texture object, so they update with no rebuild.
 * @param {THREE.WebGLRenderer} [renderer] optional; unit tests build without one
 * @returns {{ canvas: HTMLCanvasElement | null, texture: THREE.CanvasTexture }}
 */
export function buildLabelAtlas(renderer) {
  if (typeof document === 'undefined') {
    const texture = new THREE.Texture();
    texture.colorSpace = THREE.SRGBColorSpace;
    return /** @type {{ canvas: HTMLCanvasElement | null, texture: THREE.CanvasTexture }} */ ({ canvas: null, texture });
  }
  const canvas = makeArt(LABELS.atlasSize, LABELS.atlasSize, (ctx) => drawLabelAtlas(ctx));
  let texture;
  if (renderer) {
    texture = makeTexture(canvas, renderer);
  } else {
    texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
  }
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  loadDevanagariFont().then((loaded) => {
    if (!loaded) return;
    const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
    drawLabelAtlas(ctx);
    texture.needsUpdate = true;
  });
  return { canvas, texture };
}
