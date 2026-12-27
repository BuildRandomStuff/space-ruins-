import * as THREE from 'three';
import { G, V, C, clamp, mesh, mat, box, cyl, ball, glow, makeSign, canvasTex, rng, roundRect } from '../util.js';
import { lit, flatDist, me, put, skyBeam, helper } from '../kit.js';
import { touch, untouch } from '../items.js';
import { puff } from '../rover.js';

// Pluto: treasure hunt. Follow the beeps, dig up four capsules, and use their clues to open the old crew's vault.
const AT = [[-58, -72], [86, -46], [104, 70], [-76, 84]], SIG = [['Star', 0xffd25a], ['Moon', 0x9fd0ff], ['Heart', 0xff7a9a], ['Leaf', 0x7fe07a], ['Drop', 0x4ff2e6], ['Bolt', 0xffa03a]];
function draw(x, k, cx, cy, s, col) {
  x.save(); x.translate(cx, cy); x.scale(s, s); x.fillStyle = col; x.beginPath();
  if (k === 0) { for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 - 1.571, r = i % 2 ? 0.42 : 1; x[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } } else if (k === 1) { x.arc(0, 0, 0.95, 0.6, 5.2); x.arc(0.42, -0.12, 0.72, 4.9, 0.95, true); } else if (k === 2) { x.moveTo(0, 0.95); x.bezierCurveTo(-1.6, -0.2, -0.75, -1.25, 0, -0.45); x.bezierCurveTo(0.75, -1.25, 1.6, -0.2, 0, 0.95); } else if (k === 3) { x.moveTo(-0.85, 0.85); x.bezierCurveTo(-1.1, -0.7, 0.2, -1.1, 0.95, -0.95); x.bezierCurveTo(1.05, 0.2, 0.5, 1.05, -0.85, 0.85); } else if (k === 4) { x.moveTo(0, -1); x.bezierCurveTo(0.35, -0.3, 0.8, 0.05, 0.72, 0.42); x.arc(0, 0.34, 0.73, 0.1, 3.04); x.bezierCurveTo(-0.8, 0.05, -0.35, -0.3, 0, -1); } else { for (const [a, b] of [[0.25, -1], [-0.6, 0.15], [-0.05, 0.15], [-0.25, 1], [0.6, -0.2], [0.05, -0.2]]) x.lineTo(a, b); }
  x.closePath(); x.fill(); x.restore();
}
const hex = (c) => '#' + c.toString(16).padStart(6, '0'), icon = (k, w = 0.5) => { const t = canvasTex(256, 256, (x) => draw(x, k, 128, 128, 104, hex(SIG[k][1]))); return new THREE.Mesh(new THREE.PlaneGeometry(w, w), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, depthWrite: false, side: THREE.DoubleSide })); };

// Pick a secret order and just enough clues that only one answer fits.
const PERM = (a) => (a.length < 2 ? [a] : a.flatMap((v, i) => PERM([...a.slice(0, i), ...a.slice(i + 1)]).map((r) => [v, ...r])));
export function riddle(seed) {
  const r = rng(seed), mix = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }, four = mix([0, 1, 2, 3, 4, 5]).slice(0, 4), ans = mix(four), P = PERM(four), n = (k) => SIG[k][0].toLowerCase(), Q = [];
  for (const a of four) { Q.push([a, `The ${n(a)} is not first.`, (p) => p[0] !== a], [a, `The ${n(a)} is not last.`, (p) => p[3] !== a], [a, `The ${n(a)} is first.`, (p) => p[0] === a, 1], [a, `The ${n(a)} is last.`, (p) => p[3] === a, 1]); for (const b of four) if (a !== b) Q.push([a, `The ${n(a)} comes right after the ${n(b)}.`, (p) => p.indexOf(a) === p.indexOf(b) + 1], [a, `The ${n(a)} comes before the ${n(b)}.`, (p) => p.indexOf(a) < p.indexOf(b)]); }
  const T = Q.filter((q) => q[2](ans)); for (let g = 0; g < 4000; g++) { const c = four.map((k) => { const o = T.filter((q) => q[0] === k); return o[Math.floor(r() * o.length)]; }); if (c.filter((q) => q[3]).length > 1) continue; if (P.filter((p) => c.every((q) => q[2](p))).length === 1) return { ans, clues: four.map((k, i) => ({ k, text: c[i][1] })) }; } return null;
}

// The clue board that floats beside the vault, and pops up at every capsule
function card(k, text, w = 1.5) { const t = canvasTex(900, 420, (x) => { x.fillStyle = 'rgba(10,22,34,.9)'; roundRect(x, 6, 6, 888, 408, 40); x.fill(); x.strokeStyle = hex(SIG[k][1]); x.lineWidth = 8; x.stroke(); draw(x, k, 160, 210, 100, hex(SIG[k][1])); x.fillStyle = '#eaf6ff'; x.font = '600 62px system-ui, sans-serif'; x.textBaseline = 'middle'; const L = []; let l = ''; for (const q of text.split(' ')) { if (x.measureText(l + q).width > 540) { L.push(l); l = ''; } l += q + ' '; } L.push(l); L.forEach((q, i) => x.fillText(q.trim(), 310, 210 + (i - (L.length - 1) / 2) * 78)); }); return new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.467), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, depthWrite: false })); }

function vault(m, z) {
  const L = m.L, p = L.flat(18, -40, 4.5, 34), g = new THREE.Group(), yaw = Math.atan2(L.spawn.p.x - p.x, L.spawn.p.z - p.z); mesh(cyl(1.75, 1.95, 3.1, 8), new THREE.MeshStandardMaterial({ color: 0x8b95a6, metalness: 0.4, roughness: 0.5, flatShading: true }), 0, 1.5, -1.6, g).rotation.y = Math.PI / 8; const fr = mesh(cyl(1.25, 1.25, 0.3, 40).rotateX(Math.PI / 2), mat(C.dark, { m: 0.5 }), 0, 1.55, 0.05, g); void fr; const door = new THREE.Group(); door.position.set(-1.1, 1.55, 0.25); g.add(door); mesh(cyl(1.08, 1.08, 0.2, 40).rotateX(Math.PI / 2), mat(C.white, { r: 0.35, m: 0.2 }), 1.1, 0, 0, door); mesh(new THREE.TorusGeometry(0.85, 0.05, 10, 48), mat(C.red), 1.1, 0, 0.1, door);
  put(L, g, p, { yaw, shadow: 7 }); const c = g.localToWorld(V(0, 0, -1.6)); L.solid(c.x, c.z, 1.75); (L.keepOff ||= []).push([p.x, p.z, 5]); L.solid(p.x, p.z, 1.0); const D = []; const all = [...z.ans].sort((a, b) => a - b);
  for (let i = 0; i < 4; i++) { const o = new THREE.Group(); o.position.set(-0.75 + i * 0.5, 1.35, 1.35); g.add(o); mesh(cyl(0.05, 0.07, 1.3, 12), mat(C.metal, { m: 0.7 }), 0, -0.65, 0, o); const bx = mesh(box(0.42, 0.42, 0.1), mat(C.dark, { m: 0.3 }), 0, 0, 0, o); void bx; const lm = lit(0x3a4650); mesh(ball(0.045, 12), lm, 0, 0.29, 0, o); const ic = all.map((k) => { const q = icon(k, 0.34); q.position.z = 0.056; q.visible = false; o.add(q); return q; }), d = { i, v: (i * 2 + 1) % 4, ic, lm, o, on: true, sym: () => all[d.v], show() { ic.forEach((q, k) => { q.visible = k === d.v; }); } }; d.show(); const pos = () => o.getWorldPosition(V()), turn = () => { if (!d.on) return; d.v = (d.v + 1) % 4; d.show(); G.audio.play('click'); G.audio.play('note', 392 + d.v * 98); m.progress(); }; d.turn = turn; d.t = touch(pos, 0.21, turn, { label: 'Change the picture', far: 4 }); G.ellie.armTargets.push((d.a = { pos, r: 0.22, hit: turn })); D.push(d); }
  return { p, g, door, D, yaw };
}

export function build(m) { const z = riddle(m.free ? 5 + Math.floor(Math.random() * 90) : 12), v = vault(m, z); return { z, v }; }

async function hunt(m, s, i) {
  const L = m.L, r = rng(31 + i * 17 + (m.free ? Math.floor(Math.random() * 99) : 0)), c = L.flat(AT[i][0], AT[i][1], 6, 40), a = r() * 6.283, d = 14 + r() * 12, p = L.flat(c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, 2, 8), zone = 32; m.dig = p;
  // a ring of little flags shows where to search
  const F = []; for (let k = 0; k < 14; k++) { const q = (k / 14) * 6.283, x = c.x + Math.cos(q) * zone, z = c.z + Math.sin(q) * zone, o = new THREE.Group(); mesh(cyl(0.02, 0.02, 1.2, 8), mat(C.metal), 0, 0.6, 0, o); mesh(new THREE.PlaneGeometry(0.4, 0.26), lit(0xffc23a, { side: THREE.DoubleSide }), 0.2, 1.05, 0, o); o.position.set(x, L.road(x, z), z); L.group.add(o); F.push(o); }
  await m.travel(c, `Drive to search zone ${i + 1}`, 'hint_goal', zone - 2); if (i < 2) await m.say(i ? 'pluto_zone_2' : 'pluto_beep'); let t = 0, was = ''; m.goal('Follow the beeps', () => null, 'pluto_beep'); const words = ['Cold', 'Warmer', 'Warm', 'Hot', 'Very hot!'], bars = () => clamp(1 - (flatDist(me(), p) - 2) / 34, 0, 1);
  const h = helper(m, 'pluto_help', () => { m.pointT = 7; m.target = () => p.clone(); return true; }); await m.until((dt) => { const k = bars(); t -= dt; if (t <= 0) { t = 1.5 - k * 1.36; G.audio.tone(700 + k * 900, 0.07, { v: 0.16 }); if (k > 0.55) G.input.hands.forEach((q) => q.buzz(k * 0.5, 30)); G.ellie.happy = Math.max(G.ellie.happy || 0, k * 0.3); } const w = `Follow the beeps: ${words[Math.min(4, Math.floor(k * 5))]}`; if (w !== was) { was = w; m.text = w; G.ui.objective(w); m.progress(); } return flatDist(G.head, p) < 2.2 && !G.player.seat; }); h();
  G.audio.play('secret'); m.tell(i ? 'pluto_dig_2' : 'pluto_dig'); const g = new THREE.Group(); g.position.copy(p); L.group.add(g); const cap = new THREE.Group(); cap.position.y = -0.45; g.add(cap); mesh(ball(0.42, 26), mat(C.white, { r: 0.3 }), 0, 0, 0, cap); mesh(new THREE.TorusGeometry(0.43, 0.05, 10, 40).rotateX(Math.PI / 2), mat(C.red), 0, 0, 0, cap); const top = icon(s.z.clues[i].k, 0.42); top.rotation.x = -Math.PI / 2; top.position.y = 0.43; cap.add(top); const snow = new THREE.MeshStandardMaterial({ color: 0xe8dccf, roughness: 0.95 });
  m.goal('Dig here! Sweep the snow away', () => m.spotTarget?.() || p, 'pluto_dig'); await m.spots(g, [V(0, 0.2, 0), V(0.35, 0.12, 0.1), V(-0.32, 0.12, 0.15), V(0.08, 0.12, -0.36), V(-0.1, 0.12, 0.4)], 'wipe', () => { const o = new THREE.Mesh(ball(0.4, 14), snow); o.scale.y = 0.65; o.userData.show = (k) => { o.scale.set(0.45 + k * 0.55, 0.65 * Math.max(k, 0.05), 0.45 + k * 0.55); }; return o; });
  G.audio.play('win'); puff(p.clone(), 0xf4ece4, 0.8); let k = 0; const cd = card(s.z.clues[i].k, s.z.clues[i].text), away = V(p.x - G.head.x, 0, p.z - G.head.z); if (away.length() < 0.2) away.set(0, 0, -1).applyAxisAngle(V(0, 1, 0), G.headYaw || 0); away.setLength(1.1); L.group.add(cd); cd.scale.setScalar(0.01); L.tick((dt) => { k = Math.min(1, k + dt * 0.9); cap.position.y = -0.45 + k * 0.85 + Math.sin(G.time * 2) * 0.04; cap.rotation.y += dt * 0.6; cd.position.copy(p).add(away).y += 1.1 + k * 0.65; cd.scale.setScalar(Math.max(0.01, k)); cd.lookAt(G.head); }); board(m, s, i); m.goal('Read the clue', () => cd.position.clone(), 'pluto_clue'); await m.say(i ? 'pluto_clue_n' : 'pluto_clue'); await m.sleep(1.5); F.forEach((o) => o.removeFromParent());
}
// found clues hang beside the vault, so nobody has to remember them
function board(m, s, i) { const c = card(s.z.clues[i].k, s.z.clues[i].text, 1.25), v = s.v; c.position.set(i % 2 ? 2.05 : -2.05, i < 2 ? 2.25 : 1.6, 1.1); c.rotation.y = i % 2 ? -0.4 : 0.4; v.g.add(c); }

async function open(m, s) {
  const { v, z } = s, L = m.L; await m.travel(v.p, 'Drive to the old vault', 'hint_goal', 9); m.tell('pluto_vault'); let ok = 0; const right = () => v.D.filter((d) => d.sym() === z.ans[d.i]).length, end = helper(m, 'pluto_vault_help', () => { const d = v.D.find((q) => q.sym() !== z.ans[q.i]); if (!d) return false; while (d.sym() !== z.ans[d.i]) { d.v = (d.v + 1) % 4; } d.show(); d.on = d.t.on = d.a.on = false; d.lm.color.setHex(0x3ff0b0); G.audio.play('snap'); return true; });
  m.vault = { D: v.D, ans: z.ans }; m.goal('Put the four pictures in the right order', () => v.D[1].o.getWorldPosition(V()), 'pluto_vault'); await m.until((dt) => { ok = right() === 4 ? ok + dt : 0; return ok > 0.9; }); end(); v.D.forEach((d) => { d.on = d.t.on = d.a.on = false; d.lm.color.setHex(0x3ff0b0); untouch(d.t); }); G.audio.play('win'); G.audio.play('lever'); let k = 0; L.tick((dt) => { k = Math.min(1, k + dt * 0.55); v.door.rotation.y = -k * k * 2; }); m.tell('pluto_open'); await m.sleep(1.8); const h = glow(0x9fdcff, 4, 0.6); h.position.set(0, 1.5, 0.3); v.g.add(h);
  m.shipItem(v.g.localToWorld(V(0, 1.5, 0.6)), { float: true }); m.goal('Take the cryo battery', () => m.part.pos, 'hint_generic'); skyBeam(L, v.p, 0x9fdcff, 60, 0.4); await m.finish('pluto_got');
}
export default async (m, s) => {
  for (let i = 0; i < Math.min(4, (m.step || 0) * 2); i++) board(m, s, i); if (m.free) { s.v.door.rotation.y = 0; }
  await m.chapter(0, async () => { await m.say('pluto_arrive'); await hunt(m, s, 0); await hunt(m, s, 1); }); await m.chapter(1, async () => { m.tell('pluto_half'); await hunt(m, s, 2); await hunt(m, s, 3); }); await m.chapter(2, () => open(m, s));
};
void makeSign;
