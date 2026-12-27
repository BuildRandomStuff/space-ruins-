import * as THREE from 'three';
import { G, V, C, clamp, damp, mat, mesh, box, cyl, ball, glow, canvasTex, smooth, roundRect } from './util.js';
import { hologram } from './world.js';

const UP = V(0, 1, 0), Q = () => new THREE.Quaternion();
const along = (o, a, b) => { const d = b.clone().sub(a), l = Math.max(d.length(), 1e-4); o.position.copy(a); o.quaternion.setFromUnitVectors(UP, d.divideScalar(l)); return l; };

// Ellie: a small robot aboard the ship, and a little arm on your shoulder everywhere else.
export class Ellie {
  constructor() {
    this.root = new THREE.Group(); G.scene.add(this.root); this.mode = 'arm'; this.state = 'idle'; this.mouth = V(); this.claw = V(); this.clawQ = Q(); this.open = 0.3; this.cargo = null; this.pointAt = null; this.blink = 2; this.morph = 1; this.head = 1; this.hat = null; this.pet = 0; this.armTargets = []; this.happy = 0;
    this.buildArm(); this.buildBot(); this.reticle = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 28), new THREE.MeshBasicMaterial({ color: C.teal, transparent: true, opacity: 0.8, depthTest: false, toneMapped: false, side: THREE.DoubleSide })); this.reticle.renderOrder = 50; this.reticle.visible = false; this.root.add(this.reticle);
    this.line = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 1, 6).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: C.teal, transparent: true, opacity: 0.35, toneMapped: false, depthWrite: false })); this.root.add(this.line);
    this.trail = []; for (let i = 0; i < 9; i++) { const g = glow(C.teal, 0.14, 0); this.root.add(g); this.trail.push(g); }
  }
  face() {
    return canvasTex(256, 160, () => {});
  }
  drawFace(tex, mood) {
    const { x } = tex.userData, w = 256, h = 160; x.fillStyle = '#06131a'; x.fillRect(0, 0, w, h); x.fillStyle = x.strokeStyle = '#4ff2e6'; x.shadowColor = '#4ff2e6'; x.shadowBlur = 14; x.lineWidth = 11; x.lineCap = 'round';
    const talk = G.audio.level, bl = this.blinkNow ? 0.12 : 1, lx = this.lookX * 10 || 0;
    if (mood === 'happy') { for (const c of [78, 178]) { x.beginPath(); x.arc(c, 76, 22, Math.PI * 1.1, Math.PI * 1.9); x.stroke(); } } else for (const c of [78, 178]) { roundRect(x, c - 15 + lx, 62 - 24 * bl, 30, 48 * bl, Math.min(15, 24 * bl)); x.fill(); }
    x.lineWidth = 7; x.beginPath(); if (talk > 0.06) { x.ellipse(128 + lx * 0.6, 124, 15, 3 + talk * 17, 0, 0, 7); x.fill(); } else { x.arc(128 + lx * 0.6, 108, 17, 0.35, Math.PI - 0.35); x.stroke(); }
    x.shadowBlur = 0; tex.needsUpdate = true;
  }
  buildArm() {
    const a = (this.arm = new THREE.Group()); this.root.add(a); const w = mat(C.white, { r: 0.35 }), r = mat(C.red, { r: 0.4 }), d = mat(C.dark, { m: 0.5, r: 0.45 }), k = mat(C.metal, { m: 0.9, r: 0.3 });
    this.base = new THREE.Group(); mesh(cyl(0.045, 0.06, 0.05, 20), d, 0, 0, 0, this.base); mesh(ball(0.042), r, 0, 0.03, 0, this.base); a.add(this.base);
    const seg = (r0, r1) => { const g = new THREE.Group(); mesh(new THREE.CylinderGeometry(r1, r0, 1, 16).translate(0, 0.5, 0), w, 0, 0, 0, g); g.userData.band = mesh(new THREE.CylinderGeometry(r0 * 1.06, r0 * 1.06, 0.12, 16), r, 0, 0.5, 0, g); a.add(g); return g; };
    this.up = seg(0.026, 0.023); this.fore = seg(0.024, 0.019); this.elbow = mesh(ball(0.034), d, 0, 0, 0, a); this.cable = mesh(new THREE.CylinderGeometry(0.009, 0.012, 1, 10).translate(0, 0.5, 0), k, 0, 0, 0, a);
    const h = (this.hand = new THREE.Group()); a.add(h); mesh(cyl(0.03, 0.026, 0.05, 18).rotateX(Math.PI / 2), w, 0, 0, 0.012, h); mesh(new THREE.TorusGeometry(0.03, 0.006, 8, 24), r, 0, 0, -0.012, h);
    // the claw has a tiny screen face so it is still clearly Ellie
    this.armFace = this.face(); const f = mesh(new THREE.PlaneGeometry(0.066, 0.042), new THREE.MeshBasicMaterial({ map: this.armFace, toneMapped: false }), 0, 0.0445, 0.0175, h); f.rotation.set(-0.72, 0, 0); this.armScreen = f; const bk = mesh(box(0.076, 0.052, 0.012), d, 0, 0.0395, 0.0118, h); bk.rotation.copy(f.rotation);
    this.fingers = [0, 1, 2].map((i) => { const p = new THREE.Group(); p.rotation.z = (i / 3) * Math.PI * 2 + Math.PI; const j = new THREE.Group(); j.position.y = 0.024; p.add(j); mesh(box(0.013, 0.01, 0.045), k, 0, 0.004, -0.024, j); const t = mesh(box(0.013, 0.009, 0.034), r, 0, -0.004, -0.056, j); t.rotation.x = -0.5; h.add(p); return j; });
    this.lamp = glow(C.teal, 0.09, 0.7); this.lamp.position.z = -0.03; h.add(this.lamp);
  }
  buildBot() {
    const b = (this.bot = new THREE.Group()); this.root.add(b); b.visible = false; const w = mat(C.white, { r: 0.3 }), r = mat(C.red, { r: 0.4 }), d = mat(C.dark, { m: 0.4, r: 0.4 });
    const body = (this.body = new THREE.Group()); b.add(body); const t = mesh(ball(0.14, 28), w, 0, 0, 0, body); t.scale.set(1, 1.18, 0.95); mesh(new THREE.TorusGeometry(0.139, 0.012, 10, 40).rotateX(Math.PI / 2), r, 0, 0.01, 0, body); mesh(cyl(0.05, 0.075, 0.05, 20), d, 0, -0.165, 0, body); this.jet = glow(C.teal, 0.34, 0.6); this.jet.position.y = -0.22; body.add(this.jet);
    const bg = mesh(new THREE.CircleGeometry(0.035, 24), mat(C.red, { r: 0.5 }), 0, 0.075, -0.121, body); bg.rotation.y = Math.PI; bg.rotation.x = 0.35;
    const h = (this.botHead = new THREE.Group()); h.position.y = 0.27; b.add(h); const s = mesh(new THREE.SphereGeometry(0.15, 30, 22), w, 0, 0, 0, h); s.scale.set(1.12, 0.86, 0.92);
    this.botFace = this.face(); const vis = new THREE.SphereGeometry(0.153, 26, 18, Math.PI * 1.5 - 0.88, 1.76, Math.PI / 2 - 0.56, 1.1); const fm = mesh(vis, new THREE.MeshBasicMaterial({ map: this.botFace, toneMapped: false, side: THREE.DoubleSide }), 0, 0, 0, h); fm.scale.set(1.13, 0.87, 0.94); fm.rotation.y = 0; this.botScreen = fm;
    for (const x of [-1, 1]) { mesh(cyl(0.04, 0.045, 0.03, 18).rotateZ(Math.PI / 2), r, x * 0.168, 0, 0, h); } mesh(cyl(0.005, 0.005, 0.09, 6), d, 0.04, 0.165, 0, h); this.ant = mesh(ball(0.016), new THREE.MeshBasicMaterial({ color: C.teal, toneMapped: false }), 0.04, 0.215, 0, h);
    this.botArms = [-1, 1].map((x) => { const g = new THREE.Group(); g.position.set(x * 0.15, 0.05, 0); mesh(new THREE.CapsuleGeometry(0.021, 0.1, 6, 12), w, 0, -0.07, 0, g); mesh(ball(0.03), r, 0, -0.145, 0, g); body.add(g); return g; });
    this.hearts = [0, 1, 2].map(() => { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(64, 64, (x) => { x.font = '52px serif'; x.fillStyle = '#ff5d7a'; x.textAlign = 'center'; x.fillText('\u2665', 32, 50); }), transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); p.scale.setScalar(0.09); b.add(p); return p; });
  }
  async become(mode) {
    if (this.mode === mode) return; this.cancel(); const from = this.mode; this.mode = mode; this.morph = 0; this.bot.visible = this.arm.visible = true; this.from = from; if (mode === 'bot') this.bot.position.copy(this.claw.lengthSq() ? this.claw : G.head); G.audio.play('snap');
  }
  duckHat() { if (this.hat) return; const g = (this.hat = makeDuck(0.62)); g.position.set(0, 0.135, 0); this.botHead.add(g); }
  shoulder() { const s = G.save.settings.hand === 'left' ? -1 : 1; return V(0.21 * s, -0.25, 0.07).applyAxisAngle(UP, this.yaw).add(G.head); }

  // ---------- the arm's abilities ----------
  pick(h) {
    const o = h.aimPos, d = h.aimDir; let best = null, bt = 1e9;
    const test = (p, r, k, far = 34) => { const t = p.clone().sub(o).dot(d); if (t < 0.7 || t > bt || t > far) return; if (o.clone().addScaledVector(d, t).distanceTo(p) < r + 0.05 + t * 0.045) { best = { ...k, p, t }; bt = t; } };
    for (const i of G.items) if (i.on && !i.held && i !== this.cargo) test(i.pos, i.r, { kind: 'item', item: i });
    for (const a of this.armTargets) if (a.on !== false) test(a.pos(), a.r, { kind: 'target', target: a }, a.far);
    const g = G.level.ray?.(o, d, 34); if (best && (!g || g.t > best.t - 1.4)) { // too heavy to reel in from far away: Ellie pulls you to it instead
      if (best.item?.heavy && best.t > 5 && !G.player.seat && !G.level.noGrapple) return { kind: 'ground', p: best.p.clone(), t: best.t }; return best; } if (g && g.t > 2.4 && !G.player.seat && !G.level.noGrapple) return { kind: 'ground', p: g.p, t: g.t, anchor: g.anchor }; return best && !g ? best : null;
  }
  fire(h) {
    if (this.cargo) { this.dropCargo(true); return; } const t = this.pick(h); this.user = h; if (!t) { G.audio.play('miss'); if (Math.random() < 0.25) G.audio.say('arm_miss', { chatter: true }); return; }
    this.shot = t; this.state = 'out'; this.t = 0; this.fromP = this.claw.clone(); G.audio.play('arm'); h.buzz(0.4, 60); this.used = true;
  }
  dropCargo(real) { const i = this.cargo; if (!i) return; this.cargo = null; this.state = 'back'; if (real) { i.vel.set(0, 0.2, 0); i.rest = false; i.onRelease?.(); } }
  cancel() { this.dropCargo(true); this.shot = null; this.state = 'idle'; if (G.player) G.player.grapple = null; }
  act(dt) {
    const S = this.shot, h = this.user; this.t += dt;
    if (this.state === 'out') { const p = S.item ? S.item.pos : S.target ? S.target.pos() : S.p, l = Math.max(this.fromP.distanceTo(p), 0.1), k = Math.min(1, (this.t * 26) / l); this.claw.lerpVectors(this.fromP, p, k); this.aimClaw(p.clone().sub(this.fromP)); this.open = 1;
      if (k >= 1) { G.audio.play('hook'); h.buzz(0.7, 60); this.open = 0; if (S.item) { if (!S.item.on || S.item.held) { this.state = 'back'; return; } this.cargo = S.item; if (S.item.obj.parent !== G.level.group) G.level.group.attach(S.item.obj); S.item.rest = false; S.item.onGrab?.(null); this.state = 'carry'; if (Math.random() < 0.35) G.audio.say('arm_grab', { chatter: true }); } else if (S.target) { this.state = S.target.hold ? 'reel' : 'back'; S.target.hit?.(); } else { this.state = 'pull'; const zg = G.level.zeroG; G.player.grapple = { p: S.p.clone().add(zg ? V(0, -1.1, 0) : V()), t: 0, stop: zg ? 1.3 : 1.4, lift: zg ? 0 : 0.5 }; G.player.ground = false; if (Math.random() < 0.18) G.audio.say('arm_whee', { chatter: true }); } } return; }
    if (this.state === 'pull') { this.claw.copy(S.p); if (!h.trig || !G.player.grapple) { G.player.grapple = null; this.state = 'back'; } return; }
    if (this.state === 'reel') { this.claw.copy(S.target.pos()); if (!h.trig || S.target.on === false) { this.state = 'back'; return; } S.target.hold(dt); return; }
    if (this.state === 'carry') { const i = this.cargo; if (!i) { this.state = 'back'; return; } const near = clamp(i.r + 0.38, 0.5, 1.2), side = G.input.mode === 'desktop' && !G.input.virtual && !G.sockets.some((q) => q.tag === i.tag && q.world().distanceTo(G.head) < 2.6), g = side ? V(0.36 + i.r * 0.5, -0.3 - i.r * 0.3, -near - 0.35).applyQuaternion(G.camera.quaternion).applyQuaternion(G.rig.quaternion).add(G.head) : h.active ? h.aimPos.clone().addScaledVector(h.aimDir, near).add(V(0, -0.05, 0)) : G.head.clone().addScaledVector(G.headDir, 0.7), c = i.pos, l = c.distanceTo(g), m = Math.min(1, ((7 + l * 3) * dt) / Math.max(l, 0.001)); c.lerp(g, m); i.obj.position.copy(c); this.claw.copy(c).add(V(0, i.r * 0.7, 0)); this.aimClaw(V(0, -1, 0).add(G.headDir)); this.open = 0.45; }
  }
  aimClaw(d) { const m = new THREE.Matrix4().lookAt(V(), d, UP); this.clawQ.slerp(Q().setFromRotationMatrix(m), 0.35); }

  update(dt) {
    this.yaw = this.yaw === undefined ? G.headYaw : this.yaw + Math.atan2(Math.sin(G.headYaw - this.yaw), Math.cos(G.headYaw - this.yaw)) * (1 - Math.exp(-5 * dt)); this.happy = Math.max(0, this.happy - dt);
    this.blink -= dt; this.blinkNow = this.blink < 0.12; if (this.blink < 0) this.blink = 1.5 + Math.random() * 4; this.faceT = (this.faceT || 0) + dt; const draw = this.faceT > 0.05; if (draw) this.faceT = 0; const mood = this.happy > 0 ? 'happy' : '';
    if (this.morph < 1) { this.morph = Math.min(1, this.morph + dt / 0.9); const k = smooth(this.morph), into = this.mode === 'bot' ? this.bot : this.arm, out = this.mode === 'bot' ? this.arm : this.bot; into.scale.setScalar(Math.max(0.001, k)); out.scale.setScalar(Math.max(0.001, 1 - k)); if (this.morph >= 1) out.visible = false; if (this.mode === 'bot') this.bot.rotation.y += dt * (1 - k) * 22; } else { this.arm.visible = this.mode === 'arm'; this.bot.visible = this.mode === 'bot'; }
    if (this.arm.visible) this.updateArm(dt, draw, mood); if (this.bot.visible) this.updateBot(dt, draw, mood); this.updateTrail();
  }
  updateArm(dt, draw, mood) {
    // arm.scale is 1 except while transforming, so everything below works in world space
    const S = this.shoulder(), f = V(0, 0, -1).applyAxisAngle(UP, this.yaw), side = V(G.save.settings.hand === 'left' ? -1 : 1, 0, 0).applyAxisAngle(UP, this.yaw), I = G.input, playing = this.mode === 'arm' && !G.menuOpen && !G.cut;
    if (playing) for (const h of I.hands) if (h.active && h.down('trig') && !h.used && !h.hot && !(h.held?.onTrig) && (this.state === 'idle' || this.state === 'back' || this.state === 'carry')) this.fire(h);
    if (['out', 'pull', 'reel', 'carry'].includes(this.state)) this.act(dt); else {
      let T, look; const bob = Math.sin(G.time * 1.7) * 0.012, pt = this.pointAt?.();
      if (pt) { const d = pt.clone().sub(S); d.y = clamp(d.y, -d.length() * 0.35, d.length() * 0.6); d.normalize(); T = S.clone().addScaledVector(d, 0.44).add(V(0, 0.1 + bob, 0)).addScaledVector(f, 0.05); look = d; this.open = damp(this.open, 0, 6, dt); } else { T = S.clone().addScaledVector(side, 0.13).addScaledVector(f, 0.33).add(V(0, 0.13 + bob, 0)); look = G.audio.speaking && G.audio.level > 0.02 ? G.head.clone().sub(T).add(V(0, 0.02, 0)) : G.headDir.clone().add(V(Math.sin(G.time * 0.6) * 0.35, Math.sin(G.time * 0.9) * 0.15, 0)); this.open = damp(this.open, 0.35 + Math.sin(G.time * 2) * 0.1, 5, dt); }
      const l = this.claw.distanceTo(T); if (this.state === 'back') { this.claw.lerp(T, Math.min(1, ((16 + l * 4) * dt) / Math.max(l, 0.001))); if (l < 0.06) this.state = 'idle'; } else if (l > 3) this.claw.copy(T); else this.claw.lerp(T, 1 - Math.exp(-9 * dt)); this.aimClaw(look);
    }
    const c = this.claw, L1 = 0.23, L2 = 0.24, D = c.distanceTo(S), dir = c.clone().sub(S).normalize(), dd = Math.min(D, L1 + L2 - 0.01), a = clamp((L1 * L1 + dd * dd - L2 * L2) / (2 * L1 * Math.max(dd, 0.05)), -1, 1), pole = V(0, -0.35, 0).addScaledVector(side, 1), n = pole.addScaledVector(dir, -pole.dot(dir)).normalize(), E = S.clone().addScaledVector(dir, L1 * a).addScaledVector(n, L1 * Math.sqrt(1 - a * a)), W = D > L1 + L2 - 0.01 ? E.clone().addScaledVector(c.clone().sub(E).normalize(), L2) : c;
    this.base.position.copy(S); this.up.scale.y = along(this.up, S, E); this.fore.scale.y = along(this.fore, E, W); this.elbow.position.copy(E); this.cable.visible = W !== c; if (W !== c) this.cable.scale.y = along(this.cable, W, c);
    this.hand.position.copy(c); this.hand.quaternion.copy(this.clawQ); this.hand.scale.setScalar(this.head > 1 ? 1.7 : 1.15); for (const j of this.fingers) j.rotation.x = 0.15 + this.open * 0.75; this.mouth.copy(c); if (draw) this.drawFace(this.armFace, mood);
    // aiming help
    const h = this.user?.active ? this.user : I[G.save.settings.hand] || I.right, ok = playing && this.state === 'idle' && h.active && !h.held && !h.hot; this.reticle.visible = this.line.visible = false;
    if (ok) { this.pt = (this.pt || 0) + 1; if (this.pt % 3 === 0 || !this.last) this.last = this.pick(h) || { none: 1 }; const t = this.last; if (!t.none && (t.kind !== 'ground' || I.mode !== 'desktop' || G.showGrapple)) { this.reticle.visible = true; this.reticle.position.copy(t.p); this.reticle.scale.setScalar(clamp(t.t * 0.022, 0.03, 0.6)); this.reticle.lookAt(G.head); this.reticle.material.color.set(t.kind === 'ground' ? 0x6fb7ff : C.teal); this.reticle.material.opacity = t.kind === 'ground' ? 0.35 : 0.9; if (I.mode !== 'desktop' && t.kind !== 'ground') { this.line.visible = true; this.line.scale.y = along(this.line, h.aimPos.clone().addScaledVector(h.aimDir, 0.08), t.p); } } }
  }
  updateBot(dt, draw, mood) {
    const b = this.bot, f = V(0, 0, -1).applyAxisAngle(UP, this.yaw), s = V(1, 0, 0).applyAxisAngle(UP, this.yaw); let T = this.spot ? this.spot() : null, at = this.pointAt?.(), look = at && !G.audio.speaking && G.time % 7 < 1.8 ? at : G.head; // mostly she looks at you, with a glance at what to do next
    if (!T) T = G.head.clone().addScaledVector(f, 1.25).addScaledVector(s, 0.75).add(V(0, -0.28, 0)); T.y += Math.sin(G.time * 1.6) * 0.035; const L = G.level; if (L?.bound) { const q = L.bound(T); T.x = q.x; T.z = q.z; }
    const l = b.position.distanceTo(T); if (l > 0.12 || this.moving) { this.moving = l > 0.04; b.position.lerp(T, 1 - Math.exp(-(l > 0.7 ? 2.6 : 1.1) * dt)); } else b.position.y = damp(b.position.y, T.y, 3, dt);
    if (this.morph >= 1) { const d = look.clone().sub(b.position), y = Math.atan2(-d.x, -d.z); b.rotation.y += Math.atan2(Math.sin(y - b.rotation.y), Math.cos(y - b.rotation.y)) * (1 - Math.exp(-6 * dt)); this.botHead.rotation.x = clamp(Math.atan2(d.y - 0.25, Math.hypot(d.x, d.z)), -0.5, 0.6); }
    this.botHead.rotation.z = Math.sin(G.time * 0.8) * 0.06; if (this.dance) { this.botHead.rotation.z = Math.sin(G.time * 9) * 0.35; b.rotation.y += Math.sin(G.time * 4.5) * dt * 5; } this.botHead.scale.setScalar(this.head);
    const talk = G.audio.speaking ? 1 : 0; this.botArms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * (0.25 + Math.sin(G.time * 1.6 + i) * 0.08 + talk * Math.abs(Math.sin(G.time * 5 + i * 2)) * 0.5 + (this.dance ? 1.4 : 0)); a.rotation.x = this.pointAt && i ? 1.4 : -talk * 0.4; }); this.jet.material.opacity = 0.45 + Math.sin(G.time * 13) * 0.12; this.ant.scale.setScalar(1 + G.audio.level);
    b.updateMatrixWorld(true); this.botHead.getWorldPosition(this.mouth); if (draw) this.drawFace(this.botFace, mood);
    for (const h of G.input.hands) if (h.active && !h.held && h.pos.distanceTo(this.mouth) < 0.27 && (h.vel.length() > 0.12 || h.down('grab'))) this.pet += dt * (h.down('grab') ? 60 : 1); if (this.pet > 0.7) { this.pet = -5; this.happy = 3; this.heartT = 0; G.audio.play('heart'); G.audio.say(Math.random() < 0.5 ? 'pet_1' : 'pet_2', { chatter: true }); } if (this.pet < 0) this.pet = Math.min(0, this.pet + dt);
    this.heartT = (this.heartT ?? 9) + dt; this.hearts.forEach((p, i) => { const k = clamp((this.heartT - i * 0.25) / 1.6, 0, 1); p.material.opacity = k > 0 && k < 1 ? Math.sin(k * Math.PI) : 0; p.position.set((i - 1) * 0.12, 0.42 + k * 0.28, 0); });
  }
  // a trail of lights from Ellie towards whatever she is pointing at
  updateTrail() { const p = this.pointAt?.(); this.trail.forEach((g, i) => { if (!p) { g.material.opacity = 0; return; } const d = p.clone().sub(this.mouth), l = Math.min(d.length(), 9), k = ((G.time * 0.55 + i / 9) % 1); g.position.copy(this.mouth).addScaledVector(d.normalize(), 0.15 + k * l); g.material.opacity = Math.sin(k * Math.PI) * 0.75; }); }
}

export function makeDuck(s = 1) {
  const g = new THREE.Group(), y = new THREE.MeshStandardMaterial({ color: 0xffc400, roughness: 0.4, emissive: 0xffa800, emissiveIntensity: 0.32 }); const b = mesh(ball(0.09), y, 0, 0.06, 0, g); b.scale.set(0.9, 0.72, 1.15); mesh(ball(0.058), y, 0, 0.155, -0.055, g); const k = mesh(new THREE.ConeGeometry(0.02, 0.045, 12).rotateX(-Math.PI / 2), mat(0xff7a1a), 0, 0.148, -0.125, g); k.scale.y = 0.6; const t = mesh(new THREE.ConeGeometry(0.035, 0.07, 12).rotateX(0.9), y, 0, 0.09, 0.105, g); t.scale.x = 0.8;
  for (const x of [-1, 1]) mesh(ball(0.008, 10), mat(0x111111), x * 0.026, 0.172, -0.1, g); const v = mesh(ball(0.088, 24), new THREE.MeshStandardMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, depthWrite: false }), 0, 0.155, -0.06, g); v.renderOrder = 3; mesh(new THREE.TorusGeometry(0.066, 0.011, 8, 28).rotateX(Math.PI / 2 - 0.15), mat(C.white), 0, 0.105, -0.05, g); g.scale.setScalar(s); return g;
}
void hologram;
