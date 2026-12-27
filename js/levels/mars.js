import * as THREE from 'three';
import { G, V, C, clamp, damp, lerp, mesh, mat, box, cyl, ball, glow, rng } from '../util.js';
import { BLUE_GLSL } from '../sky.js';
import { post, put, me, flatDist, lit, how } from '../kit.js';
import { Item, Socket } from '../items.js';

// Mars: storm chaser. Raise the weather masts, chase dust tornadoes in the rover, then drive into the eye of the big storm.
function tornado(L, h = 26, r = 3.6) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, uniforms: { t: { value: 0 }, k: { value: 1 }, uBlue: G.blue }, vertexShader: 'uniform float t;varying vec2 vU;varying vec3 vN,vV;void main(){vU=uv;vec3 p=position;float y=uv.y;p.x+=sin(t*1.7+y*5.)*y*1.5;p.z+=cos(t*1.3+y*4.)*y*1.3;vec4 w=modelMatrix*vec4(p,1.);vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `uniform float t,k,uBlue;varying vec2 vU;varying vec3 vN,vV;${BLUE_GLSL}void main(){float n=fbm(vec2(vU.x*9.-t*1.5+vU.y*5.,vU.y*6.-t*.5));float e=pow(abs(dot(normalize(vN),normalize(vV))),.8);float a=smoothstep(.18,.62,n)*e*smoothstep(0.,.06,vU.y)*pow(1.-vU.y,.6)*k*.8;vec3 c=mix(vec3(.42,.17,.07),vec3(.86,.48,.26),n);c=mix(c,mix(vec3(.45,.68,.95),vec3(.95,.98,1.),n),uBlue);gl_FragColor=vec4(c,a);
      #include <colorspace_fragment>
      }` });
  const g = new THREE.Group(); for (const [a, b] of [[1, 0.3], [0.62, 0.2]]) { const q = new THREE.CylinderGeometry(r * a, r * b * 0.6, h, 26, 14, true).translate(0, h / 2, 0); g.add(new THREE.Mesh(q, m)); } g.children[1].rotation.y = 2; g.frustumCulled = false; g.traverse((o) => { o.frustumCulled = false; }); L.group.add(g); L.tick(() => { m.uniforms.t.value = G.time * 1.6 + g.id; }); g.userData.k = m.uniforms.k; return g;
}
// The six chips of the navigation computer, each its own colour
const COL = [0xff6a5a, 0xffc23a, 0x6fe07a, 0x4ff2e6, 0x6fa8ff, 0xc88cff];
const chip = (i) => { const g = new THREE.Group(); mesh(box(0.2, 0.05, 0.26), mat(C.dark, { m: 0.4 }), 0, 0, 0, g); mesh(box(0.15, 0.02, 0.2), lit(COL[i]), 0, 0.032, 0, g); for (let k = 0; k < 5; k++) mesh(box(0.02, 0.02, 0.05), mat(C.gold, { m: 0.9, r: 0.3 }), -0.08 + k * 0.04, 0, 0.15, g); const h = glow(COL[i], 1, 0.4); g.add(h); return g; };

// The big storm: dusty air all around you. k is how thick it is.
function storm(L) {
  const S = { k: 0 }, m = new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, toneMapped: false, uniforms: { t: { value: 0 }, k: { value: 0 }, f: { value: 1 }, uBlue: G.blue }, vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform float t,k,f,uBlue;varying vec3 vP;${BLUE_GLSL}void main(){vec3 d=normalize(vP);float n=fbm(vec2(atan(d.x,-d.z)*5.+t*1.2,d.y*7.+t*.15))*.6+.5*fbm(vec2(atan(d.x,-d.z)*2.-t*.7,d.y*3.));vec3 c=mix(vec3(.30,.12,.05),vec3(.74,.40,.21),n);c=mix(c,mix(vec3(.36,.60,.90),vec3(.86,.94,1.),n),uBlue);gl_FragColor=vec4(c,k*f*(.62+n*.4)*smoothstep(1.1,.45,d.y));
      #include <colorspace_fragment>
      }` }); const g = new THREE.Group(); [[34, 1], [15, 0.55]].forEach(([r, f], i) => { const q = m.clone(); q.uniforms.uBlue = G.blue; q.uniforms.f.value = f; const o = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 18), q); o.renderOrder = 20 + i; o.frustumCulled = false; g.add(o); }); g.visible = false; L.group.add(g); L.tick(() => { g.visible = S.k > 0.01; if (!g.visible) return; g.position.copy(G.head); g.children.forEach((o, i) => { o.material.uniforms.k.value = S.k; o.material.uniforms.t.value = G.time * (i ? 1.4 : 0.8); }); }); return S;
}

async function masts(m) {
  const L = m.L, at = [[58, -52], [-66, -74], [-30, 78]].map(([x, z]) => L.flat(x, z, 3, 20)), P = at.map((p, i) => post(L, p, { h: 8, title: ['North mast', 'West mast', 'South mast'][i], color: 0xffc23a, yaw: Math.atan2(-p.x, -p.z) })); const lv = (p) => p.lever.userData.arm.localToWorld(V(0, 0.36, 0));
  for (const p of P) { const w = mesh(new THREE.TorusGeometry(0.5, 0.05, 8, 24), mat(C.red), 0, 8.9, 0, p.g), a = [0, 1, 2].map((i) => { const c = mesh(ball(0.16, 12), mat(C.white), Math.cos(i * 2.09) * 0.7, 8.9, Math.sin(i * 2.09) * 0.7, p.g); return c; }); w.rotation.x = Math.PI / 2; L.tick(() => { const s = p.on ? 4 : 0.6; a.forEach((c, i) => { const q = G.time * s + i * 2.09; c.position.set(Math.cos(q) * 0.7, 8.9, Math.sin(q) * 0.7); }); }); }
  await m.say('mars_arrive'); m.tell('mars_masts');
  for (let i = 0; i < 3; i++) {
    const p = P[i]; await m.travel(p.p, `Switch on the weather masts: ${i} of 3`, 'mars_masts', 9);
    if (i === 1) { const h = new THREE.Group(); h.position.copy(p.p); h.rotation.y = p.g.rotation.y; L.group.add(h); m.goal('Wipe the sand off the mast', () => m.spotTarget?.() || p.p, 'mars_wipe'); m.tell('mars_wipe'); const sn = new THREE.MeshStandardMaterial({ color: 0xa9502a, roughness: 1 }); await m.spots(h, [V(0, 1.4, 0.42), V(0.3, 1.05, 0.45), V(-0.3, 1.05, 0.45), V(0.1, 0.7, 0.5)], 'wipe', () => { const o = new THREE.Mesh(ball(0.36, 12), sn); o.scale.y = 0.7; o.userData.show = (k) => o.scale.set(0.5 + k * 0.5, 0.7 * k, 0.5 + k * 0.5); return o; }); }
    m.goal(`Pull the lever on the ${['north', 'west', 'south'][i]} mast`, () => lv(p), 'hint_generic'); await m.pull(p.lever, 0.4); p.light(); if (i < 2) m.tell('mars_mast_' + (i + 1));
  }
  await m.say('mars_masts_ok');
}

async function chase(m) {
  const L = m.L; let got = 0; const T = [], r = rng(21); m.tell('mars_chase'); m.chips = 0;
  const spawn = (i, kind) => {
    const a = r() * 6.28, h = me(), p = V(h.x + Math.cos(a) * 75, 0, h.z + Math.sin(a) * 75); if (Math.hypot(p.x, p.z) > 230) p.multiplyScalar(0.5); const g = tornado(L, 24 + kind * 3, 3.2 + kind * 0.3), c = chip(i); c.scale.setScalar(2.2); L.group.add(c); const t = { i, g, c, p, a: a + 2, run: 0, tired: 0, on: true, spd: [5.5, 7.5, 9][kind], zig: kind }; T.push(t);
    L.tick((dt) => { if (!t.on) { if (t.k > 0) { t.k -= dt * 1.4; g.userData.k.value = Math.max(0, t.k); if (t.k <= 0) g.removeFromParent(); } return; }
      const q = me(), d = flatDist(q, p); if (d < 34 && t.tired <= 0) { t.run += dt; const flee = Math.atan2(p.z - q.z, p.x - q.x), da = Math.atan2(Math.sin(flee - t.a), Math.cos(flee - t.a)); t.a += clamp(da, -1.6 * dt, 1.6 * dt); if (t.run > 7) { t.run = 0; t.tired = 5.5; } } t.tired -= dt; t.a += Math.sin(G.time * (1.1 + kind * 0.5) + i) * dt * (0.5 + kind * 0.55); if (Math.hypot(p.x, p.z) > 215) t.a = Math.atan2(-p.z, -p.x) + Math.sin(G.time) * 0.4;
      const v = t.tired > 0 ? 2.2 : d < 34 ? t.spd : t.spd * 0.55; p.x += Math.cos(t.a) * v * dt; p.z += Math.sin(t.a) * v * dt; p.y = L.road(p.x, p.z); g.position.copy(p).y -= 0.3; const b = G.time * 3 + i; c.position.set(p.x + Math.cos(b) * 1.1, p.y + 2.3 + Math.sin(G.time * 2) * 0.6, p.z + Math.sin(b) * 1.1); c.rotation.y += dt * 5;
      if (d < 16 && G.player.seat && Math.random() < dt * 6) G.input.hands.forEach((k) => k.buzz(0.3, 50)); if (d < (G.player.seat ? 3.9 : 2.6)) { t.on = false; t.k = 1; got++; m.chips = got; m.progress(); G.audio.play('whoosh'); G.audio.play('gate'); G.input.hands.forEach((k) => k.buzz(1, 250)); if (G.player.seat) G.player.seat.yaw += (r() - 0.5) * 1.2; let s = 0; const from = c.position.clone(); L.tick((e) => { if (s >= 1) return; s = Math.min(1, s + e * 1.3); c.position.lerpVectors(from, G.ellie.mouth, s * s); c.scale.setScalar(2.2 * (1 - s) + 0.01); if (s >= 1) c.visible = false; }); } }); return t;
  };
  const next = () => T.filter((t) => t.on).sort((a, b) => flatDist(a.p, me()) - flatDist(b.p, me()))[0], text = () => `Drive into the tornadoes: ${got} of 6`;
  const waves = [[0], [1, 2], [3, 4, 5]]; for (let w = 0; w < 3; w++) { waves[w].forEach((i) => spawn(i, w)); m.goal(text(), () => next()?.p.clone().add(V(0, 3, 0)) || null, 'mars_chase'); let was = got; await m.until(() => { if (got !== was) { was = got; m.text = text(); G.ui.objective(m.text); if (got < 6) m.tell('mars_chip_' + ((got % 3) + 1), { chatter: true }); } return T.every((t) => !t.on); }); if (w < 2) { await m.sleep(1); await m.say('mars_wave_' + (w + 1)); } }
  await m.say('mars_chase_ok');
}

async function eye(m) {
  const L = m.L, S = storm(L), end = L.flat(150, 96, 5, 24), from = me().clone(), n = 9, B = []; let force = 0, k = 0; m.end = end;
  // lamps lead the way: each one only shines when the one before it is reached
  for (let i = 1; i <= n; i++) { const t = i / (n + 0.6), side = Math.sin(i * 1.7) * 22, d = end.clone().sub(from).setY(0), s = V(-d.z, 0, d.x).normalize(); const p = L.flat(lerp(from.x, end.x, t) + s.x * side, lerp(from.z, end.z, t) + s.z * side, 2, 14), g = new THREE.Group(), l = lit(0x35424c), h = glow(0xffd24a, 9, 0); mesh(cyl(0.07, 0.1, 3.4, 10), mat(C.white), 0, 1.7, 0, g); mesh(ball(0.28, 14), l, 0, 3.6, 0, g); h.position.y = 3.6; h.material.depthTest = false; h.renderOrder = 30; g.add(h); put(L, g, p); B.push({ p, l, h }); }
  // the console in the eye of the storm
  const con = new THREE.Group(); mesh(box(1.5, 0.85, 0.6), mat(C.white, { r: 0.4 }), 0, 0.42, 0, con); mesh(box(1.54, 0.08, 0.64), mat(C.red), 0, 0.72, 0, con); const face = mesh(box(1.4, 0.06, 0.62), mat(C.dark, { m: 0.4 }), 0, 0.9, 0.02, con); face.rotation.x = 0.3; put(L, con, end, { solid: 0.8, shadow: 4, yaw: Math.atan2(from.x - end.x, from.z - end.z) });
  m.tell('mars_storm', { now: true }); L.tick((dt) => { k = damp(k, force, 0.5, dt); const d = flatDist(me(), end); S.k = k * clamp((d - 13) / 16, 0, 1); const R = G.player.seat; if (R && S.k > 0.4) { const w = Math.sin(G.time * 0.55) * Math.sin(G.time * 0.23 + 1); R.yaw += w * 0.32 * S.k * dt; } if (S.k > 0.2 && Math.random() < dt * 0.5) G.audio.noise(2.6, { f: 260, to: 700, v: 0.16 * S.k, q: 0.5 }); }); force = 0.97; await m.sleep(2.5);
  for (let i = 0; i < n; i++) { const b = B[i]; b.l.color.setHex(0xffd24a); m.goal(`Follow the lamps through the storm: ${i} of ${n}`, () => b.p.clone().add(V(0, 3.4, 0)), 'mars_storm'); m.pointT = 60; const f = L.tick(() => { b.h.material.opacity = 0.55 + Math.sin(G.time * 6) * 0.3; }); await m.until(() => flatDist(me(), b.p) < 6.5); L.ticks.splice(L.ticks.indexOf(f), 1); b.h.material.opacity = 0.3; b.l.color.setHex(0x3ff0b0); b.h.material.color.setHex(0x3ff0b0); G.audio.play('gate'); if (i === 4) m.tell('mars_storm_mid'); }
  await m.travel(end, 'Drive into the eye of the storm', 'mars_storm', 8); await m.say('mars_eye');
  // six chips, six matching slots
  const it = COL.map((c, i) => { const g = chip(i), a = (i / 6) * Math.PI - Math.PI / 2, d = V(Math.sin(a) * 1.7, 0, Math.cos(a) * 1.7).applyAxisAngle(V(0, 1, 0), con.rotation.y), p = end.clone().add(d); g.position.set(p.x, L.height(p.x, p.z) + 1.0, p.z); L.group.add(g); return new Item(g, { r: 0.15, tag: 'chip' + i, float: true, spin: 0.8, onGrab: () => m.progress() }); }); let done = 0, near = null;
  const order = [3, 0, 5, 1, 4, 2], K = order.map((id, j) => { const gh = chip(id); gh.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ color: COL[id], transparent: true, opacity: 0.35, toneMapped: false, depthWrite: false }); if (o.isSprite) o.visible = false; }); const p = V(-0.5 + j * 0.2, 0.96, 0.02); mesh(box(0.17, 0.02, 0.22), lit(COL[id], { transparent: true, opacity: 0.4 }), p.x, 0.925, 0.02, con).rotation.x = 0.3; return new Socket('chip' + id, con, p, { r: 0.17, scale: 0.7, quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, 0, 0)), ghost: gh, onSnap: () => { done++; m.progress(); G.audio.play('note', [392, 494, 587, 659, 784, 988][done - 1]); } }); });
  m.goal('Put each chip in the slot with the same colour', () => { const i = it.find((q) => q.on && (q.held || G.ellie.cargo === q)); near = i || it.find((q) => q.on); if (!near) return null; return i ? K.find((s) => s.tag === near.tag).world() : near.pos; }, 'mars_chips'); m.tell('mars_chips'); await m.until(() => done >= 6); G.audio.play('power'); force = 0; await m.say('mars_clear');
  const part = m.shipItem(con.localToWorld(V(0, 1.35, 0))); void part; m.goal('Take the navigation computer', () => m.part.pos, 'hint_generic'); await m.finish('mars_got');
}
export default async (m) => { await m.chapter(0, () => masts(m)); await m.chapter(1, () => chase(m)); await m.chapter(2, () => eye(m)); };
void how;
