import * as THREE from 'three';
import { G, V, clamp, canvasTex, roundRect, wrap, FONT, makeSign, store } from './util.js';

const $ = (s) => document.querySelector(s);
const NAMES = { e: 'Ellie', m: 'Crew recording', f: 'Crew recording' };

// Words on screen: subtitles, the current job, button prompts and the menu. On a flat screen it is HTML, in VR it floats in front of you.
export class UI {
  constructor() {
    this.sub = $('#sub'); this.obj = $('#obj'); this.pr = $('#prompt'); this.menuEl = $('#menu'); this.lag = new THREE.Group(); G.scene.add(this.lag); this.objT = 0;
    this.sSub = makeSign(' ', { w: 0.95, h: 0.2, px: 1000, size: 44, bg: 'rgba(8,18,28,.78)', edge: null, bold: false }); this.sObj = makeSign(' ', { w: 0.8, h: 0.13, px: 1000, size: 42 }); this.sPr = makeSign(' ', { w: 0.42, h: 0.08, px: 1000, size: 38, edge: null });
    this.sSub.position.set(0, -0.44, -1.5); this.sObj.position.set(0, 0.42, -1.5); this.sPr.position.set(0, -0.2, -1.2); for (const s of [this.sSub, this.sObj, this.sPr]) { s.material.depthTest = false; s.renderOrder = 900; s.visible = false; this.lag.add(s); }
    this.wrist = makeSign(' ', { w: 0.17, h: 0.085, px: 3000, size: 44 }); this.wrist.visible = false; G.scene.add(this.wrist); this.wBtn = makeSign('Menu', { w: 0.1, h: 0.04, px: 3000, size: 52, bg: '#d3222a', edge: null }); this.wBtn.position.set(0, 0.068, 0.002); this.wrist.add(this.wBtn); this.wBtn.position.x = -0.054; this.wCall = makeSign('Rover', { w: 0.1, h: 0.04, px: 3000, size: 52, bg: '#1f7fb8', edge: null }); this.wCall.position.set(0.054, 0.068, 0.002); this.wrist.add(this.wCall); this.buildPanel();
  }
  get vr() { return G.renderer.xr.isPresenting; }
  subtitle(who, text) { const on = !!who && G.save.settings.subtitles; this.sub.className = on ? 'on ' + who : ''; if (on) { this.sub.innerHTML = ''; const b = document.createElement('b'); b.textContent = NAMES[who]; this.sub.append(b, ' ' + text); this.sSub.set((who === 'e' ? '' : 'Recording: ') + text); } this.sSub.visible = on; }
  objective(t) { if (this.text === t) { this.objT = 6; return; } this.text = t; this.objT = 9; this.obj.textContent = t || ''; this.obj.classList.toggle('on', !!t); this.obj.classList.remove('new'); void this.obj.offsetWidth; this.obj.classList.add('new'); this.sObj.set(t || ' '); this.wrist.set(t || ' '); }
  prompt(t) { if (t === this.pt) return; this.pt = t; this.pr.textContent = t || ''; this.pr.classList.toggle('on', !!t); if (t) this.sPr.set(t); this.sPr.visible = !!t; }
  toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; $('#toasts').append(d); setTimeout(() => d.remove(), 5000); if (this.vr) { this.sObj.set(t); this.objT = 5; this.restore = 5; } }
  update(dt) {
    const vr = this.vr; this.lag.visible = vr; document.body.classList.toggle('vr', vr); this.objT -= dt; if (this.restore > 0 && (this.restore -= dt) <= 0) this.sObj.set(this.text || ' ');
    if (vr) { const e = new THREE.Euler().setFromQuaternion(G.camera.getWorldQuaternion(new THREE.Quaternion()), 'YXZ'); this.lag.position.lerp(G.head, 1 - Math.exp(-14 * dt)); if (this.lag.position.distanceTo(G.head) > 1.5) this.lag.position.copy(G.head); const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(clamp(e.x, -0.6, 0.6) * 0.6, e.y, 0, 'YXZ')); this.lag.quaternion.slerp(q, 1 - Math.exp(-4 * dt)); this.sObj.visible = this.objT > 0 && !!this.text && !G.menuOpen; this.sObj.material.opacity = clamp(this.objT, 0, 1); this.sSub.material.opacity = G.menuOpen ? 0.3 : 1; }
    // turn your left wrist towards you to see the job again
    const w = G.input[G.save.settings.hand === 'left' ? 'right' : 'left']; const show = vr && w.active && (!!this.text || w.isHand); this.wrist.visible = show; if (show) { this.wrist.position.copy(w.pos).add(V(0, 0.09, 0)); this.wrist.lookAt(G.head); const d = w.pos.clone().sub(G.head).normalize().dot(G.headDir); this.wrist.material.opacity = clamp((d - 0.84) * 14, 0, 1); this.wrist.visible = d > 0.84;
      // bare hands have no menu button, so tap the red one above the sign
      const o = w === G.input.left ? G.input.right : G.input.left, b = this.wBtn; b.visible = w.isHand; b.material.opacity = this.wrist.material.opacity; const near = b.visible && d > 0.88 && o.active && o.poke.distanceTo(b.getWorldPosition(V())) < 0.045; if (near && !this.wTap) this.toggle(); this.wTap = near; const c = this.wCall; c.visible = w.isHand && !!G.save.rover && !!G.level?.rover; c.material.opacity = b.material.opacity; const tap = c.visible && d > 0.88 && o.active && o.poke.distanceTo(c.getWorldPosition(V())) < 0.045; if (tap && !this.cTap) G.game.callRover(); this.cTap = tap; }
    this.updatePanel();
  }

  // ---------- menu ----------
  items() {
    const s = G.save.settings, L = [], tog = (label, k, a = 'On', b = 'Off', f) => L.push({ label, value: s[k] ? a : b, act: () => { s[k] = !s[k]; store(); f?.(); } }), vol = (label, k) => L.push({ label, value: Math.round(s[k] * 100) + '%', less: () => { s[k] = clamp(Math.round((s[k] - 0.1) * 10) / 10, 0, 1); store(); G.audio.volumes(); }, more: () => { s[k] = clamp(Math.round((s[k] + 0.1) * 10) / 10, 0, 1); store(); G.audio.volumes(); } });
    L.push({ label: 'Keep playing', big: true, act: () => this.close() }); L.push({ label: 'Blue Sky mode', value: s.blue ? 'On' : 'Off', act: () => G.game.setBlue(!s.blue) });
    L.push({ label: 'Turning', value: s.turn === 'snap' ? 'Snap' : 'Smooth', act: () => { s.turn = s.turn === 'snap' ? 'smooth' : 'snap'; store(); } }); tog('Dizzy guard (dark edges)', 'vignette'); tog('Subtitles', 'subtitles', 'On', 'Off', () => { if (!s.subtitles) this.subtitle(null); });
    L.push({ label: "Ellie's arm side", value: s.hand === 'right' ? 'Right' : 'Left', act: () => { s.hand = s.hand === 'right' ? 'left' : 'right'; store(); } }); vol('Voice', 'voice'); vol('Music', 'music'); vol('Sounds', 'sfx');
    L.push({ label: 'Ask Ellie for a hint', act: () => { this.close(); G.game.hint(); } }); if (G.save.rover && G.level?.rover) L.push({ label: 'Call the rover', act: () => { this.close(); G.game.callRover(); } }); if (G.save.seenShip && G.level?.id !== 'ship') L.push({ label: 'Go back to the ship', act: () => { this.close(); G.game.travel('ship'); } });
    if (!G.save.free) L.push({ label: 'Skip to free explore', sure: true, act: () => { this.close(); G.game.unlockAll(); } }); L.push({ label: 'Start over', sure: true, act: () => { this.close(); G.game.restart(); } }); return L;
  }
  toggle() { G.menuOpen ? this.close() : this.open(); }
  open() { if (!G.playing || G.cut) return; G.menuOpen = true; this.sure = null; G.audio.play('click'); if (this.vr) { const f = G.headDir.clone().setY(0).normalize(); this.panel.position.copy(G.head).addScaledVector(f, 1.15).add(V(0, -0.08, 0)); this.panel.lookAt(G.head); this.panel.visible = true; this.drawPanel(); } else { document.exitPointerLock?.(); this.html(); this.menuEl.classList.add('on'); } }
  close() { G.menuOpen = false; this.panel.visible = false; this.menuEl.classList.remove('on'); G.audio.play('click'); if (!this.vr && G.playing) G.renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); }
  run(i, side) { G.audio.play('click'); if (i.sure && this.sure !== i.label) { this.sure = i.label; } else { this.sure = null; side ? i[side]() : i.act?.(); } if (G.menuOpen) { this.vr ? this.drawPanel() : this.html(); } }
  html() { const box = $('#menu .list'); box.innerHTML = ''; for (const i of this.items()) { const r = document.createElement(i.more ? 'div' : 'button'); r.className = 'row' + (i.big ? ' big' : ''); const l = document.createElement('span'); l.textContent = this.sure === i.label ? 'Press again to be sure' : i.label; r.append(l); if (i.more) { const a = document.createElement('button'), v = document.createElement('em'), b = document.createElement('button'); a.textContent = '\u2212'; b.textContent = '+'; a.setAttribute('aria-label', i.label + ' down'); b.setAttribute('aria-label', i.label + ' up'); v.textContent = i.value; a.onclick = () => this.run(i, 'less'); b.onclick = () => this.run(i, 'more'); const w = document.createElement('span'); w.className = 'vol'; w.append(a, v, b); r.append(w); } else { if (i.value) { const v = document.createElement('em'); v.textContent = i.value; r.append(v); } r.onclick = () => this.run(i); } box.append(r); } }
  buildPanel() { this.tex = canvasTex(1000, 1180, () => {}); this.panel = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 1.003), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, toneMapped: false, depthTest: false })); this.panel.renderOrder = 950; this.panel.visible = false; G.scene.add(this.panel); this.dot = new THREE.Mesh(new THREE.CircleGeometry(0.009, 20), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, toneMapped: false })); this.dot.renderOrder = 951; this.dot.position.z = 0.002; this.panel.add(this.dot); }
  drawPanel() {
    const { x } = this.tex.userData, L = this.items(), W = 1000, H = 1180, top = 96, rh = (H - top - 24) / L.length; this.rows = []; x.clearRect(0, 0, W, H); x.fillStyle = 'rgba(9,22,35,.94)'; roundRect(x, 4, 4, W - 8, H - 8, 40); x.fill(); x.strokeStyle = '#5fd4e6'; x.lineWidth = 5; x.stroke(); x.fillStyle = '#eaf6ff'; x.textBaseline = 'middle'; x.font = `700 48px ${FONT}`; x.textAlign = 'center'; x.fillText('Space Ruins', W / 2, 56);
    L.forEach((i, n) => { const y = top + n * rh, hot = this.hotRow === n; x.fillStyle = i.big ? '#c4161c' : hot ? '#2a5a78' : '#143248'; roundRect(x, 34, y + 5, W - 68, rh - 10, 18); x.fill(); x.fillStyle = '#fff'; x.font = `600 38px ${FONT}`; x.textAlign = 'left'; x.fillText(this.sure === i.label ? 'Press again to be sure' : i.label, 66, y + rh / 2); if (i.more) { x.textAlign = 'center'; x.fillText('\u2212', 690, y + rh / 2); x.fillText(i.value, 790, y + rh / 2); x.fillText('+', 890, y + rh / 2); } else if (i.value) { x.textAlign = 'right'; x.fillStyle = '#7ff0e6'; x.fillText(i.value, W - 66, y + rh / 2); } this.rows.push({ y0: y, y1: y + rh, i }); }); this.tex.needsUpdate = true;
  }
  updatePanel() {
    if (!this.panel.visible) return; this.dot.visible = false; let hot = null;
    for (const h of G.input.hands) {
      if (!h.active) continue; const o = this.panel.worldToLocal(h.aimPos.clone()), d = this.panel.worldToLocal(h.aimPos.clone().add(h.aimDir)).sub(o), pk = this.panel.worldToLocal(h.poke.clone()); let p = null, poke = false; if (Math.abs(pk.z) < 0.035 && Math.abs(pk.x) < 0.43 && Math.abs(pk.y) < 0.5) { p = pk; poke = pk.z < 0.012; } else if (d.z < 0 && o.z > 0) p = o.addScaledVector(d, -o.z / d.z);
      if (!p || Math.abs(p.x) > 0.425 || Math.abs(p.y) > 0.5) { h.poked = false; continue; } this.dot.visible = true; this.dot.position.set(p.x, p.y, 0.002); const X = (p.x / 0.85 + 0.5) * 1000, Y = (0.5 - p.y / 1.003) * 1180, n = this.rows.findIndex((r) => Y >= r.y0 && Y < r.y1); hot = n; if (n >= 0 && (h.down('trig') || h.down('grab') || (h.isHand && h.down('press')) || (poke && !h.poked))) { const i = this.rows[n].i; h.used = true; h.buzz(0.6, 30); if (i.more) this.run(i, X > 790 ? 'more' : 'less'); else this.run(i); } h.poked = poke;
    }
    if (hot !== this.hotRow && G.menuOpen) { this.hotRow = hot; this.drawPanel(); }
  }
}
void wrap;
