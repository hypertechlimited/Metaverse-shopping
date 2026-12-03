import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeArt, makeBump, makeTexture, drawZinc, drawPlaster } from './art.js';
import { MOOD_LIGHT } from './layout.js';

/** @typedef {'north' | 'south' | 'east' | 'west'} FacadeFacing */

export const LIT_WINDOWS = {
  litRate: 0.4,
  coolRate: 0.25,
  warm: /** @type {[number, number, number]} */ ([1.7, 1.15, 0.6]),
  cool: /** @type {[number, number, number]} */ ([0.7, 0.95, 1.6]),
  paneInset: 0.78,
  paneProud: 0.06,
  paneThickness: 0.02,
  tvBlockSeed: 9.11,
};
export const TV_FLICKER = { min: 0.55, max: 1.0 };

/** Layered-sine TV glow multiplier in TV_FLICKER_RANGE. @param {number} t @returns {number} */
export function tvFlicker(t) {
  const wave = 0.5 + 0.28 * Math.sin(t * 9.7) + 0.14 * Math.sin(t * 23.3 + 1.7) + 0.08 * Math.sin(t * 41.9 + 0.6);
  return TV_FLICKER.min + (TV_FLICKER.max - TV_FLICKER.min) * Math.min(1, Math.max(0, wave));
}

/** @param {number} seed @returns {number} deterministic hash in [0, 1) */
function hash01(seed) {
  return Math.abs(Math.sin(seed) * 43758.5453) % 1;
}

/** @type {{ plaster: { size: number }, blocks: Array<{ name: string, x: number, z: number, width: number, depth: number, height: number, facing: FacadeFacing }>, window: { width: number, height: number, depth: number, cols: number, rows: number, baseY: number, rowStep: number, margin: number }, grounding: number, roof: { overhang: number, thickness: number, textureSize: number, textureRepeat: number }, colors: { plaster: number, plasterAlt: number, plasterC: number, window: number, roofTint: number } }} */
export const FACADES = {
  plaster: { size: 256 },
  blocks: [
    { name: 'North A', x: -10.5, z: -16.8, width: 5.4, depth: 4.2, height: 5.6, facing: 'south' },
    { name: 'North B', x: -4.6, z: -17.4, width: 4.6, depth: 3.6, height: 4.3, facing: 'south' },
    { name: 'North C', x: 1.2, z: -16.6, width: 5.0, depth: 4.0, height: 6.2, facing: 'south' },
    { name: 'North D', x: 7.4, z: -17.8, width: 4.4, depth: 3.8, height: 4.9, facing: 'south' },
    { name: 'West A', x: -16.9, z: -9.6, width: 4.2, depth: 4.6, height: 5.1, facing: 'east' },
    { name: 'West B', x: -17.6, z: -3.4, width: 4.6, depth: 4.4, height: 4.0, facing: 'east' },
    { name: 'West C', x: -16.8, z: 2.6, width: 4.0, depth: 4.2, height: 5.8, facing: 'east' },
    { name: 'East Far', x: 18.6, z: 8.2, width: 4.8, depth: 4.4, height: 4.6, facing: 'west' },
  ],
  window: { width: 0.7, height: 0.9, depth: 0.06, cols: 3, rows: 2, baseY: 1.4, rowStep: 1.35, margin: 0.55 },
  grounding: 0.62,
  roof: { overhang: 0.35, thickness: 0.14, textureSize: 256, textureRepeat: 2 },
  colors: { plaster: 0xc9b49a, plasterAlt: 0xb99e82, plasterC: 0xa8866a, window: 0x241409, roofTint: 0xffffff },
};

/**
 * Hand-authored neighbor masses ringing the street, fog-faded at 14–20 units.
 * Facing is the side windows open toward the pasal street.
 * @returns {Array<{ name: string, x: number, z: number, width: number, depth: number, height: number, facing: 'north' | 'south' | 'east' | 'west' }>}
 */
export function facadesLayout() {
  return FACADES.blocks.map((block) => ({ ...block }));
}

/**
 * Window centers on the street-facing side of one mass, each proud of the wall by 0.02.
 * @param {{ name: string, x: number, z: number, width: number, depth: number, height: number, facing: FacadeFacing }} block
 * @returns {Array<{ row: number, col: number, x: number, y: number, z: number, horizontal: boolean, normal: number }>}
 */
function windowSpans(block) {
  const spec = FACADES.window;
  const spans = [];
  const spanSize = block.facing === 'south' || block.facing === 'north' ? block.width : block.depth;
  const usable = spanSize - spec.margin * 2;
  const step = usable / spec.cols;
  const alongCenter = block.facing === 'south' || block.facing === 'north' ? block.x : block.z;
  const wall = block.facing === 'south'
    ? block.z + block.depth / 2
    : block.facing === 'north'
      ? block.z - block.depth / 2
      : block.facing === 'east'
        ? block.x + block.width / 2
        : block.x - block.width / 2;
  const normal = block.facing === 'south' || block.facing === 'east' ? 1 : -1;
  for (let row = 0; row < spec.rows; row++) {
    for (let col = 0; col < spec.cols; col++) {
      const along = alongCenter - usable / 2 + step * (col + 0.5);
      const y = spec.baseY + row * spec.rowStep + spec.height / 2;
      if (block.facing === 'south' || block.facing === 'north') {
        spans.push({ row, col, x: along, y, z: wall + normal * 0.02, horizontal: true, normal });
      } else {
        spans.push({ row, col, x: wall + normal * 0.02, y, z: along, horizontal: false, normal });
      }
    }
  }
  return spans;
}

/**
 * Deterministic lit-pane plan: a seeded subset of every facade's window grid,
 * each pane warm tungsten or cool TV-blue. Pure — same seed table, same plan.
 * @returns {Array<{ block: string, row: number, col: number, tone: 'warm' | 'cool', tv: boolean, x: number, y: number, z: number, horizontal: boolean, normal: number }>}
 */
export function litWindowPlan() {
  const layout = facadesLayout();
  const tvBlock = Math.floor(hash01(LIT_WINDOWS.tvBlockSeed) * layout.length) % layout.length;
  /** @type {Array<{ block: string, row: number, col: number, tone: 'warm' | 'cool', tv: boolean, x: number, y: number, z: number, horizontal: boolean, normal: number }>} */
  const panes = [];
  for (let b = 0; b < layout.length; b++) {
    for (const span of windowSpans(layout[b])) {
      if (hash01(b * 7.31 + span.row * 3.7 + span.col * 11.9 + 1.3) >= LIT_WINDOWS.litRate) continue;
      const tone = hash01(b * 13.7 + span.row * 9.1 + span.col * 5.3 + 2.9) < LIT_WINDOWS.coolRate ? 'cool' : 'warm';
      panes.push({ block: layout[b].name, row: span.row, col: span.col, tone, tv: false, x: span.x, y: span.y, z: span.z, horizontal: span.horizontal, normal: span.normal });
    }
  }
  const tvPane = panes.find((pane) => pane.block === layout[tvBlock].name);
  if (tvPane) {
    tvPane.tv = true;
    tvPane.tone = 'cool';
  }
  return panes;
}

/** @param {THREE.BufferGeometry[]} parts @returns {THREE.BufferGeometry} */
function mergedOrThrow(parts) {
  const merged = mergeGeometries(parts);
  if (!merged) throw new Error('facade geometry merge failed');
  return merged;
}

/**
 * Galli depth stage: neighbor masses, recessed windows, zinc roofs.
 * Bodies merged (vertex-color tones), windows merged, roofs merged,
 * lit panes merged (HDR vertex colors feed the bloom threshold) — 5 draw calls.
 * @param {THREE.Scene} scene @param {THREE.WebGLRenderer} renderer @param {{ reducedMotion?: boolean }} [options]
 * @returns {{ drawCallBudget: number, update: (t: number) => void, setMood: (mood: 'day' | 'dusk' | 'night') => void }}
 */
export function buildFacades(scene, renderer, options = {}) {
  const reducedMotion = options.reducedMotion === true;
  const layout = facadesLayout();
  const toneA = new THREE.Color(FACADES.colors.plaster);
  const toneB = new THREE.Color(FACADES.colors.plasterAlt);
  const toneC = new THREE.Color(FACADES.colors.plasterC);
  const tones = [toneA, toneB, toneC];

  const bodyParts = [];
  const windowParts = [];
  const roofParts = [];
  for (const block of layout) {
    const body = new THREE.BoxGeometry(block.width, block.height, block.depth);
    body.translate(block.x, block.height / 2, block.z);
    const tone = tones[bodyParts.length % tones.length];
    const positions = body.attributes.position;
    const colors = new Float32Array(positions.count * 3);
    for (let i = 0; i < positions.count; i++) {
      const lift = FACADES.grounding + (1 - FACADES.grounding) * Math.min(1, positions.getY(i) / block.height);
      colors[i * 3] = tone.r * lift;
      colors[i * 3 + 1] = tone.g * lift;
      colors[i * 3 + 2] = tone.b * lift;
    }
    body.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    bodyParts.push(body);
    for (const span of windowSpans(block)) {
      const spec = FACADES.window;
      const part = new THREE.BoxGeometry(
        span.horizontal ? spec.width : spec.depth,
        spec.height,
        span.horizontal ? spec.depth : spec.width,
      );
      part.translate(span.x, span.y, span.z);
      windowParts.push(part);
    }
    const roof = new THREE.BoxGeometry(
      block.width + FACADES.roof.overhang * 2,
      FACADES.roof.thickness,
      block.depth + FACADES.roof.overhang * 2,
    );
    roof.translate(block.x, block.height + FACADES.roof.thickness / 2, block.z);
    roofParts.push(roof);
  }

  const plasterMap = makeTexture(makeArt(FACADES.plaster.size, FACADES.plaster.size, drawPlaster), renderer);
  plasterMap.repeat.set(2, 1);
  const plasterBump = makeBump(makeArt(FACADES.plaster.size, FACADES.plaster.size, drawPlaster));
  const bodyMaterial = new THREE.MeshStandardMaterial({
    map: plasterMap,
    bumpMap: plasterBump,
    bumpScale: 0.3,
    vertexColors: true,
    roughness: 0.95,
  });
  const windowMaterial = new THREE.MeshStandardMaterial({ color: FACADES.colors.window, roughness: 0.6 });
  const zincTexture = makeTexture(makeArt(FACADES.roof.textureSize, FACADES.roof.textureSize, drawZinc), renderer);
  zincTexture.repeat.set(FACADES.roof.textureRepeat, FACADES.roof.textureRepeat);
  const roofMaterial = new THREE.MeshStandardMaterial({
    map: zincTexture,
    color: FACADES.colors.roofTint,
    metalness: 0.25,
    roughness: 0.55,
  });

  const bodies = new THREE.Mesh(mergedOrThrow(bodyParts), bodyMaterial);
  const windows = new THREE.Mesh(mergedOrThrow(windowParts), windowMaterial);
  const roofs = new THREE.Mesh(mergedOrThrow(roofParts), roofMaterial);
  scene.add(bodies, windows, roofs);

  const plan = litWindowPlan();
  const litParts = [];
  const tvParts = [];
  for (const pane of plan) {
    const spec = FACADES.window;
    const part = new THREE.BoxGeometry(
      pane.horizontal ? spec.width * LIT_WINDOWS.paneInset : LIT_WINDOWS.paneThickness,
      spec.height * LIT_WINDOWS.paneInset,
      pane.horizontal ? LIT_WINDOWS.paneThickness : spec.width * LIT_WINDOWS.paneInset,
    );
    part.translate(
      pane.horizontal ? pane.x : pane.x + pane.normal * LIT_WINDOWS.paneProud,
      pane.y,
      pane.horizontal ? pane.z + pane.normal * LIT_WINDOWS.paneProud : pane.z,
    );
    const tone = pane.tone === 'cool' ? LIT_WINDOWS.cool : LIT_WINDOWS.warm;
    const vertexColors = new Float32Array(part.attributes.position.count * 3);
    for (let i = 0; i < part.attributes.position.count; i++) {
      vertexColors[i * 3] = tone[0];
      vertexColors[i * 3 + 1] = tone[1];
      vertexColors[i * 3 + 2] = tone[2];
    }
    part.setAttribute('color', new THREE.BufferAttribute(vertexColors, 3));
    if (pane.tv) tvParts.push(part);
    else litParts.push(part);
  }
  const litMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
  const litMesh = new THREE.Mesh(mergedOrThrow(litParts), litMaterial);
  litMesh.name = 'facade-lit-windows';
  scene.add(litMesh);
  const tvColor = new THREE.Color(...LIT_WINDOWS.cool);
  const tvMaterial = new THREE.MeshBasicMaterial({ color: tvColor.clone() });
  const tvMesh = tvParts.length ? new THREE.Mesh(mergedOrThrow(tvParts), tvMaterial) : null;
  if (tvMesh) {
    tvMesh.name = 'facade-tv-window';
    scene.add(tvMesh);
  }

  /** @type {number} */
  let moodFactor = MOOD_LIGHT.day;
  litMaterial.color.setScalar(moodFactor);

  return {
    drawCallBudget: 5,
    update(t) {
      if (!tvMesh) return;
      const flicker = reducedMotion ? TV_FLICKER.max : tvFlicker(t);
      tvMaterial.color.setRGB(tvColor.r * flicker * moodFactor, tvColor.g * flicker * moodFactor, tvColor.b * flicker * moodFactor);
    },
    setMood(mood) {
      moodFactor = MOOD_LIGHT[mood] ?? MOOD_LIGHT.day;
      litMaterial.color.setScalar(moodFactor);
    },
  };
}
