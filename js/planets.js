import * as THREE from 'three';
import { G, C, glow, mesh, ball, mat } from './util.js';
import { planetTex } from './assets.js';

// Planet textures were baked from the Blender library. key -> [texture, ring?, tilt]
const RING = { saturn: ['r_saturn', 1.24, 2.35, 0.45], uranus: ['r_uranus', 1.64, 2.0, 1.5], veyra: ['r_veyra', 1.35, 2.3, 0.4] };
export const PLANETS = ['mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'charon', 'io', 'europa', 'titan', 'lava', 'veyra', 'thalassa'];
export const STARS = { s_sun: 'The Sun', s_reddwarf: 'Red Dwarf', s_blue: 'Blue Supergiant', s_redsuper: 'Red Supergiant', s_white: 'White Dwarf', s_orange: 'Orange Giant', s_pulsar: 'Pulsar', s_binary: 'Binary Star' };
const SCOL = { s_sun: 0xffb050, s_reddwarf: 0xff5a2a, s_blue: 0x6fa8ff, s_redsuper: 0xff3a1a, s_white: 0xdfeaff, s_orange: 0xff8a30, s_pulsar: 0xa8c8ff, s_binary: 0xffa848 };

function ringGeo(a, b) { const g = new THREE.RingGeometry(a, b, 96, 1), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, (Math.hypot(p.getX(i), p.getY(i)) - a) / (b - a), 0.5); g.rotateX(-Math.PI / 2); return g; }

export function planet(id, r = 1, { lit = true, seg = 40, spin = 0.05 } = {}) {
  const g = new THREE.Group(), s = new THREE.Mesh(ball(r, seg), lit ? new THREE.MeshStandardMaterial({ roughness: 0.95, color: 0x4a525e }) : new THREE.MeshBasicMaterial({ toneMapped: false, color: 0x4a525e })); g.add(s); g.userData.ball = s;
  planetTex('p_' + id).then((t) => { s.material.map = t; s.material.color.set(0xffffff); s.material.needsUpdate = true; }); if (id === 'lava' && lit) planetTex('p_lava_em').then((t) => { s.material.emissiveMap = t; s.material.emissive.set(0xffffff); s.material.emissiveIntensity = 1.3; s.material.needsUpdate = true; });
  const k = RING[id]; if (k) { planetTex(k[0]).then((t) => { const m = new THREE.Mesh(ringGeo(r * k[1], r * k[2]), lit ? new THREE.MeshStandardMaterial({ map: t, transparent: true, side: THREE.DoubleSide, roughness: 1, depthWrite: false }) : new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })); g.add(m); }); g.rotation.z = k[3]; }
  g.userData.spin = (dt) => { s.rotation.y += dt * spin; }; return g;
}
export function star(id, r = 1) {
  const g = new THREE.Group(), s = new THREE.Mesh(ball(r, 40), new THREE.MeshBasicMaterial({ toneMapped: false, color: SCOL[id] })); g.add(s); planetTex(id).then((t) => { s.material.map = t; s.material.color.set(0xffffff); s.material.needsUpdate = true; }); g.add(glow(SCOL[id], r * 5.2, 0.75)); g.userData.ball = s; g.userData.spin = (dt) => { s.rotation.y += dt * 0.08; };
  if (id === 's_pulsar') { const b = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.08, r * 5, 16, 1, true).translate(0, r * 2.5, 0), new THREE.MeshBasicMaterial({ color: 0x9fc4ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })), c = b.clone(); c.rotation.x = Math.PI; const w = new THREE.Group(); w.add(b, c); w.rotation.z = 0.4; g.add(w); g.userData.spin = (dt) => { s.rotation.y += dt; w.rotation.y += dt * 2; }; }
  return g;
}
export function sprite(id, size, color = 0xffffff) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false })); s.scale.setScalar(size); planetTex(id).then((t) => { s.material.map = t; s.material.opacity = 1; s.material.needsUpdate = true; }); return s; }

// Little table-top icons for places that are not planets
export function icon(id, r) {
  if (PLANETS.includes(id)) return planet(id, r, { lit: false, seg: 28, spin: 0.4 });
  const g = new THREE.Group(); g.userData.spin = (dt) => { g.rotation.y += dt * 0.8; };
  if (id === 'ton' || id === 'bh') { mesh(ball(r * 0.55, 24), new THREE.MeshBasicMaterial({ color: G.save.settings.blue ? 0x2f6fd0 : 0x000000 }), 0, 0, 0, g); for (const [a, c] of [[0.8, 0xffc06a], [1.02, id === 'ton' ? 0xff8a30 : 0x8fb8ff]]) { const t = mesh(new THREE.TorusGeometry(r * a, r * 0.09, 8, 40).rotateX(1.3), new THREE.MeshBasicMaterial({ color: c, toneMapped: false }), 0, 0, 0, g); t.scale.y = 0.9; } } else if (id === 'deep') { mesh(ball(r * 0.8, 26), new THREE.MeshBasicMaterial({ color: 0x1f7fd8, toneMapped: false }), 0, 0, 0, g); mesh(new THREE.TorusGeometry(r, r * 0.08, 8, 40), new THREE.MeshBasicMaterial({ color: 0x9fe4ff, toneMapped: false }), 0, 0, 0, g); } else { const s = star('s_sun', r * 0.62); g.add(s); for (let i = 0; i < 4; i++) mesh(ball(r * 0.14, 12), mat([C.teal, C.red, C.gold, C.blue][i], { e: 0.6 }), Math.cos(i * 1.57) * r, 0, Math.sin(i * 1.57) * r, g); }
  return g;
}
