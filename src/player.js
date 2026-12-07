// The player: third-person wanderer, lecture-seat sitter, bus passenger,
// basketball shooter and optional flyover camera.

import * as THREE from 'three';
import { CharacterRig } from './characters.js';
import { clamp, damp, segmentBoxT } from './utils.js';

const PI = Math.PI;
const UP = new THREE.Vector3(0, 1, 0);

export class Player {
  constructor(scene, camera, domElement, campus, vehicles, ui, opts = {}) {
    this.scene = scene;
    this.camera = camera;
    this.dom = domElement;
    this.campus = campus;
    this.vehicles = vehicles;
    this.ui = ui;
    this.onFootstep = opts.onFootstep || null;
    this.onShoot = opts.onShoot || null;
    this.onScore = opts.onScore || null;
    this.onModeChange = opts.onModeChange || null;

    this.character = new CharacterRig({
      seed: 777,
      role: 'student',
      height: 1.02,
      palette: { shirt: 0x34406e, pack: 0xb45d3f, pants: 0x2b3245, hair: 0x3d2a1d, skin: 0xe7b78f },
    });
    this.character.group.name = 'Player';
    scene.add(this.character.group);

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.5, 16),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false })
    );
    shadow.rotation.x = -PI / 2;
    shadow.position.y = 0.02;
    this.character.group.add(shadow);

    this.position = new THREE.Vector3(0, 0, 88);
    this.character.group.position.copy(this.position);
    this.character.group.rotation.y = PI;

    this.yaw = 0;
    this.pitch = -0.16;
    this.distance = 5.6;
    this.mode = 'walk';
    this.hidden = false;
    this.seatedSpot = null;
    this.keys = new Set();
    this.joy = { x: 0, y: 0 };
    this.lookPointer = null;
    this.joyPointer = null;
    this.stepPhase = 0;
    this.shootAnim = 0;
    this.flyover = { active: false, u: 0.0, path: this._flyPath() };
    this.rideLook = 0;
    this.nearInteract = null;
    this.promptCooldown = 0;

    // basketball
    this.ballGroup = new THREE.Group();
    const ballMat = new THREE.MeshStandardMaterial({ color: 0xc7683c, roughness: 0.75 });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 14), ballMat);
    ball.castShadow = true;
    this.ballGroup.add(ball);
    for (const rot of [[PI / 2, 0, 0], [0, 0, PI / 2]]) {
      const seam = new THREE.Mesh(new THREE.TorusGeometry(0.151, 0.008, 5, 24), new THREE.MeshStandardMaterial({ color: 0x2a1c14, roughness: 0.8 }));
      seam.rotation.set(...rot);
      this.ballGroup.add(seam);
    }
    this.ballGroup.position.set(34, 0.15, 40);
    scene.add(this.ballGroup);
    this.ballState = 'idle';
    this.ballVel = new THREE.Vector3();
    this.ballTimer = 0;
    this.scored = false;
    this.ballPrevY = 0;

    this._bindInput();
    this._placeCamera(true);
  }

  _flyPath() {
    return new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 9, 86),
      new THREE.Vector3(-22, 15, 62),
      new THREE.Vector3(-46, 19, 30),
      new THREE.Vector3(-38, 11, 4),
      new THREE.Vector3(-8, 22, -2),
      new THREE.Vector3(18, 13, -22),
      new THREE.Vector3(46, 16, -6),
      new THREE.Vector3(44, 11, 32),
      new THREE.Vector3(14, 14, 52),
      new THREE.Vector3(0, 8, 68),
    ], true, 'catmullrom', 0.35);
  }

  _bindInput() {
    this._onKeyDown = (e) => {
      const code = e.code;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(code)) {
        if (this.flyover.active) this.exitFlyover();
      }
      this.keys.add(code);
      if (e.repeat) return;
      if (code === 'KeyE') this.interact();
      if (code === 'KeyF') this.shoot();
    };
    this._onKeyUp = (e) => this.keys.delete(e.code);
    this._onBlur = () => this.keys.clear();
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);

    this.dom.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' && this.lookPointer !== null) return;
      this.lookPointer = e.pointerId;
      this.lookStart = { x: e.clientX, y: e.clientY };
      this.dom.setPointerCapture?.(e.pointerId);
    });
    this.dom.addEventListener('pointermove', (e) => {
      if (this.lookPointer !== e.pointerId) return;
      const dx = e.clientX - this.lookStart.x;
      const dy = e.clientY - this.lookStart.y;
      this.lookStart = { x: e.clientX, y: e.clientY };
      this._look(dx, dy);
    });
    const endLook = (e) => { if (this.lookPointer === e.pointerId) this.lookPointer = null; };
    this.dom.addEventListener('pointerup', endLook);
    this.dom.addEventListener('pointercancel', endLook);
    this.dom.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.distance = clamp(this.distance + e.deltaY * 0.004, 2.2, 10);
    }, { passive: false });

    // mobile joystick
    const joy = document.getElementById('joystick');
    const stick = document.getElementById('stick');
    if (joy && stick) {
      const setStick = (dx, dy) => {
        const len = Math.hypot(dx, dy);
        const max = 34;
        const k = len > max ? max / len : 1;
        const x = dx * k;
        const y = dy * k;
        stick.style.transform = `translate(${x}px, ${y}px)`;
        this.joy.x = x / max;
        this.joy.y = y / max;
      };
      const reset = () => {
        stick.style.transform = 'translate(0,0)';
        this.joy.x = 0; this.joy.y = 0;
        this.joyPointer = null;
      };
      joy.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.joyPointer = e.pointerId;
        joy.setPointerCapture(e.pointerId);
        const rect = joy.getBoundingClientRect();
        this.joyCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        setStick(e.clientX - this.joyCenter.x, e.clientY - this.joyCenter.y);
      });
      joy.addEventListener('pointermove', (e) => {
        if (this.joyPointer !== e.pointerId) return;
        setStick(e.clientX - this.joyCenter.x, e.clientY - this.joyCenter.y);
      });
      joy.addEventListener('pointerup', reset);
      joy.addEventListener('pointercancel', reset);
    }
  }

  _look(dx, dy) {
    if (this.mode === 'ride') {
      this.rideLook = clamp(this.rideLook - dx * 0.004, -1.1, 1.1);
      return;
    }
    this.yaw -= dx * 0.0055;
    this.pitch = clamp(this.pitch - dy * 0.0045, -1.05, 0.4);
  }

  forward() {
    return new THREE.Vector3(Math.sin(this.character.group.rotation.y), 0, Math.cos(this.character.group.rotation.y));
  }

  _collide(dx, dz) {
    const r = 0.36;
    const colliders = this.campus.colliders.concat(this.vehicles.getColliders());
    const pos = this.position;
    if (dx !== 0) {
      pos.x += dx;
      for (const c of colliders) {
        if (c.maxY <= 0.05 || c.minY > 1.7) continue;
        if (pos.x + r > c.minX && pos.x - r < c.maxX && pos.z + r > c.minZ && pos.z - r < c.maxZ) {
          if (dx > 0) pos.x = c.minX - r;
          else pos.x = c.maxX + r;
        }
      }
    }
    if (dz !== 0) {
      pos.z += dz;
      for (const c of colliders) {
        if (c.maxY <= 0.05 || c.minY > 1.7) continue;
        if (pos.x + r > c.minX && pos.x - r < c.maxX && pos.z + r > c.minZ && pos.z - r < c.maxZ) {
          if (dz > 0) pos.z = c.minZ - r;
          else pos.z = c.maxZ + r;
        }
      }
    }
    pos.x = clamp(pos.x, -99, 99);
    pos.z = clamp(pos.z, -99, 99);
  }

  update(dt, ctx) {
    if (this.mode === 'ride') {
      this._updateRide(dt);
      return;
    }
    if (this.flyover.active) {
      this._updateFlyover(dt);
      return;
    }
    if (this.mode === 'sit') {
      this._updateSit(dt);
      this._updateBall(dt);
      return;
    }

    // ---- walking
    const f = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const move = new THREE.Vector3();
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) move.add(f);
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) move.sub(f);
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) move.add(right);
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) move.sub(right);
    move.addScaledVector(f, -this.joy.y);
    move.addScaledVector(right, this.joy.x);
    const mag = Math.min(1, move.length());
    if (mag > 0.03) {
      move.normalize();
      const jog = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      const speed = (jog ? 4.6 : 2.2) * mag;
      this._collide(move.x * speed * dt, move.z * speed * dt);
      const target = Math.atan2(move.x, move.z);
      let diff = target - this.character.group.rotation.y;
      while (diff > PI) diff -= PI * 2;
      while (diff < -PI) diff += PI * 2;
      this.character.group.rotation.y += diff * Math.min(1, dt * 10);
      this.character.update(dt, { speed });
      this.stepPhase += speed * dt;
      if (this.stepPhase > (jog ? 2.2 : 1.6)) {
        this.stepPhase = 0;
        this.onFootstep?.(this._surface());
        this._lastSpeed = speed;
      }
    } else {
      this.character.update(dt, { speed: 0 });
      this.stepPhase = 1.0;
    }

    if (this.shootAnim > 0) {
      this.shootAnim -= dt;
      this.character.armR.rotation.x = -2.3;
      this.character.armL.rotation.x = -1.9;
      this.character.armR.rotation.z = -0.2;
    }

    this.position.y = 0;
    this.character.group.position.copy(this.position);
    this._placeCamera(false, dt);
    this._updatePrompt();
    this._updateBall(dt);
  }

  _surface() {
    const p = this.position;
    if (p.x > -44 && p.x < -16 && p.z > -3 && p.z < 15) return 'wood';
    if (p.x > 24 && p.x < 44 && p.z > 6 && p.z < 22) return 'wood';
    return 'stone';
  }

  _placeCamera(instant = false, dt = 0.016) {
    const head = this.position.clone().add(new THREE.Vector3(0, 1.5, 0));
    const offset = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      -Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch)
    ).multiplyScalar(this.distance);
    const desired = head.clone().add(offset);
    const dir = desired.clone().sub(head);
    const len = dir.length();
    let t = 1;
    for (const c of this.campus.colliders) {
      if (c.maxY < head.y - 0.4) continue;
      const min = { x: c.minX, y: c.minY, z: c.minZ };
      const max = { x: c.maxX, y: c.maxY, z: c.maxZ };
      const hit = segmentBoxT(head, dir, min, max, 1);
      if (hit < t) t = hit;
    }
    if (t < 1) {
      desired.copy(head).addScaledVector(dir, Math.max(0.16, t - 0.05));
    }
    desired.y = Math.max(desired.y, 0.55);
    if (instant) this.camera.position.copy(desired);
    else this.camera.position.lerp(desired, 1 - Math.exp(-14 * dt));
    this.camera.lookAt(head.x, head.y + 0.03, head.z);
  }

  _updatePrompt() {
    let best = null;
    const pos = this.position;
    const consider = (d, key, text, action, spot = null) => {
      if (!best || d < best.d) best = { d, key, text, action, spot };
    };

    if (this.vehicles.bus.boardingOpen) {
      const door = this.vehicles.busDoorPosition();
      const d = Math.hypot(pos.x - door.x, pos.z - door.z);
      if (d < 3.4) consider(d, 'E', 'Board the 8:10 home', 'board');
    }

    const seatLists = [
      ['lectureSeats', 'Sit in the lecture'],
      ['cafeteriaSeats', 'Sit at the table'],
      ['bench', 'Sit on the bench'],
    ];
    for (const [kind, text] of seatLists) {
      for (const s of this.campus.spots[kind]) {
        if (s.occupant) continue;
        const d = Math.hypot(pos.x - s.x, pos.z - s.z);
        if (d < 1.7) consider(d + 0.2, 'E', text, 'sit', s);
      }
    }

    if (this.ballState === 'idle') {
      const d = Math.hypot(pos.x - 34, pos.z - 40);
      if (d < 15) consider(d + 1, 'F', 'Shoot a basket', 'shoot');
    }

    this.nearInteract = best;
    this.ui.setPrompt(best?.key ?? null, best?.text ?? null);
  }

  interact() {
    if (this.mode === 'sit') { this.stand(); return; }
    if (this.mode === 'ride') return;
    const it = this.nearInteract;
    if (!it) return;
    if (it.action === 'board') this.boardBus();
    else if (it.action === 'sit') this.sit(it.spot);
    else if (it.action === 'shoot') this.shoot();
  }

  sit(spot) {
    if (!spot || spot.occupant) return false;
    spot.occupant = 'player';
    this.seatedSpot = spot;
    this.mode = 'sit';
    this.character.sit();
    this.position.set(spot.x, 0, spot.z);
    this.character.group.position.copy(this.position);
    this.character.group.rotation.y = spot.facing ?? 0;
    this.yaw = (spot.facing ?? 0) + PI;
    this.pitch = -0.02;
    this.ui.setPrompt('E', 'Stand up');
    this.ui.toast(spot.kind === 'lectureSeats' ? 'You find a seat in the lecture' : 'You sit down');
    this.onModeChange?.('sit');
    return true;
  }

  stand() {
    if (this.seatedSpot) {
      this.seatedSpot.occupant = null;
      this.seatedSpot = null;
    }
    this.mode = 'walk';
    this.character.stand();
    const f = this.forward();
    this.position.x += f.x * 0.55;
    this.position.z += f.z * 0.55;
    this.character.group.position.copy(this.position);
    this.yaw = this.character.group.rotation.y + PI;
    this.ui.setPrompt(null, null);
    this.onModeChange?.('walk');
  }

  _updateSit(dt) {
    this.character.group.position.copy(this.position);
    this.character.update(dt, { speed: 0 });
    const eye = this.position.clone().add(new THREE.Vector3(0, 1.44, 0));
    const look = new THREE.Vector3(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch)
    );
    const target = eye.clone().add(look.multiplyScalar(4));
    this.camera.position.lerp(eye.clone().add(new THREE.Vector3(0, 0, 0)), 1 - Math.exp(-10 * dt));
    this.camera.lookAt(target);
    this.ui.setPrompt('E', 'Stand up');
  }

  boardBus() {
    if (!this.vehicles.bus.boardingOpen || this.mode === 'ride') return false;
    this.mode = 'ride';
    this.hidden = true;
    this.character.group.visible = false;
    this.vehicles.startRide();
    this.ui.setRide(true);
    this.ui.setPrompt(null, null);
    this.ui.toast('You board the 8:10 home');
    this.onModeChange?.('ride');
    return true;
  }

  handleRideEnd(reason) {
    if (this.mode !== 'ride') return;
    this.mode = 'walk';
    this.hidden = false;
    this.character.group.visible = true;
    this.vehicles.endRide();
    this.ui.setRide(false);
    this.position.set(0, 0, 46);
    this.character.group.position.copy(this.position);
    this.character.group.rotation.y = 0;
    this.yaw = PI;
    this.rideLook = 0;
    this._placeCamera(true);
    this.ui.toast(reason === true ? 'The bus drops you back at the gate' : 'You step off the bus');
    this.onModeChange?.('walk');
  }

  _updateRide(dt) {
    const bus = this.vehicles.bus;
    const p = bus.group.position;
    const ry = bus.group.rotation.y;
    const local = new THREE.Vector3(0.4, 2.1, 2.4);
    local.applyAxisAngle(UP, ry);
    const target = p.clone().add(local);
    this.camera.position.lerp(target, 1 - Math.exp(-8 * dt));
    const lookLocal = new THREE.Vector3(Math.sin(this.rideLook) * 8, 0.9, 12).applyAxisAngle(UP, ry);
    this.camera.lookAt(p.x + lookLocal.x, 1.5, p.z + lookLocal.z);
    if (bus.group.visible === false) this.handleRideEnd(true);
  }

  toggleFlyover() {
    if (this.flyover.active) this.exitFlyover();
    else this.enterFlyover();
  }

  enterFlyover() {
    if (this.mode === 'sit') this.stand();
    if (this.mode === 'ride') return;
    this.flyover.active = true;
    this.ui.setFlyover(true);
    this.ui.setPrompt(null, null);
    this.onModeChange?.('flyover');
  }

  exitFlyover() {
    this.flyover.active = false;
    this.ui.setFlyover(false);
    this._placeCamera(true);
    this.onModeChange?.('walk');
  }

  _updateFlyover(dt) {
    this.flyover.u = (this.flyover.u + dt * 0.0085) % 1;
    const u = this.flyover.u;
    const p = this.flyover.path.getPointAt(u);
    const ahead = this.flyover.path.getPointAt((u + 0.035) % 1);
    this.camera.position.lerp(p, 1 - Math.exp(-6 * dt));
    this.camera.lookAt(ahead.x, Math.max(2, ahead.y * 0.45), ahead.z);
    this.character.update(dt, { speed: 0 });
  }

  // ---------------------------------------------------------------- basketball
  shoot() {
    if (this.mode !== 'walk' || this.ballState === 'flying') return false;
    const near = this.campus.hoops
      .map((h) => ({ h, d: this.position.distanceTo(new THREE.Vector3(h.rim.x, 0, h.rim.z)) }))
      .sort((a, b) => a.d - b.d)[0];
    if (!near || near.d > 16) return false;
    const hoop = near.h.rim;
    const start = this.position.clone().add(new THREE.Vector3(0, 1.45, 0)).addScaledVector(this.forward(), 0.35);
    this.ballGroup.position.copy(start);
    const T = 1.02;
    const g = -9.8;
    this.ballVel.set(
      (hoop.x - start.x) / T,
      (hoop.y - start.y) / T - 0.5 * g * T,
      (hoop.z - start.z) / T
    );
    this.ballState = 'flying';
    this.ballTimer = 0;
    this.ballPrevY = start.y;
    this.scored = false;
    this.shootAnim = 0.55;
    this.onShoot?.();
    return true;
  }

  _updateBall(dt) {
    if (this.ballState === 'idle') {
      const t = performance.now() * 0.001;
      this.ballGroup.position.set(34, 0.15 + Math.abs(Math.sin(t * 2.6)) * 0.55, 40);
      this.ballGroup.rotation.x += dt * 1.4;
      return;
    }
    if (this.ballState === 'flying') {
      this.ballTimer += dt;
      this.ballVel.y += -9.8 * dt;
      const prev = this.ballGroup.position.clone();
      this.ballGroup.position.addScaledVector(this.ballVel, dt);
      this.ballGroup.rotation.x += dt * 8;
      this.ballGroup.rotation.z += dt * 5;
      const p = this.ballGroup.position;
      // score check through any rim
      if (!this.scored && this.ballVel.y < 0) {
        for (const h of this.campus.hoops) {
          const rim = h.rim;
          if (prev.y > rim.y && p.y <= rim.y) {
            const d = Math.hypot(p.x - rim.x, p.z - rim.z);
            if (d < 0.36) {
              this.scored = true;
              this.ui.toast('Swish · two points');
              this.onScore?.();
            }
          }
        }
      }
      // backboard
      for (const h of this.campus.hoops) {
        const bb = h.backboard;
        if (Math.abs(p.x - bb.x) < 0.18 && Math.abs(p.z - bb.z) < 1.1 && p.y > bb.y - 0.7 && p.y < bb.y + 0.6) {
          this.ballVel.x *= -0.45;
          p.x = bb.x + Math.sign(p.x - bb.x) * 0.2;
        }
      }
      if (p.y < 0.15) {
        p.y = 0.15;
        this.ballVel.y *= -0.48;
        this.ballVel.x *= 0.72;
        this.ballVel.z *= 0.72;
      }
      if (this.ballTimer > 4.2 || (this.ballTimer > 1.5 && this.ballVel.length() < 0.5)) {
        this.ballState = 'idle';
      }
    }
  }
}
