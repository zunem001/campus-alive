// Sky, sun, fog, the lunchtime shower and wet pavement.

import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from './utils.js';
import { rainAmount } from './schedule.js';

const PALETTES = [
  {
    p: 0.0, top: 0x7d9ac2, horizon: 0xf3dfc2, sun: 0xffe7c4, sunI: 2.6,
    hemiSky: 0xc0d8ec, hemiGround: 0x6b5b45, hemiI: 1.0, fog: 0xdcd4c4, exposure: 1.04,
    sunDir: [0.78, 0.46, 0.32],
  },
  {
    p: 0.35, top: 0x6f93c6, horizon: 0xe8e5d8, sun: 0xfff2dd, sunI: 3.1,
    hemiSky: 0xc7dcef, hemiGround: 0x6f6450, hemiI: 1.05, fog: 0xd8d8cd, exposure: 1.0,
    sunDir: [0.2, 0.92, 0.22],
  },
  {
    p: 0.7, top: 0x7091bd, horizon: 0xeedcc0, sun: 0xffecd0, sunI: 2.9,
    hemiSky: 0xc4d8ea, hemiGround: 0x6c5c46, hemiI: 1.0, fog: 0xd8d2c4, exposure: 1.0,
    sunDir: [-0.25, 0.7, 0.3],
  },
  {
    p: 0.84, top: 0x5d6f9c, horizon: 0xffc078, sun: 0xffab5e, sunI: 3.3,
    hemiSky: 0xffd9b0, hemiGround: 0x4a3a2c, hemiI: 1.0, fog: 0xe6b98a, exposure: 1.1,
    sunDir: [-0.78, 0.18, 0.28],
  },
  {
    p: 1.0, top: 0x404d7c, horizon: 0xff9d5c, sun: 0xff9448, sunI: 3.1,
    hemiSky: 0xffc99a, hemiGround: 0x3e3026, hemiI: 0.95, fog: 0xdf9f70, exposure: 1.14,
    sunDir: [-0.88, 0.1, 0.18],
  },
];

const RAIN_PALETTE = {
  top: 0x596474, horizon: 0x9aa4ac, sun: 0xb8c4d0, sunI: 0.55,
  hemiSky: 0x8d99a8, hemiGround: 0x3f453f, hemiI: 1.2, fog: 0x8d979e, exposure: 0.9,
};

const SKY_VERT = /* glsl */`
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = /* glsl */`
  varying vec3 vWorldPos;
  uniform vec3 topColor;
  uniform vec3 horizonColor;
  uniform vec3 sunColor;
  uniform vec3 sunDir;
  uniform float cloudiness;
  uniform float uTime;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0; float a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 13.7; a *= 0.5; }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldPos);
    float h = clamp(dir.y, 0.0, 1.0);
    vec3 col = mix(horizonColor, topColor, pow(h, 0.65));

    float sd = max(dot(dir, sunDir), 0.0);
    col += sunColor * pow(sd, 400.0) * 1.4;
    col += sunColor * pow(sd, 10.0) * 0.18;

    vec2 uv = dir.xz / (dir.y + 0.32) * 0.6 + vec2(uTime * 0.0035, uTime * 0.0012);
    float n = fbm(uv * 1.8);
    float clouds = smoothstep(0.5, 0.72, n) * smoothstep(0.015, 0.2, dir.y) * cloudiness;
    vec3 cloudCol = mix(vec3(0.46, 0.48, 0.52), vec3(0.98, 0.95, 0.9), 0.6);
    col = mix(col, cloudCol, clouds * 0.62);

    // warm haze near the horizon
    col = mix(col, horizonColor, pow(1.0 - h, 5.0) * 0.35);
    gl_FragColor = vec4(col, 1.0);
  }
`;

function lerpColor(out, a, b, t) { return out.copy(a).lerp(b, t); }

export class Weather {
  constructor(scene, renderer, materials, campus, quality = 'high') {
    this.scene = scene;
    this.renderer = renderer;
    this.materials = materials;
    this.campus = campus;
    this.quality = quality;
    this.wet = 0;
    this.rain = 0;
    this.time = 0;

    this.uniforms = {
      topColor: { value: new THREE.Color(0x7d9ac2) },
      horizonColor: { value: new THREE.Color(0xf3dfc2) },
      sunColor: { value: new THREE.Color(0xffe7c4) },
      sunDir: { value: new THREE.Vector3(0.78, 0.46, 0.32).normalize() },
      cloudiness: { value: 0.35 },
      uTime: { value: 0 },
    };
    const skyGeo = new THREE.SphereGeometry(420, 32, 18);
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.sky = new THREE.Mesh(skyGeo, this.skyMat);
    this.sky.frustumCulled = false;
    scene.add(this.sky);

    scene.fog = new THREE.Fog(0xdcd4c4, 65, 195);

    this.sun = new THREE.DirectionalLight(0xffe7c4, 2.6);
    this.sun.position.set(70, 55, 40);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
    this.sun.shadow.camera.left = -90;
    this.sun.shadow.camera.right = 90;
    this.sun.shadow.camera.top = 90;
    this.sun.shadow.camera.bottom = -90;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 260;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.035;
    this.sun.target.position.set(0, 0, 12);
    scene.add(this.sun, this.sun.target);

    this.hemi = new THREE.HemisphereLight(0xc0d8ec, 0x6b5b45, 1.0);
    scene.add(this.hemi);

    this.ambient = new THREE.AmbientLight(0xffffff, 0.12);
    scene.add(this.ambient);

    // environment reflection, generated once from the sky
    this._makeEnvironment();

    // rain
    this.maxDrops = 1600;
    this.dropCount = quality === 'high' ? 1600 : 650;
    const positions = new Float32Array(this.maxDrops * 6);
    this.dropSpeed = new Float32Array(this.maxDrops);
    for (let i = 0; i < this.maxDrops; i++) {
      const x = (Math.random() - 0.5) * 70;
      const z = (Math.random() - 0.5) * 70;
      const y = Math.random() * 20;
      positions[i * 6 + 0] = x;
      positions[i * 6 + 1] = y;
      positions[i * 6 + 2] = z;
      positions[i * 6 + 3] = x + 0.05;
      positions[i * 6 + 4] = y + 0.55;
      positions[i * 6 + 5] = z;
      this.dropSpeed[i] = 18 + Math.random() * 12;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    rainGeo.setDrawRange(0, this.dropCount * 2);
    this.rainGeo = rainGeo;
    this.rainMat = new THREE.LineBasicMaterial({ color: 0xaebfd0, transparent: true, opacity: 0.35, depthWrite: false });
    this.rainMesh = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    scene.add(this.rainMesh);
  }

  _makeEnvironment() {
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      const envSky = new THREE.Mesh(
        new THREE.SphereGeometry(50, 24, 14),
        new THREE.ShaderMaterial({
          uniforms: {
            topColor: { value: new THREE.Color(0x7d9ac2) },
            horizonColor: { value: new THREE.Color(0xf3dfc2) },
            sunColor: { value: new THREE.Color(0xffe7c4) },
            sunDir: { value: new THREE.Vector3(0.78, 0.46, 0.32).normalize() },
            cloudiness: { value: 0.3 },
            uTime: { value: 0 },
          },
          vertexShader: SKY_VERT,
          fragmentShader: SKY_FRAG,
          side: THREE.BackSide,
        })
      );
      envScene.add(envSky);
      const ground = new THREE.Mesh(
        new THREE.CircleGeometry(40, 24),
        new THREE.MeshBasicMaterial({ color: 0x6a6a58 })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = -3;
      envScene.add(ground);
      const rt = pmrem.fromScene(envScene, 0.04, 0.1, 100);
      this.scene.environment = rt.texture;
      this.envRT = rt;
      pmrem.dispose();
      envSky.geometry.dispose();
      envSky.material.dispose();
      ground.geometry.dispose();
      ground.material.dispose();
    } catch (err) {
      console.warn('Environment map unavailable', err);
    }
  }

  setQuality(q) {
    this.quality = q;
    this.dropCount = q === 'high' ? 1600 : 650;
    this.rainGeo.setDrawRange(0, this.dropCount * 2);
    this.sun.shadow.mapSize.set(q === 'high' ? 2048 : 1024, q === 'high' ? 2048 : 1024);
    if (this.sun.shadow.map) {
      this.sun.shadow.map.dispose();
      this.sun.shadow.map = null;
    }
  }

  _palette(progress) {
    const keys = PALETTES;
    let i = 0;
    while (i < keys.length - 2 && progress > keys[i + 1].p) i++;
    const a = keys[i];
    const b = keys[i + 1];
    const t = clamp((progress - a.p) / (b.p - a.p || 1), 0, 1);
    const mix = (k) => lerp(a[k], b[k], t);
    const mixColor = (k) => new THREE.Color(a[k]).lerp(new THREE.Color(b[k]), t);
    return {
      top: mixColor('top'), horizon: mixColor('horizon'), sun: mixColor('sun'),
      sunI: mix('sunI'), hemiSky: mixColor('hemiSky'), hemiGround: mixColor('hemiGround'),
      hemiI: mix('hemiI'), fog: mixColor('fog'), exposure: mix('exposure'),
      sunDir: new THREE.Vector3(...a.sunDir).lerp(new THREE.Vector3(...b.sunDir), t).normalize(),
    };
  }

  update(dt, progress, camera) {
    this.time += dt;
    this.uniforms.uTime.value = this.time;
    this.rain = rainAmount(progress);
    const raining = this.rain > 0.02;
    this.wet = damp(this.wet, this.rain, this.rain > this.wet ? 1.2 : 0.16, dt);

    const pal = this._palette(progress);
    const r = smoothstep(0, 1, this.rain) * 0.82;

    const top = lerpColor(new THREE.Color(), pal.top, new THREE.Color(RAIN_PALETTE.top), r);
    const horizon = lerpColor(new THREE.Color(), pal.horizon, new THREE.Color(RAIN_PALETTE.horizon), r);
    const sunCol = lerpColor(new THREE.Color(), pal.sun, new THREE.Color(RAIN_PALETTE.sun), r);
    const fog = lerpColor(new THREE.Color(), pal.fog, new THREE.Color(RAIN_PALETTE.fog), r);
    const hemiSky = lerpColor(new THREE.Color(), pal.hemiSky, new THREE.Color(RAIN_PALETTE.hemiSky), r);
    const hemiGround = lerpColor(new THREE.Color(), pal.hemiGround, new THREE.Color(RAIN_PALETTE.hemiGround), r);

    this.uniforms.topColor.value.copy(top);
    this.uniforms.horizonColor.value.copy(horizon);
    this.uniforms.sunColor.value.copy(sunCol);
    this.uniforms.sunDir.value.copy(pal.sunDir);
    this.uniforms.cloudiness.value = lerp(0.42 + 0.14 * Math.sin(progress * 5), 1.0, r);

    this.sun.color.copy(sunCol);
    this.sun.intensity = lerp(pal.sunI, RAIN_PALETTE.sunI, r);
    this.sun.position.copy(pal.sunDir).multiplyScalar(110).add(new THREE.Vector3(0, 0, 12));
    this.hemi.color.copy(hemiSky);
    this.hemi.groundColor.copy(hemiGround);
    this.hemi.intensity = lerp(pal.hemiI, RAIN_PALETTE.hemiI, r);
    this.ambient.intensity = lerp(0.12, 0.26, r);

    this.scene.fog.color.copy(fog);
    this.scene.fog.near = lerp(65, 34, r);
    this.scene.fog.far = lerp(195, 130, r);
    this.renderer.toneMappingExposure = lerp(pal.exposure, RAIN_PALETTE.exposure, r);

    // wet pavement
    for (const [mat, orig] of this.materials.wetOriginals) {
      mat.roughness = lerp(orig.roughness, 0.18, this.wet);
      mat.metalness = lerp(orig.metalness, 0.18, this.wet);
      mat.color.copy(orig.color).multiplyScalar(1 - this.wet * 0.16);
      mat.envMapIntensity = 1 + this.wet * 1.1;
    }
    this.materials.puddle.opacity = this.wet * 0.55;
    this.campus.puddles.visible = this.wet > 0.02;

    // rain streaks
    this.rainMesh.visible = raining;
    this.rainMat.opacity = this.rain * 0.4;
    if (raining) {
      const pos = this.rainGeo.getAttribute('position');
      const arr = pos.array;
      const cx = camera.position.x;
      const cz = camera.position.z;
      for (let i = 0; i < this.dropCount; i++) {
        const k = i * 6;
        let x = arr[k];
        let y = arr[k + 1] - this.dropSpeed[i] * dt;
        let z = arr[k + 2];
        if (y < 0) {
          y += 20;
          x = cx + (Math.random() - 0.5) * 70;
          z = cz + (Math.random() - 0.5) * 70;
        }
        if (Math.abs(x - cx) > 36) x = cx + (Math.random() - 0.5) * 70;
        if (Math.abs(z - cz) > 36) z = cz + (Math.random() - 0.5) * 70;
        arr[k] = x; arr[k + 1] = y; arr[k + 2] = z;
        arr[k + 3] = x + 0.04; arr[k + 4] = y + 0.55; arr[k + 5] = z;
      }
      pos.needsUpdate = true;
    }
  }
}
