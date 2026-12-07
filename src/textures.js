// ── Procedural canvas textures: brick, facades, ground, signs. No external assets. ──
import * as THREE from 'three';

function cv(w, h){ const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, repeat = [1,1]){
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function rnd(a,b){ return a + Math.random()*(b-a); }

export function brickTexture(base='#b3573c', mortar='#d8c8b8', rows=8){
  const [c,g] = cv(256,256);
  g.fillStyle = mortar; g.fillRect(0,0,256,256);
  const bh = 256/rows, bw = bh*2.2;
  g.fillStyle = base;
  for (let r=0; r<rows; r++){
    const off = (r%2)? -bw/2 : 0;
    for (let x=-bw; x<256+bw; x+=bw){
      const shade = rnd(-14,14);
      g.fillStyle = shadeColor(base, shade);
      g.fillRect(x+off+1, r*bh+1, bw-2, bh-2);
    }
  }
  // subtle grime
  for (let i=0;i<220;i++){ g.fillStyle=`rgba(60,40,30,${rnd(0.02,0.07)})`; g.fillRect(rnd(0,256),rnd(0,256),rnd(1,4),rnd(1,4)); }
  return tex(c);
}

export function shadeColor(hex, amt){
  const n = parseInt(hex.slice(1),16);
  let r=(n>>16)+amt, g=((n>>8)&255)+amt, b=(n&255)+amt;
  r=Math.max(0,Math.min(255,r)); g=Math.max(0,Math.min(255,g)); b=Math.max(0,Math.min(255,b));
  return `rgb(${r},${g},${b})`;
}

// painted facade with recessed windows. opts: base, cols, rows, winColor, frame
export function facadeTexture(base='#c96f4a', cols=4, rows=2, winColor='#2c3a55', frame='#e8dcc8', glassGlow='#8fa8c8'){
  const [c,g] = cv(512,256);
  g.fillStyle = base; g.fillRect(0,0,512,256);
  // plaster speckle
  for (let i=0;i<500;i++){ g.fillStyle=`rgba(0,0,0,${rnd(0.015,0.05)})`; g.fillRect(rnd(0,512),rnd(0,256),rnd(1,3),rnd(1,3)); }
  const mw = 512/cols, mh = 256/rows;
  for (let r=0;r<rows;r++) for (let ci=0;ci<cols;ci++){
    const x = ci*mw + mw*0.22, y = r*mh + mh*0.2, w = mw*0.56, h = mh*0.58;
    // recess shadow
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x-3,y-3,w+6,h+6);
    g.fillStyle = frame; g.fillRect(x-5,y-5,w+10,h+10);
    const grad = g.createLinearGradient(x,y,x,y+h);
    grad.addColorStop(0, glassGlow); grad.addColorStop(0.5, winColor); grad.addColorStop(1, '#20293c');
    g.fillStyle = grad; g.fillRect(x,y,w,h);
    // mullions
    g.strokeStyle = frame; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x+w/2,y); g.lineTo(x+w/2,y+h); g.moveTo(x,y+h/2); g.lineTo(x+w,y+h/2); g.stroke();
    g.strokeRect(x,y,w,h);
    // sill
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x-6,y+h+5,w+12,4);
  }
  return tex(c);
}

export function roofTileTexture(base='#a34f36'){
  const [c,g] = cv(256,256);
  g.fillStyle = shadeColor(base,-30); g.fillRect(0,0,256,256);
  const th = 32;
  for (let y=0;y<256+th;y+=th){
    for (let x=-32;x<256+32;x+=42){
      const off = ((y/th)%2)? -21:0;
      g.fillStyle = shadeColor(base, rnd(-16,16));
      g.beginPath();
      g.moveTo(x+off, y+th);
      g.quadraticCurveTo(x+off+21, y-6, x+off+42, y+th);
      g.closePath(); g.fill();
      g.strokeStyle='rgba(0,0,0,0.25)'; g.stroke();
    }
  }
  return tex(c);
}

export function grassTexture(base='#69a244'){
  const [c,g] = cv(256,256);
  g.fillStyle = base; g.fillRect(0,0,256,256);
  for (let i=0;i<2600;i++){
    const shade = rnd(-26,26);
    g.fillStyle = shadeColor(base, shade);
    g.fillRect(rnd(0,256), rnd(0,256), rnd(1,3), rnd(2,5));
  }
  for (let i=0;i<40;i++){ // clover patches
    g.fillStyle = `rgba(${90+rnd(0,40)|0},${140+rnd(0,40)|0},60,0.25)`;
    g.beginPath(); g.arc(rnd(0,256),rnd(0,256),rnd(4,12),0,7); g.fill();
  }
  return tex(c,[24,24]);
}

export function pathTexture(base='#cbb894'){
  const [c,g] = cv(128,128);
  g.fillStyle = base; g.fillRect(0,0,128,128);
  for (let i=0;i<420;i++){
    g.fillStyle = shadeColor(base, rnd(-22,18));
    g.fillRect(rnd(0,128),rnd(0,128),rnd(2,6),rnd(2,5));
  }
  g.strokeStyle='rgba(90,70,50,0.25)'; g.lineWidth=1.5;
  for (let i=0;i<7;i++){ // paving joints
    g.beginPath(); const y=rnd(0,128); g.moveTo(0,y); g.lineTo(128,y+rnd(-6,6)); g.stroke();
  }
  return tex(c,[6,6]);
}

export function asphaltTexture(){
  const [c,g] = cv(128,128);
  g.fillStyle = '#3c4048'; g.fillRect(0,0,128,128);
  for (let i=0;i<900;i++){
    g.fillStyle = `rgba(${rnd(20,90)|0},${rnd(20,90)|0},${rnd(25,95)|0},0.5)`;
    g.fillRect(rnd(0,128),rnd(0,128),1.5,1.5);
  }
  return tex(c,[4,16]);
}

export function courtTexture(){
  const [c,g] = cv(512,384);
  g.fillStyle = '#9c6b45'; g.fillRect(0,0,512,384);
  for (let i=0;i<1400;i++){ g.fillStyle=`rgba(70,45,25,${rnd(0.03,0.1)})`; g.fillRect(rnd(0,512),rnd(0,384),rnd(1,4),rnd(1,3)); }
  // painted key areas
  g.fillStyle = 'rgba(57,89,138,0.85)';
  g.fillRect(0,132,90,120); g.fillRect(422,132,90,120);
  g.strokeStyle = '#e8e2d0'; g.lineWidth = 5;
  g.strokeRect(10,10,492,364);
  g.beginPath(); g.moveTo(256,10); g.lineTo(256,374); g.stroke();
  g.beginPath(); g.arc(256,192,52,0,7); g.stroke();
  g.strokeRect(10,132,90,120); g.strokeRect(422,132,90,120);
  g.beginPath(); g.arc(55,192,120,-1.2,1.2); g.stroke();
  g.beginPath(); g.arc(457,192,120,Math.PI-1.2,Math.PI+1.2); g.stroke();
  return tex(c);
}

export function pitchTexture(){
  const [c,g] = cv(256,256);
  g.fillStyle = '#5f9440'; g.fillRect(0,0,256,256);
  for (let y=0;y<256;y+=32){ g.fillStyle = (y/32)%2? 'rgba(255,255,255,0.05)':'rgba(0,0,0,0.05)'; g.fillRect(0,y,256,32); }
  for (let i=0;i<800;i++){ g.fillStyle=`rgba(40,80,30,${rnd(0.04,0.12)})`; g.fillRect(rnd(0,256),rnd(0,256),2,3); }
  return tex(c,[3,5]);
}

export function woodTexture(base='#a97c50'){
  const [c,g] = cv(128,128);
  g.fillStyle = base; g.fillRect(0,0,128,128);
  for (let i=0;i<70;i++){
    g.strokeStyle = shadeColor(base, rnd(-24,20)); g.lineWidth = rnd(0.5,2);
    g.beginPath(); const y=rnd(0,128);
    g.moveTo(0,y); g.bezierCurveTo(40,y+rnd(-4,4),90,y+rnd(-4,4),128,y+rnd(-3,3)); g.stroke();
  }
  return tex(c,[2,2]);
}

export function clockFaceTexture(){
  const [c,g] = cv(256,256);
  g.fillStyle = '#f4eeda'; g.beginPath(); g.arc(128,128,124,0,7); g.fill();
  g.strokeStyle = '#2b2f3a'; g.lineWidth = 10; g.beginPath(); g.arc(128,128,120,0,7); g.stroke();
  g.fillStyle = '#2b2f3a';
  for (let i=0;i<12;i++){
    const a = i/12*Math.PI*2;
    g.save(); g.translate(128+Math.sin(a)*100, 128-Math.cos(a)*100); g.rotate(a);
    g.fillRect(-4,-12,8,24); g.restore();
  }
  g.beginPath(); g.arc(128,128,10,0,7); g.fill();
  return tex(c);
}

export function boardTexture(title='MATH 101', lines=['y = mx + c','∑ f(x)·dx','a² + b² = c²']){
  const [c,g] = cv(512,288);
  g.fillStyle = '#274238'; g.fillRect(0,0,512,288);
  for (let i=0;i<500;i++){ g.fillStyle=`rgba(255,255,255,${rnd(0.01,0.04)})`; g.fillRect(rnd(0,512),rnd(0,288),rnd(1,3),rnd(1,2)); }
  g.strokeStyle = '#a97c50'; g.lineWidth = 14; g.strokeRect(7,7,498,274);
  g.fillStyle = 'rgba(240,238,225,0.92)';
  g.font = 'italic 40px Georgia'; g.fillText(title, 36, 66);
  g.font = '30px Georgia';
  lines.forEach((l,i)=> g.fillText(l, 46 + (i%2)*30, 130 + i*52));
  g.strokeStyle='rgba(240,238,225,0.5)'; g.lineWidth=2;
  g.beginPath(); g.moveTo(300,220); g.lineTo(360,150); g.lineTo(430,190); g.stroke();
  return tex(c);
}

export function noticeTexture(){
  const [c,g] = cv(256,192);
  g.fillStyle = '#8a6b45'; g.fillRect(0,0,256,192);
  for (let i=0;i<600;i++){ g.fillStyle=`rgba(60,40,20,${rnd(0.05,0.15)})`; g.fillRect(rnd(0,256),rnd(0,192),2,2); }
  const papers = [['#f4eeda',18,20,66,80,-0.04],['#ffe9b8',96,14,70,54,0.05],['#dce8f4',178,26,60,72,-0.06],
                  ['#f4eeda',30,110,80,60,0.03],['#f6d9c8',124,84,58,66,-0.02],['#e2eede',196,110,48,60,0.06]];
  for (const [col,x,y,w,h,rot] of papers){
    g.save(); g.translate(x+w/2,y+h/2); g.rotate(rot);
    g.fillStyle='rgba(0,0,0,0.3)'; g.fillRect(-w/2+2,-h/2+3,w,h);
    g.fillStyle=col; g.fillRect(-w/2,-h/2,w,h);
    g.fillStyle='rgba(40,40,60,0.65)';
    for (let l=0;l<4;l++) g.fillRect(-w/2+7,-h/2+10+l*11,w-14-rnd(0,16),3);
    g.fillStyle='#b3573c'; g.beginPath(); g.arc(0,-h/2+5,3.4,0,7); g.fill();
    g.restore();
  }
  return tex(c);
}

export function signTexture(text='HILLBROOK ACADEMY', sub='est. 1987'){
  const [c,g] = cv(512,160);
  g.fillStyle = '#7c5a3a'; g.fillRect(0,0,512,160);
  g.fillStyle = '#31406e'; g.fillRect(10,10,492,140);
  g.strokeStyle = '#d9a45b'; g.lineWidth = 4; g.strokeRect(20,20,472,120);
  g.fillStyle = '#f4eeda'; g.font = '600 38px Georgia'; g.textAlign='center';
  g.fillText(text, 256, 78);
  g.font = '22px Georgia'; g.fillStyle = '#d9a45b';
  g.fillText(sub, 256, 116);
  return tex(c);
}

export function bannerTexture(text){
  const [c,g] = cv(128,256);
  g.fillStyle = '#31406e'; g.fillRect(0,0,128,256);
  g.fillStyle = '#d9a45b'; g.fillRect(0,0,128,14); g.fillRect(0,242,128,14);
  g.save(); g.translate(64,128); g.rotate(-Math.PI/2);
  g.fillStyle = '#f4eeda'; g.font='600 30px Georgia'; g.textAlign='center';
  g.fillText(text,0,10); g.restore();
  return tex(c);
}

export function waterTexture(){
  const [c,g] = cv(128,128);
  const grad = g.createRadialGradient(64,64,8,64,64,90);
  grad.addColorStop(0,'#7fa8c8'); grad.addColorStop(1,'#4a7396');
  g.fillStyle = grad; g.fillRect(0,0,128,128);
  for (let i=0;i<26;i++){
    g.strokeStyle = `rgba(255,255,255,${rnd(0.06,0.2)})`; g.lineWidth = rnd(1,2.5);
    g.beginPath(); g.arc(rnd(20,108),rnd(20,108),rnd(5,20),rnd(0,3),rnd(3,6)); g.stroke();
  }
  return tex(c);
}

export function ironTexture(){
  const [c,g] = cv(64,64);
  g.fillStyle = '#23262e'; g.fillRect(0,0,64,64);
  for (let i=0;i<120;i++){ g.fillStyle=`rgba(${rnd(60,110)|0},${rnd(50,80)|0},40,0.3)`; g.fillRect(rnd(0,64),rnd(0,64),2,2); }
  return tex(c);
}