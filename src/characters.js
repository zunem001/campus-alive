// Original student & staff characters built from shared geometry and cached
// materials. Each has its own silhouette (height, hair, bag) but reuses rigs.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeRng, damp, clamp } from './utils.js';

const TAU = Math.PI * 2;

const SKIN = [0xf3d3b3, 0xe7b78f, 0xc98f63, 0xa06a45, 0x7a4c31, 0x5a3622, 0xf7ddc2];
const SHIRTS = [0x34406e, 0xb45d3f, 0xd9a44f, 0x5f7a58, 0x8a4a5a, 0x4a6f7a, 0xe8d9bd, 0x7b5a8a, 0x2f5a57, 0xc9704d];
const PANTS = [0x2b3245, 0x3d4557, 0x584b3d, 0x1f2733, 0x6b5d4a, 0x455a63];
const HAIR = [0x211a16, 0x3d2a1d, 0x6b4a2c, 0x9a6a3a, 0x161622, 0x6e3b22, 0xc9a36b, 0x2c2c34];
const PACKS = [0xb45d3f, 0x34406e, 0xd9a44f, 0x5f7a58, 0x8a4a5a, 0x3c4a5a, 0xc9704d];
const SHOES = [0x22262e, 0xefe6d6, 0x5c3b2a, 0x3a3f4a];

const matCache = new Map();
function mat(color, opts = {}) {
  const key = `${color}:${opts.rough ?? 0.82}:${opts.metal ?? 0}:${opts.emissive ?? 0}`;
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({
      color,
      roughness: opts.rough ?? 0.82,
      metalness: opts.metal ?? 0,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.emissiveIntensity ?? 0,
      flatShading: opts.flat ?? false,
    }));
  }
  return matCache.get(key);
}

const geoCache = new Map();
function rounded(w, h, d, r = 0.04) {
  const key = `${w}:${h}:${d}:${r}`;
  if (!geoCache.has(key)) geoCache.set(key, new RoundedBoxGeometry(w, h, d, 2, Math.min(r, Math.min(w, h, d) * 0.45)));
  return geoCache.get(key);
}
function sphere(r, ws = 10, hs = 8, phiStart = 0, phiLength = TAU, thetaStart = 0, thetaLength = Math.PI) {
  const key = `s:${r}:${ws}:${hs}:${phiStart}:${phiLength}:${thetaStart}:${thetaLength}`;
  if (!geoCache.has(key)) geoCache.set(key, new THREE.SphereGeometry(r, ws, hs, phiStart, phiLength, thetaStart, thetaLength));
  return geoCache.get(key);
}
function cyl(rt, rb, h, seg = 8) {
  const key = `c:${rt}:${rb}:${h}:${seg}`;
  if (!geoCache.has(key)) geoCache.set(key, new THREE.CylinderGeometry(rt, rb, h, seg));
  return geoCache.get(key);
}

function part(geo, material, x, y, z, parent) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export class CharacterRig {
  constructor({ seed = 1, role = 'student', height = 1, palette = {} } = {}) {
    const rng = makeRng(seed);
    this.rng = rng;
    this.role = role;
    this.isStaff = role === 'staff' || role === 'lecturer';
    const skin = palette.skin ?? SKIN[Math.floor(rng() * SKIN.length)];
    const shirt = palette.shirt ?? SHIRTS[Math.floor(rng() * SHIRTS.length)];
    const pants = palette.pants ?? PANTS[Math.floor(rng() * PANTS.length)];
    const hair = palette.hair ?? HAIR[Math.floor(rng() * HAIR.length)];
    const pack = palette.pack ?? PACKS[Math.floor(rng() * PACKS.length)];
    const shoe = SHOES[Math.floor(rng() * SHOES.length)];
    const skinMat = mat(skin, { rough: 0.72 });
    const shirtMat = mat(shirt, { rough: 0.85 });
    const pantsMat = mat(pants, { rough: 0.88 });
    const hairMat = mat(hair, { rough: 0.9, flat: true });
    const packMat = mat(pack, { rough: 0.86 });
    const shoeMat = mat(shoe, { rough: 0.7 });
    const darkMat = mat(0x1c2028, { rough: 0.6 });
    const whiteMat = mat(0xf2ead9, { rough: 0.85 });

    this.group = new THREE.Group();
    this.group.name = `${role}-character`;
    this.group.scale.setScalar(height);
    this.body = new THREE.Group();
    this.group.add(this.body);

    // legs
    this.legL = new THREE.Group();
    this.legR = new THREE.Group();
    this.legL.position.set(-0.115, 0.88, 0);
    this.legR.position.set(0.115, 0.88, 0);
    this.body.add(this.legL, this.legR);
    for (const leg of [this.legL, this.legR]) {
      part(rounded(0.145, 0.52, 0.16, 0.05), pantsMat, 0, -0.26, 0, leg);
      part(rounded(0.165, 0.12, 0.28, 0.05), shoeMat, 0, -0.52, 0.05, leg);
    }

    // skirt option
    this.skirt = null;
    if (!this.isStaff && rng() < 0.3) {
      this.skirt = part(cyl(0.19, 0.3, 0.36, 8), mat(pants[0] === 0x2b3245 ? 0x5a3b46 : pants, { rough: 0.9 }), 0, 0.78, 0, this.body);
    }

    // torso
    this.torso = part(rounded(0.44, 0.62, 0.26, 0.09), shirtMat, 0, 1.24, 0, this.body);
    part(rounded(0.34, 0.1, 0.2, 0.04), whiteMat, 0, 1.5, 0.09, this.body); // collar
    part(cyl(0.06, 0.07, 0.1, 7), skinMat, 0, 1.56, 0, this.body); // neck

    // head
    this.head = new THREE.Group();
    this.head.position.set(0, 1.68, 0);
    this.body.add(this.head);
    part(sphere(0.155, 12, 10), skinMat, 0, 0, 0, this.head);
    // ears
    part(sphere(0.035, 6, 5), skinMat, -0.15, -0.01, 0, this.head);
    part(sphere(0.035, 6, 5), skinMat, 0.15, -0.01, 0, this.head);
    // eyes
    part(sphere(0.018, 5, 4), darkMat, -0.052, 0.02, 0.145, this.head);
    part(sphere(0.018, 5, 4), darkMat, 0.052, 0.02, 0.145, this.head);
    // hair style
    const style = this.isStaff ? ['short', 'short', 'bun', 'bald'][Math.floor(rng() * 4)] : ['short', 'bun', 'pony', 'curly', 'cap', 'short'][Math.floor(rng() * 6)];
    this.hairStyle = style;
    if (style === 'bald') {
      part(sphere(0.158, 10, 8, 0, TAU, 0, Math.PI * 0.45), hairMat, 0, 0.01, -0.02, this.head);
    } else {
      part(sphere(0.165, 10, 8, 0, TAU, 0, Math.PI * 0.6), hairMat, 0, 0.015, -0.01, this.head);
    }
    if (style === 'bun') part(sphere(0.085, 8, 6), hairMat, 0, 0.12, -0.13, this.head);
    if (style === 'pony') part(rounded(0.09, 0.26, 0.09, 0.04), hairMat, 0, -0.06, -0.15, this.head);
    if (style === 'curly') {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU;
        part(sphere(0.06, 6, 5), hairMat, Math.cos(a) * 0.12, 0.1 + Math.sin(i * 2) * 0.04, Math.sin(a) * 0.12 - 0.02, this.head);
      }
    }
    if (style === 'cap') {
      part(cyl(0.16, 0.17, 0.09, 10), mat(pack, { rough: 0.85 }), 0, 0.12, 0, this.head);
      part(rounded(0.24, 0.03, 0.16, 0.02), mat(pack, { rough: 0.85 }), 0, 0.09, 0.16, this.head);
    }
    // staff glasses & lanyard
    if (this.isStaff) {
      part(rounded(0.06, 0.045, 0.02, 0.01), darkMat, -0.055, 0.02, 0.155, this.head);
      part(rounded(0.06, 0.045, 0.02, 0.01), darkMat, 0.055, 0.02, 0.155, this.head);
      part(rounded(0.02, 0.02, 0.09, 0.005), darkMat, 0, 0.02, 0.17, this.head);
      part(rounded(0.02, 0.3, 0.015, 0.005), mat(0xb45d3f), -0.1, 1.35, 0.14, this.body);
      part(rounded(0.02, 0.3, 0.015, 0.005), mat(0xb45d3f), 0.1, 1.35, 0.14, this.body);
      part(rounded(0.15, 0.1, 0.02, 0.01), mat(0xf2ead9), 0, 1.17, 0.15, this.body);
    }

    // arms
    this.armL = new THREE.Group();
    this.armR = new THREE.Group();
    this.armL.position.set(-0.29, 1.44, 0);
    this.armR.position.set(0.29, 1.44, 0);
    this.body.add(this.armL, this.armR);
    for (const arm of [this.armL, this.armR]) {
      part(rounded(0.12, 0.46, 0.13, 0.05), shirtMat, 0, -0.23, 0, arm);
      part(sphere(0.062, 7, 6), skinMat, 0, -0.48, 0, arm);
    }

    // bag
    this.bag = null;
    if (!this.isStaff) {
      if (rng() < 0.82) {
        this.bag = new THREE.Group();
        this.bag.position.set(0, 1.25, -0.19);
        this.body.add(this.bag);
        part(rounded(0.32, 0.38, 0.17, 0.06), packMat, 0, 0, 0, this.bag);
        part(rounded(0.3, 0.12, 0.18, 0.04), mat(pack, { rough: 0.7 }), 0, 0.12, -0.01, this.bag);
        part(rounded(0.05, 0.35, 0.03, 0.01), darkMat, -0.12, 0.05, 0.12, this.body);
        part(rounded(0.05, 0.35, 0.03, 0.01), darkMat, 0.12, 0.05, 0.12, this.body);
        part(cyl(0.04, 0.04, 0.18, 6), mat(0x7f8fbb), 0.17, -0.08, -0.02, this.bag);
      } else {
        this.bag = part(rounded(0.24, 0.28, 0.1, 0.03), packMat, 0.22, 1.0, 0.06, this.body);
      }
    }

    this.sitting = false;
    this.phase = rng() * TAU;
    this.t = rng() * 10;
    this.lean = 0;
    this.teachPhase = 0;
  }

  sit() {
    this.sitting = true;
  }

  stand() {
    this.sitting = false;
  }

  update(dt, { speed = 0, mode = 'auto' } = {}) {
    this.t += dt;
    const body = this.body;
    const targetLean = 0;

    if (this.sitting) {
      body.position.y = damp(body.position.y, -0.4, 10, dt);
      this.legL.rotation.x = damp(this.legL.rotation.x, -1.42, 10, dt);
      this.legR.rotation.x = damp(this.legR.rotation.x, -1.35, 10, dt);
      this.armL.rotation.x = damp(this.armL.rotation.x, -0.45, 8, dt);
      this.armR.rotation.x = damp(this.armR.rotation.x, -0.4, 8, dt);
      this.head.rotation.y = Math.sin(this.t * 0.6) * 0.18;
      this.head.rotation.x = -0.05;
      body.rotation.x = damp(body.rotation.x, 0.03, 8, dt);
      return;
    }

    if (mode === 'teach') {
      this.teachPhase += dt * 1.4;
      body.position.y = Math.sin(this.t * 1.5) * 0.012;
      this.armR.rotation.x = -0.7 + Math.sin(this.teachPhase) * 0.5;
      this.armR.rotation.z = -0.35 + Math.sin(this.teachPhase * 0.7) * 0.2;
      this.armL.rotation.x = -0.2 + Math.sin(this.teachPhase * 0.5 + 1) * 0.2;
      this.legL.rotation.x = damp(this.legL.rotation.x, 0.04, 6, dt);
      this.legR.rotation.x = damp(this.legR.rotation.x, -0.04, 6, dt);
      this.head.rotation.y = Math.sin(this.t * 0.5) * 0.25;
      body.rotation.x = damp(body.rotation.x, 0.02, 8, dt);
      return;
    }

    const moving = speed > 0.06;
    if (moving) {
      const jog = speed > 2.1;
      this.phase += dt * (jog ? 8.6 : 5.1) * clamp(speed / 1.4, 0.5, 1.7);
      const amp = jog ? 0.95 : 0.58;
      const s = Math.sin(this.phase);
      this.legL.rotation.x = s * amp;
      this.legR.rotation.x = -s * amp;
      this.armL.rotation.x = -s * amp * 0.75;
      this.armR.rotation.x = s * amp * 0.75;
      this.armL.rotation.z = 0.04;
      this.armR.rotation.z = -0.04;
      body.position.y = Math.abs(Math.sin(this.phase * 2)) * (jog ? 0.06 : 0.035);
      body.rotation.x = damp(body.rotation.x, jog ? 0.12 : 0.03, 8, dt);
      this.head.rotation.y = damp(this.head.rotation.y, 0, 8, dt);
      this.head.rotation.x = damp(this.head.rotation.x, jog ? -0.08 : 0, 8, dt);
    } else {
      // idle breathe
      this.legL.rotation.x = damp(this.legL.rotation.x, 0, 8, dt);
      this.legR.rotation.x = damp(this.legR.rotation.x, 0, 8, dt);
      this.armL.rotation.x = damp(this.armL.rotation.x, Math.sin(this.t * 0.7) * 0.03, 6, dt);
      this.armR.rotation.x = damp(this.armR.rotation.x, -Math.sin(this.t * 0.7) * 0.03, 6, dt);
      this.armL.rotation.z = damp(this.armL.rotation.z, 0.06, 6, dt);
      this.armR.rotation.z = damp(this.armR.rotation.z, -0.06, 6, dt);
      body.position.y = Math.sin(this.t * 1.6) * 0.008;
      body.rotation.x = damp(body.rotation.x, targetLean, 6, dt);
      this.head.rotation.y = Math.sin(this.t * 0.33) * 0.22;
      this.head.rotation.x = damp(this.head.rotation.x, 0, 6, dt);
    }
  }
}

export function createCharacter(opts) {
  return new CharacterRig(opts);
}

// ------------------------------------------------------------------ crowd

const LECTURE_LINES = [
  { who: 'Dr. Vale', text: 'The bridge carries more than people. It carries the whole quadrangle’s morning.' },
  { who: 'Dr. Vale', text: 'Look at the brick: every course was laid by hand, and every hand left a little variation.' },
  { who: 'Dr. Vale', text: 'A campus is a small city. Notice how the paths always find the shade.' },
  { who: 'Dr. Vale', text: 'Your essay is due Friday. The clock tower, unlike you, is never late.' },
];

export class Population {
  constructor(scene, campus, quality = 'high', opts = {}) {
    this.scene = scene;
    this.campus = campus;
    this.max = 44;
    this.quality = quality;
    this.npcs = [];
    this.lectureLines = LECTURE_LINES;
    this.lectureIndex = 0;
    this.lectureTimer = 0;
    this.raining = false;
    this.phase = 'arrival';
    this.boarded = 0;
    this.onBoard = opts.onBoard || null;
    this.seed = 9173;
    this.rng = makeRng(this.seed);
    this._build();
    this.setQuality(quality);
  }

  _build() {
    const rng = this.rng;
    for (let i = 0; i < this.max; i++) {
      const role = i < 6 ? (i === 0 ? 'lecturer' : 'staff') : 'student';
      const height = role === 'student' ? 0.9 + rng() * 0.16 : 1.02 + rng() * 0.06;
      const rig = new CharacterRig({ seed: 1000 + i * 37, role, height });
      rig.group.visible = false;
      this.scene.add(rig.group);
      const npc = {
        id: i,
        rig,
        role,
        speed: 1.05 + rng() * 0.55,
        delay: rng() * 5,
        state: 'hidden',
        spot: null,
        path: null,
        pathIndex: 0,
        pathPoints: [],
        targetRot: 0,
        wait: 0,
        active: true,
        boarded: false,
        carrying: false,
      };
      this.npcs.push(npc);
    }
  }

  setQuality(q) {
    this.quality = q;
    const limit = q === 'high' ? this.max : 26;
    this.npcs.forEach((npc, i) => {
      npc.active = i < limit;
      if (!npc.active) {
        npc.rig.group.visible = false;
        if (npc.spot) { npc.spot.occupant = null; npc.spot = null; }
        npc.state = 'hidden';
      }
    });
  }

  reset(progress, phaseId) {
    this.phase = phaseId;
    this.rng = makeRng(this.seed + Math.floor(progress * 100) * 13);
    this.raining = false;
    this.boarded = 0;
    for (const npc of this.npcs) {
      if (npc.spot) { npc.spot.occupant = null; npc.spot = null; }
      npc.state = 'hidden';
      npc.path = null;
      npc.pathPoints = [];
      npc.boarded = false;
      npc.wait = 0;
      npc.rig.stand();
      npc.rig.group.visible = false;
    }
  }

  _freeSpot(list, npc, preferNear = null) {
    const free = list.filter((s) => !s.occupant && !s.reservedForPlayer);
    if (!free.length) return null;
    const x = preferNear?.x ?? npc.rig.group.position.x;
    const z = preferNear?.z ?? npc.rig.group.position.z;
    free.sort((a, b) => ((a.x - x) ** 2 + (a.z - z) ** 2) - ((b.x - x) ** 2 + (b.z - z) ** 2));
    return free[0];
  }

  _take(npc, spot) {
    if (!spot) return false;
    if (npc.spot) npc.spot.occupant = null;
    npc.spot = spot;
    spot.occupant = npc;
    return true;
  }

  _walkTo(npc, spot, { speed = null } = {}) {
    if (!spot) return false;
    this._take(npc, spot);
    const start = this.campus.nav.nearest(npc.rig.group.position.x, npc.rig.group.position.z);
    const path = start && spot.navId != null ? this.campus.nav.findPath(start.id, spot.navId) : null;
    if (!path) {
      // Fallback: walk straight there. Only happens for a few open-air spots.
      npc.pathPoints = [new THREE.Vector3(spot.x, 0, spot.z)];
    } else {
      npc.pathPoints = this.campus.nav.pointsForPath(path);
    }
    npc.pathIndex = 0;
    npc.state = 'walk';
    npc.speed = speed ?? npc.speed;
    npc.rig.group.visible = true;
    return true;
  }

  _hide(npc) {
    npc.state = 'hidden';
    npc.rig.group.visible = false;
    if (npc.spot) { npc.spot.occupant = null; npc.spot = null; }
  }

  // Choose what one person does in the current phase.
  _assignIntent(npc, phase, progress, instant = false) {
    const rng = makeRng(this.seed + npc.id * 97 + Math.floor(progress * 1000) * 7);
    const c = this.campus;
    let spot = null;
    let mode = 'student';
    if (npc.role === 'lecturer') {
      mode = 'lecturer';
      spot = this._freeSpot(c.spots.lectureSeats, npc) || null;
      // lecturer stands at the front instead
      npc.rig.group.position.set(c.lecture.lectern.x, 0.7, c.lecture.lectern.z);
      npc.rig.group.rotation.y = Math.PI / 2;
      npc.state = 'teach';
      npc.rig.group.visible = true;
      if (npc.spot) { npc.spot.occupant = null; npc.spot = null; }
      return;
    }

    if (npc.role === 'staff') {
      if (phase === 'lunch') {
        spot = this._freeSpot(c.spots.cafeteriaSeats, npc);
      } else if (phase === 'dismissal') {
        spot = this._freeSpot(c.spots.carPark, npc);
      } else if (phase === 'lectures') {
        const staffSpots = c.spots.bench;
        spot = this._freeSpot(staffSpots, npc);
      } else {
        const list = rng() < 0.5 ? c.spots.cafeteriaSeats : c.spots.bench;
        spot = this._freeSpot(list, npc);
      }
    } else if (phase === 'arrival') {
      const r = rng();
      if (r < 0.62) spot = this._freeSpot(c.spots.lectureSeats, npc);
      else if (r < 0.8) spot = this._freeSpot(c.spots.library, npc);
      else spot = this._freeSpot(c.spots.cafeteriaSeats, npc);
      if (!npc.rig.group.visible) {
        const spawn = rng() < 0.7 ? { x: 0, z: 86 } : { x: rng() * 10 - 5, z: 80 };
        npc.rig.group.position.set(spawn.x, 0, spawn.z);
      }
    } else if (phase === 'lectures') {
      const r = rng();
      if (r < 0.7) spot = this._freeSpot(c.spots.lectureSeats, npc);
      else if (r < 0.86) spot = this._freeSpot(c.spots.library, npc);
      else spot = this._freeSpot(c.spots.bench, npc);
    } else if (phase === 'lunch') {
      const r = rng();
      if (this.raining) {
        if (r < 0.5) spot = this._freeSpot(c.spots.cafeteriaSeats, npc);
        else spot = this._freeSpot(c.spots.canopy, npc);
        if (!spot) spot = this._freeSpot(c.spots.lectureSeats, npc);
      } else {
        if (r < 0.4) spot = this._freeSpot(c.spots.cafeteriaSeats, npc);
        else if (r < 0.7) {
          // small groups in the courtyard, gathered around the fountain
          spot = this._freeSpot(c.spots.bench, npc) || this._freeSpot(c.spots.canopy, npc);
        } else spot = this._freeSpot(c.spots.library, npc);
      }
    } else if (phase === 'sports') {
      const r = rng();
      if (r < 0.34) spot = this._freeSpot(c.spots.court, npc);
      else if (r < 0.62) spot = this._freeSpot(c.spots.pitch, npc);
      else if (r < 0.78) spot = this._freeSpot(c.spots.bleacher, npc);
      else spot = this._freeSpot(c.spots.library, npc);
      if (!spot) spot = this._freeSpot(c.spots.bench, npc);
    } else if (phase === 'dismissal') {
      const r = rng();
      if (r < 0.36) spot = this._freeSpot(c.spots.busQueue, npc, { x: 10, z: 55 });
      else if (r < 0.5) spot = this._freeSpot(c.spots.carPark, npc);
      else {
        // walk out of the gate
        const gateNode = c.nav.nearest(0, 86);
        const start = c.nav.nearest(npc.rig.group.position.x, npc.rig.group.position.z);
        const path = start && gateNode ? c.nav.findPath(start.id, gateNode.id) : null;
        if (path) {
          npc.pathPoints = c.nav.pointsForPath(path);
          npc.pathIndex = 0;
          npc.state = 'walk';
          npc.speed = 1.1 + rng() * 0.5;
          npc.exitWalk = true;
          npc.rig.group.visible = true;
          return;
        }
      }
    }

    if (!spot) {
      // Find a bench or a patch of grass so nobody freezes in a doorway.
      spot = this._freeSpot(c.spots.bench, npc) || this._freeSpot(c.spots.canopy, npc);
    }
    if (!spot) { this._hide(npc); return; }

    if (instant) {
      this._take(npc, spot);
      npc.rig.group.position.set(spot.x, 0, spot.z);
      npc.rig.group.rotation.y = spot.facing ?? 0;
      npc.rig.group.visible = true;
      if (spot.kind.includes('Seats')) {
        npc.state = 'sit';
        npc.rig.sit();
      } else {
        npc.state = 'idle';
        npc.wait = 4 + rng() * 12;
      }
      npc.exitWalk = false;
    } else {
      npc.wait = npc.delay;
      npc.state = 'wait';
      this._take(npc, spot);
      npc.pendingSpot = spot;
    }
  }

  onPhase(phaseId, progress, { instant = false } = {}) {
    this.phase = phaseId;
    this.rng = makeRng(this.seed + Math.floor(progress * 1000) * 13);
    for (const npc of this.npcs) {
      if (!npc.active) continue;
      if (npc.spot) { npc.spot.occupant = null; npc.spot = null; }
      npc.pendingSpot = null;
      npc.boarded = false;
      npc.exitWalk = false;
      npc.rig.stand();
      npc.wait = npc.delay + this.rng() * 2;
      npc.state = 'wait';
    }
    // Assign intents once everyone's waiting; instant jumps place them directly.
    for (const npc of this.npcs) {
      if (!npc.active) continue;
      this._assignIntent(npc, phaseId, progress, instant);
    }
  }

  setRaining(raining) {
    if (raining === this.raining) return;
    this.raining = raining;
    if (!raining) return;
    // Anyone out in the open hurries for cover.
    for (const npc of this.npcs) {
      if (!npc.active) continue;
      if (npc.state === 'sit' && npc.spot && (npc.spot.kind === 'court' || npc.spot.kind === 'pitch' || npc.spot.kind === 'bleacher')) {
        if (npc.spot) npc.spot.occupant = null;
        npc.spot = null;
        npc.rig.stand();
        const cover = this._freeSpot(this.campus.spots.canopy, npc) || this._freeSpot(this.campus.spots.cafeteriaSeats, npc);
        if (cover) this._walkTo(npc, cover, { speed: 2.3 });
      } else if (npc.state === 'idle' && npc.spot && ['bench', 'pitch', 'court'].includes(npc.spot.kind)) {
        const cover = this._freeSpot(this.campus.spots.canopy, npc) || this._freeSpot(this.campus.spots.cafeteriaSeats, npc);
        if (cover) this._walkTo(npc, cover, { speed: 2.2 });
      }
    }
  }

  // Boarding: the bus queue moves a few people at a time.
  _updateBoarding(dt, bus) {
    if (!bus || !bus.boardingOpen) return;
    const queued = this.npcs
      .filter((n) => n.active && n.spot && n.spot.kind === 'busQueue' && n.state === 'idle' && !n.boarded)
      .sort((a, b) => (a.spot.order ?? 0) - (b.spot.order ?? 0));
    if (!queued.length) return;
    bus.boardingTimer = (bus.boardingTimer || 0) + dt;
    if (bus.boardingTimer > 0.85) {
      bus.boardingTimer = 0;
      const npc = queued[0];
      npc.state = 'board-walk';
      npc.boardPause = 0.5;
      npc.rig.group.visible = true;
    }
  }

  update(dt, ctx) {
    const { progress, phase, raining, bus, player } = ctx;
    this.setRaining(raining);
    this._updateBoarding(dt, bus);

    for (const npc of this.npcs) {
      if (!npc.active) continue;
      const g = npc.rig.group;
      const pos = g.position;

      if (npc.state === 'hidden') continue;

      if (npc.state === 'wait') {
        npc.wait -= dt;
        if (npc.wait <= 0) {
          if (npc.pendingSpot) {
            this._walkTo(npc, npc.pendingSpot);
            npc.pendingSpot = null;
          } else if (!npc.spot) {
            npc.rig.group.visible = false;
            npc.state = 'hidden';
          }
        }
        npc.rig.update(dt, { speed: 0 });
        continue;
      }

      if (npc.state === 'walk') {
        const target = npc.pathPoints[npc.pathIndex];
        if (!target) {
          // arrived at a path end
          if (npc.exitWalk) { this._hide(npc); continue; }
          if (npc.spot) {
            if (npc.spot.kind.includes('Seats')) {
              g.position.set(npc.spot.x, 0, npc.spot.z);
              g.rotation.y = npc.spot.facing ?? 0;
              npc.rig.sit();
              npc.state = 'sit';
            } else {
              g.position.set(npc.spot.x, 0, npc.spot.z);
              g.rotation.y = npc.spot.facing ?? 0;
              npc.state = 'idle';
              npc.wait = 3 + this.rng() * 10;
            }
          } else {
            npc.state = 'idle';
          }
          continue;
        }
        const dx = target.x - pos.x;
        const dz = target.z - pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.22) {
          npc.pathIndex++;
          continue;
        }
        const step = Math.min(dist, npc.speed * dt);
        pos.x += (dx / dist) * step;
        pos.z += (dz / dist) * step;
        npc.targetRot = Math.atan2(dx, dz);
        let diff = npc.targetRot - g.rotation.y;
        while (diff > Math.PI) diff -= TAU;
        while (diff < -Math.PI) diff += TAU;
        g.rotation.y += diff * Math.min(1, dt * 9);
        npc.rig.update(dt, { speed: npc.speed });
        continue;
      }

      if (npc.state === 'sit') {
        npc.rig.update(dt, { speed: 0 });
        continue;
      }

      if (npc.state === 'teach') {
        npc.rig.update(dt, { speed: 0, mode: 'teach' });
        continue;
      }

      if (npc.state === 'board-walk') {
        const door = this.campus.busStop.door;
        const dx = door.x - pos.x;
        const dz = door.z - pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.35) {
          const step = Math.min(dist, 1.6 * dt);
          pos.x += (dx / dist) * step;
          pos.z += (dz / dist) * step;
          g.rotation.y = Math.atan2(dx, dz);
          npc.rig.update(dt, { speed: 1.5 });
        } else {
          npc.boardPause -= dt;
          g.rotation.y = -Math.PI / 2;
          npc.rig.update(dt, { speed: 0 });
          if (npc.boardPause <= 0) {
            npc.boarded = true;
            this.boarded++;
            this._hide(npc);
            if (bus) bus.boardedCount = (bus.boardedCount || 0) + 1;
          }
        }
        continue;
      }

      if (npc.state === 'idle') {
        npc.rig.update(dt, { speed: 0 });
        npc.wait -= dt;
        if (npc.wait <= 0 && this.phase === 'lunch' && !this.raining) {
          // drift to a new courtyard spot now and then
          npc.wait = 8 + this.rng() * 14;
          if (this.rng() < 0.35) {
            if (npc.spot) npc.spot.occupant = null;
            npc.spot = null;
            const s = this._freeSpot(this.campus.spots.bench, npc) || this._freeSpot(this.campus.spots.canopy, npc);
            if (s) this._walkTo(npc, s);
          }
        }
        continue;
      }
    }

    // lecture subtitle cycling
    if (phase === 'lectures') {
      this.lectureTimer -= dt;
      if (this.lectureTimer <= 0) {
        this.lectureTimer = 13;
        this.lectureIndex = (this.lectureIndex + 1) % this.lectureLines.length;
      }
    }
  }

  currentLectureLine() {
    return this.lectureLines[this.lectureIndex];
  }

  countVisible() {
    return this.npcs.filter((n) => n.active && n.rig.group.visible).length;
  }
}
