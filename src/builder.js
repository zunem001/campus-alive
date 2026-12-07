// PartBuilder collects lots of small architectural pieces and merges them by
// material at the end. Fewer draw calls, more detail per building.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PI = Math.PI;

function scaleBoxUV(geo, w, h, d, tilesPerMeter = 0.5) {
  const uv = geo.getAttribute('uv');
  if (!uv) return;
  // BoxGeometry face order: +x, -x, +y, -y, +z, -z (4 verts each)
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = dims[f];
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, uv.getX(k) * su * tilesPerMeter, uv.getY(k) * sv * tilesPerMeter);
    }
  }
  uv.needsUpdate = true;
}

export class PartBuilder {
  constructor() {
    this.buckets = new Map();
  }

  bucket(material, shadow = true, receive = true) {
    if (!this.buckets.has(material)) this.buckets.set(material, { geos: [], shadow, receive });
    return this.buckets.get(material);
  }

  add(geometry, material, x = 0, y = 0, z = 0, {
    rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1,
    shadow = true, receive = true, uvDims = null, uvScale = 0,
  } = {}) {
    if (uvScale && uvDims) scaleBoxUV(geometry, uvDims.w, uvDims.h, uvDims.d, uvScale);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(sx, sy, sz)
    );
    geometry.applyMatrix4(m);
    const b = this.bucket(material, shadow, receive);
    b.geos.push(geometry.index ? geometry.toNonIndexed() : geometry);
    return this;
  }

  box(w, h, d, material, x, y, z, opts = {}) {
    const { bevel = 0, uvScale = 0, ...rest } = opts;
    const geo = bevel > 0
      ? new RoundedBoxGeometry(w, h, d, 2, Math.min(bevel, Math.min(w, h, d) * 0.35))
      : new THREE.BoxGeometry(w, h, d);
    return this.add(geo, material, x, y, z, { ...rest, uvDims: { w, h, d }, uvScale: bevel > 0 ? 0 : uvScale });
  }

  // A box with a small bevel; good for hero details and trim.
  trim(w, h, d, material, x, y, z, opts = {}) {
    return this.box(w, h, d, material, x, y, z, { ...opts, bevel: opts.bevel ?? 0.035, uvScale: 0 });
  }

  cylinder(rt, rb, h, seg, material, x, y, z, opts = {}) {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), material, x, y, z, opts);
  }

  cone(r, h, seg, material, x, y, z, opts = {}) {
    return this.add(new THREE.ConeGeometry(r, h, seg), material, x, y, z, opts);
  }

  sphere(r, ws, hs, material, x, y, z, opts = {}) {
    return this.add(new THREE.SphereGeometry(r, ws, hs), material, x, y, z, opts);
  }

  torus(r, tube, rs, ts, arc, material, x, y, z, opts = {}) {
    return this.add(new THREE.TorusGeometry(r, tube, rs, ts, arc), material, x, y, z, opts);
  }

  plane(w, h, material, x, y, z, opts = {}) {
    const { uvScale = 0, ...rest } = opts;
    const geo = new THREE.PlaneGeometry(w, h);
    if (uvScale) {
      const uv = geo.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * uvScale, uv.getY(i) * h * uvScale);
    }
    return this.add(geo, material, x, y, z, { rx: -PI / 2, ...rest });
  }

  finish(parent, name = 'merged') {
    const group = new THREE.Group();
    group.name = name;
    for (const [material, b] of this.buckets) {
      if (!b.geos.length) continue;
      const merged = mergeGeometries(b.geos, false);
      b.geos.forEach((g) => g.dispose());
      if (!merged) {
        console.warn('Could not merge geometry for', material.name || material.type);
        continue;
      }
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = b.shadow && !material.transparent;
      mesh.receiveShadow = b.receive;
      mesh.name = `${name}:${material.name || material.type}`;
      group.add(mesh);
    }
    parent.add(group);
    this.buckets.clear();
    return group;
  }
}
