import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { OBSTACLES, STREET, MOOD_LIGHT } from './layout.js';
import { ARCHITECTURE } from './architecture.js';
import { THEME } from './theme.js';
import { MANDALA } from './mandala.js';
import { makeArt, makeTexture, drawBurlap, drawQrPattern, drawGlowDot, GLOW_DOT } from './art.js';

export const PROPS = {
  counterTopHeight: 1.07,
  jar: { radii: [0.13, 0.16, 0.14, 0.09, 0.11, 0.09], heights: [0.01, 0.08, 0.18, 0.26, 0.3, 0.33], scales: [1.0, 0.78, 0.62] },
  scale: { baseRadius: 0.09, baseHeight: 0.022, rodHeight: 0.36, beamLength: 0.36, panRadius: 0.05, panHeight: 0.012, hangDrop: 0.07 },
  sack: { radii: [0.01, 0.22, 0.26, 0.24, 0.13, 0.07, 0.075], heights: [0, 0.02, 0.12, 0.26, 0.34, 0.4, 0.44], tilt: 0.18 },
  glass: { radius: 0.035, height: 0.095, teaHeight: 0.055 },
  qr: { width: 0.13, height: 0.19, thickness: 0.016, tilt: -0.32 },
  glaze: { color: 0x8a3b22, roughness: 0.3, clearcoat: 1.0, clearcoatRoughness: 0.18 },
  glassPane: { color: 0xd8e4e0, roughness: 0.05, transmission: 0.85, thickness: 0.04, ior: 1.45, fallbackOpacity: 0.35 },
  scatter: {
    pebbleCount: 84,
    petalCount: 48,
    pebble: { radius: 0.035, color: 0x8a8578 },
    petal: { radius: 0.05, color: 0xea580c },
    y: 0.012,
    obstaclePad: 0.2,
    mandalaPad: 0.4,
    streetPad: 1,
  },
  colors: {
    brass: 0xb08d3e,
    tea: 0xc07a2a,
    card: 0xf5f2ea,
  },
};

/** @param {number} seed @returns {number} deterministic hash in [0, 1) */
function hash01(seed) {
  return Math.abs(Math.sin(seed) * 43758.5453) % 1;
}

/** @param {string | null} gpuName @returns {boolean} true when the GPU string identifies a software rasterizer */
export function isSoftwareGpu(gpuName) {
  if (!gpuName) return false;
  return /swiftshader|llvmpipe|softpipe|software/i.test(gpuName);
}

/**
 * Transmission renders the opaque scene to an internal buffer every frame;
 * on software rasterizers that starves the main thread, so the tier falls
 * back to blended transparency there.
 * @param {THREE.WebGLRenderer} renderer @returns {boolean}
 */
function hardwareAccelerated(renderer) {
  const gl = renderer.getContext();
  const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
  if (!debugInfo) return true;
  return !isSoftwareGpu(String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)));
}

/** @param {number} x @param {number} z @returns {boolean} */
function isFreeSpot(x, z) {
  const pad = PROPS.scatter.obstaclePad;
  for (const box of OBSTACLES) {
    if (x > box.minX - pad && x < box.maxX + pad && z > box.minZ - pad && z < box.maxZ + pad) return false;
  }
  const mandalaDistance = Math.hypot(x - MANDALA.southPosition[0], z - MANDALA.southPosition[2]);
  return mandalaDistance > MANDALA.size / 2 + PROPS.scatter.mandalaPad;
}

/**
 * Deterministic pebble + marigold petal scatter across the street, clear of
 * obstacles and the south aripana mandala.
 * @returns {{ pebbles: Array<{ x: number, z: number, scale: number, rot: number }>, petals: Array<{ x: number, z: number, rot: number, tilt: number }> }}
 */
export function scatterPlacements() {
  const span = Math.max(STREET.maxX, STREET.maxZ) - PROPS.scatter.streetPad;
  const pebbles = [];
  const petals = [];
  for (let i = 0; pebbles.length < PROPS.scatter.pebbleCount && i < PROPS.scatter.pebbleCount * 8; i++) {
    const x = (hash01(i * 12.9898 + 4.7) * 2 - 1) * span;
    const z = (hash01(i * 78.233 + 2.1) * 2 - 1) * span;
    if (!isFreeSpot(x, z)) continue;
    pebbles.push({ x, z, scale: 0.6 + hash01(i * 33.1) * 0.8, rot: hash01(i * 7.7) * Math.PI });
  }
  for (let i = 0; petals.length < PROPS.scatter.petalCount && i < PROPS.scatter.petalCount * 8; i++) {
    const x = (hash01(i * 51.7 + 9.3) * 2 - 1) * span;
    const z = (hash01(i * 23.3 + 6.8) * 2 - 1) * span;
    if (!isFreeSpot(x, z)) continue;
    petals.push({ x, z, rot: hash01(i * 41.9) * Math.PI * 2, tilt: hash01(i * 13.3) * 0.3 });
  }
  return { pebbles, petals };
}

/** @param {THREE.Scene} scene @returns {{ pebbles: THREE.InstancedMesh, petals: THREE.InstancedMesh }} */
function buildScatter(scene) {
  const { pebbles, petals } = scatterPlacements();
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const position = new THREE.Vector3();
  const scaleVector = new THREE.Vector3();

  const pebbleGeometry = new THREE.DodecahedronGeometry(PROPS.scatter.pebble.radius, 0);
  const pebbleMaterial = new THREE.MeshStandardMaterial({ color: PROPS.scatter.pebble.color, roughness: 0.95 });
  const pebbleMesh = new THREE.InstancedMesh(pebbleGeometry, pebbleMaterial, pebbles.length);
  pebbleMesh.receiveShadow = true;
  for (const [index, pebble] of pebbles.entries()) {
    position.set(pebble.x, PROPS.scatter.y, pebble.z);
    euler.set(0, pebble.rot, 0);
    quaternion.setFromEuler(euler);
    scaleVector.setScalar(pebble.scale);
    pebbleMesh.setMatrixAt(index, matrix.compose(position, quaternion, scaleVector));
  }
  scene.add(pebbleMesh);

  const petalGeometry = new THREE.CylinderGeometry(
    PROPS.scatter.petal.radius,
    PROPS.scatter.petal.radius * 0.6,
    0.008,
    6,
  );
  const petalMaterial = new THREE.MeshStandardMaterial({ color: PROPS.scatter.petal.color, roughness: 0.85 });
  const petalMesh = new THREE.InstancedMesh(petalGeometry, petalMaterial, petals.length);
  petalMesh.receiveShadow = true;
  for (const [index, petal] of petals.entries()) {
    position.set(petal.x, PROPS.scatter.y, petal.z);
    euler.set(petal.tilt, petal.rot, petal.tilt);
    quaternion.setFromEuler(euler);
    scaleVector.setScalar(1);
    petalMesh.setMatrixAt(index, matrix.compose(position, quaternion, scaleVector));
  }
  scene.add(petalMesh);

  return { pebbles: pebbleMesh, petals: petalMesh };
}

const PROP_NAMES = ['jar-large', 'jar-medium', 'jar-small', 'balance-scale', 'chiya-glass', 'qr-stand'];

export const PROPS_DRAW_CALL_BUDGET = 9;

/**
 * Pure prop layout derived from layout.js OBSTACLES — every prop sits on a named base box.
 * @returns {Array<{ name: string, position: [number, number, number], base: string }>}
 */
export function propPlacements() {
  const counter = OBSTACLES.find((box) => box.name === 'Wooden Counter');
  if (!counter) throw new Error('layout.js must define the wooden counter');
  const top = PROPS.counterTopHeight;
  const midZ = (counter.minZ + counter.maxZ) / 2;
  return [
    { name: 'jar-large', position: [counter.minX + 0.55, top, counter.minZ + 0.62], base: 'Wooden Counter' },
    { name: 'jar-medium', position: [counter.minX + 1.1, top, counter.maxZ - 0.42], base: 'Wooden Counter' },
    { name: 'jar-small', position: [counter.maxX - 0.92, top, midZ], base: 'Wooden Counter' },
    { name: 'balance-scale', position: [counter.maxX - 0.42, top, counter.maxZ - 0.38], base: 'Wooden Counter' },
    { name: 'chiya-glass', position: [counter.minX + 1.85, top, midZ + 0.08], base: 'Wooden Counter' },
    { name: 'qr-stand', position: [counter.maxX - 0.22, top, counter.minZ + 0.3], base: 'Wooden Counter' },
  ];
}

/**
 * Sack line on the east pedi, derived from the Back Brick Wall box + pedi depth.
 * @returns {Array<{ name: string, position: [number, number, number], scale: number, lean: number }>}
 */
export function sackPlacements() {
  const back = OBSTACLES.find((box) => box.name === 'Back Brick Wall');
  if (!back) throw new Error('layout.js must define the back wall');
  const x = back.maxX + 0.28;
  return [
    { name: 'sack-a', position: [x, 0.18, 1.42], scale: 1.0, lean: PROPS.sack.tilt },
    { name: 'sack-b', position: [x, 0.18, 0.86], scale: 0.88, lean: -PROPS.sack.tilt * 0.7 },
    { name: 'sack-c', position: [x - 0.05, 0.18 + 0.3, 1.14], scale: 0.62, lean: PROPS.sack.tilt * 1.4 },
  ];
}

/** @param {Array<[number, number]>} radiiHeights @param {number} scale @param {number} leanZ @param {[number, number, number]} position @returns {THREE.BufferGeometry} */
function placedLathe(radiiHeights, scale, leanZ, position) {
  const geometry = new THREE.LatheGeometry(
    radiiHeights.map(([radius, height]) => new THREE.Vector2(radius, height)),
    14,
  );
  geometry.rotateZ(leanZ);
  geometry.scale(scale, scale, scale);
  geometry.translate(position[0], position[1], position[2]);
  return geometry;
}

/** @param {THREE.BufferGeometry[]} parts @returns {THREE.BufferGeometry} */
function mergedOrThrow(parts) {
  const merged = mergeGeometries(parts);
  if (!merged) throw new Error('prop geometry merge failed');
  return merged;
}

/** @returns {THREE.BufferGeometry} */
function balanceScaleGeometry() {
  const spec = PROPS.scale;
  const parts = [
    new THREE.CylinderGeometry(spec.baseRadius, spec.baseRadius * 1.15, spec.baseHeight, 12).translate(0, spec.baseHeight / 2, 0),
    new THREE.CylinderGeometry(0.008, 0.008, spec.rodHeight, 8).translate(0, spec.rodHeight / 2, 0),
    new THREE.BoxGeometry(spec.beamLength, 0.012, 0.012).translate(0, spec.rodHeight, 0),
  ];
  for (const side of [-1, 1]) {
    parts.push(
      new THREE.CylinderGeometry(0.0025, 0.0025, spec.hangDrop, 6).translate(side * spec.beamLength / 2, spec.rodHeight - spec.hangDrop / 2, 0),
    );
    parts.push(
      new THREE.CylinderGeometry(spec.panRadius, spec.panRadius * 0.7, spec.panHeight, 12).translate(
        side * spec.beamLength / 2,
        spec.rodHeight - spec.hangDrop - spec.panHeight / 2,
        0,
      ),
    );
  }
  return mergedOrThrow(parts);
}

/** @param {number} scale @returns {THREE.BufferGeometry} */
function jarGeometry(scale) {
  const { radii, heights } = PROPS.jar;
  const profile = /** @type {Array<[number, number]>} */ (radii.map((radius, index) => [radius, heights[index]]));
  profile.push([radii[radii.length - 1] * 1.15, heights[heights.length - 1] + 0.02]);
  return placedLathe(profile, scale, 0, [0, 0, 0]);
}

/** @param {number} scale @param {number} lean @param {[number, number, number]} position @returns {THREE.BufferGeometry} */
function sackGeometry(scale, lean, position) {
  const { radii, heights } = PROPS.sack;
  const profile = /** @type {Array<[number, number]>} */ (radii.map((radius, index) => [radius, heights[index]]));
  return placedLathe(profile, scale, lean, position);
}

/**
 * Counter and pedi props per references 02/03: jars, brass balance scale, chiya glass,
 * QR stand, burlap sacks. Same-material parts are merged into single draw calls.
 * @param {THREE.Scene} scene @param {THREE.WebGLRenderer} renderer @returns {{ drawCallBudget: number }}
 */
export function buildProps(scene, renderer) {
  const brassMaterial = new THREE.MeshStandardMaterial({ color: PROPS.colors.brass, metalness: 0.85, roughness: 0.35 });
  const glazeMaterial = new THREE.MeshPhysicalMaterial({
    color: PROPS.glaze.color,
    roughness: PROPS.glaze.roughness,
    clearcoat: PROPS.glaze.clearcoat,
    clearcoatRoughness: PROPS.glaze.clearcoatRoughness,
  });
  const glassMaterial = hardwareAccelerated(renderer)
    ? new THREE.MeshPhysicalMaterial({
        color: PROPS.glassPane.color,
        roughness: PROPS.glassPane.roughness,
        transmission: PROPS.glassPane.transmission,
        thickness: PROPS.glassPane.thickness,
        ior: PROPS.glassPane.ior,
      })
    : new THREE.MeshStandardMaterial({
        color: PROPS.glassPane.color,
        roughness: PROPS.glassPane.roughness,
        transparent: true,
        opacity: PROPS.glassPane.fallbackOpacity,
      });
  const teaMaterial = new THREE.MeshStandardMaterial({ color: PROPS.colors.tea, roughness: 0.2 });
  const cardMaterial = new THREE.MeshStandardMaterial({ color: PROPS.colors.card, roughness: 0.85 });
  const qrMaterial = new THREE.MeshStandardMaterial({ map: makeTexture(makeArt(128, 128, drawQrPattern), renderer), roughness: 0.8 });
  const burlapMaterial = new THREE.MeshStandardMaterial({ map: makeTexture(makeArt(256, 256, drawBurlap), renderer), roughness: 0.95 });

  const placements = propPlacements();
  const byName = new Map(placements.map((placement) => [placement.name, placement]));

  const jarGeometries = PROPS.jar.scales.map((scale) => jarGeometry(scale));
  const jars = new THREE.Mesh(mergedOrThrow(jarGeometries), glazeMaterial);
  jars.castShadow = true;
  scene.add(jars);

  const scalePlacement = /** @type {{ position: [number, number, number] }} */ (byName.get('balance-scale'));
  const balanceScale = new THREE.Mesh(balanceScaleGeometry(), brassMaterial);
  balanceScale.position.set(...scalePlacement.position);
  balanceScale.castShadow = true;
  scene.add(balanceScale);

  const glassPlacement = /** @type {{ position: [number, number, number] }} */ (byName.get('chiya-glass'));
  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(PROPS.glass.radius, PROPS.glass.radius * 0.92, PROPS.glass.height, 12),
    glassMaterial,
  );
  glass.position.set(glassPlacement.position[0], glassPlacement.position[1] + PROPS.glass.height / 2, glassPlacement.position[2]);
  const tea = new THREE.Mesh(
    new THREE.CylinderGeometry(PROPS.glass.radius * 0.85, PROPS.glass.radius * 0.8, PROPS.glass.teaHeight, 12),
    teaMaterial,
  );
  tea.position.set(glassPlacement.position[0], glassPlacement.position[1] + PROPS.glass.teaHeight / 2 + 0.012, glassPlacement.position[2]);
  scene.add(glass, tea);

  const qrPlacement = /** @type {{ position: [number, number, number] }} */ (byName.get('qr-stand'));
  const card = new THREE.Mesh(
    new THREE.BoxGeometry(PROPS.qr.thickness, PROPS.qr.height, PROPS.qr.width),
    cardMaterial,
  );
  card.position.set(...qrPlacement.position);
  card.rotation.z = PROPS.qr.tilt;
  const qrFace = new THREE.Mesh(new THREE.PlaneGeometry(PROPS.qr.width * 0.82, PROPS.qr.width * 0.82), qrMaterial);
  qrFace.position.set(
    qrPlacement.position[0] + Math.sin(-PROPS.qr.tilt) * PROPS.qr.thickness,
    qrPlacement.position[1] + PROPS.qr.height / 2 + Math.cos(-PROPS.qr.tilt) * 0.02,
    qrPlacement.position[2],
  );
  qrFace.rotation.z = PROPS.qr.tilt;
  qrFace.rotation.y = Math.PI;
  scene.add(card, qrFace);

  const placements2 = sackPlacements();
  const sackGeometries = placements2.map((sack) => sackGeometry(sack.scale, sack.lean, sack.position));
  const sacks = new THREE.Mesh(mergedOrThrow(sackGeometries), burlapMaterial);
  sacks.castShadow = true;
  scene.add(sacks);

  buildScatter(scene);

  return { drawCallBudget: PROPS_DRAW_CALL_BUDGET };
}

export const STRING_LIGHTS = {
  bulbCount: 12,
  sag: 0.09,
  y: 2.3,
  wireThickness: 0.012,
  bulbRadius: 0.032,
  glowSize: 0.24,
  glowOpacity: 0.5,
  shimmerAmp: 0.12,
  shimmerSpeed: 1.7,
  marigold: /** @type {[number, number, number]} */ ([1.6, 0.85, 0.3]),
  warmBulb: /** @type {[number, number, number]} */ ([1.7, 1.3, 0.75]),
};

/**
 * Pure eave-line plan for the string lights, derived from the same pedi-strip
 * geometry as the contact decals — never hand-copied coordinates.
 * @returns {Array<{ axis: 'x' | 'z', fixed: number, from: number, to: number }>}
 */
export function stringLightPlan() {
  const back = OBSTACLES.find((box) => box.name === 'Back Brick Wall');
  const left = OBSTACLES.find((box) => box.name === 'Left Brick Wall');
  if (!back || !left) return [];
  const depth = ARCHITECTURE.pediDepth;
  const strip = THEME.contact.stripWidth;
  return [
    { axis: 'z', fixed: back.maxX + depth + strip / 2, from: back.minZ, to: left.maxZ + depth },
    { axis: 'x', fixed: left.maxZ + depth + strip / 2, from: left.minX, to: back.maxX + depth },
  ];
}

/**
 * Tihar string lights along both pedi eaves: merged wire, merged HDR bulbs
 * (vertex-color bloom feed), merged crossed glow quads — 3 draw calls.
 * @param {THREE.Scene} scene @param {THREE.WebGLRenderer} renderer @param {{ reducedMotion?: boolean }} [options]
 * @returns {{ drawCallBudget: number, update: (t: number) => void, setMood: (mood: 'day' | 'dusk' | 'night') => void }}
 */
export function buildStringLights(scene, renderer, options = {}) {
  const reducedMotion = options.reducedMotion === true;
  const lines = stringLightPlan();
  const wireParts = [];
  const bulbParts = [];
  const glowParts = [];
  for (const line of lines) {
    const length = line.to - line.from;
    const wire = new THREE.BoxGeometry(
      line.axis === 'x' ? length : STRING_LIGHTS.wireThickness,
      STRING_LIGHTS.wireThickness,
      line.axis === 'x' ? STRING_LIGHTS.wireThickness : length,
    );
    const wireCenter = line.from + length / 2;
    wire.translate(
      line.axis === 'x' ? wireCenter : line.fixed,
      STRING_LIGHTS.y,
      line.axis === 'x' ? line.fixed : wireCenter,
    );
    wireParts.push(wire);
    for (let i = 0; i < STRING_LIGHTS.bulbCount; i++) {
      const t = (i + 0.5) / STRING_LIGHTS.bulbCount;
      const along = line.from + length * t;
      const x = line.axis === 'x' ? along : line.fixed;
      const z = line.axis === 'x' ? line.fixed : along;
      const y = STRING_LIGHTS.y - STRING_LIGHTS.sag * Math.sin(Math.PI * t) - STRING_LIGHTS.bulbRadius;
      const bulb = new THREE.SphereGeometry(STRING_LIGHTS.bulbRadius, 8, 6);
      bulb.translate(x, y, z);
      const tone = i % 2 === 0 ? STRING_LIGHTS.marigold : STRING_LIGHTS.warmBulb;
      const bulbColors = new Float32Array(bulb.attributes.position.count * 3);
      for (let v = 0; v < bulb.attributes.position.count; v++) {
        bulbColors[v * 3] = tone[0];
        bulbColors[v * 3 + 1] = tone[1];
        bulbColors[v * 3 + 2] = tone[2];
      }
      bulb.setAttribute('color', new THREE.BufferAttribute(bulbColors, 3));
      bulbParts.push(bulb);
      for (const rotationY of [0, Math.PI / 2]) {
        const glow = new THREE.PlaneGeometry(STRING_LIGHTS.glowSize, STRING_LIGHTS.glowSize);
        glow.translate(x, y, z);
        glow.rotateY(rotationY);
        glowParts.push(glow);
      }
    }
  }

  const wireMaterial = new THREE.MeshStandardMaterial({ color: 0x1c1410, roughness: 0.9 });
  const wireMesh = new THREE.Mesh(mergedOrThrow(wireParts), wireMaterial);
  wireMesh.name = 'eave-string-wire';
  scene.add(wireMesh);
  const bulbMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
  const bulbMesh = new THREE.Mesh(mergedOrThrow(bulbParts), bulbMaterial);
  bulbMesh.name = 'eave-string-bulbs';
  scene.add(bulbMesh);
  const glowTexture = makeTexture(makeArt(GLOW_DOT.size, GLOW_DOT.size, drawGlowDot), renderer);
  const glowMaterial = new THREE.MeshBasicMaterial({
    map: glowTexture,
    transparent: true,
    opacity: STRING_LIGHTS.glowOpacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const glowMesh = new THREE.Mesh(mergedOrThrow(glowParts), glowMaterial);
  glowMesh.name = 'eave-string-glow';
  glowMesh.renderOrder = 3;
  scene.add(glowMesh);

  /** @type {number} */
  let moodFactor = MOOD_LIGHT.day;
  glowMaterial.opacity = STRING_LIGHTS.glowOpacity * moodFactor;

  return {
    drawCallBudget: 3,
    update(t) {
      if (reducedMotion) return;
      glowMaterial.opacity = STRING_LIGHTS.glowOpacity * moodFactor
        * (1 + STRING_LIGHTS.shimmerAmp * Math.sin(t * STRING_LIGHTS.shimmerSpeed));
    },
    setMood(mood) {
      moodFactor = MOOD_LIGHT[mood] ?? MOOD_LIGHT.day;
      glowMaterial.opacity = STRING_LIGHTS.glowOpacity * moodFactor;
    },
  };
}

export { PROP_NAMES };
