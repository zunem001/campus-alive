// Traffic: the school bus, ring-road cars and the cars waiting in the car park.
// Vehicles are created once and re-used all day; phases only reset their state,
// so restarting the day can never duplicate them.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clamp, damp, makeRng } from './utils.js';

const TAU = Math.PI * 2;

class RoadPath {
  constructor(points, closed = false) {
    this.curve = new THREE.CatmullRomCurve3(
      points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
      closed,
      'catmullrom',
      0.35
    );
    this.length = this.curve.getLength();
  }
  at(u) { return this.curve.getPointAt(clamp(u, 0, 1)); }
  tangent(u) { return this.curve.getTangentAt(clamp(u, 0, 1)); }
}

function wheel(r, width, material) {
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, width, 12), material);
  mesh.rotation.z = Math.PI / 2;
  mesh.castShadow = true;
  g.add(mesh);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.45, width + 0.02, 8), new THREE.MeshStandardMaterial({ color: 0xa9a49b, roughness: 0.4, metalness: 0.7 }));
  hub.rotation.z = Math.PI / 2;
  g.add(hub);
  return g;
}

function buildCar(color, shared) {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.35 });
  const trimMat = shared.trimMat;
  const glassMat = shared.glassMat;
  const tyreMat = shared.tyreMat;
  const lightMat = shared.lightMat;
  const tailMat = shared.tailMat;

  const body = new THREE.Mesh(new RoundedBoxGeometry(1.75, 0.52, 3.9, 3, 0.16), bodyMat);
  body.position.y = 0.62;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const bonnet = new THREE.Mesh(new RoundedBoxGeometry(1.65, 0.22, 1.1, 2, 0.08), bodyMat);
  bonnet.position.set(0, 0.9, 1.32);
  group.add(bonnet);

  const cabin = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.5, 2.0, 3, 0.16), bodyMat);
  cabin.position.set(0, 1.02, -0.18);
  cabin.castShadow = true;
  group.add(cabin);

  for (const [sx, z] of [[-1, 0.42], [1, 0.42]]) {
    const w = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.34, 0.72, 2, 0.03), glassMat);
    w.position.set(sx * 0.72, 1.04, z);
    group.add(w);
  }
  const windshield = new THREE.Mesh(new RoundedBoxGeometry(1.34, 0.36, 0.06, 2, 0.03), glassMat);
  windshield.position.set(0, 1.04, 0.84);
  windshield.rotation.x = -0.42;
  group.add(windshield);
  const rearGlass = windshield.clone();
  rearGlass.position.z = -1.2;
  rearGlass.rotation.x = 0.35;
  group.add(rearGlass);

  const bumperF = new THREE.Mesh(new RoundedBoxGeometry(1.7, 0.1, 0.16, 2, 0.03), trimMat);
  bumperF.position.set(0, 0.42, 1.92);
  group.add(bumperF);
  const bumperR = bumperF.clone();
  bumperR.position.z = -1.92;
  group.add(bumperR);

  for (const sx of [-1, 1]) {
    const head = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.12, 0.06, 2, 0.02), lightMat);
    head.position.set(sx * 0.55, 0.72, 1.94);
    group.add(head);
    const tail = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.1, 0.06, 2, 0.02), tailMat);
    tail.position.set(sx * 0.55, 0.72, -1.94);
    group.add(tail);
  }
  const roofRack = new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.05, 1.4, 2, 0.02), trimMat);
  roofRack.position.set(0, 1.3, -0.25);
  group.add(roofRack);

  const wheels = [];
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.83, 0.36, sz * 1.28);
    const w = wheel(0.35, 0.24, tyreMat);
    pivot.add(w);
    wheels.push(pivot);
    group.add(pivot);
  }
  return { group, wheels };
}

function buildBus(shared) {
  const group = new THREE.Group();
  const indigo = new THREE.MeshStandardMaterial({ color: 0x34406e, roughness: 0.55, metalness: 0.2 });
  const cream = new THREE.MeshStandardMaterial({ color: 0xead9b8, roughness: 0.6, metalness: 0.1 });
  const honey = new THREE.MeshStandardMaterial({ color: 0xd9a44f, roughness: 0.55 });
  const glass = shared.glassMat;
  const trim = shared.trimMat;
  const tyre = shared.tyreMat;

  const body = new THREE.Mesh(new RoundedBoxGeometry(2.5, 2.15, 9.2, 3, 0.3), indigo);
  body.position.y = 1.55;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);
  const skirt = new THREE.Mesh(new RoundedBoxGeometry(2.52, 0.7, 9.1, 2, 0.2), cream);
  skirt.position.y = 0.85;
  group.add(skirt);
  const roof = new THREE.Mesh(new RoundedBoxGeometry(2.42, 0.32, 9.0, 2, 0.12), cream);
  roof.position.y = 2.72;
  group.add(roof);
  const stripe = new THREE.Mesh(new RoundedBoxGeometry(2.54, 0.16, 9.0, 2, 0.04), honey);
  stripe.position.y = 1.42;
  group.add(stripe);

  // side windows
  for (let i = 0; i < 5; i++) {
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.72, 1.28, 2, 0.03), glass);
      w.position.set(sx * 1.24, 2.12, -3.4 + i * 1.62);
      group.add(w);
    }
  }
  const windscreen = new THREE.Mesh(new RoundedBoxGeometry(2.05, 0.85, 0.08, 2, 0.03), glass);
  windscreen.position.set(0, 2.15, 4.56);
  windscreen.rotation.x = -0.08;
  group.add(windscreen);
  const rear = windscreen.clone();
  rear.position.z = -4.56;
  group.add(rear);

  // door: two sliding glass panels on the east side when stopped (local -x)
  const doorGroup = new THREE.Group();
  doorGroup.position.set(-1.26, 1.55, 1.9);
  const doorL = new THREE.Mesh(new RoundedBoxGeometry(0.05, 1.5, 0.52, 2, 0.02), glass);
  const doorR = doorL.clone();
  doorL.position.z = -0.28;
  doorR.position.z = 0.28;
  doorGroup.add(doorL, doorR);
  group.add(doorGroup);

  // destination board
  const destCanvas = document.createElement('canvas');
  destCanvas.width = 256;
  destCanvas.height = 64;
  const dg = destCanvas.getContext('2d');
  dg.fillStyle = '#151a26';
  dg.fillRect(0, 0, 256, 64);
  dg.fillStyle = '#ffcf7a';
  dg.font = '600 30px monospace';
  dg.textAlign = 'center';
  dg.fillText('NORTHWOOD 8', 128, 42);
  const destTex = new THREE.CanvasTexture(destCanvas);
  destTex.colorSpace = THREE.SRGBColorSpace;
  const dest = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.35), new THREE.MeshBasicMaterial({ map: destTex }));
  dest.position.set(0, 2.55, 4.61);
  group.add(dest);

  // lights, bumpers
  for (const sx of [-1, 1]) {
    const head = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.18, 0.08, 2, 0.02), shared.lightMat);
    head.position.set(sx * 0.75, 0.9, 4.62);
    group.add(head);
    const tail = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.16, 0.08, 2, 0.02), shared.tailMat);
    tail.position.set(sx * 0.75, 0.9, -4.62);
    group.add(tail);
  }
  const bumper = new THREE.Mesh(new RoundedBoxGeometry(2.4, 0.22, 0.2, 2, 0.04), trim);
  bumper.position.set(0, 0.58, 4.6);
  group.add(bumper);
  const bumperR = bumper.clone();
  bumperR.position.z = -4.6;
  group.add(bumperR);

  const wheels = [];
  for (const [sx, sz] of [[-1, 3.0], [1, 3.0], [-1, -2.8], [1, -2.8]]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 1.12, 0.48, sz);
    pivot.add(wheel(0.48, 0.32, tyre));
    wheels.push(pivot);
    group.add(pivot);
  }
  group.traverse((o) => { if (o.isMesh && o.material !== glass) o.castShadow = true; });
  return { group, wheels, doorGroup, doorL, doorR };
}

export class VehicleSystem {
  constructor(scene, campus, quality = 'high', opts = {}) {
    this.scene = scene;
    this.campus = campus;
    this.quality = quality;
    this.rng = makeRng(4242);
    this.onRideEnd = opts.onRideEnd || null;

    const shared = {
      trimMat: new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.5, metalness: 0.6 }),
      glassMat: new THREE.MeshStandardMaterial({ color: 0x2c3a4e, roughness: 0.12, metalness: 0.65, transparent: true, opacity: 0.86 }),
      tyreMat: new THREE.MeshStandardMaterial({ color: 0x1c1d20, roughness: 0.9 }),
      lightMat: new THREE.MeshStandardMaterial({ color: 0xfff2cf, emissive: 0xffd27a, emissiveIntensity: 2.2 }),
      tailMat: new THREE.MeshStandardMaterial({ color: 0x9b2c22, emissive: 0x8a1d12, emissiveIntensity: 1.2 }),
    };
    this.shared = shared;

    this.paths = {
      busIn: new RoadPath([[0, 96], [0, 80], [0, 68], [0.5, 61], [1.8, 58], [1.8, 55.6]]),
      busOut: new RoadPath([[1.8, 55.6], [1.8, 60], [0.2, 69], [0, 82], [0, 96]]),
      ring: new RoadPath([[58, 50], [58, 40], [58, -30], [48, -38], [0, -38], [-48, -38], [-58, -30], [-58, 40], [-58, 50], [-48, 50], [0, 50], [48, 50]], true),
      parkOut: null,
    };
    // u of the ring crossing (courtyard zebra)
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < 800; i++) {
      const p = this.paths.ring.at(i / 800);
      const d = (p.x - 5) ** 2 + (p.z - 51.5) ** 2;
      if (d < bestD) { bestD = d; best = i / 800; }
    }
    this.ringCrossU = best;

    // bus
    const busModel = buildBus(shared);
    scene.add(busModel.group);
    this.bus = {
      ...busModel,
      state: 'inbound',
      u: 0.55,
      speed: 0,
      boardingOpen: false,
      boardedCount: 0,
      boardingTimer: 0,
      doorOpen: 0,
      riding: false,
      maxSpeed: 7.5,
    };

    // ring cars
    this.ringCars = [];
    const colors = [0xb45d3f, 0x34406e, 0xd9a44f, 0x5f7a58];
    for (let i = 0; i < 3; i++) {
      const car = buildCar(colors[i], shared);
      scene.add(car.group);
      this.ringCars.push({ ...car, u: (i / 3 + 0.05) % 1, speed: 5.5, maxSpeed: 5.5 });
    }

    // parked cars (created once, re-used)
    this.parkedCars = [];
    const parkColors = [0xd9a44f, 0x8a4a5a];
    const spots = campus.carPark.spots;
    for (let i = 0; i < 2; i++) {
      const car = buildCar(parkColors[i], shared);
      scene.add(car.group);
      const spot = spots[i + 1] || spots[0];
      this.parkedCars.push({
        ...car, spot, state: 'parked', path: null, u: 0, speed: 0,
        home: new THREE.Vector3(spot.x, 0, spot.z),
        leavingAt: 0.855 + i * 0.03,
        visible: true,
      });
      car.group.position.set(spot.x, 0, spot.z);
      car.group.rotation.y = Math.PI;
    }

    this.placeBus(1);
    this.bus.group.visible = false;
    for (const c of this.parkedCars) c.group.visible = false;
    this.setQuality(quality);
  }

  setQuality(q) {
    this.quality = q;
    this.bus.group.traverse((o) => { if (o.isMesh) o.castShadow = q === 'high'; });
  }

  placeBus(u) {
    const p = this.paths.busIn.at(u);
    const t = this.paths.busIn.tangent(u);
    this.bus.group.position.set(p.x, 0, p.z);
    this.bus.group.rotation.y = Math.atan2(t.x, t.z);
  }

  busDoorPosition() {
    return this.campus.busStop.door.clone();
  }

  // Called whenever the day jumps or loops. Never creates new objects.
  onPhase(phaseId, progress, { instant = false } = {}) {
    const bus = this.bus;
    bus.boardingOpen = false;
    bus.boardedCount = 0;
    bus.boardingTimer = 0;
    bus.riding = false;
    bus.doorOpen = 0;
    if (this.onRideEnd) this.onRideEnd(false);

    if (phaseId === 'arrival' && progress < 0.02) {
      bus.state = 'inbound';
      bus.u = 0.5;
      bus.group.visible = true;
      this.placeBus(bus.u);
    } else {
      bus.state = 'atBay';
      bus.u = 1;
      bus.group.visible = true;
      this.placeBus(1);
    }

    for (const c of this.parkedCars) {
      c.state = 'parked';
      c.u = 0;
      c.speed = 0;
      c.group.visible = true;
      c.group.position.copy(c.home);
      c.group.rotation.y = Math.PI;
    }
    if (phaseId === 'arrival') {
      this.ringCars.forEach((c, i) => { c.u = (i / 3 + 0.1) % 1; c.speed = c.maxSpeed; });
    }
  }

  startRide() {
    this.bus.riding = true;
    return true;
  }

  endRide() {
    this.bus.riding = false;
  }

  update(dt, ctx) {
    const { progress, phase, player, population } = ctx;
    const bus = this.bus;

    // --- bus movement
    if (bus.state === 'inbound') {
      bus.speed = damp(bus.speed, 5.2, 2, dt);
      bus.u += (bus.speed * dt) / this.paths.busIn.length;
      if (bus.u >= 1) { bus.u = 1; bus.state = 'atBay'; bus.speed = 0; }
      this.placeBus(bus.u);
    } else if (bus.state === 'atBay') {
      this.placeBus(1);
    } else if (bus.state === 'departing') {
      bus.speed = damp(bus.speed, 6.5, 1.5, dt);
      bus.u += (bus.speed * dt) / this.paths.busOut.length;
      const u = clamp(bus.u, 0, 1);
      const p = this.paths.busOut.at(u);
      const t = this.paths.busOut.tangent(u);
      bus.group.position.set(p.x, 0, p.z);
      bus.group.rotation.y = Math.atan2(t.x, t.z);
      if (bus.u >= 1) {
        bus.u = 0;
        bus.state = 'outside';
        bus.group.visible = false;
        if (bus.riding) {
          bus.riding = false;
          if (this.onRideEnd) this.onRideEnd(true);
        }
      }
    }

    // --- boarding window during dismissal
    if (phase === 'dismissal' && bus.state === 'atBay') {
      if (!bus.boardingOpen && progress >= 0.828) {
        bus.boardingOpen = true;
        bus.boardedCount = 0;
      }
      if (bus.boardingOpen && progress >= 0.908) {
        bus.boardingOpen = false;
        bus.state = 'departing';
        bus.u = 0;
        bus.speed = 0;
      }
    }
    // door animation
    const doorTarget = bus.boardingOpen ? 1 : 0;
    bus.doorOpen = damp(bus.doorOpen, doorTarget, 3, dt);
    if (bus.doorL) {
      bus.doorL.position.z = -0.28 - bus.doorOpen * 0.45;
      bus.doorR.position.z = 0.28 + bus.doorOpen * 0.45;
    }
    bus.wheels.forEach((w) => { w.rotation.x -= bus.speed * dt / 0.48; });

    // --- ring cars
    for (const car of this.ringCars) {
      const u = car.u;
      const pos = this.paths.ring.at(u);
      const tan = this.paths.ring.tangent(u);
      const right = new THREE.Vector3(-tan.z, 0, tan.x).multiplyScalar(1.75);
      car.group.position.set(pos.x + right.x, 0, pos.z + right.z);
      car.group.rotation.y = Math.atan2(tan.x, tan.z);
      // yield at the courtyard crossing
      const du = (this.ringCrossU - u + 1) % 1;
      const approaching = du > 0.004 && du < 0.035;
      let target = car.maxSpeed;
      if (approaching && this.pedestrianNear(ctx, this.campus.crossings[1])) target = 0;
      car.speed = damp(car.speed, target, target === 0 ? 5 : 1.2, dt);
      car.u = (u + (car.speed * dt) / this.paths.ring.length) % 1;
      for (const w of car.wheels) w.rotation.x -= car.speed * dt / 0.35;
    }

    // --- parked cars leaving at dismissal
    for (const car of this.parkedCars) {
      if (car.state === 'parked') {
        if (phase === 'dismissal' && progress >= car.leavingAt && !car.path) {
          const start = car.home;
          car.path = new RoadPath([
            [start.x, start.z],
            [start.x, 57],
            [start.x + 8, 57],
            [-4, 58],
            [0, 63],
            [0, 74],
            [0, 96],
          ]);
          car.state = 'leaving';
          car.u = 0;
          car.speed = 0;
        } else if (phase !== 'dismissal' && !car.group.visible) {
          car.group.visible = true;
          car.group.position.copy(car.home);
          car.group.rotation.y = Math.PI;
        }
      }
      if (car.state === 'leaving' && car.path) {
        let target = 5.2;
        const ahead = car.path.at(clamp(car.u + 0.02, 0, 1));
        if (ahead.z > 53 && ahead.z < 60 && this.pedestrianNear(ctx, this.campus.crossings[0])) target = 0;
        car.speed = damp(car.speed, target, target === 0 ? 6 : 1.4, dt);
        car.u += (car.speed * dt) / car.path.length;
        const p = car.path.at(clamp(car.u, 0, 1));
        const t = car.path.tangent(clamp(car.u, 0, 1));
        car.group.position.set(p.x, 0, p.z);
        car.group.rotation.y = Math.atan2(t.x, t.z);
        for (const w of car.wheels) w.rotation.x -= car.speed * dt / 0.35;
        if (car.u >= 1) {
          car.state = 'gone';
          car.group.visible = false;
          car.path = null;
        }
      }
    }

    // ride with the bus
    if (bus.riding) {
      // handled by the player camera, which reads bus.group
    }
  }

  pedestrianNear(ctx, zone) {
    if (!zone) return false;
    const inZone = (x, z) => x > zone.minX - 0.6 && x < zone.maxX + 0.6 && z > zone.minZ - 0.6 && z < zone.maxZ + 0.6;
    if (ctx.player && !ctx.player.hidden && inZone(ctx.player.position.x, ctx.player.position.z)) return true;
    if (ctx.population) {
      for (const npc of ctx.population.npcs) {
        if (!npc.active || !npc.rig.group.visible) continue;
        const p = npc.rig.group.position;
        if (inZone(p.x, p.z)) return true;
      }
    }
    return false;
  }

  getColliders() {
    const out = [];
    const bus = this.bus;
    if (bus.group.visible) {
      const p = bus.group.position;
      out.push({ minX: p.x - 1.6, maxX: p.x + 1.6, minZ: p.z - 4.8, maxZ: p.z + 4.8, minY: 0, maxY: 3.2 });
    }
    for (const c of this.parkedCars) {
      if (!c.group.visible) continue;
      const p = c.group.position;
      out.push({ minX: p.x - 1.1, maxX: p.x + 1.1, minZ: p.z - 2.2, maxZ: p.z + 2.2, minY: 0, maxY: 1.5 });
    }
    for (const c of this.ringCars) {
      const p = c.group.position;
      out.push({ minX: p.x - 1.1, maxX: p.x + 1.1, minZ: p.z - 2.2, maxZ: p.z + 2.2, minY: 0, maxY: 1.5 });
    }
    return out;
  }
}
