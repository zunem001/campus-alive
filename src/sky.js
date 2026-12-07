// ── Sky, sun, weather, day-mood lighting, rain, wet ground, clock hands ──
import * as THREE from 'three';
import { rainAt, goldenAt } from './config.js';

const lerp = THREE.MathUtils.lerp;

function moodColors(m){
  // returns {top, bottom, sun, sunI, hemiI, fogNear, fogFar}
  const golden = goldenAt(m);
  const rain = rainAt(m);
  const dayT = (m - 480) / 480; // 0..1
  let top = new THREE.Color(0x7fb2e0), bottom = new THREE.Color(0xfde8c8), sun = new THREE.Color(0xffd9a8);
  if (dayT > .5){ // afternoon → golden
    const t = (dayT-.5)*2;
    top.lerp(new THREE.Color(0x5a7ab0), t*.7);
    bottom.lerp(new THREE.Color(0xffc27a), t*.8);
    sun.lerp(new THREE.Color(0xff9a4a), t*.8);
  }
  let sunI = lerp(2.4, 3.1, Math.sin(dayT*Math.PI));
  sunI = lerp(sunI, 2.2, golden);
  let fogNear = 95, fogFar = 430, hemiI = .9;
  if (rain > 0){
    top.lerp(new THREE.Color(0x59636f), rain);
    bottom.lerp(new THREE.Color(0x8a93a0), rain);
    sun.lerp(new THREE.Color(0x9aa4b0), rain);
    sunI = lerp(sunI, .7, rain);
    fogNear = lerp(fogNear, 42, rain);
    fogFar = lerp(fogFar, 190, rain);
    hemiI = lerp(hemiI, .55, rain);
  }
  return { top, bottom, sun, sunI, hemiI, fogNear, fogFar, rain, golden };
}

export class Sky {
  constructor(scene, renderer, world){
    this.scene = scene; this.world = world; this.renderer = renderer;
    this.rain = 0; this.wetness = 0;

    // dome
    this.uni = {
      top: { value: new THREE.Color(0x7fb2e0) },
      bottom: { value: new THREE.Color(0xfde8c8) },
    };
    const domeMat = new THREE.ShaderMaterial({
      uniforms: this.uni, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform vec3 top; uniform vec3 bottom; varying vec3 vP;
        void main(){ float h = normalize(vP).y*.5+.5; h = pow(h, 1.4); gl_FragColor = vec4(mix(bottom, top, h), 1.); }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(380, 24, 16), domeMat);
    scene.add(this.dome);

    // lights
    this.sun = new THREE.DirectionalLight(0xffd9a8, 2.6);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera;
    sc.left = -95; sc.right = 95; sc.top = 95; sc.bottom = -95; sc.near = 20; sc.far = 320;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.6;
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbfd8f0, 0x6f7d5a, .9);
    scene.add(this.hemi);
    this.amb = new THREE.AmbientLight(0xffffff, .18);
    scene.add(this.amb);

    scene.fog = new THREE.Fog(0xfde8c8, 70, 300);

    // clouds
    this.clouds = new THREE.Group();
    const clM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true, transparent: true, opacity: .92 });
    this.cloudMats = [clM];
    for (let i=0;i<8;i++){
      const c = new THREE.Group();
      const n = 3 + (i%3);
      for (let j=0;j<n;j++){
        const b = new THREE.Mesh(new THREE.IcosahedronGeometry(6+Math.random()*7, 0), clM);
        b.position.set(j*9-n*4+Math.random()*4, Math.random()*3, Math.random()*6-3);
        b.scale.y = .45;
        c.add(b);
      }
      c.position.set(-160+Math.random()*320, 62+Math.random()*26, -140+Math.random()*260);
      c.userData.v = 1.2+Math.random()*1.6;
      this.clouds.add(c);
    }
    scene.add(this.clouds);

    // rain particles
    this.rainMax = 1600;
    const pos = new Float32Array(this.rainMax*3);
    for (let i=0;i<this.rainMax;i++){
      pos[i*3] = (Math.random()-.5)*190;
      pos[i*3+1] = Math.random()*55;
      pos[i*3+2] = (Math.random()-.5)*190 + 10;
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rainMat = new THREE.PointsMaterial({ color: 0xbcc8d8, size: .16, transparent: true, opacity: 0, depthWrite: false });
    this.rainPts = new THREE.Points(rg, this.rainMat);
    this.rainPts.visible = false;
    this.rainPts.frustumCulled = false;
    scene.add(this.rainPts);

    // puddles that fade in with wetness
    this.puddles = [];
    const pudM = new THREE.MeshStandardMaterial({ color: 0x2e3a4a, roughness: .06, metalness: .7, transparent: true, opacity: 0 });
    this.pudM = pudM;
    const pudSpots = [[0,44],[0,24],[-2,60],[3,34],[-14,2],[12,-4],[0,-16],[-30,-2],[36,-8],[16,34],[14,52],[0,74]];
    for (const [x,z] of pudSpots){
      const p = new THREE.Mesh(new THREE.CircleGeometry(.8+Math.random()*1.4, 14), pudM);
      p.rotation.x = -Math.PI/2;
      p.position.set(x, .055, z);
      p.scale.y = .6+Math.random()*.5;
      p.visible = false;
      scene.add(p);
      this.puddles.push(p);
    }
  }

  setGraphics(level){
    const size = level==='high' ? 2048 : 1024;
    this.sun.shadow.mapSize.set(size, size);
    if (this.sun.shadow.map){ this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    this.rainMax = level==='high' ? 1600 : 700;
  }

  update(dt, minute, t){
    const M = moodColors(minute);
    this.rain = M.rain;
    // wetness trails rain
    const targetWet = this.rain > 0 ? 1 : 0;
    this.wetness += (targetWet - this.wetness) * Math.min(1, dt * (this.rain>0? .5 : .12));

    this.uni.top.value.copy(M.top);
    this.uni.bottom.value.copy(M.bottom);
    this.sun.color.copy(M.sun);
    this.sun.intensity = M.sunI;
    this.hemi.intensity = M.hemiI;
    this.scene.fog.color.copy(M.bottom);
    this.scene.fog.near = M.fogNear;
    this.scene.fog.far = M.fogFar;

    // sun path: east → over → west, slightly south
    const a = ((minute-480)/480) * Math.PI;
    const dir = new THREE.Vector3(Math.cos(a), Math.sin(a)*.95+.12, .38).normalize();
    this.sun.position.copy(dir).multiplyScalar(160);
    this.sun.target.position.set(0,0,10);

    // clouds drift + grey in rain
    for (const c of this.clouds.children){
      c.position.x += c.userData.v * dt * (1+this.rain*2);
      if (c.position.x > 190) c.position.x = -190;
    }
    const cc = new THREE.Color(0xffffff).lerp(new THREE.Color(0x77808c), this.rain);
    for (const m of this.cloudMats) m.color.copy(cc);

    // rain particles
    const active = this.rain > .02;
    this.rainPts.visible = active;
    if (active){
      this.rainMat.opacity = .55 * this.rain;
      const pos = this.rainPts.geometry.attributes.position;
      const n = this.rainMax;
      const arr = pos.array;
      const fall = 34 * dt * (0.7 + this.rain*.5);
      for (let i=0;i<n;i++){
        arr[i*3+1] -= fall;
        arr[i*3] += 3.5*dt; // wind
        if (arr[i*3+1] < 0){
          arr[i*3+1] = 45+Math.random()*10;
          arr[i*3] = (Math.random()-.5)*190;
          arr[i*3+2] = (Math.random()-.5)*190 + 10;
        }
      }
      pos.needsUpdate = true;
    }

    // wet ground
    const w = this.wetness;
    for (const e of this.world.wet){
      e.mat.roughness = lerp(e.rough, .13, w);
      const l = 1 - .34*w;
      e.mat.color.setRGB(l,l,l);
    }
    for (const p of this.puddles){
      p.visible = w > .05;
      p.material.opacity = w * .8;
    }

    // clock hands
    if (this.world.clock){
      const hr = ((minute/60)%12)/12 * Math.PI*2;
      const mn = (minute%60)/60 * Math.PI*2;
      for (const h of this.world.clock.hour) h.rotation.z = -hr;
      for (const m of this.world.clock.minute) m.rotation.z = -mn;
    }
  }
}