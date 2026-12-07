// Northwood College: the whole campus is assembled here from code.
// Layout is intentionally compact so every corner is reachable on foot.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PartBuilder } from './builder.js';
import { NavGraph } from './nav.js';
import { makeRng } from './utils.js';

const PI = Math.PI;
const TAU = PI * 2;

export const LAYOUT = {
  ground: 220,
  gate: { x: 0, z: 70 },
  playerSpawn: { x: 0, z: 88 },
  ring: { x: 58, zSouth: 50, zNorth: -38 },
  tower: { x: 0, z: 8 },
  lecture: { x: -30, z: 6, w: 28, d: 18 },
  library: { x: 18, z: -18, w: 22, d: 16 },
  cafeteria: { x: 34, z: 14, w: 20, d: 16 },
  arts: { x: 40, z: -12, w: 16, d: 12 },
  court: { x: 34, z: 40, w: 26, d: 14 },
  pitch: { x: -30, z: -20, w: 46, d: 28 },
  carPark: { x: -26, z: 60, w: 26, d: 16 },
  busStop: { x: 5.2, z: 56.5 },
};

// ---------------------------------------------------------------- utilities

function signMaterial(text, { bg = '#2c3558', fg = '#f3e8d4', width = 512, height = 96, font = '600 40px Georgia, serif' } = {}) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, width, height);
  g.strokeStyle = 'rgba(243,232,212,0.55)';
  g.lineWidth = 3;
  g.strokeRect(7, 7, width - 14, height - 14);
  g.fillStyle = fg;
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, width / 2, height / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 });
}

function clockFaceMaterial() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f1e6cf';
  g.beginPath(); g.arc(128, 128, 124, 0, TAU); g.fill();
  g.strokeStyle = '#2b3150';
  g.lineWidth = 7;
  g.beginPath(); g.arc(128, 128, 118, 0, TAU); g.stroke();
  g.lineWidth = 3;
  g.beginPath(); g.arc(128, 128, 104, 0, TAU); g.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU - PI / 2;
    const big = i % 3 === 0;
    g.strokeStyle = big ? '#8c4128' : '#2b3150';
    g.lineWidth = big ? 6 : 3;
    g.beginPath();
    g.moveTo(128 + Math.cos(a) * (big ? 78 : 88), 128 + Math.sin(a) * (big ? 78 : 88));
    g.lineTo(128 + Math.cos(a) * 98, 128 + Math.sin(a) * 98);
    g.stroke();
  }
  g.fillStyle = '#2b3150';
  g.font = '600 24px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const nums = [['XII', 128, 48], ['III', 208, 130], ['VI', 128, 210], ['IX', 48, 130]];
  for (const [n, x, y] of nums) g.fillText(n, x, y);
  g.beginPath(); g.arc(128, 128, 8, 0, TAU); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, transparent: true });
}

function gableRoof(b, m, { x, z, w, d, h, ridge = 'x', mat = m.roofSlate, overhang = 0.6 }) {
  const baseY = arguments[2].y ?? 0;
  const half = ridge === 'x' ? d / 2 : w / 2;
  const span = ridge === 'x' ? w : d;
  const slope = Math.hypot(half, h) + overhang * 0.5;
  const angle = Math.atan2(h, half);
  const slabW = span + overhang * 2;
  const cx = x;
  const cz = z;
  if (ridge === 'x') {
    b.box(slabW, 0.18, slope, mat, cx, baseY + h / 2, cz + half / 2, { rx: angle, bevel: 0 });
    b.box(slabW, 0.18, slope, mat, cx, baseY + h / 2, cz - half / 2, { rx: -angle, bevel: 0 });
    b.cylinder(0.16, 0.16, slabW, 6, m.roofTerracotta, cx, baseY + h + 0.06, cz, { rz: PI / 2 });
    // gable ends
    const shape = new THREE.Shape();
    shape.moveTo(-d / 2, 0); shape.lineTo(d / 2, 0); shape.lineTo(0, h); shape.closePath();
    for (const sx of [-1, 1]) {
      b.add(new THREE.ShapeGeometry(shape), m.plasterCream, cx + sx * (w / 2 - 0.01), baseY, cz, { ry: sx * PI / 2, sx: 1, sy: 1, sz: 1 });
    }
  } else {
    b.box(slope, 0.18, span + overhang * 2, mat, cx + half / 2, baseY + h / 2, cz, { rz: -angle, bevel: 0 });
    b.box(slope, 0.18, span + overhang * 2, mat, cx - half / 2, baseY + h / 2, cz, { rz: angle, bevel: 0 });
    b.cylinder(0.16, 0.16, span + overhang * 2, 6, m.roofTerracotta, cx, baseY + h + 0.06, cz, { rx: PI / 2 });
  }
}

function windowUnit(b, m, { x, y, z, w = 1.2, h = 1.8, facing = 's', lit = false, arch = false, shutters = false }) {
  const glass = lit ? m.glassWarm : m.glass;
  const frame = m.stoneLight;
  const dir = facing === 's' || facing === 'e' ? 1 : -1;
  if (facing === 's' || facing === 'n') {
    const zz = z + dir * 0.03;
    b.box(w, h, 0.05, glass, x, y, zz, { bevel: 0, shadow: false, receive: false });
    b.trim(0.14, h + 0.2, 0.16, frame, x - w / 2 - 0.07, y, z + dir * 0.07);
    b.trim(0.14, h + 0.2, 0.16, frame, x + w / 2 + 0.07, y, z + dir * 0.07);
    b.trim(w + 0.28, 0.14, 0.16, frame, x, y + h / 2 + 0.07, z + dir * 0.07);
    b.trim(w + 0.4, 0.12, 0.28, frame, x, y - h / 2 - 0.06, z + dir * 0.1);
    b.box(0.05, h, 0.07, frame, x, y, z + dir * 0.05, { bevel: 0, shadow: false });
    b.box(w, 0.05, 0.07, frame, x, y, z + dir * 0.05, { bevel: 0, shadow: false });
    if (arch) {
      b.add(new THREE.CircleGeometry(w / 2, 12, 0, PI), glass, x, y + h / 2, zz, { ry: facing === 'n' ? PI : 0, shadow: false });
      b.torus(w / 2, 0.06, 6, 12, PI, frame, x, y + h / 2, z + dir * 0.07, { ry: facing === 'n' ? PI : 0 });
    }
    if (shutters) {
      for (const s of [-1, 1]) b.trim(0.34, h + 0.1, 0.08, m.canopy, x + s * (w / 2 + 0.34), y, z + dir * 0.11);
    }
  } else {
    const xx = x + dir * 0.03;
    b.box(0.05, h, w, glass, xx, y, z, { bevel: 0, shadow: false, receive: false });
    b.trim(0.16, h + 0.2, 0.14, frame, x + dir * 0.07, y, z - w / 2 - 0.07);
    b.trim(0.16, h + 0.2, 0.14, frame, x + dir * 0.07, y, z + w / 2 + 0.07);
    b.trim(0.16, 0.14, w + 0.28, frame, x + dir * 0.07, y + h / 2 + 0.07, z);
    b.trim(0.28, 0.12, w + 0.4, frame, x + dir * 0.1, y - h / 2 - 0.06, z);
    b.box(0.07, h, 0.05, frame, x + dir * 0.05, y, z, { bevel: 0, shadow: false });
    b.box(0.07, 0.05, w, frame, x + dir * 0.05, y, z, { bevel: 0, shadow: false });
    if (arch) {
      b.add(new THREE.CircleGeometry(w / 2, 12, 0, PI), glass, xx, y + h / 2, z, { ry: facing === 'e' ? PI / 2 : -PI / 2, shadow: false });
      b.torus(w / 2, 0.06, 6, 12, PI, frame, x + dir * 0.07, y + h / 2, z, { ry: facing === 'e' ? PI / 2 : -PI / 2 });
    }
    if (shutters) {
      for (const s of [-1, 1]) b.trim(0.08, h + 0.1, 0.34, m.canopy, x + dir * 0.11, y, z + s * (w / 2 + 0.34));
    }
  }
}

function doorUnit(b, m, { x, z, facing = 's', w = 2.2, h = 3.0, open = false, steps = true, mat = m.timberDark, lamp = true }) {
  const dir = facing === 's' || facing === 'e' ? 1 : -1;
  const alongX = facing === 's' || facing === 'n';
  const frame = m.stoneLight;
  if (alongX) {
    const zz = z + dir * 0.05;
    if (!open) {
      b.box(w / 2 - 0.04, h, 0.1, mat, x - w / 4, h / 2, zz, { bevel: 0.02 });
      b.box(w / 2 - 0.04, h, 0.1, mat, x + w / 4, h / 2, zz, { bevel: 0.02 });
    } else {
      // leaves folded flat against the wall
      b.box(w / 2, h, 0.08, mat, x - w / 2 - w / 4, h / 2, z + dir * 0.22, { bevel: 0.02 });
      b.box(w / 2, h, 0.08, mat, x + w / 2 + w / 4, h / 2, z + dir * 0.22, { bevel: 0.02 });
    }
    b.trim(0.2, h + 0.3, 0.22, frame, x - w / 2 - 0.1, h / 2, z + dir * 0.1);
    b.trim(0.2, h + 0.3, 0.22, frame, x + w / 2 + 0.1, h / 2, z + dir * 0.1);
    b.trim(w + 0.4, 0.22, 0.24, frame, x, h + 0.15, z + dir * 0.1);
    b.box(w, 0.7, 0.06, m.glassWarm, x, h - 0.5, zz + dir * 0.04, { bevel: 0, shadow: false });
    if (steps) {
      for (let i = 0; i < 3; i++) {
        b.box(w + 2.4 - i * 0.5, 0.16, 0.55, m.stone, x, 0.08 + i * 0.16, z + dir * (0.55 + (2 - i) * 0.5), { bevel: 0 });
      }
    }
  } else {
    const xx = x + dir * 0.05;
    if (!open) {
      b.box(0.1, h, w / 2 - 0.04, mat, xx, h / 2, z - w / 4, { bevel: 0.02 });
      b.box(0.1, h, w / 2 - 0.04, mat, xx, h / 2, z + w / 4, { bevel: 0.02 });
    } else {
      b.box(0.08, h, w / 2, mat, x + dir * 0.22, h / 2, z - w / 2 - w / 4, { bevel: 0.02 });
      b.box(0.08, h, w / 2, mat, x + dir * 0.22, h / 2, z + w / 2 + w / 4, { bevel: 0.02 });
    }
    b.trim(0.22, h + 0.3, 0.2, frame, x + dir * 0.1, h / 2, z - w / 2 - 0.1);
    b.trim(0.22, h + 0.3, 0.2, frame, x + dir * 0.1, h / 2, z + w / 2 + 0.1);
    b.trim(0.24, 0.22, w + 0.4, frame, x + dir * 0.1, h + 0.15, z);
    b.box(0.06, 0.7, w, m.glassWarm, xx + dir * 0.04, h - 0.5, z, { bevel: 0, shadow: false });
    if (steps) {
      for (let i = 0; i < 3; i++) {
        b.box(0.55, 0.16, w + 2.4 - i * 0.5, m.stone, x + dir * (0.55 + (2 - i) * 0.5), 0.08 + i * 0.16, z, { bevel: 0 });
      }
    }
  }
  if (lamp) {
    b.trim(0.16, 0.3, 0.16, m.iron, x + (alongX ? w / 2 + 0.6 : dir * 0.35), 2.4, z + (alongX ? dir * 0.35 : w / 2 + 0.6));
    b.box(0.22, 0.28, 0.22, m.glassWarm, x + (alongX ? w / 2 + 0.6 : dir * 0.35), 2.2, z + (alongX ? dir * 0.35 : w / 2 + 0.6), { bevel: 0.02 });
  }
}

// ---------------------------------------------------------------- world build

export async function buildCampus(scene, m, quality = 'high') {
  const rng = makeRng(2026);
  const group = new THREE.Group();
  group.name = 'Northwood College';
  scene.add(group);

  const colliders = [];
  const nav = new NavGraph();
  const spots = {
    lectureSeats: [], cafeteriaSeats: [], canopy: [], court: [], pitch: [],
    library: [], busQueue: [], carPark: [], bleacher: [], bench: [], study: [],
  };
  const mapFeatures = [];
  const hoops = [];
  let courtHubId = null;
  let pitchHubId = null;

  const addCollider = (x0, x1, z0, z1, maxY = 8, minY = 0) => {
    colliders.push({
      minX: Math.min(x0, x1), maxX: Math.max(x0, x1),
      minZ: Math.min(z0, z1), maxZ: Math.max(z0, z1),
      minY, maxY,
    });
  };

  const addSpot = (kind, x, z, facing = 0, extra = {}) => {
    const s = { id: `${kind}-${spots[kind].length}`, kind, x, z, facing, occupant: null, ...extra };
    spots[kind].push(s);
    return s;
  };

  const navSpot = (kind, x, z, facing, hubId, extra = {}) => {
    const navId = nav.add(x, z, kind);
    if (hubId != null) nav.link(navId, hubId);
    return addSpot(kind, x, z, facing, { navId, ...extra });
  };

  const mapFeature = (kind, x, z, w, d, label = '') => mapFeatures.push({ kind, x, z, w, d, label });

  // ---------------------------------------------------------------- ground
  {
    const b = new PartBuilder();
    b.plane(220, 220, m.grass, 0, 0, 0, { uvScale: 0.09, receive: true });
    // a softer garden edge beyond the fence
    b.plane(34, 220, m.grass, 0, 0.01, 0, { uvScale: 0.12 });
    b.finish(group, 'ground');
    mapFeature('green', 0, 0, 220, 220);
  }

  // ---------------------------------------------------------------- roads
  const roadY = 0.025;
  {
    const b = new PartBuilder();
    const rx = LAYOUT.ring.x;
    const zs = LAYOUT.ring.zSouth;
    const zn = LAYOUT.ring.zNorth;
    const rw = 7;
    // gate road
    b.box(7, 0.05, 50, m.asphalt, 0, roadY, 74, { uvScale: 0.25, bevel: 0 });
    // ring road
    b.box(rx * 2 + rw, 0.05, rw, m.asphalt, 0, roadY, zs, { uvScale: 0.25, bevel: 0 });
    b.box(rx * 2 + rw, 0.05, rw, m.asphalt, 0, roadY, zn, { uvScale: 0.25, bevel: 0 });
    b.box(rw, 0.05, zs - zn, m.asphalt, rx, roadY, (zs + zn) / 2, { uvScale: 0.25, bevel: 0 });
    b.box(rw, 0.05, zs - zn, m.asphalt, -rx, roadY, (zs + zn) / 2, { uvScale: 0.25, bevel: 0 });

    // curbs
    for (const zz of [zs - 3.6, zs + 3.6]) b.box(rx * 2, 0.12, 0.3, m.stone, 0, 0.06, zz, { bevel: 0.02 });
    for (const xx of [-3.6, 3.6]) b.box(0.3, 0.12, 42, m.stone, xx, 0.06, 72, { bevel: 0.02 });

    // dashed centre lines
    const dash = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.floor(len / 5);
      const ang = Math.atan2(x1 - x0, z1 - z0);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        b.box(0.14, 0.02, 2.4, m.whitePaint, x0 + (x1 - x0) * t, 0.06, z0 + (z1 - z0) * t, { ry: ang, bevel: 0, shadow: false });
      }
    };
    dash(0, 52, 0, 96);
    dash(-rx, zs, rx, zs);
    dash(-rx, zn, rx, zn);
    dash(rx, zn, rx, zs);
    dash(-rx, zn, -rx, zs);

    // zebra crossing on the gate road (students to the bus bay)
    for (let i = 0; i < 7; i++) b.box(0.52, 0.02, 3, m.whitePaint, -3 + i, 0.065, 56, { bevel: 0, shadow: false });
    // zebra crossing over the ring road (courtyard spine)
    for (let i = 0; i < 7; i++) b.box(3, 0.02, 0.52, m.whitePaint, 5, 0.065, 47 + i, { bevel: 0, shadow: false });
    // stop lines
    b.box(0.35, 0.02, 6.6, m.whitePaint, -3.2, 0.065, 52.4, { bevel: 0, shadow: false });
    b.finish(group, 'roads');
    mapFeature('road', 0, 72, 7, 50);
    mapFeature('road', 0, zs, rx * 2, rw);
    mapFeature('road', 0, zn, rx * 2, rw);
    mapFeature('road', rx, 6, rw, zs - zn);
    mapFeature('road', -rx, 6, rw, zs - zn);
  }

  // ---------------------------------------------------------------- paths
  const pathY = 0.035;
  const pathSeg = (b, x0, z0, x1, z1, w = 2.6) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const ang = Math.atan2(x1 - x0, z1 - z0);
    b.box(w, 0.06, len, m.path, (x0 + x1) / 2, pathY, (z0 + z1) / 2, { ry: ang, uvScale: 0.4, bevel: 0 });
  };
  {
    const b = new PartBuilder();
    // main spine from the gate crossing into the courtyard
    pathSeg(b, 5, 50, 5, 44, 3);
    pathSeg(b, 5, 44, 8, 40, 3);
    // courtyard apron
    b.box(34, 0.06, 22, m.path, 7, pathY, 30, { uvScale: 0.4, bevel: 0 });
    // to lecture theatre
    pathSeg(b, -6, 28, -12, 16, 2.8);
    pathSeg(b, -12, 16, -16, 10, 2.8);
    // to library
    pathSeg(b, 10, 22, 14, 4, 2.6);
    pathSeg(b, 14, 4, 18, -8, 2.6);
    // to cafeteria terrace
    pathSeg(b, 22, 30, 26, 22, 2.6);
    pathSeg(b, 26, 22, 24, 16, 2.4);
    // to court
    pathSeg(b, 18, 38, 24, 39, 2.6);
    // to pitch
    pathSeg(b, -8, 26, -10, 4, 2.4);
    pathSeg(b, -10, 4, -10, -4, 2.4);
    // bus bay and car park aprons
    b.box(9, 0.06, 12, m.path, 12.5, pathY, 57, { uvScale: 0.4, bevel: 0 });
    b.box(4, 0.06, 4, m.path, -8, pathY, 58, { uvScale: 0.4, bevel: 0 });
    b.finish(group, 'paths');
    mapFeature('path', 7, 47, 3, 46);
    mapFeature('path', 7, 30, 34, 22);
    mapFeature('path', 17, 3, 2.6, 46);
  }

  // ---------------------------------------------------------------- gate
  const gate = { x: 0, z: 70 };
  {
    const b = new PartBuilder();
    for (const sx of [-1, 1]) {
      b.box(1.5, 4.8, 1.5, m.brick, sx * 6.2, 2.4, gate.z, { uvScale: 0.6 });
      b.trim(1.9, 0.3, 1.9, m.stoneLight, sx * 6.2, 4.95, gate.z);
      b.trim(1.7, 0.24, 1.7, m.stone, sx * 6.2, 5.22, gate.z);
      // lamp
      b.trim(0.14, 0.7, 0.14, m.iron, sx * 6.2, 5.6, gate.z);
      b.box(0.4, 0.5, 0.4, m.glassWarm, sx * 6.2, 6.1, gate.z, { bevel: 0.04 });
      b.cone(0.34, 0.3, 4, m.iron, sx * 6.2, 6.48, gate.z, { ry: PI / 4 });
      addCollider(sx * 6.2 - 1, sx * 6.2 + 1, gate.z - 1, gate.z + 1, 5.4);
    }
    // iron fence extending to the edges
    for (const side of [-1, 1]) {
      const x0 = side * 7.2;
      const x1 = side * 46;
      b.box(Math.abs(x1 - x0), 0.8, 0.5, m.stone, (x0 + x1) / 2, 0.4, gate.z, { uvScale: 0.6 });
      const n = 30;
      for (let i = 0; i <= n; i++) {
        const x = x0 + (x1 - x0) * (i / n);
        b.box(0.06, 1.6, 0.06, m.iron, x, 1.6, gate.z, { bevel: 0 });
      }
      b.box(Math.abs(x1 - x0), 0.08, 0.08, m.iron, (x0 + x1) / 2, 2.35, gate.z);
      b.box(Math.abs(x1 - x0), 0.06, 0.06, m.iron, (x0 + x1) / 2, 0.9, gate.z);
      for (let i = 0; i < 6; i++) {
        const x = x0 + (x1 - x0) * ((i + 0.5) / 6);
        b.box(0.22, 0.3, 0.22, m.stoneLight, x, 1.15, gate.z);
      }
      addCollider(x0, x1, gate.z - 0.4, gate.z + 0.4, 2.6);
    }
    // stone sign lintel over the entrance
    b.box(13.4, 1.0, 0.6, m.stone, 0, 4.9, gate.z);
    const signMat = signMaterial('NORTHWOOD COLLEGE', { width: 640, height: 80, font: '600 38px Georgia, serif' });
    const signGeo = new THREE.PlaneGeometry(10.6, 1.05);
    b.add(signGeo, signMat, 0, 4.9, gate.z + 0.32, { shadow: false });
    b.add(signGeo.clone(), signMat, 0, 4.9, gate.z - 0.32, { ry: PI, shadow: false });

    // open gate leaves
    for (const side of [-1, 1]) {
      const hingeX = side * 6.2;
      b.box(0.1, 2.8, 0.1, m.iron, hingeX + side * 0.9, 2.2, gate.z + 1.6, { ry: side * 1.15, bevel: 0 });
      b.box(4.2, 0.1, 0.1, m.iron, hingeX + side * 2.0, 3.55, gate.z + 1.2, { ry: side * 1.15, bevel: 0 });
      for (let i = 0; i < 6; i++) {
        const t = i / 5;
        b.box(0.05, 2.6, 0.05, m.iron, hingeX + side * (0.3 + t * 3.5), 2.2, gate.z + 0.4 + t * 2.2, { bevel: 0 });
      }
      b.torus(1.9, 0.05, 5, 12, PI, m.iron, hingeX + side * 2.2, 3.5, gate.z + 1.2, { ry: side * 1.15, rz: 0 });
    }

    // hedges / flower beds outside
    for (const side of [-1, 1]) {
      b.box(10, 0.9, 1.4, m.hedge, side * 14, 0.45, 75, { bevel: 0.1 });
    }
    b.finish(group, 'gate');
    mapFeature('gate', 0, 70, 12, 3, 'Gate');
  }

  // ---------------------------------------------------------------- courtyard
  {
    const b = new PartBuilder();
   
    // fountain
    const fx = 8;
    const fz = 30;
    b.cylinder(3.2, 3.5, 0.55, 18, m.stone, fx, 0.28, fz);
    b.cylinder(2.9, 2.9, 0.1, 18, m.water, fx, 0.56, fz);
    b.cylinder(0.55, 0.8, 1.6, 10, m.stoneLight, fx, 1.2, fz);
    b.cylinder(1.2, 0.35, 0.35, 12, m.stone, fx, 2.0, fz);
    b.sphere(0.32, 10, 8, m.brass, fx, 2.35, fz);
    addCollider(fx - 3.3, fx + 3.3, fz - 3.3, fz + 3.3, 3);

    // planters and flower beds
    const beds = [[-7, 38, 6, 2.2], [22, 38, 5, 2], [-7, 22, 5, 2], [24, 23, 4, 2], [0, 24, 3, 1.6]];
    for (const [x, z, w, d] of beds) {
      b.box(w, 0.45, d, m.stone, x, 0.22, z, { bevel: 0.04, uvScale: 0.5 });
      b.box(w - 0.3, 0.18, d - 0.3, m.hedge, x, 0.5, z, { bevel: 0.04 });
      for (let i = 0; i < 8; i++) {
        const mat = [m.flowerA, m.flowerB, m.flowerC][i % 3];
        b.sphere(0.14 + rng() * 0.1, 5, 4, mat, x + (rng() - 0.5) * (w - 0.8), 0.66, z + (rng() - 0.5) * (d - 0.8));
      }
      addCollider(x - w / 2, x + w / 2, z - d / 2, z + d / 2, 0.8);
    }

    // lamp posts around the courtyard
    for (const [x, z] of [[-6, 25], [20, 25], [-6, 36], [20, 36]]) {
      b.cylinder(0.07, 0.1, 3.2, 6, m.iron, x, 1.6, z);
      b.trim(0.3, 0.36, 0.3, m.iron, x, 3.3, z);
      b.box(0.22, 0.28, 0.22, m.glassWarm, x, 3.24, z, { bevel: 0.02 });
      b.cone(0.24, 0.22, 4, m.iron, x, 3.58, z, { ry: PI / 4 });
      addCollider(x - 0.2, x + 0.2, z - 0.2, z + 0.2, 3.6);
    }

    // noticeboard near the entrance
    b.box(2.6, 1.5, 0.18, m.timber, 14, 2.0, 43.4, { bevel: 0.03 });
    b.box(2.2, 1.1, 0.06, m.paper, 14, 2.0, 43.28, { bevel: 0 });
    for (let i = 0; i < 5; i++) {
      b.box(0.4, 0.3, 0.02, [m.muralA, m.muralB, m.paper][i % 3], 13.1 + (i % 3) * 0.55, 2.2 - Math.floor(i / 3) * 0.4, 43.22, { bevel: 0 });
    }
    b.box(3.0, 0.16, 0.5, m.timberDark, 14, 2.85, 43.35);
    b.cylinder(0.06, 0.06, 1.3, 5, m.timberDark, 12.9, 0.65, 43.4);
    b.cylinder(0.06, 0.06, 1.3, 5, m.timberDark, 15.1, 0.65, 43.4);
    addCollider(12.6, 15.4, 43.1, 43.6, 3);

    b.finish(group, 'courtyard');
    mapFeature('courtyard', 7, 30, 34, 22, 'Courtyard');
    mapFeature('water', fx, fz, 6.6, 6.6, 'Fountain');
  }

  // ---------------------------------------------------------------- clock tower + bridge
  const clockHands = [];
  {
    const b = new PartBuilder();
    const tx = LAYOUT.tower.x;
    const tz = LAYOUT.tower.z;
    // shaft
    b.box(8, 20, 8, m.brick, tx, 10, tz, { uvScale: 0.55 });
    // stone base and bands
    b.box(9, 1.2, 9, m.stone, tx, 0.6, tz, { uvScale: 0.5 });
    for (const y of [6.4, 12.4, 16.6]) b.box(8.5, 0.35, 8.5, m.stoneLight, tx, y, tz);
    // arched entrance on the south face
    doorUnit(b, m, { x: tx, z: tz + 4, facing: 's', w: 2.4, h: 3.6, open: false, steps: true, mat: m.timberDark });
    // tall arched windows above
    for (const y of [8.2, 12.0]) {
      windowUnit(b, m, { x: tx, y, z: tz + 4, w: 1.3, h: 2.2, facing: 's', arch: true, lit: y === 12 });
      windowUnit(b, m, { x: tx, y, z: tz - 4, w: 1.3, h: 2.2, facing: 'n', arch: true });
      windowUnit(b, m, { x: tx + 4, y, z: tz, w: 1.3, h: 2.2, facing: 'e', arch: true });
      windowUnit(b, m, { x: tx - 4, y, z: tz, w: 1.2, h: 2.2, facing: 'w', arch: true });
    }
    // clock stage
    b.box(9.2, 4.4, 9.2, m.brickWarm, tx, 18.6, tz, { uvScale: 0.55 });
    b.box(10, 0.5, 10, m.stoneLight, tx, 20.9, tz);
    b.box(9.6, 0.3, 9.6, m.stone, tx, 16.3, tz);
    const faceMat = clockFaceMaterial();
    const faceGeo = new THREE.CircleGeometry(1.9, 32);
    const facePositions = [
      { x: tx, z: tz + 4.62, ry: 0 },
      { x: tx, z: tz - 4.62, ry: PI },
      { x: tx + 4.62, z: tz, ry: PI / 2 },
      { x: tx - 4.62, z: tz, ry: -PI / 2 },
    ];
    for (const fp of facePositions) {
      b.add(faceGeo.clone(), faceMat, fp.x, 18.6, fp.z, { ry: fp.ry, shadow: false });
      b.torus(2.05, 0.08, 6, 24, TAU, m.stoneLight, fp.x, 18.6, fp.z, { ry: fp.ry });
      const faceGroup = new THREE.Group();
      faceGroup.position.set(fp.x, 18.6, fp.z);
      faceGroup.rotation.y = fp.ry;
      const hour = new THREE.Group();
      const minute = new THREE.Group();
      const hourMesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 0.05), m.iron);
      hourMesh.position.y = 0.45;
      const minMesh = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.45, 0.04), m.iron);
      minMesh.position.y = 0.68;
      hour.add(hourMesh); minute.add(minMesh);
      hour.position.z = 0.02; minute.position.z = 0.06;
      faceGroup.add(hour, minute);
      group.add(faceGroup);
      clockHands.push({ hour, minute });
    }
    // cornice + spire
    b.box(9.8, 0.4, 9.8, m.stoneLight, tx, 21.2, tz);
    b.cone(6.4, 5.4, 4, m.roofSlate, tx, 24, tz, { ry: PI / 4 });
    b.cylinder(0.1, 0.14, 2.4, 6, m.brass, tx, 27.7, tz);
    b.sphere(0.16, 8, 6, m.brass, tx, 28.1, tz);
    // little clock lantern
    b.box(2, 2, 2, m.stoneLight, tx, 26.6, tz);
    for (const ry of [0, PI / 2, PI, -PI / 2]) b.box(1.4, 1.2, 0.06, m.glassWarm, tx + Math.sin(ry) * 1.02, 26.6, tz + Math.cos(ry) * 1.02, { ry, bevel: 0, shadow: false });
    b.cone(1.8, 1.4, 4, m.roofSlate, tx, 28.3, tz, { ry: PI / 4 });
    addCollider(tx - 4.6, tx + 4.6, tz - 4.6, tz + 4.6, 22);

    // covered bridge from tower to lecture hall
    const bx0 = -16.5;
    const bx1 = -4;
    const bridgeZ = 10;
    const len = bx1 - bx0;
    const midX = (bx0 + bx1) / 2;
    b.box(len, 0.35, 3.4, m.timber, midX, 6.7, bridgeZ);
    b.box(len, 0.12, 3.4, m.timberDark, midX, 6.5, bridgeZ);
    for (let i = 0; i <= 4; i++) {
      const x = bx0 + (len * i) / 4;
      for (const dz of [-1.55, 1.55]) {
        b.box(0.18, 3.0, 0.18, m.timberDark, x, 8.3, bridgeZ + dz);
      }
    }
    for (const dz of [-1.7, 1.7]) {
      b.box(len, 0.22, 0.16, m.timberDark, midX, 7.05, bridgeZ + dz);
      b.box(len, 0.18, 0.14, m.timberDark, midX, 9.7, bridgeZ + dz);
      b.box(len, 1.9, 0.06, m.glass, midX, 8.6, bridgeZ + dz, { bevel: 0, shadow: false });
      for (let i = 0; i < 8; i++) {
        b.box(0.07, 2.0, 0.1, m.timberDark, bx0 + len * ((i + 0.5) / 8), 8.55, bridgeZ + dz);
      }
    }
    // bridge roof
    b.box(len + 0.6, 0.16, 4.4, m.canopy, midX, 10.15, bridgeZ, { bevel: 0 });
    b.box(len + 0.6, 0.12, 2.5, m.canopyDeep, midX, 10.55, bridgeZ - 1.0, { rx: -0.42, bevel: 0 });
    b.box(len + 0.6, 0.12, 2.5, m.canopyDeep, midX, 10.55, bridgeZ + 1.0, { rx: 0.42, bevel: 0 });
    b.cylinder(0.1, 0.1, len + 0.7, 5, m.brass, midX, 10.9, bridgeZ, { rz: PI / 2 });
    // little hanging sign
    b.box(1.6, 0.5, 0.06, m.canopyDeep, midX, 5.9, bridgeZ + 1.9, { bevel: 0.02 });
    b.finish(group, 'tower-and-bridge');
    mapFeature('tower', tx, tz, 9, 9, 'Clock tower');
    mapFeature('bridge', midX, bridgeZ, len, 3, 'Bridge');
  }

  // ---------------------------------------------------------------- lecture theatre
  const lecture = { stage: new THREE.Vector3(-38.5, 0.7, 6), lectern: new THREE.Vector3(-37.2, 0.7, 6), screen: new THREE.Vector3(-42.7, 5.5, 6) };
  {
    const b = new PartBuilder();
    const cx = LAYOUT.lecture.x;
    const cz = LAYOUT.lecture.z;
    const x0 = cx - 14; // -44
    const x1 = cx + 14; // -16
    const z0 = cz - 9; // -3
    const z1 = cz + 9; // 15
    const h = 10;
    // floor slab
    b.box(28.6, 0.4, 18.6, m.stoneDark, cx, 0.2, cz, { uvScale: 0.5 });
    // solid wall pieces: north, south, west
    b.box(28, h, 2, m.brick, cx, h / 2, z1 - 1, { uvScale: 0.5 });
    b.box(28, h, 2, m.brick, cx, h / 2, z0 + 1, { uvScale: 0.5 });
    b.box(2, h, 18, m.brick, x0 + 1, h / 2, cz, { uvScale: 0.5 });
    // east wall with a doorway gap (z 6.4 .. 9.6)
    b.box(2, h, 9.4, m.brick, x1 - 1, h / 2, z0 + 1 + 4.7, { uvScale: 0.5 });
    b.box(2, h, 5.4, m.brick, x1 - 1, h / 2, z0 + 1 + 9.4 + 2.7, { uvScale: 0.5 });
    b.box(2, 4, 3.2, m.brick, x1 - 1, h - 2, 8.0, { uvScale: 0.5 });
    addCollider(x0, x1, z1 - 2, z1, h);
    addCollider(x0, x1, z0, z0 + 2, h);
    addCollider(x0, x0 + 2, z0, z1, h);
    addCollider(x1 - 2, x1, z0, z0 + 6.4, h);
    addCollider(x1 - 2, x1, z0 + 9.6, z1, h);

    // stone base course
    b.box(28.4, 0.8, 18.4, m.stone, cx, 0.55, cz, { uvScale: 0.5 });
    // pilasters along the south & east façades
    for (let i = 0; i < 6; i++) {
      b.box(0.7, h - 1, 0.5, m.stoneLight, x0 + 2.4 + i * 4.7, h / 2 + 0.2, z1 + 0.1);
      b.box(0.7, h - 1, 0.4, m.stoneLight, x1 + 0.1, h / 2 + 0.2, z0 + 2.2 + i * 2.6);
    }
    // tall windows south facade + east facade
    for (let i = 0; i < 5; i++) {
      windowUnit(b, m, { x: x0 + 4.6 + i * 4.7, y: 5.6, z: z1, w: 1.7, h: 3.6, facing: 's', arch: true, lit: i % 2 === 0 });
    }
    for (let i = 0; i < 3; i++) {
      windowUnit(b, m, { x: x1, y: 5.8, z: z0 + 3.8 + i * 3.0, w: 1.4, h: 3.2, facing: 'e', arch: true, lit: i === 1 });
    }
    // entrance porch
    const px = x1 + 2.4;
    b.box(5.6, 0.4, 6.6, m.stone, px, 4.6, 8, { uvScale: 0.5 });
    for (const dz of [-2.6, 2.6]) for (const dx of [-2.1, 2.1]) {
      b.cylinder(0.28, 0.34, 4.4, 10, m.stoneLight, px + dx, 2.2, 8 + dz);
      b.box(0.9, 0.22, 0.9, m.stone, px + dx, 0.11, 8 + dz);
      b.trim(0.9, 0.3, 0.9, m.stone, px + dx, 4.55, 8 + dz);
      addCollider(px + dx - 0.35, px + dx + 0.35, 8 + dz - 0.35, 8 + dz + 0.35, 4.4);
    }
    b.box(6.2, 0.35, 7.2, m.roofSlate, px, 4.95, 8, { bevel: 0 });
    b.box(5.6, 0.6, 6.6, m.canopy, px, 5.35, 8, { bevel: 0.05 });
    doorUnit(b, m, { x: x1, z: 8, facing: 'e', w: 2.8, h: 3.4, open: true, steps: true, mat: m.timberDark });
    const lecSign = signMaterial('LECTURE THEATRE', { width: 420, height: 64, font: '600 28px Georgia, serif' });
    b.add(new THREE.PlaneGeometry(4.6, 0.7), lecSign, x1 + 0.4, 4.15, 8, { ry: PI / 2, shadow: false });

    // roof + gable + dormers
    gableRoof(b, m, { x: cx, z: cz, w: 28, d: 18, h: 4.2, ridge: 'x', y: h, overhang: 1.0 });
    b.box(6, 0.4, 0.4, m.roofTerracotta, cx, h + 4.25, cz, { bevel: 0 });
    // little bell cupola on the roof
    b.box(2.2, 1.6, 2.2, m.timberDark, -24, h + 2.6, cz, { bevel: 0.05 });
    b.cone(1.9, 1.2, 4, m.roofSlate, -24, h + 3.9, cz, { ry: PI / 4 });

    // ---- interior
    b.box(24, 0.16, 14, m.seatWood, -30, 0.12, 6, { uvScale: 0.4 });
    b.box(24, 0.1, 1.0, m.path, -30, 0.22, 6, { uvScale: 0.5 });
    // interior wall linings
    b.box(24, 9, 0.2, m.plasterCream, -30, 4.5, z1 - 2.05);
    b.box(24, 9, 0.2, m.plasterCream, -30, 4.5, z0 + 2.05);
    b.box(0.2, 9, 14, m.plasterCream, x0 + 2.05, 4.5, 6);
    // wainscot
    for (const zz of [z1 - 2.15, z0 + 2.15]) b.box(24, 1.4, 0.08, m.timberDark, -30, 0.8, zz);
    // stage
    b.box(6, 0.7, 12, m.timberDark, -39, 0.35, 6, { bevel: 0.04 });
    b.box(6.4, 0.12, 12.4, m.seatWood, -39, 0.72, 6);
    b.box(8.4, 5.6, 0.2, m.blackboard, x0 + 2.2, 3.6, 6);
    b.box(3.2, 2.0, 0.12, m.paper, x0 + 2.35, 6.4, 6, { bevel: 0 });
    b.box(0.9, 0.9, 0.5, m.timber, -37.4, 1.15, 6, { bevel: 0.03 });
    b.box(0.1, 0.5, 0.5, m.timberDark, -37.0, 1.5, 6, { rx: 0.2, bevel: 0 });
    // rows of desks and chairs facing the stage
    const seatRows = [-34.5, -31.0, -27.5, -24.0];
    const seatZ = [2.4, 4.6, 7.4, 9.6];
    const aisleHub = nav.add(-30, 6, 'lecture-aisle');
    nav.link(nav.add(-19.2, 8, 'lecture-door'), aisleHub);
    nav.link(nav.add(-36, 6, 'lecture-front'), aisleHub);
    for (let r = 0; r < seatRows.length; r++) {
      const sx = seatRows[r];
      const rowHub = nav.add(sx, 6, 'lecture-row');
      nav.link(rowHub, aisleHub);
      // long desk
      b.box(0.72, 0.08, 6.4, m.seatWood, sx - 0.65, 0.86, 6, { bevel: 0.02 });
      b.box(0.08, 0.7, 6.4, m.timberDark, sx - 1.0, 0.45, 6, { bevel: 0 });
      for (const zz of [2.9, 6, 9.1]) b.box(0.7, 0.7, 0.08, m.timberDark, sx - 0.65, 0.42, zz, { bevel: 0 });
      for (let i = 0; i < seatZ.length; i++) {
        const z = seatZ[i];
        // chair
        b.box(0.6, 0.08, 0.55, m.seatRed, sx + 0.1, 0.5, z, { bevel: 0.02 });
        b.box(0.6, 0.7, 0.08, m.seatRed, sx + 0.38, 0.85, z, { rx: -0.12, bevel: 0.02 });
        for (const [dx, dz] of [[-0.2, -0.2], [-0.2, 0.2], [0.32, -0.2], [0.32, 0.2]]) b.box(0.05, 0.5, 0.05, m.iron, sx + 0.1 + dx, 0.25, z + dz, { bevel: 0 });
        navSpot('lectureSeats', sx + 0.1, z, -PI / 2, rowHub, { y: 0.55 });
      }
    }
    // timber ceiling with beams and warm panels
    b.box(24, 0.2, 14, m.timber, -30, 8.7, 6);
    for (const x of [-38, -32, -26, -20]) b.box(0.28, 0.32, 14, m.timberDark, x, 8.45, 6);
    for (const z of [0.2, 6, 11.8]) b.box(24, 0.28, 0.22, m.timberDark, -30, 8.42, z);
    for (const x of [-35, -29, -23]) b.box(2.6, 0.05, 1.2, m.glassWarm, x, 8.56, 6, { bevel: 0, shadow: false });
    // pendant lights
    for (const x of [-35, -28, -21]) {
      b.cylinder(0.02, 0.02, 1.6, 4, m.iron, x, 7.9, 6);
      b.cone(0.7, 0.5, 8, m.canopyDeep, x, 7.0, 6, { rx: PI });
      b.sphere(0.28, 8, 6, m.glassWarm, x, 6.65, 6);
    }
    // warm interior lights (no shadows, cheap)
    for (const [x, z] of [[-35, 4], [-29, 8], [-23, 5], [-38, 6]]) {
      const l = new THREE.PointLight(0xffc98a, 42, 21, 1.6);
      l.position.set(x, 5.9, z);
      group.add(l);
    }
    // noticeboard + bench by the entrance
    b.box(2.2, 1.3, 0.12, m.timber, x1 + 2.6, 1.9, 13.0, { bevel: 0.03 });
    b.box(1.8, 0.9, 0.05, m.paper, x1 + 2.6, 1.9, 12.92, { bevel: 0 });
    b.finish(group, 'lecture-theatre');
    mapFeature('class', cx, cz, 28, 18, 'Lecture theatre');
    // leave a few seats free so the player can always join a lecture
    spots.lectureSeats.forEach((s, i) => { if (i % 4 === 0) s.reservedForPlayer = true; });
  }

  // ---------------------------------------------------------------- cafeteria
  const cafeteria = { counter: new THREE.Vector3(34, 1.1, 9.5), tables: [] };
  {
    const b = new PartBuilder();
    const cx = LAYOUT.cafeteria.x;
    const cz = LAYOUT.cafeteria.z;
    const x0 = cx - 10;
    const x1 = cx + 10;
    const z0 = cz - 8;
    const z1 = cz + 8;
    const h = 7;
    b.box(20.4, 0.4, 16.4, m.stoneDark, cx, 0.2, cz, { uvScale: 0.5 });
    b.box(20, h, 1.6, m.brick, cx, h / 2, z0 + 0.8, { uvScale: 0.5 });
    b.box(20, h, 1.6, m.brick, cx, h / 2, z1 - 0.8, { uvScale: 0.5 });
    b.box(1.6, h, 16, m.brick, x1 - 0.8, h / 2, cz, { uvScale: 0.5 });
    // west wall with a wide door gap (z 12.2 .. 15.8)
    b.box(1.6, h, 4.2, m.brick, x0 + 0.8, h / 2, z0 + 0.8 + 2.1, { uvScale: 0.5 });
    b.box(1.6, h, 4.2, m.brick, x0 + 0.8, h / 2, z1 - 0.8 - 2.1, { uvScale: 0.5 });
    b.box(1.6, 2.6, 3.6, m.brick, x0 + 0.8, h - 1.3, 14, { uvScale: 0.5 });
    addCollider(x0, x1, z0, z0 + 1.6, h);
    addCollider(x0, x1, z1 - 1.6, z1, h);
    addCollider(x1 - 1.6, x1, z0, z1, h);
    addCollider(x0, x0 + 1.6, z0, 12.2, h);
    addCollider(x0, x0 + 1.6, 15.8, z1, h);

    // big windows, south + west
    for (let i = 0; i < 4; i++) windowUnit(b, m, { x: x0 + 3.2 + i * 3.6, y: 3.6, z: z1, w: 2.4, h: 2.6, facing: 's', lit: i % 2 === 0 });
    windowUnit(b, m, { x: x0, y: 3.8, z: 10.4, w: 2.2, h: 2.4, facing: 'w', lit: true });
    // clerestory
    for (let i = 0; i < 5; i++) windowUnit(b, m, { x: x0 + 2.0 + i * 3.6, y: 6.1, z: z0 + 1.65, w: 1.6, h: 1.4, facing: 'n' });
    // timber canopy over the terrace
    b.box(4.6, 0.18, 8.4, m.canopy, x0 - 2.3, 3.5, 15, { bevel: 0 });
    b.box(4.8, 0.1, 8.6, m.canopyDeep, x0 - 2.3, 3.68, 15, { rx: 0.12, bevel: 0 });
    for (const [dx, dz] of [[-4.2, -3.4], [-4.2, 3.4], [-0.4, -3.4], [-0.4, 3.4]]) {
      b.cylinder(0.09, 0.11, 3.4, 6, m.timberDark, x0 + dx, 1.7, 15 + dz);
      addCollider(x0 + dx - 0.2, x0 + dx + 0.2, 15 + dz - 0.2, 15 + dz + 0.2, 3.4);
    }
    // roof
    b.box(21, 0.5, 17, m.roofSlate, cx, h + 0.2, cz, { bevel: 0 });
    b.box(21.6, 0.22, 1.2, m.stoneLight, cx, h + 0.5, z1);
    b.box(21.6, 0.22, 1.2, m.stoneLight, cx, h + 0.5, z0);
    b.box(2.2, 2.2, 2.2, m.plasterCream, cx + 4, h + 1.3, cz, { bevel: 0.05 });
    b.cone(1.9, 1.5, 4, m.roofTerracotta, cx + 4, h + 3.1, cz, { ry: PI / 4 });
    doorUnit(b, m, { x: x0, z: 14, facing: 'w', w: 3.4, h: 2.8, open: true, steps: false, mat: m.timberDark });
    const sign = signMaterial('CAFETERIA', { width: 360, height: 64, font: '600 26px Georgia, serif', bg: '#8c4128' });
    b.add(new THREE.PlaneGeometry(3.2, 0.55), sign, x0 - 0.06, 3.2, 14, { ry: -PI / 2, shadow: false });

    // ---- interior
    b.box(16.8, 0.16, 12.8, m.path, 34, 0.12, 14, { uvScale: 0.5 });
    b.box(16.8, 9, 0.16, m.plasterRose, 34, 4.5, z1 - 1.65);
    b.box(16.8, 9, 0.16, m.plasterCream, 34, 4.5, z0 + 1.65);
    b.box(0.16, 9, 12.8, m.plasterCream, x1 - 1.65, 4.5, 14);
    // mural on the east wall
    b.box(0.12, 4.4, 10, m.muralA, x1 - 1.8, 3.4, 14, { bevel: 0 });
    // counter along north wall
    b.box(10, 1.05, 1.2, m.timber, 34, 0.55, z0 + 2.6, { bevel: 0.03 });
    b.box(10.4, 0.16, 1.6, m.stoneLight, 34, 1.16, z0 + 2.6);
    b.box(10, 1.5, 0.1, m.timberDark, 34, 1.9, z0 + 3.15);
    for (let i = 0; i < 4; i++) b.box(1.8, 0.35, 0.06, m.paper, 31 + i * 2.1, 2.2 + (i % 2) * 0.3, z0 + 3.22, { bevel: 0 });
    // menu board
    b.box(4.4, 1.4, 0.08, m.blackboard, 37, 4.0, z0 + 1.62);
    for (let i = 0; i < 4; i++) b.box(1.6 + rng() * 1.4, 0.05, 0.02, m.paper, 35.6 + rng() * 2, 3.8 - i * 0.25, z0 + 1.7, { bevel: 0 });
    // servery glass
    b.box(6, 0.6, 0.05, m.glass, 34, 1.65, z0 + 2.1, { bevel: 0, shadow: false });
    // pendant lamps
    for (const [lx, lz] of [[30, 12], [35, 12], [40, 14], [31, 17], [37, 17]]) {
      b.cylinder(0.015, 0.015, 1.6, 4, m.iron, lx, 5.8, lz);
      b.cone(0.42, 0.32, 8, m.canopyDeep, lx, 4.9, lz, { rx: PI });
      b.sphere(0.16, 8, 6, m.glassWarm, lx, 4.7, lz);
    }
    const cafeLight = new THREE.PointLight(0xffc98a, 22, 18, 1.8);
    cafeLight.position.set(34, 4.8, 14);
    group.add(cafeLight);

    // tables and chairs
    const tablePositions = [[30, 11.5], [35, 11.2], [39.5, 12.8], [30.5, 17], [36, 17.2], [40, 16.6]];
    const seatRing = [[0, 1.15, PI], [0, -1.15, 0], [1.15, 0, -PI / 2], [-1.15, 0, PI / 2]];
    for (const [tx, tz] of tablePositions) {
      b.cylinder(0.78, 0.78, 0.1, 12, m.timber, tx, 1.05, tz);
      b.cylinder(0.09, 0.11, 1.0, 6, m.iron, tx, 0.52, tz);
      b.cylinder(0.4, 0.4, 0.06, 10, m.iron, tx, 0.05, tz);
      // plates / mugs
      b.cylinder(0.16, 0.14, 0.03, 8, m.paper, tx + 0.25, 1.12, tz + 0.15);
      b.cylinder(0.06, 0.05, 0.1, 6, m.flowerA, tx - 0.3, 1.14, tz - 0.1);
      const rowHub = nav.add(tx, tz, 'cafe-table');
      for (const [dx, dz, face] of seatRing) {
        const sx = tx + dx * 0.95;
        const sz = tz + dz * 0.95;
        b.box(0.42, 0.06, 0.42, m.seatWood, sx, 0.48, sz, { bevel: 0.02 });
        b.box(0.06, 0.5, 0.42, m.seatWood, sx + Math.sin(face) * 0.2, 0.72, sz + Math.cos(face) * 0.2, { bevel: 0.02 });
        for (const [lx2, lz2] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]]) b.box(0.04, 0.46, 0.04, m.iron, sx + lx2, 0.23, sz + lz2, { bevel: 0 });
        navSpot('cafeteriaSeats', sx, sz, face, rowHub, { y: 0.5 });
        cafeteria.tables.push({ x: tx, z: tz });
      }
    }
    // terrace tables under the awning
    for (const [tx, tz] of [[20.5, 13], [20.5, 18]]) {
      b.cylinder(0.6, 0.6, 0.08, 10, m.timber, tx, 0.98, tz);
      b.cylinder(0.07, 0.09, 0.95, 6, m.iron, tx, 0.5, tz);
      b.cylinder(0.35, 0.35, 0.05, 8, m.iron, tx, 0.03, tz);
      b.cylinder(0.05, 0.05, 2.6, 5, m.timberDark, tx, 1.3, tz);
      b.cone(1.7, 0.5, 8, m.canopy, tx, 2.8, tz, { rx: 0 });
      const hub = nav.add(tx, tz, 'terrace-table');
      for (const [dx, dz, face] of [[0, 0.9, 0], [0, -0.9, PI], [0.9, 0, -PI / 2], [-0.9, 0, PI / 2]]) {
        navSpot('cafeteriaSeats', tx + dx, tz + dz, face, hub, { y: 0.5 });
        b.box(0.42, 0.06, 0.42, m.seatWood, tx + dx, 0.48, tz + dz, { bevel: 0.02 });
        b.box(0.06, 0.5, 0.42, m.seatWood, tx + dx + Math.sin(face) * 0.2, 0.72, tz + dz + Math.cos(face) * 0.2, { bevel: 0.02 });
      }
    }
    // potted plants
    for (const [px, pz] of [[26.5, 9], [42.5, 20], [25.5, 19]]) {
      b.cylinder(0.34, 0.28, 0.5, 8, m.flowerA, px, 0.25, pz);
      b.sphere(0.5, 8, 6, m.leafB, px, 0.9, pz);
      addCollider(px - 0.4, px + 0.4, pz - 0.4, pz + 0.4, 1.4);
    }
    b.finish(group, 'cafeteria');
    mapFeature('food', cx, cz, 20, 16, 'Cafeteria');
  }

  // ---------------------------------------------------------------- library
  {
    const b = new PartBuilder();
    const cx = LAYOUT.library.x;
    const cz = LAYOUT.library.z;
    const w = LAYOUT.library.w;
    const d = LAYOUT.library.d;
    b.box(w + 0.4, 0.5, d + 0.4, m.stoneDark, cx, 0.25, cz, { uvScale: 0.5 });
    b.box(w, 10, d, m.brick, cx, 5, cz, { uvScale: 0.5 });
    b.box(w + 0.8, 0.6, d + 0.8, m.stoneLight, cx, 9.8, cz);
    // pilasters and tall windows
    for (let i = 0; i < 5; i++) {
      windowUnit(b, m, { x: cx - w / 2 + 2.4 + i * ((w - 4.8) / 4), y: 5.4, z: cz + d / 2, w: 1.8, h: 4.2, facing: 's', arch: true, lit: i % 2 === 0 });
    }
    for (let i = 0; i < 3; i++) {
      windowUnit(b, m, { x: cx + w / 2, y: 5.6, z: cz - 3.6 + i * 3.6, w: 1.5, h: 3.4, facing: 'e', arch: true });
      windowUnit(b, m, { x: cx - w / 2, y: 5.6, z: cz - 3.6 + i * 3.6, w: 1.5, h: 3.4, facing: 'w', arch: true });
    }
    // entrance porch + pediment
    b.box(8, 0.5, 4.4, m.stone, cx, 0.25, cz + d / 2 + 2.0, { uvScale: 0.4 });
    for (const dx of [-3, 3]) for (const dz of [0, 3.2]) b.cylinder(0.32, 0.38, 4.2, 10, m.stoneLight, cx + dx, 2.2, cz + d / 2 + dz);
    b.box(8.4, 0.45, 4.6, m.stone, cx, 4.6, cz + d / 2 + 2.0);
    doorUnit(b, m, { x: cx, z: cz + d / 2, facing: 's', w: 3.0, h: 4.0, open: false, steps: true, mat: m.timberDark });
    // pediment triangle
    {
      const shape = new THREE.Shape();
      shape.moveTo(-4.6, 0); shape.lineTo(4.6, 0); shape.lineTo(0, 2.1); shape.closePath();
      b.add(new THREE.ShapeGeometry(shape), m.stoneLight, cx, 4.85, cz + d / 2 + 2.0);
    }
    b.box(10.5, 0.25, 0.4, m.stoneLight, cx, 9.2, cz + d / 2 + 1.2);
    // dome cupola
    b.cylinder(2.6, 2.8, 1.4, 12, m.stoneLight, cx, 10.9, cz);
    b.sphere(2.5, 14, 8, m.roofSlate, cx, 12.1, cz, { sy: 0.7 });
    b.cylinder(0.08, 0.1, 1.4, 6, m.brass, cx, 14.6, cz);
    b.sphere(0.16, 8, 6, m.brass, cx, 15.3, cz);
    // ivy
    for (let i = 0; i < 16; i++) b.sphere(0.3 + rng() * 0.3, 5, 4, m.hedge, cx - w / 2 + rng() * w, 0.8 + rng() * 3.4, cz + d / 2 + 0.2);
    // benches and lawn
    addCollider(cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2, 10);
    const libHub = nav.add(cx, cz + d / 2 + 3.8, 'library-steps');
    for (const [sx, sz] of [[cx - 6, cz + d / 2 + 4.5], [cx + 6, cz + d / 2 + 4.5], [cx - 8, cz + d / 2 + 2]]) {
      navSpot('library', sx, sz, PI, libHub);
    }
    b.finish(group, 'library');
    mapFeature('library', cx, cz, w, d, 'Library');
  }

  // ---------------------------------------------------------------- arts block
  {
    const b = new PartBuilder();
    const cx = LAYOUT.arts.x;
    const cz = LAYOUT.arts.z;
    b.box(16.4, 0.5, 12.4, m.stoneDark, cx, 0.25, cz, { uvScale: 0.5 });
    b.box(16, 8, 12, m.plasterRose, cx, 4, cz, { uvScale: 0.5 });
    b.box(17, 0.5, 13, m.stoneLight, cx, 8.2, cz);
    // big mural wall facing the courtyard (west)
    b.box(0.2, 5.4, 9.4, m.muralB, cx - 8.0, 3.5, cz, { bevel: 0 });
    for (let i = 0; i < 3; i++) windowUnit(b, m, { x: cx + 8, y: 4.2, z: cz - 3.4 + i * 3.4, w: 1.6, h: 2.4, facing: 'e', lit: i === 1 });
    doorUnit(b, m, { x: cx - 8, z: cz + 4, facing: 'w', w: 2.0, h: 2.8, open: false, steps: true, mat: m.timberDark });
    // sawtooth roof
    for (let i = 0; i < 4; i++) {
      b.box(4, 0.2, 13, m.roofSlate, cx - 6 + i * 4, 8.9, cz, { rz: 0.3, bevel: 0 });
      b.box(0.1, 1.4, 12.4, m.glass, cx - 7.8 + i * 4, 8.6, cz, { bevel: 0, shadow: false });
    }
    addCollider(cx - 8, cx + 8, cz - 6, cz + 6, 9);
    b.finish(group, 'arts');
    mapFeature('arts', cx, cz, 16, 12, 'Arts');
  }

  // ---------------------------------------------------------------- basketball court
  const court = { center: new THREE.Vector3(LAYOUT.court.x, 0, LAYOUT.court.z) };
  {
    const b = new PartBuilder();
    const cx = LAYOUT.court.x;
    const cz = LAYOUT.court.z;
    const w = LAYOUT.court.w;
    const d = LAYOUT.court.d;
    b.box(w + 2, 0.12, d + 2, m.stoneDark, cx, 0.06, cz, { bevel: 0 });
    b.box(w, 0.14, d, m.court, cx, 0.13, cz, { bevel: 0 });
    courtHubId = nav.add(cx, cz, 'court-hub');
    // markings
    b.box(w - 1, 0.03, 0.14, m.courtLine, cx, 0.22, cz - d / 2 + 0.7, { bevel: 0, shadow: false });
    b.box(w - 1, 0.03, 0.14, m.courtLine, cx, 0.22, cz + d / 2 - 0.7, { bevel: 0, shadow: false });
    b.box(0.14, 0.03, d - 1.4, m.courtLine, cx - w / 2 + 0.5, 0.22, cz, { bevel: 0, shadow: false });
    b.box(0.14, 0.03, d - 1.4, m.courtLine, cx + w / 2 - 0.5, 0.22, cz, { bevel: 0, shadow: false });
    b.box(0.14, 0.03, d - 1.4, m.courtLine, cx, 0.22, cz, { bevel: 0, shadow: false });
    b.add(new THREE.RingGeometry(2.5, 2.64, 32), m.courtLine, cx, 0.225, cz, { rx: -PI / 2, shadow: false });
    // keys
    for (const sx of [-1, 1]) {
      b.box(4.2, 0.03, 0.14, m.courtLine, cx + sx * (w / 2 - 2.6), 0.22, cz - 2.2, { bevel: 0, shadow: false });
      b.box(4.2, 0.03, 0.14, m.courtLine, cx + sx * (w / 2 - 2.6), 0.22, cz + 2.2, { bevel: 0, shadow: false });
      b.box(0.14, 0.03, 4.4, m.courtLine, cx + sx * (w / 2 - 0.5), 0.22, cz, { bevel: 0, shadow: false });

      // hoop
      const hx = cx + sx * (w / 2 - 1.0);
      b.cylinder(0.14, 0.18, 3.6, 8, m.iron, hx + sx * 0.2, 1.8, cz);
      b.box(0.12, 1.1, 1.9, m.paper, hx, 3.55, cz, { bevel: 0.02 });
      b.box(0.02, 0.6, 0.6, m.courtLine, hx - sx * 0.07, 3.4, cz, { bevel: 0 });
      b.torus(0.34, 0.035, 6, 16, TAU, m.flowerA, hx - sx * 0.42, 3.05, cz, { rx: PI / 2 });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        b.box(0.02, 0.45, 0.02, m.paper, hx - sx * 0.42 + Math.cos(a) * 0.3, 2.8, cz + Math.sin(a) * 0.3, { bevel: 0, shadow: false });
      }
      b.cylinder(0.32, 0.30, 0.45, 12, m.paper, hx - sx * 0.42, 2.8, cz, { shadow: false });
      addCollider(hx - 0.4, hx + 0.4, cz - 0.4, cz + 0.4, 4);
      hoops.push({ rim: new THREE.Vector3(hx - sx * 0.42, 3.05, cz), backboard: new THREE.Vector3(hx, 3.55, cz), side: sx });
      for (let i = 0; i < 4; i++) {
        const angle = (i / 4) * TAU + 0.4;
        navSpot('court', cx + sx * (w / 2 - 5) + Math.cos(angle) * 3.4, cz + Math.sin(angle) * 3.4, angle + PI, courtHubId);
      }
    }
    // bench + bleacher
    b.box(5, 0.5, 1.0, m.timber, cx - 4, 0.25, cz + d / 2 + 1.5, { bevel: 0.04 });
    b.box(5.2, 0.15, 1.1, m.timberDark, cx - 4, 0.55, cz + d / 2 + 1.5, { bevel: 0 });
    for (let i = 0; i < 4; i++) addSpot('bleacher', cx - 6 + i * 1.4, cz + d / 2 + 1.5, PI);
    addCollider(cx - 6.7, cx - 1.3, cz + d / 2 + 0.9, cz + d / 2 + 2.1, 0.7);
    // low fence posts
    for (let i = 0; i <= 12; i++) {
      b.cylinder(0.06, 0.06, 1.0, 5, m.iron, cx - w / 2 + (i / 12) * w, 0.5, cz + d / 2 + 0.8);
    }
    b.finish(group, 'basketball');
    mapFeature('court', cx, cz, w, d, 'Basketball');
  }

  // ---------------------------------------------------------------- football pitch
  {
    const b = new PartBuilder();
    const cx = LAYOUT.pitch.x;
    const cz = LAYOUT.pitch.z;
    const w = LAYOUT.pitch.w;
    const d = LAYOUT.pitch.d;
    pitchHubId = nav.add(cx, cz + d / 2 + 1.2, 'pitch-hub');
    b.box(w + 4, 0.1, d + 4, m.grass, cx, 0.05, cz, { uvScale: 0.3, bevel: 0 });
    b.box(w, 0.02, d, m.court, cx, 0.12, cz, { bevel: 0, shadow: false });
    // lines
    const ly = 0.16;
    b.box(w, 0.02, 0.12, m.whitePaint, cx, ly, cz - d / 2, { bevel: 0, shadow: false });
    b.box(w, 0.02, 0.12, m.whitePaint, cx, ly, cz + d / 2, { bevel: 0, shadow: false });
    b.box(0.12, 0.02, d, m.whitePaint, cx - w / 2, ly, cz, { bevel: 0, shadow: false });
    b.box(0.12, 0.02, d, m.whitePaint, cx + w / 2, ly, cz, { bevel: 0, shadow: false });
    b.box(0.12, 0.02, d, m.whitePaint, cx, ly, cz, { bevel: 0, shadow: false });
    b.add(new THREE.RingGeometry(3.4, 3.52, 32), m.whitePaint, cx, ly, cz, { rx: -PI / 2, shadow: false });
    for (const sx of [-1, 1]) {
      b.box(0.12, 0.02, 12, m.whitePaint, cx + sx * (w / 2 - 4.5), ly, cz, { bevel: 0, shadow: false });
      b.box(4.5, 0.02, 0.12, m.whitePaint, cx + sx * (w / 2 - 2.25), ly, cz - 6, { bevel: 0, shadow: false });
      b.box(4.5, 0.02, 0.12, m.whitePaint, cx + sx * (w / 2 - 2.25), ly, cz + 6, { bevel: 0, shadow: false });
      // goal
      const gx = cx + sx * (w / 2);
      b.box(0.12, 2.0, 0.12, m.paper, gx, 1.0, cz - 2.4);
      b.box(0.12, 2.0, 0.12, m.paper, gx, 1.0, cz + 2.4);
      b.box(0.12, 0.12, 5.0, m.paper, gx, 2.0, cz);
      for (let i = 0; i < 8; i++) b.box(0.02, 1.9, 0.02, m.paper, gx + sx * (0.2 + i * 0.2), 1.0, cz - 2.2 + i * 0.6, { bevel: 0, shadow: false });
      // corner flag
      b.cylinder(0.03, 0.03, 1.6, 4, m.paper, cx - sx * (w / 2 - 0.4), 0.9, cz + sx * (d / 2 - 0.4), { bevel: 0 });
      b.box(0.5, 0.3, 0.02, m.flowerA, cx - sx * (w / 2 - 0.4) + 0.25, 1.6, cz + sx * (d / 2 - 0.4), { bevel: 0, shadow: false });
      addCollider(gx - 0.3, gx + 0.3, cz - 2.6, cz + 2.6, 2.1);
    }
    // little bleachers on the south touchline
    for (let i = 0; i < 3; i++) {
      b.box(14, 0.35, 1.2, m.stone, cx, 0.25 + i * 0.35, cz + d / 2 + 2.2 + i * 1.2, { bevel: 0.03 });
      for (let j = 0; j < 7; j++) addSpot('bleacher', cx - 6 + j * 2, cz + d / 2 + 2.2 + i * 1.2, PI);
    }
    for (let i = 0; i < 10; i++) navSpot('pitch', cx - 18 + (i % 5) * 9, cz - 8 + Math.floor(i / 5) * 12, rng() * TAU, pitchHubId);
    b.finish(group, 'football-pitch');
    mapFeature('pitch', cx, cz, w, d, 'Football pitch');
  }

  // ---------------------------------------------------------------- bus bay
  {
    const b = new PartBuilder();
    const bx = 13.5;
    const bz = 57;
    // shelter
    b.box(5.4, 0.2, 3.2, m.canopy, bx, 2.9, bz, { bevel: 0.03 });
    b.box(5.6, 0.1, 1.9, m.canopyDeep, bx, 3.06, bz + 0.8, { rx: 0.18, bevel: 0 });
    for (const [dx, dz] of [[-2.4, -1.3], [-2.4, 1.3], [2.4, -1.3], [2.4, 1.3]]) {
      b.cylinder(0.07, 0.09, 2.9, 6, m.timberDark, bx + dx, 1.45, bz + dz);
      addCollider(bx + dx - 0.15, bx + dx + 0.15, bz + dz - 0.15, bz + dz + 0.15, 3);
    }
    b.box(4.2, 0.14, 0.5, m.timber, bx, 0.55, bz + 0.8, { bevel: 0.03 });
    b.box(4.2, 0.5, 0.1, m.timberDark, bx, 0.95, bz + 1.05, { bevel: 0 });
    // bus sign
    b.cylinder(0.05, 0.05, 3.4, 5, m.iron, bx - 3.3, 1.7, bz - 1.2);
    b.box(1.1, 0.7, 0.08, m.canopy, bx - 3.3, 3.2, bz - 1.2, { bevel: 0.03 });
    const busSignMat = signMaterial('BUS  ·  8', { width: 160, height: 96, font: '700 34px Georgia, serif', bg: '#34406e' });
    b.add(new THREE.PlaneGeometry(0.95, 0.55), busSignMat, bx - 3.3, 3.2, bz - 1.15, { shadow: false });
    // timetable
    b.box(1.4, 2.0, 0.1, m.canopyDeep, bx + 2.0, 1.4, bz - 1.4, { bevel: 0.02 });
    b.box(1.2, 1.7, 0.04, m.paper, bx + 2.0, 1.4, bz - 1.34, { bevel: 0 });
    for (let i = 0; i < 6; i++) b.box(0.9, 0.04, 0.02, m.iron, bx + 2.0, 0.9 + i * 0.22, bz - 1.31, { bevel: 0 });

    // queue line painted on the ground
    b.box(9, 0.02, 0.1, m.whitePaint, 12, 0.07, 54.4, { bevel: 0, shadow: false });
    const queueHub = nav.add(12, 53, 'bus-queue');
    for (let i = 0; i < 9; i++) {
      navSpot('busQueue', 9 + i * 1.0, 54.4, -PI / 2 + 0.2, queueHub, { order: i });
    }
    b.finish(group, 'bus-bay');
    mapFeature('bus', bx, bz, 8, 6, 'Bus bay');
  }

  // ---------------------------------------------------------------- car park
  {
    const b = new PartBuilder();
    const cx = LAYOUT.carPark.x;
    const cz = LAYOUT.carPark.z;
    b.box(26, 0.08, 16, m.asphalt, cx, 0.04, cz, { uvScale: 0.3, bevel: 0 });
    // bays along the north edge, opening to the lane
    for (let i = 0; i < 7; i++) {
      b.box(0.1, 0.02, 5, m.whitePaint, cx - 12 + i * 4, 0.1, cz + 3, { bevel: 0, shadow: false });
    }
    b.box(24, 0.02, 0.1, m.whitePaint, cx, 0.1, cz + 5.5, { bevel: 0, shadow: false });
    b.box(24, 0.02, 0.1, m.whitePaint, cx, 0.1, cz + 0.5, { bevel: 0, shadow: false });
    // bike rack
    for (let i = 0; i < 5; i++) {
      b.torus(0.35, 0.04, 5, 10, PI, m.iron, cx + 9.5 + i * 0.55, 0.35, cz - 5.5, {});
    }
    b.box(3.4, 0.2, 0.5, m.stone, cx + 10.5, 0.1, cz - 5.5);
    b.box(4.6, 0.18, 1.0, m.canopy, cx + 10.5, 2.4, cz - 5.5, { bevel: 0.02 });
    for (const dx of [-2, 2]) b.cylinder(0.06, 0.06, 2.4, 5, m.timberDark, cx + 10.5 + dx, 1.2, cz - 5.5);
    const parkHub = nav.add(cx - 8, cz - 5, 'car-park');
    for (let i = 0; i < 5; i++) {
      navSpot('carPark', cx - 8 + i * 3.4, cz + 3, PI, parkHub, { bay: i });
    }
    addCollider(cx - 13, cx + 13, cz - 8, cz - 7.4, 2.6);
    b.finish(group, 'car-park');
    mapFeature('parking', cx, cz, 26, 16, 'Car park');
  }

  // ---------------------------------------------------------------- trees & gardens
  const treeData = [
    [-9, 40, 1.15], [-3, 34, 1.0], [18, 43, 1.1], [26, 30, 0.95], [-12, 24, 1.05],
    [22, 24, 0.9], [13, 21, 0.85], [-8, 16, 1.1], [31, 31, 0.95], [43, 30, 1.15],
    [-20, 43, 1.0], [-38, 40, 1.1], [48, 45, 1.05], [-48, 44, 0.95], [-51, 2, 1.05],
    [51, 24, 1.0], [52, -24, 1.15], [20, -32, 1.05], [12, -34, 0.95], [8, 12, 0.9],
    [-12, 66, 0.95], [20, 66, 1.05], [-44, 64, 1.1], [44, 62, 1.0], [9, 66, 0.95],
    [-14, 78, 0.9], [14, 78, 0.9], [-24, 76, 1.05], [24, 74, 1.05], [-34, 74, 0.95],
    [34, 74, 0.95], [-52, -20, 1.05], [50, -8, 0.95], [8, -36, 1.0], [-8, -36, 0.95],
    // the avenue outside the gate
    [-12, 86, 1.2], [12, 86, 1.2], [-12, 96, 1.1], [12, 96, 1.1], [-20, 92, 1.0], [20, 92, 1.0],
    // ring-road gardens
    [-67, 22, 1.2], [-67, 2, 1.1], [-67, -18, 1.2], [-67, 40, 1.0],
    [67, 22, 1.2], [67, 2, 1.1], [67, -18, 1.2], [67, 40, 1.0],
    [-40, -45, 1.15], [-15, -45, 1.05], [15, -45, 1.1], [40, -45, 1.15],
    // gardens between the courts and the ring
    [14, 47, 0.9], [47, 47, 0.95], [-20, 46, 0.95], [-44, 47, 1.0],
    // west lawn
    [-48, 20, 1.05], [-44, 30, 0.9], [-38, -38, 1.0], [-24, -38, 0.9],
  ];
  {
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 3.4, 6);
    trunkGeo.translate(0, 1.7, 0);
    const leafGeo = mergeGeometries([
      new THREE.IcosahedronGeometry(1.7, 1).translate(0, 0, 0),
      new THREE.IcosahedronGeometry(1.15, 1).translate(0.95, -0.45, 0.35),
      new THREE.IcosahedronGeometry(1.05, 1).translate(-0.85, -0.35, -0.25),
    ], false);
    leafGeo.translate(0, 4.3, 0);
    const cypressGeo = mergeGeometries([
      new THREE.ConeGeometry(1.6, 3.2, 7).translate(0, 2.2, 0),
      new THREE.ConeGeometry(1.2, 2.6, 7).translate(0, 4.0, 0),
      new THREE.ConeGeometry(0.75, 2.0, 7).translate(0, 5.6, 0),
    ], false);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93 });
    const trunkMat = m.trunk;
    const count = treeData.length;
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, count);
    const cypress = new THREE.InstancedMesh(cypressGeo, leafMat, count);
    let cypCount = 0;
    const dummy = new THREE.Object3D();
    const c = new THREE.Color();
    treeData.forEach(([x, z, s], i) => {
      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, rng() * TAU, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      if (rng() < 0.22) {
        cypress.setMatrixAt(cypCount, dummy.matrix);
        c.setHSL(0.24 + rng() * 0.04, 0.3, 0.28 + rng() * 0.06);
        cypress.setColorAt(cypCount, c);
        cypCount++;
        dummy.scale.setScalar(0.0001);
        dummy.updateMatrix();
        leaves.setMatrixAt(i, dummy.matrix);
      } else {
        leaves.setMatrixAt(i, dummy.matrix);
        c.setHSL(0.22 + rng() * 0.06, 0.34, 0.32 + rng() * 0.1);
        leaves.setColorAt(i, c);
        dummy.scale.setScalar(0.0001);
        dummy.updateMatrix();
        cypress.setMatrixAt(cypCount++, dummy.matrix);
      }
      addCollider(x - 0.35, x + 0.35, z - 0.35, z + 0.35, 3);
    });
    cypress.count = cypCount;
    trunks.castShadow = true;
    trunks.receiveShadow = true;
    leaves.castShadow = true;
    leaves.receiveShadow = true;
    cypress.castShadow = true;
    cypress.receiveShadow = true;
    group.add(trunks, leaves, cypress);

    // soft tree shadows
    const shadowGeo = new THREE.PlaneGeometry(6, 6);
    const shadowMesh = new THREE.InstancedMesh(shadowGeo, m.shadow, count);
    treeData.forEach(([x, z, s], i) => {
      dummy.position.set(x, 0.045, z);
      dummy.rotation.set(-PI / 2, 0, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      shadowMesh.setMatrixAt(i, dummy.matrix);
    });
    shadowMesh.renderOrder = 1;
    group.add(shadowMesh);

    // bushes and flower drifts
    const bushGeo = new THREE.IcosahedronGeometry(1, 1);
    const bushMat = m.hedge;
    const bushCount = 46;
    const bushes = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);
    const bushPositions = [];
    for (let i = 0; i < bushCount; i++) {
      const angle = rng() * TAU;
      const radius = 18 + rng() * 26;
      const x = Math.cos(angle) * radius + 6;
      const z = Math.sin(angle) * radius + 26;
      bushPositions.push([x, z]);
      dummy.position.set(x, 0.35, z);
      dummy.rotation.set(0, rng() * TAU, 0);
      dummy.scale.set(0.6 + rng() * 0.6, 0.4 + rng() * 0.4, 0.6 + rng() * 0.6);
      dummy.updateMatrix();
      bushes.setMatrixAt(i, dummy.matrix);
    }
    bushes.castShadow = true;
    bushes.receiveShadow = true;
    group.add(bushes);
  }

  // ---------------------------------------------------------------- garden dressing
  {
    const b = new PartBuilder();
    const hedge = (x0, z0, x1, z1, h = 0.8) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const ang = Math.atan2(x1 - x0, z1 - z0);
      b.box(1.0, h, len, m.hedge, (x0 + x1) / 2, h / 2, (z0 + z1) / 2, { ry: ang, bevel: 0.1 });
      addCollider(Math.min(x0, x1) - 0.5, Math.max(x0, x1) + 0.5, Math.min(z0, z1) - 0.5, Math.max(z0, z1) + 0.5, h);
    };
    // green edges inside the ring road, with gaps at the paths
    hedge(-52, 45.6, -8, 45.6);
    hedge(12, 45.6, 52, 45.6);
    hedge(-52.6, -34, -52.6, 44);
    hedge(52.6, -34, 52.6, 44);
    hedge(-48, -33.6, -12, -33.6);
    hedge(12, -33.6, 48, -33.6);
    // kitchen garden by the cafeteria
    hedge(24.4, 4.4, 44, 4.4, 0.6);
    hedge(44.4, 4.4, 44.4, 22, 0.6);
    // low wall along the approach outside the gate
    for (const side of [-1, 1]) {
      b.box(28, 0.9, 0.5, m.stone, side * 30, 0.45, 84, { uvScale: 0.6 });
      b.box(28.2, 0.14, 0.68, m.stoneLight, side * 30, 0.97, 84);
      addCollider(side * 30 - 14, side * 30 + 14, 83.7, 84.3, 1.05);
      for (let i = 0; i < 4; i++) b.sphere(0.55 + rng() * 0.2, 6, 4, m.hedge, side * (18 + i * 8), 0.4, 85.4);
    }

    // lamp posts along the walk
    for (const [x, z] of [[5, 48], [5, 42], [0, 20], [24, 26], [-6, 18], [18, 4], [-14, 6], [26, 44], [-18, 42], [30, 6]]) {
      b.cylinder(0.07, 0.1, 3.2, 6, m.iron, x, 1.6, z);
      b.trim(0.3, 0.36, 0.3, m.iron, x, 3.3, z);
      b.box(0.22, 0.28, 0.22, m.glassWarm, x, 3.24, z, { bevel: 0.02 });
      b.cone(0.24, 0.22, 4, m.iron, x, 3.58, z, { ry: PI / 4 });
      addCollider(x - 0.2, x + 0.2, z - 0.2, z + 0.2, 3.6);
    }

    // benches' little companions: bins and bollards
    for (const [x, z] of [[6.2, 33], [10.2, 27], [-4.4, 30]]) {
      b.cylinder(0.28, 0.24, 0.8, 8, m.canopyDeep, x, 0.4, z);
      b.cylinder(0.3, 0.3, 0.08, 8, m.iron, x, 0.84, z);
      addCollider(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 0.9);
    }

    // meadow flower drifts
    const flowerMats = [m.flowerA, m.flowerB, m.flowerC];
    for (let i = 0; i < 160; i++) {
      const a = rng() * TAU;
      const rad = 16 + rng() * 30;
      const x = 7 + Math.cos(a) * rad;
      const z = 24 + Math.sin(a) * rad * 0.7;
      b.sphere(0.08 + rng() * 0.09, 4, 3, flowerMats[i % 3], x, 0.12 + rng() * 0.1, z);
    }
    b.finish(group, 'gardens');
  }

  // ---------------------------------------------------------------- benches (glTF)
  const benchSpots = [
    [4.5, 33, PI / 2], [11.5, 33, -PI / 2], [4.5, 27, PI / 2], [11.5, 27, -PI / 2],
    [-6, 30, PI / 2], [16, 39, 0], [-15, 13, PI / 2], [13, 48, 0], [22, 6, -PI / 2], [18, -8, 0],
  ];
  {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync('./assets/bench.gltf');
    const proto = gltf.scene;
    proto.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    });
    for (const [x, z, ry] of benchSpots) {
      const bench = proto.clone(true);
      bench.position.set(x, 0.02, z);
      bench.rotation.y = ry;
      group.add(bench);
      addCollider(x - 0.9, x + 0.9, z - 0.4, z + 0.4, 1.1);
      addSpot('bench', x, z, ry + PI);
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.2), m.shadow);
      sh.rotation.x = -PI / 2;
      sh.position.set(x, 0.05, z);
      sh.rotation.z = ry;
      group.add(sh);
    }
  }

  // ---------------------------------------------------------------- puddles
  const puddles = new THREE.Group();
  puddles.name = 'Puddles';
  {
    const geo = new THREE.CircleGeometry(1, 18);
    const positions = [
      [2, 38, 2.2, 1.1, 0.4], [12, 43, 1.6, 0.8, 0.2], [-8, 22, 1.8, 0.9, 1.1],
      [6, 54, 2.6, 1.0, 0.1], [18, 29, 1.5, 0.7, 0.9], [-13, 12, 1.8, 0.8, 0.3],
      [26, 20, 1.4, 0.8, 0.7], [34, 32, 2.0, 0.9, 0.2], [-2, 62, 2.4, 1.2, 0.5],
      [10, 68, 1.6, 0.9, 1.2], [-22, 48, 2.2, 1.0, 0.15], [42, 48, 1.8, 0.8, 0.8],
    ];
    for (const [x, z, sx, sz, r] of positions) {
      const mesh = new THREE.Mesh(geo, m.puddle);
      mesh.rotation.x = -PI / 2;
      mesh.rotation.z = r;
      mesh.scale.set(sx, sz, 1);
      mesh.position.set(x, 0.075, z);
      mesh.renderOrder = 2;
      puddles.add(mesh);
    }
    group.add(puddles);
  }

  // ---------------------------------------------------------------- covered spots
  {
    // Shelter from the shower: under the bridge, the bus shelter, the cafeteria
    // awning, the library porch and the tower arch.
    const cover = [
      [-6.8, 11.2, 0], [-9.5, 11.6, 0], [-12.2, 11.1, 0], [-8.2, 8.6, 0],
      [11.6, 57.6, PI], [13.4, 58.0, PI], [15.0, 57.2, PI],
      [20.6, 12.8, -PI / 2], [21.0, 15.8, -PI / 2], [22.0, 18.4, -PI / 2],
      [15.4, -8.4, PI], [18.0, -8.0, PI], [20.4, -8.3, PI],
      [-1.4, 13.2, 0], [1.4, 13.2, 0],
    ];
    for (const [x, z, facing] of cover) addSpot('canopy', x, z, facing);
  }

  // ---------------------------------------------------------------- main navigation spine
  {
    const out = nav.add(0, 84, 'gate-outside');
    const pre = nav.add(1.5, 74, 'gate-approach');
    const gateNode = nav.add(3.4, 68.5, 'gate-in');
    const inner = nav.add(3.4, 62, 'gate-walk');
    const busCross = nav.add(3.4, 56.2, 'bus-crossing');
    const ringCross = nav.add(5, 50, 'ring-crossing');
    const courtS = nav.add(5, 44, 'courtyard-entry');
    const court = nav.add(9, 38, 'courtyard');
    const fountainN = nav.add(8, 24, 'fountain-north');
    const fountainS = nav.add(8, 34, 'fountain-south');
    const fountainE = nav.add(16, 30, 'fountain-east');
    const fountainW = nav.add(0, 30, 'fountain-west');
    const lecPath = nav.add(-12, 16, 'lecture-path');
    const lecDoorOut = nav.add(-16.8, 8, 'lecture-door-out');
    const libPath = nav.add(18, -8, 'library-path');
    const cafeOut = nav.add(22.5, 14, 'cafeteria-terrace');
    const cafeDoor = nav.add(25.0, 14, 'cafeteria-door');
    const cafeIn = nav.add(27.5, 14, 'cafeteria-in');
    const courtPath = nav.add(20, 40, 'court-path');
    const pitchPath = nav.add(-10, 2, 'pitch-path');
    const pitchGate = nav.add(-10, -5, 'pitch-gate');
    const busShelter = nav.add(12, 55.5, 'bus-shelter');
    const carPark = nav.add(-16, 58, 'car-park');
    nav.chain([out, pre, gateNode, inner, busCross, ringCross, courtS, court]);
    nav.link(court, fountainS); nav.link(fountainS, fountainE); nav.link(fountainS, fountainN);
    nav.link(fountainN, fountainW); nav.link(fountainW, fountainE);
    nav.link(fountainW, lecPath); nav.link(lecPath, lecDoorOut);
    nav.link(fountainN, libPath); nav.link(libPath, nav.add(18, -6, 'library-steps-2'));
    nav.link(fountainE, cafeOut); nav.link(cafeOut, cafeDoor); nav.link(cafeDoor, cafeIn);
    nav.link(court, courtPath); nav.link(courtPath, nav.add(24, 39, 'court-edge'));
    if (courtHubId != null) nav.link(courtPath, courtHubId);
    nav.link(fountainW, pitchPath); nav.link(pitchPath, pitchGate);
    if (pitchHubId != null) nav.link(pitchGate, pitchHubId);
    nav.link(busCross, busShelter);
    nav.link(busCross, carPark);
    nav.link(ringCross, nav.add(-30, 48, 'ring-north-walk'));
  }

  // Any spot without an explicit waypoint gets the nearest walkable node.
  for (const list of Object.values(spots)) {
    for (const s of list) {
      if (s.navId == null) {
        const n = nav.nearest(s.x, s.z);
        if (n) s.navId = n.id;
      }
    }
  }

  return {
    group,
    colliders,
    nav,
    spots,
    mapFeatures,
    hoops,
    puddles,
    clockHands,
    lecture,
    cafeteria,
    gate: new THREE.Vector3(0, 0, 70),
    busStop: {
      center: new THREE.Vector3(5.2, 0, 56.5),
      door: new THREE.Vector3(3.2, 0, 54.2),
      shelter: new THREE.Vector3(13.5, 0, 57),
      queue: spots.busQueue,
    },
    carPark: { center: new THREE.Vector3(-26, 0, 60), spots: spots.carPark },
    crossings: [
      { minX: -3.8, maxX: 3.8, minZ: 54.2, maxZ: 57.8, name: 'bus crossing' },
      { minX: 3.2, maxX: 6.8, minZ: 46.4, maxZ: 53.6, name: 'courtyard crossing' },
    ],
    benchCount: benchSpots.length,
    treeCount: treeData.length,
  };
}
