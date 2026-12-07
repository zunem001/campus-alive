// ── Character factory: stylised students & staff with rigs and animation ──
import * as THREE from 'three';
import { PALETTE as P } from './config.js';

const rnd=(a,b)=>a+Math.random()*(b-a);
const pick=a=>a[Math.floor(Math.random()*a.length)];

let matCache = {};
function mat(color, rough=.8){
  const key = color+'_'+rough;
  if (!matCache[key]) matCache[key] = new THREE.MeshStandardMaterial({color, roughness:rough});
  return matCache[key];
}

// opts: {student:true|false, scarf?:color, scale?:number}
export function createCharacter(opts={}){
  const g = new THREE.Group();
  const student = opts.student !== false;
  const scale = opts.scale ?? rnd(.92, 1.06);

  const skin = pick(P.skin), hairC = pick(P.hair);
  const shirt = student ? pick(P.shirt) : pick([0x3a4a6b, 0x5a4632, 0x4a5568, 0x6b4a4a, 0x37544a, 0x544a6b]);
  const trouser = pick(P.trouser);

  const parts = {};
  const add = (mesh, parent=g)=>{ mesh.castShadow = true; parent.add(mesh); return mesh; };

  // legs (pivot at hip)
  for (const s of ['l','r']){
    const hip = new THREE.Group();
    hip.position.set(s==='l'? -.11 : .11, .78, 0);
    const leg = add(new THREE.Mesh(new THREE.CapsuleGeometry(.075,.5,3,7), mat(trouser)));
    leg.position.y = -.32;
    const shoe = add(new THREE.Mesh(new THREE.BoxGeometry(.16,.1,.3), mat(0x2a2d36,.6)));
    shoe.position.set(0,-.62,.05);
    hip.add(leg, shoe);
    g.add(hip);
    parts[s+'Leg'] = hip;
  }
  // torso
  const torso = add(new THREE.Mesh(new THREE.CylinderGeometry(.17,.21,.62,9), mat(shirt)));
  torso.position.y = 1.06;
  parts.torso = torso;
  if (!student){ // staff long coat
    const coat = add(new THREE.Mesh(new THREE.CylinderGeometry(.19,.24,.5,9), mat(shirt)));
    coat.position.y = .62; g.add(coat);
  }
  if (opts.scarf){
    const sc = add(new THREE.Mesh(new THREE.TorusGeometry(.14,.05,7,12), mat(opts.scarf,.9)));
    sc.position.y = 1.36; sc.rotation.x = Math.PI/2; g.add(sc);
  }
  // arms (pivot at shoulder)
  for (const s of ['l','r']){
    const sh = new THREE.Group();
    sh.position.set(s==='l'? -.24 : .24, 1.3, 0);
    const arm = add(new THREE.Mesh(new THREE.CapsuleGeometry(.06,.42,3,7), mat(shirt)));
    arm.position.y = -.26;
    const hand = add(new THREE.Mesh(new THREE.SphereGeometry(.06,7,6), mat(skin,.7)));
    hand.position.y = -.5;
    sh.add(arm, hand);
    g.add(sh);
    parts[s+'Arm'] = sh;
  }
  // head
  const head = add(new THREE.Mesh(new THREE.SphereGeometry(.185,12,10), mat(skin,.65)));
  head.position.y = 1.56; head.scale.set(1,1.08,1);
  g.add(head);
  parts.head = head;
  // hair: cap + optional bun/fringe
  const hair = add(new THREE.Mesh(new THREE.SphereGeometry(.195,12,8,0,Math.PI*2,0,Math.PI*.55), mat(hairC,.9)));
  hair.position.y = 1.585; hair.scale.set(1,1.05,1);
  g.add(hair);
  if (student && Math.random()<.35){
    const bun = add(new THREE.Mesh(new THREE.SphereGeometry(.08,8,7), mat(hairC,.9)));
    bun.position.set(0,1.68,-.14); g.add(bun);
  }
  if (!student && Math.random()<.5){ // staff glasses
    const gl = add(new THREE.Mesh(new THREE.TorusGeometry(.05,.012,5,10), mat(0x22242c,.4)));
    gl.position.set(.07,1.56,.16); g.add(gl);
    const gl2 = gl.clone(); gl2.position.x = -.07; g.add(gl2);
  }
  // backpack for students
  if (student){
    const bpC = pick([0x8f4130, 0x31406e, 0x5e7d5a, 0x7a5aa0, 0xd07850, 0x40506b]);
    const bp = add(new THREE.Mesh(new THREE.BoxGeometry(.3,.36,.16), mat(bpC,.85)));
    bp.position.set(0,1.12,-.24);
    const flap = add(new THREE.Mesh(new THREE.BoxGeometry(.31,.12,.17), mat(bpC,.85)));
    flap.position.set(0,1.24,-.245);
    g.add(bp, flap);
    // straps
    for (const s of [-1,1]){
      const st = add(new THREE.Mesh(new THREE.BoxGeometry(.05,.4,.03), mat(bpC,.85)));
      st.position.set(s*.12,1.18,-.05); st.rotation.x = .12;
      g.add(st);
    }
  } else if (Math.random()<.5){ // staff briefcase
    const bc = add(new THREE.Mesh(new THREE.BoxGeometry(.12,.34,.42), mat(0x4a3524,.7)));
    bc.position.set(.34,.62,.05); g.add(bc);
  }

  g.scale.setScalar(scale);
  g.userData.parts = parts;
  g.userData.phase = Math.random()*10;
  g.userData.anim = 'idle';

  return g;
}

// animate a character group. state: idle|walk|jog|sit|board|cheer|teach
export function animateCharacter(g, dt, t){
  const p = g.userData.parts;
  if (!p) return;
  const st = g.userData.anim;
  g.userData.phase += dt * (st==='jog'? 11 : st==='walk'? 7 : 2);
  const ph = g.userData.phase;

  if (st==='walk' || st==='jog'){
    const amp = st==='jog'? .85 : .55;
    const swing = Math.sin(ph)*amp;
    p.lLeg.rotation.x = swing;
    p.rLeg.rotation.x = -swing;
    p.lArm.rotation.x = -swing*.8;
    p.rArm.rotation.x = swing*.8;
    p.torso.rotation.x = st==='jog'? .12 : .04;
    g.position.y = Math.abs(Math.sin(ph)) * (st==='jog'? .06 : .03);
  } else if (st==='sit'){
    p.lLeg.rotation.x = -1.45; p.rLeg.rotation.x = -1.45;
    p.lArm.rotation.x = -.35; p.rArm.rotation.x = -.35;
    p.torso.rotation.x = .02;
    g.position.y = -(g.userData.sitDrop ?? .34);
  } else if (st==='teach'){
    p.rArm.rotation.x = -1.9 + Math.sin(t*2.2)*.35;
    p.rArm.rotation.z = -.3;
    p.lArm.rotation.x = -.2;
    p.torso.rotation.y = Math.sin(t*.7)*.15;
    g.position.y = 0;
  } else if (st==='cheer'){
    p.lArm.rotation.x = -2.6 + Math.sin(t*6+ph)*.3;
    p.rArm.rotation.x = -2.6 - Math.sin(t*6+ph)*.3;
    g.position.y = Math.abs(Math.sin(t*5+ph))*.08;
  } else { // idle
    const b = Math.sin(t*1.6+ph)*.02;
    p.lArm.rotation.x = b; p.rArm.rotation.x = -b;
    p.lArm.rotation.z = .06; p.rArm.rotation.z = -.06;
    p.lLeg.rotation.x = 0; p.rLeg.rotation.x = 0;
    p.torso.rotation.x = 0;
    g.position.y = 0;
  }
}

// place a sitting character on a seat record
export function sitOn(g, seat){
  g.position.set(seat.x, 0, seat.z);
  g.rotation.y = seat.ry;
  g.userData.anim = 'sit';
  g.userData.sitDrop = seat.kind==='lecture' ? .3 : .26;
}