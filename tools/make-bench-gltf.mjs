// Builds assets/bench.gltf: a small hand-authored glTF bench used around campus.
// Run: node tools/make-bench-gltf.mjs
import * as THREE from 'three';
import { writeFileSync, mkdirSync } from 'node:fs';

const box = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
const pos = box.getAttribute('position').array;
const nor = box.getAttribute('normal').array;
const count = box.getAttribute('position').count;

const posBytes = Buffer.from(pos.buffer.slice(pos.byteOffset, pos.byteOffset + pos.byteLength));
const norBytes = Buffer.from(nor.buffer.slice(nor.byteOffset, nor.byteOffset + nor.byteLength));
const buffer = Buffer.concat([posBytes, norBytes]);

const materials = [
  { name: 'Bench wood', pbrMetallicRoughness: { baseColorFactor: [0.62, 0.4, 0.2, 1], metallicFactor: 0, roughnessFactor: 0.82 } },
  { name: 'Bench iron', pbrMetallicRoughness: { baseColorFactor: [0.12, 0.13, 0.15, 1], metallicFactor: 0.7, roughnessFactor: 0.5 } },
];

const gltf = {
  asset: { version: '2.0', generator: 'Campus Alive bench tool' },
  scene: 0,
  scenes: [{ name: 'Bench', nodes: [0] }],
  nodes: [
    { name: 'Bench', children: [1, 2, 3, 4, 5, 6, 7] },
    { name: 'Seat', mesh: 0, translation: [0, 0.46, 0], scale: [1.8, 0.09, 0.52] },
    { name: 'Back', mesh: 0, translation: [0, 0.74, -0.22], scale: [1.8, 0.42, 0.07] },
    { name: 'BackTop', mesh: 0, translation: [0, 0.97, -0.22], scale: [1.86, 0.06, 0.1] },
    { name: 'LegL', mesh: 1, translation: [-0.72, 0.23, 0], scale: [0.08, 0.46, 0.46] },
    { name: 'LegR', mesh: 1, translation: [0.72, 0.23, 0], scale: [0.08, 0.46, 0.46] },
    { name: 'ArmL', mesh: 1, translation: [-0.86, 0.66, 0], scale: [0.05, 0.05, 0.5] },
    { name: 'ArmR', mesh: 1, translation: [0.86, 0.66, 0], scale: [0.05, 0.05, 0.5] },
  ],
  meshes: [
    { name: 'WoodBox', primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, material: 0 }] },
    { name: 'IronBox', primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, material: 1 }] },
  ],
  materials,
  buffers: [{ byteLength: buffer.length, uri: `data:application/octet-stream;base64,${buffer.toString('base64')}` }],
  bufferViews: [
    { buffer: 0, byteOffset: 0, byteLength: posBytes.length, target: 34962 },
    { buffer: 0, byteOffset: posBytes.length, byteLength: norBytes.length, target: 34962 },
  ],
  accessors: [
    { bufferView: 0, componentType: 5126, count, type: 'VEC3', min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5] },
    { bufferView: 1, componentType: 5126, count, type: 'VEC3' },
  ],
};

mkdirSync('assets', { recursive: true });
writeFileSync('assets/bench.gltf', JSON.stringify(gltf, null, 2));
console.log('wrote assets/bench.gltf');
