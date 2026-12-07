// ── DOM HUD: clock, menus, map, mobile controls, intro ──
import { phaseAt, rainAt, LAYOUT as L } from './config.js';

const $ = id => document.getElementById(id);

export class UI {
  constructor(callbacks){
    this.cb = callbacks;   // {setTime, restart, gfx, snd, start}
    this.gfxLevel = 'high';
    this.muted = false;
    this._toastT = null;

    // intro
    const intro = $('intro');
    const dismiss = ()=>{
      if (intro.classList.contains('hide')) return;
      intro.classList.add('hide');
      this.cb.start && this.cb.start();
    };
    intro.addEventListener('pointerdown', dismiss);

    // buttons
    $('btnMap').onclick = ()=> this.toggleMap();
    $('mapclose').onclick = ()=> this.toggleMap(false);
    $('mapwrap').addEventListener('pointerdown', e=>{ if(e.target.id==='mapwrap') this.toggleMap(false); });
    $('btnTime').onclick = ()=> this.toggleTime();
    $('btnGfx').onclick = ()=>{
      this.gfxLevel = this.gfxLevel==='high' ? 'low' : 'high';
      $('btnGfx').classList.toggle('on', this.gfxLevel==='low');
      this.cb.gfx && this.cb.gfx(this.gfxLevel);
      this.toast(this.gfxLevel==='low' ? 'Graphics: performance mode' : 'Graphics: full quality');
    };
    $('btnSnd').onclick = ()=>{
      this.muted = !this.muted;
      $('btnSnd').textContent = this.muted ? '🔇' : '🔊';
      $('btnSnd').classList.toggle('on', this.muted);
      this.cb.snd && this.cb.snd(this.muted);
    };
    $('btnHelp').onclick = ()=> this.toggleHelp();
    $('help').addEventListener('pointerdown', e=>{ if(e.target.id==='help') this.toggleHelp(false); });

    for (const b of document.querySelectorAll('#timemenu button')){
      b.onclick = ()=>{
        this.toggleTime(false);
        this.cb.setTime && this.cb.setTime(+b.dataset.t);
      };
    }

    addEventListener('keydown', e=>{
      if (e.target && (e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA')) return;
      if (e.code==='KeyM') this.toggleMap();
      if (e.code==='KeyT') this.toggleTime();
      if (e.code==='KeyR') this.cb.restart && this.cb.restart();
      if (e.code==='Slash' && e.shiftKey) this.toggleHelp();
      if (e.code==='Escape'){
        this.toggleMap(false); this.toggleTime(false); this.toggleHelp(false);
      }
    });

    this.mapCtx = $('mapcv').getContext('2d');
    this._setupTouch();
  }

  toggleMap(force){
    const w = $('mapwrap');
    const show = force!==undefined ? force : !w.classList.contains('show');
    w.classList.toggle('show', show);
    if (show) this.drawMap();
  }
  toggleTime(force){
    const m = $('timemenu');
    const show = force!==undefined ? force : !m.classList.contains('show');
    m.classList.toggle('show', show);
  }
  toggleHelp(force){
    const h = $('help');
    const show = force!==undefined ? force : !h.classList.contains('show');
    h.classList.toggle('show', show);
  }

  toast(msg, ms=2600){
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(()=> t.classList.remove('show'), ms);
  }

  setHint(label){
    const h = $('hint');
    if (!label){ h.style.display='none'; this._hint=null; return; }
    if (this._hint!==label){
      this._hint = label;
      h.innerHTML = label.replace(/\(E\)/, '<b>E</b>');
    }
    h.style.display='block';
  }

  flashScore(n){
    const s = $('score');
    s.textContent = n===1 ? 'BUCKET!' : `${n} IN A ROW`;
    s.classList.add('show');
    clearTimeout(this._scoreT);
    this._scoreT = setTimeout(()=> s.classList.remove('show'), 1400);
  }

  updateHUD(minute, rain, playerPos, busPos){
    const h = Math.floor(minute/60), m = Math.floor(minute%60);
    $('clock').textContent = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
    const ph = minute>=960 ? {name:'Home time'} : phaseAt(minute);
    $('phase').textContent = ph.name;
    $('weatherIco').textContent = rain>0 ? '🌧' : (minute>870? '🌇':'☀️');
    this._busPos = busPos;
    this._playerPos = playerPos;
  }

  // ── campus map ──
  drawMap(){
    const g = this.mapCtx, W=460, H=460;
    // world x[-88,88], z[-92,124]
    const s = Math.min(W/180, H/220);
    const ox = W/2, oz = H/2 - (( -92+124)/2)*s;
    const X = x => ox + x*s;
    const Z = z => oz + z*s;
    g.clearRect(0,0,W,H);
    g.fillStyle = '#3d5a33'; g.fillRect(0,0,W,H);
    // grounds
    g.fillStyle = '#4a6b3d';
    g.fillRect(X(-80), Z(-85), 160*s, 155*s);
    // road
    g.fillStyle = '#33363e';
    g.fillRect(X(-4), Z(70), 8*s, 50*s);
    // crossing
    g.fillStyle = '#d8d2c0';
    for (let x=-3.4;x<=3.4;x+=1.2) g.fillRect(X(x-.25), Z(71), .5*s, 6*s);
    // courtyard
    g.fillStyle = '#cbb894';
    g.beginPath(); g.arc(X(0), Z(L.courtyard.z), L.courtyard.r*s, 0, 7); g.fill();
    // fountain
    g.fillStyle = '#5f8fb4';
    g.beginPath(); g.arc(X(0), Z(L.courtyard.z), 3.4*s, 0, 7); g.fill();
    // buildings
    const bld = (x1,z1,x2,z2,c,label)=>{
      g.fillStyle = c;
      g.fillRect(X(x1), Z(z1), (x2-x1)*s, (z2-z1)*s);
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth=1;
      g.strokeRect(X(x1), Z(z1), (x2-x1)*s, (z2-z1)*s);
      if (label){
        g.fillStyle = '#f4e9d8'; g.font = `${Math.max(9,4*s)}px sans-serif`; g.textAlign='center';
        g.fillText(label, X((x1+x2)/2), Z((z1+z2)/2)+3);
      }
    };
    bld(L.lecture.x1, L.lecture.z1, L.lecture.x2, L.lecture.z2, '#a34f36', 'Lectures');
    bld(L.tower.x-3.5, L.tower.z-3.5, L.tower.x+3.5, L.tower.z+3.5, '#8f4130', '');
    // bridge
    g.fillStyle = '#31406e';
    g.fillRect(X(-14), Z(-23.4), 14.6*s, 2.8*s);
    bld(L.library.x1, L.library.z1, L.library.x2, L.library.z2, '#c9b48a', 'Library');
    bld(L.cafe.x1, L.cafe.z1, L.cafe.x2, L.cafe.z2, '#c96f4a', 'Cafeteria');
    // court & pitch
    g.fillStyle = '#9c6b45';
    g.fillRect(X(L.court.x1), Z(L.court.z1), (L.court.x2-L.court.x1)*s, (L.court.z2-L.court.z1)*s);
    g.fillStyle = '#5f9440';
    g.fillRect(X(L.pitch.x1), Z(L.pitch.z1), (L.pitch.x2-L.pitch.x1)*s, (L.pitch.z2-L.pitch.z1)*s);
    // parking + bus bay
    g.fillStyle = '#3c4048';
    g.fillRect(X(L.parking.x1), Z(L.parking.z1), (L.parking.x2-L.parking.x1)*s, (L.parking.z2-L.parking.z1)*s);
    g.fillRect(X(9.6), Z(51.5), 9*s, 11*s);
    // gate
    g.fillStyle = '#d9a45b';
    g.fillRect(X(-6), Z(69.4), 12*s, 1.4*s);
    g.fillStyle = '#f4e9d8'; g.font = `${Math.max(9,4*s)}px sans-serif`; g.textAlign='center';
    g.fillText('GATE', X(0), Z(73));
    // bus
    if (this._busPos){
      g.fillStyle = '#31406e';
      g.beginPath(); g.arc(X(this._busPos.x), Z(this._busPos.z), 4, 0, 7); g.fill();
      g.strokeStyle = '#f4e9d8'; g.stroke();
    }
    // player arrow
    if (this._playerPos){
      const p = this._playerPos;
      g.save();
      g.translate(X(p.x), Z(p.z));
      g.rotate(-(p.yaw ?? 0) + Math.PI);
      g.fillStyle = '#ffd24a';
      g.beginPath(); g.moveTo(0,-7); g.lineTo(5,6); g.lineTo(-5,6); g.closePath(); g.fill();
      g.strokeStyle = '#20242f'; g.stroke();
      g.restore();
    }
    // north
    g.fillStyle = '#f4e9d8'; g.font = 'bold 13px sans-serif'; g.textAlign='left';
    g.fillText('N ↑', 12, 20);
  }

  // ── mobile controls ──
  _setupTouch(){
    const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints>0;
    if (!isTouch) return;
    document.body.classList.add('touch');
    const stick = $('stick'), nub = $('sticknub');
    let stickId = null, sx=0, sy=0;
    const onMove = this.cb.move || (()=>{});

    addEventListener('touchstart', e=>{
      for (const t of e.changedTouches){
        if (t.clientX < innerWidth*.45 && stickId===null){
          stickId = t.identifier; sx=t.clientX; sy=t.clientY;
          stick.style.display='block';
          stick.style.left = (sx-55)+'px';
          stick.style.top = (sy-55)+'px';
          nub.style.left='32px'; nub.style.top='32px';
        }
      }
    }, {passive:true});
    addEventListener('touchmove', e=>{
      for (const t of e.changedTouches){
        if (t.identifier===stickId){
          let dx=(t.clientX-sx)/45, dy=(t.clientY-sy)/45;
          const l=Math.hypot(dx,dy);
          if (l>1){dx/=l;dy/=l;}
          nub.style.left=(32+dx*32)+'px'; nub.style.top=(32+dy*32)+'px';
          onMove(dx,dy);
        }
      }
    }, {passive:true});
    const end = e=>{
      for (const t of e.changedTouches){
        if (t.identifier===stickId){
          stickId=null; stick.style.display='none'; onMove(0,0);
        }
      }
    };
    addEventListener('touchend', end); addEventListener('touchcancel', end);

    $('abtn').addEventListener('touchstart', e=>{ e.preventDefault(); this.cb.action && this.cb.action(); });
    $('bbtn').addEventListener('touchstart', e=>{ e.preventDefault(); this.cb.shoot && this.cb.shoot(); });
  }
}