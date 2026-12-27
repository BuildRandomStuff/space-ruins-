import * as THREE from 'three';
import { G, clamp } from './util.js';
import { LINES } from './lines.js';

// All sound effects and music are synthesised here. Ellie's voice is real recorded speech in assets/voice.
export class Audio {
  constructor() { this.ctx = null; this.buffers = {}; this.queue = []; this.current = null; this.level = 0; this.log = []; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const c = (this.ctx = new A()); this.master = c.createDynamicsCompressor(); this.master.connect(c.destination);
    this.sfx = c.createGain(); this.music = c.createGain(); this.voice = c.createGain(); this.duck = c.createGain();
    this.sfx.connect(this.master); this.music.connect(this.duck); this.duck.connect(this.master);
    this.analyser = c.createAnalyser(); this.analyser.fftSize = 256; this.wave = new Uint8Array(256);
    this.pan = c.createPanner(); this.pan.panningModel = 'HRTF'; this.pan.refDistance = 1.2; this.pan.rolloffFactor = 0.5;
    this.voice.connect(this.analyser); this.analyser.connect(this.pan); this.pan.connect(this.master);
    const n = c.sampleRate * 2, b = (this.noiseBuf = c.createBuffer(1, n, c.sampleRate)), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.volumes(); this.playMusic(this.mood || 'calm');
  }
  volumes() { if (!this.ctx) return; const s = G.save.settings; this.sfx.gain.value = s.sfx; this.music.gain.value = s.music * 0.35; this.voice.gain.value = s.voice * 1.6; }

  // ---------- voice ----------
  async load(id) {
    if (this.buffers[id]) return this.buffers[id];
    return (this.buffers[id] = fetch(`assets/voice/${id}.mp3`).then((r) => { if (!r.ok) throw new Error('no voice ' + id); return r.arrayBuffer(); }).then((a) => this.ctx.decodeAudioData(a)).catch(() => null));
  }
  preload(ids) { if (this.ctx) ids.forEach((i) => this.load(i)); }
  // Returns a promise that resolves when the line has finished (or was skipped).
  say(id, { now = false, chatter = false } = {}) {
    if (!LINES[id]) { console.warn('missing line', id); return Promise.resolve(); }
    if (chatter && (this.current || this.queue.length)) return Promise.resolve();
    if (now) this.hush();
    return new Promise((done) => { this.queue.push({ id, done }); this.pump(); });
  }
  hush() { for (const q of this.queue) q.done(); this.queue = []; const c = this.current; if (c) { this.current = null; try { c.src?.stop(); } catch { /* already over */ } c.done(); } }
  async pump() {
    if (this.current || !this.queue.length) return;
    const q = (this.current = this.queue.shift()); this.log.push(q.id); const [who, text] = LINES[q.id];
    G.ui?.subtitle(who, text); let dur = 1 + text.length * 0.062;
    const finish = () => { if (this.current !== q) return; this.current = null; G.ui?.subtitle(null); q.done(); this.pump(); };
    if (this.ctx && this.ctx.state === 'running') {
      const buf = await Promise.race([this.load(q.id), new Promise((r) => setTimeout(r, 4000, null))]);
      if (this.current !== q) return;
      if (buf) { const s = (q.src = this.ctx.createBufferSource()); s.buffer = buf; s.connect(this.voice); s.start(); dur = buf.duration + 0.25; }
    }
    setTimeout(finish, dur * 1000 * (this.fast || 1));
  }
  get speaking() { return !!this.current; }
  update() {
    if (!this.ctx) return;
    this.analyser.getByteTimeDomainData(this.wave); let s = 0; for (const v of this.wave) s += Math.abs(v - 128); this.level = clamp((s / 256 / 22), 0, 1);
    this.duck.gain.setTargetAtTime(this.current ? 0.35 : 1, this.ctx.currentTime, 0.25);
    const L = this.ctx.listener, p = G.head, f = G.headDir; if (!p) return;
    if (L.positionX) { L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z; L.forwardX.value = f.x; L.forwardY.value = f.y; L.forwardZ.value = f.z; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; } else { L.setPosition(p.x, p.y, p.z); L.setOrientation(f.x, f.y, f.z, 0, 1, 0); }
    const e = G.ellie?.mouth; if (e) { this.pan.positionX.value = e.x; this.pan.positionY.value = e.y; this.pan.positionZ.value = e.z; }
    if (this.engine) { const t = this.ctx.currentTime, v = this.engineSpeed || 0; this.engine.o.frequency.setTargetAtTime(46 + v * 13, t, 0.1); this.engine.f.frequency.setTargetAtTime(170 + v * 90, t, 0.1); this.engine.g.gain.setTargetAtTime(this.engineOn ? 0.1 + v * 0.018 : 0, t, 0.15); }
  }

  // ---------- effects ----------
  tone(f, d = 0.2, { type = 'sine', v = 0.25, to = null, at = 0, a = 0.005 } = {}) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0004, t + d); o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + d + 0.05);
  }
  noise(d = 0.2, { f = 900, q = 0.8, v = 0.3, to = null, at = 0, type = 'bandpass' } = {}) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true; b.type = type; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + d); b.Q.value = q;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0005, t + d); s.connect(b); b.connect(g); g.connect(this.sfx); s.start(t, Math.random()); s.stop(t + d + 0.05);
  }
  play(n, k = 1) {
    if (!this.ctx) return;
    switch (n) {
      case 'step': this.noise(0.09, { f: 260 + Math.random() * 160, v: 0.13 * k, q: 0.6 }); break;
      case 'grab': this.tone(320, 0.07, { type: 'triangle', to: 480 }); break;
      case 'drop': this.noise(0.12, { f: 200, v: 0.35 * k }); break;
      case 'thump': this.noise(0.4, { f: 150, to: 60, v: 0.8 * k, q: 0.5, type: 'lowpass' }); this.tone(70, 0.35, { to: 34, v: 0.35 * k }); break;
      case 'call': [660, 880, 1320].forEach((f, i) => this.tone(f, 0.16, { type: 'triangle', v: 0.14, at: i * 0.08 })); this.noise(1.2, { f: 2400, to: 260, v: 0.25, q: 0.7 }); break;
      case 'gate': this.tone(660, 0.22, { type: 'triangle', v: 0.2 }); this.tone(990, 0.4, { type: 'triangle', v: 0.2, at: 0.08 }); break;
      case 'bad': this.tone(220, 0.25, { type: 'square', v: 0.08 }); this.tone(165, 0.4, { type: 'square', v: 0.08, at: 0.14 }); break;
      case 'rumble': this.noise(1.8 * k, { f: 90, to: 160, v: 0.55, q: 0.4, type: 'lowpass' }); break;
      case 'whoosh': this.noise(1.1, { f: 400, to: 2600, v: 0.4, q: 0.7 }); break;
      case 'splash': this.noise(0.7, { f: 1100, to: 300, v: 0.4, q: 0.5 }); break;
      case 'motor': this.tone(120, 0.12, { type: 'sawtooth', to: 150, v: 0.05 }); break;
      case 'snap': this.tone(420, 0.09, { type: 'square', v: 0.1 }); this.tone(840, 0.3, { v: 0.22, at: 0.07 }); this.tone(1260, 0.4, { v: 0.12, at: 0.13 }); this.noise(0.08, { f: 1800, v: 0.3 }); break;
      case 'click': this.tone(900, 0.05, { type: 'square', v: 0.07 }); break;
      case 'hover': this.tone(620, 0.04, { v: 0.05 }); break;
      case 'arm': this.noise(0.28, { f: 700, to: 2400, v: 0.13 }); this.tone(180, 0.3, { type: 'sawtooth', to: 520, v: 0.05 }); break;
      case 'hook': this.noise(0.09, { f: 2600, v: 0.3 }); this.tone(240, 0.14, { type: 'square', v: 0.09, to: 120 }); break;
      case 'miss': this.tone(300, 0.18, { type: 'triangle', to: 170, v: 0.12 }); break;
      case 'wipe': this.noise(0.12, { f: 3200, v: 0.09, q: 0.4 }); break;
      case 'weld': this.noise(0.07, { f: 4200 + Math.random() * 2000, v: 0.16, q: 2 }); break;
      case 'punch': this.noise(0.18, { f: 420, to: 140, v: 0.6 }); this.noise(0.25, { f: 3600, v: 0.14, at: 0.02 }); break;
      case 'smash': this.noise(0.5, { f: 1500, to: 240, v: 0.6 }); for (let i = 0; i < 6; i++) this.tone(1400 + Math.random() * 2600, 0.2, { v: 0.05, at: i * 0.04 }); break;
      case 'lever': this.tone(140, 0.3, { type: 'sawtooth', to: 70, v: 0.12 }); this.noise(0.12, { f: 900, v: 0.3, at: 0.2 }); break;
      case 'win': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.6, { at: i * 0.11, v: 0.16, type: 'triangle' })); break;
      case 'power': this.tone(55, 2.2, { type: 'sawtooth', to: 220, v: 0.12, a: 0.4 }); this.tone(110, 2.6, { to: 440, v: 0.16, a: 0.6 }); [392, 523, 784].forEach((f, i) => this.tone(f, 1.6, { at: 1.4 + i * 0.12, v: 0.09, type: 'triangle' })); break;
      case 'launch': this.noise(5, { f: 120, to: 620, v: 0.55, q: 0.4, type: 'lowpass' }); this.tone(40, 4.5, { type: 'sawtooth', to: 120, v: 0.12, a: 0.8 }); break;
      case 'warp': this.tone(90, 3.2, { type: 'sawtooth', to: 1400, v: 0.09, a: 1 }); this.noise(3.4, { f: 300, to: 5000, v: 0.22, q: 1 }); break;
      case 'duck': this.tone(880, 0.08, { type: 'square', to: 520, v: 0.1 }); this.tone(760, 0.12, { type: 'square', to: 420, v: 0.1, at: 0.12 }); break;
      case 'secret': [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.35, { at: i * 0.08, v: 0.13 })); break;
      case 'beep': this.tone(1300, 0.06, { v: 0.12 }); break;
      case 'hot': this.noise(0.7, { f: 3000, to: 700, v: 0.3 }); break;
      case 'golf': this.noise(0.05, { f: 2600, v: 0.6 }); this.tone(1500, 0.06, { v: 0.2 }); break;
      case 'heart': this.tone(700, 0.12, { to: 1050, v: 0.12 }); this.tone(1050, 0.2, { v: 0.1, at: 0.1 }); break;
      case 'note': this.tone(k, 1.3, { type: 'triangle', v: 0.26 }); this.tone(k * 2, 0.8, { v: 0.09 }); this.tone(k * 3.01, 0.4, { v: 0.04 }); break;
    }
  }
  startEngine() { if (!this.ctx || this.engine) return; const c = this.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; f.type = 'lowpass'; g.gain.value = 0; o.connect(f); f.connect(g); g.connect(this.sfx); o.start(); this.engine = { o, f, g }; }

  // ---------- gentle generative music ----------
  playMusic(mood) {
    this.mood = mood; if (!this.ctx) return; clearInterval(this.mt);
    const M = { calm: [220, [0, 3, 7, 10, 14], 3.4], ship: [196, [0, 4, 7, 11, 14], 3], warm: [174.6, [0, 5, 7, 12, 16], 3.6], ice: [246.9, [0, 2, 7, 9, 14], 3.8], fire: [146.8, [0, 3, 5, 10, 12], 3], wonder: [207.7, [0, 4, 7, 9, 14], 3.2], party: [261.6, [0, 4, 7, 9, 12], 0.42] };
    const [base, scale, gap] = M[mood] || M.calm; const st = (n) => base * 2 ** (n / 12); let i = 0;
    const step = () => {
      if (!this.ctx || document.hidden && !G.renderer.xr.isPresenting) return; const c = this.ctx, t = c.currentTime;
      const voice = (f, d, v, type) => { const o = c.createOscillator(), g = c.createGain(), l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 900; o.type = type; o.frequency.value = f; o.detune.value = Math.random() * 8 - 4; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * 0.4); g.gain.linearRampToValueAtTime(0, t + d); o.connect(l); l.connect(g); g.connect(this.music); o.start(t); o.stop(t + d + 0.1); };
      if (mood === 'party') { voice(st(scale[i % 5]), 0.4, 0.4, 'square'); if (i % 2 === 0) voice(st(-24 + [0, 0, 5, 7][(i >> 2) % 4]), 0.4, 0.8, 'sawtooth'); } else {
        voice(st(scale[Math.floor(Math.random() * scale.length)] - 12), gap * 2.6, 0.42, 'triangle'); if (i % 2 === 0) voice(st(-24 + [0, 5, 3, 7][(i >> 2) % 4]), gap * 3, 0.5, 'sine'); if (Math.random() < 0.55) voice(st(scale[Math.floor(Math.random() * scale.length)] + 12), gap * 1.4, 0.12, 'sine');
      } i++;
    };
    step(); this.mt = setInterval(step, gap * 1000);
  }
}
