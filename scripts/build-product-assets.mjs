import { mkdir, writeFile } from 'node:fs/promises';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const OUT_DIR = new URL('../assets/products/', import.meta.url);

const PALETTE = {
  dark: '#452719',
  cream: '#f5efe6',
  parchment: '#e5d9c9',
};

function colorize(geometry, hex) {
  const color = new THREE.Color(hex);
  const count = geometry.attributes.position.count;
  const array = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    array[i * 3] = color.r;
    array[i * 3 + 1] = color.g;
    array[i * 3 + 2] = color.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(array, 3));
  geometry.deleteAttribute('uv');
  return geometry;
}

function parts(names) {
  return names.map(([geometry, hex]) => colorize(geometry, hex));
}

function waiwaiPouch() {
  const body = new THREE.CylinderGeometry(0.155, 0.14, 0.3, 14);
  body.rotateY(Math.PI / 5);
  body.translate(0, 0.15, 0);
  const belly = new THREE.CylinderGeometry(0.158, 0.155, 0.12, 14);
  belly.rotateY(Math.PI / 5);
  belly.translate(0, 0.14, 0);
  const crimp = new THREE.BoxGeometry(0.21, 0.035, 0.09);
  crimp.rotateY(Math.PI / 5);
  crimp.translate(0, 0.315, 0);
  const fin = new THREE.BoxGeometry(0.2, 0.06, 0.02);
  fin.rotateY(Math.PI / 5);
  fin.translate(0, 0.35, 0);
  const band = new THREE.CylinderGeometry(0.163, 0.163, 0.1, 14);
  band.rotateY(Math.PI / 5);
  band.translate(0, 0.15, 0);
  return parts([
    [body, '#d94f2b'],
    [belly, '#d94f2b'],
    [crimp, '#b23a1d'],
    [fin, '#b23a1d'],
    [band, PALETTE.cream],
  ]);
}

function ilamTeaPouch() {
  const body = new THREE.CylinderGeometry(0.15, 0.13, 0.3, 12);
  body.rotateY(Math.PI / 6);
  body.translate(0, 0.15, 0);
  const foldA = new THREE.BoxGeometry(0.16, 0.05, 0.02);
  foldA.rotateY(Math.PI / 6);
  foldA.rotateX(0.5);
  foldA.translate(0, 0.33, 0.01);
  const foldB = new THREE.BoxGeometry(0.16, 0.05, 0.02);
  foldB.rotateY(Math.PI / 6);
  foldB.rotateX(-0.5);
  foldB.translate(0, 0.33, -0.01);
  const band = new THREE.CylinderGeometry(0.156, 0.156, 0.09, 12);
  band.rotateY(Math.PI / 6);
  band.translate(0, 0.16, 0);
  const crest = new THREE.CylinderGeometry(0.158, 0.158, 0.035, 12);
  crest.rotateY(Math.PI / 6);
  crest.translate(0, 0.24, 0);
  return parts([
    [body, '#4a5d3a'],
    [foldA, '#3a4a2c'],
    [foldB, '#3a4a2c'],
    [band, PALETTE.parchment],
    [crest, '#d99a2b'],
  ]);
}

function gungdiGheePot() {
  const belly = new THREE.CylinderGeometry(0.16, 0.11, 0.18, 16);
  belly.translate(0, 0.1, 0);
  const shoulder = new THREE.CylinderGeometry(0.1, 0.16, 0.05, 16);
  shoulder.translate(0, 0.215, 0);
  const neck = new THREE.CylinderGeometry(0.075, 0.1, 0.04, 16);
  neck.translate(0, 0.255, 0);
  const lid = new THREE.CylinderGeometry(0.1, 0.1, 0.025, 16);
  lid.translate(0, 0.28, 0);
  const knob = new THREE.SphereGeometry(0.03, 10, 8);
  knob.translate(0, 0.3, 0);
  const handle = new THREE.TorusGeometry(0.045, 0.011, 8, 14, Math.PI);
  handle.rotateY(Math.PI / 2);
  handle.translate(0.16, 0.14, 0);
  return parts([
    [belly, '#b06a35'],
    [shoulder, '#b06a35'],
    [neck, '#b06a35'],
    [lid, PALETTE.dark],
    [knob, PALETTE.dark],
    [handle, PALETTE.dark],
  ]);
}

function riceSack() {
  const belly = new THREE.CylinderGeometry(0.17, 0.145, 0.26, 12);
  belly.translate(0, 0.14, 0);
  const shoulder = new THREE.CylinderGeometry(0.1, 0.17, 0.08, 12);
  shoulder.translate(0, 0.31, 0);
  const cinch = new THREE.CylinderGeometry(0.105, 0.105, 0.03, 12);
  cinch.translate(0, 0.345, 0);
  const tuft = new THREE.CylinderGeometry(0.045, 0.07, 0.05, 10);
  tuft.translate(0, 0.385, 0);
  const band = new THREE.CylinderGeometry(0.176, 0.176, 0.07, 12);
  band.translate(0, 0.13, 0);
  return parts([
    [belly, '#c9a86a'],
    [shoulder, '#c9a86a'],
    [cinch, PALETTE.dark],
    [tuft, '#b8925a'],
    [band, PALETTE.dark],
  ]);
}

function oilBottle() {
  const body = new THREE.CylinderGeometry(0.105, 0.115, 0.24, 14);
  body.translate(0, 0.12, 0);
  const shoulder = new THREE.CylinderGeometry(0.045, 0.105, 0.09, 14);
  shoulder.translate(0, 0.285, 0);
  const neck = new THREE.CylinderGeometry(0.042, 0.045, 0.05, 12);
  neck.translate(0, 0.355, 0);
  const cap = new THREE.CylinderGeometry(0.05, 0.05, 0.045, 12);
  cap.translate(0, 0.4, 0);
  const band = new THREE.CylinderGeometry(0.116, 0.116, 0.09, 14);
  band.translate(0, 0.12, 0);
  return parts([
    [body, '#c98a1f'],
    [shoulder, '#c98a1f'],
    [neck, '#c98a1f'],
    [cap, PALETTE.dark],
    [band, PALETTE.parchment],
  ]);
}

const FORGE = {
  'waiwai-5pack': waiwaiPouch,
  'ilam-tea-250g': ilamTeaPouch,
  'gungdi-ghee': gungdiGheePot,
  'marsyangdi-rice-5kg': riceSack,
  'toriko-tel-1l': oilBottle,
};

function buildGlb(geometry) {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const color = geometry.attributes.color;
  const index = geometry.index;
  const vertexCount = position.count;

  const chunks = [];
  let offset = 0;
  const push = (typedArray) => {
    const pad = (4 - (offset % 4)) % 4;
    if (pad > 0) {
      chunks.push(Buffer.alloc(pad));
      offset += pad;
    }
    const bytes = Buffer.from(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
    chunks.push(bytes);
    const view = { buffer: 0, byteOffset: offset, byteLength: bytes.byteLength };
    offset += bytes.byteLength;
    return view;
  };

  const IndexArray = vertexCount < 65536 ? Uint16Array : Uint32Array;
  const flatIndex = new IndexArray(index.count);
  for (let i = 0; i < index.count; i += 1) flatIndex[i] = index.getX(i);
  const indexView = push(flatIndex);

  const flatPosition = new Float32Array(position.array);
  const positionView = push(flatPosition);
  const flatNormal = new Float32Array(normal.array);
  const normalView = push(flatNormal);
  const flatColor = new Float32Array(color.array);
  const colorView = push(flatColor);

  const bin = Buffer.concat(chunks);
  const gltf = {
    asset: { version: '2.0', generator: 'sagarmatha-asset-forge' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 1, NORMAL: 2, COLOR_0: 3 }, indices: 0, material: 0 }] }],
    materials: [
      { pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0.02, roughnessFactor: 0.85 } },
    ],
    accessors: [
      {
        bufferView: 0,
        componentType: vertexCount < 65536 ? 5123 : 5125,
        count: index.count,
        type: 'SCALAR',
        min: [0],
        max: [vertexCount - 1],
      },
      { bufferView: 1, componentType: 5126, count: vertexCount, type: 'VEC3', min: [box.min.x, box.min.y, box.min.z], max: [box.max.x, box.max.y, box.max.z] },
      { bufferView: 2, componentType: 5126, count: vertexCount, type: 'VEC3' },
      { bufferView: 3, componentType: 5126, count: vertexCount, type: 'VEC3' },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: indexView.byteOffset, byteLength: indexView.byteLength },
      { buffer: 0, byteOffset: positionView.byteOffset, byteLength: positionView.byteLength },
      { buffer: 0, byteOffset: normalView.byteOffset, byteLength: normalView.byteLength },
      { buffer: 0, byteOffset: colorView.byteOffset, byteLength: colorView.byteLength },
    ],
    buffers: [{ byteLength: bin.byteLength }],
  };

  const jsonBytes = Buffer.from(JSON.stringify(gltf), 'utf8');
  const jsonPad = (4 - (jsonBytes.byteLength % 4)) % 4;
  const jsonPadded = Buffer.concat([jsonBytes, Buffer.alloc(jsonPad, 0x20)]);
  const binPad = (4 - (bin.byteLength % 4)) % 4;
  const binPadded = Buffer.concat([bin, Buffer.alloc(binPad)]);
  const total = 12 + 8 + jsonPadded.byteLength + 8 + binPadded.byteLength;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(total, 8);
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonPadded.byteLength, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binPadded.byteLength, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jsonHeader, jsonPadded, binHeader, binPadded]);
}

await mkdir(OUT_DIR, { recursive: true });
for (const [skuId, build] of Object.entries(FORGE)) {
  const merged = mergeGeometries(build());
  if (!merged.index) {
    const count = merged.attributes.position.count;
    const indices = new Uint32Array(count);
    for (let i = 0; i < count; i += 1) indices[i] = i;
    merged.setIndex(new THREE.BufferAttribute(indices, 1));
  }
  const glb = buildGlb(merged);
  const out = new URL(`${skuId}.glb`, OUT_DIR);
  await writeFile(out, glb);
  const box = merged.boundingBox;
  console.log(`${skuId}.glb ${(glb.byteLength / 1024).toFixed(1)} KiB height ${(box.max.y - box.min.y).toFixed(3)} m`);
}
