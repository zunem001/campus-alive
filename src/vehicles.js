// ── Vehicles: the school bus (arrive → board → depart) and lane traffic that yields ──
import * as THREE from 'three';
import { LAYOUT as L } from './config.js';

const rnd=(a,b)=>a+Math.random()*(b-a);

const BUS_PATH_IN = [
  {x:14,z:-46},{x:14,z:-10},{x:14,z:20},{x:14,z:42},{x:14,z:52},{x:14,z:57},
];
const BUS_PATH_OUT = [
  {x:14,z:61},{x:11,z:65},{x:5,z:68},{x:0,z:72},{x:0,z:84},{x:0,z:122},
];

export class VehicleManager {
  constructor(scene, world, npcs){
    this.scene=scene; this.world=world; this.npcs=npcs;
    this.crosswalkActive = false;
    this.cars = [];
    this.bus = this.buildBus();
    this.busState = 'hidden';   // hidden | arrive | stop | depart
    this.busTimer = 0;
    this.busPi = 0;
    this.busPath = null;
    this.busSpeed = 0;
    this.arrivedOnce = false;
    this.playerOnBus = false;
    this.onBusRide = null;      // callback(player) each frame while riding
    this.onBusGone = null;
    this.engineLevel = 0;
    this.shotLoop = null;
  }

  buildBus(){
    const g = new THREE.Group();
    const livery = new THREE.MeshStandardMaterial({color:0x31406e, roughness:.4, metalness:.2});
    const cream = new THREE.MeshStandardMaterial({color:0xf0e6d2, roughness:.5});
    const dark = new THREE.MeshStandardMaterial({color:0x1d2028, roughness:.6});
    const glass = new THREE.MeshStandardMaterial({color:0x9fc0dd, roughness:.1, metalness:.5, transparent:true, opacity:.6});

    const body = new THREE.Mesh(new THREE.BoxGeometry(2.5,2.1,10.4), livery);
    body.position.y = 1.55;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.4,.35,10), cream);
    roof.position.y = 2.72;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.54,.5,10.42), cream);
    stripe.position.y = 1.35;
    const nose = new THREE.Mesh(new THREE.BoxGeometry(2.4,.9,1.2), cream);
    nose.position.set(0,1.0,5.4);
    const wind = new THREE.Mesh(new THREE.BoxGeometry(2.3,1.0,.08), glass);
    wind.position.set(0,2.0,5.25); wind.rotation.x = -.12;
    g.add(body,roof,stripe,nose,wind);
    // side windows
    for (const s of [-1,1]) for (let i=0;i<4;i++){
      const w = new THREE.Mesh(new THREE.BoxGeometry(.06,.85,1.7), glass);
      w.position.set(s*1.26, 2.05, -3.6+i*2.2);
      g.add(w);
    }
    // door on -x side, mid-front
    const doorPivot = new THREE.Group();
    doorPivot.position.set(-1.26, 1.35, .9);
    const door = new THREE.Mesh(new THREE.BoxGeometry(.08,1.9,1.3), cream);
    door.position.set(0,.95,-.65);
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(.1,1.0,1.0), glass);
    doorGlass.position.set(0,1.25,-.65);
    doorPivot.add(door,doorGlass);
    g.add(doorPivot);
    this.busDoor = doorPivot;
    // wheels
    const wg = new THREE.CylinderGeometry(.5,.5,.4,12);
    for (const [wx,wz] of [[-1.15,3.4],[1.15,3.4],[-1.15,-3.2],[1.15,-3.2]]){
      const w = new THREE.Mesh(wg, dark);
      w.rotation.z = Math.PI/2; w.position.set(wx,.5,wz);
      g.add(w);
    }
    // lights
    const hl = new THREE.MeshStandardMaterial({color:0xfff0c0, emissive:0xffe8a0, emissiveIntensity:.9});
    for (const s of [-1,1]){
      const h = new THREE.Mesh(new THREE.BoxGeometry(.4,.3,.1), hl);
      h.position.set(s*.8,1.15,6.02); g.add(h);
    }
    const tl = new THREE.MeshStandardMaterial({color:0x8a1f1f, emissive:0xc22, emissiveIntensity:.6});
    for (const s of [-1,1]){
      const h = new THREE.Mesh(new THREE.BoxGeometry(.35,.3,.1), tl);
      h.position.set(s*.9,1.2,-5.22); g.add(h);
    }
    // destination board
    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.6,.4,.08),
      new THREE.MeshStandardMaterial({color:0xf0e6d2, emissive:0xd9a45b, emissiveIntensity:.35}));
    sign.position.set(0,2.5,5.28); g.add(sign);

    g.traverse(o=>{ if(o.isMesh){o.castShadow=true;o.receiveShadow=true;} });
    g.visible = false;
    this.scene.add(g);
    return g;
  }

  spawnBus(){
    this.bus.visible = true;
    this.bus.position.set(BUS_PATH_IN[0].x, 0, BUS_PATH_IN[0].z);
    this.bus.rotation.y = 0; // +z facing
    this.busPi = 0;
    this.busPath = BUS_PATH_IN;
    this.busState = 'arrive';
    this.busSpeed = 7;
    this.npcs.boardOpen = false;
    this.busTimer = 0;
    this.arrivedOnce = false;
  }

  depart(){
    if (this.busState !== 'stop' && this.busState !== 'depart') return;
    this.npcs.boardOpen = false;
    this.busState = 'depart';
    this.busPath = BUS_PATH_OUT;
    this.busPi = 0;
    this.busSpeed = 5;
    this.busTimer = 0;
  }

  // debug/screenshot hook: place the bus mid-departure at a given z
  forceDepart(z){
    this.bus.visible = true;
    this.bus.position.set(0, 0, z);
    this.bus.rotation.y = 0;
    this.busState = 'depart';
    this.busPath = BUS_PATH_OUT;
    this.busPi = 4;             // next waypoint: (0,84)
    this.busTimer = 0;
    this.npcs.boardOpen = false;
    this.npcs.boardedCount = Math.max(this.npcs.boardedCount, 12);
    this.npcs.busDeparted = true;
  }

  reset(){
    this.bus.visible = false;
    this.busState='hidden';
    this.playerOnBus = false;
    this.arrivedOnce = false;
    this.crosswalkActive = false;
    for (const c of this.cars) this.scene.remove(c.g);
    this.cars = [];
    for (let i=0;i<6;i++) this.cars.push(this.makeCar());
  }

  makeCar(north){
    const colors = [0xc85a4a,0x4a6a9c,0x8a8f98,0x5a7a57,0xd0a24a,0x7a5aa0,0x40506b];
    const g = new THREE.Group();
    const cc = colors[Math.floor(Math.random()*colors.length)];
    const bodyM = new THREE.MeshStandardMaterial({color:cc, roughness:.35, metalness:.3});
    const glass = new THREE.MeshStandardMaterial({color:0x2c3a55, roughness:.15, metalness:.5});
    const dark = new THREE.MeshStandardMaterial({color:0x1d1f26, roughness:.9});
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.85,.55,4.1), bodyM); body.position.y=.62;
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.65,.5,2.1), bodyM); top.position.set(0,1.1,-.15);
    const gl = new THREE.Mesh(new THREE.BoxGeometry(1.7,.4,1.9), glass); gl.position.set(0,1.12,-.15);
    g.add(body,top,gl);
    const wg = new THREE.CylinderGeometry(.33,.33,.26,10);
    for (const [wx,wz] of [[-.82,1.25],[.82,1.25],[-.82,-1.35],[.82,-1.35]]){
      const w = new THREE.Mesh(wg,dark); w.rotation.z=Math.PI/2; w.position.set(wx,.33,wz); g.add(w);
    }
    const hlM = new THREE.MeshStandardMaterial({color:0xfff0c0, emissive:0xffe8a0, emissiveIntensity:.8});
    for (const s of [-1,1]){
      const h = new THREE.Mesh(new THREE.BoxGeometry(.32,.22,.08), hlM);
      h.position.set(s*.6,.66,2.06); g.add(h);
    }
    g.traverse(o=>{if(o.isMesh)o.castShadow=true;});
    const isNorth = north !== undefined ? north : Math.random()<.5;
    const car = {
      g, north: isNorth,
      lane: isNorth ? 2.2 : -2.2,
      speed: rnd(6.5, 9.5),
      z: isNorth ? 121 : 69.5,
      yieldT: 0,
    };
    g.position.set(car.lane, 0, car.z);
    g.rotation.y = isNorth ? Math.PI : 0; // north faces -z
    this.scene.add(g);
    return car;
  }

  update(dt, minute){
    // dismissal triggers the bus
    if (this.busState==='hidden' && minute>=886 && !this.playerOnBus) this.spawnBus();

    this.updateBus(dt);
    this.updateCars(dt);
  }

  updateBus(dt){
    const b = this.bus;
    if (this.busState==='hidden') return;
    this.busTimer += dt;

    if (this.busState==='arrive'){
      if (!this.followPath(dt, 7)){
        this.busState='stop';
        this.busTimer=0;
        this.npcs.boardOpen = true;   // doors open, students stream in
        this.arrivedOnce = true;
      }
    }
    else if (this.busState==='stop'){
      // doors slide open
      const openT = Math.min(1, this.busTimer/.8);
      this.busDoor.rotation.y = openT * 1.35;
      // leave open; depart when queue empty (and bus waited) or deadline
      const queued = this.npcs.queuedCount();
      const boarded = this.npcs.boardedCount;
      if ((queued===0 && boarded>0 && this.busTimer>3) || this.busTimer>38){
        this.depart();
      }
      // close doors just before departure handled in depart()
    }
    else if (this.busState==='depart'){
      this.busDoor.rotation.y = Math.max(0, this.busDoor.rotation.y - dt*2.2);
      this.followPath(dt, 6.5);
      // player rides along
      if (this.playerOnBus && this.onBusRide){
        this.onBusRide(b);
      }
      if (b.position.z > 119){
        if (this.shotLoop !== null && this.shotLoop !== undefined){
          b.position.z = this.shotLoop;      // screenshot mode: keep it in frame
        } else {
          this.busState='hidden';
          b.visible=false;
          this.playerOnBus=false;
          if (this.onBusGone) this.onBusGone();
        }
      }
    }
  }

  followPath(dt, speed){
    const b=this.bus;
    const pts=this.busPath;
    if (this.busPi>=pts.length) return true;
    const t=pts[this.busPi];
    const dx=t.x-b.position.x, dz=t.z-b.position.z;
    const d=Math.hypot(dx,dz);
    if (d<1.2){ this.busPi++; return this.busPi>=pts.length; }
    const wantYaw=Math.atan2(dx,dz);
    let cur=b.rotation.y;
    let diff=(wantYaw-cur)%(Math.PI*2);
    if (diff>Math.PI) diff-=Math.PI*2;
    if (diff<-Math.PI) diff+=Math.PI*2;
    const maxTurn = 1.6*dt;
    cur += Math.max(-maxTurn, Math.min(maxTurn, diff));
    b.rotation.y = cur;
    // slow while turning
    const turnFactor = 1 - Math.min(.75, Math.abs(diff)*.5);
    const sp = speed*turnFactor*dt;
    b.position.x += dx/d*sp;
    b.position.z += dz/d*sp;
    return false;
  }

  updateCars(dt){
    // crossing activity: NPCs or player inside the crossing rect, or bus crossing it
    const cr=L.crossing;
    let active=false;
    for (const n of this.npcs.npcs){
      if (n.state==='gone') continue;
      const p=n.g.position;
      if (p.x>-4.5 && p.x<4.5 && p.z>cr.z0-1.5 && p.z<cr.z1+1.5){ active=true; break; }
    }
    if (!active && this.playerPos){
      const p=this.playerPos;
      if (p.x>-4.5 && p.x<4.5 && p.z>cr.z0-1.5 && p.z<cr.z1+1.5) active=true;
    }
    if (!active && this.busState==='depart'){
      const p=this.bus.position;
      if (p.z>cr.z0-6 && p.z<cr.z1+6 && Math.abs(p.x)<4) active=true;
    }
    this.crosswalkActive = active;

    for (const c of this.cars){
      const dir = c.north? -1: 1;
      let sp = c.speed;
      // yield before the crossing
      const stopZ = c.north ? 79.5 : 70.3;
      if (active){
        const ahead = (stopZ - c.g.position.z)*dir; // >0 when stop line is ahead
        if (ahead > -0.5 && ahead < 14) sp = 0;
      }
      // slow behind the bus while departing
      if (this.busState==='depart'){
        const bp=this.bus.position;
        if (Math.abs(bp.x - c.g.position.x)<2.6 && (bp.z-c.g.position.z)*dir>0 && (bp.z-c.g.position.z)*dir<8) sp=Math.min(sp,2);
      }
      c.g.position.z += sp*dir*dt;
      // despawn & recycle
      const out = c.north ? c.g.position.z < 69.5 : c.g.position.z > 121.5;
      if (out){
        const nc = this.makeCar(c.north);
        this.scene.remove(c.g);
        Object.assign(c, nc);
      }
    }
  }
}