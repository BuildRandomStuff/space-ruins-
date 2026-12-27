import * as THREE from 'three';
import { G, V, clamp } from './util.js';

// One simple interface over three ways to play: VR controllers, bare hands, and mouse + keyboard.
// Each hand has: pos, quat, aimPos, aimDir (world space), grab, trig, poke (fingertip), vel, stick, and *Down / *Up edges.
class Hand {
  constructor(side) {
    this.side = side; this.active = false; this.isHand = false; this.stick = { x: 0, y: 0 };
    this.pos = V(); this.quat = new THREE.Quaternion(); this.aimPos = V(); this.aimDir = V(0, 0, -1); this.poke = V(); this.vel = V(); this.last = V(); this.held = null;
    this.now = { grab: 0, trig: 0, a: 0, b: 0, press: 0 }; this.was = { ...this.now };
    this.group = new THREE.Group(); this.group.matrixAutoUpdate = true;
  }
  get grab() { return this.now.grab; } get trig() { return this.now.trig; }
  down(k) { return this.now[k] && !this.was[k]; } up(k) { return !this.now[k] && this.was[k]; }
  buzz(i = 0.4, ms = 40) { try { const h = this.pad?.hapticActuators?.[0] || this.pad?.vibrationActuator; h?.pulse ? h.pulse(i, ms) : h?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: i }); } catch { /* no rumble on this device */ } }
}

export class Input {
  constructor() {
    this.left = new Hand('left'); this.right = new Hand('right'); this.hands = [this.left, this.right]; this.mode = 'desktop';
    this.move = { x: 0, y: 0 }; this.turn = 0; this.jump = false; this.hint = false; this.menu = false; this.call = false; this.up = 0;
    this.keys = {}; this.pressed = {}; this.yaw = 0; this.pitch = 0; this.locked = false; this.wheel = 0; this.typed = [];
    this.src = []; this.tmp = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.s = V();
    for (const h of this.hands) G.scene.add(h.group);
    const el = G.renderer.domElement;
    addEventListener('keydown', (e) => { if (e.repeat || e.target.tagName === 'INPUT') return; this.keys[e.code] = 1; this.pressed[e.code] = 1; this.typed.push(e.code); if (this.typed.length > 12) this.typed.shift(); if (G.playing && ['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); });
    addEventListener('keyup', (e) => { this.keys[e.code] = 0; });
    addEventListener('blur', () => { this.keys = {}; this.mouse = [0, 0]; });
    this.mouse = [0, 0]; el.addEventListener('mousedown', (e) => { if (!G.playing) return; if (!this.locked && !this.noLock) { el.requestPointerLock?.()?.catch?.(() => { this.noLock = true; }); if (!this.noLock) return; } this.mouse[e.button === 2 ? 1 : 0] = 1; });
    addEventListener('mouseup', (e) => { this.mouse[e.button === 2 ? 1 : 0] = 0; }); el.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; document.body.classList.toggle('locked', this.locked); });
    document.addEventListener('mousemove', (e) => { if (!this.locked) return; this.look(e.movementX, e.movementY); });
    el.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    for (let i = 0; i < 2; i++) {
      const c = G.renderer.xr.getController(i), g = G.renderer.xr.getControllerGrip(i), h = G.renderer.xr.getHand(i); G.rig.add(c, g, h);
      const rec = { c, g, h, source: null }; this.src.push(rec);
      c.addEventListener('connected', (e) => { rec.source = e.data; }); c.addEventListener('disconnected', () => { rec.source = null; });
    }
  }
  look(dx, dy) { this.yaw -= dx * 0.0022; this.pitch = clamp(this.pitch - dy * 0.0022, -1.45, 1.45); }
  update(dt) {
    for (const h of this.hands) { h.was = { ...h.now }; h.last.copy(h.pos); }
    this.move.x = this.move.y = this.turn = this.up = 0; this.jump = this.hint = this.menu = this.call = false;
    if (G.renderer.xr.isPresenting) this.xr(dt); else this.desktop(dt);
    for (const h of this.hands) { if (!h.active) { h.now = { grab: 0, trig: 0, a: 0, b: 0, press: 0 }; h.vel.set(0, 0, 0); continue; } if (this.virtual) continue; const v = h.pos.clone().sub(h.last).sub(G.player.delta).divideScalar(Math.max(dt, 0.004)); if (v.length() < 40) h.vel.lerp(v, 0.45); h.group.position.copy(h.pos); h.group.quaternion.copy(h.quat); }
    this.tapped = this.pressed; this.pressed = {}; this.wheel = 0;
  }
  xr() {
    for (const h of this.hands) h.active = false; let any = 'controllers';
    for (const r of this.src) {
      const s = r.source; if (!s || s.handedness === 'none') continue; const h = this[s.handedness]; if (!h) continue;
      const hand = s.hand && r.h.joints['index-finger-tip']; r.c.updateWorldMatrix(true, false); r.c.matrixWorld.decompose(h.aimPos, this.q, this.s); (h.aimQuat ||= new THREE.Quaternion()).copy(this.q); h.aimDir.set(0, 0, -1).applyQuaternion(this.q);
      if (hand) {
        any = 'hands'; h.isHand = true; const J = r.h.joints, w = J['wrist'], tip = J['index-finger-tip'], th = J['thumb-tip'], mid = J['middle-finger-metacarpal'] || w; if (!tip?.visible && !w?.visible) continue;
        h.active = true; mid.updateWorldMatrix(true, false); mid.matrixWorld.decompose(h.pos, h.quat, this.s); h.poke.setFromMatrixPosition(tip.matrixWorld);
        const t = V().setFromMatrixPosition(th.matrixWorld), d = t.distanceTo(h.poke), pinch = h.pinch ? d < 0.035 : d < 0.018; h.pinch = pinch; h.now.press = pinch ? 1 : 0;
        // pinching near something grabs it. Otherwise the right pinch fires Ellie's arm and the left pinch is a thumbstick.
        if (pinch && !h.pinchMode) { h.pinchMode = h.held || h.hot?.climb || G.nearItem?.(h) ? 'grab' : h.side === G.save.settings.hand ? 'arm' : 'stick'; h.pinchAt = G.rig.worldToLocal(h.pos.clone()); }
        if (!pinch) h.pinchMode = null; h.now.grab = h.pinchMode === 'grab' || (h.held && pinch) ? 1 : 0; h.now.trig = h.pinchMode === 'arm' ? 1 : 0;
        if (h.pinchMode === 'stick') { const o = G.rig.worldToLocal(h.pos.clone()).sub(h.pinchAt), a = G.camera.rotation.y; const e = new THREE.Euler().setFromQuaternion(G.camera.quaternion, 'YXZ'); o.applyAxisAngle(V(0, 1, 0), -e.y); this.move.x = clamp(o.x / 0.1, -1, 1); this.move.y = clamp(-o.z / 0.1, -1, 1); void a; if (o.y > 0.13) this.jump = !h.jumped; h.jumped = o.y > 0.13; } else h.jumped = false;
      } else {
        const p = s.gamepad; if (!p) continue; h.active = true; h.isHand = false; h.pad = p; const src = r.g.visible ? r.g : r.c; src.updateWorldMatrix(true, false); src.matrixWorld.decompose(h.pos, h.quat, this.s); h.poke.set(0, 0.0, -0.09).applyQuaternion(this.q).add(h.aimPos);
        const b = p.buttons, v = (i) => b[i]?.value || 0; h.now.trig = v(0) > 0.45 ? 1 : 0; h.now.grab = v(1) > 0.45 ? 1 : 0; h.now.a = b[4]?.pressed ? 1 : 0; h.now.b = b[5]?.pressed ? 1 : 0; h.now.press = h.now.trig || h.now.grab;
        const ax = p.axes.length > 2 ? [p.axes[2], p.axes[3]] : [p.axes[0] || 0, p.axes[1] || 0], dz = (x) => (Math.abs(x) < 0.15 ? 0 : x); h.stick.x = dz(ax[0]); h.stick.y = dz(ax[1]);
        if (h.side === 'left') { this.move.x = h.stick.x; this.move.y = -h.stick.y; if (h.down('a')) this.menu = true; if (h.down('b')) this.hint = true; } else { this.turn = h.stick.x; this.up = -h.stick.y; if (h.down('a')) this.jump = true; if (h.down('b')) this.call = true; }
      }
    }
    this.mode = any;
  }
  desktop() {
    this.mode = 'desktop'; const k = this.keys, p = this.pressed, h = this.right; this.left.active = false;
    this.move.x = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0); this.move.y = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0); this.sprint = !!(k.ShiftLeft || k.ShiftRight); this.up = (k.Space ? 1 : 0) - (k.KeyC || k.ControlLeft ? 1 : 0);
    this.jump = !!p.Space; this.hint = !!p.KeyH; this.call = !!p.KeyR; this.menu = !!p.KeyM || !!p.Tab;
    if (k.KeyQ) this.yaw += 0.03; if (k.KeyZ) this.yaw -= 0.03;
    G.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ'); G.camera.position.set(0, this.eye ?? 1.62, 0); G.camera.updateMatrixWorld(true);
    if (this.virtual) return; // a test is driving the hands
    h.active = G.playing; h.isHand = false; h.aimPos.setFromMatrixPosition(G.camera.matrixWorld); h.aimDir.set(0, 0, -1).applyQuaternion(G.camera.getWorldQuaternion(this.q)); h.quat.copy(this.q);
    this.reach = clamp((this.reach ?? 0.75) - this.wheel * 0.08, 0.45, 1.6); h.now.grab = this.mouse[0] || k.KeyE ? 1 : 0; h.now.trig = this.mouse[1] || k.KeyF ? 1 : 0; h.now.press = h.now.grab;
    const push = h.now.grab && !h.held ? 0.35 : 0; h.pos.set(0.16, -0.16, -this.reach - push).applyQuaternion(this.q).add(h.aimPos); h.poke.set(0, 0, -this.reach - push).applyQuaternion(this.q).add(h.aimPos);
  }
}
