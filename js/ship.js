import * as THREE from 'three';
import { G, V, C, clamp, damp, lerp, mesh, mat, box, cyl, ball, glow, makeSign, store, rng, wait, canvasTex } from './util.js';
import { loadGLB, loadTex, planetTex } from './assets.js';
import { Level, hologram, launchRing } from './world.js';
import { makeSky, envFrom, BLUE_GLSL } from './sky.js';
import { Mission } from './missions.js';
import { Item, Socket, touch, untouch } from './items.js';
import { shipPart, lever } from './parts.js';
import { repair } from './repairs.js';
import { planet, icon } from './planets.js';
import { ORDER, SYSTEMS, WORLDS, PLACES, allPlaces, DUCKS } from './data.js';
import { makeDuck } from './ellie.js';

const R = 6.2, SEAT = { jump: 0, reactor: 1, solar: 2, thruster: 3, comms: 4, cryo: 5, plasma: 7, gyro: 8, water: 9, shield: 10, nav: 11 };
const at = (k, r, y = 0) => { const a = (k * Math.PI) / 6; return V(Math.sin(a) * r, y, -Math.cos(a) * r); };
const FADE = V();

// The Wayfarer's bridge. Two light bakes (wrecked and repaired) are blended section by section as systems come back.
export class Ship extends Level {
  constructor() { super('ship'); this.limit = 60; this.gravity = 5; this.jumpHeight = 0.6; this.noGrapple = true; this.spawn = { p: V(0, 0, 3.9), yaw: 0 }; this.exposure = 1; this.lit = new Array(12).fill(0); this.goalLit = new Array(12).fill(0); this.ringSpin = 0; }
  bound(p) { const r = Math.hypot(p.x, p.z), m = 5.12; if (r > m) { p.x *= m / r; p.z *= m / r; } return p; }
  group12(k) { const g = new THREE.Group(); g.rotation.y = (-k * Math.PI) / 6; this.group.add(g); return g; }
  async load() {
    const d = 'assets/ship/', [glb, ruin, fixed, sky] = await Promise.all([loadGLB(d + 'room.glb'), loadTex(d + 'ruin.webp'), loadTex(d + 'lit.webp'), loadTex('assets/worlds/deep/sky.webp', { mips: false })]); if (!this.alive) return;
    ruin.flipY = fixed.flipY = false; ruin.needsUpdate = fixed.needsUpdate = true; const room = glb.scene.getObjectByProperty('isMesh', true);
    this.mat = new THREE.ShaderMaterial({ toneMapped: false, uniforms: { a: { value: ruin }, b: { value: fixed }, lit: { value: this.lit }, avg: { value: 0 }, uBlue: G.blue, t: { value: 0 }, flash: { value: 0 } }, vertexShader: 'varying vec2 vU;varying vec3 vP;void main(){vU=uv;vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform sampler2D a,b;uniform float lit[12];uniform float avg,uBlue,t,flash;varying vec2 vU;varying vec3 vP;
        float L(int i){for(int k=0;k<12;k++)if(k==i)return lit[k];return 0.;}
        void main(){float an=mod(atan(vP.x,-vP.z)/.5235988+12.,12.);float f=fract(an);int i=int(floor(an));int j=i+1;if(j>11)j=0;float w=mix(L(i),L(j),smoothstep(.3,.7,f));w=mix(avg,w,smoothstep(1.2,4.4,length(vP.xz)));w=max(w,uBlue*.6);w=clamp(w+flash,0.,1.);
        vec3 r=texture2D(a,vU).rgb,g=texture2D(b,vU).rgb;r*=.9+.1*sin(t*7.)*step(.5,fract(t*.37));vec3 c=mix(r*1.25+vec3(.002,.003,.006),g,w);c=mix(c,c*vec3(.96,1.,1.05)+.015,uBlue);gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
        }` });
    room.material = this.mat; room.removeFromParent(); this.group.add(room); this.solid(0, 0, 0.98); this.sky = makeSky(sky, V(0.5, 0.55, 0.6)); this.group.add(this.sky); this.env = envFrom(sky);
    this.sunColor = new THREE.Color(0xfff1dc); this.sunPower = 1.5; this.skyColor = new THREE.Color(0x9fb8dd); this.hemiPower = 1.2; this.sun = new THREE.DirectionalLight(this.sunColor, 1.5); this.sun.position.set(0.5, 4, 1); this.hemi = new THREE.HemisphereLight(this.skyColor, 0x4a4038, 1); this.group.add(this.sun, this.sun.target, this.hemi);
    this.consoles(); this.table(); this.garden(); this.shelf(); this.stage0 = G.save.stage; for (let i = 0; i < ORDER.length; i++) if (i < G.save.stage) this.fixed(WORLDS[ORDER[i]].part, true); this.lit[6] = this.goalLit[6] = G.save.stage ? 0.75 : 0.35; this.outside(); this.applyBlue(); G.scene.add(this.group); this.tick((dt) => this.live(dt));
  }
  applyBlue() { super.applyBlue(); if (this.out) this.out.visible = !G.save.settings.blue; }
  live(dt) {
    let s = 0; for (let i = 0; i < 12; i++) { this.lit[i] = damp(this.lit[i], this.goalLit[i], 1.8, dt); s += this.lit[i]; } const u = this.mat.uniforms; u.avg.value = s / 12; u.t.value = G.time; u.flash.value = Math.max(0, u.flash.value - dt * 0.7); const b = G.blue.value, l = Math.max(u.avg.value, b * 0.6); this.sun.intensity = 0.35 + l * 1.7; this.hemi.intensity = 0.55 + l * 1.4;
    this.out?.userData.spin?.(dt); for (const p of this.parts || []) p.userData.anim?.(); if (this.scr) this.scr.material.opacity = 0.75 + Math.sin(G.time * 3) * 0.05;
  }
  // what floats outside the big windows: the world you visited last
  outside() { if (this.out) this.out.removeFromParent(); const id = ORDER[Math.max(0, Math.min(G.save.stage - (G.save.carry ? 0 : 1), 10))] || 'moon', w = G.save.lastWorld || id; this.out = planet(PLACES[w] ? 'earth' : w, 46, { seg: 64, spin: 0.01 }); this.out.position.set(24, 9, -150); this.group.add(this.out); this.out.visible = !G.save.settings.blue; }

  consoles() {
    this.cup = {}; this.names = {}; this.parts = []; const tex = screenTex(), geo = new THREE.PlaneGeometry(0.4, 0.26), im = (this.scr = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }), 22)); const o = new THREE.Object3D(); let n = 0; this.scrOf = {};
    for (const [id, k] of Object.entries(SEAT)) {
      const g = this.group12(k); g.updateMatrixWorld(true); this.cup[id] = g; const s = makeSign(SYSTEMS[id].name, { w: 1.15, h: 0.17, px: 700, size: 60, edge: null, bg: 'rgba(6,12,18,.85)', fg: '#8b98a4' }); s.position.set(0, 2.98, -R + 0.1); g.add(s); this.names[id] = s; this.scrOf[id] = [];
      for (const x of [-1, 1]) { o.position.set(x * 0.62, 0.962, -(R - 0.32)); o.rotation.set(-Math.PI / 2 + 0.45, 0, 0); o.updateMatrix(); im.setMatrixAt(n, g.matrixWorld.clone().multiply(o.matrix)); im.setColorAt(n, new THREE.Color(0x05080a)); this.scrOf[id].push(n++); }
      const h = glow(0xff4a2a, 0.35, 0.35); h.position.set(0, 0.97, -(R - 0.46)); g.add(h); g.userData.h = h; const lv = lever(); lv.position.set(0.33, 0.87, -(R - 0.55)); lv.scale.setScalar(0.62); g.add(lv); g.userData.lv = lv;
    } im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; this.group.add(im);
    // the big jump lever between the pilot seats
    const st = new THREE.Group(); st.position.set(0, 0, -4.1); mesh(cyl(0.12, 0.2, 0.8, 24), mat(C.white, { r: 0.4 }), 0, 0.4, 0, st); mesh(cyl(0.17, 0.17, 0.06, 24), mat(C.red), 0, 0.8, 0, st); const b = (this.big = lever()); b.scale.setScalar(1.35); b.position.y = 0.83; st.add(b); this.group.add(st); this.solid(0, -4.1, 0.24); for (const s of [-0.55, 0.55]) { const p = at(s, 3.45); this.solid(p.x, p.z, 0.34); }
    // Blue Sky switch by the door
    const w = this.group12(6), sw = lever(0x4fa8ff); sw.position.set(-0.98, 1.22, -(R - 0.2)); sw.scale.setScalar(0.7); w.add(sw); const l = makeSign('Blue Sky mode', { w: 0.42, h: 0.1, px: 1400, size: 62, edge: null }); l.position.set(-0.98, 1.02, -(R - 0.16)); l.rotation.y = 0; w.add(l); touch(() => sw.localToWorld(V(0, 0.25, 0)), 0.2, () => G.game.setBlue(!G.save.settings.blue), { label: 'Switch Blue Sky mode', far: 5 }); this.tick((dt) => { sw.userData.arm.rotation.x = damp(sw.userData.arm.rotation.x, G.save.settings.blue ? 0.7 : -0.7, 8, dt); });
    // a red button that says not to press it
    const rb = this.group12(5), bt = mesh(cyl(0.06, 0.065, 0.05, 24), mat(C.red, { e: 0.25 }), -0.36, 0.9, -(R - 0.58), rb), nl = makeSign('Do not press', { w: 0.22, h: 0.055, px: 2000, size: 60, edge: null }); nl.position.set(-0.36, 0.885, -(R - 0.68)); nl.rotation.x = -1.1; rb.add(nl); touch(() => bt.getWorldPosition(V()), 0.13, () => { bt.position.y = 0.88; setTimeout(() => { bt.position.y = 0.9; }, 300); this.party(14); G.audio.say('arm_whee', { chatter: true }); }, { label: 'Do not press', far: 4 });
    // the radio, once comms are back
    const rd = this.group12(4); touch(() => rd.localToWorld(V(-0.62, 0.98, -(R - 0.34))), 0.2, () => { if (!this.done?.has('comms')) return; const M = ['ship', 'calm', 'warm', 'ice', 'wonder', 'party']; this.st = ((this.st || 0) + 1) % M.length; G.audio.playMusic(M[this.st]); G.audio.play('click'); }, { label: 'Change the music', far: 4 });
  }
  // light a system up. quiet = already repaired in an earlier visit
  fixed(id, quiet) {
    (this.done ||= new Set()).add(id); const g = this.cup[id], k = SEAT[id], c = new THREE.Color(SYSTEMS[id].color); this.goalLit[k] = 1; if (quiet) { this.lit[k] = 1; const p = shipPart(id); p.position.set(0, 1.22, -(R - 0.46)); p.scale.setScalar(0.8); g.add(p); this.parts.push(p); g.userData.lv.userData.arm.rotation.x = 0.9; }
    g.userData.h.material.color.copy(c); g.userData.h.scale.setScalar(0.8); this.names[id].material.color.set(0xffffff); const s = makeSign(SYSTEMS[id].name + '  \u2713', { w: 1.15, h: 0.17, px: 700, size: 60, edge: '#4ff2e6', bg: 'rgba(6,30,34,.9)' }); s.position.copy(this.names[id].position); this.names[id].removeFromParent(); g.add(s); this.names[id] = s; for (const n of this.scrOf[id]) this.scr.setColorAt(n, c.clone().lerp(new THREE.Color(0xffffff), 0.35)); this.scr.instanceColor.needsUpdate = true; if (id === 'water') this.grow = quiet ? 1 : 0.02;
  }
  garden() { const g = (this.plants = new THREE.Group()), r = rng(8), lf = new THREE.SphereGeometry(0.05, 8, 6), gr = [mat(0x4fae4a, { r: 0.8 }), mat(0x7cc75a, { r: 0.8 }), mat(0x2f8a4a, { r: 0.8 })], fl = [mat(0xffd24a, { e: 0.2 }), mat(0xff7aa8, { e: 0.2 }), mat(0xffffff, { e: 0.2 })]; for (const m of [8.5, 9.5]) { const w = new THREE.Group(); w.rotation.y = (-m * Math.PI) / 6; g.add(w); for (let i = 0; i < 9; i++) { const p = new THREE.Group(); p.position.set(-0.34 + i * 0.085, 0.45, -(R - 0.62) + (r() - 0.5) * 0.18); const h = 0.18 + r() * 0.34; mesh(cyl(0.006, 0.009, h, 6), gr[2], 0, h / 2, 0, p); for (let j = 0; j < 5; j++) { const q = mesh(lf, gr[j % 3], 0, 0, 0, p), a = r() * 6.3; q.scale.set(1.1, 0.25, 0.55); q.position.set(Math.cos(a) * 0.05, h * (0.35 + j * 0.13), Math.sin(a) * 0.05); q.rotation.set(0, -a, 0.5); } if (i % 2) mesh(ball(0.028, 10), fl[i % 3], 0, h + 0.02, 0, p); p.userData.k = 0.8 + r() * 0.4; w.add(p); } } this.group.add(g); this.grow = 0; this.tick((dt) => { if (this.grow > 0) this.grow = Math.min(1, this.grow + dt * 0.25); const s = 0.06 + this.grow * 0.94; g.children.forEach((w) => w.children.forEach((p, i) => { p.scale.setScalar(s * p.userData.k); p.rotation.z = Math.sin(G.time * 1.2 + i) * 0.05 * s; })); }); }
  shelf() { const g = this.group12(6); this.duckSpots = []; for (const s of [-1, 1]) for (const y of [1.14, 1.54]) for (let i = 0; i < 4; i++) this.duckSpots.push([s * 1.24 - 0.225 + i * 0.15, y]); DUCKS.forEach((d, i) => { if (!G.save.ducks[d]) return; const k = makeDuck(0.6), [x, y] = this.duckSpots[i]; k.position.set(x, y, -(R - 0.16)); k.rotation.y = Math.PI; g.add(k); }); const n = Object.keys(G.save.ducks).length, l = makeSign(`Ducks ${n} / ${DUCKS.length}`, { w: 0.5, h: 0.11, px: 1200, size: 60, edge: null }); l.position.set(1.24, 1.86, -(R - 0.14)); g.add(l); this.duckSign = l; }

  // ---------- the star table ----------
  table() { const t = (this.tab = new THREE.Group()); t.position.y = 0.9; this.group.add(t); this.holo = new THREE.Mesh(new THREE.ConeGeometry(0.84, 0.75, 40, 1, true).rotateX(Math.PI).translate(0, 0.4, 0), new THREE.MeshBasicMaterial({ color: 0x3fc8ff, transparent: true, opacity: 0.07, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); t.add(this.holo); this.info = makeSign(' ', { w: 0.92, h: 0.24, px: 800, size: 46 }); this.info.position.y = 1.32; t.add(this.info); this.go = makeSign('GO', { w: 0.3, h: 0.13, px: 1200, size: 92, bg: '#c4161c', edge: '#ffffff' }); t.add(this.go); this.tab.visible = false; this.dots = []; }
  openTable() {
    this.closeTable(); this.tab.visible = true; const S = G.save, ids = S.free ? [...ORDER, ...Object.keys(PLACES)] : ORDER.slice(0, S.stage + 1); this.tt = [];
    ids.forEach((id, i) => { const n = ids.length, a = n === 1 ? Math.PI : (i / n) * Math.PI * 2 + Math.PI, r = 0.78, g = icon(id, n > 12 ? 0.062 : 0.075); g.position.set(Math.sin(a) * r, 0.3, -Math.cos(a) * r); this.tab.add(g); const l = makeSign(allPlaces[id].name, { w: 0.24, h: 0.055, px: 1600, size: 50, edge: null, bg: 'rgba(5,14,22,.6)' }); l.position.set(g.position.x, 0.17, g.position.z); this.tab.add(l); const d = { id, g, l, next: !S.free && i === S.stage }; this.dots.push(d); this.tt.push(touch(() => g.getWorldPosition(V()), 0.12, () => { this.sel === id ? this.leave(id) : this.pick(id); }, { label: allPlaces[id].name, far: 4, poke: false })); });
    this.tt.push(touch(() => this.go.getWorldPosition(V()), 0.16, () => this.sel && this.leave(this.sel), { label: 'Fly there', far: 4 })); this.pick(S.free ? 'deep' : ORDER[S.stage]); if (!this.ticking) { this.ticking = true; this.tick((dt) => { if (!this.tab.visible) return; const h = G.head; this.info.lookAt(h.x, this.info.getWorldPosition(FADE).y, h.z); for (const d of this.dots) { d.g.userData.spin?.(dt); d.l.lookAt(h); const s = this.sel === d.id ? 1.35 + Math.sin(G.time * 4) * 0.08 : 1; d.g.scale.setScalar(damp(d.g.scale.x, s, 8, dt)); } if (this.bigP) { this.bigP.userData.spin?.(dt * 4); this.bigP.position.y = 0.74 + Math.sin(G.time) * 0.015; } const a = Math.atan2(h.x, h.z), ry = 0.97; this.go.position.set(Math.sin(a) * ry, 0.08, Math.cos(a) * ry); this.go.rotation.set(-0.5, a, 0, 'YXZ'); }); }
  }
  pick(id) { this.sel = id; this.bigP?.removeFromParent(); this.bigP = icon(id, 0.24); this.bigP.position.y = 0.74; this.tab.add(this.bigP); this.info.set(allPlaces[id].name + '\n' + allPlaces[id].blurb); }
  closeTable() { this.tab.visible = false; for (const t of this.tt || []) untouch(t); for (const d of this.dots) { d.g.removeFromParent(); d.l.removeFromParent(); } this.dots = []; this.bigP?.removeFromParent(); this.bigP = null; this.sel = null; }
  leave(id) { if (this.left) return; this.left = true; G.audio.play('power'); G.game.travel(id); }
  tablePos() { return V(0, 1.35, 0); }

  // ---------- what happens aboard ----------
  begin() { const m = (this.mission = new Mission(this)); m.run((q) => this.story(q)); }
  async story(m) {
    const S = G.save, first = !S.seenShip; S.seenShip = true; store(); G.ellie.become('bot'); let p, it; const id = S.carry && WORLDS[S.carry].part;
    if (id) { p = shipPart(id); p.position.set(0, 1.28, 0.72); this.group.add(p); this.tick(() => p.userData.anim()); it = new Item(p, { r: 0.24, tag: 'sys', float: true, spin: 0.6, onGrab: () => m.progress() }); m.mark(it, SYSTEMS[id].color); }
    await m.sleep(0.6); if (first) { await m.say('ship_first'); await m.say('ship_first2'); }
    if (id) {
      const g = this.cup[id], gh = shipPart(id); gh.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ color: 0x49ffd8, transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false }); if (o.isSprite) o.visible = false; }); let on = false; const s = new Socket('sys', g, V(0, 1.22, -(R - 0.46)), { r: 0.5, scale: 0.8, ghost: gh, onSnap: () => { on = true; } }); m.goal(`Put the ${SYSTEMS[id].name} in the glowing socket`, () => (it.held ? s.world() : it.pos), 'ship_install', true); m.beamY = 0; if (first || S.stage < 3) m.tell('ship_install'); await m.until(() => on); m.showBeam = false; await repair(m, g, id, -4.72); await m.say('fix_ok_' + (1 + (S.stage % 4)));
      m.goal('Pull the red breaker', () => g.userData.lv.localToWorld(V(0, 0.4, 0)), 'ship_install'); await m.pull(g.userData.lv, 0.24); this.parts.push(p); this.mat.uniforms.flash.value = 0.55; G.audio.play('power'); G.input.hands.forEach((h) => h.buzz(1, 400)); this.fixed(id); S.lastWorld = S.carry; S.carry = null; S.stage = Math.min(11, S.stage + 1); store(); this.goalLit[6] = 0.8; G.ellie.happy = 4; m.goal('', null); await m.say('ship_' + id);
    }
    if (S.stage < 11 && !S.free) { this.openTable(); const n = allPlaces[ORDER[S.stage]].name; m.goal(`Touch ${n} on the star table`, () => this.tablePos(), 'ship_table'); if (!first || !id) m.tell('ship_table'); else m.tell('ship_table'); await m.until(() => false); }
    if (!S.free) await this.jump(m); this.goalLit.fill(1); this.openTable(); m.goal('Explore! Pick any place on the star table', () => this.tablePos(), 'ship_table'); if (S.freeSaid) return; S.freeSaid = true; store(); m.tell('free_1');
  }
  // The big finish: switch every system on, pull the lever, and keep the ship together on the way.
  async jump(m) {
    this.goalLit.fill(1); await m.say('launch_ready'); let t = 0; const clock = this.tick((dt) => { t += dt; }); const call = async (id, n, all, alarm) => { const g = this.cup[id], lv = g.userData.lv, h = g.userData.h; lv.userData.arm.rotation.x = -0.6; const f = this.tick(() => { h.scale.setScalar(1.6 + Math.sin(G.time * 8) * 0.7); h.material.opacity = 0.8; h.material.color.setHex(alarm ? 0xff2a1a : 0xffc23a); }); m.goal(alarm ? `Quick! Restart the ${SYSTEMS[id].name}` : `Launch check ${n} of ${all}: ${SYSTEMS[id].name}`, () => lv.localToWorld(V(0, 0.4, 0)), 'launch_hint'); m.tell('call_' + id, { now: true }); await m.pull(lv, 0.24); this.ticks.splice(this.ticks.indexOf(f), 1); h.scale.setScalar(0.8); h.material.opacity = 0.35; h.material.color.set(SYSTEMS[id].color); this.goalLit[SEAT[id]] = 1; G.audio.play('note', 330 * 2 ** (n / 12)); G.audio.play('power'); this.mat.uniforms.flash.value = 0.25; G.input.hands.forEach((q) => q.buzz(0.8, 200)); };
    const list = ['reactor', 'comms', 'shield', 'solar', 'water', 'gyro', 'nav', 'cryo', 'plasma', 'thruster']; for (let i = 0; i < list.length; i++) await call(list[i], i + 1, list.length); this.ticks.splice(this.ticks.indexOf(clock), 1); G.ui.toast(`Launch check done in ${Math.round(t)} seconds!`);
    await m.say('launch_go'); this.big.userData.arm.rotation.x = -0.6; m.goal('Pull the big lever', () => this.big.localToWorld(V(0, 0.5, 0)), 'ship_jump', false); await m.pull(this.big, 0.34); m.goal('Hold on!', null); G.audio.play('warp'); m.tell('jump_1', { now: true }); await m.sleep(3.4);
    const w = warp(), u = w.material.uniforms; this.group.add(w); let to = 1; const f = this.tick((dt) => { u.k.value = damp(u.k.value, to, 1.3, dt); u.t.value += dt * (0.15 + u.k.value * 0.6); w.position.copy(G.head); }); G.audio.play('launch'); await m.sleep(3); this.out.visible = false; await m.sleep(3.5);
    // half way there, three systems trip
    to = 0.3; for (const id of ['shield', 'thruster', 'plasma']) this.goalLit[SEAT[id]] = 0; let al = 0; const a = this.tick((dt) => { al -= dt; if (al <= 0) { al = 1.4; G.audio.play('bad'); G.audio.play('rumble'); G.input.hands.forEach((q) => q.buzz(0.4, 150)); } }); await m.say('launch_alarm', { now: true }); await call('shield', 1, 3, true); await call('thruster', 2, 3, true); await call('plasma', 3, 3, true); this.ticks.splice(this.ticks.indexOf(a), 1); to = 1; m.goal('Hold on!', null); G.audio.play('warp'); await m.say('launch_saved'); await m.sleep(3);
    to = 0; await m.sleep(2.2); w.removeFromParent(); this.ticks.splice(this.ticks.indexOf(f), 1); G.save.free = true; G.save.lastWorld = 'thalassa'; store(); this.outside(); this.mat.uniforms.flash.value = 0.8; G.audio.play('win'); this.party(26); await m.say('jump_2'); await m.say('jump_3'); await m.sleep(1);
  }
  party(s) {
    if (this.partyOn) return; this.partyOn = true; G.ellie.dance = true; G.audio.playMusic('party'); const n = 240, g = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.035, 0.05), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), n), P = [], o = new THREE.Object3D(); for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, r = Math.sqrt(Math.random()) * 5; P.push([Math.cos(a) * r, 3 + Math.random() * 3.5, Math.sin(a) * r, Math.random() * 6, 0.35 + Math.random() * 0.4]); g.setColorAt(i, new THREE.Color().setHSL(Math.random(), 0.85, 0.6)); } this.group.add(g); let t = 0;
    const f = this.tick((dt) => { t += dt; P.forEach((p, i) => { p[1] -= p[4] * dt; if (p[1] < 0.02) { if (t < s - 4) p[1] = 3.4; else p[1] = 0.02; } o.position.set(p[0] + Math.sin(G.time + p[3]) * 0.1, p[1], p[2]); o.rotation.set(G.time * 2 + p[3], p[3], G.time + p[3]); o.updateMatrix(); g.setMatrixAt(i, o.matrix); }); g.instanceMatrix.needsUpdate = true; if (t > s) { this.ticks.splice(this.ticks.indexOf(f), 1); g.removeFromParent(); G.ellie.dance = false; this.partyOn = false; G.audio.playMusic('ship'); } });
  }
  dispose() { G.ellie.dance = false; super.dispose(); }
}

const screenTex = () => canvasTex(256, 168, (x, w, h) => { const r = rng(3); x.fillStyle = '#0b2430'; x.fillRect(0, 0, w, h); x.strokeStyle = x.fillStyle = '#fff'; x.lineWidth = 3; x.strokeRect(5, 5, w - 10, h - 10); for (let i = 0; i < 9; i++) { const v = 20 + r() * 60; x.globalAlpha = 0.85; x.fillRect(18 + i * 13, h - 16 - v, 8, v); } x.beginPath(); for (let i = 0; i < 28; i++) { const y = 46 + Math.sin(i * 0.7) * 16 + r() * 8; i ? x.lineTo(18 + i * 8, y) : x.moveTo(18, y); } x.stroke(); for (let i = 0; i < 6; i++) { x.globalAlpha = 0.6; x.fillRect(150, 86 + i * 11, 30 + r() * 55, 4); } });

// Star streaks (soft white cloud streaks in Blue Sky mode)
export function warp() {
  return new THREE.Mesh(new THREE.CylinderGeometry(24, 24, 400, 40, 1, true).rotateX(Math.PI / 2), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, toneMapped: false, uniforms: { k: { value: 0 }, uBlue: G.blue, t: { value: 0 } }, vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float k,uBlue,t;varying vec3 vP;${BLUE_GLSL}
      void main(){float a=atan(vP.y,vP.x)*3.2,s=0.;for(int i=0;i<3;i++){float f=float(i);vec2 q=vec2(a*(6.+f*5.),vP.z*.012+t*(1.6+f));vec2 c=floor(q);float h=h21(c+f*31.);s+=step(.80,h)*smoothstep(.5,.05,abs(fract(q.x)-.5))*smoothstep(0.,.4,fract(q.y))*smoothstep(1.,.5,fract(q.y));}
      vec3 n=mix(vec3(.5,.75,1.),vec3(1.),.4)*s,b=mix(vec3(.16,.42,.80),vec3(.9,.96,1.),clamp(s*.55,0.,1.));float al=mix(k*clamp(s+.35,0.,1.),k,uBlue);gl_FragColor=vec4(mix(n+vec3(.01,.02,.05),b*b,uBlue),al);
      #include <colorspace_fragment>
      }` }));
}
// A calm little platform to stand on while the next place loads.
export class Transit extends Level {
  constructor(name) { super('transit'); this.noGrapple = true; const w = (this.w = warp()); w.material.uniforms.k.value = 1; w.renderOrder = -9; this.group.add(w); const r = launchRing(); this.group.add(r); r.userData.ring.material.color.set(0x7fe0ff); const rail = mesh(new THREE.TorusGeometry(1.62, 0.03, 8, 60).rotateX(Math.PI / 2), mat(C.white, { r: 0.4 }), 0, 1.0, 0, this.group); void rail; for (let i = 0; i < 10; i++) mesh(cyl(0.018, 0.018, 0.95, 8), mat(C.red), Math.cos(i * 0.628) * 1.62, 0.53, Math.sin(i * 0.628) * 1.62, this.group); this.sign = makeSign(name, { w: 1.5, h: 0.32, px: 560, size: 66 }); this.sign.position.set(0, 1.75, -2.6); this.group.add(this.sign); this.group.add(new THREE.HemisphereLight(0xcfe4ff, 0x8090a0, 2.4)); this.exposure = 1; this.tick((dt) => { w.material.uniforms.t.value += dt * 0.5; w.position.copy(G.head); }); G.scene.add(this.group); }
  bound(p) { const r = Math.hypot(p.x, p.z); if (r > 1.25) { p.x *= 1.25 / r; p.z *= 1.25 / r; } return p; }
}
void lerp; void box; void hologram; void wait; void planetTex;
