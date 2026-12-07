// ── The campus: architecture, interiors, props, greenery. All procedural. ──
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as TX from './textures.js';
import { PALETTE as P, LAYOUT as L, SHELTERS, SCHOOL_NAME } from './config.js';

const V3 = (x,y,z)=>new THREE.Vector3(x,y,z);

export function buildWorld(scene){
  const world = {
    group: new THREE.Group(),
    colliders: [],     // AABBs {x1,z1,x2,z2}
    circles: [],       // {x,z,r}
    seats: [],         // {x,z,ry,kind,occupied}
    hoops: L.hoops,
    wet: [],           // materials that get glossy+darker when raining
    clock: null,       // {hour:[meshes], minute:[meshes]}
    lecturerPos: V3(-30, 0, -30.6),
    busDoor: V3(12.2, 0, 57),
  };
  scene.add(world.group);
  const G = world.group;

  // ---------- materials ----------
  const brickTex = TX.brickTexture(); brickTex.repeat.set(3,2);
  const matBrick   = new THREE.MeshStandardMaterial({ map: brickTex, roughness: .92 });
  const matBrickDark = new THREE.MeshStandardMaterial({ map: TX.brickTexture('#8f4130','#c9b8a8'), roughness: .92 });
  const matPlaster = new THREE.MeshStandardMaterial({ color: P.cream, roughness: .85 });
  const matTimber  = new THREE.MeshStandardMaterial({ map: TX.woodTexture(), roughness: .8 });
  const matTimberD = new THREE.MeshStandardMaterial({ map: TX.woodTexture('#7c5a3a'), roughness: .8 });
  const matIndigo  = new THREE.MeshStandardMaterial({ color: P.indigo, roughness: .55, metalness: .25 });
  const matIndigoD = new THREE.MeshStandardMaterial({ color: P.indigoDark, roughness: .6, metalness: .2 });
  const matGlass   = new THREE.MeshStandardMaterial({ color: 0x9fc0dd, roughness: .12, metalness: .55, transparent: true, opacity: .62 });
  const matRoof    = new THREE.MeshStandardMaterial({ map: TX.roofTileTexture(), roughness: .85 });
  const matIron    = new THREE.MeshStandardMaterial({ color: 0x2a2d36, roughness: .5, metalness: .6 });
  const matStone   = new THREE.MeshStandardMaterial({ color: 0xb9b2a4, roughness: .9 });

  function M(geo, mat, x,y,z, opts={}){
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x,y,z);
    if (opts.ry) m.rotation.y = opts.ry;
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.rz) m.rotation.z = opts.rz;
    m.castShadow = opts.cast !== false;
    m.receiveShadow = opts.recv !== false;
    G.add(m);
    return m;
  }
  function box(w,h,d,mat,x,y,z,opts){ return M(new THREE.BoxGeometry(w,h,d), mat,x,y,z,opts); }
  function col(x1,z1,x2,z2){ world.colliders.push({ x1:Math.min(x1,x2), z1:Math.min(z1,z2), x2:Math.max(x1,x2), z2:Math.max(z1,z2) }); }
  function cir(x,z,r){ world.circles.push({x,z,r}); }

  // wall running along X (fixed z) with optional door gap
  function wallX(z, x1, x2, h, t, mat, door){
    if (!door){ box(x2-x1, h, t, mat, (x1+x2)/2, h/2, z); col(x1, z-t/2, x2, z+t/2); return; }
    const [d1,d2,dh] = door;
    box(d1-x1, h, t, mat, (x1+d1)/2, h/2, z);
    box(x2-d2, h, t, mat, (d2+x2)/2, h/2, z);
    if (dh < h) box(d2-d1, h-dh, t, mat, (d1+d2)/2, dh+(h-dh)/2, z);
    col(x1, z-t/2, d1, z+t/2); col(d2, z-t/2, x2, z+t/2);
  }
  // wall running along Z (fixed x) with optional door gap
  function wallZ(x, z1, z2, h, t, mat, door){
    if (!door){ box(t, h, z2-z1, mat, x, h/2, (z1+z2)/2); col(x-t/2, z1, x+t/2, z2); return; }
    const [d1,d2,dh] = door;
    box(t, h, d1-z1, mat, x, h/2, (z1+d1)/2);
    box(t, h, z2-d2, mat, x, h/2, (d2+z2)/2);
    if (dh < h) box(t, h-dh, d2-d1, mat, x, dh+(h-dh)/2, (d1+d2)/2);
    col(x-t/2, z1, x+t/2, d1); col(x-t/2, d2, x+t/2, z2);
  }
  function windowPane(x,y,z,ry,w,h){
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w+.24,h+.24,.14), matTimberD);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w,h,.06), matGlass);
    glass.position.z = .06;
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(.06,h,.1), matTimberD); bar1.position.z=.09;
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(w,.06,.1), matTimberD); bar2.position.z=.09;
    g.add(frame,glass,bar1,bar2);
    g.position.set(x,y,z); g.rotation.y = ry;
    g.traverse(o=>{ if(o.isMesh){o.castShadow=true;} });
    G.add(g);
  }

  // ---------- ground, road, paths ----------
  const matGrass = new THREE.MeshStandardMaterial({ map: TX.grassTexture(), roughness: .95 });
  const ground = M(new THREE.PlaneGeometry(420,420), matGrass, 0,0,10, {rx:-Math.PI/2, cast:false});
  ground.receiveShadow = true;

  const matPath = new THREE.MeshStandardMaterial({ map: TX.pathTexture(), roughness: .9 });
  world.wet.push({ mat: matPath, rough: .9 });
  function pathRect(x1,z1,x2,z2,y=0.02){
    const w = Math.abs(x2-x1)||3, d = Math.abs(z2-z1)||3;
    const t = matPath.clone(); t.map = TX.pathTexture(); t.map.repeat.set(Math.max(1,w/6), Math.max(1,d/6));
    world.wet.push({ mat: t, rough: .9 });
    const m = M(new THREE.PlaneGeometry(w,d), t, (x1+x2)/2, y, (z1+z2)/2, {rx:-Math.PI/2, cast:false});
    m.receiveShadow = true; return m;
  }
  // main axis: gate → courtyard, plus spokes
  pathRect(-2.5, 15, 2.5, 70);            // main path
  pathRect(-30, 13, 30, 17);              // courtyard E-W walk
  pathRect(-31, -6, -29, 15);             // lecture spur
  pathRect(34, -14, 38, 10);              // library spur (x 34..38)
  pathRect(2, 24, 18, 28);                // café spur — hmm keep simple below
  pathRect(-24, 16, -36, 22);             // basketball spur
  pathRect(12, 44, 16, 58);               // bus bay spur
  pathRect(20, 30, 38, 34);               // parking spur
  pathRect(-2, -40, 2, -4);               // north path to pitch
  // courtyard plaza (circle)
  const plaza = M(new THREE.CircleGeometry(L.courtyard.r, 40), matPath.clone(), 0, .03, L.courtyard.z, {rx:-Math.PI/2, cast:false});
  plaza.material.map = TX.pathTexture('#d8c8a8'); plaza.material.map.repeat.set(5,5);
  world.wet.push({ mat: plaza.material, rough: .9 }); plaza.receiveShadow = true;

  // road out of the gate
  const matAsphalt = new THREE.MeshStandardMaterial({ map: TX.asphaltTexture(), roughness: .95 });
  world.wet.push({ mat: matAsphalt, rough: .95 });
  const road = M(new THREE.PlaneGeometry(L.road.halfW*2, L.road.z1-L.road.z0+6), matAsphalt, 0, .025, (L.road.z0+L.road.z1)/2+2, {rx:-Math.PI/2, cast:false});
  road.receiveShadow = true;
  // sidewalks
  pathRect(-6.5, 70, -4.2, 118, .03); pathRect(4.2, 70, 6.5, 118, .03);
  // centre dashes + edge lines
  for (let z=80; z<118; z+=5) box(.18,.02,2.4, new THREE.MeshStandardMaterial({color:P.line,roughness:.7}), 0,.045,z,{cast:false});
  // zebra crossing at the gate
  const matLine = new THREE.MeshStandardMaterial({ color: P.line, roughness: .65 });
  world.wet.push({ mat: matLine, rough: .65 });
  for (let x=-3.4; x<=3.4; x+=1.2) box(.55,.02,5.4, matLine, x,.045,74,{cast:false});
  box(7.6,.02,.4, matLine, 0,.045,70.6,{cast:false});
  box(7.6,.02,.4, matLine, 0,.045,77.6,{cast:false});
  // yield sign near gate
  M(new THREE.CylinderGeometry(.05,.05,2.6,6), matIron, 5.4,1.3,79);
  const ysg = M(new THREE.CircleGeometry(.5,3), new THREE.MeshStandardMaterial({color:0xc84a3c,roughness:.5}), 5.4,2.5,79,{ry:Math.PI});
  ysg.rotation.z = Math.PI;

  // ---------- perimeter wall + iron fence ----------
  const WH = 2.4;
  wallZ(-L.wall.x, L.wall.zN, L.wall.zS, WH, .6, matBrick);
  wallZ( L.wall.x, L.wall.zN, L.wall.zS, WH, .6, matBrick);
  wallX(L.wall.zN, -L.wall.x, L.wall.x, WH, .6, matBrick);
  wallX(L.wall.zS, -L.wall.x, -L.gate.halfW, WH, .6, matBrick);
  wallX(L.wall.zS,  L.gate.halfW,  L.wall.x, WH, .6, matBrick);
  // coping
  box(2*L.wall.x+1,.25,1, matStone, 0, WH+.12, L.wall.zN, {cast:false});

  // ---------- GATE ----------
  for (const s of [-1,1]){
    box(1.7,4.6,1.7, matBrickDark, s*L.gate.halfW, 2.3, L.gate.z);
    box(2.1,.35,2.1, matStone, s*L.gate.halfW, 4.75, L.gate.z);
    M(new THREE.SphereGeometry(.3,10,8), new THREE.MeshStandardMaterial({color:0xffe9b0, emissive:0xffdf9e, emissiveIntensity:.4, roughness:.4}), s*L.gate.halfW, 5.2, L.gate.z);
    col(s*L.gate.halfW-1, L.gate.z-1, s*L.gate.halfW+1, L.gate.z+1);
  }
  // iron gate leaves (open)
  function gateLeaf(x, z, ry){
    const g = new THREE.Group();
    const frameM = matIron;
    const top = new THREE.Mesh(new THREE.BoxGeometry(5.6,.12,.12), frameM); top.position.set(2.8,2.1,0);
    const bot = new THREE.Mesh(new THREE.BoxGeometry(5.6,.12,.12), frameM); bot.position.set(2.8,.35,0);
    g.add(top,bot);
    for (let i=0;i<9;i++){
      const b = new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,2.1,6), frameM);
      b.position.set(.4+i*.6, 1.2, 0);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(.07,.22,6), frameM);
      tip.position.set(.4+i*.6, 2.35, 0);
      g.add(b,tip);
    }
    g.position.set(x,0,z); g.rotation.y = ry;
    g.traverse(o=>{if(o.isMesh)o.castShadow=true;});
    G.add(g);
  }
  gateLeaf(-L.gate.halfW+.8, L.gate.z+.2, -1.9);
  gateLeaf( L.gate.halfW-.8, L.gate.z+.2, 1.9+Math.PI);
  // fence railings along z=70 walls
  const barGeo = new THREE.CylinderGeometry(.04,.04,1.1,5);
  const barCount = Math.floor((L.wall.x-6)/.7)*2;
  const bars = new THREE.InstancedMesh(barGeo, matIron, barCount);
  bars.castShadow = true;
  let bi=0; const dummy = new THREE.Object3D();
  for (const s of [-1,1]) for (let x=7; x<L.wall.x; x+=.7){
    dummy.position.set(s*x, WH+.55+.25, L.wall.zS); dummy.updateMatrix();
    if (bi<barCount) bars.setMatrixAt(bi++, dummy.matrix);
  }
  bars.count = bi; G.add(bars);

  // school sign by the road
  {
    const sx=10.5, sz=84;
    M(new THREE.CylinderGeometry(.12,.14,2.6,8), matTimberD, sx-2.2,1.3,sz);
    M(new THREE.CylinderGeometry(.12,.14,2.6,8), matTimberD, sx+2.2,1.3,sz);
    const sign = M(new THREE.BoxGeometry(5.4,1.7,.18), [matTimberD,matTimberD,matTimberD,matTimberD,
      new THREE.MeshStandardMaterial({map:TX.signTexture(SCHOOL_NAME),roughness:.7}), matTimberD], sx,2.6,sz);
    sign.castShadow = true;
    cir(sx,sz,.4);
  }

  // ---------- LECTURE HALL + CLOCK TOWER + BRIDGE ----------
  {
    const {x1,z1,x2,z2,h} = L.lecture;
    const w = x2-x1, d = z2-z1, cx=(x1+x2)/2, cz=(z1+z2)/2;
    // walls (t=.45)
    wallX(z1, x1, x2, h, .45, matBrick);                                  // north
    wallX(z2, x1, x2, h, .45, matBrick, [-31.2,-28.8,3.2]);               // south, door
    wallZ(x1, z1, z2, h, .45, matBrick);                                  // west
    wallZ(x2, z1, z2, h, .45, matBrick, [-23.2,-20.8,3.0]);               // east, bridge door
    // gable roof (ridge along x at cz)
    const rise = 3.1, half = d/2;
    const slope = Math.hypot(rise, half);
    const ang = Math.atan2(rise, half);
    for (const s of [-1,1]){
      const r = box(w+.9, .22, slope+.5, matRoof, cx, h+rise/2, cz + s*half/2);
      r.rotation.x = s*ang;
    }
    // gable ends
    const shape = new THREE.Shape();
    shape.moveTo(-half,0); shape.lineTo(half,0); shape.lineTo(0,rise); shape.closePath();
    const gable = new THREE.ShapeGeometry(shape);
    for (const s of [-1,1]){
      const m = M(gable, matBrickDark, cx + s*w/2, h, cz, {ry: s*Math.PI/2});
      m.material.side = THREE.DoubleSide;
    }
    // ceiling + interior floor
    box(w-.4,.2,d-.4, matPlaster, cx, h-.1, cz, {cast:false});
    const floorM = new THREE.MeshStandardMaterial({ map: TX.woodTexture('#b98d5f'), roughness:.7 });
    world.wet.push({mat:floorM, rough:.7});
    const fl = M(new THREE.PlaneGeometry(w-.5,d-.5), floorM, cx,.06,cz,{rx:-Math.PI/2,cast:false});
    fl.receiveShadow = true;
    // facade windows (south + west + east above bridge)
    for (let i=0;i<5;i++) windowPane(x1+3.2+i*6.4, 4.6, z2+.26, 0, 2.0, 2.6);
    for (let i=0;i<3;i++) windowPane(x1-.26, 4.6, z1+4+i*8, -Math.PI/2, 2.0, 2.6);
    for (let i=0;i<2;i++) windowPane(x2+.26, 6.4, z1+5+i*9, Math.PI/2, 1.8, 2.2);
    // entrance portico: columns + indigo canopy + worn steps
    for (const s of [-1,1]) M(new THREE.CylinderGeometry(.28,.32,3.4,10), matStone, -30+s*2.2, 1.7, z2+1.6);
    box(6.4,.3,3.4, matIndigo, -30, 3.6, z2+1.5);
    box(5.6,.16,1, matStone, -30,.08, z2+2.6, {cast:false});
    box(5.0,.16,.9, matStone, -30,.22, z2+2.0, {cast:false});
    // banners
    const banT = TX.bannerTexture('LECTURE THEATRE');
    for (const s of [-1,1]) M(new THREE.PlaneGeometry(1.1,3.4), new THREE.MeshStandardMaterial({map:banT,side:THREE.DoubleSide,roughness:.8}), -30+s*3.6, 5.4, z2+.3, {cast:false});
    // interior: stage, podium, board
    box(16,.55,3.2, matTimberD, -30,.27, z1+2.2);
    box(1.1,1.25,.8, matTimber, -30,1.15, z1+2.6);
    const board = M(new THREE.PlaneGeometry(9,3.6), new THREE.MeshStandardMaterial({map:TX.boardTexture(),roughness:.9}), -30, 3.4, z1+.3, {cast:false});
    // ceiling light strips (emissive)
    const stripM = new THREE.MeshStandardMaterial({color:0xfff4dc, emissive:0xffeecb, emissiveIntensity:.9});
    for (const s of [-1,1]) box(10,.1,.5, stripM, -30+s*3.4, h-.35, cz, {cast:false});
    // interior lights so the room reads at any hour
    for (const [lx,lz] of [[-30,-14],[-30,-27]]){
      const pl = new THREE.PointLight(0xffe6c0, 60, 42, 1.8);
      pl.position.set(lx, h-1.2, lz);
      G.add(pl);
    }
    // seats: merged geometry, instanced
    const seatGeos = [];
    const pan = new THREE.BoxGeometry(.54,.07,.5); pan.translate(0,.46,0);
    const back = new THREE.BoxGeometry(.54,.52,.07); back.translate(0,.75,.24);
    const legL = new THREE.BoxGeometry(.06,.46,.5); legL.translate(-.27,.23,0);
    const legR = new THREE.BoxGeometry(.06,.46,.5); legR.translate(.27,.23,0);
    const seatGeo = mergeGeometries([pan,back,legL,legR]);
    const rows = [-13.5,-16.5,-19.5,-22.5,-25.5,-28];
    const colsX = [-42,-38.6,-35.2,-31.8,-28.4,-25,-21.6];
    const n = rows.length*colsX.length;
    const seatMesh = new THREE.InstancedMesh(seatGeo, matIndigoD, n);
    seatMesh.castShadow = true; seatMesh.receiveShadow = true;
    let si=0;
    for (const z of rows) for (const x of colsX){
      dummy.position.set(x,.06,z); dummy.rotation.set(0,0,0); dummy.updateMatrix();
      seatMesh.setMatrixAt(si, dummy.matrix);
      world.seats.push({ x, z:z+.05, ry:Math.PI, kind:'lecture', occupied:false });
      si++;
    }
    G.add(seatMesh);
    // colliders for stage & podium
    col(-38, z1+.4, -22, z1+3.8);
    col(-30.8, z1+2, -29.2, z1+3.2);
  }

  // clock tower
  {
    const {x,z,w,h} = L.tower;
    box(w+.8, 1.2, w+.8, matStone, x, .6, z);
    const shaft = box(w, h, w, matBrick, x, h/2+1, z);
    // corner buttresses
    for (const sx of [-1,1]) for (const sz of [-1,1])
      box(.9, h*.55, .9, matBrickDark, x+sx*(w/2+.2), h*.275+1, z+sz*(w/2+.2));
    // cornice + pyramid roof + finial
    box(w+1.2,.6,w+1.2, matStone, x, h+1.3, z);
    const roof = M(new THREE.ConeGeometry(w*.78, 4.6, 4), matIndigo, x, h+1.6+2.3, z, {ry:Math.PI/4});
    M(new THREE.SphereGeometry(.35,8,8), matIndigoD, x, h+6.6, z);
    M(new THREE.ConeGeometry(.12,1.2,6), matIndigoD, x, h+7.4, z);
    // clock faces (4 sides) + hands
    const faceT = TX.clockFaceTexture();
    const faceM = new THREE.MeshStandardMaterial({map:faceT, roughness:.6});
    const hands = { hour: [], minute: [] };
    const faceY = h-3.4;
    const sides = [ [0, w/2+.06, 0], [0, -w/2-.06, Math.PI], [w/2+.06, 0, Math.PI/2], [-w/2-.06, 0, -Math.PI/2] ];
    for (const [ox,oz,ry] of sides){
      const f = M(new THREE.CircleGeometry(1.5,24), faceM, x+ox, faceY, z+oz, {ry, cast:false});
      const hg = new THREE.Group(); hg.position.set(x+ox*1.02, faceY, z+oz*1.02); hg.rotation.y = ry;
      const hm = new THREE.Mesh(new THREE.BoxGeometry(.09,.85,.04), new THREE.MeshStandardMaterial({color:0x22242c}));
      hm.geometry.translate(0,.38,0); hm.position.z=.08;
      const mm = new THREE.Mesh(new THREE.BoxGeometry(.07,1.25,.04), new THREE.MeshStandardMaterial({color:0x22242c}));
      mm.geometry.translate(0,.56,0); mm.position.z=.12;
      hg.add(hm,mm); G.add(hg);
      hands.hour.push(hm); hands.minute.push(mm);
    }
    world.clock = hands;
    col(x-w/2-.6, z-w/2-.6, x+w/2+.6, z+w/2+.6);
  }

  // blue covered bridge (hall east wall → tower west face), y≈4.2
  {
    const y = 4.2, z = -22, x1 = -14, x2 = .6;
    box(x2-x1+.6, .25, 3, matTimberD, (x1+x2)/2, y, z);
    const roof = box(x2-x1+.8, .18, 3.6, matIndigo, (x1+x2)/2, y+2.3, z);
    for (const s of [-1,1]){
      const side = box(x2-x1+.6, .9, .12, matIndigoD, (x1+x2)/2, y+.6, z+s*1.5);
      // posts
      for (let x=x1+1; x<x2; x+=2.4) box(.16, 2.3, .16, matTimberD, x, y+1.15, z+s*1.42);
    }
    // gable strip on top + dark doorway where it meets the tower
    box(x2-x1+.8, .5, .3, matIndigoD, (x1+x2)/2, y+2.6, z);
    M(new THREE.PlaneGeometry(2.0,2.1), new THREE.MeshStandardMaterial({color:0x1d2230, roughness:.9}),
      x2-.02, y+1.3, z, {ry:-Math.PI/2, cast:false});
  }

  // ---------- LIBRARY ----------
  {
    const {x1,z1,x2,z2,h} = L.library;
    const w=x2-x1, d=z2-z1, cx=(x1+x2)/2, cz=(z1+z2)/2;
    const libFac = TX.facadeTexture('#e6d9bd', 5, 2, '#33456b', '#f4eeda', '#a8c0dc');
    const matLib = new THREE.MeshStandardMaterial({ map: libFac, roughness: .85 });
    wallX(z1, x1, x2, h, .45, matLib);
    wallX(z2, x1, x2, h, .45, matLib, [34.8,37.2,3.2]);
    wallZ(x1, z1, z2, h, .45, matLib);
    wallZ(x2, z1, z2, h, .45, matLib);
    // flat indigo roof + parapet + skylights
    box(w+.7,.4,d+.7, matIndigo, cx, h+.2, cz);
    box(w+.7,.7,.3, matIndigoD, cx, h+.55, z1-.2,{cast:false});
    box(w+.7,.7,.3, matIndigoD, cx, h+.55, z2+.2,{cast:false});
    const skyM = new THREE.MeshStandardMaterial({color:0xbfe0f0, emissive:0x9fc8e8, emissiveIntensity:.5, roughness:.2});
    for (let i=0;i<3;i++) box(4,.5,2.2, skyM, x1+5+i*8, h+.5, cz, {cast:false});
    // portico
    for (const s of [-1,1]) M(new THREE.CylinderGeometry(.26,.3,3.2,10), matStone, 36+s*2, 1.6, z2+1.5);
    box(5.6,.28,3, matIndigo, 36, 3.45, z2+1.4);
    // interior: shelves + study tables
    const floorM = new THREE.MeshStandardMaterial({ map: TX.woodTexture('#c19a6b'), roughness:.75 });
    world.wet.push({mat:floorM,rough:.75});
    const fl = M(new THREE.PlaneGeometry(w-.5,d-.5), floorM, cx,.06,cz,{rx:-Math.PI/2,cast:false}); fl.receiveShadow=true;
    box(w-.4,.2,d-.4, matPlaster, cx, h-.1, cz, {cast:false});
    const shelfGeo = new THREE.BoxGeometry(3,2.2,1);
    const shelfM = new THREE.MeshStandardMaterial({ map: TX.woodTexture('#8a6b45'), roughness:.8 });
    const shelves = new THREE.InstancedMesh(shelfGeo, shelfM, 6);
    shelves.castShadow = true;
    let k=0;
    for (const zz of [-24,-30]) for (const xx of [27,34,41]){
      dummy.position.set(xx,1.16,zz); dummy.rotation.set(0,0,0); dummy.updateMatrix();
      shelves.setMatrixAt(k++, dummy.matrix);
      col(xx-1.5, zz-.5, xx+1.5, zz+.5);
    }
    // books colour bands on shelves
    const bookM = new THREE.MeshStandardMaterial({color:0x7a5aa0, roughness:.9});
    G.add(shelves);
    // study tables + chairs
    const tableSeat = (tx,tz)=>{
      box(2.4,.1,1.2, matTimber, tx,.78,tz);
      for (const sx of [-1,1]) for (const sz of [-1,1]) box(.1,.75,.1, matTimberD, tx+sx*1.05,.38,tz+sz*.5);
      col(tx-1.2,tz-.6,tx+1.2,tz+.6);
      world.seats.push({x:tx-.7,z:tz+1,ry:Math.PI,kind:'table',occupied:false});
      world.seats.push({x:tx+.7,z:tz+1,ry:Math.PI,kind:'table',occupied:false});
      world.seats.push({x:tx-.7,z:tz-1,ry:0,kind:'table',occupied:false});
      world.seats.push({x:tx+.7,z:tz-1,ry:0,kind:'table',occupied:false});
    };
    tableSeat(28,-19); tableSeat(42,-19);
    // ceiling strips
    const stripM = new THREE.MeshStandardMaterial({color:0xfff4dc, emissive:0xffeecb, emissiveIntensity:.8});
    box(8,.1,.5, stripM, cx, h-.35, cz-.0, {cast:false});
    for (const [lx,lz] of [[30,-20],[42,-28]]){
      const pl = new THREE.PointLight(0xffe6c0, 45, 36, 1.8);
      pl.position.set(lx, h-1.1, lz);
      G.add(pl);
    }
  }

  // ---------- CAFETERIA + terrace ----------
  {
    const {x1,z1,x2,z2,h} = L.cafe;
    const w=x2-x1, d=z2-z1, cx=(x1+x2)/2, cz=(z1+z2)/2;
    const cafeFac = TX.facadeTexture('#c96f4a', 4, 1, '#2c3a55', '#e8dcc8', '#9fc0dd');
    const matCafe = new THREE.MeshStandardMaterial({ map: cafeFac, roughness: .85 });
    wallX(z1, x1, x2, h, .45, matCafe);
    wallX(z2, x1, x2, h, .45, matCafe);
    wallZ(x1, z1, z2, h, .45, matCafe, [32.8,35.2,3.0]);   // west door
    wallZ(x2, z1, z2, h, .45, matCafe);
    // big south windows
    for (let i=0;i<4;i++) windowPane(x1+3.4+i*6, 2.6, z2+.26, 0, 3.4, 2.6);
    // flat roof with timber trim + sign
    box(w+.8,.45,d+.8, matIndigo, cx, h+.22, cz);
    box(w+.8,.5,.35, matTimberD, cx, h+.6, z2+.3,{cast:false});
    const cs = M(new THREE.BoxGeometry(7,1.4,.2), [matTimberD,matTimberD,matTimberD,matTimberD,
      new THREE.MeshStandardMaterial({map:TX.signTexture('CAFETERIA','hot lunch daily'),roughness:.7}), matTimberD], cx, h+1.3, z2+.2);
    // interior
    const floorM = new THREE.MeshStandardMaterial({ map: TX.pathTexture('#d8cbb2'), roughness:.6 });
    world.wet.push({mat:floorM,rough:.6});
    const fl = M(new THREE.PlaneGeometry(w-.5,d-.5), floorM, cx,.06,cz,{rx:-Math.PI/2,cast:false}); fl.receiveShadow=true;
    box(w-.4,.2,d-.4, matPlaster, cx, h-.1, cz, {cast:false});
    // serving counter along north wall
    box(18,1.1,1.2, matTimberD, cx, .55, z1+1.4);
    box(18,.08,1.5, matStone, cx, 1.14, z1+1.4, {cast:false});
    const glassG = box(18,.9,.06, matGlass, cx, 1.9, z1+1.0, {cast:false});
    col(cx-9, z1+.7, cx+9, z1+2.1);
    for (const [lx,lz] of [[26,30],[36,38]]){
      const pl = new THREE.PointLight(0xffe2b8, 45, 34, 1.8);
      pl.position.set(lx, h-1, lz);
      G.add(pl);
    }
    // menu board
    M(new THREE.PlaneGeometry(5,1.6), new THREE.MeshStandardMaterial({map:TX.boardTexture('MENU',['soup · pasta · salad','fruit · bread','hot drinks'],),roughness:.9}), cx, 3.6, z1+.3, {cast:false});
    // tables + stools
    const stoolGeo = mergeGeometries([
      (()=>{const g=new THREE.CylinderGeometry(.22,.22,.06,10); g.translate(0,.5,0); return g;})(),
      (()=>{const g=new THREE.CylinderGeometry(.05,.07,.5,8); g.translate(0,.25,0); return g;})(),
    ]);
    const stoolMesh = new THREE.InstancedMesh(stoolGeo, new THREE.MeshStandardMaterial({color:0x39598a,roughness:.6}), 24);
    stoolMesh.castShadow = true;
    let st=0;
    const tableAt = (tx,tz)=>{
      box(1.9,.09,1.0, matTimber, tx,.76,tz);
      for (const sx of [-1,1]) box(.09,.72,.09, matTimberD, tx+sx*.8,.38,tz);
      col(tx-1,tz-.55,tx+1,tz+.55);
      const spots = [[tx-.55,tz+.85,Math.PI],[tx+.55,tz+.85,Math.PI],[tx-.55,tz-.85,0],[tx+.55,tz-.85,0]];
      for (const [sx,sz,ry] of spots){
        dummy.position.set(sx,.06,sz); dummy.rotation.set(0,0,0); dummy.updateMatrix();
        if (st<24) stoolMesh.setMatrixAt(st++, dummy.matrix);
        world.seats.push({x:sx,z:sz,ry,kind:'table',occupied:false});
      }
    };
    for (const tz of [29.5, 37.5]) for (const tx of [23.5, 31, 38.5]) tableAt(tx,tz);
    G.add(stoolMesh);
    // terrace canopy (indigo) + outdoor tables
    for (const [px,pz] of [[1.5,38.5],[11.5,38.5],[1.5,45.5],[11.5,45.5]]){
      M(new THREE.CylinderGeometry(.12,.14,3,8), matTimberD, px,1.5,pz);
      cir(px,pz,.25);
    }
    box(11,.18,8, matIndigo, 6.5, 3.1, 42);
    box(11.4,.3,.4, matIndigoD, 6.5, 3.3, 38.1,{cast:false});
    const outTable = (tx,tz)=>{
      M(new THREE.CylinderGeometry(.7,.7,.07,12), matStone, tx,.75,tz);
      M(new THREE.CylinderGeometry(.07,.09,.75,8), matIron, tx,.37,tz);
      cir(tx,tz,.8);
      world.seats.push({x:tx-1.1,z:tz,ry:Math.PI/2,kind:'bench',occupied:false});
      world.seats.push({x:tx+1.1,z:tz,ry:-Math.PI/2,kind:'bench',occupied:false});
    };
    outTable(4,41); outTable(9,43.5); outTable(4,45);
  }

  // ---------- COURTUREN: fountain, colonnade, benches, boards, lamps ----------
  {
    // fountain
    const basin = M(new THREE.CylinderGeometry(3.4,3.6,.7,24), matStone, 0,.35,L.courtyard.z);
    M(new THREE.CylinderGeometry(3.1,3.1,.1,24), new THREE.MeshStandardMaterial({map:TX.waterTexture(),roughness:.15,metalness:.3}), 0,.72,L.courtyard.z,{cast:false});
    M(new THREE.CylinderGeometry(.35,.5,1.5,10), matStone, 0,1.1,L.courtyard.z);
    M(new THREE.SphereGeometry(.42,10,8), matStone, 0,1.95,L.courtyard.z);
    cir(0, L.courtyard.z, 3.9);
    // colonnade along z=28.5 (shelter) — columns kept clear of the main path
    for (const x of [-8,-4.8,4.8,8]) M(new THREE.CylinderGeometry(.18,.22,3.1,9), matTimber, x, 1.55, 28.5);
    box(18.5,.2,3.4, matIndigo, 0, 3.25, 28.5);
    box(18.5,.35,.3, matIndigoD, 0, 3.5, 27,{cast:false});
    // benches (merged geometry, placed individually)
    const benchGeo = mergeGeometries([
      (()=>{const g=new THREE.BoxGeometry(1.9,.09,.55); g.translate(0,.46,0); return g;})(),
      (()=>{const g=new THREE.BoxGeometry(1.9,.5,.08); g.translate(0,.78,-.26); return g;})(),
      (()=>{const g=new THREE.BoxGeometry(.1,.46,.5); g.translate(-.85,.23,0); return g;})(),
      (()=>{const g=new THREE.BoxGeometry(.1,.46,.5); g.translate(.85,.23,0); return g;})(),
    ]);
    const benchM = new THREE.MeshStandardMaterial({ map: TX.woodTexture('#b08050'), roughness:.75 });
    const benchSpots = [
      [-6, 8, 0], [6, 8, 0], [-12, 20, Math.PI/2], [12, 20, -Math.PI/2],
      [-8, -2, Math.PI], [26, 12, -Math.PI/2], [-24, 8, Math.PI/3],
      [20, 52, Math.PI], // near bus bay
    ];
    for (const [x,z,ry] of benchSpots){
      const b = M(benchGeo, benchM, x, 0, z, {ry});
      b.castShadow = true;
      // seat record: sit slightly forward of backrest
      const sx = x + Math.sin(ry)*0.15, sz = z + Math.cos(ry)*0.15;
      world.seats.push({x:sx, z:sz, ry, kind:'bench', occupied:false});
      cir(x, z, .5);
    }
    // notice boards
    const nbT = TX.noticeTexture();
    const nbM = new THREE.MeshStandardMaterial({map:nbT, roughness:.85});
    for (const [x,z,ry] of [[9,22,-.4],[-14,4,.5],[31,-8,0]]){
      M(new THREE.BoxGeometry(.14,2.4,.14), matTimberD, x-1.1,1.2,z);
      M(new THREE.BoxGeometry(.14,2.4,.14), matTimberD, x+1.1,1.2,z);
      M(new THREE.BoxGeometry(2.5,1.6,.12), [matTimberD,matTimberD,matTimberD,matTimberD,nbM,matTimberD], x,2.1,z,{ry});
      cir(x,z,.3);
    }
    // lamps along main path + road
    const lampM = new THREE.MeshStandardMaterial({color:0xfff0c8, emissive:0xffdf9e, emissiveIntensity:.35});
    for (const z of [24,40,56,66]) for (const s of [-1,1]){
      const x = s*3.6;
      M(new THREE.CylinderGeometry(.07,.1,3.4,7), matIron, x,1.7,z);
      M(new THREE.SphereGeometry(.22,9,7), lampM, x,3.5,z,{cast:false});
      cir(x,z,.2);
    }
    for (const z of [86,102]) for (const s of [-1,1]){
      M(new THREE.CylinderGeometry(.07,.1,3.6,7), matIron, s*5.6,1.8,z);
      M(new THREE.SphereGeometry(.22,9,7), lampM, s*5.6,3.7,z,{cast:false});
    }
    // flower beds + planters
    const flowerGeo = new THREE.IcosahedronGeometry(.14,0);
    const flowerM = new THREE.MeshStandardMaterial({color:0xffffff, roughness:.8});
    const beds = [[-10,4],[10,4],[-10,24],[10,24],[-4,60],[4,60]];
    const fCount = beds.length*26;
    const flowers = new THREE.InstancedMesh(flowerGeo, flowerM, fCount);
    let fi=0;
    const fCols = [0xd85a6a, 0xe8b84a, 0xc86aa8, 0xe8e2d0, 0x8a6ac8];
    for (const [bx,bz] of beds){
      box(3,.5,1.6, matTimberD, bx,.25,bz);
      box(2.7,.1,1.3, new THREE.MeshStandardMaterial({color:0x4a3626,roughness:1}), bx,.52,bz,{cast:false});
      cir(bx,bz,1.4);
      for (let i=0;i<26;i++){
        dummy.position.set(bx+rnd(-1.2,1.2), .62+rnd(0,.15), bz+rnd(-.5,.5));
        dummy.rotation.set(0,rnd(0,3),0);
        const s = rnd(.7,1.3); dummy.scale.set(s,s,s); dummy.updateMatrix();
        flowers.setMatrixAt(fi, dummy.matrix);
        flowers.setColorAt(fi, new THREE.Color(fCols[fi%fCols.length]));
        fi++;
      }
    }
    flowers.castShadow = true;
    G.add(flowers);
  }

  // ---------- BASKETBALL COURT ----------
  {
    const {x1,z1,x2,z2} = L.court;
    const courtM = new THREE.MeshStandardMaterial({ map: TX.courtTexture(), roughness:.8 });
    world.wet.push({mat:courtM, rough:.8});
    const cp = M(new THREE.PlaneGeometry(x2-x1+3, z2-z1+3), courtM, (x1+x2)/2,.03,(z1+z2)/2,{rx:-Math.PI/2,cast:false});
    cp.receiveShadow = true;
    // hoops
    const rimM = new THREE.MeshStandardMaterial({color:0xd85a2a, roughness:.4, metalness:.5});
    const netM = new THREE.MeshBasicMaterial({color:0xf0ead8, wireframe:true, transparent:true, opacity:.7});
    for (const hp of L.hoops){
      const px = hp.x - hp.dir*1.2;
      M(new THREE.CylinderGeometry(.09,.11,3.6,8), matIron, px,1.8,hp.z);
      box(.12,1.1,1.8, new THREE.MeshStandardMaterial({color:0xf0f0f0,roughness:.4}), px+hp.dir*.25, 3.4, hp.z);
      const rim = M(new THREE.TorusGeometry(.24,.025,8,20), rimM, hp.x, 3.05, hp.z, {rx:Math.PI/2});
      const net = M(new THREE.CylinderGeometry(.24,.15,.42,9,3,true), netM, hp.x, 2.83, hp.z, {cast:false});
      cir(px, hp.z, .25);
    }
  }

  // ---------- FOOTBALL PITCH ----------
  {
    const {x1,z1,x2,z2} = L.pitch;
    const pitchM = new THREE.MeshStandardMaterial({ map: TX.pitchTexture(), roughness:.95 });
    world.wet.push({mat:pitchM, rough:.95});
    const pp = M(new THREE.PlaneGeometry(x2-x1+4, z2-z1+4), pitchM, 0,.028,(z1+z2)/2,{rx:-Math.PI/2,cast:false});
    pp.receiveShadow = true;
    const lm = new THREE.MeshStandardMaterial({color:0xe8e2d0, roughness:.7});
    const cx=(x1+x2)/2, cz=(z1+z2)/2, w=x2-x1, d=z2-z1;
    // boundary lines
    box(w,.02,.18, lm, cx,.05,z1,{cast:false}); box(w,.02,.18, lm, cx,.05,z2,{cast:false});
    box(.18,.02,d, lm, x1,.05,cz,{cast:false}); box(.18,.02,d, lm, x2,.05,cz,{cast:false});
    box(w,.02,.18, lm, cx,.05,cz,{cast:false});
    const circle = M(new THREE.RingGeometry(4.4,4.6,32), lm, cx,.05,cz,{rx:-Math.PI/2,cast:false});
    // goals
    const goalM = new THREE.MeshStandardMaterial({color:0xf4f4f4, roughness:.5});
    for (const s of [-1,1]){
      const gz = cz + s*(d/2 - 1);
      M(new THREE.CylinderGeometry(.07,.07,2,8), goalM, cx-3.6,1,gz);
      M(new THREE.CylinderGeometry(.07,.07,2,8), goalM, cx+3.6,1,gz);
      const bar = M(new THREE.CylinderGeometry(.07,.07,7.4,8), goalM, cx,2,gz,{rz:Math.PI/2});
      const net = M(new THREE.PlaneGeometry(7.2,1.9), new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.18,side:THREE.DoubleSide}), cx,1,gz+s*.5,{cast:false});
    }
  }

  // ---------- PARKING + BUS BAY ----------
  {
    const {x1,z1,x2,z2} = L.parking;
    const pk = M(new THREE.PlaneGeometry(x2-x1, z2-z1), matAsphalt.clone(), (x1+x2)/2,.027,(z1+z2)/2,{rx:-Math.PI/2,cast:false});
    pk.material.map = TX.asphaltTexture(); pk.material.map.repeat.set(4,3);
    world.wet.push({mat:pk.material, rough:.95});
    pk.receiveShadow = true;
    const lm = new THREE.MeshStandardMaterial({color:0xe8e2d0, roughness:.7});
    for (let x=x1+3; x<=x2-2; x+=3.4){
      box(.14,.02,5, lm, x,.05,z1+2.8,{cast:false});
    }
    box(x2-x1-4,.02,.14, lm, (x1+x2)/2,.05,z1+.4,{cast:false});
    // parked cars
    const parked = [[41,27,0xc85a4a],[44.4,27,0x4a6a9c],[51.2,27,0x8a8f98],[54.6,27,0x5a7a57]];
    for (const [px,pz,cc] of parked) staticCar(px,pz,cc,0);
    // bus bay markings + shelter
    box(9,.02,.16, lm, 14,.05,51.5,{cast:false});
    box(9,.02,.16, lm, 14,.05,62.5,{cast:false});
    box(.16,.02,11, lm, 9.6,.05,57,{cast:false});
    for (const [px,pz] of [[18.5,53],[18.5,61]]) M(new THREE.CylinderGeometry(.1,.12,2.8,8), matTimberD, px,1.4,pz);
    box(3,.15,9, matIndigo, 18.3, 2.9, 57);
    // bus stop outside the gate
    M(new THREE.CylinderGeometry(.08,.1,2.6,8), matIron, -9,1.3,80.5);
    box(1.6,.9,.1, new THREE.MeshStandardMaterial({color:0x39598a,roughness:.6}), -9,2.4,80.5);
  }

  // ---------- GREENERY (instanced) ----------
  {
    const trunkGeo = new THREE.CylinderGeometry(.22,.34,2.6,7);
    const trunkM = new THREE.MeshStandardMaterial({color:0x6b4a30, roughness:.95});
    const blobGeo = new THREE.IcosahedronGeometry(1.7,0);
    const blobM = new THREE.MeshStandardMaterial({color:0x4f7d33, roughness:.9, flatShading:true});
    const spots = [];
    // along perimeter inside
    for (let x=-72; x<=72; x+=9){ spots.push([x+rnd(-2,2), L.wall.zN+4+rnd(0,3)]); }
    for (let z=L.wall.zN+10; z<L.wall.zS-4; z+=9){ spots.push([-L.wall.x+4+rnd(0,3), z]); spots.push([L.wall.x-4-rnd(0,3), z]); }
    // road avenue
    for (let z=80; z<=116; z+=9){ spots.push([-9.5+rnd(-1,1), z]); spots.push([9.5+rnd(-1,1), z+rnd(-2,2)]); }
    // around pitch & court & campus corners
    const extra = [[-30,-50],[-34,-64],[30,-52],[34,-66],[-60,40],[-64,20],[60,-10],[64,-30],[-44,44],[44,52],[-16,44],[24,-8],[-52,-20],[56,8]];
    spots.push(...extra);
    const n = spots.length;
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkM, n);
    const blobs = new THREE.InstancedMesh(blobGeo, blobM, n*2);
    trunks.castShadow = true; blobs.castShadow = true;
    const c1 = new THREE.Color(), colA = new THREE.Color(0x4f7d33), colB = new THREE.Color(0x69a244), colC = new THREE.Color(0x8aa84a);
    for (let i=0;i<n;i++){
      const [x,z] = spots[i];
      const s = rnd(.8,1.35);
      dummy.position.set(x, 1.3*s, z); dummy.rotation.set(0,rnd(0,3),0); dummy.scale.set(s,s,s); dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      c1.copy(Math.random()<.5?colA:(Math.random()<.6?colB:colC));
      dummy.position.set(x, (2.6+rnd(0,.6))*s, z); dummy.scale.set(s*rnd(.9,1.2), s*rnd(.8,1.1), s*rnd(.9,1.2)); dummy.rotation.y=rnd(0,3); dummy.updateMatrix();
      blobs.setMatrixAt(i*2, dummy.matrix); blobs.setColorAt(i*2, c1);
      dummy.position.set(x+rnd(-.7,.7), (3.4+rnd(0,.8))*s, z+rnd(-.7,.7)); dummy.scale.multiplyScalar(.72); dummy.updateMatrix();
      blobs.setMatrixAt(i*2+1, dummy.matrix); blobs.setColorAt(i*2+1, c1);
      cir(x, z, .55*s);
    }
    G.add(trunks, blobs);
    // bushes along paths & walls
    const bushGeo = new THREE.IcosahedronGeometry(.7,0);
    const bushM = new THREE.MeshStandardMaterial({color:0x557f38, roughness:.95, flatShading:true});
    const bSpots = [];
    for (let z=20; z<66; z+=6){ bSpots.push([-4.6+rnd(-.3,.3),z+rnd(-1,1)]); bSpots.push([4.6+rnd(-.3,.3),z+rnd(-1,1)]); }
    for (let x=-70; x<70; x+=7){ bSpots.push([x, L.wall.zN+1.6]); }
    bSpots.push([-14,-8],[-16,-12],[16,-8],[18,-12],[-36,10],[36,16]);
    const bushes = new THREE.InstancedMesh(bushGeo, bushM, bSpots.length);
    bushes.castShadow = true;
    for (let i=0;i<bSpots.length;i++){
      const [x,z]=bSpots[i]; const s=rnd(.7,1.3);
      dummy.position.set(x,.4*s,z); dummy.rotation.set(rnd(0,.4),rnd(0,3),rnd(0,.4)); dummy.scale.set(s,s*.8,s); dummy.updateMatrix();
      bushes.setMatrixAt(i,dummy.matrix);
    }
    G.add(bushes);
  }

  // parked static car builder (shared with vehicles.js look)
  function staticCar(x,z,color,ry){
    const g = new THREE.Group();
    const bodyM = new THREE.MeshStandardMaterial({color, roughness:.35, metalness:.35});
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.9,.55,4.2), bodyM); b.position.y=.62;
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.7,.5,2.2), bodyM); top.position.set(0,1.12,-.2);
    const gl = new THREE.Mesh(new THREE.BoxGeometry(1.74,.42,2.0), matGlass); gl.position.set(0,1.14,-.2);
    g.add(b,top,gl);
    const wg = new THREE.CylinderGeometry(.34,.34,.24,10);
    const wm = new THREE.MeshStandardMaterial({color:0x1d1f26, roughness:.9});
    for (const [wx,wz] of [[-.85,1.3],[.85,1.3],[-.85,-1.4],[.85,-1.4]]){
      const w = new THREE.Mesh(wg,wm); w.rotation.z=Math.PI/2; w.position.set(wx,.34,wz); g.add(w);
    }
    g.position.set(x,0,z); g.rotation.y=ry;
    g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
    G.add(g);
    cir(x,z,1.4);
    col(x-1.1, z-2.3, x+1.1, z+2.3);
    return g;
  }
  world.staticCar = staticCar;

  return world;
}
function rnd(a,b){ return a + Math.random()*(b-a); }