import * as THREE from 'three';
import { G, V, clamp, damp } from './util.js';

const UP = V(0, 1, 0);

export class Player {
  constructor() {
    this.vel = V(); this.delta = V(); this.ground = true; this.safe = []; this.safeT = 0; this.stepD = 0; this.seat = null; this.grapple = null; this.frozen = false; this.snapReady = true; this.speed = 0;
    const m = (this.veil = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { fade: { value: 1 }, vig: { value: 0 }, col: { value: new THREE.Color(0, 0, 0) }, uBlue: G.blue }, vertexShader: 'varying vec2 vU;void main(){vU=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float fade,vig,uBlue;varying vec2 vU;void main(){float r=length(vU)/.3;float a=max(fade,vig*smoothstep(1.05-vig*.35,1.55-vig*.3,r));gl_FragColor=vec4(mix(vec3(0.),vec3(.30,.55,.85),uBlue),a);if(a<.004)discard;}' }));
    const q = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), m); q.position.z = -0.3; q.renderOrder = 9999; q.frustumCulled = false; G.camera.add(q); this.fadeTo = 1;
  }
  fade(to, s = 0.5) { this.fadeTo = to; this.fadeRate = 1 / Math.max(s, 0.01); return new Promise((r) => setTimeout(r, s * 1000)); }
  headLocal() { return G.camera.position.clone().applyQuaternion(G.rig.quaternion); }
  refresh() {
    G.rig.updateMatrixWorld(true); G.head.setFromMatrixPosition(G.camera.matrixWorld); G.headDir.set(0, 0, -1).applyQuaternion(G.camera.getWorldQuaternion(new THREE.Quaternion()));
    G.headYaw = Math.atan2(-G.headDir.x, -G.headDir.z); this.feet = V(G.head.x, G.rig.position.y, G.head.z);
  }
  // put the player's feet at p, looking along yaw
  place(p, yaw = 0) {
    this.seat = null; this.grapple = null; this.drop(); this.vel.set(0, 0, 0); this.safe = [p.clone()];
    if (G.renderer.xr.isPresenting) { const e = new THREE.Euler().setFromQuaternion(G.camera.quaternion, 'YXZ'); G.rig.rotation.y = yaw - e.y; } else { G.rig.rotation.y = 0; G.input.yaw = yaw; G.input.pitch = 0; G.camera.rotation.set(0, yaw, 0, 'YXZ'); }
    G.rig.updateMatrixWorld(true); const h = this.headLocal(); G.rig.position.set(p.x - h.x, p.y, p.z - h.z); this.refresh();
  }
  turnBy(a) { const h = G.head.clone(); G.rig.rotation.y += a; G.rig.updateMatrixWorld(true); const n = V().setFromMatrixPosition(G.camera.matrixWorld); G.rig.position.x += h.x - n.x; G.rig.position.z += h.z - n.z; }
  turning(dt) {
    const t = G.input.turn, s = G.save.settings.turn; if (!t && Math.abs(t) < 0.3) { this.snapReady = true; return 0; }
    if (s === 'snap') { if (Math.abs(t) > 0.7 && this.snapReady) { this.snapReady = false; this.turnBy(-Math.sign(t) * Math.PI / 6); } if (Math.abs(t) < 0.4) this.snapReady = true; return 0; }
    this.turnBy(-t * 1.7 * dt); return Math.abs(t) * 0.6;
  }
  rescue(line) { if (this.rescuing) return; this.rescuing = true; G.audio.play('hot'); G.audio.say(line, { now: true }); this.fade(1, 0.25).then(() => { const L = G.level, p = L.checkpoint || [...this.safe].reverse().find((q) => !L.isHot?.(q.x, q.y, q.z) && Math.hypot(q.x, q.z) < L.limit) || L.spawn.p; const y = G.input.mode === 'desktop' ? G.input.yaw : G.headYaw; this.place(p.clone(), y); L.onRescue?.(); this.fade(0, 0.5); this.rescuing = false; }); }
  // ---------- climbing: hold a grip and pull yourself up. With a mouse, click a grip to move to it.
  grip(hold, h) { this.grapple = null; this.vel.set(0, 0, 0); this.ground = false; for (const k of G.input.hands) if (k !== h) k.holdLast = false; if (G.input.mode === 'desktop') { this.cling = hold; } else { h.hold = hold; h.holdAt = h.pos.clone(); h.holdLast = true; this.cling = null; } this.climbs = (this.climbs || 0) + 1; h.buzz(0.6, 50); G.audio.play('grab'); hold.used?.(); }
  drop() { this.cling = null; for (const h of G.input?.hands || []) h.hold = null; }
  climb(dt) {
    const I = G.input; let mv = null; if (this.cling) { const c = this.cling, t = c.p.clone().addScaledVector(c.n, 0.6).add(V(0, 0.05, 0)), d = t.sub(G.head); if (I.jump) { this.vel.copy(c.n).multiplyScalar(1.6).setY(1.8); this.drop(); G.input.jump = false; return false; } mv = d.multiplyScalar(1 - Math.exp(-9 * dt)); if (c.top && d.length() < 0.25) return this.mantle(c); }
    for (const h of I.hands) { if (!h.hold) continue; if (!h.active || !(h.grab || h.trig)) { h.hold = null; if (!I.hands.some((k) => k.hold)) { this.vel.clampLength(0, 4.5); } else { const o = I.hands.find((k) => k.hold); o.holdLast = true; o.holdAt = o.pos.clone(); } continue; } if (h.holdLast) { mv = h.holdAt.clone().sub(h.pos).clampLength(0, 0.5); const over = h.hold.over || h.hold.top; if (over && G.head.y > over.y - 0.05) return this.mantle({ top: over }); } }
    if (!mv) return false; G.rig.position.add(mv); this.vel.lerp(mv.clone().divideScalar(Math.max(dt, 0.004)).clampLength(0, 6), 0.4); this.speed = 0.6; this.ground = false; return true;
  }
  mantle(c) { this.drop(); this.vel.set(0, 1, 0); this.grapple = { p: c.top.clone(), t: 0, stop: 0.45, lift: 0.25 }; this.ground = false; G.audio.play('whoosh'); return true; }
  update(dt) {
    const L = G.level, I = G.input, m = this.veil.uniforms, before = G.rig.position.clone(); let vis = 0;
    m.fade.value = clamp(m.fade.value + Math.sign(this.fadeTo - m.fade.value) * Math.min(Math.abs(this.fadeTo - m.fade.value), (this.fadeRate || 2) * dt), 0, 1);
    this.refresh(); if (!L || this.frozen) { this.delta.set(0, 0, 0); return; }
    if (this.seat) { this.turning(dt); const s = this.seat; s.carry(dt); vis = Math.min(1, Math.abs(s.speed) / 12) * 0.5; } else {
      vis = this.turning(dt);
      const mv = V(I.move.x, 0, -I.move.y); if (mv.length() > 1) mv.normalize();
      if (L.zeroG) this.float(dt, mv); else if (!this.climb(dt)) this.walk(dt, mv);
      vis = Math.max(vis, clamp(this.speed / 7, 0, 1) * 0.8, this.grapple ? 0.9 : 0);
    }
    m.vig.value = damp(m.vig.value, G.save.settings.vignette && G.renderer.xr.isPresenting ? vis : 0, 6, dt);
    this.refresh(); this.delta.copy(G.rig.position).sub(before);
  }
  walk(dt, mv) {
    const L = G.level, p = this.feet.clone(), sp = G.input.sprint ? 6 : 3.1; mv.applyAxisAngle(UP, G.headYaw).multiplyScalar(sp);
    if (this.grapple) this.pull(dt); else if (this.glide && !this.ground) { // hanging under the heat shield: it goes where you look
      const f = V(0, 0, -1).applyAxisAngle(UP, G.headYaw).multiplyScalar(this.glide.speed || 8); this.vel.x = damp(this.vel.x, f.x, 1.5, dt); this.vel.z = damp(this.vel.z, f.z, 1.5, dt); this.vel.y = damp(this.vel.y, -(this.glide.sink || 2) * (1 - clamp(G.headDir.y, -0.7, 0.7) * 0.9), 2.2, dt);
    } else {
      if (!this.ground && L.airSpeed) mv.multiplyScalar(L.airSpeed / 3.1); const k = this.ground ? 10 : L.airSpeed ? 2.2 : 1.6; this.vel.x = damp(this.vel.x, mv.x, k, dt); this.vel.z = damp(this.vel.z, mv.z, k, dt); this.vel.y -= L.gravity * dt;
      if (G.input.jump && this.ground) { this.vel.y = Math.sqrt(2 * L.gravity * (L.jumpHeight || 1.5)); this.ground = false; G.audio.play('step'); }
    }
    if (this.ground) { const u = L.under?.(p.x, p.z, p.y); if (u?.vx || u?.vz) { p.x += u.vx * dt; p.z += u.vz * dt; G.rig.position.x += u.vx * dt; G.rig.position.z += u.vz * dt; } } // riding something that moves
    const h0 = L.height(p.x, p.z, p.y); let nx = p.x + this.vel.x * dt, nz = p.z + this.vel.z * dt;
    const q = L.push({ x: nx, z: nz }, 0.28, p.y); nx = q.x; nz = q.z; const run = Math.hypot(nx - p.x, nz - p.z), h1 = L.height(nx, nz, p.y);
    if (this.ground && run > 1e-4 && h1 - p.y > Math.max(run * 1.35, 0.02) && h1 - p.y > 0.25) { nx = p.x; nz = p.z; } // too steep to walk: use the arm
    if (!this.ground && !this.grapple && h1 - p.y > 0.7) { nx = p.x; nz = p.z; this.vel.x = this.vel.z = 0; }
    if (L.waterY !== undefined && L.liquid !== 'lava' && L.height(nx, nz) < L.waterY - (L.wade || 0.55) && !this.grapple) { nx = p.x; nz = p.z; }
    if (L.bound) { const b = L.bound({ x: nx, z: nz }); nx = b.x; nz = b.z; }
    const h = L.height(nx, nz, p.y); let y = p.y + this.vel.y * dt;
    if (y <= h || (this.ground && this.vel.y <= 0 && y - h < 0.35)) { if (!this.ground && this.vel.y < -1.5) G.audio.play(this.vel.y < -4 ? 'thump' : 'step', this.vel.y < -4 ? 0.5 : 2); y = this.grapple ? Math.max(h, y) : h; if (!this.grapple) { this.vel.y = 0; this.ground = true; } } else this.ground = false;
    G.rig.position.x += nx - p.x; G.rig.position.z += nz - p.z; G.rig.position.y = y; this.speed = Math.hypot(this.vel.x, this.vel.z); void h0;
    if (this.ground) { this.stepD += run; if (this.stepD > 0.85) { this.stepD = 0; G.audio.play('step'); } }
    if (L.isHot?.(nx, y, nz)) { this.grapple = null; this.rescue('hot'); return; }
    if (y < h - 60 || Math.hypot(nx, nz) > L.limit) { this.rescue('lost'); return; }
    this.safeT += dt; if (this.ground && this.safeT > 0.7 && !L.isHot?.(nx, y, nz) && !L.under?.(nx, nz, y)?.shaky) { this.safeT = 0; this.safe.push(V(nx, y, nz)); if (this.safe.length > 3) this.safe.shift(); }
  }
  pull(dt) {
    const g = this.grapple, d = g.p.clone().sub(this.feet).add(V(0, g.lift ?? 0.2, 0)), l = d.length(); g.t += dt;
    if (l < (g.stop || 1.5) || g.t > 6) { this.vel.multiplyScalar(0.35); if (!G.level.zeroG) this.vel.y = Math.max(this.vel.y, 2.4); this.grapple = null; g.done?.(); return; }
    d.divideScalar(l); const s = clamp(l * 2.2, 3, 11); for (const a of ['x', 'y', 'z']) this.vel[a] = damp(this.vel[a], d[a] * s + (a === 'y' && !G.level.zeroG ? Math.min(l * 0.12, 1.6) : 0), 5, dt);
  }
  float(dt, mv) {
    const I = G.input; let held = false;
    for (const h of I.hands) { if (!h.active) continue; const l = G.rig.worldToLocal(h.pos.clone()); if (I.mode !== 'desktop' && h.grab && !h.held && h.airAt) { const d = h.airAt.clone().sub(l).applyQuaternion(G.rig.quaternion); G.rig.position.add(d); this.vel.lerp(d.multiplyScalar(1 / Math.max(dt, 0.005)).clampLength(0, 5), 0.35); held = true; } if (h.down('grab') && !h.held && !G.nearItem?.(h)) h.airAt = l; else if (!h.grab || h.held) h.airAt = null; }
    if (this.grapple) this.pull(dt); else if (!held) { const q = G.camera.getWorldQuaternion(new THREE.Quaternion()), a = mv.applyQuaternion(q).multiplyScalar(I.sprint ? 9 : 5); a.y += I.up * 4; this.vel.addScaledVector(a, dt); this.vel.multiplyScalar(Math.exp(-0.75 * dt)).clampLength(0, 8); }
    if (!held) G.rig.position.addScaledVector(this.vel, dt); this.speed = this.vel.length() * 0.7;
    const L = G.level, c = L.center || V(), h = this.feet.clone().add(V(0, 1.2, 0)); for (const a of L.anchors || []) { const d = h.clone().sub(a.p), l = d.length(), m = a.r + 0.45; if (l < m && l > 1e-3) { d.divideScalar(l); G.rig.position.addScaledVector(d, m - l); const v = this.vel.dot(d); if (v < 0) this.vel.addScaledVector(d, -v * 1.2); } }
    const o = h.sub(c); if (o.length() > L.limit) { this.vel.addScaledVector(o.normalize(), -14 * dt); G.rig.position.addScaledVector(o, -dt * 2); }
  }
}
