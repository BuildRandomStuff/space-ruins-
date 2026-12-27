import * as THREE from 'three';
import { G, V, C, clamp, mesh, mat, box, cyl, ball, glow, blob, store, rng, makeSign } from './util.js';
import { Item, Socket, touch, untouch } from './items.js';
import { Rover } from './rover.js';
import { beam } from './world.js';
import { WORLDS, SYSTEMS, ORDER } from './data.js';
import { shipPart, torch } from './parts.js';
import { button } from './kit.js';

const GONE = Symbol('left the level');

// A mission is an async story: say this, wait for that. It stops by itself when you leave the place.
export class Mission {
  constructor(level) { this.L = level; this.waits = []; this.idle = 0; this.target = null; this.line = 'hint_none'; this.pointT = 0; this.beam = beam(0x7fe9ff); this.beam.visible = false; level.group.add(this.beam); level.tick((dt) => this.update(dt)); this.cleanup = []; }
  run(story) { story(this).catch((e) => { if (e !== GONE) { console.error('mission', e); G.errors?.push(String(e?.stack || e)); } }); return this; }
  check() { if (!this.L.alive) throw GONE; }
  async say(id, o) { this.check(); await G.audio.say(id, o); this.check(); }
  tell(id, o) { G.audio.say(id, o); }
  until(f) { this.check(); return new Promise((ok, no) => this.waits.push({ f, ok, no })); }
  sleep(s) { let t = s; return this.until((dt) => (t -= dt) <= 0); }
  progress() { this.idle = 0; }
  // what to do next: text for the screen, somewhere to point, and what Ellie says if you're stuck
  goal(text, target, line, showBeam = false) { this.progress(); this.text = text; this.target = target; this.line = line || 'hint_generic'; this.showBeam = showBeam; G.ui.objective(text); this.pointT = 5; }
  hint() { this.idle = 0; if (this.help?.()) return; if (this.target) this.pointT = 8; G.audio.say(this.line, { now: false }); if (this.text) G.ui.objective(this.text); }
  update(dt) {
    if (!this.L.alive) { for (const w of this.waits) w.no(GONE); this.waits = []; return; }
    this.waits = this.waits.filter((w) => { if (w.f(dt)) { w.ok(); return false; } return true; });
    if (this.target) { if (Math.abs(G.player.seat?.speed || 0) > 2) this.idle = 0; this.idle += dt; const t = this.target(), R = this.L.rover; if (t && R?.gone && G.save.rover && !this.tipped && this.L.id !== 'moon' && !G.audio.speaking && t.distanceTo(G.head) > 55 && (this.farT = (this.farT || 0) + dt) > 5) { this.tipped = true; this.tell('rover_tip', { chatter: true }); } if (this.idle > 48 && !G.audio.speaking && !G.menuOpen) this.hint(); } this.pointT -= dt; const p = this.target?.(); G.ellie.pointAt = p && this.pointT > 0 ? this.target : null;
    if (this.showBeam && p) { this.beam.visible = true; this.beam.position.copy(p); this.beam.position.y = this.L.zeroG ? p.y - 60 : this.L.height(p.x, p.z) - 0.5; const d = p.distanceTo(G.head); this.beam.scale.set(clamp(d / 45, 0.35, 3), 1, clamp(d / 45, 0.35, 3)); } else this.beam.visible = false;
  }
  near(p, r) { return () => { const q = typeof p === 'function' ? p() : p; return Math.hypot(G.head.x - q.x, G.head.z - q.z) < r; }; }

  item(obj, x, z, up, o) { const y = this.L.height(x, z); obj.position.set(x, y + up, z); this.L.group.add(obj); return new Item(obj, o); }

  // Put loose rover parts back on. parts: [[name, item]]
  async refit(list, lines = []) {
    const R = this.rover; let n = 0; const left = new Map(list.map((p) => [p.name, p]));
    const nearest = () => { let b = null, bd = 1e9; for (const p of left.values()) { const it = p.item, h = it.held || G.ellie.cargo === it; const q = h ? p.socket.world() : it.pos, d = q.distanceTo(G.head) - (h ? 100 : 0); if (d < bd) { bd = d; b = q; } } return b; };
    for (const p of list) { const s = p.socket = new Socket(p.name, R.inner, p.pos, { r: p.r || 0.6, ghost: p.ghost, onSnap: () => { left.delete(p.name); this.progress(); if (lines[n]) this.tell(lines[n]); n++; p.done?.(); } }); void s; }
    this.partTarget = nearest; await this.until(() => left.size === 0);
  }

  // Spots on something that need your hands (or the torch).
  async spots(parent, pts, kind, make) {
    const S = pts.map((p) => { const o = make(p); o.position.copy(p); parent.add(o); const s = { o, hp: 1, cool: 0 }; s.at = { pos: () => o.getWorldPosition(V()), r: 0.22, hit: () => { s.hp -= kind === 'weld' ? 0 : 0.6; G.audio.play(kind === 'punch' ? 'punch' : 'wipe'); } }; if (kind !== 'weld') G.ellie.armTargets.push(s.at); return s; });
    this.spotTarget = () => { let b = null, d = 1e9; for (const s of S) if (s.hp > 0) { const q = s.at.pos(), e = q.distanceTo(G.head); if (e < d) { d = e; b = q; } } return b; };
    const desk = () => G.input.mode === 'desktop' && !G.input.virtual;
    await this.until((dt) => {
      let left = 0; const T = this.torch;
      if (T) T.on = false;
      for (const s of S) {
        if (s.hp <= 0) continue; left++; const p = s.at.pos(); s.cool -= dt;
        if (kind === 'weld') { const it = T.item; if (it.held) { const tip = T.obj.localToWorld(V(0, 0, -0.13)), aim = desk() && p.clone().sub(G.head).normalize().dot(G.headDir) > 0.985 && p.distanceTo(G.head) < 3.4; if (tip.distanceTo(p) < 0.2 || aim) { T.on = true; s.hp -= dt * 0.8; this.progress(); it.held.buzz(0.3, 20); if (Math.random() < 0.35) G.audio.play('weld'); } } } else for (const h of G.input.hands) {
          if (!h.active) continue; const d = Math.min(h.pos.distanceTo(p), h.poke.distanceTo(p)), aim = desk() && p.clone().sub(G.head).normalize().dot(G.headDir) > 0.985 && p.distanceTo(G.head) < 3.6;
          if (kind === 'punch') { if (s.cool <= 0 && ((d < 0.3 && h.vel.length() > 1.1) || (d < 0.34 && h.down('grab')) || (aim && h.down('grab')))) { s.hp -= 0.51; s.cool = 0.28; h.buzz(1, 70); G.audio.play('punch'); this.progress(); } } else if ((d < 0.26 && h.vel.length() > 0.12) || (aim && h.grab)) { s.hp -= dt * 3.4; h.buzz(0.2, 15); this.progress(); if (Math.random() < 0.2) G.audio.play('wipe'); }
        }
        s.o.userData.show?.(s.hp); if (s.hp <= 0) { s.o.visible = false; s.at.on = false; if (kind === 'punch') G.audio.play('smash'); if (kind === 'weld') G.audio.play('snap'); }
      }
      if (T) T.obj.userData.flame.material.opacity = T.on ? 0.7 + Math.random() * 0.3 : T.item.held ? 0.18 : 0;
      return left === 0;
    });
    for (const s of S) { s.o.removeFromParent(); const i = G.ellie.armTargets.indexOf(s.at); if (i >= 0) G.ellie.armTargets.splice(i, 1); } this.spotTarget = null;
  }

  // rover fixes -------------------------------------------------
  dust(color, glowing) { const R = this.rover, pts = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) pts.push(V(-0.5 + i * 0.333 + ((j * 7 + i * 3) % 5) * 0.02, 1.565, 0.22 + j * 0.33)); return this.spots(R.tilt, pts, 'wipe', () => { const b = blob(0.62, 0.95); b.material = b.material.clone(); b.material.color.set(color); if (glowing) b.material.blending = THREE.AdditiveBlending; b.renderOrder = 4; b.userData.show = (h) => { b.material.opacity = clamp(h, 0, 1) * 0.95; }; return b; }); }
  async weld() {
    const R = this.rover, t = torch(), a = R.root.localToWorld(V(-2.2, 0, -0.6)); const it = this.item(t, a.x, a.z, 0.12, { r: 0.12, tag: 'torch', onGrab: () => this.progress() }); it.onTrig = true; this.torch = { obj: t, item: it }; const g = glow(0x8fdcff, 0.8, 0.5); t.add(g); this.L.tick(() => { g.visible = !it.held; });
    const pts = [V(-0.75, 1.12, 0.35), V(-0.75, 1.0, -0.4), V(-0.35, 1.02, -1.6)], tx = cracks();
    this.partTarget = () => (it.held ? this.spotTarget?.() : it.pos); await this.spots(R.tilt, pts, 'weld', (p) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ map: tx, color: 0xff7a2a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })); if (p.z > -1) m.rotation.y = -Math.PI / 2; else m.rotation.y = Math.PI; m.userData.show = (h) => { m.material.opacity = 0.35 + clamp(h, 0, 1) * 0.65; m.material.color.setHSL(0.05 + (1 - h) * 0.1, 1, 0.55); }; return m; });
    it.letGo(); it.remove(); this.torch = null;
  }
  async ice(rock) { const R = this.rover; let m = new THREE.MeshStandardMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.72, roughness: 0.08, flatShading: true }); const pts = [V(-1.05, 0.62, -1.25), V(-1.05, 0.62, 0), V(-1.05, 0.62, 1.25), V(0, 1.12, -1.4), V(1.05, 0.62, -1.25)]; if (rock) m = new THREE.MeshStandardMaterial({ color: rock, roughness: 0.95, flatShading: true }); await this.spots(R.tilt, pts, 'punch', () => { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(rock ? 0.34 : 0.42, 1), m); o.rotation.set(Math.random() * 3, Math.random() * 3, 0); o.userData.show = (h) => o.scale.setScalar(0.65 + clamp(h, 0, 1) * 0.4); return o; }); }
  mark(it, c = C.teal) { const g = glow(c, 1.4, 0.4); this.L.group.add(g); this.L.tick(() => { g.visible = it.on && !it.held && G.ellie.cargo !== it; if (g.visible) { g.position.copy(it.pos); g.material.opacity = 0.3 + Math.sin(G.time * 3) * 0.14; } }); }

  // Go somewhere. A beam of light marks the spot, and it is done when you are close.
  async travel(p, text, line, r = 12) { const q = typeof p === 'function' ? p : () => p; this.goal(text, () => q().clone(), line || 'hint_goal', true); await this.until(this.near(q, r)); this.showBeam = false; }
  // Levels are long, so each chapter is a checkpoint.
  async chapter(n, f) { if (this.step > n) return; this.check(); await f(); this.check(); this.step = n + 1; if (!G.save.carry && !this.free) { const p = this.L.zeroG ? null : (G.player.seat?.pos || G.player.feet); G.save.step = { id: this.L.id, n: n + 1, p: p ? [Math.round(p.x), Math.round(p.z)] : null }; store(); } }

  // the ship part: glows, waits to be picked up, then Ellie stows it so your hands are free
  shipItem(p, o = {}) { const id = WORLDS[this.L.id].part, g = shipPart(id); g.position.copy(p); this.L.group.add(g); this.L.tick(() => g.userData.anim()); const it = (this.part = new Item(g, { r: 0.24, tag: 'ship', spin: 0.6, float: this.L.zeroG, ...o, onGrab: () => { if (!this.got) { this.got = true; this.progress(); G.audio.play('win'); } }, onRelease: () => this.stow() })); it.goalPos = p; it.heavy = true; return it; }
  stow() { if (this.stowed) return; this.stowed = true; const o = this.part.obj; this.part.on = false; const i = G.items.indexOf(this.part); if (i >= 0) G.items.splice(i, 1); let t = 0; this.L.tick((dt) => { if (t >= 1) return; t += dt * 2.2; o.position.lerp(G.ellie.mouth, clamp(t, 0, 1) * 0.5); o.scale.setScalar(Math.max(0.001, 1 - t)); if (t >= 1) { o.visible = false; G.audio.play('snap'); } }); }
  // The launch ring flies to wherever you end up, so there is no long walk back.
  async finish(line) {
    const id = this.L.id; await this.until(() => this.got); if (!this.free) { G.save.carry = id; G.save.step = null; store(); } this.callRing(); this.goal(this.L.zeroG ? 'Fly into the blue ring' : 'Step into the launch ring', () => this.L.ring ? this.L.ring.position.clone() : this.L.exit(), 'hint_ring', true); this.L.openRing(); this.tell(line, { now: true });
  }
  callRing(at) { const L = this.L, r = L.ring, h = at || G.head; if (L.zeroG || !r || Math.hypot(r.position.x - h.x, r.position.z - h.z) < 45) return; const f = V(0, 0, -1).applyAxisAngle(V(0, 1, 0), G.headYaw), p = L.flat(h.x + f.x * 11, h.z + f.z * 11, 2.2); r.position.copy(p); G.audio.play('call'); }
}

let crackTex; const cracks = () => crackTex ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), r = rng(5); x.strokeStyle = '#fff'; x.shadowColor = '#fff'; x.shadowBlur = 8; for (let k = 0; k < 5; k++) { x.lineWidth = 5 - k * 0.6; x.beginPath(); let a = (k / 5) * 6.3, px = 64, py = 64; x.moveTo(px, py); for (let i = 0; i < 6; i++) { a += (r() - 0.5) * 1.4; px += Math.cos(a) * 10; py += Math.sin(a) * 10; x.lineTo(px, py); } x.stroke(); } const t = new THREE.CanvasTexture(c); t.userData.shared = true; return t; })();

Mission.prototype.pull = function (lv, r = 0.3) { const p = () => lv.userData.arm.localToWorld(V(0, 0.36, 0)); let done = false; const go = () => { if (done) return; done = true; G.audio.play('lever'); this.progress(); }; const t = touch(p, r, go, { label: 'Pull the lever', far: 4 }), at = { pos: p, r: 0.3, hit: go }; G.ellie.armTargets.push(at); let a = 0; return this.until((dt) => { const h = G.input.hands.find((h) => h.active && h.grab && h.pos.distanceTo(p()) < 0.22); if (h) go(); if (!done) return false; a += dt * 3; lv.userData.arm.rotation.x = -0.6 + Math.min(a, 1) * 1.5; if (a >= 1) { untouch(t); at.on = false; return true; } return false; }); };

// Starts a planet: its story the first time, free roaming afterwards. Each world's own game lives in js/levels.
export async function startWorld(L, story) {
  const W = L.def, m = (L.mission = new Mission(L)), S = G.save; L.platforms ||= []; const r = W.rover, own = L.id === 'moon' && story && !S.rover; m.step = story && S.step?.id === L.id ? S.step.n : 0; m.free = !story; if (m.step && S.step.p) { const q = L.flat(S.step.p[0], S.step.p[1], 1.5, 24); L.spawn = { p: q, yaw: L.spawn.yaw }; } // carry on where you stopped
  m.rover = L.rover = await Rover.make(r[0], r[1], r[2]); if (!L.alive) return; if (!own) m.rover.hide(); m.rover.ready = !own; L.tick((dt) => m.rover.update(dt)); L.openRing = () => { L.ringOpen = true; L.ring.userData.beam.visible = true; L.ring.userData.ring.material.color.set(0x7fe0ff); };
  L.tick(() => { if (!L.ringOpen || G.cut || G.player.seat) return; if (Math.hypot(G.head.x - L.ring.position.x, G.head.z - L.ring.position.z) < 1.45 && Math.abs(G.player.feet.y - L.ring.position.y) < 2) { L.ringOpen = false; G.game.launch(); } });
  const lv = await import(`./levels/${L.id}.js`); if (!L.alive) return; const s = (L.play = lv.build ? await lv.build(m) : {}); if (!L.alive) return;
  if (story) { m.run((q) => lv.default(q, s)); return; } L.openRing(); m.text = 'Explore! Step into the launch ring to go back to the ship'; m.tell('free_world'); G.ui.objective(m.text);
  // every world's game can be played again whenever you like
  const p = L.flat(L.spawn.p.x + Math.sin(L.spawn.yaw + 2.2) * 5, L.spawn.p.z + Math.cos(L.spawn.yaw + 2.2) * 5, 1, 12), b = button(L, p, 'Play this world again', () => { b.off(); again.removeFromParent(); L.ringOpen = false; L.ring.userData.beam.visible = false; m.step = 0; m.got = false; m.run((q) => lv.default(q, s)); }, 0x35c06a), again = makeSign('Play this world again', { w: 1.1, h: 0.2, px: 700, size: 62 }); again.position.copy(p).y += 1.4; L.group.add(again); L.tick(() => again.lookAt(G.head.x, again.position.y, G.head.z));
}
export const nextWorld = () => ORDER[G.save.stage];
export { SYSTEMS, makeSign, box };
