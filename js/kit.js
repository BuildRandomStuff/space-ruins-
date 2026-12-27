import * as THREE from 'three';
import { G, V, C, clamp, damp, mesh, mat, box, cyl, ball, glow, blob, makeSign } from './util.js';
import { touch, untouch } from './items.js';
import { lever, rockPillar } from './parts.js';
import { beam } from './world.js';

// Building blocks that every level shares.

// What to press, in words that fit how you are playing.
const HOW = { rover: ['Press R', 'Press B', 'Tap Rover on your wrist'], arm: ['Hold F', 'Hold the trigger', 'Pinch and hold'], grab: ['Click', 'Grip', 'Pinch'], jump: ['Space', 'A', 'Lift your pinch'] };
export const how = (k) => HOW[k][{ desktop: 0, controllers: 1, hands: 2 }[G.input.mode] || 0];
export const lit = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false, ...o });
export const flatDist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const me = () => (G.player.seat?.pos ? G.player.seat.pos : G.head);

export function put(L, o, p, { solid = 0, shadow = 0, yaw } = {}) { o.position.copy(p); if (yaw !== undefined) o.rotation.y = yaw; L.group.add(o); if (solid) L.solid(p.x, p.z, solid); if (shadow) { const b = blob(shadow, 0.5); b.position.set(p.x, L.road(p.x, p.z) + 0.05, p.z); L.group.add(b); o.userData.shadow = b; } return o; }

// A hoop to drive or fly through
const STATE = { wait: [0x2f7fb8, 0.35], next: [0xffc23a, 1], done: [0x3ff0b0, 0.55] };
export function hoop(L, p, look, r = 3.2) {
  const g = new THREE.Group(), m = lit(STATE.wait[0], { transparent: true }), t = mesh(new THREE.TorusGeometry(r, 0.13, 10, 52), m, 0, 0, 0, g), h = glow(0xffc23a, r * 3.4, 0); g.add(h); g.position.copy(p); if (look) g.lookAt(look.x, p.y, look.z); L.group.add(g); void t;
  const o = { g, r, p: g.position, set(s) { o.state = s; m.color.setHex(STATE[s][0]); m.opacity = STATE[s][1]; h.material.opacity = s === 'next' ? 0.2 : 0; }, remove() { g.removeFromParent(); } }; L.tick(() => { if (o.state === 'next') g.scale.setScalar(1 + Math.sin(G.time * 5) * 0.03); else g.scale.setScalar(1); }); o.set('wait'); return o;
}
// Hoops in order. Resolves with the time taken. Every hoop plays the next note of a tune.
const SCALE = [392, 440, 494, 587, 659, 784, 880, 988, 1175, 1319, 1568, 1760];
export async function course(m, hoops, text, line, { onGate } = {}) {
  let n = 0, t = 0; m.course = { hoops, n: () => n }; hoops.forEach((h, i) => h.set(i ? 'wait' : 'next')); const say = () => { m.text = text(n, hoops.length); G.ui.objective(m.text); }; m.goal(text(0, hoops.length), () => hoops[n]?.p.clone() || null, line);
  await m.until((dt) => { t += dt; const h = hoops[n]; if (!h) return true; const q = me(), c = V(q.x, q.y + (G.player.seat ? 1.1 : 0), q.z); if (c.distanceTo(h.p) < h.r * (G.level.zeroG ? 1.15 : 1.4) || (h.ap && G.player.seat?.air && flatDist(c, h.p) < 8)) { h.set('done'); G.audio.play('gate'); G.audio.play('note', SCALE[n % SCALE.length]); G.input.hands.forEach((k) => k.buzz(0.6, 60)); n++; m.progress(); m.pointT = 2; onGate?.(n); if (hoops[n]) { hoops[n].set('next'); say(); } } return n >= hoops.length; }); return t;
}

// A tall lamp post with a lever: pull it and it lights up for the rest of the visit
export function post(L, p, { h = 5, color = 0x4ff2e6, title, yaw = 0 } = {}) {
  const g = new THREE.Group(), w = mat(C.white, { r: 0.45 }), d = mat(C.dark, { m: 0.4 }); mesh(cyl(0.55, 0.7, 0.35, 20), d, 0, 0.12, 0, g); mesh(cyl(0.09, 0.13, h, 14), w, 0, h / 2, 0, g); mesh(cyl(0.2, 0.2, 0.12, 18), mat(C.red), 0, h * 0.55, 0, g); const lm = lit(0x3a4650), lamp = mesh(ball(0.3), lm, 0, h + 0.2, 0, g); mesh(cyl(0.34, 0.34, 0.06, 20), d, 0, h - 0.05, 0, g); mesh(box(0.42, 0.9, 0.3), w, 0, 0.75, 0.32, g); const lv = lever(); lv.position.set(0, 1.18, 0.34); g.add(lv); const gl = glow(color, 5, 0); gl.position.y = h + 0.2; g.add(gl); if (title) { const s = makeSign(title, { w: 1.1, h: 0.24, px: 600, size: 52 }); s.position.set(0, 1.95, 0.2); g.add(s); }
  put(L, g, p, { solid: 0.55, shadow: 3, yaw }); const o = { g, lever: lv, p, on: false, light() { o.on = true; lm.color.setHex(color); gl.material.opacity = 0.75; const b = beam(color, 45, 0.5); b.position.copy(p).y += h; L.group.add(b); G.audio.play('power'); } }; void lamp; return o;
}

// A big round button on a stand
export function button(L, p, label, press, color = C.red, parent) { const g = new THREE.Group(); if (!parent) mesh(cyl(0.1, 0.16, 0.95, 16), mat(C.white, { r: 0.45 }), 0, 0.47, 0, g); const y = parent ? 0 : 0.97, b = mesh(cyl(0.11, 0.12, 0.07, 26), mat(color, { e: 0.35 }), 0, y, 0, g); mesh(cyl(0.14, 0.14, 0.03, 26), mat(C.dark), 0, y - 0.03, 0, g); if (parent) { g.position.copy(p); parent.add(g); } else put(L, g, p, { solid: 0.18, shadow: 0.9 }); let k = 0; L.tick((dt) => { k = Math.max(0, k - dt * 4); b.position.y = y - k * 0.03; }); const pos = () => b.getWorldPosition(V()), t = touch(pos, 0.16, () => { k = 1; G.audio.play('click'); press(); }, { label, far: 4.5 }), a = { pos, r: 0.3, hit: () => t.on && t.press() }; G.ellie.armTargets.push(a); return { g, t, b, off() { untouch(t); a.on = false; b.material = mat(0x3ff0b0, { e: 0.6 }); }, on(v) { t.on = v; a.on = v; } }; }

// A wedge to drive up. Points along yaw.
export function ramp(L, x, z, yaw, { len = 9, w = 5, h = 2.4, color = 0xe9e9e6 } = {}) {
  const f = V(0, 0, -1).applyAxisAngle(V(0, 1, 0), yaw), s = V(1, 0, 0).applyAxisAngle(V(0, 1, 0), yaw), y0 = L.ground0(x - f.x * len * 0.5, z - f.z * len * 0.5); (L.ramps ||= []).push((X, Z) => { const a = (X - x) * f.x + (Z - z) * f.z, b = (X - x) * s.x + (Z - z) * s.z; if (Math.abs(b) > w / 2 || a < -len / 2 || a > len / 2) return -1e9; const k = (a + len / 2) / len; return y0 + h * k * k * (3 - 2 * k) * 0.55 + h * k * 0.45; });
  const g = new THREE.PlaneGeometry(w, len, 1, 12).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = clamp(0.5 - p.getZ(i) / len, 0, 1); p.setY(i, h * k * k * (3 - 2 * k) * 0.55 + h * k * 0.45); } g.computeVertexNormals(); const o = new THREE.Group(); mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.5, side: THREE.DoubleSide }), 0, 0.03, 0, o); for (const q of [-1, 1]) { mesh(box(0.1, 0.1, len), lit(0xffc23a), (q * w) / 2, h * 0.5 + 0.05, 0, o).rotation.x = Math.atan2(h, len); mesh(box(0.2, h, 0.2), mat(C.red), q * (w / 2 - 0.15), h / 2 - 0.05, -len / 2 + 0.15, o); } for (let i = 0; i < 3; i++) { const k = 0.25 + i * 0.25, a = mesh(new THREE.ConeGeometry(0.55, 1.1, 3).rotateX(-Math.PI / 2), lit(0xffc23a), 0, h * k * k * (3 - 2 * k) * 0.55 + h * k * 0.45 + 0.1, len / 2 - k * len, o); a.scale.y = 0.08; }
  o.position.set(x, y0, z); o.rotation.y = yaw; L.group.add(o); return { o, top: V(x + f.x * len * 0.5, y0 + h, z + f.z * len * 0.5), f };
}

// Little numbers that count up on a sign, for anything you collect
export const count = (what) => (n, all) => `${what}: ${n} of ${all}`;
export const smoothTo = damp;

// A tall rock you can stand on
export function tower(L, h, r, color, x, z, seed = Math.round(Math.abs(x * 7 + z * 3)) + 99) { const y = L.ground0(x, z) - 0.6, o = rockPillar(h, r, color, seed); o.position.set(x, y, z); L.group.add(o); L.platforms.push({ x, z, r: r * 0.92, y: y + h }); L.solid(x, z, r * 1.05, -1e3, y + h - 0.4); return V(x, y + h, z); }

// The most level open piece of ground near (x, z) for something w by d metres big.
export function levelSpot(L, x, z, w, d, max = 48) {
  let best = null, bs = 1e9; for (let i = -max; i <= max; i += 4) for (let j = -max; j <= max; j += 4) { const X = x + i, Z = z + j, far = Math.hypot(i, j); if (far > max || Math.hypot(X, Z) > L.limit - 30 || far * 0.03 > bs) continue; let hi = -1e9, lo = 1e9, bad = false; for (let a = 0; a <= 6 && !bad; a++) for (let b = 0; b <= 6; b++) { const u = X + (a / 6 - 0.5) * (w + 4), v = Z + (b / 6 - 0.5) * (d + 4), h = L.road(u, v); hi = Math.max(hi, h); lo = Math.min(lo, h); if (L.isHot?.(u, h, v) || (L.waterY !== undefined && h < L.waterY + 0.3)) { bad = true; break; } if (a % 2 === 0 && b % 2 === 0) { const q = L.push({ x: u, z: v }, 1.2, h, 0.7); if (Math.hypot(q.x - u, q.z - v) > 0.01) { bad = true; break; } } } if (bad || (L.keepOff || []).some(([p, q, r]) => Math.hypot(p - X, q - Z) < r + Math.max(w, d) * 0.6 + 4)) continue; const s = (hi - lo) + far * 0.03; if (s < bs) { bs = s; best = V(X, (hi + lo) / 2, Z); } } return best || L.flat(x, z, 5, max);
}
// A flat deck for a puzzle, with gentle slopes all round so you and the rover can get up.
export function deck(L, p, w, d, color = 0x77736e, edge = 2.6, self = 0) {
  let hi = -1e9, lo = 1e9; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) { const h = L.ground0(p.x + (i / 8 - 0.5) * w, p.z + (j / 8 - 0.5) * d), o = L.ground0(p.x + (i / 8 - 0.5) * (w + edge * 2), p.z + (j / 8 - 0.5) * (d + edge * 2)); hi = Math.max(hi, h); lo = Math.min(lo, h, o); }
  const y = hi + 0.12, drop = y - lo + 0.3; edge = Math.max(edge, drop * 1.8); (L.ramps ||= []).push((X, Z) => { const e = Math.max(Math.abs(X - p.x) - w / 2, Math.abs(Z - p.z) - d / 2, 0); return e > edge ? -1e9 : y - (e / edge) * drop; });
  const a = w / 2, b = d / 2, A = a + edge, B = b + edge, P = [], q = (...v) => { for (const i of [0, 1, 2, 0, 2, 3]) P.push(...v[i]); }, t = [[-a, 0, b], [a, 0, b], [a, 0, -b], [-a, 0, -b]], u = [[-A, -drop, B], [A, -drop, B], [A, -drop, -B], [-A, -drop, -B]]; q(...t); for (let i = 0; i < 4; i++) q(u[i], u[(i + 1) % 4], t[(i + 1) % 4], t[i]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.computeVertexNormals(); const g = new THREE.Group(); mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.7, flatShading: true, emissive: color, emissiveIntensity: self }), 0, 0, 0, g); for (const q of [-1, 1]) { mesh(box(w, 0.14, 0.12), mat(C.red), 0, 0.08, (q * d) / 2, g); mesh(box(0.12, 0.14, d), mat(C.red), (q * w) / 2, 0.08, 0, g); } (L.fences ||= []).push([p.x, p.z, w / 2, d / 2]);
  g.position.set(p.x, y, p.z); L.group.add(g); (L.keepOff ||= []).push([p.x, p.z, Math.max(w, d) / 2]); return { g, y, p: V(p.x, y, p.z) };
}
// Ellie helps with puzzles: ask twice and she does one bit of it for you.
export function helper(m, line, fix) { let n = 0; m.help = () => { n++; if (n % 2) return false; if (!fix()) return false; m.tell(line, { now: true }); return true; }; return () => { m.help = null; }; }
export const skyBeam = (L, p, color, h = 60, r = 0.5) => { const b = beam(color, h, r); b.position.copy(p); L.group.add(b); return b; };
