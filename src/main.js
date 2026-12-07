// CAMPUS ALIVE - entry point and the eight-minute school day.

import * as THREE from 'three';
import { createMaterials } from './materials.js';
import { buildCampus } from './world.js';
import { Player } from './player.js';
import { Population } from './characters.js';
import { VehicleSystem } from './vehicles.js';
import { Weather } from './weather.js';
import { CampusAudio } from './audio.js';
import { UI } from './ui.js';
import { DAY_LENGTH, PHASES, phaseFor, schoolMinutes, rainAmount, isRaining } from './schedule.js';
import { clamp, smoothstep } from './utils.js';

const TAU = Math.PI * 2;

class Game {
  constructor() {
    this.canvas = document.getElementById('scene');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 500);
    this.camera.position.set(0, 3, 84);

    this.quality = (window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 720) ? 'low' : 'high';
    this.renderer.setPixelRatio(this.quality === 'high' ? Math.min(window.devicePixelRatio, 1.75) : 1);
    this.renderer.setSize(window.innerWidth, window.innerHeight);

    this.progress = 0;
    this.paused = false;
    this.lastPhase = 'arrival';
    this.wasRaining = false;
    this.mapTimer = 0;
    this.dayBell = 0;
    this.clock = new THREE.Clock();

    this.resize = this.resize.bind(this);
    window.addEventListener('resize', this.resize);
    this._bindKeys();
  }

  async init() {
    this.materials = createMaterials();
    this.campus = await buildCampus(this.scene, this.materials, this.quality);
    this.audio = new CampusAudio();

    this.ui = new UI({
      onAction: (action) => this.handleAction(action),
      onPhase: (id) => this.jumpToPhase(id),
    });
    this.ui.init(this.campus);
    this.ui.setQuality(this.quality);

    this.vehicles = new VehicleSystem(this.scene, this.campus, this.quality);
    this.population = new Population(this.scene, this.campus, this.quality);

    this.player = new Player(this.scene, this.camera, this.renderer.domElement, this.campus, this.vehicles, this.ui, {
      onFootstep: (surface) => this.audio.footstep(surface),
      onShoot: () => this.audio.whistle(),
      onScore: () => this.audio.score(),
      onModeChange: () => this.ui.setPrompt(null, null),
    });
    this.ui.bindInteract(() => this.player.interact());
    this.ui.bindShoot(() => this.player.shoot());

    this.vehicles.onRideEnd = (reason) => this.player.handleRideEnd(reason);

    this.weather = new Weather(this.scene, this.renderer, this.materials, this.campus, this.quality);
    this.weather.setQuality(this.quality);

    // initial state: just before the bell, bus pulling in, people walking in
    this.population.onPhase('arrival', 0, { instant: false });
    this.vehicles.onPhase('arrival', 0, { instant: false });
    this.lastPhase = 'arrival';
    this.ui.setClock(schoolMinutes(0), phaseFor(0).label, 0);

    window.CAMPUS = this; // debugging / test hook
    return this;
  }

  _bindKeys() {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      switch (e.code) {
        case 'KeyM': this.handleAction('map'); break;
        case 'KeyH': this.handleAction('help'); break;
        case 'KeyS': this.handleAction('sound'); break;
        case 'KeyG': this.handleAction('quality'); break;
        case 'KeyV': this.handleAction('flyover'); break;
        case 'KeyP': this.handleAction('pause'); break;
        case 'Escape':
          if (this.player?.flyover.active) this.player.exitFlyover();
          else if (this.ui.mapOpen || this.ui.helpOpen) this.ui.closePanels();
          else if (this.player?.mode === 'sit') this.player.stand();
          break;
        default: break;
      }
    });
  }

  handleAction(action) {
    switch (action) {
      case 'map':
        this.ui.toggleHelp(false);
        this.ui.toggleMap();
        break;
      case 'help':
        this.ui.toggleMap(false);
        this.ui.toggleHelp();
        break;
      case 'sound': {
        const muted = this.audio.toggleMute();
        this.ui.setSound(muted);
        break;
      }
      case 'quality':
        this.setQuality(this.quality === 'high' ? 'low' : 'high');
        break;
      case 'flyover':
        this.player.toggleFlyover();
        break;
      case 'pause':
        this.paused = !this.paused;
        this.ui.setPaused(this.paused);
        break;
      case 'rideExit':
        this.player.handleRideEnd(false);
        break;
      default: break;
    }
  }

  setQuality(q) {
    this.quality = q;
    this.renderer.setPixelRatio(q === 'high' ? Math.min(window.devicePixelRatio, 1.75) : 1);
    this.ui?.setQuality(q);
    this.weather?.setQuality(q);
    this.population?.setQuality(q);
    this.vehicles?.setQuality(q);
    this.ui?.toast(q === 'high' ? 'High graphics' : 'Low graphics · lighter shadows and rain');
  }

  jumpToPhase(id) {
    const phase = PHASES.find((p) => p.id === id);
    if (!phase) return;
    this.progress = phase.start + 0.002;
    this.lastPhase = phase.id;
    this.population.onPhase(phase.id, this.progress, { instant: true });
    this.vehicles.onPhase(phase.id, this.progress, { instant: true });
    this.audio.bell();
    this.ui.toast(`${phase.label} · ${phase.blurb}`);
    this.ui.setPaused(this.paused);
    this.wasRaining = isRaining(this.progress);
  }

  restartDay() {
    this.population.reset(0, 'arrival');
    this.population.onPhase('arrival', 0, { instant: false });
    this.vehicles.onPhase('arrival', 0, { instant: false });
    this.lastPhase = 'arrival';
    this.wasRaining = false;
    this.audio.bell();
    this.ui.toast('A new school day');
  }

  resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.quality === 'high' ? Math.min(window.devicePixelRatio, 1.75) : 1);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  updateClockhands(minutes) {
    const hourA = -((minutes % 720) / 720) * TAU;
    const minA = -((minutes % 60) / 60) * TAU;
    for (const h of this.campus.clockHands) {
      h.hour.rotation.z = hourA;
      h.minute.rotation.z = minA;
    }
  }

  frame() {
    const dt = Math.min(this.clock.getDelta(), 0.05);

    if (!this.paused) {
      this.progress += dt / DAY_LENGTH;
      if (this.progress >= 1) {
        this.progress -= 1;
        this.restartDay();
      }
      const phase = phaseFor(this.progress);
      if (phase.id !== this.lastPhase) {
        this.lastPhase = phase.id;
        this.population.onPhase(phase.id, this.progress, { instant: false });
        this.vehicles.onPhase(phase.id, this.progress, { instant: false });
        this.audio.bell();
      }
    }

    const minutes = schoolMinutes(this.progress);
    const phase = phaseFor(this.progress);

    const ctx = {
      progress: this.progress,
      phase: phase.id,
      raining: this.weather ? this.weather.rain > 0.1 : false,
      player: this.player,
      population: this.population,
      bus: this.vehicles.bus,
      dt,
    };

    if (!this.paused) {
      this.vehicles.update(dt, ctx);
      this.population.update(dt, ctx);
    }
    this.player.update(dt, ctx);
    this.weather.update(dt, this.progress, this.camera);

    // audio mix
    const busSpeed = this.vehicles.bus.state === 'inbound' || this.vehicles.bus.state === 'departing' ? this.vehicles.bus.speed : 0;
    const nearCrowd = this.player.position.distanceTo(new THREE.Vector3(7, 0, 30)) < 38 ? 1 : 0.3;
    this.audio.update(dt, { rain: rainAmount(this.progress), nearCrowd, busSpeed });

    // rain / sun notices
    const rainingNow = isRaining(this.progress);
    if (rainingNow && !this.wasRaining) this.ui.toast('A brief shower rolls over campus');
    if (!rainingNow && this.wasRaining) this.ui.toast('The sun comes back out');
    this.wasRaining = rainingNow;

    // subtitles while the lecture is running
    const p = this.player.position;
    const insideLecture = p.x > -44 && p.x < -16 && p.z > -3 && p.z < 15;
    const seatedInLecture = this.player.mode === 'sit' && this.player.seatedSpot?.kind === 'lectureSeats';
    if (phase.id === 'lectures' && (insideLecture || seatedInLecture)) {
      const line = this.population.currentLectureLine();
      this.ui.setSubtitle(line.who, line.text);
    } else {
      this.ui.setSubtitle(null);
    }

    this.updateClockhands(minutes);
    this.ui.setClock(minutes, phase.label, this.progress);

    if (this.ui.mapOpen) {
      this.mapTimer += dt;
      if (this.mapTimer > 0.12) {
        this.mapTimer = 0;
        this.ui.drawMap({ x: this.player.position.x, z: this.player.position.z, heading: this.player.character.group.rotation.y });
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  start() {
    this.renderer.setAnimationLoop(() => this.frame());
  }

  // ---------------------------------------------------------------- debug API
  debug = {
    setProgress: (p) => {
      const prev = this.progress;
      this.progress = clamp(p, 0, 0.9999);
      const phase = phaseFor(this.progress);
      if (phase.id !== this.lastPhase) {
        this.lastPhase = phase.id;
        this.population.onPhase(phase.id, this.progress, { instant: true });
        this.vehicles.onPhase(phase.id, this.progress, { instant: true });
      }
      return { prev, now: this.progress, phase: phase.id };
    },
    teleport: (x, z, yaw = 0, pitch = -0.15, dist = 5.5) => {
      this.player.position.set(x, 0, z);
      this.player.character.group.position.set(x, 0, z);
      this.player.yaw = yaw;
      this.player.pitch = pitch;
      this.player.distance = dist;
      this.player._placeCamera(true);
    },
    sitLecture: (i = null) => {
      const seats = this.campus.spots.lectureSeats;
      const seat = i == null ? seats.find((s) => !s.occupant) : seats[i];
      return this.player.sit(seat);
    },
    counts: () => ({
      npcs: this.population.npcs.length,
      visibleNpcs: this.population.countVisible(),
      cars: this.vehicles.ringCars.length + this.vehicles.parkedCars.length,
      buses: 1,
      sceneChildren: this.scene.children.length,
    }),
    setQuality: (q) => this.setQuality(q),
    jump: (id) => this.jumpToPhase(id),
    THREE,
  };
}

async function boot() {
  const game = new Game();
  await game.init();
  game.start();
}

boot().catch((err) => {
  console.error(err);
  const msg = document.createElement('div');
  msg.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;background:#1d2440;color:#f7f0e3;font:16px Georgia,serif;padding:24px;text-align:center;z-index:99;';
  msg.textContent = 'The campus could not be built in this browser: ' + (err?.message || err);
  document.body.appendChild(msg);
});
