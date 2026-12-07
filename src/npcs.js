// ── NPC simulation: schedules, routing, seating, rain retreat, bus boarding ──
import * as THREE from 'three';
import { createCharacter, animateCharacter, sitOn } from './chars.js';
import { LAYOUT as L, NAV, SHELTERS, phaseAt } from './config.js';

const rnd=(a,b)=>a+Math.random()*(b-a);
const pick=a=>a[Math.floor(Math.random()*a.length)];

// nav adjacency
const ADJ = NAV.nodes.map(()=>[]);
for (const [a,b] of NAV.edges){ ADJ[a].push(b); ADJ[b].push(a); }

function bfsPath(from, to){
  if (from===to) return [from];
  const prev = new Array(NAV.nodes.length).fill(-1);
  const q=[from]; prev[from]=from;
  while (q.length){
    const n=q.shift();
    for (const m of ADJ[n]) if (prev[m]===-1){
      prev[m]=n;
      if (m===to){
        const path=[to]; let c=to;
        while (c!==from){ c=prev[c]; path.push(c); }
        return path.reverse();
      }
      q.push(m);
    }
  }
  return [from];
}
function nearestNode(x,z){
  let best=0, bd=1e9;
  for (let i=0;i<NAV.nodes.length;i++){
    const d=(NAV.nodes[i][0]-x)**2+(NAV.nodes[i][1]-z)**2;
    if (d<bd){bd=d;best=i;}
  }
  return best;
}

const INDOORS = [
  { x1:L.lecture.x1, z1:L.lecture.z1, x2:L.lecture.x2, z2:L.lecture.z2 },
  { x1:L.library.x1, z1:L.library.z1, x2:L.library.x2, z2:L.library.z2 },
  { x1:L.cafe.x1, z1:L.cafe.z1, x2:L.cafe.x2, z2:L.cafe.z2 },
];
function isIndoor(x,z){
  for (const r of INDOORS) if (x>r.x1&&x<r.x2&&z>r.z1&&z<r.z2) return true;
  return false;
}

const BUS_DOOR = { x: 12.35, z: 57 };

export class NPCManager {
  constructor(scene, world){
    this.scene = scene;
    this.world = world;
    this.npcs = [];
    this.boardOpen = false;      // bus door open
    this.boardedCount = 0;
    this.lecturer = null;
    this._phaseId = null;
    this._lecturerSpawned = false;
    this.busDeparted = false;
  }

  clear(){
    for (const n of this.npcs) this.scene.remove(n.g);
    this.npcs = [];
    this.lecturer = null;
    for (const s of this.world.seats) s.occupied = false;
    this.boardedCount = 0;
    this._lecturerSpawned = false;
  }

  // ---------- spawning ----------
  spawn(type, x, z, opts={}){
    const g = createCharacter({ student: type==='student', scarf: opts.scarf });
    g.position.set(x, 0, z);
    this.scene.add(g);
    const npc = {
      g, type, role: opts.role || type,
      speed: (opts.run? 3.1 : 1.55) * rnd(.9,1.12),
      run: !!opts.run,
      state: 'idle', pts: [], pi: 0, goal: null,
      seat: null, idleT: rnd(0,2), yaw: rnd(0,6.28),
      leaver: false, queueSlot: -1, entering: false,
      actCount: 0,
    };
    this.npcs.push(npc);
    return npc;
  }

  routeTo(npc, tx, tz, goal){
    const p = npc.g.position;
    const a = nearestNode(p.x, p.z);
    const b = nearestNode(tx, tz);
    const nodes = bfsPath(a, b);
    const pts = nodes.map(i=>({ x: NAV.nodes[i][0], z: NAV.nodes[i][1] }));
    // if we started mid-edge, prepend nothing; final approach straight to target
    pts.push({ x: tx, z: tz });
    // avoid doubling back on the first node if target is past it
    npc.pts = pts; npc.pi = 0; npc.goal = goal;
    npc.state = 'walk';
    if (npc.seat && goal!=='seat'){ npc.seat.occupied=false; npc.seat=null; }
  }

  walkStraight(npc, pts, goal){ npc.pts = pts; npc.pi=0; npc.goal=goal; npc.state='walk'; }

  // ---------- day placement ----------
  reset(minute){
    this.clear();
    const phase = phaseAt(minute).id;
    const lectureSeats = this.world.seats.filter(s=>s.kind==='lecture');
    // shuffle seat order
    for (let i=lectureSeats.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [lectureSeats[i],lectureSeats[j]]=[lectureSeats[j],lectureSeats[i]]; }

    if (phase==='arrival'){
      for (let i=0;i<30;i++){
        const x = rnd(-7,7), z = rnd(76,104);
        const npc = this.spawn('student', x, z);
        const toLecture = i < 20;
        if (toLecture){
          const seat = lectureSeats[i];
          npc.seat = seat; seat.occupied = true;
          this.routeTo(npc, seat.x, seat.z+.35, 'seat');
          // route through lecture door
          npc.pts.splice(1, 0, {x:-30, z:-4.6}, {x:-30, z:-7.5});
        } else {
          const spot = pick([[-6,8],[6,8],[-12,20],[12,20],[0,22],[-3,34],[4,36]]);
          this.routeTo(npc, spot[0]+rnd(-1,1), spot[1]+rnd(-1,1), 'idle');
        }
      }
      // guard at the gate
      this.spawn('staff', 2.6, 67, { role:'guard' });
      this.spawn('staff', -18, 20, { role:'wanderer' });
      this.spawn('staff', 30, 30, { role:'wanderer' });
    }
    else if (phase==='lecture'){
      for (let i=0;i<26;i++){
        const seat = lectureSeats[i];
        const npc = this.spawn('student', seat.x, seat.z+.35);
        sitOn(npc.g, seat); npc.seat = seat; seat.occupied = true;
        npc.state = 'sit';
      }
      for (let i=0;i<6;i++){
        const spot = pick([[-6,8],[6,8],[0,22],[-10,10],[10,12],[-2,36]]);
        this.spawn('student', spot[0], spot[1]).state='idle';
      }
      this.spawnLecturer(true);
      this.spawn('staff', 2.6, 67, { role:'guard' });
      this.spawn('staff', -18, 20, { role:'wanderer' });
    }
    else if (phase==='break'){
      this.breakScatter();
      this.spawnLecturer(false);
      this.spawn('staff', 2.6, 67, { role:'guard' });
      this.spawn('staff', -18, 20, { role:'wanderer' });
      this.spawn('staff', 30, 30, { role:'wanderer' });
    }
    else if (phase==='lunch'){
      this.lunchScatter(minute);
      this.spawnLecturer(false);
      this.spawn('staff', 2.6, 67, { role:'guard' });
      this.spawn('staff', -18, 20, { role:'wanderer' });
    }
    else if (phase==='sports'){
      this.sportsScatter();
      this.spawn('staff', -30, 10, { role:'wanderer' });
      this.spawn('staff', 2.6, 67, { role:'guard' });
    }
    else { // dismissal
      this.dismissalScatter();
    }
    this._phaseId = phase;
  }

  spawnLecturer(onStage){
    const lec = this.spawn('staff', -30, onStage? -30.4 : 0, { role:'lecturer', scarf: 0x8f4130 });
    lec.g.position.y = .55;
    if (onStage){ lec.state='teach'; }
    else {
      lec.g.position.set(36, 0, -16);
      this.walkStraight(lec, [{x:36,z:-12},{x:20,z:8},{x:0,z:15},{x:-30,z:-2},{x:-30,z:-5},{x:-30,z:-8},{x:-30,z:-29.6}], 'teach');
      lec.g.position.y = 0;
    }
    lec.g.position.y = onStage ? .55 : 0;
    this.lecturer = lec;
    this._lecturerSpawned = true;
  }

  breakScatter(){
    const students = this.npcs.filter(n=>n.type==='student');
    // library readers
    const libSeats = this.world.seats.filter(s=>s.kind==='table');
    let li=0;
    for (const n of students.slice(0,4)){
      const s = libSeats[li++ % libSeats.length];
      if (s && !s.occupied){
        n.seat=s; s.occupied=true;
        this.routeTo(n, s.x, s.z, 'seat');
        if (n.g.position.z < -10){ /* already north */ }
      }
    }
    // café terrace sitters
    const benchSeats = this.world.seats.filter(s=>s.kind==='bench');
    for (const n of students.slice(4,9)){
      const s = benchSeats[(li++) % benchSeats.length];
      if (s && !s.occupied){
        n.seat=s; s.occupied=true;
        this.routeTo(n, s.x, s.z, 'seat');
      }
    }
    // basketball onlookers
    for (const n of students.slice(9,13)){
      this.routeTo(n, rnd(-52,-40), rnd(22,28), 'idle');
    }
    // pitch joggers
    for (const n of students.slice(13,17)){
      n.run = true; n.speed = 3.2*rnd(.9,1.1);
      this.routeTo(n, -22, -42, 'jog');
      n.goal='jog';
    }
    // courtyard wanderers
    for (const n of students.slice(17)){
      this.routeTo(n, rnd(-12,12), rnd(4,26), 'idle');
    }
  }

  lunchScatter(minute){
    const students = this.npcs.filter(n=>n.type==='student');
    const tableSeats = this.world.seats.filter(s=>s.kind==='table');
    let i=0;
    for (const n of students){
      if (i>=30) break;
      // group of 3-4 to same table
      const s = tableSeats[i % tableSeats.length];
      if (s && !s.occupied){
        n.seat=s; s.occupied=true;
        this.routeTo(n, s.x, s.z, 'seat');
      }
      i++;
    }
    // stragglers outside (will flee to shelter if raining)
    for (let k=0;k<4;k++){
      const n = this.spawn('student', rnd(-6,6), rnd(78,96));
      this.routeTo(n, rnd(-10,10), rnd(6,24), 'idle');
    }
  }

  sportsScatter(){
    const students = this.npcs.filter(n=>n.type==='student');
    for (const n of students.slice(0,8)){
      this.routeTo(n, pick([-53,-39])+rnd(-1,1), rnd(22,28), 'idle');
    }
    for (const n of students.slice(8,16)){
      n.run=true; n.speed=3.3*rnd(.9,1.1);
      this.routeTo(n, -22, -42, 'jog'); n.goal='jog';
    }
    for (const n of students.slice(16,22)){
      this.routeTo(n, rnd(24,46), rnd(-34,-18), 'idle');
    }
    for (const n of students.slice(22)){
      this.routeTo(n, rnd(-12,12), rnd(2,26), 'idle');
    }
  }

  dismissalScatter(){
    const students = this.npcs.filter(n=>n.type==='student');
    students.forEach((n,idx)=>{ n.leaver = idx < 20; });
    // bus queue
    const queue = students.filter(n=>n.leaver);
    queue.forEach((n,i)=>{
      n.queueSlot = i;
      const slot = this.queuePos(i);
      this.routeTo(n, slot.x+rnd(-.3,.3), slot.z+rnd(-.4,.4), 'queue');
    });
    // car families → parking
    for (const n of students.slice(20)){
      this.routeTo(n, 44+rnd(-4,10), 30+rnd(-3,6), 'idle');
    }
    // a couple walk out of the gate
    this.spawn('student', 0, 60, { role:'exiting' }).leaver=false;
    const ex = this.npcs[this.npcs.length-1];
    this.routeTo(ex, rnd(-3,3), rnd(84,96), 'idle');
    this.spawn('staff', 2.6, 67, { role:'guard' });
  }

  queuePos(i){
    // line extends north (−z) from the bus door on the west side
    return { x: 10.6 - (i%2)*.55, z: 53.6 - Math.floor(i/2)*1.15 };
  }

  // ---------- phase changes during live play ----------
  onPhaseChange(phase, minute){
    if (phase==='lecture'){
      // anyone without a seat drifts to courtyard
      for (const n of this.npcs){
        if (n.type!=='student') continue;
        if (!n.seat && n.state!=='sit'){
          this.routeTo(n, rnd(-12,12), rnd(4,26), 'idle');
        }
      }
      if (!this._lecturerSpawned) this.spawnLecturer(false);
    }
    else if (phase==='break'){
      for (const n of this.npcs){
        if (n.seat){ n.seat.occupied=false; n.seat=null; }
        if (n.role==='lecturer'){
          this.walkStraight(n, [{x:-30,z:-8},{x:-30,z:-4},{x:0,z:15},{x:36,z:-12}], 'gone');
          n.goal='leave';
          continue;
        }
        if (n.type==='student') this.routeTo(n, rnd(-14,14), rnd(2,28), 'idle');
      }
      this._lecturerSpawned = false; this.lecturer=null;
    }
    else if (phase==='lunch'){
      const students = this.npcs.filter(n=>n.type==='student');
      const tableSeats = this.world.seats.filter(s=>s.kind==='table');
      let i=0;
      for (const n of students){
        if (n.seat){ n.seat.occupied=false; n.seat=null; }
        if (i<30){
          const s = tableSeats[i % tableSeats.length];
          if (s && !s.occupied){ n.seat=s; s.occupied=true; this.routeTo(n, s.x, s.z, 'seat'); }
        }
        i++;
      }
    }
    else if (phase==='sports'){
      for (const n of this.npcs){
        if (n.seat){ n.seat.occupied=false; n.seat=null; }
        if (n.type==='student') this.routeTo(n, rnd(-50,40), rnd(-40,26), 'idle');
      }
    }
    else if (phase==='dismissal'){
      const students = this.npcs.filter(n=>n.type==='student');
      students.forEach((n,idx)=>{ n.leaver = idx<20; });
      const queue = students.filter(n=>n.leaver);
      queue.forEach((n,i)=>{
        n.queueSlot=i;
        const slot=this.queuePos(i);
        this.routeTo(n, slot.x, slot.z, 'queue');
      });
      for (const n of students.slice(20)) this.routeTo(n, 44+rnd(-4,10), 30+rnd(-3,6), 'idle');
    }
    this._phaseId = phase;
  }

  // ---------- per-frame ----------
  update(dt, minute, rain){
    const phase = phaseAt(minute).id;
    if (phase !== this._phaseId) this.onPhaseChange(phase, minute);

    // lecturer spawn at 510 during play
    if (minute>=510 && minute<612 && !this._lecturerSpawned && this.lecturer==null) this.spawnLecturer(false);

    // rain retreat
    if (rain > .3){
      for (const n of this.npcs){
        if (n.type!=='student') continue;
        const p = n.g.position;
        if (isIndoor(p.x,p.z) || n.state==='sit' || n.state==='queue' || n.entering) continue;
        if (n.fleeing) continue;
        n.fleeing = true;
        // nearest shelter
        let best=null, bd=1e9;
        for (const s of SHELTERS){
          const d=(s.x-p.x)**2+(s.z-p.z)**2;
          if (d<bd){bd=d;best=s;}
        }
        this.routeTo(n, best.x+rnd(-1.4,1.4), best.z+rnd(-.8,.8), 'shelter');
      }
    } else {
      for (const n of this.npcs) n.fleeing = false;
    }

    // bus boarding
    if (this.boardOpen) this.updateBoarding(dt);

    // bus gone: remaining queuers walk home out of the gate
    if (this.busDeparted){
      for (const n of this.npcs){
        if ((n.state==='queue'||n.state==='walk') && n.goal==='queue' && !n.exitWalked){
          n.exitWalked = true;
          this.routeTo(n, rnd(-2.5,2.5), rnd(86,96), 'idle');
        }
      }
    }

    // queue shuffle toward door as slots free
    this.updateQueue();

    // move + animate
    for (const n of this.npcs){
      if (n.state==='gone') continue;
      this.step(n, dt, minute);
      animateCharacter(n.g, dt, minute);
    }
    this.separate();
  }

  step(npc, dt, minute){
    const g = npc.g;
    if (npc.state==='walk' || npc.state==='board'){
      const tgt = npc.pts[npc.pi];
      if (!tgt){ this.arrive(npc); return; }
      const dx = tgt.x-g.position.x, dz = tgt.z-g.position.z;
      const d = Math.hypot(dx,dz);
      if (d < .28){
        npc.pi++;
        if (npc.pi>=npc.pts.length) this.arrive(npc);
      } else {
        const sp = npc.speed * (npc.state==='board'? 1.15:1);
        g.position.x += dx/d*sp*dt;
        g.position.z += dz/d*sp*dt;
        const wantYaw = Math.atan2(dx,dz);
        npc.yaw += shortestAngle(npc.yaw, wantYaw) * Math.min(1, dt*8);
        g.rotation.y = npc.yaw;
        g.userData.anim = npc.run? 'jog':'walk';
      }
    }
    else if (npc.state==='sit'){
      g.userData.anim='sit';
    }
    else if (npc.state==='idle'){
      npc.idleT -= dt;
      g.userData.anim='idle';
      // occasional look-around
      if (npc.idleT<0){
        npc.idleT = rnd(14,40);
        if (npc.role!=='lecturer' && npc.type==='student' && Math.random()<.5) this.retarget(npc, minute);
      }
    }
    else if (npc.state==='teach'){
      g.userData.anim='teach';
      g.position.y = .55;
    }
    else if (npc.state==='queue'){
      g.userData.anim='idle';
      // face the bus
      const wantYaw = Math.atan2(BUS_DOOR.x-g.position.x, BUS_DOOR.z-g.position.z);
      npc.yaw += shortestAngle(npc.yaw, wantYaw)*Math.min(1,dt*5);
      g.rotation.y = npc.yaw;
    }
    else if (npc.state==='cheer'){
      g.userData.anim='cheer';
      npc.idleT-=dt;
      if (npc.idleT<0){ npc.idleT=rnd(3,8); g.userData.anim='idle'; npc.state='idle'; }
    }
  }

  arrive(npc){
    switch (npc.goal){
      case 'seat': {
        if (npc.seat){ sitOn(npc.g, npc.seat); npc.state='sit'; }
        else { npc.state='idle'; npc.idleT=rnd(10,30); }
        break;
      }
      case 'shelter': {
        npc.state='idle'; npc.idleT=rnd(6,14);
        break;
      }
      case 'queue': {
        npc.state='queue';
        break;
      }
      case 'teach': {
        npc.state='teach';
        npc.g.position.y=.55;
        break;
      }
      case 'boarded': {
        npc.state='gone';
        npc.boarded=true;
        this.boardedCount++;
        this.scene.remove(npc.g);
        break;
      }
      case 'jog': {
        // loop around the pitch
        npc.run=true;
        const loop = [ {x:22,z:-42},{x:22,z:-82},{x:-22,z:-82},{x:-22,z:-42} ];
        npc.pts = loop; npc.pi = (npc.pi+1)%loop.length; npc.goal='jog';
        npc.state='walk';
        break;
      }
      case 'gone': {
        npc.state='gone';
        this.scene.remove(npc.g);
        break;
      }
      default: {
        npc.state='idle';
        npc.idleT=rnd(8,30);
        if (npc.role==='guard' || npc.role==='wanderer') this.wanderStep(npc);
      }
    }
    npc.goal = null;
  }

  retarget(npc, minute){
    const phase = phaseAt(minute).id;
    if (phase==='break'){
      const r = Math.random();
      if (r<.3){
        const seats = this.world.seats.filter(s=>!s.occupied && (s.kind==='bench'||s.kind==='table'));
        if (seats.length){
          const s = pick(seats);
          npc.seat=s; s.occupied=true;
          this.routeTo(npc, s.x, s.z, 'seat');
          return;
        }
      }
      if (r<.5){ this.routeTo(npc, rnd(-52,-40), rnd(22,28), 'idle'); return; }
      if (r<.7){ npc.run=true; this.routeTo(npc, -22, -42, 'jog'); npc.goal='jog'; return; }
      this.routeTo(npc, rnd(-14,14), rnd(2,28), 'idle');
    }
    else if (phase==='sports'){
      if (Math.random()<.4){ npc.run=true; this.routeTo(npc, rnd(-52,-40), rnd(22,28), 'idle'); npc.run=false; }
      else this.routeTo(npc, rnd(-14,14), rnd(2,28), 'idle');
    }
    else {
      this.wanderStep(npc);
    }
  }

  wanderStep(npc){
    const spots = [[0,15],[-12,-2],[12,-6],[30,20],[-24,10],[20,40],[-30,-40],[36,-12],[0,52]];
    const s = pick(spots);
    npc.run=false;
    this.routeTo(npc, s[0]+rnd(-3,3), s[1]+rnd(-3,3), 'idle');
  }

  // ---------- bus boarding ----------
  queuedNPCs(){
    return this.npcs.filter(n=>n.state==='queue' && !n.entering);
  }
  queuedCount(){ return this.queuedNPCs().length; }

  updateBoarding(dt){
    const q = this.queuedNPCs();
    if (!q.length) return;
    // sort by distance to door; nearest boards
    q.sort((a,b)=>{
      const da=(a.g.position.x-BUS_DOOR.x)**2+(a.g.position.z-BUS_DOOR.z)**2;
      const db=(b.g.position.x-BUS_DOOR.x)**2+(b.g.position.z-BUS_DOOR.z)**2;
      return da-db;
    });
    const front = q[0];
    if (!front.entering){
      front.entering = true;
      front.state='board';
      front.run=false;
      front.pts = [ {x:BUS_DOOR.x, z:BUS_DOOR.z}, {x:13.6, z:BUS_DOOR.z} ];
      front.pi=0; front.goal='boarded';
    }
  }

  updateQueue(){
    // shift queued NPCs toward their slots
    const q = this.queuedNPCs().sort((a,b)=>a.queueSlot-b.queueSlot);
    q.forEach((n,i)=>{
      const slot = this.queuePos(i);
      const dx=slot.x-n.g.position.x, dz=slot.z-n.g.position.z;
      const d=Math.hypot(dx,dz);
      if (d>.4 && n.state==='queue'){
        n.state='walk'; n.goal='queue'; n.run=false;
        n.pts=[slot]; n.pi=0;
      }
    });
  }

  // ---------- separation ----------
  separate(){
    const ns = this.npcs;
    for (let i=0;i<ns.length;i++){
      const a=ns[i];
      if (a.state==='sit'||a.state==='gone') continue;
      for (let j=i+1;j<ns.length;j++){
        const b=ns[j];
        if (b.state==='sit'||b.state==='gone') continue;
        const dx=b.g.position.x-a.g.position.x;
        const dz=b.g.position.z-a.g.position.z;
        const d2=dx*dx+dz*dz;
        const min=.62;
        if (d2<min*min && d2>1e-6){
          const d=Math.sqrt(d2), push=(min-d)*.5;
          const nx=dx/d, nz=dz/d;
          a.g.position.x-=nx*push; a.g.position.z-=nz*push;
          b.g.position.x+=nx*push; b.g.position.z+=nz*push;
        }
      }
    }
  }
}

function shortestAngle(from, to){
  let d = (to-from) % (Math.PI*2);
  if (d > Math.PI) d -= Math.PI*2;
  if (d < -Math.PI) d += Math.PI*2;
  return d;
}