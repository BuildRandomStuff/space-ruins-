import * as THREE from 'three';
import { G, V, clamp, damp, blob, glow, lerp, canvasTex } from './util.js';
import { model, loadJSON } from './assets.js';
import { hologram, beam } from './world.js';
import { touch } from './items.js';

const conv = (p) => V(p[0], p[2], -p[1]);
export const WHEELS = ['wheel_L0', 'wheel_L1', 'wheel_L2', 'wheel_R0', 'wheel_R1', 'wheel_R2'];

// Anything you can sit in: the rover here, and the boat on Titan.
export class Vehicle {
  sit() {
    if (!this.ready || G.player.seat || this.drop) return; G.player.seat = this; G.player.vel.set(0, 0, 0); this.door.on = false; if (this.solid) this.solid.off = true; const cam = G.camera, e = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ'); if (!this.quiet) { G.audio.startEngine(); G.audio.engineOn = true; } G.audio.play('click');
    if (G.renderer.xr.isPresenting) this.rel = -e.y; else { this.rel = 0; G.input.yaw = 0; G.input.pitch = -0.08; } this.eyeH = cam.position.y; this.camXZ = V(cam.position.x, 0, cam.position.z); this.onSit?.();
  }
  exit() { const p = this.root.localToWorld(V(-2.1, 0, 0.2)); if (!G.level.zeroG) p.y = G.level.height(p.x, p.z); return p; }
  hop() {
    if (G.player.seat !== this) return; const p = this.exit(); if (!p) return; const y = this.yaw + (G.renderer.xr.isPresenting ? 0 : G.input.yaw); G.player.seat = null; this.speed = 0; this.v?.set(0, 0, 0); G.audio.engineOn = false; G.player.place(p, y); this.door.on = true; if (this.solid) { this.solid.off = false; this.moveSolid(); } G.audio.play('click'); this.onHop?.();
  }
  moveSolid() { const L = G.level; for (const a of L.solids.values()) { const i = a.indexOf(this.solid); if (i >= 0) a.splice(i, 1); } this.solid = L.solid(this.pos.x, this.pos.z, 1.35); }
  // called by the player each frame while seated: keeps the player's head at the driver's seat
  carry() {
    const seat = this.tilt.localToWorld(this.seatAt.clone()); G.rig.rotation.y = this.yaw + this.rel; const o = this.camXZ.clone().applyAxisAngle(V(0, 1, 0), G.rig.rotation.y); G.rig.position.set(seat.x - o.x, seat.y - this.eyeH + (G.renderer.xr.isPresenting ? 0 : 0.05), seat.z - o.z);
    if (G.input.jump) this.hop();
  }
}

// Puzzle decks have a low rail: you can step over it, but the rover stops there.
function fence(L, p) { for (const [x, z, a, b] of L.fences || []) { const u = a + 1.3 - Math.abs(p.x - x), v = b + 1.3 - Math.abs(p.z - z); if (u > 0 && v > 0) { if (u < v) p.x += Math.sign(p.x - x || 1) * u; else p.z += Math.sign(p.z - z || 1) * v; } } return p; }

export class Rover extends Vehicle {
  // The Blender rover faces +Z here, so "inner" is turned round and the rover drives towards its own -Z.
  static async make(x, z, yaw = 0) {
    const r = new Rover(); const [m, piv] = await Promise.all([model('rover'), loadJSON('assets/models/rover_pivots.json')]); r.root = new THREE.Group(); r.tilt = new THREE.Group(); r.inner = new THREE.Group(); r.inner.rotation.y = Math.PI; r.root.add(r.tilt); r.tilt.add(r.inner); r.parts = {}; r.pivot = {};
    for (const o of [...m.children]) { const n = o.name; r.parts[n] = o; if (piv[n]) { r.pivot[n] = conv(piv[n]); o.position.copy(r.pivot[n]); } r.inner.add(o); }
    r.pos = V(x, G.level.height(x, z), z); r.yaw = yaw; r.speed = 0; r.steer = 0; r.spin = 0; r.up = V(0, 1, 0); r.v = V(); r.vy = 0; r.air = false; r.seatAt = V(-0.36, 1.8, -0.14); r.ready = false; r.broken = 0; r.shadow = blob(5, 0.65); G.level.group.add(r.root, r.shadow); r.lights = [-0.55, 0.55].map((q) => { const g = glow(0xdff3ff, 1.1, 0); g.position.set(q, 0.98, -1.68); r.tilt.add(g); return g; }); r.jets = [[-0.9, -1.2], [0.9, -1.2], [-0.9, 1.2], [0.9, 1.2]].map(([a, b]) => { const g = glow(0x6fd8ff, 0.9, 0); g.position.set(a, 0.12, b); r.tilt.add(g); return g; });
    r.screen(); r.solid = G.level.solid(x, z, 1.35); r.door = touch(() => r.tilt.localToWorld(V(-0.36, 1.25, 0.3)), 0.62, () => r.sit(), { label: 'Hop in the rover', on: false }); r.beam = beam(0x7fe9ff, 60, 1.7); r.beam.visible = false; G.level.group.add(r.beam); r.update(0); return r;
  }
  // out of sight until somebody calls it
  hide() { this.gone = true; this.root.visible = this.shadow.visible = false; this.solid.off = true; this.door.on = false; }
  // Is there room to land here?
  fits(x, z, rough = 1.1) {
    const L = G.level; if (Math.hypot(x, z) > L.limit - 12) return false; const y = L.road(x, z), H = [[1.3, 1.6], [-1.3, 1.6], [1.3, -1.6], [-1.3, -1.6]].map(([a, b]) => L.road(x + a, z + b)); if (Math.max(y, ...H) - Math.min(y, ...H) > rough || L.height(x, z) > y + 0.3) return false;
    if (L.waterY !== undefined && Math.min(y, ...H) < L.waterY + (L.liquid === 'lava' ? 0.3 : 0.05)) return false; if (L.isHot?.(x, y, z) || L.isHot?.(x + 1.5, y, z) || L.isHot?.(x - 1.5, y, z) || L.isHot?.(x, y, z + 1.6) || L.isHot?.(x, y, z - 1.6)) return false;
    const q = L.push({ x, z }, 1.7, y, 0.5); if (Math.hypot(q.x - x, q.z - z) > 0.01) return false; if (L.ring && Math.hypot(L.ring.position.x - x, L.ring.position.z - z) < 4) return false; return !(L.keepOff || []).some(([a, b, r]) => Math.hypot(a - x, b - z) < r + 1.8);
  }
  spot() {
    const L = G.level, h = G.head; if (L.zeroG) return h.clone().addScaledVector(V(0, 0, -1).applyAxisAngle(V(0, 1, 0), G.headYaw), 5.5).add(V(0, -1.4, 0));
    for (const [d, s] of [5.5, 7, 9, 12, 16].map((d) => [d, 1.1]).concat([6, 9, 12, 16, 21, 27].map((d) => [d, 2.2]))) for (const a of [0, 0.35, -0.35, 0.75, -0.75, 1.2, -1.2, 1.8, -1.8, 2.5, -2.5, 3.14]) { const y = G.headYaw + a, x = h.x - Math.sin(y) * d, z = h.z - Math.cos(y) * d; if (this.fits(x, z, s) && Math.abs(L.road(x, z) - G.player.feet.y) < 9) return V(x, L.road(x, z), z); } return null;
  }
  // the ship drops it off
  land(p) { this.gone = false; this.root.visible = this.shadow.visible = true; this.pos.copy(p); this.yaw = G.headYaw + 1.2; this.speed = this.steer = this.vy = 0; this.v.set(0, 0, 0); this.air = false; this.drop = 1; this.dropAt = p.clone(); this.beam.visible = true; this.door.on = false; G.audio.play('call'); }
  landing(dt) {
    this.drop = Math.max(0, this.drop - dt / 1.15); const k = this.drop, zg = G.level.zeroG; this.root.visible = true; if (zg) this.root.scale.setScalar(Math.max(0.01, 1 - k)); else this.pos.y = this.dropAt.y + k * k * 26; this.beam.position.copy(this.dropAt); this.beam.material.uniforms.c.value.setHex(0x7fe9ff).multiplyScalar(0.35 + k);
    if (k <= 0) { this.drop = 0; this.root.scale.setScalar(1); this.pos.copy(this.dropAt); this.beam.visible = false; this.moveSolid(); this.solid.off = false; this.bounce = 1; G.audio.play('thump'); G.input.hands.forEach((h) => h.buzz(0.8, 120)); puff(this.pos.clone(), 0xbfb6a8); this.onLand?.(); }
  }
  part(n) { return this.parts[n]; }
  // the little dashboard screen: an arrow to where you are going, how far, and how fast
  screen() {
    const W = 512, H = 256, tex = canvasTex(W, H, () => {}), p = new THREE.Mesh(new THREE.PlaneGeometry(0.338, 0.172), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false })); p.position.set(0, 1.481, -0.7055); p.rotation.x = 0.45; this.tilt.add(p); let next = 0, was = '';
    this.draw = () => {
      if (G.time < next || G.head.distanceTo(this.pos) > 9) return; next = G.time + 0.1; const x = tex.userData.x, g = G.level.mission?.target?.(), d = g ? Math.hypot(g.x - this.pos.x, g.z - this.pos.z) : 0, a = g ? Math.atan2(g.x - this.pos.x, -(g.z - this.pos.z)) + this.yaw : 0, kph = Math.round(Math.abs(this.speed) * 3.6), key = [this.ready, Math.round(d), a.toFixed(1), kph].join(); if (key === was) return; was = key;
      x.fillStyle = '#06202e'; x.fillRect(0, 0, W, H); x.textAlign = 'center'; x.textBaseline = 'middle';
      if (!this.ready) { x.fillStyle = '#ffb648'; x.font = '700 76px system-ui, sans-serif'; x.fillText('Broken!', W / 2, 100); x.font = '600 40px system-ui, sans-serif'; x.fillText('Please fix me', W / 2, 178); } else {
        x.strokeStyle = '#1d5d74'; x.lineWidth = 6; x.beginPath(); x.arc(128, 128, 98, 0, 7); x.stroke(); if (g) { x.save(); x.translate(128, 128); x.rotate(a); x.fillStyle = '#49ffd8'; x.beginPath(); x.moveTo(0, -88); x.lineTo(40, 6); x.lineTo(15, 6); x.lineTo(15, 78); x.lineTo(-15, 78); x.lineTo(-15, 6); x.lineTo(-40, 6); x.closePath(); x.fill(); x.restore(); }
        x.fillStyle = '#eaf6ff'; x.font = '700 84px system-ui, sans-serif'; x.fillText(g ? Math.round(d) + ' m' : 'Ready', 372, 92); x.fillStyle = '#8fd8e8'; x.font = '600 46px system-ui, sans-serif'; x.fillText(kph + ' km/h', 372, 180);
      } tex.needsUpdate = true;
    }; }
  // take a part off and leave a glowing outline where it belongs
  remove(n) { const o = this.parts[n], gh = o.clone(); gh.traverse((c) => { if (c.isMesh) { c.material = this.ghostMat ||= hologram(0x49ffd8); c.userData.keep = true; } }); this.inner.remove(o); return { obj: o, ghost: gh, pos: this.pivot[n].clone() }; }
  update(dt) {
    if (this.gone) return; if (this.drop) this.landing(dt); if (G.level.zeroG) { this.fly(dt); return; } const L = G.level, me = G.player.seat === this, I = G.input; let th = 0, st = 0; if (me && !G.menuOpen) { th = I.move.y; st = I.move.x || clamp(I.turn, -1, 1); }
    const top = I.sprint ? 15 : 11, g = th * top; this.speed = damp(this.speed, Math.abs(th) > 0.08 ? (g < 0 ? g * 0.45 : g) : 0, Math.abs(th) > 0.08 ? 0.9 : 1.8, dt); this.steer = damp(this.steer, st, 5, dt); if (Math.abs(this.speed) < 0.02 && !th) this.speed = 0;
    if (dt && Math.abs(this.speed) > 0.01) {
      this.yaw -= this.steer * clamp(this.speed / 3.5, -1, 1) * 1.4 * dt * lerp(1, 0.62, Math.abs(this.speed) / 15); const d = V(0, 0, -1).applyAxisAngle(V(0, 1, 0), this.yaw), n = this.pos.clone().addScaledVector(d, this.speed * dt), q = fence(L, L.push({ x: n.x, z: n.z }, 1.5, this.pos.y, 0.8)), f = V(n.x, 0, n.z).addScaledVector(d, Math.sign(this.speed) * 1.7), hf = L.road(f.x, f.z);
      if (Math.hypot(q.x - n.x, q.z - n.z) > 0.02) this.speed *= 0.9; const wet = (L.waterY !== undefined && hf < L.waterY + (L.liquid === 'lava' ? 0.15 : -0.35)) || L.isHot?.(f.x, hf, f.z) || Math.hypot(q.x, q.z) > L.limit - 6, steep = hf - this.pos.y > 3.1;
      if (wet || steep) { if (!this.bumped) { me && I.hands.forEach((h) => h.buzz(0.8, 80)); G.audio.play('drop'); } this.bumped = true; this.speed = -this.speed * 0.25; this.pos.addScaledVector(d, this.speed * dt * 2); } else { this.bumped = false; this.pos.x = q.x; this.pos.z = q.z; }
      this.spin += (this.speed * dt) / 0.46;
    }
    const R = V(1, 0, 0).applyAxisAngle(V(0, 1, 0), this.yaw), F = V(0, 0, -1).applyAxisAngle(V(0, 1, 0), this.yaw), h = (a, b) => L.road(this.pos.x + R.x * a + F.x * b, this.pos.z + R.z * a + F.z * b), a = h(-1, 1.25), b = h(1, 1.25), c = h(-1, -1.25), d = h(1, -1.25), y = Math.max((a + b + c + d) / 4, L.road(this.pos.x, this.pos.z) - 0.1);
    if (!dt) this.pos.y = y; else if (!this.drop) { const f = this.pos.y + this.vy * dt; if (f > y + (this.air ? 0 : 0.09) && (this.air || Math.abs(this.speed) > 5)) { this.air = true; this.airT = (this.airT || 0) + dt; this.vy -= Math.max(L.gravity, 1.6) * 1.35 * dt; this.pos.y = f; } else { if (this.air) { this.air = false; if (this.airT > 0.45) { G.audio.play('thump', 0.6); if (me) I.hands.forEach((q) => q.buzz(0.7, 90)); puff(this.pos.clone(), 0xbfb6a8); this.onJump?.(this.airT); } this.airT = 0; } const n = damp(this.pos.y, y, 14, dt); this.vy = clamp((n - this.pos.y) / dt, -7, 5.5); this.pos.y = n; } }
    const n = V(-((b + d) - (a + c)) / 4, 1, -((a + b) - (c + d)) / 5).normalize(); // local up from the four corners
    n.z = -n.z; this.up.lerp(n, dt ? 1 - Math.exp(-8 * dt) : 1).normalize(); this.tilt.quaternion.setFromUnitVectors(V(0, 1, 0), this.up); if (this.sag) this.tilt.rotateZ(this.sag);
    this.root.position.copy(this.pos); this.root.rotation.y = this.yaw; this.root.updateMatrixWorld(true); this.shadow.position.set(this.pos.x, y + 0.06, this.pos.z); for (const w of WHEELS) { const o = this.parts[w]; if (o.parent === this.inner) { o.rotation.order = 'YXZ'; o.rotation.x = this.spin; o.rotation.y = w.endsWith('0') ? -this.steer * 0.4 : w.endsWith('2') ? this.steer * 0.3 : 0; } }
    this.draw?.(); this.finishFrame(dt, me);
  }
  finishFrame(dt, me) { for (const l of this.lights) l.material.opacity = damp(l.material.opacity, this.ready ? 0.85 : 0, 3, dt); const j = G.level.zeroG ? 0.35 + Math.min(this.speed, 14) * 0.04 : this.air || this.drop ? 0.8 : 0; for (const g of this.jets) g.material.opacity = damp(g.material.opacity, j * (0.85 + Math.random() * 0.3), 9, dt); if (me) G.audio.engineSpeed = Math.abs(this.speed); this.door.on = this.ready && !G.player.seat && !this.drop; }
  // No ground? The rover has little jets. Steer left and right, and look up or down to climb or dive.
  fly(dt) {
    const L = G.level, me = G.player.seat === this, I = G.input; let th = 0, st = 0; if (me && !G.menuOpen && !G.cut && !this.hold) { th = I.move.y; st = I.move.x || clamp(I.turn, -1, 1); } this.steer = damp(this.steer, st, 5, dt); this.yaw -= this.steer * 1.35 * dt;
    const p = me ? clamp(Math.asin(clamp(G.headDir.y, -1, 1)) + (G.renderer.xr.isPresenting ? 0.1 : 0.08), -1, 1) : 0, d = V(0, Math.sin(p), -Math.cos(p)).applyAxisAngle(V(0, 1, 0), this.yaw), top = (I.sprint ? 21 : 16) * (this.boost || 1); this.v.lerp(d.multiplyScalar(th < 0 ? th * top * 0.4 : th * top), 1 - Math.exp(-(Math.abs(th) > 0.08 ? 1.7 : 1.2) * dt)); this.pos.addScaledVector(this.v, dt); this.speed = this.v.length(); if (this.speed < 0.03) this.v.set(0, 0, 0);
    const c = V(0, 0.8, 0).add(this.pos); for (const a of L.anchors || []) { const q = c.clone().sub(a.p), l = q.length(), m = a.r + 1.7; if (l < m && l > 1e-3) { q.divideScalar(l); this.pos.addScaledVector(q, m - l); const v = this.v.dot(q); if (v < 0) { this.v.addScaledVector(q, -v * 1.5); if (v < -4) { G.audio.play('thump', 0.7); me && I.hands.forEach((h) => h.buzz(0.8, 80)); } } } }
    const o = this.pos.clone().sub(L.center || V()), l = o.length(); if (l > L.limit) { this.pos.addScaledVector(o.normalize(), L.limit - l); this.v.multiplyScalar(0.9); }
    this.nose = damp(this.nose || 0, p * 0.55 * Math.max(th, 0), 4, dt); this.roll = damp(this.roll || 0, -this.steer * 0.3, 4, dt); this.tilt.rotation.set(this.nose, 0, this.roll); this.root.position.copy(this.pos); this.root.rotation.y = this.yaw; this.root.updateMatrixWorld(true); this.shadow.visible = false; this.solid.off = true; this.draw?.(); this.finishFrame(dt, me);
  }
}

// a soft ring of dust
export function puff(p, color = 0xcfc4b4, size = 1) { const L = G.level, S = []; for (let i = 0; i < 9; i++) { const g = glow(color, 1.2 * size, 0.4); g.material.blending = THREE.NormalBlending; const a = (i / 9) * 6.283; g.position.copy(p).add(V(Math.cos(a) * 1.2, 0.25, Math.sin(a) * 1.2)); g.userData.a = a; L.group.add(g); S.push(g); } let t = 0; const f = L.tick((dt) => { t += dt; for (const g of S) { g.position.x += Math.cos(g.userData.a) * dt * 2.4 * size * (1 - t); g.position.z += Math.sin(g.userData.a) * dt * 2.4 * size * (1 - t); g.scale.setScalar((1.2 + t * 2.4) * size); g.material.opacity = 0.4 * Math.max(0, 1 - t); } if (t > 1) { for (const g of S) { g.removeFromParent(); g.material.dispose(); } L.ticks.splice(L.ticks.indexOf(f), 1); } }); }

// The rover button: the ship drops your rover wherever you are.
export function callRover() {
  const L = G.level, R = L?.rover; if (!L || G.cut || G.menuOpen || G.player.seat || L.id === 'transit') return; const say = (id) => G.audio.say(id, { chatter: true });
  if (!G.save.rover) { G.audio.play('miss'); say('rover_no'); return; } if (!R) { G.audio.play('miss'); say('rover_inside'); return; } if (R.drop || G.time < (R.next || 0)) return; const p = R.spot(); if (!p) { G.audio.play('miss'); say('rover_room'); return; } R.next = G.time + 2.5; R.ready = true; R.land(p); G.level.mission?.progress(); if (!L.called) { L.called = true; if (Math.random() < 0.6) say(['rover_call_1', 'rover_call_2', 'rover_call_3'][Math.floor(Math.random() * 3)]); }
}
