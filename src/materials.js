// Every texture and material in Campus Alive is generated here at runtime.
// Nothing is downloaded: the whole look is drawn from code.

import * as THREE from 'three';
import { makeRng } from './utils.js';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function texture(c, { srgb = true, repeat = [1, 1], anisotropy = 4 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = anisotropy;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function speckle(g, w, h, rng, count, alpha = 0.08) {
  for (let i = 0; i < count; i++) {
    const v = rng() > 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${v},${v},${v},${alpha * rng()})`;
    g.fillRect(rng() * w, rng() * h, 1 + rng() * 2, 1 + rng() * 2);
  }
}

function brickTexture() {
  const [c, g] = canvas(256, 256);
  const rng = makeRng(11);
  g.fillStyle = '#cec0aa';
  g.fillRect(0, 0, 256, 256);
  const bw = 48;
  const bh = 20;
  for (let row = 0; row < 14; row++) {
    const off = (row % 2) * (bw / 2);
    for (let col = -1; col < 7; col++) {
      const x = col * bw + off;
      const y = row * bh;
      const v = rng();
      const r = 158 + Math.floor(v * 42);
      const gg = 88 + Math.floor(v * 26);
      const bb = 66 + Math.floor(v * 20);
      g.fillStyle = `rgb(${r},${gg},${bb})`;
      g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
      g.fillStyle = 'rgba(255,230,210,0.10)';
      g.fillRect(x + 3, y + 3, bw - 6, 2);
      g.fillStyle = 'rgba(60,20,10,0.12)';
      g.fillRect(x + 3, y + bh - 5, bw - 6, 2);
    }
  }
  speckle(g, 256, 256, rng, 900, 0.1);
  return c;
}

function stoneTexture() {
  const [c, g] = canvas(256, 256);
  const rng = makeRng(23);
  g.fillStyle = '#b9ad96';
  g.fillRect(0, 0, 256, 256);
  const bw = 64;
  const bh = 32;
  for (let row = 0; row < 9; row++) {
    const off = (row % 2) * 32;
    for (let col = -1; col < 5; col++) {
      const x = col * bw + off;
      const y = row * bh;
      const v = 178 + Math.floor(rng() * 26);
      g.fillStyle = `rgb(${v},${v - 12},${v - 30})`;
      g.fillRect(x + 1, y + 1, bw - 2, bh - 2);
      g.strokeStyle = 'rgba(80,68,50,0.16)';
      g.strokeRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
    }
  }
  speckle(g, 256, 256, rng, 700, 0.07);
  return c;
}

function plasterTexture() {
  const [c, g] = canvas(128, 128);
  const rng = makeRng(31);
  g.fillStyle = '#e8dcc6';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 500; i++) {
    g.fillStyle = `rgba(${rng() > 0.5 ? 255 : 90},${rng() > 0.5 ? 250 : 80},${rng() > 0.5 ? 235 : 60},${0.02 + rng() * 0.04})`;
    g.beginPath();
    g.arc(rng() * 128, rng() * 128, 1 + rng() * 5, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

function woodTexture() {
  const [c, g] = canvas(128, 256);
  const rng = makeRng(37);
  g.fillStyle = '#b98245';
  g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 46; i++) {
    const x = rng() * 128;
    g.strokeStyle = `rgba(${60 + rng() * 40},${30 + rng() * 25},${10 + rng() * 15},${0.08 + rng() * 0.16})`;
    g.lineWidth = 0.6 + rng() * 1.8;
    g.beginPath();
    g.moveTo(x, 0);
    for (let y = 0; y <= 256; y += 16) g.lineTo(x + Math.sin(y * 0.03 + i) * 2.4, y);
    g.stroke();
  }
  g.fillStyle = 'rgba(255,220,160,0.08)';
  g.fillRect(0, 0, 128, 256);
  return c;
}

function roofTexture() {
  const [c, g] = canvas(128, 128);
  const rng = makeRng(41);
  g.fillStyle = '#3c414f';
  g.fillRect(0, 0, 128, 128);
  for (let row = 0; row < 8; row++) {
    const y = row * 16;
    const off = (row % 2) * 16;
    for (let col = -1; col < 5; col++) {
      const x = col * 32 + off;
      g.fillStyle = `rgba(${60 + rng() * 30},${66 + rng() * 30},${80 + rng() * 30},0.55)`;
      g.fillRect(x + 1, y + 1, 30, 15);
      g.fillStyle = 'rgba(20,22,30,0.35)';
      g.fillRect(x + 1, y + 14, 30, 2);
    }
  }
  return c;
}

function grassTexture() {
  const [c, g] = canvas(256, 256);
  const rng = makeRng(53);
  g.fillStyle = '#718a53';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const v = rng();
    g.strokeStyle = `rgba(${40 + v * 80},${80 + v * 60},${30 + v * 40},${0.2 + rng() * 0.4})`;
    g.lineWidth = 1;
    const x = rng() * 256;
    const y = rng() * 256;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rng() - 0.5) * 3, y - 2 - rng() * 4);
    g.stroke();
  }
  for (let i = 0; i < 22; i++) {
    g.fillStyle = `rgba(120,130,70,${0.03 + rng() * 0.08})`;
    g.beginPath();
    g.arc(rng() * 256, rng() * 256, 8 + rng() * 30, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

function asphaltTexture() {
  const [c, g] = canvas(128, 128);
  const rng = makeRng(67);
  g.fillStyle = '#41444a';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1400; i++) {
    const v = rng();
    g.fillStyle = `rgba(${120 + v * 80},${120 + v * 80},${125 + v * 80},${0.05 + rng() * 0.18})`;
    g.fillRect(rng() * 128, rng() * 128, 1 + rng() * 2, 1 + rng() * 2);
  }
  return c;
}

function pathTexture() {
  const [c, g] = canvas(256, 256);
  const rng = makeRng(71);
  g.fillStyle = '#8b7f66';
  g.fillRect(0, 0, 256, 256);
  const rows = 6;
  const rh = 256 / rows;
  for (let row = 0; row < rows; row++) {
    let x = -rng() * 30;
    while (x < 256) {
      const w = 26 + rng() * 26;
      const v = 178 + rng() * 32;
      g.fillStyle = `rgb(${v},${v - 12},${v - 34})`;
      g.beginPath();
      g.roundRect(x + 2, row * rh + 2, w - 4, rh - 4, 3);
      g.fill();
      g.fillStyle = 'rgba(90,110,70,0.10)';
      g.fillRect(x + 3, row * rh + rh - 5, w - 6, 3);
      x += w;
    }
  }
  speckle(g, 256, 256, rng, 500, 0.06);
  return c;
}

function muralTexture(variant) {
  const [c, g] = canvas(512, 256);
  const rng = makeRng(101 + variant);
  g.fillStyle = '#efe2cb';
  g.fillRect(0, 0, 512, 256);
  const terra = '#b45d3f';
  const indigo = '#34406e';
  const honey = '#d9a44f';
  const green = '#5f7a58';

  if (variant === 0) {
    // A schoolyard sun, hills and a ring of friends.
    g.fillStyle = honey;
    g.beginPath(); g.arc(110, 92, 48, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#efe2cb';
    g.beginPath(); g.arc(110, 92, 34, 0, Math.PI * 2); g.fill();
    g.strokeStyle = terra; g.lineWidth = 6;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.beginPath();
      g.moveTo(110 + Math.cos(a) * 38, 92 + Math.sin(a) * 38);
      g.lineTo(110 + Math.cos(a) * 50, 92 + Math.sin(a) * 50);
      g.stroke();
    }
    g.fillStyle = green;
    g.beginPath(); g.ellipse(300, 236, 260, 70, 0, Math.PI, 0); g.fill();
    g.fillStyle = indigo;
    g.beginPath(); g.ellipse(460, 250, 180, 58, 0, Math.PI, 0); g.fill();
    const figures = [[210, 158, terra], [268, 150, indigo], [326, 158, honey], [384, 150, green]];
    for (const [x, y, col] of figures) {
      g.fillStyle = col;
      g.beginPath(); g.arc(x, y - 22, 12, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.roundRect(x - 9, y - 8, 18, 34, 8); g.fill();
      g.strokeStyle = col; g.lineWidth = 6;
      g.beginPath(); g.moveTo(x - 6, y + 24); g.lineTo(x - 11, y + 46); g.moveTo(x + 6, y + 24); g.lineTo(x + 11, y + 46); g.stroke();
      g.beginPath(); g.moveTo(x - 14, y); g.lineTo(x - 24, y + 18); g.moveTo(x + 14, y); g.lineTo(x + 24, y + 18); g.stroke();
    }
    g.fillStyle = indigo;
    for (let i = 0; i < 9; i++) {
      const x = 40 + i * 52;
      g.fillRect(x, 226, 3, 16 + (i % 3) * 6);
      g.beginPath(); g.arc(x + 1, 222, 5, 0, Math.PI * 2); g.fill();
    }
  } else {
    // Books, birds and a basketball flower.
    g.fillStyle = indigo;
    g.beginPath(); g.roundRect(48, 156, 130, 28, 6); g.fill();
    g.fillStyle = terra;
    g.beginPath(); g.roundRect(60, 128, 118, 28, 6); g.fill();
    g.fillStyle = honey;
    g.beginPath(); g.roundRect(54, 100, 126, 28, 6); g.fill();
    g.fillStyle = '#efe2cb';
    g.fillRect(64, 106, 90, 3);
    g.fillRect(70, 134, 74, 3);
    g.fillRect(58, 162, 82, 3);

    g.strokeStyle = green; g.lineWidth = 7;
    g.beginPath(); g.moveTo(300, 226); g.quadraticCurveTo(290, 160, 320, 104); g.stroke();
    g.fillStyle = green;
    for (const [x, y, r] of [[288, 156, 26], [330, 138, 30], [300, 108, 24]]) {
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = terra;
    g.beginPath(); g.arc(314, 88, 22, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#efe2cb';
    g.beginPath(); g.arc(314, 88, 9, 0, Math.PI * 2); g.fill();

    g.fillStyle = honey;
    g.beginPath(); g.arc(430, 78, 30, 0, Math.PI * 2); g.fill();
    g.strokeStyle = terra; g.lineWidth = 4;
    g.beginPath(); g.arc(430, 78, 21, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(406, 78); g.lineTo(454, 78); g.moveTo(430, 54); g.lineTo(430, 102); g.stroke();

    g.fillStyle = indigo;
    for (let i = 0; i < 5; i++) {
      const x = 370 + i * 26;
      const y = 170 - (i % 3) * 14;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + 8, y - 10, x + 18, y - 2);
      g.quadraticCurveTo(x + 8, y + 2, x, y);
      g.fill();
    }
    g.fillStyle = terra;
    for (let i = 0; i < 12; i++) {
      g.fillRect(30 + i * 40, 236, 18, 4);
    }
  }

  // Paint drips and flecks so the mural reads hand-painted.
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(${rng() > 0.5 ? '52,64,110' : '180,93,63'},${0.05 + rng() * 0.12})`;
    g.fillRect(rng() * 512, rng() * 240, 1 + rng() * 4, 1 + rng() * 6);
  }
  return c;
}

function shadowTexture() {
  const [c, g] = canvas(128, 128);
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.55)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return c;
}

function windowTexture() {
  const [c, g] = canvas(64, 96);
  const grad = g.createLinearGradient(0, 0, 0, 96);
  grad.addColorStop(0, '#5c718c');
  grad.addColorStop(0.45, '#32425a');
  grad.addColorStop(1, '#232f42');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 96);
  g.fillStyle = 'rgba(255,236,200,0.14)';
  g.beginPath(); g.moveTo(6, 90); g.lineTo(58, 10); g.lineTo(58, 28); g.lineTo(20, 90); g.fill();
  g.fillStyle = 'rgba(10,14,20,0.45)';
  g.fillRect(30, 0, 2, 96);
  g.fillRect(0, 46, 64, 2);
  return c;
}

export function createMaterials() {
  const rng = makeRng(7);
  const brick = texture(brickTexture());
  const stone = texture(stoneTexture());
  const plaster = texture(plasterTexture());
  const wood = texture(woodTexture());
  const roof = texture(roofTexture());
  const grass = texture(grassTexture());
  const asphalt = texture(asphaltTexture());
  const path = texture(pathTexture());
  const shadow = texture(shadowTexture(), { srgb: false });
  shadow.wrapS = shadow.wrapT = THREE.ClampToEdgeWrapping;
  const win = texture(windowTexture());
  win.wrapS = win.wrapT = THREE.ClampToEdgeWrapping;

  const std = (name, opts) => {
    const m = new THREE.MeshStandardMaterial({ name, ...opts });
    return m;
  };

  const materials = {
    brick: std('brick', { map: brick, roughness: 0.94, metalness: 0.0 }),
    brickWarm: std('brickWarm', { map: brick, color: 0xffd9c2, roughness: 0.95 }),
    brickCool: std('brickCool', { map: brick, color: 0xd6c6cc, roughness: 0.95 }),
    stone: std('stone', { map: stone, roughness: 0.92 }),
    stoneLight: std('stoneLight', { map: stone, color: 0xf0e6d2, roughness: 0.9 }),
    stoneDark: std('stoneDark', { map: stone, color: 0xa89b84, roughness: 0.95 }),
    plasterCream: std('plasterCream', { map: plaster, color: 0xf6ead2, roughness: 0.95 }),
    plasterRose: std('plasterRose', { map: plaster, color: 0xe8c3ad, roughness: 0.95 }),
    timber: std('timber', { map: wood, roughness: 0.82 }),
    timberDark: std('timberDark', { map: wood, color: 0x8a5c32, roughness: 0.86 }),
    canopy: std('canopy', { color: 0x36457a, roughness: 0.72, metalness: 0.08 }),
    canopyDeep: std('canopyDeep', { color: 0x232e57, roughness: 0.7 }),
    roofSlate: std('roofSlate', { map: roof, roughness: 0.85 }),
    roofTerracotta: std('roofTerracotta', { map: roof, color: 0xd18a5e, roughness: 0.88 }),
    glass: std('glass', { map: win, color: 0xc9d6e4, roughness: 0.18, metalness: 0.5, envMapIntensity: 1.4 }),
    glassWarm: std('glassWarm', { color: 0xffd9a0, emissive: 0xffb861, emissiveIntensity: 0.85, roughness: 0.3 }),
    iron: std('iron', { color: 0x25292f, roughness: 0.52, metalness: 0.72 }),
    metal: std('metal', { color: 0x7b7f85, roughness: 0.4, metalness: 0.8 }),
    brass: std('brass', { color: 0xb08a45, roughness: 0.34, metalness: 0.85 }),
    grass: std('grass', { map: grass, roughness: 1 }),
    path: std('path', { map: path, roughness: 0.95 }),
    asphalt: std('asphalt', { map: asphalt, roughness: 0.94 }),
    court: std('court', { color: 0x57715a, roughness: 0.9 }),
    courtLine: std('courtLine', { color: 0xe9e1cc, roughness: 0.8 }),
    whitePaint: std('whitePaint', { color: 0xeee6d4, roughness: 0.8 }),
    creamPaint: std('creamPaint', { color: 0xe8d9bd, roughness: 0.85 }),
    seatRed: std('seatRed', { color: 0x9c4334, roughness: 0.85 }),
    seatWood: std('seatWood', { map: wood, color: 0xd8b07a, roughness: 0.8 }),
    blackboard: std('blackboard', { color: 0x22352c, roughness: 0.95 }),
    paper: std('paper', { color: 0xf2e9d6, roughness: 1 }),
    muralA: std('muralA', { map: texture(muralTexture(0)), roughness: 0.9 }),
    muralB: std('muralB', { map: texture(muralTexture(1)), roughness: 0.9 }),
    leafA: std('leafA', { color: 0x4f6d3f, roughness: 0.92 }),
    leafB: std('leafB', { color: 0x6d8a4c, roughness: 0.92 }),
    leafC: std('leafC', { color: 0x8a8a45, roughness: 0.92 }),
    trunk: std('trunk', { map: wood, color: 0x7d6047, roughness: 0.95 }),
    hedge: std('hedge', { color: 0x3f5c36, roughness: 1 }),
    flowerA: std('flowerA', { color: 0xc9704d, roughness: 0.9 }),
    flowerB: std('flowerB', { color: 0xd9a44f, roughness: 0.9 }),
    flowerC: std('flowerC', { color: 0x7f8fbb, roughness: 0.9 }),
    puddle: std('puddle', {
      color: 0x9fb4c8, roughness: 0.04, metalness: 0.35, transparent: true, opacity: 0,
      depthWrite: false, envMapIntensity: 1.8,
    }),
    water: std('water', {
      color: 0x577f8f, roughness: 0.08, metalness: 0.25, transparent: true, opacity: 0.82,
      envMapIntensity: 1.6,
    }),
    shadow: new THREE.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false, opacity: 0.5 }),
  };
  materials.muralA.map.wrapS = materials.muralA.map.wrapT = THREE.ClampToEdgeWrapping;
  materials.muralB.map.wrapS = materials.muralB.map.wrapT = THREE.ClampToEdgeWrapping;

  // Materials that visibly darken and shine when the shower passes through.
  materials.wetList = [materials.path, materials.asphalt, materials.stone, materials.stoneLight];
  materials.wetOriginals = new Map(materials.wetList.map((m) => [m, { roughness: m.roughness, metalness: m.metalness, color: m.color.clone(), envMapIntensity: m.envMapIntensity }]));

  materials.textures = { brick, stone, plaster, wood, roof, grass, asphalt, path, shadow, win };
  materials.rng = rng;
  return materials;
}
