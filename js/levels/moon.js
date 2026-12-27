import * as THREE from 'three';
import { G, V, C, clamp, mesh, mat, box, cyl, ball, glow, store } from '../util.js';
import { crate, fuse } from '../parts.js';
import { hoop, course, post, button, ramp, tower, put, how } from '../kit.js';
import { touch, untouch } from '../items.js';

// The Moon: everything about the rover, once. Build it, drive it, jump it, call it.
const CRATER = [112, -127];

async function fix(m) {
  const L = m.L, R = m.rover, A = R.remove('wheel_R0'), B = R.remove('wheel_L1'), c = R.remove('cell'), d = R.remove('dish'), hub = () => R.pos.clone().add(V(0, 1, 0)); R.sag = 0.07;
  for (const w of [A, B]) w.obj.rotation.set(0, 0, Math.PI / 2);
  const grab = { onGrab: () => m.progress() }, wa = m.item(A.obj, 2.4, 2.2, 0.2, { r: 0.46, tag: 'wheel_R0', ...grab }), wb = m.item(B.obj, -4.6, -9.5, 0.2, { r: 0.46, tag: 'wheel_L1', ...grab }), rock = tower(L, 4.2, 1.7, 0x77777a, -3.5, -19), ci = m.item(c.obj, rock.x, rock.z, 0.25, { r: 0.24, tag: 'cell', ...grab }), b2 = tower(L, 3.6, 1.5, 0x77777a, 13.5, -14), di = m.item(d.obj, b2.x, b2.z, 0.45, { r: 0.42, tag: 'dish', ...grab });
  const cr = put(L, crate(), L.flat(1.2, -10.5, 1).clone().add(V(0, -0.05, 0)), { solid: 0.8, shadow: 2.6, yaw: 0.3 }), spare = (o, r) => o;
  void spare; for (const i of [wa, wb]) m.mark(i); m.goal('Look at the broken rover', hub, 'hint_rover');
  await m.sleep(1.2); await m.say('open_1'); await m.say('open_2'); await m.say('open_3'); m.tell('tut_move'); await m.until(m.near(R.pos, 6));
  // 1. dust  2. rocks in the wheels
  const wipe = m.dust(0x8b8b8f); m.goal('Wipe the moon dust off the rover', () => m.spotTarget?.() || hub(), 'moon_dust'); m.tell('moon_dust'); await wipe;
  const crust = m.ice(0x6d6d72); m.goal('Punch the space rocks off the rover', () => m.spotTarget?.() || hub(), 'moon_crust'); await m.say('moon_crust'); await crust;
  // 3. two wheels
  let fitted = 0; m.goal('Put both wheels back on', () => m.partTarget?.() || hub(), 'tut_grab'); m.tell('tut_grab');
  await m.refit([{ name: 'wheel_R0', item: wa, pos: A.pos, ghost: A.ghost, r: 0.75 }, { name: 'wheel_L1', item: wb, pos: B.pos, ghost: B.ghost, r: 0.75 }].map((p) => ({ ...p, done: () => { if (++fitted === 2) R.sag = 0; } })), ['moon_part1', 'moon_part2']); m.tell('tut_hint');
  // 4. Ellie's arm fetches the dish
  m.mark(di); m.goal(`Point at the dish. ${how('arm')} so Ellie can fetch it`, () => m.partTarget?.() || di.pos, 'tut_arm'); const dish = m.refit([{ name: 'dish', item: di, pos: d.pos, ghost: d.ghost, r: 0.75 }]); dish.catch(() => {}); await m.say('tut_arm'); await dish;
  // 5. Ellie's arm pulls you up to the power box
  m.mark(ci); G.showGrapple = true; m.goal('Get the power box from the tall rock', () => m.partTarget?.() || ci.pos, 'moon_cell'); const cell = m.refit([{ name: 'cell', item: ci, pos: c.pos, ghost: c.ghost, r: 0.6 }]); cell.catch(() => {}); m.tell('moon_cell'); await cell; m.tell('moon_cell_ok');
  // 6. weld
  const weld = m.weld(); m.goal('Weld the glowing cracks with the torch', () => m.partTarget?.() || hub(), 'moon_weld'); m.tell('moon_weld'); await weld;
  // 7. the fuse is locked in a crate
  m.goal('Pull the red lever on the crate', () => cr.userData.lever.getWorldPosition(V()).add(V(0, 0.3, 0)), 'moon_fuse'); m.tell('moon_fuse'); await m.pull(cr.userData.lever, 0.35); let t = 0; await m.until((dt) => { t += dt; cr.userData.lid.rotation.x = -Math.min(t * 1.8, 1.9); return t > 1.1; });
  const f = fuse(), fp = cr.localToWorld(V(0, 0.95, 0)), fi = m.item(f, fp.x, fp.z, 0, { r: 0.13, tag: 'fuse', ...grab }); f.position.copy(fp); fi.home = fp.clone(); m.mark(fi, 0xffb44a); const gh = fuse(); gh.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ color: 0x49ffd8, transparent: true, opacity: 0.4, toneMapped: false }); });
  m.goal('Plug the fuse into the rover', () => m.partTarget?.() || fi.pos, 'hint_generic'); await m.refit([{ name: 'fuse', item: fi, pos: R.pivot.cell.clone().add(V(0.42, 0.1, -0.02)), ghost: gh, r: 0.5 }]);
  // 8. start it
  const st = button(L, V(-0.36, 1.33, -0.62), 'Start the rover', () => { on = true; }, 0x2fd07a, R.tilt); let on = false; m.goal('Press the green start button in the rover', () => st.g.getWorldPosition(V()), 'moon_start'); m.tell('moon_start'); await m.until(() => on); st.off(); st.g.removeFromParent(); G.audio.play('power'); G.audio.startEngine(); G.input.hands.forEach((h) => h.buzz(1, 500)); let k = 0; await m.until((dt) => { k += dt; R.sag = Math.sin(k * 40) * 0.012 * Math.max(0, 1 - k); return k > 1.1; }); R.sag = 0; R.ready = true; R.fixed = true; G.save.rover = true; store(); G.audio.play('win'); G.ellie.happy = 4; await m.say('moon_rover', { now: true });
}

async function school(m) {
  const L = m.L, R = m.rover; if (R.gone) { R.ready = true; const p = L.flat(6, -8, 2.5); R.land(p); }
  m.goal('Hop in the rover', () => R.door.pos(), 'hint_hop'); await m.until(() => G.player.seat === R);
  // six gates in a big loop
  const pts = [[20, -30], [46, -44], [78, -30], [92, 6], [74, 44], [96, 84], [60, 112], [22, 92], [30, 58], [-4, 44], [-40, 62], [-34, 28]].map(([x, z]) => L.flat(x, z, 2.5, 14)), hs = pts.map((p, i) => hoop(L, p.clone().add(V(0, 2.1, 0)), pts[i + 1] || pts[i - 1], 3)); m.tell('moon_drive');
  await course(m, hs, (n, a) => `Drive through the gold gates: ${n} of ${a}`, 'moon_drive'); hs.forEach((h) => h.remove()); G.audio.play('win'); await m.say('moon_drive_ok');
  // three ramps and tiny gravity
  const rs = [[-44, 24, 2.0], [-62, -12, 2.7], [-52, -52, 3.4]], look = [[-62, -12], [-52, -52], [-20, -80]].map(([x, z]) => V(x, 0, z)); const hops = rs.map(([x, z, h], i) => { const p = L.flat(x, z, 6, 16), yaw = Math.atan2(-(look[i].x - p.x), -(look[i].z - p.z)), r = ramp(L, p.x, p.z, yaw, { h, len: 10 + i }), far = 9 + i * 3; L.solid(p.x, p.z, 0.01); const q = hoop(L, r.top.clone().addScaledVector(r.f, far).add(V(0, 1.6 + i * 0.4, 0)), r.top.clone().addScaledVector(r.f, far + 9), 3.8); q.ap = p.clone().addScaledVector(r.f, -20); return q; });
  m.tell('moon_ramp'); let best = 0; R.onJump = (t) => { best = Math.max(best, t); G.ui.toast(`Jump! ${t.toFixed(1)} seconds in the air`); }; await course(m, hops, (n, a) => `Drive fast over the ramps: ${n} of ${a}`, 'moon_ramp', { onGate: (n) => { if (n === 1) m.tell('moon_ramp_ok'); } }); hops.forEach((h) => h.remove()); await m.sleep(1.2); m.tell('moon_ramp_done');
  // walk away and call it
  const flag = L.flat(R.pos.x + 40, R.pos.z + 6, 2.2, 20), pole = new THREE.Group(); mesh(cyl(0.04, 0.04, 3.4, 10), mat(C.white), 0, 1.7, 0, pole); mesh(box(1.1, 0.66, 0.03), mat(C.red, { e: 0.3 }), 0.55, 3, 0, pole); put(L, pole, flag, { shadow: 1.6 }); L.tick(() => { pole.children[1].rotation.y = Math.sin(G.time * 3) * 0.25; });
  m.goal(`Hop out (${how('jump')}) and walk to the flag`, () => flag.clone().add(V(0, 2, 0)), 'moon_park', true); m.tell('moon_park'); await m.until(() => !G.player.seat && m.near(flag, 3)()); m.showBeam = false; if (Math.hypot(R.pos.x - flag.x, R.pos.z - flag.z) < 18) R.hide();
  let landed = false; R.onLand = () => { landed = true; }; m.goal(`${how('rover')} to call the rover`, null, 'moon_call'); m.tell('moon_call', { now: true }); await m.until(() => landed); R.onLand = null; G.ellie.happy = 3; await m.sleep(0.5); await m.say('moon_called');
}

async function crater(m) {
  const L = m.L, c = L.flat(...CRATER, 3, 12); // the core sits on a cradle at the bottom
  const g = new THREE.Group(); mesh(cyl(1.1, 1.5, 0.5, 28), mat(C.white, { r: 0.45 }), 0, 0.2, 0, g); mesh(cyl(1.14, 1.14, 0.08, 28), mat(C.red), 0, 0.4, 0, g); const heat = mesh(cyl(0.7, 0.7, 0.1, 28), new THREE.MeshBasicMaterial({ color: 0xff5a1a, toneMapped: false }), 0, 0.48, 0, g), hg = glow(0xff5a1a, 7, 0.7); hg.position.y = 1.2; g.add(hg); put(L, g, c, { solid: 1.2, shadow: 6 }); let hot = 1; L.tick(() => { hg.material.opacity = 0.15 + hot * (0.5 + Math.sin(G.time * 5) * 0.1); heat.material.color.setHSL(0.05 + (1 - hot) * 0.45, 1, 0.55); }); L.keepOff = [[c.x, c.z, 4]];
  const it = m.shipItem(c.clone().add(V(0, 1.15, 0))); it.on = false; const cage = [0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6) * 6.283, b = mesh(cyl(0.05, 0.05, 1.5, 10), mat(C.red, { e: 0.2 }), Math.cos(a) * 0.62, 1.2, Math.sin(a) * 0.62, g); return b; });
  const ps = [[-0.9, 0], [0.9, 1], [2.9, 2]].map(([a, i]) => { const q = L.flat(c.x + Math.sin(a) * 38, c.z + Math.cos(a) * 38, 3, 16); return i === 2 ? tower(L, 4.6, 2, 0x6d6d72, q.x, q.z) : q; }), P = ps.map((p, i) => post(L, p, { title: `Pump ${i + 1}`, yaw: Math.atan2(G.head.x - p.x, G.head.z - p.z) })), pipe = (i) => { const a = P[i].p.clone().add(V(0, 0.4, 0)), b = c.clone().add(V(0, 0.4, 0)), n = 14; for (let k = 0; k < n; k++) { const q = a.clone().lerp(b, (k + 0.5) / n); q.y = L.road(q.x, q.z) + 0.25; const o = glow(0x4ff2e6, 1.1, 0); o.position.copy(q); L.group.add(o); L.tick(() => { o.material.opacity = P[i].on ? 0.25 + 0.5 * Math.max(0, Math.sin(G.time * 5 - k * 0.8)) : 0; }); } }; ps.forEach((p, i) => pipe(i));
  const lv = (i) => P[i].lever.userData.arm.localToWorld(V(0, 0.36, 0)); m.tell('moon_goal'); m.beamAt = null; await m.travel(P[0].p, 'Drive to the big crater', 'moon_goal', 14);
  // pump 1: a lever. pump 2: frozen. pump 3: up on a rock.
  m.goal('Switch on the cooling pumps: 0 of 3', () => lv(0), 'moon_pump_1'); await m.pull(P[0].lever, 0.4); P[0].light(); hot = 0.7; m.tell('moon_pump_1');
  const ice = new THREE.MeshStandardMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.7, roughness: 0.06, flatShading: true }), hold = new THREE.Group(); hold.position.copy(P[1].p); hold.rotation.y = P[1].g.rotation.y; L.group.add(hold); const br = m.spots(hold, [V(0, 1.45, 0.4), V(0.32, 1.1, 0.42), V(-0.32, 1.1, 0.42), V(0, 0.8, 0.5)], 'punch', () => { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(0.38, 1), ice); o.userData.show = (h) => o.scale.setScalar(0.7 + clamp(h, 0, 1) * 0.35); return o; }); br.catch(() => {});
  await m.travel(P[1].p, 'Switch on the cooling pumps: 1 of 3', 'hint_goal', 9); m.goal('Smash the ice off pump 2', () => m.spotTarget?.() || P[1].p, 'moon_pump_ice'); m.tell('moon_pump_ice'); await br; m.goal('Pull the lever on pump 2', () => lv(1), 'hint_generic'); await m.pull(P[1].lever, 0.4); P[1].light(); hot = 0.4; m.tell('moon_pump_2');
  G.showGrapple = true; await m.travel(P[2].p, 'Switch on the cooling pumps: 2 of 3', 'hint_goal', 13); m.goal('Get up on the rock and pull the lever', () => lv(2), 'moon_pump_high'); m.tell('moon_pump_high'); await m.pull(P[2].lever, 0.4); P[2].light(); hot = 0; let t = 0; L.tick((dt) => { if (t < 1) { t += dt * 0.5; cage.forEach((b) => { b.position.y = 1.2 - Math.min(t, 1) * 1.4; }); } }); await m.say('moon_cool'); it.on = true;
  m.goal('Take the reactor core', () => m.part.pos, 'moon_cool', true); await m.finish('moon_got');
}

export default async (m) => { await m.chapter(0, () => fix(m)); await m.chapter(1, () => school(m)); await m.chapter(2, () => crater(m)); };
void ball; void touch; void untouch;
