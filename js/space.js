import * as THREE from 'three';
import { G, V, C, clamp, damp, mesh, mat, box, cyl, ball, glow, makeSign, rng, store } from './util.js';
import { loadGLB, loadTex, loadBin, loadJSON, model, planetTex } from './assets.js';
import { Level, hologram, launchRing, scatter } from './world.js';
import { makeSky, envFrom, BLUE_GLSL } from './sky.js';
import { Mission } from './missions.js';
import { Rover } from './rover.js';
import { button } from './kit.js';
import { Item, touch } from './items.js';
import { planet, star, sprite, PLANETS, STARS } from './planets.js';
import { WORLDS, PLACES } from './data.js';

// ---------- black holes: light really is bent, one ray at a time ----------
export function blackHole({ rs = 2, sky, disk = [2.7, 7.5], hot = [1.0, 0.86, 0.66], cool = [1.0, 0.36, 0.08], gain = 1, tilt = [0.2, 0, 0], galaxy = null, gdir = V(0, 0, -1), gsize = 0.5, jets = null, sun = V(0.4, 0.6, 0.5) }) {
  const steps = G.standalone ? 30 : 52, B = 12;
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false, defines: { STEPS: steps }, uniforms: { sky: { value: sky }, gal: { value: galaxy }, hasGal: { value: galaxy ? 1 : 0 }, gdir: { value: gdir.clone().normalize() }, sun: { value: sun.clone().normalize() }, gsize: { value: gsize }, c: { value: V() }, rs: { value: rs }, disk: { value: new THREE.Vector2(...disk) }, hot: { value: V(...hot) }, cool: { value: V(...cool) }, gain: { value: disk ? gain : 0 }, t: { value: 0 }, uBlue: G.blue, inv: { value: new THREE.Matrix3() }, fwd: { value: new THREE.Matrix3() } },
    vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `uniform sampler2D sky,gal;uniform vec3 c,gdir,sun,hot,cool;uniform vec2 disk;uniform float rs,t,uBlue,gain,gsize,hasGal;uniform mat3 inv,fwd;varying vec3 vW;${BLUE_GLSL}
      vec3 bg(vec3 d){vec3 s=vec3(0.);if(uBlue<.999)s=texture2D(sky,vec2(.5+atan(d.x,-d.z)*.15915494,.5+asin(clamp(d.y,-1.,1.))*.31830989)).rgb;
        if(hasGal>.5){float z=dot(d,gdir);if(z>.2){vec3 u=normalize(cross(gdir,vec3(0.,1.,0.))),v=cross(u,gdir);vec2 q=vec2(dot(d,u),dot(d,v))/z/gsize+.5;if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.)s+=texture2D(gal,q).rgb*.42;}}
        if(uBlue>.001){vec3 b=blueSky(d,sun,t);s=mix(s,b*b,uBlue);}return s;}
      void main(){vec3 rd=normalize(vW-cameraPosition),o=(cameraPosition-c)/rs;float b=dot(o,rd),q=b*b-dot(o,o)+${(B * B).toFixed(1)};if(q<0.){gl_FragColor=vec4(bg(rd),1.);
        #include <colorspace_fragment>
        return;}
        float t0=max(-b-sqrt(q),0.);vec3 p=inv*(o+rd*t0),d=inv*rd;vec3 h=cross(p,d);float h2=dot(h,h),imp=sqrt(h2);vec3 col=vec3(0.);float tr=1.;bool eaten=false;
        for(int i=0;i<STEPS;i++){float r2=dot(p,p),r=sqrt(r2);if(r<1.){eaten=true;break;}if(r>${(B + 0.5).toFixed(1)}&&dot(p,d)>0.)break;
          float s=clamp((r-.75)*.24,.07,1.5);vec3 a=-1.5*h2*p/(r2*r2*r);vec3 d1=d+a*s*.5;vec3 np=p+d1*s;float nr2=dot(np,np),nr=sqrt(nr2);d=d1-0.75*h2*np/(nr2*nr2*nr)*s;
          if(gain>.0&&p.y*np.y<0.){float k=p.y/(p.y-np.y);vec3 x=mix(p,np,k);float R=length(x.xz);if(R>disk.x&&R<disk.y){float f=(R-disk.x)/(disk.y-disk.x),an=atan(x.z,x.x),sp=t*1.6/pow(R,1.5);
            float n=fbm(vec2(R*3.4,(an+sp)*2.2))*.6+fbm(vec2(R*9.,(an+sp*1.3)*4.+9.))*.5;float dens=smoothstep(0.,.07,f)*pow(1.-f,1.25)*(.35+n*1.25);
            vec3 v=normalize(cross(vec3(0.,1.,0.),x));float dop=pow(clamp(1.-dot(v,normalize(d))*.52,.3,1.8),2.6);vec3 e=mix(hot,cool,pow(f,.55));e=mix(e,mix(vec3(1.),vec3(1.,.90,.62),f),uBlue*.75);col+=tr*e*dens*dop*gain*2.1;tr*=1.-clamp(dens*1.15,0.,.94);}}
          p=np;}
        vec3 back;if(eaten)back=mix(vec3(0.),vec3(.10,.30,.68),uBlue);else{vec3 e=normalize(fwd*d);e=normalize(mix(e,rd,smoothstep(7.,${(B - 0.3).toFixed(1)},imp)));back=bg(e);}
        col=col/(1.+max(max(col.r,col.g),col.b)*.12);col+=tr*back;gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }` });
  const g = new THREE.Group(), s = new THREE.Mesh(new THREE.SphereGeometry(rs * B, 48, 32), m); g.add(s); s.renderOrder = -5; const R = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...tilt)); m.uniforms.fwd.value.setFromMatrix4(R); m.uniforms.inv.value.setFromMatrix4(R.clone().invert());
  s.onBeforeRender = () => { m.uniforms.t.value = G.time; g.getWorldPosition(m.uniforms.c.value); };
  if (jets) for (const q of [1, -1]) { const j = new THREE.Mesh(new THREE.CylinderGeometry(rs * 2.4, rs * 0.25, rs * 16, 24, 1, true).translate(0, rs * 9, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { c: { value: new THREE.Color(jets) }, t: { value: 0 }, uBlue: G.blue }, vertexShader: 'varying vec2 vU;varying vec3 vN,vV;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: `uniform vec3 c;uniform float t,uBlue;varying vec2 vU;varying vec3 vN,vV;${BLUE_GLSL}void main(){float n=fbm(vec2(vU.x*9.,vU.y*7.-t*1.1));float a=pow(1.-vU.y,1.3)*smoothstep(0.,.04,vU.y)*pow(abs(dot(normalize(vN),normalize(vV))),1.7)*(.35+n);gl_FragColor=vec4(mix(c,vec3(1.,.95,.8),uBlue*.6)*a*.8,1.);}` })); const h = new THREE.Group(); h.rotation.set(...tilt); if (q < 0) j.rotation.x = Math.PI; j.onBeforeRender = () => { j.material.uniforms.t.value = G.time; }; j.renderOrder = -4; h.add(j); g.add(h); }
  return g;
}

// A window to somewhere else: the wormhole shows another sky, swirling at the edge.
function wormhole(r, tex) {
  const m = new THREE.ShaderMaterial({ toneMapped: false, uniforms: { sky: { value: tex }, t: { value: 0 }, uBlue: G.blue }, vertexShader: 'varying vec3 vN,vW,vC;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vC=modelMatrix[3].xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `uniform sampler2D sky;uniform float t,uBlue;varying vec3 vN,vW,vC;${BLUE_GLSL}void main(){vec3 v=normalize(vW-cameraPosition),n=normalize(vN),x=normalize(vC-cameraPosition);float k=max(dot(-v,n),0.);vec3 d=normalize(v+n*(1.-k)*(1.-k)*-1.9);float a=pow(1.-k,2.5)*2.2;d=d*cos(a)+cross(x,d)*sin(a)+x*dot(x,d)*(1.-cos(a));
      vec3 s=texture2D(sky,vec2(.5+atan(d.x,-d.z)*.15915494,.5+asin(clamp(d.y,-1.,1.))*.31830989)).rgb*1.6;vec3 b=blueSky(d,normalize(vec3(.4,.6,.5)),t*3.);s=mix(s,b*b,uBlue);float rim=pow(1.-k,2.6);float sw=fbm(n.xy*4.5+vec2(t*.3,-t*.22));s+=vec3(.12,.55,1.)*rim*(1.+sw)+vec3(.02,.09,.16)*sw*(1.-uBlue);gl_FragColor=vec4(s,1.);
      #include <colorspace_fragment>
      }` });
  const s = new THREE.Mesh(ball(r, 56), m); s.onBeforeRender = () => { m.uniforms.t.value = G.time; }; s.add(glow(0x3f9cff, r * 4.4, 0.45)); return s;
}

export class Space extends Level {
  constructor(id) { super(id); this.def = WORLDS[id] || PLACES[id]; this.zeroG = true; this.gravity = 0; this.limit = 100; this.center = V(); this.anchors = []; this.scary = []; }
  async base(id, { sun, c = 0xfff2df, e = 3, ev = 0 } = {}) {
    const t = (this.tex = await loadTex(`assets/worlds/${id}/sky.webp`, { mips: false })); this.sunColor = new THREE.Color(c); this.sunPower = e; this.exposure = 2 ** ev; this.skyColor = new THREE.Color(0x8fa6c8); this.hemiPower = 0.5; this.sun = new THREE.DirectionalLight(c, e); this.sun.position.copy(sun).normalize().multiplyScalar(100); this.hemi = new THREE.HemisphereLight(0x8fa6c8, 0x30343c, 0.5); this.group.add(this.sun, this.sun.target, this.hemi); this.sky = makeSky(t, sun); this.group.add(this.sky); this.env = envFrom(t); return t;
  }
  applyBlue() { super.applyBlue(); for (const o of this.scary) o.visible = !G.save.settings.blue; }
  async prop(name, p, s = 1, rot = [0, 0, 0], r = 0) { const o = await model(name); o.position.copy(p); o.scale.setScalar(s); o.rotation.set(...rot); this.group.add(o); if (r) this.anchors.push({ p: p.clone(), r }); return o; }
  done() { this.applyBlue(); G.scene.add(this.group); }
  // a floating way home
  hoop(p) { const g = new THREE.Group(), r = mesh(new THREE.TorusGeometry(1.7, 0.09, 12, 60), new THREE.MeshBasicMaterial({ color: 0x3aa7ff, toneMapped: false }), 0, 0, 0, g), b = new THREE.Mesh(new THREE.CircleGeometry(1.62, 48), new THREE.MeshBasicMaterial({ color: 0x4fb4ff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending })); g.add(b, glow(0x4fb4ff, 7, 0.4)); g.position.copy(p); g.visible = false; g.userData = { ring: r, beam: b }; this.group.add(g); this.ring = g; this.tick((dt) => { g.rotation.z += dt * 0.4; if (!this.ringOpen || G.cut) return; if (G.head.distanceTo(g.position) < (G.player.seat ? 3.2 : 1.9)) { this.ringOpen = false; G.game.launch(); } }); return g; }
  openRing() { this.ringOpen = true; this.ring.visible = true; }

  async load() { await this[this.id](); }

  // ---- Saturn's rings: the one mission with no ground
  async saturn() {
    const d = 'assets/worlds/saturn/'; const w = await loadJSON(d + 'world.json'); await this.base('saturn', { sun: V(w.sun.dir[0], w.sun.dir[2], -w.sun.dir[1]), e: w.sun.e, ev: w.ev }); this.limit = 105; this.center = V(8, 4, -40); const [g, ib] = await Promise.all([loadGLB(d + 'rocks.glb'), loadBin(d + 'inst.bin')]);
    scatter(this, g, new Float32Array(ib), w, { keep: (r) => Math.hypot(r[1] - 0, r[3], r[2]) > 3 + r[8] * 2, solid: false, anchor: 1.1, reach: 130 });
    try { const c = await loadGLB(d + 'crew.glb'), hm = hologram(); this.echo = []; for (const o of [...c.scene.children]) { o.traverse((n) => { if (n.isMesh) n.material = hm; }); const p = new THREE.Box3().setFromObject(o).getCenter(V()); this.group.add(o); this.echo.push(p); } this.tick(() => { hm.uniforms.t.value = G.time; }); } catch (e) { console.warn('crew', e); }
    await this.prop('rocket', V(34, 16, -95), 0.6, [0.5, 0, -0.9], 6); this.spawn = { p: V(0, -1.2, 5), yaw: 0 }; this.goalPos = V(24, 7, -66); this.anchors = this.anchors.filter((a) => a.p.distanceTo(this.goalPos) > a.r + 2.5 && a.p.distanceTo(V(0, 0, 5)) > a.r + 2); this.hoop(this.goalPos.clone().add(V(-5, 1, 6))); this.done();
  }
  // ---- outside the ship
  async deep() {
    const t = await this.base('deep', { sun: V(-0.75, 0.35, 0.55), e: 3.4 }); this.limit = 120; this.center = V(0, 0, -20); const far = await loadTex('assets/worlds/far/sky.webp', { mips: false }); this.spawn = { p: V(0, -1.2, 6), yaw: 0 };
    const st = await this.prop('station', V(-52, 12, -78), 1.35, [0.5, 0.4, 0.25]); this.anchors.push({ p: st.position.clone(), r: 9 }); this.tick((dt) => st.rotateY(dt * 0.045)); const nm = makeSign('WAYFARER', { w: 9, h: 1.6, px: 90, size: 96, bg: null, edge: null }); nm.position.set(-52, 47, -78); this.group.add(nm); this.near = [st, nm]; this.shipA = this.anchors[this.anchors.length - 1];
    const wp = V(36, -2, -50), wh = wormhole(9, far); wh.position.copy(wp); this.group.add(wh); this.far = false; let cool = 0; this.tick((dt) => { cool -= dt; if (cool < 0 && !G.cut && G.head.distanceTo(wp) < 10.2) { cool = 4; this.dive(t, far, wh); } });
    const rk = await model('rocket'); rk.scale.setScalar(0.38); const rg = new THREE.Group(); rk.rotation.x = -Math.PI / 2; rg.add(rk); const fl = glow(0xff9a4a, 6, 0.9); fl.position.z = 1.2; rg.add(fl); this.group.add(rg); this.tick(() => { const a = G.time * 0.1; rg.position.set(Math.cos(a) * 70, 10 + Math.sin(a * 2) * 9, -30 + Math.sin(a) * 70); const b = a + 0.02; rg.lookAt(Math.cos(b) * 70, 10 + Math.sin(b * 2) * 9, -30 + Math.sin(b) * 70); rg.rotateY(Math.PI); });
    // comet and a few rocks to hop between
    const co = new THREE.Group(); const nu = await model('iceroid'); nu.scale.setScalar(0.7); co.add(nu, glow(0x9fe8ff, 11, 0.8)); const tail = new THREE.Mesh(new THREE.CylinderGeometry(7, 1.2, 60, 28, 1, true).translate(0, 30, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false, vertexShader: 'varying vec2 vU;varying vec3 vN,vV;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: 'varying vec2 vU;varying vec3 vN,vV;void main(){float a=pow(1.-vU.y,2.)*pow(abs(dot(normalize(vN),normalize(vV))),1.6);gl_FragColor=vec4(vec3(.42,.72,1.)*a*.6,1.);}' })); co.add(tail); co.position.set(70, 38, -70); co.rotation.set(-0.7, 0, -1.0); this.group.add(co); this.scary.push(co);
    const r = rng(11); for (let i = 0; i < 16; i++) { const a = r() * 6.3, q = 14 + r() * 40, p = V(Math.cos(a) * q, (r() - 0.5) * 24, -22 + Math.sin(a) * q), s = 0.5 + r() * 0.9; if (p.distanceTo(wp) < 16 || p.distanceTo(V(0, 0, 6)) < 7) continue; const o = await this.prop(i % 3 ? 'asteroid' : 'iceroid', p, s, [r() * 6, r() * 6, 0]); this.anchors.push({ p, r: 1.35 * s }); const v = (r() - 0.5) * 0.2; this.tick((dt) => { o.rotateY(v * dt); }); }
    this.sceneSkies = [t, far]; this.done();
  }
  dive(t, far, wh) { G.cut = true; G.audio.play('warp'); G.player.fade(1, 0.5).then(() => { this.far = !this.far; this.sky.material.uniforms.map.value = this.far ? far : t; wh.material.uniforms.sky.value = this.far ? t : far; for (const o of this.near || []) o.visible = !this.far; this.anchors = this.far ? this.anchors.filter((q) => q !== this.shipA) : [...this.anchors, this.shipA]; G.player.place(V(0, -1.2, 6), 0); if (G.input.mode === 'desktop') { G.input.yaw = -0.6; } G.player.fade(0, 0.9); G.cut = false; G.audio.say('deep_worm', { chatter: true }); }); }
  // ---- TON 618
  async ton() {
    const t = await this.base('ton', { sun: V(0, 0.12, -1), c: 0xffc890, e: 3 }); this.limit = 42; this.spawn = { p: V(0, -1.2, 0), yaw: 0 }; const h = blackHole({ rs: 9, sky: t, sun: V(0, 0.12, -1), tilt: [0.16, 0, -0.12], jets: 0x5f9cff }); h.position.set(0, -14, -165); this.group.add(h); await this.prop('rocket', V(26, -10, -46), 0.42, [-0.6, 0, -1.1], 5); const r = rng(5); for (let i = 0; i < 9; i++) { const a = r() * 6.3, p = V(Math.cos(a) * (9 + r() * 22), (r() - 0.5) * 14, Math.sin(a) * (9 + r() * 22) - 6), s = 0.4 + r() * 0.6; await this.prop('asteroid', p, s, [r() * 6, r() * 6, 0], 1.3 * s); } this.done();
  }
  // ---- three black holes
  async bh() {
    const t = await this.base('bh', { sun: V(0.3, 0.5, 0.7), e: 2.4 }); this.limit = 46; this.center = V(0, 0, -6); this.spawn = { p: V(0, -1.2, 0), yaw: 0 }; const gal = await planetTex('g_grand'); gal.userData.shared = true; const put = (deg, dist, y, h) => { const a = (deg * Math.PI) / 180, p = V(Math.sin(a) * dist, y, -Math.cos(a) * dist); h.position.copy(p); this.group.add(h); return p; };
    put(-58, 62, 2, blackHole({ rs: 2.6, sky: t, sun: V(0.3, 0.5, 0.7), disk: [9, 9.1], gain: 0, galaxy: gal, gdir: V(-Math.sin(1.012), 0.032, -Math.cos(1.012)), gsize: 0.62 })); put(0, 64, 1, blackHole({ rs: 2.5, sky: t, sun: V(0.3, 0.5, 0.7), tilt: [0.22, 0, 0.18], hot: [1, 0.8, 0.5], cool: [1, 0.3, 0.05] })); const f = put(58, 62, 1, blackHole({ rs: 2.0, sky: t, sun: V(0.3, 0.5, 0.7), tilt: [0.3, 0, -0.1], hot: [0.9, 0.95, 1], cool: [0.35, 0.5, 1], jets: 0x8f7cff }));
    const s = star('s_blue', 6.5), sp = f.clone().add(V(27, 6, 14)); s.position.copy(sp); this.group.add(s); this.tick((dt) => s.userData.spin(dt)); this.scary.push(s); const cv = new THREE.QuadraticBezierCurve3(sp.clone().add(V(-5, -1, -2)), f.clone().add(V(14, 5, 12)), f.clone().add(V(4, 0.8, 5))), tb = new THREE.Mesh(new THREE.TubeGeometry(cv, 40, 1.0, 10), new THREE.MeshBasicMaterial({ color: 0x7fa8ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); this.group.add(tb); this.scary.push(tb);
    [['Bare black hole', -58], ['Golden giant', 0], ['Hungry one, eating a star', 58]].forEach(([n, a]) => { const q = (a * Math.PI) / 180, l = makeSign(n, { w: 2.4, h: 0.42, px: 260, size: 48 }); l.position.set(Math.sin(q) * 9, -2.4, -Math.cos(q) * 9); l.rotation.y = -q; this.group.add(l); }); const sa = planet('saturn', 1.6); sa.position.set(-9, 5, -34); this.group.add(sa); this.scary.push(sa); this.tick((dt) => sa.userData.spin(dt)); const r = rng(9); for (let i = 0; i < 8; i++) { const a = r() * 6.3, p = V(Math.cos(a) * (8 + r() * 18), (r() - 0.5) * 12 - 3, Math.sin(a) * (8 + r() * 18)), s = 0.4 + r() * 0.6; if (p.z < -4 && Math.abs(p.x) < 8) p.y = -9; await this.prop('iceroid', p, s, [r() * 6, r() * 6, 0], 1.3 * s); } this.done();
  }
  // ---- the museum has a floor, so you can throw things
  async museum() {
    const t = await this.base('bh', { sun: V(0.5, 0.8, 0.6), e: 2.6 }); this.zeroG = false; this.gravity = 3; this.limit = 60; this.noGrapple = true; this.hemi.intensity = this.hemiPower = 1.5; const R = 11.5; this.spawn = { p: V(0, 0, 4), yaw: 0 }; this.bound = (p) => { const r = Math.hypot(p.x, p.z); if (r > R - 0.5) { p.x *= (R - 0.5) / r; p.z *= (R - 0.5) / r; } return p; }; void t;
    mesh(cyl(R, R - 0.6, 0.4, 72), mat(0x3b4048, { m: 0.2, r: 0.35 }), 0, -0.2, 0, this.group); for (const [a, b, c] of [[R - 0.35, R, C.red], [R - 0.55, R - 0.45, C.white], [2.9, 3.05, C.white]]) { const q = mesh(new THREE.RingGeometry(a, b, 80).rotateX(-Math.PI / 2), mat(c, { r: 0.4 }), 0, 0.006, 0, this.group); void q; } for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.2832; mesh(cyl(0.02, 0.02, 0.95, 8), mat(C.metal, { m: 0.8 }), Math.cos(a) * (R - 0.18), 0.48, Math.sin(a) * (R - 0.18), this.group); } const rl = mesh(new THREE.TorusGeometry(R - 0.18, 0.04, 8, 90).rotateX(Math.PI / 2), mat(C.white, { r: 0.3 }), 0, 0.96, 0, this.group); void rl;
    const names = { lava: '55 Cancri e', veyra: 'Veyra', thalassa: 'Thalassa', moon: 'The Moon' }, all = [...PLANETS, 'flat']; const ped = cyl(0.2, 0.28, 0.95, 24); all.forEach((id, i) => {
      const a = (i / all.length) * Math.PI * 2 + 0.17, x = Math.sin(a) * 7.4, z = -Math.cos(a) * 7.4; mesh(ped, mat(C.white, { r: 0.45 }), x, 0.475, z, this.group); mesh(cyl(0.21, 0.21, 0.04, 24), mat(C.red), x, 0.93, z, this.group); this.solid(x, z, 0.3); let o; if (id === 'flat') { o = new THREE.Group(); mesh(cyl(0.19, 0.15, 0.03, 40), mat(0x3f7fd0, { r: 0.5 }), 0, 0, 0, o); const top = mesh(new THREE.CircleGeometry(0.185, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.8 }), 0, 0.0165, 0, o); planetTex('p_earth').then((q) => { top.material.map = q; top.material.needsUpdate = true; }); mesh(ball(0.03), mat(0xffe08a, { e: 1 }), 0.06, 0.16, 0, o); } else o = planet(id, id === 'saturn' || id === 'veyra' || id === 'uranus' ? 0.12 : 0.17, { spin: 0.35 });
      o.position.set(x, 1.3, z); this.group.add(o); let idle = 0; const it = new Item(o, { r: 0.18, tag: 'planet', onGrab: () => { idle = 0; if (id === 'flat') G.game.egg('flat'); } }); it.home = o.position.clone(); this.tick((dt) => { o.userData.spin?.(dt); if (it.held || G.ellie.cargo === it) { idle = 0; return; } const off = o.position.distanceTo(it.home); if (off > 0.05) { idle += dt; if (idle > 7) { o.position.lerp(it.home, 1 - Math.exp(-3 * dt)); it.vel.set(0, 0, 0); it.rest = true; o.quaternion.slerp(new THREE.Quaternion(), 0.05); } } }); const l = makeSign(id === 'flat' ? 'Flat Earth (comedy)' : names[id] || id[0].toUpperCase() + id.slice(1), { w: 0.42, h: 0.1, px: 1000, size: 50, edge: null }); l.position.set(x * 0.962, 0.8, z * 0.962); l.rotation.set(-0.35, -a, 0, 'YXZ'); this.group.add(l); });
    Object.keys(STARS).forEach((id, i, L) => { const a = (i / L.length) * Math.PI * 2 + 0.39, s = star(id, id === 's_white' || id === 's_pulsar' ? 0.9 : 1.6), p = V(Math.sin(a) * 19, 4.4, -Math.cos(a) * 19); s.position.copy(p); this.group.add(s); this.tick((dt) => s.userData.spin(dt)); const l = makeSign(STARS[id], { w: 2.4, h: 0.4, px: 240, size: 48, edge: null }); l.position.set(p.x, 2, p.z); l.rotation.y = -a; this.group.add(l); });
    [['g_spiral', 0.0, 17], ['n_pink', 1.6, 24], ['g_grand', 3.1, 18], ['n_teal', 4.7, 24]].forEach(([id, a, s]) => { const q = sprite(id, s, id[0] === 'g' ? 0x8c8c8c : 0xffffff); q.position.set(Math.sin(a) * 48, 21, -Math.cos(a) * 48); this.group.add(q); this.scary.push(q); }); const au = await this.prop('astronaut', V(0, 0.36, -1.1), 1); void au; mesh(cyl(0.7, 0.8, 0.36, 36), mat(C.white, { r: 0.4 }), 0, 0.18, -1.1, this.group); this.solid(0, -1.1, 0.8); await this.prop('rocket', V(-1.9, 0.02, -1.9), 0.05); this.solid(-1.9, -1.9, 0.5); this.solid(1.9, -1.9, 0.5); await this.prop('station', V(1.9, 1.3, -1.9), 0.02, [0.5, 0, 0.3]); mesh(cyl(0.2, 0.28, 0.8, 24), mat(C.white), 1.9, 0.4, -1.9, this.group); this.done();
  }
}

export async function startSpace(L, story) {
  if (L.id !== 'saturn') {
    if (L.zeroG) { const p = { deep: V(-7, 0, 1), ton: V(-7, 0, 3), bh: V(0, 0, 10) }[L.id]; L.hoop(p).lookAt(L.spawn.p.x, 0, L.spawn.p.z); } else { const g = launchRing(); g.position.set(0, 0, 9); L.group.add(g); L.ring = g; L.tick(() => { if (!L.ringOpen || G.cut) return; if (Math.hypot(G.head.x, G.head.z - 9) < 1.3) { L.ringOpen = false; G.game.launch(); } }); L.openRing = () => { L.ringOpen = true; g.userData.beam.visible = true; }; } L.openRing();
  }
  const m = (L.mission = new Mission(L)), S = G.save; m.free = !story; m.step = story && S.step?.id === L.id ? S.step.n : 0;
  // no ground here, so the rover flies
  if (L.zeroG) { m.rover = L.rover = await Rover.make(0, 0, 0); if (!L.alive) return; m.rover.hide(); m.rover.ready = true; L.tick((dt) => m.rover.update(dt)); }
  if (L.id === 'saturn') {
    const lv = await import('./levels/saturn.js'); if (!L.alive) return; const s = (L.play = await lv.build(m)); if (!L.alive) return; if (story) { m.run((q) => lv.default(q, s)); return; }
    L.openRing(); m.goal('Explore! Float into the blue ring to go back', () => L.ring.position.clone(), 'hint_ring'); G.audio.say('free_world'); const again = makeSign('Play this world again', { w: 1.1, h: 0.2, px: 700, size: 62 }), p = V(1.8, 0.2, 2.6), b = button(L, p, 'Play this world again', () => { b.off(); again.removeFromParent(); b.g.removeFromParent(); L.ringOpen = false; L.ring.visible = false; m.step = 0; m.got = false; m.run((q) => lv.default(q, s)); }, 0x35c06a, L.group); b.g.rotation.x = 1.1; again.position.copy(p).y += 0.35; L.group.add(again); L.tick(() => again.lookAt(G.head)); return;
  }
  const T = { deep: 'Fly to the big blue wormhole', ton: 'Enjoy the view. The blue ring takes you home', bh: 'Enjoy the view. The blue ring takes you home', museum: 'Pick up a planet! The blue ring takes you home' }; m.goal(T[L.id], L.id === 'deep' ? () => V(36, -2, -50) : null, 'hint_none'); m.tell(L.id + '_arrive');
}
void box; void store; void clamp; void damp; void touch;
