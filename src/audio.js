// ── Procedural WebAudio: footsteps, rain, bus engine, bell. No audio files. ──
export class AudioSys {
  constructor(){
    this.ctx = null;
    this.muted = false;
    this.started = false;
    this.rainGain = null;
    this.engineGain = null;
    this.engineOsc = null;
    this.lastStep = 0;
  }

  start(){
    if (this.started) return;
    this.started = true;
    try {
      this.ctx = new (window.AudioContext||window.webkitAudioContext)();
      const c = this.ctx;
      this.master = c.createGain();
      this.master.gain.value = this.muted? 0 : .55;
      this.master.connect(c.destination);

      // rain: filtered noise loop
      const len = c.sampleRate*2;
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      let last=0;
      for (let i=0;i<len;i++){
        const w = Math.random()*2-1;
        last = last*.96 + w*.04;         // brown-ish noise
        d[i] = last*3.2;
      }
      this.noiseBuf = buf;
      const src = c.createBufferSource();
      src.buffer = buf; src.loop = true;
      const filt = c.createBiquadFilter();
      filt.type='highpass'; filt.frequency.value=400;
      this.rainGain = c.createGain(); this.rainGain.gain.value = 0;
      src.connect(filt).connect(this.rainGain).connect(this.master);
      src.start();

      // bus engine: low saw + wobble
      this.engineOsc = c.createOscillator();
      this.engineOsc.type='sawtooth';
      this.engineOsc.frequency.value = 46;
      const ef = c.createBiquadFilter();
      ef.type='lowpass'; ef.frequency.value=140;
      this.engineGain = c.createGain(); this.engineGain.gain.value = 0;
      this.engineOsc.connect(ef).connect(this.engineGain).connect(this.master);
      this.engineOsc.start();
      const lfo = c.createOscillator(); lfo.frequency.value=7;
      const lg = c.createGain(); lg.gain.value=3;
      lfo.connect(lg).connect(this.engineOsc.frequency);
      lfo.start();
    } catch(e){ console.warn('audio unavailable', e); }
  }

  setMuted(m){
    this.muted = m;
    if (this.master) this.master.gain.linearRampToValueAtTime(m?0:.55, (this.ctx?.currentTime||0)+.1);
  }

  // rain 0..1, engineDist meters (or -1 off)
  update(dt, rain, engineOn){
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.rainGain.gain.setTargetAtTime(rain*.34, t, .5);
    this.engineGain.gain.setTargetAtTime(engineOn? .16 : 0, t, .4);
    if (engineOn) this.engineOsc.frequency.setTargetAtTime(46+Math.sin(t*2.3)*4, t, .2);
  }

  step(){
    if (!this.ctx || this.muted) return;
    const c=this.ctx, t=c.currentTime;
    if (t - this.lastStep < .22) return;
    this.lastStep = t;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = .8+Math.random()*.4;
    const f = c.createBiquadFilter();
    f.type='bandpass'; f.frequency.value = 300+Math.random()*200; f.Q.value=1.2;
    const g = c.createGain();
    g.gain.setValueAtTime(.16, t);
    g.gain.exponentialRampToValueAtTime(.001, t+.12);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random()*1.5, .14);
  }

  bell(){
    if (!this.ctx || this.muted) return;
    const c=this.ctx, t=c.currentTime;
    for (let i=0;i<3;i++){
      const o=c.createOscillator(); o.type='triangle';
      o.frequency.value = i===0? 660 : 880;
      const g=c.createGain();
      const st = t + i*.55;
      g.gain.setValueAtTime(0, st);
      g.gain.linearRampToValueAtTime(.22, st+.02);
      g.gain.exponentialRampToValueAtTime(.001, st+.5);
      o.connect(g).connect(this.master);
      o.start(st); o.stop(st+.55);
    }
  }

  scoreDing(){
    if (!this.ctx || this.muted) return;
    const c=this.ctx, t=c.currentTime;
    const o=c.createOscillator(); o.type='sine';
    o.frequency.setValueAtTime(880,t);
    o.frequency.exponentialRampToValueAtTime(1320,t+.12);
    const g=c.createGain();
    g.gain.setValueAtTime(.25,t);
    g.gain.exponentialRampToValueAtTime(.001,t+.4);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t+.45);
  }

  doorChime(){
    if (!this.ctx || this.muted) return;
    const c=this.ctx, t=c.currentTime;
    for (const [f,dt] of [[740,0],[590,.18]]){
      const o=c.createOscillator(); o.type='sine'; o.frequency.value=f;
      const g=c.createGain();
      g.gain.setValueAtTime(.14,t+dt);
      g.gain.exponentialRampToValueAtTime(.001,t+dt+.3);
      o.connect(g).connect(this.master);
      o.start(t+dt); o.stop(t+dt+.32);
    }
  }
}