import * as THREE from 'three';
import { G, V, C, clamp, damp, loadSave, store, resetProgress, mesh, mat, cyl } from './util.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { Player } from './player.js';
import { Ellie } from './ellie.js';
import { UI } from './ui.js';
import { updateItems, clearItems } from './items.js';
import { Surface } from './world.js';
import { Ship, Transit } from './ship.js';
import { Space, startSpace } from './space.js';
import { startWorld } from './missions.js';
import { callRover } from './rover.js';
import { hide, found, KONAMI } from './eggs.js';
import { model } from './assets.js';
import { ORDER, WORLDS, PLACES, allPlaces } from './data.js';

const $ = (s) => document.querySelector(s); G.errors = []; addEventListener('error', (e) => G.errors.push(e.message)); addEventListener('unhandledrejection', (e) => G.errors.push(String(e.reason?.stack || e.reason)));
G.save = loadSave(); G.head = V(0, 1.62, 0); G.headDir = V(0, 0, -1);

const R = (G.renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, powerPreference: 'high-performance' }));
R.setPixelRatio(Math.min(devicePixelRatio, 1.75)); R.setSize(innerWidth, innerHeight); R.toneMapping = THREE.AgXToneMapping; R.xr.enabled = true; R.xr.setReferenceSpaceType('local-floor'); R.xr.setFoveation(1); R.setClearColor(0x05080f);
G.scene = new THREE.Scene(); G.camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.04, 24000); G.rig = new THREE.Group(); G.rig.add(G.camera); G.scene.add(G.rig);
G.audio = new Audio(); G.input = new Input(); G.player = new Player(); G.ellie = new Ellie(); G.ui = new UI();
addEventListener('resize', () => { if (R.xr.isPresenting) return; G.camera.aspect = innerWidth / innerHeight; G.camera.updateProjectionMatrix(); R.setSize(innerWidth, innerHeight); });

// Gloves from the Blender astronaut
const gloves = {}; model('glove').then((g) => { for (const s of ['left', 'right']) { const o = new THREE.Group(), k = g.clone(true); const b = new THREE.Box3().setFromObject(k), c = b.getCenter(V()); k.position.sub(c); const q = new THREE.Group(); q.add(k); q.rotation.order = 'ZYX'; q.rotation.set(Math.PI / 2, 0, Math.PI); { const z = b.getSize(V()).y / 2, sl = mesh(cyl(0.052, 0.06, 0.22, 24).rotateX(Math.PI / 2), mat(C.white, { r: 0.55 }), 0, 0, z + 0.1, o), rd = mesh(cyl(0.0585, 0.0585, 0.03, 24).rotateX(Math.PI / 2), mat(C.red), 0, 0, z + 0.06, o); void sl; void rd; } if (s === 'left') o.scale.x = -1; o.add(q); if (s === 'left') o.traverse((n) => { if (n.isMesh) { n.material = n.material.clone(); n.material.onBeforeCompile = k.children[0]?.material?.onBeforeCompile || n.material.onBeforeCompile; n.material.side = THREE.DoubleSide; } }); const w = new THREE.Group(); w.add(o); w.visible = false; G.scene.add(w); gloves[s] = w; } }).catch((e) => console.warn('gloves', e));
const desk = V(); let deskOn = false;
function hands(dt) {
  for (const s of ['left', 'right']) { const w = gloves[s], h = G.input[s]; if (!w) continue; w.visible = h.active && G.playing && !G.player.seat?.hideHands; if (!w.visible) continue;
    if (G.input.mode === 'desktop') { const q = h.aimPos.clone().addScaledVector(h.aimDir, 0.5).add(V(0.3, -0.27, 0).applyQuaternion(h.quat)); const busy = h.held || h.grab; const t = busy ? h.pos.clone().add(V(0.02, -0.05, 0.05).applyQuaternion(h.quat)) : q; if (!deskOn) desk.copy(t); deskOn = true; desk.lerp(t, 1 - Math.exp(-22 * dt)); if (desk.distanceTo(t) > 0.8) desk.copy(t); w.position.copy(desk); w.quaternion.copy(h.quat); } else { w.position.copy(h.pos).addScaledVector(h.aimDir, 0.02); w.quaternion.copy(h.aimQuat || h.quat); }
  }
}

const label = (id) => (id === 'ship' ? 'Flying up to the Wayfarer' : 'Flying to ' + allPlaces[id].name);
const make = (id) => (id === 'ship' ? new Ship() : id === 'saturn' || PLACES[id] ? new Space(id) : new Surface(id));

// Upload textures and compile shaders before the player sees the place, so nothing stutters.
async function warm(L) { const seen = new Set(); L.group.traverse((o) => { for (const m of [].concat(o.material || [])) { for (const t of [...Object.values(m), ...Object.values(m.uniforms || {}).map((u) => u.value)]) if (t?.isTexture && t.image && !seen.has(t)) seen.add(t); } }); for (const t of seen) { try { R.initTexture(t); } catch { /* uploaded on first use instead */ } await new Promise((r) => setTimeout(r, 0)); } try { await Promise.race([R.compileAsync(L.group, G.camera, G.scene), new Promise((r) => setTimeout(r, 2500))]); } catch (e) { console.warn('compile', e); } }

const swap = (L) => { G.level?.dispose(); G.level = L; };
const stand = (L) => { if (G.input.mode === 'desktop') { G.input.yaw = L.spawn.yaw; G.input.pitch = 0; } G.player.place(L.spawn.p.clone(), L.spawn.yaw); };

G.game = {
  async travel(id) {
    if (G.cut) return; G.cut = true; G.menuOpen = false; G.ui.panel.visible = false; G.ellie.cancel(); G.ellie.pointAt = null; G.ellie.armTargets.length = 0; G.secretNote = null; G.showGrapple = false; G.audio.engineOn = false; G.ui.objective(''); G.ui.prompt(null); await G.player.fade(1, 0.6); G.audio.hush(); clearItems(); if (G.ellie.mode === 'bot') G.ellie.become('arm'); G.player.seat = null;
    const T = new Transit(label(id)); swap(T); T.applyBlue(); stand(T); R.toneMappingExposure = 1; G.audio.play('warp'); await G.player.fade(0, 0.5); const t0 = performance.now(); let L = make(id);
    try { await L.load(); G.scene.remove(L.group); await warm(L); } catch (e) { console.error('load', id, e); G.errors.push('load ' + id + ' ' + (e?.stack || e)); L.dispose(); if (id === 'ship') { T.sign.set('Could not load. Check your internet, then reload the page.'); G.cut = false; return; } T.sign.set('That place could not load. Going back to the ship.'); await new Promise((r) => setTimeout(r, 2500)); G.cut = false; clearItems(); return G.game.travel('ship'); }
    const left = (G.fastTravel ? 0 : 3200) - (performance.now() - t0); if (left > 0) await new Promise((r) => setTimeout(r, left)); await G.player.fade(1, 0.4); swap(L); G.scene.add(L.group); L.applyBlue(); stand(L); G.place = id; const story = !G.save.free && !G.save.carry && ORDER[G.save.stage] === id; G.audio.playMusic(id === 'ship' ? 'ship' : allPlaces[id].music);
    if (id === 'ship') L.begin(); else if (L.zeroG || PLACES[id]) await startSpace(L, story); else await startWorld(L, story); await hide(L).catch((e) => { console.error('eggs', e); G.errors.push('eggs ' + (e?.stack || e)); }); G.player.refresh(); stand(L); if (Object.keys(G.save.ducks).length >= 16) G.ellie.duckHat(); G.cut = false; await G.player.fade(0, 0.9);
  },
  async launch() { if (G.cut) return; G.cut = true; G.ellie.cancel(); G.audio.play('launch'); G.input.hands.forEach((h) => h.buzz(0.8, 900)); G.player.lift = 1.2; await G.player.fade(1, 1.1); G.player.lift = 0; G.cut = false; G.game.travel('ship'); },
  setBlue(b) { G.save.settings.blue = b; store(); document.body.classList.toggle('blue', b); G.level?.applyBlue(); if (G.playing) G.audio.say(b ? 'blue_on' : 'blue_off', { now: !G.cut && !!G.level && G.level.id !== 'transit' && !G.audio.speaking }); paint(); },
  hint() { const m = G.level?.mission; if (m) m.hint(); else G.audio.say('hint_none', { chatter: true }); },
  egg: found, callRover,
  unlockAll() { const s = G.save; s.free = true; s.stage = 11; s.carry = null; s.rover = true; s.step = null; s.seenShip = true; store(); this.travel('ship'); },
  restart() { resetProgress(); this.travel('moon'); },
  begin(from) { G.playing = true; document.body.classList.add('playing'); G.audio.start(); if (G.level) return; const s = G.save; this.travel(from || (s.seenShip || s.carry ? 'ship' : ORDER[s.stage] || 'ship')); },
};

// ---------- main loop ----------
let last = performance.now(), idle = 0; const step = (dt) => {
  G.dt = dt; G.time += dt; const I = G.input; I.update(dt); G.blue.value = Math.abs(G.blue.value - (G.save.settings.blue ? 1 : 0)) < 0.002 ? (G.save.settings.blue ? 1 : 0) : damp(G.blue.value, G.save.settings.blue ? 1 : 0, 3, dt); R.setClearColor(G.save.settings.blue ? 0x3f7fd0 : 0x05080f);
  if (G.playing) {
    if (I.menu) G.ui.toggle(); if (I.hint && !G.menuOpen && !G.cut) G.game.hint(); if (I.call) callRover(); G.player.frozen = !!G.menuOpen || !!G.cut; if (G.player.lift) G.rig.position.y += G.player.lift * dt; G.player.update(dt); if (!G.menuOpen && !G.cut) updateItems(dt); G.level?.update(dt); G.ellie.update(dt); hands(dt);
    if (I.typed.length >= 10 && I.typed.slice(-10).join() === KONAMI) { I.typed.length = 0; G.ellie.head = G.ellie.head > 1 ? 1 : 1.9; found('konami'); } if (!G.audio.speaking && !G.menuOpen && !G.cut) { idle += dt; if (idle > 85) { idle = 0; G.audio.say('idle_' + (1 + Math.floor(Math.random() * 4)), { chatter: true }); } } else idle = Math.min(idle, 30);
  }
  G.audio.update(); G.ui.update(dt);
};
G.step = step; R.setAnimationLoop(() => { const n = performance.now(), dt = clamp((n - last) / 1000, 0.001, 0.05); last = n; if (!G.manual) step(dt); R.render(G.scene, G.camera); });

// ---------- start page ----------
const paint = () => { const b = G.save.settings.blue, t = $('#blue'); t.setAttribute('aria-checked', b); document.body.classList.toggle('blue', b); const s = G.save, on = s.stage > 0 || s.seenShip; $('#where').textContent = s.free ? 'The Wayfarer is fixed. The whole galaxy is open.' : on ? `${s.stage} of 11 ship systems repaired.` : ''; $('#flat span').textContent = on ? 'Continue on this screen' : 'Play on this screen'; $('#vr span').textContent = on ? 'Continue in VR' : 'Play in VR'; };
$('#blue').onclick = () => G.game.setBlue(!G.save.settings.blue); $('#flat').onclick = () => { G.game.begin(); R.domElement.requestPointerLock?.()?.catch?.(() => {}); };
$('#vr').onclick = async () => { try { G.audio.start(); const s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'hand-tracking', 'layers'] }); s.addEventListener('end', () => { G.playing = false; document.body.classList.remove('playing', 'vr'); G.rig.rotation.set(0, 0, 0); paint(); }); await R.xr.setSession(s); if (s.updateTargetFrameRate && s.supportedFrameRates?.includes(72)) s.updateTargetFrameRate(72).catch(() => {}); G.input.mode = 'controllers'; G.game.begin(); if (G.level) { setTimeout(() => G.player.place(G.player.feet || G.level.spawn.p, G.level.spawn.yaw), 400); } } catch (e) { $('#note').textContent = 'VR could not start: ' + e.message; } };
$('#menu .close').onclick = () => G.ui.close(); addEventListener('keydown', (e) => { if (e.code === 'Escape' && G.menuOpen) G.ui.close(); });
(async () => { let ok = false; try { ok = !!(await navigator.xr?.isSessionSupported('immersive-vr')); } catch { /* no VR here */ } $('#vr').hidden = !ok; $('#flat').classList.toggle('main', !ok); $('#note').textContent = ok ? '' : 'To play in VR, open this page in your headset\u2019s browser.'; })();
paint(); window.G = G; const q = new URLSearchParams(location.search); if (q.has('go')) { G.fastTravel = true; if (q.has('free')) { G.save.free = true; G.save.seenShip = true; G.save.stage = 11; G.save.rover = true; } else if (ORDER.includes(q.get('go'))) { G.save.stage = ORDER.indexOf(q.get('go')); G.save.carry = null; G.save.free = false; G.save.rover = q.get('go') !== 'moon' || !!q.get('step'); G.save.step = q.get('step') ? { id: q.get('go'), n: +q.get('step'), p: q.get('at')?.split(',').map(Number) } : null; } G.game.begin(q.get('go')); }
void WORLDS;
