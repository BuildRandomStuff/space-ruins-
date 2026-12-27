import * as THREE from 'three';
import { G, V, clamp } from './util.js';

// Anything you can pick up. Items fall, bounce gently, float in zero-g, and can click into sockets.
const NOTURN = new THREE.Quaternion();
export class Item {
  constructor(obj, { tag = '', r = 0.2, float = false, onGrab, onRelease, solid = true, spin = 0, home = true, aim = null } = {}) {
    Object.assign(this, { obj, tag, r, float, onGrab, onRelease, solid, spin, aim }); this.vel = V(); this.held = null; this.on = true; this.rest = true; this.rel = new THREE.Matrix4(); this.home = home ? obj.position.clone() : null; obj.updateWorldMatrix(true, true); G.items.push(this);
  }
  get pos() { return this.obj.getWorldPosition(V()); }
  remove(keep) { this.on = false; this.letGo(); const i = G.items.indexOf(this); if (i >= 0) G.items.splice(i, 1); if (!keep) this.obj.removeFromParent(); }
  letGo() { if (this.held) { if (this.held.held === this) this.held.held = null; this.held = null; } if (G.ellie?.cargo === this) G.ellie.dropCargo(false); }
  take(hand) {
    this.letGo(); if (this.obj.parent !== G.level.group) G.level.group.attach(this.obj); this.held = hand; hand.held = this; this.rest = false; this.vel.set(0, 0, 0);
    const hm = new THREE.Matrix4().compose(hand.pos, hand.quat, V(1, 1, 1)); this.obj.updateMatrixWorld(true); this.rel.copy(hm.invert()).multiply(this.obj.matrixWorld);
    if (G.input.mode === 'desktop' && !G.input.virtual) { const p = V(), q = new THREE.Quaternion(), s = V(); this.rel.decompose(p, q, s); this.goal = V(0, 0, -this.r * 0.4); this.relp = p; this.relq = q; this.rels = s; } else this.goal = null;
    if (this.aim) { const p = V(), q = new THREE.Quaternion(), s = V(); this.rel.decompose(p, q, s); this.goal = V(0, 0, -this.aim); this.relp = p; this.relq = q; this.rels = s; } // long tools turn to point where the hand points
    hand.buzz(0.5, 50); G.audio.play('grab'); this.onGrab?.(hand);
  }
  release(v) { const h = this.held; this.letGo(); this.rest = false; if (v) this.vel.copy(v).clampLength(0, 14); this.onRelease?.(h); }
  update(dt) {
    if (this.held) {
      if (this.goal) { this.relp.lerp(this.goal, 1 - Math.exp(-12 * dt)); if (this.aim) this.relq.slerp(NOTURN, 1 - Math.exp(-12 * dt)); this.rel.compose(this.relp, this.relq, this.rels); }
      const m = new THREE.Matrix4().compose(this.held.pos, this.held.quat, V(1, 1, 1)).multiply(this.rel); m.decompose(this.obj.position, this.obj.quaternion, this.obj.scale); return;
    }
    if (G.ellie?.cargo === this) return; if (this.spin && this.rest) this.obj.rotation.y += this.spin * dt; if (this.rest || this.float && this.vel.lengthSq() < 1e-5) return;
    const L = G.level, p = this.obj.position; if (L.zeroG || this.float) { p.addScaledVector(this.vel, dt); this.vel.multiplyScalar(Math.exp(-0.35 * dt)); this.obj.rotation.x += this.vel.x * dt * 0.5; if (!L.zeroG) this.keepIn(L, p); if (L.limit && p.distanceTo(L.center || V()) > L.limit) this.back(); return; }
    this.vel.y -= Math.max(L.gravity, 1.6) * dt; p.addScaledVector(this.vel, dt); const h = L.height(p.x, p.z) + this.r * 0.85;
    if (p.y < h) { p.y = h; const f = -this.vel.y; if (f > 0.7) { this.vel.y = f * 0.32; this.vel.x *= 0.7; this.vel.z *= 0.7; G.audio.play('drop', clamp(f / 5, 0.1, 1)); } else { this.vel.set(this.vel.x * 0.85, 0, this.vel.z * 0.85); if (this.vel.length() < 0.06) this.rest = true; } }
    if (this.vel.lengthSq() > 0.02) { this.obj.rotation.x += this.vel.z * dt; this.obj.rotation.z -= this.vel.x * dt; }
    if (L.bound) { const b = L.bound(p); p.x = b.x; p.z = b.z; }
    if (L.isHot?.(p.x, p.y - this.r, p.z) || p.length() > (L.limit || 400)) this.back();
  }
  // floating things must never drift through a floor, wall or ceiling where nobody can reach them
  keepIn(L, p) {
    const lo = L.height(p.x, p.z) + (L.bound ? 0.55 : this.r), v = this.vel; if (p.y < lo) { p.y = lo; v.y = Math.abs(v.y) * 0.4; }
    if (L.bound) { if (p.y > 2.3) { p.y = 2.3; v.y = -Math.abs(v.y) * 0.4; } const b = L.bound({ x: p.x, z: p.z }); if (Math.hypot(b.x - p.x, b.z - p.z) > 1e-3) { p.x = b.x; p.z = b.z; v.x *= -0.4; v.z *= -0.4; } }
  }
  back() { if (!this.home) { this.remove(); return; } this.obj.position.copy(this.home); this.vel.set(0, 0, 0); this.rest = true; if (this.tag) G.audio.say('drop', { chatter: true }); }
}

// A socket waits for one kind of item and pulls it in.
export class Socket {
  constructor(tag, parent, pos, { r = 0.42, quat, scale = 1, ghost, onSnap } = {}) { Object.assign(this, { tag, parent, pos, r, quat: quat || new THREE.Quaternion(), scale, ghost, onSnap }); this.done = false; G.sockets.push(this); if (ghost) { ghost.position.copy(pos); ghost.quaternion.copy(this.quat); ghost.scale.setScalar(scale); parent.add(ghost); } }
  world() { return this.parent.localToWorld(this.pos.clone()); }
  update() {
    if (this.done) return; if (this.ghost) this.ghost.visible = true; const w = this.world();
    for (const i of G.items) { if (i.tag !== this.tag || !i.on) continue; if ((i.held || G.ellie?.cargo === i || !i.rest) && i.pos.distanceTo(w) < this.r + (G.input.mode === 'desktop' ? 0.35 : 0)) { this.snap(i); return; } }
  }
  snap(i) { this.done = true; const h = i.held; h?.buzz(1, 120); const o = i.obj; i.remove(true); this.parent.attach(o); o.position.copy(this.pos); o.quaternion.copy(this.quat); o.scale.setScalar(this.scale); if (this.ghost) this.ghost.removeFromParent(); G.audio.play('snap'); this.drop(); this.onSnap?.(o); }
  drop() { const k = G.sockets.indexOf(this); if (k >= 0) G.sockets.splice(k, 1); }
}

G.sockets = [];
const hitRay = (o, d, c, r, max) => { const t = clamp(c.clone().sub(o).dot(d), 0, max); return o.clone().addScaledVector(d, t).distanceTo(c) < r + t * 0.03 && t < max ? t : 1e9; };

// Which item would this hand pick up right now?
G.nearItem = (h) => {
  let best = null, bd = 1e9; const desk = G.input.mode === 'desktop' && !G.input.virtual;
  for (const i of G.items) { if (!i.on || i.held === h) continue; const p = i.pos; const d = desk ? hitRay(h.aimPos, h.aimDir, p, i.r + 0.06, 3.4) : Math.min(p.distanceTo(h.pos), p.distanceTo(h.poke)) - i.r; if (desk ? d < bd : d < 0.14 && d < bd) { best = i; bd = d; } }
  if (desk && !best && G.ellie.cargo?.on) best = G.ellie.cargo; // on a desktop, a click takes whatever Ellie is holding
  return best;
};

// Buttons, levers and spots you can press: { pos: () => Vector3, r, press(hand), on }
export function touch(pos, r, press, extra = {}) { const t = { pos, r, press, on: true, ...extra }; G.touchables.push(t); return t; }
export const untouch = (t) => { const k = G.touchables.indexOf(t); if (k >= 0) G.touchables.splice(k, 1); };

export function updateItems(dt) {
  const desk = G.input.mode === 'desktop' && !G.input.virtual; let label = null;
  for (const h of G.input.hands) {
    if (!h.active) { if (h.held && !h.isHand) h.held.release(V()); continue; }
    if (h.down('grab')) { if (!h.held) { const i = G.nearItem(h); if (i) { i.take(h); h.just = true; } } else if (desk) { h.held.release(h.aimDir.clone().multiplyScalar(1.5)); h.just = true; } }
    if (h.up('grab') && h.held && !desk) h.held.release(h.vel);
    // pressing things: poke with a finger, or point and click on desktop
    let hot = null, hd = 1e9; if (!h.held) for (const t of G.touchables) { if (!t.on) continue; const p = t.pos(); const d = desk ? hitRay(h.aimPos, h.aimDir, p, t.fine ? t.r - 0.012 : t.r + 0.05, t.far || 3.6) : p.distanceTo(h.poke); if ((desk ? d < 1e8 : d < t.r + (t.fine ? 0.012 : 0.05)) && d < hd) { hot = t; hd = d; } }
    if (hot !== h.hot) { h.hot = hot; if (hot) { h.buzz(0.25, 20); G.audio.play('hover'); if (hot.poke && !desk) { hot.press(h); h.buzz(0.7, 40); } } }
    if (hot && !(hot.poke && !desk) && !h.just && (h.down('grab') || h.down('trig'))) { h.used = true; hot.press(h); h.buzz(0.7, 40); } else h.used = false;
    if (hot?.label) label = hot.label; if (desk && !label && !h.held) { const i = G.nearItem(h); if (i) label = i === G.ellie.cargo ? 'Click to take it' : 'Click to pick up'; } h.just = false;
  }
  G.ui?.prompt(label);
  for (const i of [...G.items]) i.update(dt); for (const s of [...G.sockets]) s.update(dt);
}
export function clearItems() { for (const h of G.input.hands) h.held = null; G.items.length = 0; G.sockets.length = 0; G.touchables.length = 0; }
