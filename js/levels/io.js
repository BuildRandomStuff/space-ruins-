import * as THREE from 'three';
import { G, V, C, clamp, damp, mesh, mat, box, cyl, ball, glow, makeSign } from '../util.js';
import { lit, flatDist, me, skyBeam } from '../kit.js';
import { puff } from '../rover.js';

// Io: volcano bouncing. Geysers throw you high into the air to catch fuel cells, and then from rock to rock over the lava lake.
const FIELD = [[-34, -30], [52, -66], [-8, -118]], LAKE = [-91, -184];

function geyser(L, p, { v = 12, every = 4.5, at = 0, r = 1.7, onLaunch, plat } = {}) {
  const g = new THREE.Group(), y = plat ? 0.02 : 0; for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, o = mesh(new THREE.DodecahedronGeometry(0.34 + (i % 3) * 0.12), mat(0xc9a83a, { r: 0.9, flat: true }), Math.cos(a) * (r + 0.25), y, Math.sin(a) * (r + 0.25), g); o.rotation.set(i, i * 2, i); } const mt = lit(0xff8a3a, { transparent: true, opacity: 0.75 }), disc = mesh(new THREE.CircleGeometry(r, 32).rotateX(-Math.PI / 2), mt, 0, 0.07 + y, 0, g), h = glow(0xffa040, 4.5, 0.3); h.position.y = 0.6; g.add(h); void disc;
  const ring = mesh(new THREE.TorusGeometry(r, 0.09, 8, 44).rotateX(Math.PI / 2), lit(0xffe27a), 0, 0.12 + y, 0, g), S = []; for (let i = 0; i < 9; i++) { const s = glow(i % 3 ? 0xffd88a : 0xffffff, 2.4, 0); s.material.blending = THREE.NormalBlending; g.add(s); S.push(s); } g.position.copy(p); L.group.add(g);
  const J = { p, r, v, g, t: at, every, blow: 0 }; L.tick((dt) => {
    J.t += dt; const k = J.t / every; if (k >= 1) { J.t = 0; J.blow = 1; J.hit = false; if (G.head.distanceTo(J.p) < 45) { G.audio.play('rumble', 0.35); G.audio.play('whoosh'); } } J.blow = Math.max(0, J.blow - dt / 1.1); g.position.copy(J.p); ring.scale.setScalar(1 - clamp(k, 0, 1) * 0.75); mt.opacity = 0.35 + k * 0.6; h.material.opacity = 0.2 + k * 0.5 + J.blow * 0.4; h.scale.setScalar(4 + k * 2 + J.blow * 5);
    S.forEach((s, i) => { const q = (i / 9 + G.time * 1.6) % 1; s.position.set(Math.sin(i * 5 + G.time) * 0.5 * q, q * v * 0.85, Math.cos(i * 3) * 0.5 * q); s.material.opacity = J.blow * 0.55 * (1 - q); s.scale.setScalar(1.4 + q * 3.4); });
    if (J.blow > 0.35 && !J.hit) { const P = G.player, f = P.seat ? P.seat.pos : P.feet; if (flatDist(f, J.p) < r + (P.seat ? 1 : 0.25) && f.y - J.p.y < (P.seat ? 1.3 : 0.4) && f.y - J.p.y > -1) { J.hit = true; if (P.seat) { P.seat.vy = v * 0.85; P.seat.air = true; P.seat.pos.y += 0.3; } else { P.grapple = null; P.vel.y = v; P.ground = false; G.rig.position.y += 0.15; } G.input.hands.forEach((q) => q.buzz(1, 300)); L.launched = (L.launched || 0) + 1; onLaunch?.(J); } }
  }); return J;
}
const cell = () => { const g = new THREE.Group(); mesh(cyl(0.2, 0.2, 0.62, 22), lit(0xff7a3a), 0, 0, 0, g); for (const y of [-0.34, 0.34]) mesh(cyl(0.25, 0.25, 0.1, 22), mat(C.white, { r: 0.35 }), 0, y, 0, g); mesh(new THREE.TorusGeometry(0.26, 0.03, 8, 30).rotateX(Math.PI / 2), mat(C.red), 0, 0, 0, g); g.add(glow(0xff9a4a, 2.6, 0.55)); return g; };
// something to catch in mid air
function floaty(L, p, take) { const o = cell(); o.position.copy(p); L.group.add(o); const s = { o, p, on: true }; L.tick((dt) => { if (!s.on) return; o.rotation.y += dt * 2; o.position.y = p.y + Math.sin(G.time * 2 + p.x) * 0.2; const q = me(); if (Math.min(G.head.distanceTo(o.position), q.distanceTo(o.position)) < 2.3) { s.on = false; let t = 0; const from = o.position.clone(); L.tick((e) => { if (t >= 1) return; t = Math.min(1, t + e * 2.2); o.position.lerpVectors(from, G.ellie.mouth, t); o.scale.setScalar(1 - t + 0.001); if (t >= 1) o.visible = false; }); G.input.hands.forEach((h) => h.buzz(0.8, 90)); take(s); } }); return s; }

async function field(m, n) {
  const L = m.L, c = L.flat(FIELD[n][0], FIELD[n][1], 9, 40), want = [3, 4, 5][n], J = [], F = []; let got = 0; await m.travel(c, `Drive to geyser field ${n + 1}`, 'io_go', 14); if (n === 0) { await m.say('io_geyser'); } else m.tell('io_field_' + (n + 1)); L.airSpeed = 7;
  const N = [3, 4, 4][n]; for (let i = 0; i < N; i++) { const a = (i / N) * 6.283 + n, d = i ? 9 + n * 1.5 : 0, q = V(c.x + Math.sin(a) * d, 0, c.z + Math.cos(a) * d), p = i ? L.flat(q.x, q.z, 2.2, 8) : L.flat(c.x, c.z, 2.2, 4); J.push(geyser(L, p, { v: [9, 11.5, 13.5][n], every: [3.6, 3.8, 4][n], at: i * 1.1 })); }
  // cells hang at the top of a jump: some straight above, some between two geysers
  const apex = J[0].v ** 2 / (2 * L.gravity); for (let i = 0; i < want; i++) { const j = J[i % N], k = J[(i + 1) % N], mid = i < N ? 0 : 0.42, p = j.p.clone().lerp(k.p, mid); p.y = Math.max(j.p.y, L.road(p.x, p.z)) + apex * (i < N ? [0.62, 0.8, 0.95, 0.7][i % 4] : 0.72) + 1.2; F.push(floaty(L, p, () => { got++; m.progress(); G.audio.play('gate'); G.audio.play('note', 440 + got * 90); if (got < want && got % 2) m.tell('io_cell_' + ((n + got) % 2 + 1), { chatter: true }); })); }
  m.geysers = { J, F }; const text = () => `Stand on a geyser and catch the fuel cells: ${got} of ${want}`; let was = -1; m.goal(text(), () => F.find((f) => f.on)?.p || null, 'io_geyser'); await m.until(() => { if (got !== was) { was = got; m.text = text(); G.ui.objective(m.text); } return got >= want; }); G.audio.play('win'); await m.say(['io_field_ok_1', 'io_field_ok_2', 'io_field_ok_3'][n]); m.cells = (m.cells || 0) + want;
}

// Rocks in the lava, each with its own geyser that throws you to the next
async function lake(m) {
  const L = m.L, sea = L.waterY ?? L.ground0(LAKE[0] + 8, LAKE[1]); L.platforms ||= []; const h = me(), from = Math.atan2(h.x - LAKE[0], h.z - LAKE[1]); let d = 70; for (let r = 20; r < 90; r += 1) { const x = LAKE[0] + Math.sin(from) * r, z = LAKE[1] + Math.cos(from) * r; if (!L.isHot(x, L.road(x, z), z) && L.road(x, z) > sea + 0.6) { d = r; break; } } const shore = L.flat(LAKE[0] + Math.sin(from) * (d + 4), LAKE[1] + Math.cos(from) * (d + 4), 2, 8); await m.travel(shore, 'Drive to the lava lake', 'hint_goal', 9); m.tell('io_lake'); L.airSpeed = 7; const y = sea + 1.7, P = [], end = V(LAKE[0], y + 1.2, LAKE[1]), dir = end.clone().sub(shore).setY(0), len = dir.length(), k = Math.max(3, Math.round(len / 10.5)); dir.normalize(); const side = V(-dir.z, 0, dir.x);
  const stone = (p, r) => { const o = mesh(new THREE.CylinderGeometry(r, r * 0.72, 2.6, 16, 2), new THREE.MeshStandardMaterial({ color: 0x8a7433, roughness: 0.95, flatShading: true }), p.x, p.y - 1.3, p.z, L.group); void o; L.platforms.push({ x: p.x, z: p.z, r, y: p.y }); L.solid(p.x, p.z, r * 0.9, -1e3, p.y - 0.4); };
  for (let i = 1; i < k; i++) { const p = shore.clone().addScaledVector(dir, (len * i) / k).addScaledVector(side, Math.sin(i * 2.1) * 2.6); p.y = Math.max(y + (i % 2) * 0.7, L.ground0(p.x, p.z) + 0.5); stone(p, 3); P.push(p); } stone(end, 4.2); P.push(end); const first = shore.clone(); let at = -1; const V0 = (a, b) => { const g = L.gravity, dy = b.y - a.y, dist = flatDist(a, b), t = dist / 4.6; return Math.sqrt(Math.max(36, 2 * g * (dy + 2) + (g * t * 0.5) ** 2)); };
  const J = [first, ...P.slice(0, -1)].map((p, i) => geyser(L, p.clone(), { v: V0(p, P[i]), every: 3.4, at: i * 0.6, r: 1.6, plat: i > 0 })); m.lake = { P, J, at: () => at }; L.onRescue = () => { m.tell('io_slip', { chatter: true }); };
  const text = () => `Bounce across the lava: ${at + 1} of ${P.length}`; m.goal(text(), () => P[Math.min(at + 1, P.length - 1)].clone(), 'io_lake'); await m.until(() => { const f = G.player.feet; for (let i = P.length - 1; i > at; i--) if (flatDist(f, P[i]) < (i === P.length - 1 ? 4.2 : 3) && f.y - P[i].y > -0.6 && f.y - P[i].y < 1.4 && G.player.vel.y <= 0.01) { at = i; if (J[i + 1]) { J[i + 1].t = 0; J[i + 1].blow = 0; } // time to aim
      L.checkpoint = P[i].clone(); m.text = text(); G.ui.objective(m.text); m.progress(); G.audio.play('gate'); G.audio.play('note', 392 + i * 98); break; } if (at < 0) L.checkpoint = first.clone(); return at >= P.length - 1; });
  L.checkpoint = end.clone(); await m.say('io_island'); m.shipItem(end.clone().add(V(0, 1.3, 0)), { float: true }); m.goal('Take the thruster', () => m.part.pos, 'hint_generic'); skyBeam(L, end, 0xff5a3a, 50, 0.4);
}
export default async (m) => {
  const L = m.L; await m.chapter(0, async () => { await m.say('io_arrive'); await field(m, 0); }); await m.chapter(1, async () => { await field(m, 1); await field(m, 2); }); await m.chapter(2, () => lake(m)); await m.until(() => m.got); const c = m.L.checkpoint; if (c) { L.ring.position.copy(c).add(V(-2, 0, 0)); L.ring.scale.setScalar(0.9); } await m.finish('io_got');
};
void damp; void box; void ball; void makeSign; void puff;
