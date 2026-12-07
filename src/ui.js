// All the DOM around the canvas: clock, map, prompts, panels and the day bar.

import { PHASES } from './schedule.js';
import { formatClock } from './utils.js';

export class UI {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.campus = null;
    this.mapOpen = false;
    this.helpOpen = false;
    this.toastTimer = 0;
    this.el = {
      clock: document.getElementById('schoolClock'),
      phase: document.getElementById('phaseName'),
      clockFill: document.getElementById('clockFill'),
      dayDot: document.getElementById('dayDot'),
      prompt: document.getElementById('prompt'),
      promptKey: document.getElementById('promptKey'),
      promptText: document.getElementById('promptText'),
      subtitle: document.getElementById('subtitle'),
      subtitleSpeaker: document.getElementById('subtitleSpeaker'),
      subtitleText: document.getElementById('subtitleText'),
      mapPanel: document.getElementById('mapPanel'),
      mapCanvas: document.getElementById('mapCanvas'),
      helpPanel: document.getElementById('helpPanel'),
      ridePanel: document.getElementById('ridePanel'),
      rideTitle: document.getElementById('rideTitle'),
      rideText: document.getElementById('rideText'),
      rideExit: document.getElementById('rideExit'),
      toast: document.getElementById('toast'),
      flyoverHint: document.getElementById('flyoverHint'),
      pauseButton: document.getElementById('pauseButton'),
      soundLabel: document.getElementById('soundLabel'),
      qualityLabel: document.getElementById('qualityLabel'),
      mobileControls: document.getElementById('mobileControls'),
      joystick: document.getElementById('joystick'),
      stick: document.getElementById('stick'),
      btnInteract: document.getElementById('btnInteract'),
      btnShoot: document.getElementById('btnShoot'),
    };
    this.phaseButtons = [...document.querySelectorAll('[data-phase]')];
    this.actionButtons = [...document.querySelectorAll('[data-action]')];

    for (const btn of this.actionButtons) btn.addEventListener('click', () => this.action(btn.dataset.action));
    for (const btn of this.phaseButtons) btn.addEventListener('click', () => this.handlers.onPhase?.(btn.dataset.phase));
    this.el.rideExit.addEventListener('click', () => this.action('rideExit'));

    const coarse = window.matchMedia('(pointer: coarse)').matches;
    if (coarse) this.el.mobileControls.style.display = 'block';
  }

  init(campus) {
    this.campus = campus;
  }

  action(name) {
    this.handlers.onAction?.(name);
  }

  bindInteract(fn) {
    this.el.btnInteract.addEventListener('click', fn);
  }

  bindShoot(fn) {
    this.el.btnShoot.addEventListener('click', fn);
  }

  setPrompt(key, text) {
    if (!text) {
      this.el.prompt.classList.add('hidden');
      return;
    }
    this.el.prompt.classList.remove('hidden');
    this.el.promptKey.textContent = key;
    this.el.promptText.textContent = text;
  }

  setClock(minutes, phaseLabel, progress) {
    this.el.clock.textContent = formatClock(minutes);
    this.el.phase.textContent = phaseLabel;
    this.el.clockFill.style.width = `${(progress * 100).toFixed(1)}%`;
    this.el.dayDot.style.left = `${(progress * 100).toFixed(2)}%`;
    const active = PHASES.find((p) => progress >= p.start && progress < p.end);
    for (const btn of this.phaseButtons) btn.classList.toggle('active', btn.dataset.phase === active?.id);
  }

  setSubtitle(speaker, text) {
    if (!text) {
      this.el.subtitle.classList.add('hidden');
      return;
    }
    this.el.subtitle.classList.remove('hidden');
    this.el.subtitleSpeaker.textContent = speaker;
    this.el.subtitleText.textContent = text;
  }

  toast(message, ms = 2200) {
    this.el.toast.textContent = message;
    this.el.toast.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.el.toast.classList.add('hidden'), ms);
  }

  setRide(show, title = 'Riding the 8:10 home', text = 'The bus is pulling out. You can hop off whenever you like.') {
    this.el.ridePanel.classList.toggle('hidden', !show);
    this.el.rideTitle.textContent = title;
    this.el.rideText.textContent = text;
  }

  setFlyover(active) {
    this.el.flyoverHint.classList.toggle('hidden', !active);
  }

  setPaused(paused) {
    this.el.pauseButton.textContent = paused ? 'Resume' : 'Pause';
    this.el.pauseButton.setAttribute('aria-pressed', String(paused));
  }

  setSound(muted) {
    this.el.soundLabel.textContent = muted ? 'Muted' : 'Sound';
    const btn = this.el.soundLabel.closest('button');
    if (btn) btn.setAttribute('aria-pressed', String(muted));
  }

  setQuality(quality) {
    this.el.qualityLabel.textContent = quality === 'high' ? 'High' : 'Low';
  }

  toggleMap(force) {
    this.mapOpen = force ?? !this.mapOpen;
    this.el.mapPanel.classList.toggle('hidden', !this.mapOpen);
    if (this.mapOpen) this.drawMap();
    return this.mapOpen;
  }

  toggleHelp(force) {
    this.helpOpen = force ?? !this.helpOpen;
    this.el.helpPanel.classList.toggle('hidden', !this.helpOpen);
    return this.helpOpen;
  }

  closePanels() {
    this.toggleMap(false);
    this.toggleHelp(false);
  }

  drawMap(player = null) {
    if (!this.campus) return;
    const canvas = this.el.mapCanvas;
    const g = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const pad = 18;
    const span = 210;
    const scale = Math.min((W - pad * 2) / span, (H - pad * 2) / span);
    const cx = W / 2;
    const cy = H / 2;
    const toX = (x) => cx + x * scale;
    const toY = (z) => cy + z * scale;

    g.fillStyle = '#e9dfcb';
    g.fillRect(0, 0, W, H);

    const colors = {
      green: '#a8b98a', road: '#8d8d8a', path: '#d9c9a8', courtyard: '#d3c1a0',
      water: '#7fa6b5', class: '#b45d3f', food: '#d9a44f', library: '#34406e',
      arts: '#8a4a5a', tower: '#8c4128', bridge: '#34406e', court: '#6d8d62',
      pitch: '#7ea164', parking: '#a3a3a0', bus: '#5f6f9e', gate: '#5c5142',
    };

    for (const f of this.campus.mapFeatures) {
      const x = toX(f.x - f.w / 2);
      const y = toY(f.z - f.d / 2);
      const w = f.w * scale;
      const h = f.d * scale;
      g.fillStyle = colors[f.kind] || '#c9bfa9';
      if (f.kind === 'green') {
        g.beginPath();
        g.roundRect(4, 4, W - 8, H - 8, 10);
        g.fill();
        continue;
      }
      if (f.kind === 'water') {
        g.beginPath(); g.ellipse(toX(f.x), toY(f.z), w / 2, h / 2, 0, 0, Math.PI * 2); g.fill();
        continue;
      }
      g.beginPath();
      g.roundRect(x, y, w, h, f.kind === 'road' ? 0 : 3);
      g.fill();
      if (['class', 'food', 'library', 'arts', 'tower', 'bus'].includes(f.kind)) {
        g.strokeStyle = 'rgba(40,32,24,0.35)';
        g.lineWidth = 1;
        g.stroke();
      }
      if (f.label && w > 28 && h > 12) {
        g.fillStyle = f.kind === 'class' || f.kind === 'library' || f.kind === 'arts' ? '#f6ecda' : '#3a3226';
        g.font = '600 9px "Segoe UI", sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(f.label, x + w / 2, y + h / 2);
      }
    }

    // crossing markers
    g.fillStyle = '#f6ecda';
    for (const c of this.campus.crossings) {
      g.fillRect(toX(c.minX), toY((c.minZ + c.maxZ) / 2) - 1, (c.maxX - c.minX) * scale, 2);
    }

    // compass
    g.fillStyle = '#4a4034';
    g.font = '600 12px Georgia, serif';
    g.textAlign = 'center';
    g.fillText('N', W - 26, 30);
    g.beginPath();
    g.moveTo(W - 26, 36); g.lineTo(W - 31, 48); g.lineTo(W - 21, 48); g.closePath(); g.fill();

    // player
    if (player) {
      const px = toX(player.x);
      const py = toY(player.z);
      g.fillStyle = 'rgba(217,164,79,0.28)';
      g.beginPath(); g.arc(px, py, 12, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#d9a44f';
      g.strokeStyle = '#2b2419';
      g.lineWidth = 1.5;
      g.beginPath(); g.arc(px, py, 5, 0, Math.PI * 2); g.fill(); g.stroke();
      const a = player.heading ?? 0;
      g.strokeStyle = '#2b2419';
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(px + Math.sin(a) * 12, py + Math.cos(a) * 12);
      g.stroke();
    }
  }
}
