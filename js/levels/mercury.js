import * as THREE from 'three';
import { G, V, C, damp, mesh, mat, box, cyl, ball, glow, makeSign } from '../util.js';
import { deck, levelSpot, lit, helper, skyBeam, flatDist, me } from '../kit.js';
import { touch, untouch } from '../items.js';
import { lever, rockPillar } from '../parts.js';
import { LIGHT } from '../puzzledata.js';
import { trace, DIR } from '../puzzles.js';

// Mercury: light puzzles. Turn the mirrors so that sunlight reaches every crystal.
const S = 2.1, H = 1.45, SUN = 0xffd25a, AT = [[44, 4], [104, -30], [84, -128], [-24, -132], [-116, -70], [-74, 34]];

function board(m, n) {
  const L = m.L, p = LIGHT[n], w = (p.w + 1.2) * S, d = (p.h + 1.2) * S, c = levelSpot(L, AT[n][0], AT[n][1], w, d), D = deck(L, c, w, d, 0xa89a88, 2.6, 0.3), g = D.g, X = (x) => (x - (p.w - 1) / 2) * S, Z = (z) => (z - (p.h - 1) / 2) * S, rot = [...p.start], B = { p, D, rot, hit: new Set(), done: false };
  const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.07, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd25a }), p.w * p.h), M = new THREE.Matrix4(); for (let i = 0; i < p.w * p.h; i++) dots.setMatrixAt(i, M.makeTranslation(X(i % p.w), 0.02, Z(Math.floor(i / p.w)))); g.add(dots); const wall = (x, z, h = 0.34) => (L.movers ||= []).push({ x: c.x + X(x), z: c.z + Z(z), h, y0: D.y - 1, y1: D.y + 1.6 });
  // the lamp: a dish that catches the sun and sends it out as a beam
  { const o = new THREE.Group(); o.position.set(X(p.src[0]), 0, Z(p.src[1])); g.add(o); mesh(cyl(0.3, 0.42, H - 0.2, 20), mat(C.white, { r: 0.4 }), 0, (H - 0.2) / 2, 0, o); const h = new THREE.Group(); h.position.y = H; h.rotation.y = (p.src[2] * Math.PI) / 4; o.add(h); mesh(cyl(0.26, 0.26, 0.6, 24).rotateZ(Math.PI / 2), mat(C.red), 0.05, 0, 0, h); mesh(cyl(0.2, 0.2, 0.04, 24).rotateZ(Math.PI / 2), lit(SUN), 0.37, 0, 0, h); const dish = mesh(new THREE.SphereGeometry(0.62, 28, 10, 0, Math.PI * 2, 0, 1), new THREE.MeshStandardMaterial({ color: C.gold, metalness: 0.9, roughness: 0.25, side: THREE.DoubleSide }), 0, H + 1.15, 0, o); dish.rotation.x = Math.PI + 0.5; const gl = glow(SUN, 2.4, 0.5); gl.position.set(0, H + 0.8, 0); o.add(gl); wall(p.src[0], p.src[1], 0.4); }
  for (const [x, z] of p.rocks) { const o = rockPillar(2.3, 0.55, 0x9c8f84, x * 7 + z + 3); o.material.emissive?.setHex(0x3a332d); o.position.set(X(x), -0.1, Z(z)); g.add(o); wall(x, z, 0.62); }
  B.goals = p.goals.map(([x, z]) => { const o = new THREE.Group(); o.position.set(X(x), 0, Z(z)); g.add(o); mesh(cyl(0.1, 0.24, H - 0.4, 16), mat(C.dark, { m: 0.5 }), 0, (H - 0.4) / 2, 0, o); const mt = new THREE.MeshStandardMaterial({ color: 0x3b5d8f, emissive: 0x1a3a66, emissiveIntensity: 0.5, roughness: 0.1, flatShading: true }), k = mesh(new THREE.OctahedronGeometry(0.3), mt, 0, H, 0, o); k.scale.y = 1.5; const gl = glow(0x6ff0ff, 3.4, 0); gl.position.y = H; o.add(gl); wall(x, z); return { k, mt, gl, on: 0 }; });
  const glass = new THREE.MeshStandardMaterial({ color: 0x6fd8ff, transparent: true, opacity: 0.5, roughness: 0.02, metalness: 0.2 }), silver = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.04 }); B.t = [];
  B.mirrors = p.mirrors.map(([x, z, split], i) => {
    const o = new THREE.Group(); o.position.set(X(x), 0, Z(z)); g.add(o); mesh(cyl(0.07, 0.3, 0.9, 18), mat(C.white, { r: 0.4 }), 0, 0.45, 0, o); const h = new THREE.Group(); h.position.y = H; o.add(h); mesh(box(1.34, 0.86, 0.05), split ? glass : silver, 0, 0.02, 0, h); for (const q of [-1, 1]) { mesh(box(1.42, 0.06, 0.1), mat(split ? 0x2a8fd0 : C.red), 0, 0.02 + q * 0.45, 0, h); mesh(box(0.06, 0.94, 0.1), mat(split ? 0x2a8fd0 : C.red), q * 0.7, 0.02, 0, h); } const wh = mesh(new THREE.TorusGeometry(0.3, 0.035, 8, 28).rotateX(Math.PI / 2), mat(C.gold, { m: 0.6, r: 0.35 }), 0, 0.86, 0, h); wh.position.y = 0.86 - H; for (const q of [0, 1]) { const s = mesh(cyl(0.018, 0.018, 0.6, 8).rotateX(Math.PI / 2), mat(C.gold), 0, 0.86 - H, 0, h); s.rotation.y = q * 1.57; } wall(x, z); h.rotation.y = (rot[i] * Math.PI) / 8;
    const e = { h, a: h.rotation.y, turn(k = 1) { if (B.done) return; rot[i] = (rot[i] + k) % 8; e.a += (k * Math.PI) / 8; G.audio.play('lever'); m.progress(); B.look(); } }, pos = () => o.localToWorld(V(0, 1.15, 0)); const t = touch(pos, 0.42, () => e.turn(), { label: 'Turn the mirror', far: 4.2 }), at = { pos, r: 0.45, hit: () => e.turn() }; G.ellie.armTargets.push(at); B.t.push(() => { untouch(t); at.on = false; }); return e;
  });
  // the light itself
  const inner = lit(0xfff3c0), outer = new THREE.MeshBasicMaterial({ color: SUN, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), geo = cyl(1, 1, 1, 10).rotateX(Math.PI / 2), pool = [];
  B.look = () => { const t = trace(p, rot); pool.forEach((q) => { q[0].visible = q[1].visible = false; }); t.segs.forEach(([a, b, x, z], i) => { const q = (pool[i] ||= [mesh(geo, inner, 0, 0, 0, g), mesh(geo, outer, 0, 0, 0, g)]), A = V(X(a), H, Z(b)), E = V(X(x), H, Z(z)), len = A.distanceTo(E); q.forEach((o, j) => { o.visible = true; o.position.copy(A).lerp(E, 0.5); o.rotation.y = Math.atan2(E.x - A.x, E.z - A.z); o.scale.set(j ? 0.13 : 0.035, j ? 0.13 : 0.035, len); }); }); const more = t.hit.size > B.hit.size; B.hit = t.hit; if (more) G.audio.play('note', 660 + t.hit.size * 110); };
  B.look(); L.tick((dt) => { for (const q of B.mirrors) q.h.rotation.y = damp(q.h.rotation.y, q.a, 12, dt); outer.opacity = 0.26 + Math.sin(G.time * 5) * 0.06; B.goals.forEach((q, i) => { q.on = damp(q.on, B.hit.has(i) ? 1 : 0, 8, dt); q.mt.emissiveIntensity = 0.5 + q.on * 2.4; q.mt.emissive.setRGB(0.1 + q.on * 0.25, 0.23 + q.on * 0.65, 0.4 + q.on * 0.6); q.gl.material.opacity = q.on * 0.7; q.k.rotation.y += dt * (0.4 + q.on * 2); }); });
  if (G.standalone) L.tick(() => { g.visible = Math.hypot(G.head.x - c.x, G.head.z - c.z) < 75; }); // far stations cost a headset too much
  const s = makeSign(`Light station ${n + 1}`, { w: 2.2, h: 0.36, px: 420, size: 78 }); s.position.set(0, 3.2, -d / 2); g.add(s); L.tick(() => s.rotation.set(0, Math.atan2(G.head.x - c.x, G.head.z - (c.z - d / 2)), 0)); return B;
}
async function solve(m, B, n) {
  m.board = B; const c = B.D.p, all = B.goals.length, text = () => (all > 1 ? `Turn the mirrors: ${B.hit.size} of ${all} crystals lit` : `Turn the mirror${B.mirrors.length > 1 ? 's' : ''} so the light hits the crystal`); let was = -1, hold = 0;
  const wrong = () => B.mirrors.findIndex((q, i) => B.rot[i] !== B.p.answer[i]), end = helper(m, 'mercury_help', () => { const i = wrong(); if (i < 0) return false; B.mirrors[i].turn((B.p.answer[i] - B.rot[i] + 8) % 8); return true; });
  m.goal(text(), () => { const i = wrong(); return i < 0 ? c : B.mirrors[i].h.getWorldPosition(V()); }, 'mercury_first'); m.pointT = n ? 0 : 5;
  await m.until((dt) => { if (B.hit.size !== was) { was = B.hit.size; m.text = text(); G.ui.objective(m.text); } hold = B.hit.size === all ? hold + dt : 0; return hold > 0.8; });
  end(); B.done = true; B.t.forEach((f) => f()); G.audio.play('win'); G.audio.play('power'); for (const q of B.goals) skyBeam(m.L, q.k.getWorldPosition(V()), 0x6ff0ff, 70, 0.4); G.input.hands.forEach((h) => h.buzz(0.8, 160)); m.lights = (m.lights || 0) + 1; m.onLight?.(m.lights);
}
export function build(m) {
  const L = m.L, B = LIGHT.map((_, n) => board(m, n)), q = L.prop.satellite?.position.clone() || V(-10, 0, -14), a = Math.atan2(30 - q.x, 34 - q.z), p = V(q.x + Math.sin(a) * 5.5, 0, q.z + Math.cos(a) * 5.5); p.y = L.height(p.x, p.z); const o = new THREE.Group(); mesh(box(0.5, 1, 0.4), mat(C.white, { r: 0.4 }), 0, 0.5, 0, o); mesh(box(0.54, 0.08, 0.44), mat(C.red), 0, 0.8, 0, o); const lv = lever(); lv.position.y = 1; o.add(lv); o.position.copy(p); o.rotation.y = a; L.group.add(o); L.solid(p.x, p.z, 0.35);
  const lamps = LIGHT.map((_, i) => { const l = lit(0x36424c); mesh(ball(0.05, 12), l, -0.19 + (i % 3) * 0.19, i < 3 ? 0.62 : 0.46, 0.21, o); return l; }); m.onLight = (n) => lamps.slice(0, n).forEach((l) => l.color.setHex(0x6ff0ff)); for (let i = 0; i < Math.min(6, (m.step || 0) * 2); i++) { B[i].rot.splice(0, 9, ...B[i].p.answer); B[i].look(); B[i].mirrors.forEach((q, j) => { q.a = (B[i].rot[j] * Math.PI) / 8; }); B[i].done = true; B[i].t.forEach((f) => f()); m.lights = i + 1; } m.onLight(m.lights || 0); return { B, lv, p, sat: q };
}
export default async (m, s) => {
  if (m.free) { m.lights = 0; m.onLight(0); for (const b of s.B) if (b.done) { b.dead = true; } }
  const go = async (n) => { const B = s.B[n]; if (B.done) return; await m.travel(B.D.p, `Drive to light station ${n + 1}`, 'hint_goal', Math.hypot(B.p.w, B.p.h) * S * 0.5 + 5); if (n === 3) m.tell('mercury_split'); if (n === 4) m.tell('mercury_five'); if (n === 5) m.tell('mercury_six'); await solve(m, B, n); };
  await m.chapter(0, async () => { await m.say('mercury_arrive'); m.tell('mercury_first'); await go(0); await m.say('mercury_two'); await go(1); await m.say('mercury_three'); });
  await m.chapter(1, async () => { await go(2); m.tell('mercury_four'); await go(3); });
  await m.chapter(2, async () => { await go(4); await go(5); await m.say('mercury_done'); });
  let k = 0; const sat = m.L.prop.satellite; if (sat) m.L.tick((dt) => { k = Math.min(1, k + dt * 0.3); sat.rotateY(dt * 0.25 * k); }); const h = glow(0x6ff0ff, 9, 0.5); h.position.copy(s.sat).y += 3; m.L.group.add(h);
  await m.travel(s.p, 'Go to the satellite', 'hint_goal', 5); m.tell('mercury_lever'); m.goal('Pull the lever on the satellite', () => s.lv.userData.arm.localToWorld(V(0, 0.36, 0)), 'mercury_lever'); await m.pull(s.lv, 0.4); G.audio.play('power');
  const a = s.p.clone().sub(s.sat).setY(0).normalize(), p = s.p.clone().add(V(a.z * 1.3 + a.x * 0.4, 1.3, -a.x * 1.3 + a.z * 0.4)); m.shipItem(p, { float: true }); m.goal('Take the solar wing', () => m.part.pos, 'hint_generic'); await m.finish('mercury_got');
};
void DIR; void flatDist; void me;
