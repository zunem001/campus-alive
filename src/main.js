// ── CAMPUS ALIVE · main orchestrator ──
import * as THREE from 'three';
import { buildWorld } from './world.js';
import { Sky } from './sky.js';
import { NPCManager } from './npcs.js';
import { VehicleManager } from './vehicles.js';
import { Player } from './player.js';
import { AudioSys } from './audio.js';
import { UI } from './ui.js';
import { DAY, phaseAt, rainAt, LAYOUT as L } from './config.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') === '1';

// ── renderer / scene ──
const renderer = new THREE.WebGLRenderer({ antialias:true, powerPreference:'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, innerWidth/innerHeight, .1, 600);
camera.position.set(0, 5, 104);

// ── systems ──
const world = buildWorld(scene);
const sky = new Sky(scene, renderer, world);
const npcs = new NPCManager(scene, world);
const vehicles = new VehicleManager(scene, world, npcs);
const player = new Player(scene, camera, world, renderer.domElement);
player.attach(vehicles);
vehicles.playerPos = player.g.position;
player.worldBus = vehicles.bus;

const audio = new AudioSys();

let minute = 480;
let lastPhase = 'arrival';
let stepT = 0;

// ── URL time jump / screenshot presets ──
const T_PRESETS = {
  arrival: 495, lecture: 545, lunch: 725, rain: 725, golden: 933, sports: 800,
};
const SHOT_CAMS = {
  arrival: { cam:[0, 4.4, 102],   look:[0, 8, -20] },
  lecture: { cam:[-30, 3.8, -9.2], look:[-30, 2.0, -30] },
  lunch:   { cam:[8, 7, 46],      look:[-12, 1.5, 8] },
  rain:    { cam:[2, 6, 50],      look:[-8, 1.5, 12] },
  golden:  { cam:[8, 3.6, 96],   look:[-1, 2.6, 76] },
  sports:  { cam:[-20, 10, 60],   look:[-40, 1, 10] },
};
let shotPreset = null;

function applyTimeParam(){
  const raw = params.get('t');
  if (!raw) return;
  const m = T_PRESETS[raw] !== undefined ? T_PRESETS[raw] : parseInt(raw, 10);
  if (!isNaN(m)) setTime(m, true);
  if (SHOT && SHOT_CAMS[raw]) shotPreset = SHOT_CAMS[raw];
}

// ── time control ──
function setTime(m, silent){
  minute = Math.max(DAY.start, Math.min(DAY.end, m));
  npcs.busDeparted = false;
  npcs.reset(minute);
  vehicles.reset();
  lastPhase = phaseAt(minute).id;
  if (player.sitting) player.stand();
  player.rideBus = false;
  player.g.visible = true;
  if (!silent) ui.toast(`⏱ ${fmt(minute)} — ${phaseAt(minute).name}`);
}
function fmt(m){
  return `${String(Math.floor(m/60)).padStart(2,'0')}:${String(Math.floor(m%60)).padStart(2,'0')}`;
}

// ride the bus
vehicles.onBusRide = (bus)=>{
  player.g.visible = false;
};
vehicles.onBusGone = ()=>{
  npcs.busDeparted = true;
  if (player.rideBus){
    player.rideBus = false;
    player.g.visible = true;
    player.g.position.set(L.busStopOutside.x, 0, L.busStopOutside.z);
    ui.toast('You step off at the bus stop. See you tomorrow!');
  }
};

// ── UI ──
const ui = new UI({
  setTime: m=> setTime(m),
  restart: ()=>{ setTime(480); ui.toast('🔄 A brand new school day'); },
  gfx: level=>{
    sky.setGraphics(level);
    renderer.setPixelRatio(level==='high' ? Math.min(devicePixelRatio,2) : 1);
    renderer.shadowMap.enabled = level==='high';
    scene.traverse(o=>{ if(o.isMesh && o.material) o.material.needsUpdate = true; });
  },
  snd: m=> audio.setMuted(m),
  start: ()=>{
    audio.start();
    ui.toast('The morning bell is about to ring… walk in!', 3600);
  },
  move: (x,z)=> player.setJoystick(x, z),
  action: ()=> player.interact(),
  shoot: ()=> player.shoot(),
});

player.onScore = n=>{ ui.flashScore(n); audio.scoreDing(); };
player.onAction = name=>{
  if (name==='rideBus') ui.toast('Hop on — the bus leaves for home soon', 3000);
};

if (SHOT){
  for (const id of ['clockbox','topbtns','hint','intro','toast']) {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  }
}

applyTimeParam();
if (!SHOT) npcs.reset(minute);

// deterministic bus placement for screenshots: ?busat=66
const busat = params.get('busat');
if (busat !== null){
  const z = isNaN(+busat) ? 60 : +busat;
  vehicles.forceDepart(z);
  vehicles.shotLoop = z;
}

addEventListener('resize', ()=>{
  camera.aspect = innerWidth/innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ── main loop ──
const clock = new THREE.Clock();
let elapsed = 0;

function frame(){
  requestAnimationFrame(frame);
  const dt = Math.min(.05, clock.getDelta());
  elapsed += dt;

  // school-day clock: 1 game-minute per real second
  if (!SHOT || params.get('freeze')!=='1'){
    minute = Math.min(DAY.end, minute + dt);
  }

  const phase = phaseAt(minute).id;
  if (phase !== lastPhase){
    lastPhase = phase;
    if (phase==='lecture') audio.bell();
    if (phase==='dismissal') audio.bell();
    if (!SHOT) ui.toast(`🔔 ${phaseName(phase)}`, 2400);
  }

  const rain = rainAt(minute);
  sky.update(dt, minute, elapsed);
  npcs.update(dt, minute, rain);
  vehicles.playerPos = player.g.position;
  vehicles.update(dt, minute);

  // player + camera
  if (player.rideBus){
    // cinematic chase behind the bus
    const b = vehicles.bus;
    const fy = b.rotation.y;
    const cx = b.position.x - Math.sin(fy)*11;
    const cz = b.position.z - Math.cos(fy)*11;
    camera.position.lerp(new THREE.Vector3(cx, 5.5, cz), Math.min(1, dt*3));
    camera.lookAt(b.position.x, 2, b.position.z);
  } else if (SHOT && shotPreset){
    camera.position.set(...shotPreset.cam);
    let look = shotPreset.look;
    if (params.get('t')==='golden' && vehicles.bus.visible){
      look = [vehicles.bus.position.x, 2, vehicles.bus.position.z];
    }
    camera.lookAt(...look);
  } else {
    player.update(dt, elapsed);
    // footsteps
    const moving = player.keys.f||player.keys.b||player.keys.l||player.keys.r||
      Math.abs(player.move.x)+Math.abs(player.move.z) > .1;
    if (moving && !player.sitting){
      stepT -= dt;
      if (stepT<=0){ audio.step(); stepT = .34; }
    }
    ui.setHint(player.contextLabel());
  }

  // bus engine audio
  const engineOn = vehicles.bus.visible && (vehicles.busState==='arrive'||vehicles.busState==='depart');
  audio.update(dt, rain, engineOn);

  ui.updateHUD(minute, rain, player.g.position, vehicles.bus.visible? vehicles.bus.position : null);
  if (document.getElementById('mapwrap').classList.contains('show')) ui.drawMap();

  renderer.render(scene, camera);
}

function phaseName(id){
  return { arrival:'Morning arrival', lecture:'Lectures begin', break:'Break time',
    lunch:'Lunch', sports:'Sports & clubs', dismissal:'Dismissal' }[id] || id;
}

frame();