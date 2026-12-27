import * as THREE from 'three';
import { G, V, C, clamp, damp, mesh, mat, box, cyl, ball, glow, blob } from '../util.js';
import { lit, tower, hoop, flatDist, me, skyBeam } from '../kit.js';
import { touch, untouch } from '../items.js';
import { lever } from '../parts.js';
import { puff } from '../rover.js';

// Venus: climbing. Three rock spires, each taller than the last, then a long glide down under the heat shield.
const SPIRES = [{ at: [44, -28], h: 9, r: 2.4, ledges: [], kind: 0 }, { at: [116, 8], h: 16, r: 2.8, ledges: [8.2], kind: 1 }, { at: [68, 104], h: 26, r: 3.3, ledges: [8.6, 17.4], kind: 2 }];
const GRIP = [0xff6a5a, 0xffc23a, 0x4ff2e6, 0x9f7bff];

function spire(m, n) {
  const L = m.L, D = SPIRES[n], c = L.flat(D.at[0], D.at[1], D.r + 3.5, 8), top = tower(L, D.h, D.r, 0xb98a55, c.x, c.z, 40 + n), a0 = Math.atan2(L.spawn.p.x - c.x, L.spawn.p.z - c.z), P = { n, c, top, holds: [], ledges: [], on: false }, y0 = L.ground0(c.x, c.z); (L.keepOff ||= []).push([c.x, c.z, D.r + 3]);
  const rad = (y) => D.r * (1.35 - 0.49 * clamp((y - y0 + 0.6) / D.h, 0, 1)); // the rock is wider at the bottom
  // the path of grips winds round the rock. Every ledge is a place to rest.
  let a = a0, y = y0 + 1.5, i = 0, stop = [...D.ledges, 1e9];
  while (y < top.y - 0.25) {
    if (y - y0 > stop[0] - 0.2) { stop.shift(); const ly = y0 + D.ledges[P.ledges.length], r = rad(ly), p = V(c.x + Math.sin(a) * (r + 0.55), ly, c.z + Math.cos(a) * (r + 0.55)), o = mesh(cyl(1.25, 0.9, 0.35, 22), mat(0x8d6a42, { r: 0.9 }), p.x, ly - 0.18, p.z, L.group); void o; mesh(new THREE.TorusGeometry(1.2, 0.05, 8, 40).rotateX(Math.PI / 2), lit(0x3ff0b0), p.x, ly + 0.02, p.z, L.group); L.platforms.push({ x: p.x, z: p.z, r: 1.25, y: ly, float: true, ledge: P.ledges.length }); P.ledges.push(p); for (const q of P.holds.slice(-2)) q.top = p.clone(); for (const q of P.holds.slice(-4)) q.over = p.clone(); y = ly + 1.5; a += 0.12; }
    for (const s of [-1, 1]) { const A = a + (s * 0.155) / Math.max(rad(y) / 2.4, 1), Y = y + (s > 0 ? 0.28 : 0), r = rad(Y) * 0.985, nrm = V(Math.sin(A), 0, Math.cos(A)), p = V(c.x + nrm.x * r, Y, c.z + nrm.z * r).addScaledVector(nrm, 0.1), kind = D.kind && i % 7 === 5 ? 'crumble' : D.kind === 2 && i % 9 === 4 ? 'hot' : 'ok'; P.holds.push(grip(m, p, nrm, kind, i++)); }
    y += 0.62; a += 0.1 + D.kind * 0.035;
  }
  const lasts = P.holds.slice(-2), rim = top.clone().add(V(Math.sin(a) * D.r * 0.45, 0, Math.cos(a) * D.r * 0.45)); for (const h of lasts) h.top = rim.clone(); for (const h of P.holds.slice(-4)) h.over = rim.clone(); P.start = V(c.x + Math.sin(a0) * (rad(y0) + 0.8), 0, c.z + Math.cos(a0) * (rad(y0) + 0.8)); P.start.y = L.height(P.start.x, P.start.z); P.yaw = a0; return P;
}
function grip(m, p, n, kind, i) {
  const L = m.L, g = new THREE.Group(), col = kind === 'crumble' ? 0xd9c9a0 : kind === 'hot' ? 0x4ff2e6 : GRIP[i % 4], mt = new THREE.MeshStandardMaterial({ color: col, roughness: 0.45, emissive: col, emissiveIntensity: 0.28, flatShading: kind === 'crumble' }), o = mesh(kind === 'crumble' ? new THREE.DodecahedronGeometry(0.15) : ball(0.14, 16), mt, 0, 0, 0, g); o.scale.set(1.25, 0.85, 0.85); g.position.copy(p); g.lookAt(p.clone().add(n)); L.group.add(g);
  const h = { p, n, kind, g, on: true, back: 0, cool: true }, pos = () => p, t = touch(pos, 0.2, (hand) => { if (!h.on) return; if (!h.cool) { G.audio.play('hot'); hand.buzz(1, 200); return; } G.player.grip(h, hand); m.progress(); }, { label: kind === 'crumble' ? 'Grab it, quick!' : 'Grab the grip', far: 2.9, climb: true }); h.t = t;
  h.used = () => { if (kind === 'crumble' && !h.life) h.life = 2.2; }; const let_go = () => { if (G.player.cling === h) G.player.drop(); for (const k of G.input.hands) if (k.hold === h) k.hold = null; };
  if (kind !== 'ok') L.tick((dt) => {
    if (kind === 'crumble') { if (h.life > 0) { h.life -= dt; o.position.set((Math.random() - 0.5) * 0.03, (Math.random() - 0.5) * 0.03, 0); if (h.life <= 0) { h.on = t.on = false; g.visible = false; h.back = 3; let_go(); G.audio.play('smash'); puff(p.clone().add(V(0, -0.3, 0)), 0xd9b98a, 0.35); } } else if (h.back > 0) { h.back -= dt; if (h.back <= 0) { h.on = t.on = true; h.life = 0; g.visible = true; o.position.set(0, 0, 0); } } return; }
    const c = (G.time + i * 0.7) % 7, hot = c > 4.6, warn = c > 3.6 && !hot; h.cool = !hot; mt.color.setHex(hot ? 0xff3a1a : warn && Math.floor(G.time * 7) % 2 ? 0xffa03a : 0x4ff2e6); mt.emissive.copy(mt.color); mt.emissiveIntensity = hot ? 1.2 : 0.3; if (hot && (G.player.cling === h || G.input.hands.some((k) => k.hold === h))) { let_go(); G.audio.play('hot'); G.input.hands.forEach((k) => k.buzz(1, 200)); }
  }); return h;
}

export function build(m) {
  const L = m.L; L.platforms ||= []; const P = SPIRES.map((_, n) => spire(m, n)), W = P.map((p, i) => { const g = new THREE.Group(); mesh(cyl(0.35, 0.45, 0.9, 22), mat(C.white, { r: 0.4 }), 0, 0.45, 0, g); mesh(cyl(0.38, 0.38, 0.1, 22), mat(C.red), 0, 0.7, 0, g); const lv = lever(); lv.position.y = 0.92; g.add(lv); g.position.copy(p.top); g.rotation.y = p.yaw; L.group.add(g); return { g, lv, i }; });
  // steam: a big plume over the next spire until its valve is shut
  const st = P.map((p) => { const S = []; for (let k = 0; k < 10; k++) { const s = glow(0xfff0d0, 5, 0); s.material.blending = THREE.NormalBlending; L.group.add(s); S.push(s); } const o = { S, k: 0, to: 0 }; L.tick((dt) => { o.k = damp(o.k, o.to, 1.5, dt); S.forEach((s, j) => { const q = (G.time * 0.22 + j / 10) % 1; s.position.set(p.top.x + Math.sin(j * 7 + G.time * 0.4) * q * 3, p.top.y + q * 16, p.top.z + Math.cos(j * 5) * q * 3); s.scale.setScalar(3 + q * 9); s.material.opacity = o.k * 0.5 * Math.sin(q * Math.PI); }); }); return o; }); st[1].to = m.step > 0 ? 0 : 1; st[2].to = m.step > 1 ? 0 : 1; m.spires = P; return { P, W, st };
}

async function climb(m, s, n) {
  const L = m.L, P = s.P[n], W = s.W[n]; let falls = 0, high = 0, ledge = -1; await m.travel(P.start, `Drive to rock spire ${n + 1}`, 'venus_go', 9); m.tell(['venus_climb', 'venus_crumble', 'venus_hot'][n]);
  // no arm here: climbing is the game. After a few falls she offers to help.
  L.noGrapple = true; const text = () => (high > 2 ? `Climb to the top: ${Math.round(clamp(high, 0, SPIRES[n].h))} of ${SPIRES[n].h} metres` : 'Grab the coloured grips and climb to the top'), next = () => { const y = G.head.y; let b = null, d = 1e9; for (const h of P.holds) { const e = h.p.y - y; if (e < 0.05) continue; const q = h.p.distanceTo(G.head); if (q < d) { d = q; b = h; } } return b ? b.p : P.top.clone().add(V(0, 0.5, 0)); };
  m.goal(text(), next, 'venus_climb'); let was = ''; m.climbing = P; let air = 0;
  await m.until((dt) => {
    const f = G.player.feet, y = f.y - P.c.y, on = G.player.cling || G.input.hands.some((h) => h.hold); if (on || G.player.ground) high = Math.max(0, y); const t = text(); if (t !== was) { was = t; m.text = t; G.ui.objective(t); }
    const u = L.under(f.x, f.z, f.y); if (G.player.ground && u?.ledge !== undefined && flatDist(f, P.c) < 9 && u.ledge > ledge) { ledge = u.ledge; L.checkpoint = P.ledges[ledge].clone(); G.audio.play('gate'); m.tell('venus_ledge', { chatter: true }); }
    // falling past your last ledge? Ellie catches you.
    if (!on && !G.player.ground && !G.player.grapple && G.player.vel.y < -1) { air += dt; if (ledge >= 0 && f.y < P.ledges[ledge].y - 1.2 && flatDist(f, P.c) < 14) { falls++; air = 0; G.player.rescue('venus_catch'); } } else { if (G.player.ground && air > 0.7 && y < 1 && ledge < 0) { falls++; if (falls === 1) m.tell('venus_fall'); } air = 0; }
    if (falls >= 3 && L.noGrapple) { L.noGrapple = false; m.tell('venus_offer'); } return f.y > P.top.y - 0.3 && flatDist(f, P.c) < SPIRES[n].r && G.player.ground;
  }); L.noGrapple = false; L.checkpoint = null; G.audio.play('win'); m.progress();
  if (n < 2) { m.goal('Pull the lever to shut the steam valve', () => W.lv.userData.arm.localToWorld(V(0, 0.36, 0)), 'venus_valve'); m.tell(n ? 'venus_top_2' : 'venus_top_1'); await m.pull(W.lv, 0.4); G.audio.play('hot'); G.audio.play('power'); s.st[n + 1].to = 0; skyBeam(L, s.P[n + 1].top, 0xffc23a, 70, 0.6); await m.sleep(0.8); await m.say(n ? 'venus_valve_2' : 'venus_valve_1'); }
}

// Glide: jump off the top and steer with your eyes through the hoops.
async function glide(m, s) {
  const L = m.L, P = s.P[2], top = P.top, it = m.shipItem(top.clone().add(V(Math.sin(P.yaw) * -1.6, 1.2, Math.cos(P.yaw) * -1.6)), { float: true }); void it; await m.say('venus_shield'); m.goal('Take the heat shield', () => m.part.pos, 'hint_generic'); await m.until(() => m.got); await m.sleep(1.2); if (!m.stowed) { m.part.letGo(); m.stow(); } await m.sleep(0.8); m.got = false;
  let dir = P.yaw; for (let k = 0, best = 1e9; k < 24; k++) { const a = P.yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.26; let hi = 0; for (let r = 8; r < 105; r += 6) hi = Math.max(hi, L.ground0(P.c.x + Math.sin(a) * r, P.c.z + Math.cos(a) * r) - (top.y - 2 - r * 0.21)); if (hi < best - 0.5) { best = hi; dir = a; } }
  const H = []; for (let i = 0; i < 7; i++) { const r = 11 + i * 13, a = dir + Math.sin(i * 1.3) * 0.13, p = V(P.c.x + Math.sin(a) * r, 0, P.c.z + Math.cos(a) * r); p.y = Math.max(top.y + 1.4 - i * 3.1, L.ground0(p.x, p.z) + 3); H.push(hoop(L, p, P.c, 2.9)); } H[0].set('next');
  const sh = new THREE.Group(), dome = mesh(new THREE.SphereGeometry(1.25, 30, 12, 0, Math.PI * 2, 0, 0.95), new THREE.MeshStandardMaterial({ color: C.gold, metalness: 0.85, roughness: 0.3, side: THREE.DoubleSide }), 0, -0.7, 0, sh); void dome; for (const q of [-1, 1]) mesh(cyl(0.012, 0.012, 1, 8), mat(C.dark), q * 0.35, -0.45, 0, sh); sh.visible = false; L.group.add(sh);
  m.tell('venus_glide', { now: true }); let got = 0, n = 0, fly = 0; const text = () => (got || n ? `Glide through the hoops: ${got} of ${H.length}` : 'Jump off and glide! Look where you want to go'); m.goal(text(), () => H[n]?.p.clone() || null, 'venus_glide'); m.glide = H; G.player.glide = { speed: 9, sink: 2.2 }; L.airSpeed = 6;
  await m.until((dt) => { const f = G.player, up = !f.ground && f.feet.y < 1e8; sh.visible = up; if (up) { sh.position.copy(G.head).y += 0.75; sh.rotation.y = G.headYaw; fly += dt; if (Math.random() < dt * 0.8) G.audio.noise(1.2, { f: 500, to: 900, v: 0.08 }); } const h = H[n]; if (h) { const d = G.head.distanceTo(h.p), past = flatDist(G.head, P.c) > flatDist(h.p, P.c) + 1; if (d < h.r * 1.2 || past) { if (d < h.r * 1.5) { got++; h.set('done'); G.audio.play('gate'); G.audio.play('note', [523, 587, 659, 784, 880, 1047, 1175][n]); } else { h.set('wait'); G.audio.play('miss'); } n++; H[n]?.set('next'); m.text = text(); G.ui.objective(m.text); m.progress(); } } return f.ground && fly > 1.5 && f.feet.y < top.y - 5; });
  G.player.glide = null; L.airSpeed = 0; sh.visible = false; G.audio.play('win'); await m.say(got >= 5 ? 'venus_land_good' : 'venus_land'); m.got = true;
}
export default async (m, s) => {
  if (m.free) { s.st[1].to = s.st[2].to = 1; s.W.forEach((w) => { w.lv.userData.arm.rotation.x = -0.6; }); }
  await m.chapter(0, async () => { await m.say('venus_arrive'); await climb(m, s, 0); }); await m.chapter(1, () => climb(m, s, 1)); await m.chapter(2, async () => { await climb(m, s, 2); await glide(m, s); }); await m.finish('venus_got');
};
void untouch; void box; void blob; void me;
