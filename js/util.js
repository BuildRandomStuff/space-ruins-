import * as THREE from 'three';

// Shared game state. Every module reads and writes this one object.
export const G = {
  renderer: null, scene: null, camera: null, rig: null, input: null, audio: null, ellie: null, player: null,
  level: null, time: 0, dt: 0, standalone: /OculusBrowser|Quest|Pico|Mobile VR/i.test(navigator.userAgent),
  save: null, blue: { value: 0 }, items: [], touchables: [],
};

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- saving ----------
const KEY = 'space-ruins-v1';
const fresh = () => ({ stage: 0, where: 'world', free: false, seenShip: false, rover: false, step: null, ducks: {}, eggs: {}, echoes: {}, settings: { blue: false, turn: 'snap', vignette: true, move: 'smooth', music: 0.5, voice: 1, sfx: 0.8, subtitles: true, hand: 'right' } });
export function loadSave() {
  const f = fresh();
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) return { ...f, rover: !!(s.stage > 0 || s.free), ...s, settings: { ...f.settings, ...(s.settings || {}) } }; } catch { /* a damaged save starts over */ }
  return f;
}
export function store() { try { localStorage.setItem(KEY, JSON.stringify(G.save)); } catch { /* private window: play without saving */ } }
export function resetProgress() { const s = G.save.settings; G.save = fresh(); G.save.settings = s; store(); }

// ---------- drawing helpers ----------
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData = { c, x }; return t;
}
export function roundRect(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
export function wrap(x, text, max) {
  const out = []; let line = '';
  for (const w of String(text).split(' ')) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > max && line) { out.push(line); line = w; } else line = t; }
  if (line) out.push(line); return out;
}
export const FONT = '"Segoe UI", Roboto, system-ui, sans-serif';

// A flat text sign. Call sign.set(text) to change it.
export function makeSign(text, { w = 0.6, h = 0.2, px = 900, size = 46, bg = 'rgba(10,22,34,.82)', fg = '#eaf6ff', edge = '#5fd4e6', align = 'center', bold = true } = {}) {
  const W = Math.round(w * px), H = Math.round(h * px);
  const tex = canvasTex(W, H, () => {});
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false, fog: false }));
  m.set = (t) => {
    if (m.userData.text === t) return m; m.userData.text = t;
    const { x } = tex.userData; x.clearRect(0, 0, W, H);
    if (bg) { x.fillStyle = bg; roundRect(x, 4, 4, W - 8, H - 8, 26); x.fill(); }
    if (edge) { x.strokeStyle = edge; x.lineWidth = 4; roundRect(x, 4, 4, W - 8, H - 8, 26); x.stroke(); }
    x.fillStyle = fg; x.textAlign = align; x.textBaseline = 'middle';
    let s = size, lines;
    for (;;) { x.font = `${bold ? 600 : 400} ${s}px ${FONT}`; lines = String(t).split('\n').flatMap((l) => wrap(x, l, W - 50)); if (lines.length * s * 1.25 < H - 20 || s < 16) break; s -= 2; }
    lines.forEach((l, i) => x.fillText(l, align === 'center' ? W / 2 : 28, H / 2 + (i - (lines.length - 1) / 2) * s * 1.25));
    tex.needsUpdate = true; return m;
  };
  return m.set(text);
}

const glowTex = canvasTex(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
export function glow(color, size, opacity = 0.8) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false })); s.scale.setScalar(size); return s;
}
export function blob(size = 1, opacity = 0.45) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, color: 0x000000, transparent: true, opacity, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  m.scale.set(size, 1, size); m.renderOrder = 2; return m;
}

// Simple painted materials, cached so props share them.
const cache = {};
export function mat(color, { m = 0, r = 0.55, e = 0, flat = false } = {}) {
  const k = [color, m, r, e, flat].join();
  return (cache[k] ||= new THREE.MeshStandardMaterial({ color, metalness: m, roughness: r, emissive: e ? color : 0, emissiveIntensity: e, flatShading: flat }));
}
export const C = { white: 0xe9e9e6, red: 0xc4161c, dark: 0x24262a, metal: 0x9a9ca2, gold: 0xffb347, teal: 0x35e0d8, blue: 0x7fd0ff, warm: 0xffd08a };
export function mesh(geo, material, x = 0, y = 0, z = 0, parent) { const o = new THREE.Mesh(geo, material); o.position.set(x, y, z); parent?.add(o); return o; }
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (a, b, h, n = 20) => new THREE.CylinderGeometry(a, b, h, n);
export const ball = (r, n = 20) => new THREE.SphereGeometry(r, n, Math.round(n * 0.7));

export function disposeTree(o) {
  o.traverse((n) => {
    if (n.userData.keep) return;
    n.geometry?.dispose?.();
    for (const m of [].concat(n.material || [])) { if (Object.values(cache).includes(m) || m.userData?.shared) continue; for (const v of Object.values(m)) if (v?.isTexture && v !== glowTex && !v.userData?.shared) v.dispose(); if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u.value?.isTexture && !u.value.userData?.shared) u.value.dispose(); m.dispose(); }
  });
}
