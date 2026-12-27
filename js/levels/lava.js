import * as THREE from 'three';
import { G, V, C, clamp, mesh, mat, box, cyl, ball, glow, blob } from '../util.js';
import { lit, flatDist, me, put, skyBeam, tower } from '../kit.js';
import { Item, Socket } from '../items.js';
import { puff } from '../rover.js';

// 55 Cancri e: the floor really is lava. Grey stones are safe, red ones sink, blue ones move and purple ones blink.
const LOOK = { safe: [0x6d6660, 0.12], sink: [0xb0391f, 0.3], move: [0x2f6fae, 0.35], blink: [0x8a52d6, 0.4] };
export function stone(L, p, kind = 'safe', { r = 1.5, h = 1.1, to = null, t = 6, at = 0, on = 4.6, off = 1.5 } = {}) {
  const [c, e] = LOOK[kind], m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: e, roughness: 0.85, flatShading: true, transparent: kind === 'blink' }), o = mesh(new THREE.CylinderGeometry(r, r * 0.78, h, 12, 1), m, p.x, p.y - h / 2, p.z, L.group); o.rotation.y = p.x * 3; const q = { x: p.x, z: p.z, r: r * 0.98, y: p.y, float: true, shaky: kind !== 'safe', kind, mesh: o, vx: 0, vz: 0 }; L.platforms.push(q); let T = at, sunk = 0, away = 0, was = true;
  q.ready = () => (kind === 'blink' ? !q.off && T % (on + off) < on - 2.3 : kind === 'sink' ? sunk < 0.05 : true); if (kind === 'safe') return q;
  L.tick((dt) => {
    if (!dt) return; T += dt; const here = G.player.ground && L.under(G.player.feet.x, G.player.feet.z, G.player.feet.y) === q;
    if (kind === 'sink') { if (here) { away = 0; sunk += dt * (sunk < 0.25 ? 0.22 : 0.85); if (Math.random() < dt * 5) G.input.hands.forEach((k) => k.buzz(0.3, 30)); } else { away += dt; if (away > 1.6) sunk = Math.max(0, sunk - dt * 1.2); } q.y = p.y - Math.min(sunk, 2.4); o.position.set(p.x + (here ? Math.sin(G.time * 40) * 0.03 : 0), q.y - h / 2, p.z); }
    if (kind === 'move') { const k = (1 - Math.cos((T / t) * 3.1416)) / 2, x = p.x + (to.x - p.x) * k, z = p.z + (to.z - p.z) * k; q.vx = (x - q.x) / dt; q.vz = (z - q.z) / dt; q.x = x; q.z = z; o.position.x = x; o.position.z = z; }
    if (kind === 'blink') { const k = T % (on + off), live = k < on; q.off = !live; const warn = live && k > on - 0.9; m.opacity = live ? (warn ? 0.45 + 0.5 * Math.abs(Math.sin(k * 14)) : 1) : 0.14; if (live !== was) { was = live; if (flatDist(G.head, q) < 9) G.audio.play(live ? 'hover' : 'miss'); } }
  }); return q;
}

// Go along a row of stones. Falling in brings you back to the last flag.
async function hop(m, P, text, line, { far = 2.2, flags = [] } = {}) {
  let at = -1, best = -1; const L = m.L; m.hops = { P, at: () => at, best: () => best }; const say = () => { m.text = `${text}: ${best + 1} of ${P.length}`; G.ui.objective(m.text); }; m.goal(`${text}: 0 of ${P.length}`, () => { const q = P[Math.min(at + 1, P.length - 1)]; return V(q.x, q.y, q.z); }, line); const F = flags.map((i) => flag(L, P[i])); L.onRescue = () => { m.tell(['lava_fall_1', 'lava_fall_2', 'lava_fall_3'][Math.floor(Math.random() * 3)], { chatter: true }); };
  await m.until(() => { if (!G.player.ground) return false; const f = G.player.feet; let i = -1; for (let k = P.length - 1; k >= 0; k--) if (Math.hypot(f.x - P[k].x, f.z - P[k].z) < P[k].r + 0.35 && Math.abs(f.y - P[k].y) < 0.7) { i = k; break; } if (i >= 0) at = i; else if (!L.under(f.x, f.z, f.y)) at = L.road(f.x, f.z) > P[0].y - 3 && flatDist(f, P[0]) < 14 ? -1 : at; if (i > best) { best = i; G.audio.play('note', 392 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24][i % 11] / 12)); say(); m.progress(); const k = flags.indexOf(i); if (k >= 0) { L.checkpoint = V(P[i].x, P[i].y, P[i].z); F[k](); } } return best >= P.length - 1; });
}
function flag(L, p) { const g = new THREE.Group(), c = lit(0xffc23a, { side: THREE.DoubleSide }); mesh(cyl(0.025, 0.025, 1.7, 8), mat(C.metal, { m: 0.7 }), 0, 0.85, 0, g); mesh(new THREE.PlaneGeometry(0.6, 0.36), c, 0.3, 1.5, 0, g); g.position.set(p.x + p.r * 0.7, p.y, p.z - p.r * 0.5); L.group.add(g); return () => { c.color.setHex(0x3ff0b0); G.audio.play('gate'); }; }
// a zigzag of points from a to b
const zig = (a, b, n, w, y) => { const d = b.clone().sub(a).setY(0), s = V(-d.z, 0, d.x).normalize(), P = []; for (let i = 1; i <= n; i++) { const k = i / (n + 1); P.push(a.clone().addScaledVector(d, k).addScaledVector(s, Math.sin(i * 1.7) * w).setY(y(i))); } return P; };
const edge = (L, x, z, dx, dz) => { let k = 0; while (k < 120 && L.road(x + dx * k, z + dz * k) > L.waterY + 0.7) k += 0.5; return V(x + dx * (k - 1.5), 0, z + dz * (k - 1.5)); };

function key(L, p, col) { const g = new THREE.Group(), c = lit(col); mesh(new THREE.OctahedronGeometry(0.2), c, 0, 0, 0, g); mesh(new THREE.TorusGeometry(0.3, 0.025, 8, 30), mat(C.gold, { m: 0.5 }), 0, 0, 0, g); g.add(glow(col, 1.8, 0.6)); g.position.copy(p); L.group.add(g); return g; }
const KEY = [0xff7a2a, 0xffd23a, 0xff4a7a];

export function build(m) {
  const L = m.L; L.platforms ||= []; L.armRange = 7.5; L.airSpeed = 4.8; L.jumpHeight = 2; L.sea0 = L.waterY; const c = L.flat(11, -80, 7, 12), top = tower(L, 27, 2.6, 0x3a2620, c.x, c.z, 77), y0 = L.road(c.x, c.z); (L.keepOff ||= []).push([c.x, c.z, 9]); L.lift = (y) => { L.waterY = y; if (L.sea) L.sea.position.y = y; };
  // the machine that holds the plasma injector
  const p = L.flat(c.x + 3, c.z + 14, 2.4, 10), g = new THREE.Group(); mesh(cyl(1.15, 1.35, 0.5, 28), mat(C.dark, { m: 0.4 }), 0, 0.25, 0, g); mesh(cyl(1.16, 1.16, 0.07, 28), mat(C.red), 0, 0.5, 0, g); const cage = new THREE.Group(); for (let i = 0; i < 12; i++) mesh(cyl(0.025, 0.025, 1.2, 8), mat(C.metal, { m: 0.8 }), Math.cos(i * 0.5236) * 0.55, 1.1, Math.sin(i * 0.5236) * 0.55, cage); mesh(cyl(0.6, 0.6, 0.06, 28), mat(C.white), 0, 1.72, 0, cage); g.add(cage); put(L, g, p, { solid: 1.1, shadow: 4 }); L.keepOff.push([p.x, p.z, 4]); return { c, top, y0, p, g, cage };
}

async function cross(m) {
  const L = m.L, y = L.waterY + 1.15, a = edge(L, 8, -4, 0.02, -1), b = (() => { for (let z = -50; z > -90; z--) if (L.road(16, z) > L.waterY + 1) return V(16, 0, z - 2); return V(16, 0, -72); })(); await m.say('lava_arrive'); m.tell('lava_colours');
  const Q = zig(a, b, 13, 2.6, () => y), K = ['safe', 'safe', 'safe', 'sink', 'sink', 'sink', 'safe', 'move', 'safe', 'move', 'safe', 'blink', 'blink'], big = [6, 8, 10];
  // a moving stone slides from side to side between two big safe ones, so you can always wait for the right moment
  const P = Q.map((p, i) => { if (K[i] !== 'move') return stone(L, p, K[i], { r: big.includes(i) ? 2.1 : 1.55, at: i }); const u = Q[i - 1], w = Q[i + 1], mid = u.clone().lerp(w, 0.5), side = V(u.z - w.z, 0, w.x - u.x).setLength(2.3); return stone(L, mid.clone().add(side), 'move', { r: 1.6, to: mid.clone().sub(side), t: 5, at: i * 2 }); });
  L.checkpoint = V(a.x, L.road(a.x, a.z + 2), a.z + 2); await hop(m, P, 'Jump across the lava', 'lava_colours', { flags: [2, 6, 10] }); m.goal('Jump to the big island', () => b.clone().setY(L.road(b.x, b.z)), 'hint_goal'); await m.until(() => G.player.ground && G.head.z < b.z + 3 && !L.under(G.player.feet.x, G.player.feet.z, G.player.feet.y)); L.checkpoint = null; G.audio.play('win'); await m.say('lava_across');
}

async function keys(m, s, i) {
  const L = m.L, at = [[34, -112], [56, -184], [-2, -232]][i], c = L.flat(at[0], at[1], 6, i ? 30 : 12), y = L.road(c.x, c.z), n = [8, 9, 10][i], P = []; m.tell(`lava_key_${i + 1}`); await m.travel(c, `Drive to fire key ${i + 1} of 3`, 'hint_goal', 14); (L.keepOff ||= []).push([c.x, c.z, 8]);
  const r0 = 4.4, th = 0.72; for (let k = 0; k < n; k++) { const a = k * th + i, p = V(c.x + Math.cos(a) * r0, y + 1 + k * 1.12, c.z + Math.sin(a) * r0), kind = i === 0 ? (k % 3 === 2 ? 'sink' : 'safe') : i === 1 ? (k % 2 ? 'blink' : 'safe') : k % 3 === 1 ? 'move' : k % 3 === 2 ? 'sink' : 'safe', o = {}; if (kind === 'move') { o.to = p.clone().add(V(Math.cos(a) * 2, 0, Math.sin(a) * 2)); o.t = 3.6; } if (kind === 'blink') o.at = k * 1.3; P.push(stone(L, p, kind, { r: 1.35, h: 0.6, ...o })); } const tp = V(c.x, y + 1 + n * 1.12, c.z); P.push(stone(L, tp, 'safe', { r: 1.9, h: 0.8 })); const g = key(L, tp.clone().add(V(0, 1.15, 0)), KEY[i]); L.tick((dt) => { g.rotation.y += dt * 1.6; });
  G.ui.objective(''); if (G.player.seat) { m.goal('Hop out of the rover', () => tp.clone(), 'hint_hopout'); await m.until(() => !G.player.seat); } if (i === 0) m.tell('lava_climb'); await hop(m, P, 'Climb the floating stones', 'lava_climb'); G.audio.play('secret'); let k = 0; L.tick((dt) => { if (k >= 1) return; k = Math.min(1, k + dt * 1.4); g.position.lerp(G.ellie.mouth, k * 0.4); g.scale.setScalar(Math.max(0.01, 1 - k)); if (k >= 1) g.visible = false; }); await m.say(`lava_key_ok_${i + 1}`);
}

async function rise(m, s) {
  const L = m.L; await m.travel(s.p, 'Drive to the plasma machine', 'hint_goal', 8); m.tell('lava_machine'); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, S = V(Math.cos(a) * 0.95, 0.72, Math.sin(a) * 0.95), g0 = Math.atan2(G.head.x - s.p.x, G.head.z - s.p.z) + (i - 1) * 0.7, q = V(s.p.x + Math.sin(g0) * 2.4, 0, s.p.z + Math.cos(g0) * 2.4); q.y = L.height(q.x, q.z) + 1.15; const o = key(L, q, KEY[i]), it = new Item(o, { r: 0.28, tag: 'fire' + i, float: true, spin: 1 }), gh = new THREE.Group(); mesh(new THREE.OctahedronGeometry(0.2), lit(0x49ffd8, { transparent: true, opacity: 0.35, depthWrite: false }), 0, 0, 0, gh); let ok = false; const so = new Socket('fire' + i, s.g, S, { r: 0.75, ghost: gh, onSnap: () => { ok = true; G.audio.play('note', 392 + i * 130); } }); m.goal(`Put the fire keys in the machine: ${i} of 3`, () => (it.held || G.ellie.cargo === it ? so.world() : it.pos), 'lava_machine'); await m.until(() => ok); }
  G.audio.play('power'); let k = 0; await m.until((dt) => { k = Math.min(1, k + dt * 0.7); s.cage.position.y = -k * 1.3; return k >= 1; });
  // the way up: a spiral round the big rock
  const P = [], n = 21, K = ['safe', 'safe', 'move', 'safe', 'sink', 'sink', 'safe', 'blink', 'safe', 'blink', 'safe', 'sink', 'move', 'safe', 'blink', 'sink', 'safe', 'move', 'blink', 'safe', 'safe'], a0 = Math.atan2(s.p.z - s.c.z, s.p.x - s.c.x); const base = L.road(s.c.x + Math.cos(a0) * 5.6, s.c.z + Math.sin(a0) * 5.6), dy = (s.top.y - base - 1.4) / (n - 1); for (let i = 0; i < n; i++) { const a = a0 + i * 0.62, r = 5.6, p = V(s.c.x + Math.cos(a) * r, base + 0.9 + i * dy, s.c.z + Math.sin(a) * r), kind = K[i], o = {}; if (kind === 'move') { o.to = p.clone().add(V(Math.cos(a) * 2, 0, Math.sin(a) * 2)); o.t = 3.6; } if (kind === 'blink') { o.at = i; } P.push(stone(L, p, kind, { r: i % 5 === 3 ? 1.9 : 1.55, h: 0.6, ...o })); } P.push({ x: s.top.x, z: s.top.z, y: s.top.y, r: 2.3 });
  m.shipItem(s.p.clone().add(V(0, 1.45, 0)), { float: true }); m.goal('Take the plasma injector', () => m.part.pos, 'hint_generic'); await m.until(() => m.got); if (!m.free) G.save.carry = 'lava'; L.ring.position.copy(s.top); L.ring.visible = true; m.tell('lava_rise', { now: true }); G.audio.play('rumble', 2); if (G.player.seat) G.player.seat.hop();
  L.checkpoint = V(P[0].x, P[0].y, P[0].z); let y = L.waterY, on = true; const from = L.waterY, f = L.tick((dt) => { if (!on || G.menuOpen) return; const lim = G.player.feet.y - 2.2, slow = clamp((G.player.feet.y - y - 3) / 9, 0.14, 1.6); y = Math.min(Math.max(y, y + dt * (y < base - 1 ? 3.2 : 0.55 * slow)), Math.max(lim, base - 1), s.top.y - 4); L.lift(y); if (Math.random() < dt * 0.35) G.audio.play('rumble'); }); void f; void from;
  await hop(m, P, 'Quick, climb! The lava is rising', 'lava_rise', { flags: [3, 8, 13, 18] }); L.onRescue = null; on = false; L.checkpoint = s.top.clone(); G.audio.play('win'); puff(s.top.clone(), 0xffc23a); await m.say('lava_top'); await m.finish('lava_got');
}
export default async (m, s) => {
  const L = m.L; s.cage.position.y = 0; L.lift(L.sea0); if (!m.step) await m.chapter(0, () => cross(m)); await m.chapter(1, async () => { for (let i = 0; i < 3; i++) await keys(m, s, i); }); await m.chapter(2, () => rise(m, s));
};
void box; void ball; void blob; void me; void skyBeam;
