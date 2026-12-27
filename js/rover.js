import * as THREE from 'three';
import { G, V, clamp, damp, blob, glow, lerp, canvasTex } from './util.js';
import { model, loadJSON } from './assets.js';
import { hologram } from './world.js';
import { touch } from './items.js';

const conv = (p) => V(p[0], p[2], -p[1]);
export const WHEELS = ['wheel_L0', 'wheel_L1', 'wheel_L2', 'wheel_R0', 'wheel_R1', 'wheel_R2'];

export class Rover {
  // The Blender rover faces +Z here, so "inner" is turned round and the rover drives towards its own -Z.
  static async make(x, z, yaw = 0) {
    const r = new Rover(); const [m, piv] = await Promise.all([model('rover'), loadJSON('assets/models/rover_pivots.json')]); r.root = new THREE.Group(); r.tilt = new THREE.Group(); r.inner = new THREE.Group(); r.inner.rotation.y = Math.PI; r.root.add(r.tilt); r.tilt.add(r.inner); r.parts = {}; r.pivot = {};
    for (const o of [...m.children]) { const n = o.name; r.parts[n] = o; if (piv[n]) { r.pivot[n] = conv(piv[n]); o.position.copy(r.pivot[n]); } r.inner.add(o); }
    r.pos = V(x, G.level.height(x, z), z); r.yaw = yaw; r.speed = 0; r.steer = 0; r.spin = 0; r.up = V(0, 1, 0); r.ready = false; r.broken = 0; r.shadow = blob(5, 0.65); G.level.group.add(r.root, r.shadow); r.lights = [-0.55, 0.55].map((q) => { const g = glow(0xdff3ff, 1.1, 0); g.position.set(q, 0.98, -1.68); r.tilt.add(g); return g; });
    r.screen(); r.solid = G.level.solid(x, z, 1.35); r.door = touch(() => r.tilt.localToWorld(V(-0.36, 1.25, 0.3)), 0.62, () => r.sit(), { label: 'Hop in the rover', on: false }); r.update(0); return r;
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
  sit() {
    if (!this.ready || G.player.seat) return; const h = G.head.clone(); void h; G.player.seat = this; G.player.vel.set(0, 0, 0); this.door.on = false; this.solid.off = true; const cam = G.camera; const e = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ'); G.audio.startEngine(); G.audio.engineOn = true; G.audio.play('click');
    if (G.renderer.xr.isPresenting) this.rel = -e.y; else { this.rel = 0; G.input.yaw = 0; G.input.pitch = -0.08; } this.eyeH = cam.position.y; this.camXZ = V(cam.position.x, 0, cam.position.z); this.onSit?.();
  }
  hop() {
    if (G.player.seat !== this) return; const y = this.yaw + (G.renderer.xr.isPresenting ? 0 : G.input.yaw); G.player.seat = null; this.speed = 0; G.audio.engineOn = false; const p = this.root.localToWorld(V(-2.1, 0, 0.2)); p.y = G.level.height(p.x, p.z); G.player.place(p, y); this.door.on = true; this.solid.off = false; this.moveSolid(); G.audio.play('click'); this.onHop?.();
  }
  moveSolid() { const L = G.level; for (const a of L.solids.values()) { const i = a.indexOf(this.solid); if (i >= 0) a.splice(i, 1); } this.solid = L.solid(this.pos.x, this.pos.z, 1.35); }
  // called by the player each frame while seated: keeps the player's head at the driver's seat
  carry() {
    const seat = this.tilt.localToWorld(V(-0.36, 1.8, -0.14)); G.rig.rotation.y = this.yaw + this.rel; const o = this.camXZ.clone().applyAxisAngle(V(0, 1, 0), G.rig.rotation.y); G.rig.position.set(seat.x - o.x, seat.y - this.eyeH + (G.renderer.xr.isPresenting ? 0 : 0.05), seat.z - o.z);
    if (G.input.jump) this.hop();
  }
  update(dt) {
    const L = G.level, me = G.player.seat === this, I = G.input; let th = 0, st = 0; if (me && !G.menuOpen) { th = I.move.y; st = I.move.x || clamp(I.turn, -1, 1); }
    const top = I.sprint ? 15 : 11, g = th * top; this.speed = damp(this.speed, Math.abs(th) > 0.08 ? (g < 0 ? g * 0.45 : g) : 0, Math.abs(th) > 0.08 ? 0.9 : 1.8, dt); this.steer = damp(this.steer, st, 5, dt); if (Math.abs(this.speed) < 0.02 && !th) this.speed = 0;
    if (dt && Math.abs(this.speed) > 0.01) {
      this.yaw -= this.steer * clamp(this.speed / 4.5, -1, 1) * 1.05 * dt * lerp(1, 0.62, Math.abs(this.speed) / 15); const d = V(0, 0, -1).applyAxisAngle(V(0, 1, 0), this.yaw), n = this.pos.clone().addScaledVector(d, this.speed * dt), q = L.push({ x: n.x, z: n.z }, 1.5, this.pos.y, 0.8), f = V(n.x, 0, n.z).addScaledVector(d, Math.sign(this.speed) * 1.7), hf = L.ground0(f.x, f.z);
      if (Math.hypot(q.x - n.x, q.z - n.z) > 0.02) this.speed *= 0.9; const wet = (L.waterY !== undefined && hf < L.waterY + (L.liquid === 'lava' ? 0.15 : -0.35)) || L.isHot?.(f.x, hf, f.z) || Math.hypot(q.x, q.z) > L.limit - 6, steep = hf - this.pos.y > 1.75;
      if (wet || steep) { if (!this.bumped) { me && I.hands.forEach((h) => h.buzz(0.8, 80)); G.audio.play('drop'); } this.bumped = true; this.speed = -this.speed * 0.25; this.pos.addScaledVector(d, this.speed * dt * 2); } else { this.bumped = false; this.pos.x = q.x; this.pos.z = q.z; }
      this.spin += (this.speed * dt) / 0.46;
    }
    const R = V(1, 0, 0).applyAxisAngle(V(0, 1, 0), this.yaw), F = V(0, 0, -1).applyAxisAngle(V(0, 1, 0), this.yaw), h = (a, b) => L.ground0(this.pos.x + R.x * a + F.x * b, this.pos.z + R.z * a + F.z * b), a = h(-1, 1.25), b = h(1, 1.25), c = h(-1, -1.25), d = h(1, -1.25), y = Math.max((a + b + c + d) / 4, L.ground0(this.pos.x, this.pos.z) - 0.1); this.pos.y = dt ? damp(this.pos.y, y, 14, dt) : y;
    const n = V(-((b + d) - (a + c)) / 4, 1, -((a + b) - (c + d)) / 5).normalize(); // local up from the four corners
    n.z = -n.z; this.up.lerp(n, dt ? 1 - Math.exp(-8 * dt) : 1).normalize(); this.tilt.quaternion.setFromUnitVectors(V(0, 1, 0), this.up); if (this.sag) this.tilt.rotateZ(this.sag);
    this.root.position.copy(this.pos); this.root.rotation.y = this.yaw; this.root.updateMatrixWorld(true); this.shadow.position.set(this.pos.x, y + 0.06, this.pos.z); for (const w of WHEELS) { const o = this.parts[w]; if (o.parent === this.inner) { o.rotation.order = 'YXZ'; o.rotation.x = this.spin; o.rotation.y = w.endsWith('0') ? -this.steer * 0.4 : w.endsWith('2') ? this.steer * 0.3 : 0; } }
    this.draw?.(); for (const l of this.lights) l.material.opacity = damp(l.material.opacity, this.ready ? 0.85 : 0, 3, dt); if (me) G.audio.engineSpeed = Math.abs(this.speed); this.door.on = this.ready && !G.player.seat;
  }
}
