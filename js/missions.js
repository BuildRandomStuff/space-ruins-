import * as THREE from 'three';
import { G, V, C, clamp, mesh, mat, box, cyl, ball, glow, blob, store, rng, makeSign } from './util.js';
import { Item, Socket, touch, untouch } from './items.js';
import { Rover } from './rover.js';
import { beam } from './world.js';
import { model, loadGLB } from './assets.js';
import { WORLDS, SYSTEMS, ORDER } from './data.js';
import { shipPart, torch, fuse, crate, rockPillar } from './parts.js';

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
  hint() { this.idle = 0; if (this.target) this.pointT = 8; G.audio.say(this.line, { now: false }); if (this.text) G.ui.objective(this.text); }
  update(dt) {
    if (!this.L.alive) { for (const w of this.waits) w.no(GONE); this.waits = []; return; }
    this.waits = this.waits.filter((w) => { if (w.f(dt)) { w.ok(); return false; } return true; });
    if (this.target) { this.idle += dt; if (this.idle > 48 && !G.audio.speaking && !G.menuOpen) this.hint(); } this.pointT -= dt; const p = this.target?.(); G.ellie.pointAt = p && this.pointT > 0 ? this.target : null;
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
  async ice() { const R = this.rover, m = new THREE.MeshStandardMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.72, roughness: 0.08, flatShading: true }); const pts = [V(-1.05, 0.62, -1.25), V(-1.05, 0.62, 0), V(-1.05, 0.62, 1.25), V(0, 1.12, -1.4), V(1.05, 0.62, -1.25)]; await this.spots(R.tilt, pts, 'punch', () => { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), m); o.scale.set(1, 0.9, 1.15); o.userData.show = (h) => o.scale.setScalar(0.65 + clamp(h, 0, 1) * 0.4); return o; }); }
  async spareWheel(x, z, lineDone) { const R = this.rover, w = R.remove('wheel_L0'); R.sag = -0.07; w.obj.rotation.set(0, 0, Math.PI / 2); const it = this.item(w.obj, x, z, 0.2, { r: 0.46, tag: 'wheel_L0', onGrab: () => this.progress() }); this.mark(it); await this.refit([{ name: 'wheel_L0', item: it, pos: w.pos, ghost: w.ghost, r: 0.75, done: () => { R.sag = 0; } }]); void lineDone; }
  async fuseFix(x, z) { const R = this.rover, f = fuse(); const it = this.item(f, x, z, 0.35, { r: 0.13, tag: 'fuse', onGrab: () => this.progress() }); this.mark(it, 0xffb44a); const gh = fuse(); gh.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ color: 0x49ffd8, transparent: true, opacity: 0.4, toneMapped: false }); }); const p = R.pivot.cell.clone().add(V(0.42, 0.1, -0.02)); await this.refit([{ name: 'fuse', item: it, pos: p, ghost: gh, r: 0.5 }]); }
  async battery(x, z) { const R = this.rover, c = R.remove('cell'); const it = this.item(c.obj, x, z, 0.2, { r: 0.24, tag: 'cell', onGrab: () => this.progress() }); this.mark(it); await this.refit([{ name: 'cell', item: it, pos: c.pos, ghost: c.ghost, r: 0.6 }]); }
  mark(it, c = C.teal) { const g = glow(c, 1.4, 0.4); this.L.group.add(g); this.L.tick(() => { g.visible = it.on && !it.held && G.ellie.cargo !== it; if (g.visible) { g.position.copy(it.pos); g.material.opacity = 0.3 + Math.sin(G.time * 3) * 0.14; } }); }

  async ready(line) { const R = this.rover; R.ready = true; R.broken = 0; G.audio.play('win'); this.goal('Hop in the rover and follow the beam of light', () => (G.player.seat ? this.goalAt() : R.door.pos()), 'hint_goal', false); await this.say(line, { now: true }); this.showBeam = true; }
  goalAt() { const [x, z] = this.goalXZ || WORLDS[this.L.id].goal; return V(x, this.L.height(x, z), z); }
  async drive(r = 13) { this.target = () => (G.player.seat || this.near(this.goalAt(), 30)() ? this.goalAt() : this.rover.door.pos()); this.showBeam = true; const g = this.goalAt(); this.beamAt = g; await this.until(this.near(g, r)); this.showBeam = false; }

  // the ship part: glows, waits to be picked up, then Ellie stows it so your hands are free
  shipItem(p, o = {}) { const id = WORLDS[this.L.id].part, g = shipPart(id); g.position.copy(p); this.L.group.add(g); this.L.tick(() => g.userData.anim()); const it = (this.part = new Item(g, { r: 0.24, tag: 'ship', spin: 0.6, float: this.L.zeroG, ...o, onGrab: () => { if (!this.got) { this.got = true; this.progress(); G.audio.play('win'); } }, onRelease: () => this.stow() })); it.goalPos = p; it.heavy = true; return it; }
  stow() { if (this.stowed) return; this.stowed = true; const o = this.part.obj; this.part.on = false; const i = G.items.indexOf(this.part); if (i >= 0) G.items.splice(i, 1); let t = 0; this.L.tick((dt) => { if (t >= 1) return; t += dt * 2.2; o.position.lerp(G.ellie.mouth, clamp(t, 0, 1) * 0.5); o.scale.setScalar(Math.max(0.001, 1 - t)); if (t >= 1) { o.visible = false; G.audio.play('snap'); } }); }
  async finish(line) {
    const id = this.L.id; await this.until(() => this.got); G.save.carry = id; store(); this.goal('Step into the launch ring', () => this.L.ring ? this.L.ring.position.clone() : this.L.exit(), 'hint_ring', true); this.L.openRing(); this.tell(line, { now: true });
  }
}

let crackTex; const cracks = () => crackTex ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), r = rng(5); x.strokeStyle = '#fff'; x.shadowColor = '#fff'; x.shadowBlur = 8; for (let k = 0; k < 5; k++) { x.lineWidth = 5 - k * 0.6; x.beginPath(); let a = (k / 5) * 6.3, px = 64, py = 64; x.moveTo(px, py); for (let i = 0; i < 6; i++) { a += (r() - 0.5) * 1.4; px += Math.cos(a) * 10; py += Math.sin(a) * 10; x.lineTo(px, py); } x.stroke(); } const t = new THREE.CanvasTexture(c); t.userData.shared = true; return t; })();

// ---------------------------------------------------------------- the eleven worlds
const S = {};

S.moon = async (m) => {
  const L = m.L, R = m.rover, w = R.remove('wheel_R0'), c = R.remove('cell'), d = R.remove('dish'); R.sag = 0.07; w.obj.rotation.set(0, 0, Math.PI / 2);
  const wi = m.item(w.obj, 2.4, 2.2, 0.2, { r: 0.46, tag: 'wheel_R0', onGrab: () => m.progress() }), ci = m.item(c.obj, -2.8, -4.2, 0.2, { r: 0.24, tag: 'cell', onGrab: () => m.progress() }), px = 12.5, pz = -13, h = 3.6, b = rockPillar(h, 1.5, 0x77777a); b.position.set(px, L.ground0(px, pz) - 0.4, pz); L.group.add(b); L.platforms.push({ x: px, z: pz, r: 1.35, y: b.position.y + h }); L.solid(px, pz, 1.5, -100, b.position.y + h - 0.3);
  const di = m.item(d.obj, px, pz, 0.45, { r: 0.42, tag: 'dish', onGrab: () => m.progress() }); [wi, ci, di].forEach((i) => m.mark(i)); m.goal('Look at the broken rover', () => R.pos.clone(), 'hint_rover');
  const fit = m.refit([{ name: 'wheel_R0', item: wi, pos: w.pos, ghost: w.ghost, r: 0.75, done: () => { R.sag = 0; } }, { name: 'cell', item: ci, pos: c.pos, ghost: c.ghost }, { name: 'dish', item: di, pos: d.pos, ghost: d.ghost, r: 0.75 }], ['moon_part1', 'moon_part2']); fit.catch(() => {});
  await m.sleep(1.2); await m.say('open_1'); await m.say('open_2'); await m.say('open_3'); m.tell('tut_move'); let dishSaid = false;
  await m.until(() => m.near(R.pos, 7.5)() || !wi.on || wi.held); m.goal('Put the wheel, power box and dish back on the rover', () => m.partTarget(), 'hint_generic'); m.tell('tut_grab');
  L.tick(() => { if (!dishSaid && di.on && !G.audio.speaking && (G.head.distanceTo(di.pos) < 9 || (!wi.on && !ci.on))) { dishSaid = true; m.goal('Point at the dish and use Ellie\u2019s arm to fetch it', () => m.partTarget(), 'hint_arm'); m.tell('tut_arm'); } });
  await fit; m.shipItem(m.goalAt().add(V(0, 0.75, 0))); pedestal(m); await m.ready('moon_rover'); m.tell('tut_hint'); await m.drive(12); m.goal('Pick up the reactor core', () => m.part.pos, 'hint_goal'); m.tell('moon_goal'); await m.finish('moon_got'); G.showGrapple = true; m.tell('tut_grapple');
};
S.mars = async (m) => {
  const g = m.goalAt(), c = crate(); c.position.copy(g); c.position.y -= 0.05; c.rotation.y = 0.5; m.L.group.add(c); m.L.solid(g.x, g.z, 0.8); const sh = blob(2.6, 0.55); sh.position.copy(g).y += 0.05; m.L.group.add(sh);
  const fix = m.dust(0x9a4a24); m.goal('Wipe the dust off the rover\u2019s solar deck', () => m.spotTarget?.() || m.rover.pos.clone(), 'mars_task'); await m.say('mars_arrive'); m.tell('mars_task'); await fix; await m.ready('mars_rover'); await m.drive(9);
  m.goal('Pull the red lever on the crate', () => c.userData.lever.getWorldPosition(V()).add(V(0, 0.3, 0)), 'mars_goal'); m.tell('mars_goal'); await m.pull(c.userData.lever, 0.35); const from = c.localToWorld(V(0, 0.45, 0)); m.shipItem(from); let t = 0; await m.until((dt) => { t += dt; c.userData.lid.rotation.x = -Math.min(t * 1.6, 1.9); if (!m.got) m.part.obj.position.y = from.y + Math.min(t, 1) * 0.75; return t > 1.2 || m.got; }); m.goal('Take the navigation computer', () => m.part.pos, 'hint_generic'); await m.finish('mars_got');
};
S.mercury = async (m) => {
  const L = m.L; const sat = L.prop.satellite, sp = sat.position.clone(), low = L.height(sp.x, sp.z); const pts = [V(-3.1, 0.35, 1.1), V(0.4, 1.0, 1.25), V(3.2, 0.3, 1.1)].map((p) => p.add(V(sp.x, low + 1.0, sp.z))); let n = 0; const wing = m.shipItem(V(sp.x + 0.4, low + 1.5, sp.z + 1.9)); wing.on = false;
  const ls = pts.map((p) => { const o = new THREE.Group(); mesh(cyl(0.13, 0.13, 0.1, 6).rotateX(Math.PI / 2), mat(C.red, { r: 0.35, e: 0.4 }), 0, 0, 0, o); mesh(new THREE.TorusGeometry(0.1, 0.02, 8, 20), mat(C.metal, { m: 0.9, r: 0.3 }), 0, 0, 0.08, o); o.add(glow(0xff6a4a, 0.7, 0.5)); o.position.copy(p); L.group.add(o); const k = { o, on: true }; const pop = () => { if (!k.on || !m.canLatch) return; k.on = false; n++; m.progress(); G.audio.play('snap'); at.on = tc.on = false; const v = V((Math.random() - 0.5) * 3, 3, 3); L.tick((dt) => { if (o.position.y < low - 2) return; v.y -= 3 * dt; o.position.addScaledVector(v, dt); o.rotation.x += dt * 6; }); }; const at = { pos: () => o.position.clone(), r: 0.32, hit: pop }; G.ellie.armTargets.push(at); const tc = touch(() => o.position.clone(), 0.3, pop, { label: 'Pull off the latch', far: 5 }); k.at = at; return k; });
  const fix = m.weld(); m.goal('Weld the glowing cracks with the torch', () => m.partTarget() || m.rover.pos.clone(), 'mercury_task'); await m.say('mercury_arrive'); m.tell('mercury_task'); await fix; await m.ready('mercury_rover'); await m.drive(13); m.canLatch = true; m.goal('Pull the three red latches off the satellite', () => ls.find((l) => l.on)?.o.position.clone() || null, 'hint_arm'); m.tell('mercury_goal'); await m.until(() => n >= 3); wing.on = true; m.goal('Take the solar wing', () => m.part.pos, 'hint_generic'); await m.finish('mercury_got');
};
const tower = (m, h, r, color, x, z) => { const L = m.L, y = L.ground0(x, z) - 0.6, o = rockPillar(h, r, color, Math.round(x * 7 + 99)); o.position.set(x, y, z); L.group.add(o); L.platforms.push({ x, z, r: r * 0.92, y: y + h }); L.solid(x, z, r * 1.05, -1e3, y + h - 0.4); return V(x, y + h, z); };
S.venus = async (m) => {
  const [x, z] = WORLDS.venus.goal, top = tower(m, 7.5, 2.1, 0x6b4a2a, x, z); tower(m, 3.4, 1.7, 0x6b4a2a, x + 5.5, z + 3.5); m.shipItem(top.clone().add(V(0, 0.7, 0))); const fix = m.fuseFix(-4.5, -6.5); m.goal('Find the spare fuse and plug it into the rover', () => m.partTarget() || m.rover.pos.clone(), 'hint_generic'); await m.say('venus_arrive'); m.tell('venus_task'); await fix; m.goalXZ = [x + 6, z + 8]; await m.ready('venus_rover'); await m.drive(10); m.goalXZ = null; G.showGrapple = true; m.goal('Aim Ellie\u2019s arm at the top of the rock and hold on', () => m.part.pos, 'hint_arm'); m.tell('venus_goal'); await m.finish('venus_got');
};
S.io = async (m) => {
  const L = m.L, lake = L.w.lake || [-95, -175, 40], a = Math.atan2(-lake[1], -lake[0]), top = tower(m, 2.6, 1.5, 0x3a2a1c, lake[0] + Math.cos(a) * Math.max(lake[2] - 14, 6), lake[1] + Math.sin(a) * Math.max(lake[2] - 14, 6)); L.platforms.pop(); m.shipItem(top.clone().add(V(0, 0.6, 0))).heavy = false; const fix = m.spareWheel(-3.6, -7); m.goal('Find the spare wheel and fit it to the rover', () => m.partTarget() || m.rover.pos.clone(), 'hint_generic'); await m.say('io_arrive'); m.tell('io_task'); await fix;
  m.goalXZ = [lake[0] + Math.cos(a) * (lake[2] + 2), lake[1] + Math.sin(a) * (lake[2] + 2)]; await m.ready('io_rover'); await m.drive(6.5); m.goal('Point at the thruster and let Ellie fetch it', () => m.part.pos, 'hint_arm'); m.tell('io_goal'); await m.finish('io_got');
};
S.europa = async (m) => {
  const g = m.goalAt(), L = m.L; const ic = new THREE.MeshStandardMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.55, roughness: 0.06, flatShading: true }); const fix = m.ice(); m.goal('Punch the ice off the rover', () => m.spotTarget?.() || m.rover.pos.clone(), 'europa_task'); const holder = new THREE.Group(); holder.position.copy(g); L.group.add(holder); const it = m.shipItem(g.clone().add(V(0, 0.95, 0))); it.on = false; L.tick(() => { if (!it.on && !m.smashed) it.obj.position.copy(g).add(V(0, 0.95, 0)); });
  await m.say('europa_arrive'); m.tell('europa_task'); await fix; await m.ready('europa_rover'); const block = m.spots(holder, [V(0, 0.55, 0.5), V(0.55, 0.95, 0), V(-0.55, 0.95, 0), V(0, 1.45, 0), V(0, 0.8, -0.5)], 'punch', () => { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 1), ic); o.rotation.set(Math.random() * 3, Math.random() * 3, 0); o.userData.show = (h) => o.scale.setScalar(0.7 + clamp(h, 0, 1) * 0.35); return o; }); block.catch(() => {}); await m.drive(8); m.goal('Smash the ice block', () => m.spotTarget?.() || g, 'europa_goal'); m.tell('europa_goal'); await block; m.smashed = it.on = true; m.goal('Take the water recycler', () => m.part.pos, 'hint_generic'); await m.finish('europa_got');
};
S.titan = async (m) => {
  const L = m.L, boat = await model('sail'); m.check(); const y = L.waterY ?? 0, far = V(L.def.boat?.[0] ?? 8, y, L.def.boat?.[1] ?? -36), dock = V(L.def.dock?.[0] ?? 3, y, L.def.dock?.[1] ?? -13); const b = new THREE.Group(); b.add(boat); boat.scale.setScalar(1.35); b.position.copy(far); L.group.add(b); const it = m.shipItem(far.clone()); it.on = false; it.heavy = false; let k = 0; L.tick((dt) => { b.position.lerpVectors(far, dock, k); b.position.y = y + Math.sin(G.time * 0.9) * 0.05; b.rotation.y = 0.6 + Math.sin(G.time * 0.3) * 0.15; b.rotation.z = Math.sin(G.time * 0.8) * 0.03; if (!it.on && !m.got) it.obj.position.copy(b.position).add(V(0, 1.35, 1.1)); void dt; });
  const fix = m.battery(5.5, 2.5); m.goal('Bring the power cell to the rover', () => m.partTarget() || m.rover.pos.clone(), 'hint_generic'); await m.say('titan_arrive'); m.tell('titan_task'); await fix; await m.ready('titan_rover'); await m.drive(8); const at = { pos: () => b.position.clone().add(V(0, 1.6, 0)), r: 2.6, far: 60, on: true, hold: (dt) => { k = Math.min(1, k + dt * 0.16); m.progress(); if (Math.random() < 0.12) G.audio.play('click'); G.input.hands.forEach((h) => h.trig && h.buzz(0.25, 20)); } }; G.ellie.armTargets.push(at); m.goal('Aim at the boat, hold on, and reel it in', () => b.position.clone().add(V(0, 1.5, 0)), 'titan_goal'); m.tell('titan_goal'); await m.until(() => k >= 1); at.on = false; it.on = true; it.home = it.obj.position.clone(); G.audio.play('win'); m.goal('Take the antenna off the boat', () => m.part.pos, 'hint_arm'); await m.finish('titan_got');
};
S.pluto = async (m) => {
  const L = m.L, g = m.goalAt(), hide = V(g.x - 7, 0, g.z - 9); hide.y = L.height(hide.x, hide.z); const fix = m.fuseFix(-3.8, -5.5); m.goal('Find the glowing fuse and plug it into the rover', () => m.partTarget() || m.rover.pos.clone(), 'hint_generic'); await m.say('pluto_arrive'); m.tell('pluto_task'); await fix; await m.ready('pluto_rover'); await m.drive(12); let bt = 0, found = false; m.goal('Follow the beeps. Faster means closer', () => hide.clone(), 'pluto_goal'); m.pointT = 0; m.tell('pluto_goal');
  L.tick((dt) => { if (found) return; const d = Math.hypot(G.head.x - hide.x, G.head.z - hide.z); bt -= dt; if (bt <= 0) { bt = clamp(d * 0.075, 0.13, 1.6); G.audio.play('beep'); G.ellie.lamp.material.opacity = 1; } else G.ellie.lamp.material.opacity = 0.35; }); await m.until(() => Math.hypot(G.head.x - hide.x, G.head.z - hide.z) < 3); found = true; m.goal('Dig! Sweep the snow away with your hands', () => m.spotTarget?.() || hide, 'pluto_goal'); const holder = new THREE.Group(); holder.position.copy(hide); L.group.add(holder);
  const it = m.shipItem(hide.clone().add(V(0, 0.2, 0))); it.on = false; const sn = new THREE.MeshStandardMaterial({ color: 0xf1e6da, roughness: 0.95 }); await m.spots(holder, [V(0, 0.28, 0), V(0.4, 0.18, 0.15), V(-0.38, 0.18, 0.1), V(0.1, 0.18, -0.4), V(-0.05, 0.2, 0.42)], 'wipe', () => { const o = new THREE.Mesh(ball(0.42, 14), sn); o.scale.y = 0.62; o.userData.show = (h) => o.scale.set(0.5 + h * 0.5, 0.62 * h, 0.5 + h * 0.5); return o; }); it.on = true; let t = 0; L.tick((dt) => { if (t < 1 && !m.got) { t += dt; it.obj.position.y = hide.y + 0.2 + Math.min(t, 1) * 0.7; } }); m.goal('Take the cryo battery', () => m.part.pos, 'hint_generic'); await m.finish('pluto_got');
};
S.lava = async (m) => {
  const L = m.L, P = L.def.pillars || [[-14, -20, 3.2, 2], [-22, -27, 5, 2], [-31, -34, 7.5, 2.2]]; let top; for (const [x, z, h, r] of P) top = tower(m, h, r, 0x241a18, x, z); m.shipItem(top.clone().add(V(0, 0.7, 0))); const fix = m.weld(); m.goal('Weld the rover\u2019s cracks with the torch', () => m.partTarget() || m.rover.pos.clone(), 'lava_task'); await m.say('lava_arrive'); m.tell('lava_task'); await fix; await m.ready('lava_rover'); await m.drive(5); G.showGrapple = true; m.goal('Swing across the rocks with Ellie\u2019s arm', () => m.part.pos, 'hint_arm'); m.tell('lava_goal'); await m.finish('lava_got');
};
S.veyra = async (m) => {
  const L = m.L, g = m.goalAt(), kit = await loadGLB('assets/models/crystals.glb'); m.check(); const names = ['aqua', 'rose', 'violet', 'jade'], cols = [0x4fe3ff, 0xff7ac0, 0xa884ff, 0x6fffb0], notes = [392, 494, 587, 659]; const Cr = names.map((n, i) => { const src = kit.scene.getObjectByName('crystal_' + n); const a = -0.9 + i * 0.6, x = g.x + Math.sin(a) * 2.6, z = g.z - Math.cos(a) * 2.6 + 1.2, o = new THREE.Mesh(src.geometry, new THREE.MeshStandardMaterial({ color: cols[i], emissive: cols[i], emissiveIntensity: 0.35, roughness: 0.1, flatShading: true })); o.position.set(x, L.height(x, z) - 0.1, z); o.scale.setScalar(1.15); L.group.add(o); const gl = glow(cols[i], 2.1, 0.25); gl.position.set(x, o.position.y + 0.95, z); L.group.add(gl); return { o, gl, f: notes[i], v: 0, i }; }); L.tick((dt) => { for (const c of Cr) { c.v = Math.max(0, c.v - dt * 1.7); c.o.material.emissiveIntensity = 0.3 + c.v * 1.8; c.gl.material.opacity = 0.2 + c.v * 0.7; } });
  const ring = (i) => { Cr[i].v = 1; G.audio.play('note', Cr[i].f); }; let input = null; const press = (i) => { ring(i); m.progress(); G.secretNote?.(i); input?.(i); }; for (const c of Cr) { const p = () => c.o.position.clone().add(V(0, 0.75, 0)); touch(p, 0.42, () => press(c.i), { label: 'Touch the crystal', poke: true, far: 5 }); G.ellie.armTargets.push({ pos: p, r: 0.5, hit: () => press(c.i) }); }
  L.simon = { press, Cr }; if (m.free) return;
  const fix = m.dust(0x6a3cff, true); m.goal('Brush the glowing pollen off the rover', () => m.spotTarget?.() || m.rover.pos.clone(), 'veyra_task'); await m.say('veyra_arrive'); m.tell('veyra_task'); await fix; await m.ready('veyra_rover'); await m.drive(8); m.goal('Listen, then touch the crystals in the same order', () => g.clone().add(V(0, 1, -1)), 'veyra_goal'); await m.say('veyra_goal');
  const song = [0, 2, 3, 1, 2], show = (t) => { m.text = t; G.ui.objective(t); }; for (let len = 3; len <= 5; ) { show('Listen...'); await m.sleep(0.7); for (let i = 0; i < len; i++) { ring(song[i]); G.ellie.pointAt = null; await m.sleep(0.62); } show(`Your turn! ${len} notes`); const got = []; let quiet = 0; input = (i) => { got.push(i); quiet = 0; }; await m.until((dt) => { quiet += dt || 0; return got.length >= len || quiet > 14 || got.some((v, i) => v !== song[i]); }); input = null; await m.sleep(0.6); if (got.length < len && got.every((v, i) => v === song[i])) continue; // no answer for a while: play the song again
    if (got.every((v, i) => v === song[i])) { len++; if (len <= 5) await m.say('veyra_simon_ok'); } else await m.say('veyra_simon_bad'); }
  G.audio.play('win'); const it = m.shipItem(g.clone().add(V(0, 0.2, -0.6))); let t = 0; L.tick((dt) => { if (t < 1 && !m.got) { t += dt * 0.7; it.obj.position.y = g.y + 0.2 + Math.min(t, 1) * 1.05; } }); m.goal('Take the jump crystal', () => m.part.pos, 'hint_generic'); await m.finish('veyra_got');
};

Mission.prototype.pull = function (lv, r = 0.3) { const p = () => lv.userData.arm.localToWorld(V(0, 0.36, 0)); let done = false; const go = () => { if (done) return; done = true; G.audio.play('lever'); this.progress(); }; const t = touch(p, r, go, { label: 'Pull the lever', far: 4 }), at = { pos: p, r: 0.3, hit: go }; G.ellie.armTargets.push(at); let a = 0; return this.until((dt) => { const h = G.input.hands.find((h) => h.active && h.grab && h.pos.distanceTo(p()) < 0.22); if (h) go(); if (!done) return false; a += dt * 3; lv.userData.arm.rotation.x = -0.6 + Math.min(a, 1) * 1.5; if (a >= 1) { untouch(t); at.on = false; return true; } return false; }); };

const pedestal = (m) => { const g = m.goalAt(), p = mesh(cyl(0.3, 0.42, 0.42, 24), mat(C.white, { r: 0.4 }), g.x, g.y + 0.15, g.z, m.L.group); mesh(cyl(0.31, 0.31, 0.05, 24), mat(C.red), 0, 0.12, 0, p); };

// Starts a planet: the story mission the first time, free roaming afterwards.
export async function startWorld(L, story) {
  const W = L.def, m = (L.mission = new Mission(L)); L.platforms ||= []; const r = W.rover; m.rover = L.rover = await Rover.make(r[0], r[1], r[2]); if (!L.alive) return; L.tick((dt) => m.rover.update(dt)); L.openRing = () => { L.ringOpen = true; L.ring.userData.beam.visible = true; L.ring.userData.ring.material.color.set(0x7fe0ff); };
  L.tick(() => { if (!L.ringOpen || G.cut || G.player.seat) return; if (Math.hypot(G.head.x - L.ring.position.x, G.head.z - L.ring.position.z) < 1.45 && G.player.feet.y < L.ring.position.y + 2) { L.ringOpen = false; G.game.launch(); } });
  if (story) m.run(S[L.id]); else { m.free = true; m.rover.ready = true; L.openRing(); m.text = 'Explore! Step into the launch ring to go back to the ship'; if (L.id === 'veyra') m.run(S.veyra); m.tell('free_world'); G.ui.objective(m.text); }
}
export const nextWorld = () => ORDER[G.save.stage];
export { SYSTEMS, makeSign, box };
