import * as THREE from 'three';
import { G, V, clamp, damp, mesh, glow, makeSign, blob } from '../util.js';
import { lit, how, hoop, course, button } from '../kit.js';
import { hologram } from '../world.js';
import { model } from '../assets.js';

// Saturn: the rover can fly here. Learn to steer, win three races through the rings, then chase a runaway gyroscope.
const MID = V(8, 4, -40);
// a loop of gates round the middle, moved a little if a rock is in the way
function gates(L, n, { a0 = 0, turn = 1, r = 55, wave = 16, up = 2, dir = 1, seed = 0 }) {
  const P = []; for (let i = 0; i < n; i++) { const a = a0 + (dir * turn * 6.283 * i) / n, q = r + Math.sin(i * 1.7 + seed) * r * 0.22, p = MID.clone().add(V(Math.cos(a) * q, up + Math.sin(i * 0.9 + seed) * wave, Math.sin(a) * q)); for (let k = 0; k < 30; k++) { const b = L.anchors.find((o) => o.p.distanceTo(p) < o.r + 7); if (!b) break; p.add(p.clone().sub(b.p).setLength(2.5)); } P.push(p); } return P;
}
const hoops = (L, P, r) => P.map((p, i) => { const h = hoop(L, p, null, r), a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], d = b.clone().sub(a); h.g.lookAt(p.clone().add(d)); return h; });

// Flying through the middle of a gate gives a push of speed.
function boost(m, H) { const R = m.rover; return (n) => { const h = H[n - 1], c = R.pos.clone().add(V(0, 1, 0)).sub(h.p), d = R.v.clone(); if (d.length() > 2) { d.normalize(); if (c.addScaledVector(d, -c.dot(d)).length() < h.r * 0.42) { R.boostT = 1.6; G.audio.play('whoosh'); G.input.hands.forEach((k) => k.buzz(0.5, 120)); } } }; }
async function toStart(m, p, look, text, line) { const R = m.rover; m.goal(text, () => p.clone(), line, true); await m.until(() => G.player.seat === R && R.pos.distanceTo(p) < 9); m.showBeam = false; R.hold = true; await G.player.fade(1, 0.25); m.check(); R.pos.copy(p).y -= 1; R.v.set(0, 0, 0); R.yaw = Math.atan2(-(look.x - p.x), -(look.z - p.z)); await G.player.fade(0, 0.35); m.check(); }
async function countdown(m) { for (const t of ['3', '2', '1']) { G.ui.toast(t); G.audio.tone(440, 0.18, { type: 'triangle', v: 0.25 }); await m.sleep(0.8); } G.ui.toast('Go!'); G.audio.tone(880, 0.5, { type: 'triangle', v: 0.28 }); m.rover.hold = false; }

export async function build(m) {
  const L = m.L, R = m.rover, g = new THREE.Group(), hm = hologram(0xffb347), b = await model('rover'); b.traverse((o) => { if (o.isMesh) o.material = hm; }); b.rotation.y = Math.PI; g.add(b); const h = glow(0xffa03a, 6, 0.5); g.add(h); const s = makeSign('Rocky', { w: 1.6, h: 0.4, px: 300, size: 84 }); s.position.y = 3; g.add(s); g.visible = false; L.group.add(g);
  L.tick((dt) => { hm.uniforms.t.value = G.time; if (g.visible) s.lookAt(G.head); R.boostT = Math.max(0, (R.boostT || 0) - dt); R.boost = R.boostT > 0 ? 1.45 : 1; }); return { rival: g };
}

async function school(m) {
  const L = m.L, R = m.rover, P = gates(L, 14, { a0: 1.9, turn: 1.35, r: 46, wave: 12, seed: 1 }), H = hoops(L, P, 5.5); H.forEach((h) => (h.g.visible = false)); await m.say('saturn_arrive'); m.tell('saturn_call');
  if (R.gone) { m.goal(`${how('rover')} to call the rover`, () => null, 'saturn_call'); await m.until(() => !R.gone && !R.drop); } m.goal('Hop in the rover', () => R.pos.clone().add(V(0, 1.2, 0)), 'hint_hop'); await m.until(() => G.player.seat === R); H.forEach((h) => (h.g.visible = true)); m.tell('saturn_fly', { now: true }); await course(m, H, (n, a) => `Fly through the gold rings: ${n} of ${a}`, 'saturn_fly', { onGate: (n) => { boost(m, H)(n); if (n === 3) m.tell('saturn_boost'); } }); await m.say('saturn_school_ok'); H.forEach((h) => h.remove());
}

const RACE = [{ n: 16, r: 52, wave: 12, turn: 1.75, a0: 0.4, dir: 1, seed: 2, v: 9.2, w: 5.4 }, { n: 20, r: 60, wave: 18, turn: 2.2, a0: 2.4, dir: -1, seed: 5, v: 10.4, w: 5 }, { n: 26, r: 64, wave: 23, turn: 2.7, a0: 4.2, dir: 1, seed: 8, v: 11.4, w: 4.6 }];
async function race(m, s, k) {
  const L = m.L, R = m.rover, c = RACE[k], P = gates(L, c.n, c), from = P[0].clone().add(P[0].clone().sub(P[1]).setY(0).setLength(26)), g = s.rival; { const o = from.clone().sub(MID); if (o.length() > L.limit - 8) from.copy(MID).add(o.setLength(L.limit - 8)); } let slow = 1;
  for (let go = 0; go < 12; go++) {
    const H = hoops(L, P, c.w), side = V(4.5, 0, 0).applyAxisAngle(V(0, 1, 0), Math.atan2(-(P[0].x - from.x), -(P[0].z - from.z))); const cv = new THREE.CatmullRomCurve3([from.clone().add(side), ...P.map((p) => p.clone().add(V(0, -1, 0)))]), len = cv.getLength(); g.visible = true; g.position.copy(cv.getPoint(0)); g.lookAt(P[0].clone().multiplyScalar(-1).add(g.position.clone().multiplyScalar(2)));
    await toStart(m, from, P[0], `Fly to the start of race ${k + 1}`, 'saturn_start'); if (!go) await m.say(`saturn_race_${k + 1}`); await countdown(m); let q = 0, won = false, over = false, seen = ''; m.race = { q: () => q };
    const f = L.tick((dt) => { if (over || G.menuOpen) return; const me = (m.course?.n() || 0) / c.n, lead = q - me; q = Math.min(1, q + (c.v * slow * clamp(1 - lead * 1.6, 0.72, 1.12) * dt) / len); const p = cv.getPointAt(q), d = cv.getTangentAt(q); g.position.copy(p); g.lookAt(p.clone().sub(d)); const w = lead > 0.02 ? '2nd' : '1st'; if (w !== seen) { seen = w; if (m.course) { m.text = `Race ${k + 1}: gate ${m.course.n()} of ${c.n}. You are ${w}!`; G.ui.objective(m.text); } } });
    await course(m, H, (n, a) => `Race ${k + 1}: gate ${n} of ${a}. You are ${seen || '1st'}!`, 'saturn_fly', { onGate: boost(m, H) }); won = q < 1; over = true; L.ticks.splice(L.ticks.indexOf(f), 1); H.forEach((h) => h.remove()); g.visible = false; if (won) { G.audio.play('win'); G.ui.toast(`You won race ${k + 1}!`); await m.say(`saturn_win_${k + 1}`); return; } slow *= 0.88; await m.say('saturn_lose');
  }
}

async function chase(m, s) {
  const L = m.L, R = m.rover; s.rival.visible = false; const P = gates(L, 9, { a0: 5, turn: 1, r: 50, wave: 20, seed: 3 }), cv = new THREE.CatmullRomCurve3(P, true), len = cv.getLength(), it = m.shipItem(P[0].clone()); it.on = false; const h = glow(0xffe27a, 9, 0.7); L.group.add(h); const tail = [0, 1, 2, 3, 4, 5, 6, 7].map(() => { const t = glow(0xffe27a, 2.4, 0); L.group.add(t); return t; }); let u = 0, n = 0, v = 6.4, t = 0, skip = 0, tt = 0, stop = false; { let b = 1e9; for (let i = 0; i < 40; i++) { const d = cv.getPointAt(i / 40).distanceTo(G.head); if (Math.abs(d - 45) < b) { b = Math.abs(d - 45); u = i / 40; } } }
  L.tick((dt) => { if (m.got) { h.visible = false; tail.forEach((q) => (q.visible = false)); return; } if (!stop) { t += dt; skip = Math.max(0, skip - dt); const sp = skip > 0 ? 34 : v * clamp(1.05 - t / 110, 0.45, 1); u = (u + (sp * dt) / len) % 1; it.obj.position.copy(cv.getPointAt(u)); it.obj.rotation.x += dt * 5; it.obj.rotation.z += dt * 3; } h.position.copy(it.obj.position); h.material.opacity = 0.45 + Math.sin(G.time * 8) * 0.2; tt -= dt; if (tt <= 0) { tt = 0.12; const q = tail.shift(); q.position.copy(it.obj.position); q.userData.a = 0.6; tail.push(q); } for (const q of tail) { q.userData.a = Math.max(0, (q.userData.a || 0) - dt * 0.65); q.material.opacity = stop ? 0 : q.userData.a; } });
  m.gyro = () => it.obj.position; await m.say('saturn_run'); if (G.player.seat !== R) { m.goal('Hop back in the rover', () => (R.gone ? null : R.pos.clone().add(V(0, 1.2, 0))), 'saturn_call'); await m.until(() => G.player.seat === R); } m.tell('saturn_chase'); const text = () => `Catch the runaway gyroscope: ${n} of 3`;
  while (n < 3) { m.goal(text(), () => it.obj.position.clone(), 'saturn_chase', true); await m.until(() => skip <= 0 && (G.player.seat === R ? R.pos.clone().add(V(0, 1.2, 0)) : G.head).distanceTo(it.obj.position) < 5.2); n++; t = 0; G.audio.play('grab'); G.audio.play('note', 523 + n * 130); G.ellie.happy = 1; G.input.hands.forEach((k) => k.buzz(0.8, 120)); if (n < 3) { skip = 1.5; v += 1.9; m.tell(`saturn_slip_${n}`, { now: true }); } }
  stop = true; m.showBeam = false; const f = V(0, 0, -1).applyAxisAngle(V(0, 1, 0), G.headYaw), to = G.head.clone().addScaledVector(f, 2.2); R.hold = true; R.v.set(0, 0, 0); let k = 0; const from = it.obj.position.clone(); await m.until((dt) => { k = Math.min(1, k + dt * 1.1); it.obj.position.lerpVectors(from, to, k * k * (3 - 2 * k)); return k >= 1; }); it.home = it.obj.position.clone(); it.on = true; R.hold = false; G.audio.play('win'); await m.say('saturn_caught'); m.goal('Take the gyroscope', () => m.part.pos, 'hint_arm'); await m.finish('saturn_got');
}
export default async (m, s) => { m.rover.hold = false; await m.chapter(0, () => school(m)); await m.chapter(1, async () => { await race(m, s, 0); await race(m, s, 1); await race(m, s, 2); }); await m.chapter(2, () => chase(m, s)); };
void damp; void mesh; void lit; void blob; void button;
