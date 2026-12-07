// All sound is synthesised with WebAudio - no external files.

export class CampusAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.ready = false;
    this.rainGainValue = 0;
    this.crowdGainValue = 0;
    this.engineGainValue = 0;
    this._bindUnlock();
  }

  _bindUnlock() {
    const unlock = () => {
      this.ensure();
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    window.addEventListener('touchstart', unlock, { passive: true });
  }

  ensure() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      const ctx = new AC();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.75;
      this.master.connect(ctx.destination);

      // reusable noise
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;

      // soft campus ambience: wind through trees + distant voices
      const amb = ctx.createBufferSource();
      amb.buffer = buf;
      amb.loop = true;
      const ambFilter = ctx.createBiquadFilter();
      ambFilter.type = 'bandpass';
      ambFilter.frequency.value = 420;
      ambFilter.Q.value = 0.45;
      this.ambGain = ctx.createGain();
      this.ambGain.gain.value = 0.022;
      amb.connect(ambFilter).connect(this.ambGain).connect(this.master);
      amb.start();

      const crowd = ctx.createBufferSource();
      crowd.buffer = buf;
      crowd.loop = true;
      const crowdFilter = ctx.createBiquadFilter();
      crowdFilter.type = 'bandpass';
      crowdFilter.frequency.value = 720;
      crowdFilter.Q.value = 0.9;
      this.crowdGain = ctx.createGain();
      this.crowdGain.gain.value = 0;
      crowd.connect(crowdFilter).connect(this.crowdGain).connect(this.master);
      crowd.start();

      const rain = ctx.createBufferSource();
      rain.buffer = buf;
      rain.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'highpass';
      rainFilter.frequency.value = 1600;
      this.rainGain = ctx.createGain();
      this.rainGain.gain.value = 0;
      rain.connect(rainFilter).connect(this.rainGain).connect(this.master);
      rain.start();

      // bus engine: low saw + rumble
      this.engineOsc = ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 46;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 180;
      this.engineGain = ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(engineFilter).connect(this.engineGain).connect(this.master);
      this.engineOsc.start();

      this.ready = true;
    } catch (err) {
      console.warn('Audio unavailable', err);
      this.ctx = null;
    }
    return this.ctx;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.ctx) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.linearRampToValueAtTime(muted ? 0 : 0.75, t + 0.15);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _now() { return this.ctx ? this.ctx.currentTime : 0; }

  footstep(surface = 'stone') {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = surface === 'wood' ? 420 : 850 + Math.random() * 250;
    filter.Q.value = 1.1;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t, Math.random() * 1.4, 0.16);
  }

  bell() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99];
    for (let i = 0; i < 3; i++) {
      for (const [f, delay] of [[freqs[i], 0], [freqs[i] * 2.01, 0.01]]) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = f;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t + delay);
        g.gain.exponentialRampToValueAtTime(0.09 / (i + 1), t + delay + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + delay + 2.4);
        osc.connect(g).connect(this.master);
        osc.start(t + delay);
        osc.stop(t + delay + 2.5);
      }
    }
    // strike transient
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    src.connect(hp).connect(g).connect(this.master);
    src.start(t, 0, 0.3);
  }

  whistle() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1800, t);
    osc.frequency.linearRampToValueAtTime(2300, t + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.07, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.45);
  }

  score() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    [660, 880, 1320].forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + i * 0.07);
      g.gain.exponentialRampToValueAtTime(0.06, t + i * 0.07 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.07 + 0.5);
      osc.connect(g).connect(this.master);
      osc.start(t + i * 0.07);
      osc.stop(t + i * 0.07 + 0.55);
    });
  }

  update(dt, { rain = 0, nearCrowd = 0, busSpeed = 0 } = {}) {
    if (!this.ctx || !this.ready) return;
    const t = this.ctx.currentTime;
    const smooth = (param, target, tc = 0.4) => {
      param.setTargetAtTime(target, t, tc);
    };
    smooth(this.rainGain.gain, rain * 0.075, 0.5);
    smooth(this.crowdGain.gain, Math.min(0.05, nearCrowd * 0.05), 0.8);
    smooth(this.engineGain.gain, Math.min(0.09, busSpeed * 0.012), 0.25);
    if (this.engineOsc) this.engineOsc.frequency.setTargetAtTime(40 + busSpeed * 7, t, 0.3);
  }
}
