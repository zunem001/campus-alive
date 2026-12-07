// ── Player: third-person controls (desktop + mobile), collision, interactions, basketball ──
import * as THREE from 'three';
import { createCharacter, animateCharacter, sitOn } from './chars.js';
import { LAYOUT as L } from './config.js';

const KEYMAP = {
  KeyW:'f', ArrowUp:'f', KeyS:'b', ArrowDown:'b',
  KeyA:'l', ArrowLeft:'l', KeyD:'r', ArrowRight:'r',
};

export class Player {
  constructor(scene, camera, world, canvas){
    this.scene=scene; this.camera=camera; this.world=world; this.canvas=canvas;
    this.g = createCharacter({ student:true, scarf:0xd9a45b });
    this.g.position.set(L.spawn.x, 0, L.spawn.z);
    this.g.rotation.y = Math.PI; // face north (-z)… model faces +z by default
    scene.add(this.g);

    this.yaw = Math.PI;      // camera orbit yaw (behind player)
    this.pitch = .42;
    this.dist = 7.5;
    this.keys = {};
    this.move = {x:0,z:0};   // mobile joystick input
    this.sitting = null;
    this.rideBus = false;
    this.score = 0;
    this.onScore = null;
    this.onInteract = null;  // (label) => void for hint UI
    this.onAction = null;    // (name) => void

    this.ball = this.makeBall();
    this.ballState = 'held'; // held | flying | resting
    this.ballVel = new THREE.Vector3();
    this.ballT = 0;

    this._bind();
  }

  makeBall(){
    const c = document.createElement('canvas'); c.width=c.height=64;
    const g = c.getContext('2d');
    g.fillStyle='#c8622e'; g.fillRect(0,0,64,64);
    g.strokeStyle='#5a2c12'; g.lineWidth=3;
    g.beginPath(); g.moveTo(32,0); g.lineTo(32,64); g.moveTo(0,32); g.lineTo(64,32); g.stroke();
    g.beginPath(); g.arc(0,32,20,-1.2,1.2); g.stroke();
    g.beginPath(); g.arc(64,32,20,Math.PI-1.2,Math.PI+1.2); g.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.SphereGeometry(.24,12,10),
      new THREE.MeshStandardMaterial({map:t, roughness:.85}));
    m.castShadow = true;
    m.visible = false;
    this.scene.add(m);
    return m;
  }

  _bind(){
    addEventListener('keydown', e=>{
      if (e.target && (e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA')) return;
      const k = KEYMAP[e.code];
      if (k){ this.keys[k]=true; e.preventDefault(); }
      if (e.code==='KeyE') this.interact();
      if (e.code==='Space'){ this.shoot(); e.preventDefault(); }
      if (e.code==='Escape') this.stand();
    });
    addEventListener('keyup', e=>{
      const k = KEYMAP[e.code];
      if (k) this.keys[k]=false;
    });
    // camera drag
    let dragging=false, lx=0, ly=0;
    this.canvas.addEventListener('pointerdown', e=>{
      if (e.pointerType==='touch' && e.clientX < innerWidth*.45) return; // left zone = joystick (handled by ui)
      dragging=true; lx=e.clientX; ly=e.clientY;
      this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', e=>{
      if (!dragging) return;
      this.yaw   -= (e.clientX-lx)*.005;
      this.pitch += (e.clientY-ly)*.004;
      this.pitch = Math.max(-.15, Math.min(1.2, this.pitch));
      lx=e.clientX; ly=e.clientY;
    });
    addEventListener('pointerup', ()=>{ dragging=false; });
    this.canvas.addEventListener('wheel', e=>{
      this.dist = Math.max(3.5, Math.min(14, this.dist + e.deltaY*.004));
    }, {passive:true});
  }

  setJoystick(x,z){ this.move.x=x; this.move.z=z; }

  stand(){
    if (this.sitting){
      const s=this.sitting;
      s.occupied=false;
      this.sitting=null;
      this.g.userData.anim='idle';
      this.g.position.y=0;
      this.onAction && this.onAction('stand');
    }
    if (this.rideBus){
      this.rideBus=false;
      this.onAction && this.onAction('exitBus');
    }
  }

  // context interaction (E)
  contextLabel(){
    const p=this.g.position;
    if (this.sitting) return null;
    if (this.rideBus) return 'Get off the bus (E)';
    // bus door
    const bus = this.worldBus;
    if (bus && bus.visible && bus.position.z>40 && bus.position.z<70){
      const d = Math.hypot(p.x-12.3, p.z-bus.position.z);
      if (d<3.2) return 'Board the bus (E)';
    }
    // seats
    let best=null, bd=1.6;
    for (const s of this.world.seats){
      if (s.occupied) continue;
      const d=Math.hypot(p.x-s.x,p.z-s.z);
      if (d<bd){bd=d;best=s;}
    }
    if (best) return best.kind==='lecture' ? 'Take a seat (E)' : 'Sit down (E)';
    return null;
  }

  interact(){
    const p=this.g.position;
    if (this.rideBus){ this.stand(); return; }
    if (this.sitting){ this.stand(); return; }
    const bus=this.worldBus;
    if (bus && bus.visible && bus.position.z>40 && bus.position.z<70){
      if (Math.hypot(p.x-12.3, p.z-bus.position.z)<3.2){
        if (this.vehicles.boardOpen){
          this.rideBus=true;
          this.g.userData.anim='idle';
          this.onAction && this.onAction('rideBus');
          return;
        }
      }
    }
    let best=null, bd=1.6;
    for (const s of this.world.seats){
      if (s.occupied) continue;
      const d=Math.hypot(p.x-s.x,p.z-s.z);
      if (d<bd){bd=d;best=s;}
    }
    if (best){
      best.occupied=true;
      this.sitting=best;
      sitOn(this.g, best);
      this.onAction && this.onAction('sit');
    }
  }

  attach(vehicles){ this.vehicles = vehicles; }

  shoot(){
    if (this.ballState!=='held' || this.sitting || this.rideBus) return;
    const p=this.g.position;
    // aim at nearest hoop
    let best=null,bd=1e9;
    for (const h of this.world.hoops){
      const d=(h.x-p.x)**2+(h.z-p.z)**2;
      if (d<bd){bd=d;best=h;}
    }
    const dist=Math.sqrt(bd);
    if (dist>40) return;
    this.ballState='flying';
    this.ball.visible=true;
    this.ball.position.set(p.x, 1.6, p.z);
    const T = Math.min(1.6, .55+dist*.02);
    const g=9.8;
    this.ballVel.set(
      (best.x-p.x)/T,
      (3.05-1.6)/T + .5*g*T,
      (best.z-p.z)/T
    );
    this.ballT=0;
    this.ballHoop=best;
    this.ballScored=false;
  }

  updateBall(dt){
    if (this.ballState!=='flying') return;
    this.ballT+=dt;
    this.ballVel.y -= 9.8*dt;
    this.ball.position.addScaledVector(this.ballVel, dt);
    this.ball.rotation.x += dt*8;
    // scoring: passing down through rim plane near hoop
    const h=this.ballHoop;
    if (!this.ballScored && this.ballVel.y<0){
      const dx=this.ball.position.x-h.x, dz=this.ball.position.z-h.z;
      if (Math.hypot(dx,dz)<.3 && Math.abs(this.ball.position.y-3.05)<.25){
        this.ballScored=true;
        this.score++;
        this.onScore && this.onScore(this.score);
      }
    }
    if (this.ball.position.y<.24){
      this.ball.position.y=.24;
      this.ballVel.y*=-.45;
      this.ballVel.x*=.7; this.ballVel.z*=.7;
      if (Math.abs(this.ballVel.y)<.8){ this.ballState='resting'; this.ballT=0; }
    }
    if (this.ballState==='resting'){
      this.ballT+=dt;
      if (this.ballT>6){ this.ballState='held'; this.ball.visible=false; }
    }
  }

  update(dt, t){
    // movement
    let mx=0, mz=0;
    if (this.keys.f) mz-=1;
    if (this.keys.b) mz+=1;
    if (this.keys.l) mx-=1;
    if (this.keys.r) mx+=1;
    mx+=this.move.x; mz+=this.move.z;
    const len=Math.hypot(mx,mz);
    if (len>1){ mx/=len; mz/=len; }

    if (!this.sitting && !this.rideBus && len>.01){
      // camera-relative movement
      const sy=Math.sin(this.yaw), cy=Math.cos(this.yaw);
      const wx = mx*cy - mz*sy;
      const wz = mx*sy + mz*cy;
      const sp = 4.6;
      const p=this.g.position;
      const nx=p.x+wx*sp*dt, nz=p.z+wz*sp*dt;
      // slide collision: try axes separately
      if (!this.collides(nx, p.z)) p.x=nx;
      if (!this.collides(p.x, nz)) p.z=nz;
      // world bounds
      p.x=Math.max(-78,Math.min(78,p.x));
      p.z=Math.max(-83,Math.min(116,p.z));
      const wantYaw=Math.atan2(wx,wz);
      let cur=this.g.rotation.y;
      let diff=(wantYaw-cur)%(Math.PI*2);
      if (diff>Math.PI)diff-=Math.PI*2; if(diff<-Math.PI)diff+=Math.PI*2;
      this.g.rotation.y = cur+diff*Math.min(1,dt*10);
      this.g.userData.anim = len>.6 ? 'walk':'walk';
      this.g.userData.phase += dt*8;
      animateCharacter(this.g, dt, t);
    } else if (!this.sitting && !this.rideBus){
      animateCharacter(this.g, dt, t);
    } else if (this.sitting){
      animateCharacter(this.g, dt, t);   // keeps the sit pose + seat drop applied
    }

    // camera follow
    const p=this.g.position;
    const cx=p.x + Math.sin(this.yaw)*Math.cos(this.pitch)*this.dist;
    const cz=p.z + Math.cos(this.yaw)*Math.cos(this.pitch)*this.dist;
    const cyy = p.y + 1.6 + Math.sin(this.pitch)*this.dist;
    this.camera.position.lerp(new THREE.Vector3(cx, Math.max(1.2,cyy), cz), Math.min(1,dt*8));
    this.camera.lookAt(p.x, p.y+1.7, p.z);

    this.updateBall(dt);
  }

  collides(x,z){
    const r=.45;
    for (const c of this.world.colliders){
      if (x>c.x1-r && x<c.x2+r && z>c.z1-r && z<c.z2+r) return true;
    }
    for (const c of this.world.circles){
      const dx=x-c.x, dz=z-c.z;
      if (dx*dx+dz*dz < (c.r+r)*(c.r+r)) return true;
    }
    return false;
  }
}