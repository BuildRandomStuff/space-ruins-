import * as THREE from 'three';
import { G, V, clamp, damp, mesh, mat, C, box, cyl, ball, glow, blob, disposeTree, rng } from './util.js';
import { loadTex, loadJSON, loadBin, loadGLB, model } from './assets.js';
import { makeSky, envFrom, blueEnvironment, BLUE_GLSL } from './sky.js';
import { WORLDS } from './data.js';

// ---------- things every place shares ----------
export class Level {
  constructor(id) { this.id = id; this.group = new THREE.Group(); this.ticks = []; this.solids = new Map(); this.alive = true; this.zeroG = false; this.gravity = 3; this.spawn = { p: V(), yaw: 0 }; this.hazards = []; this.limit = 330; }
  tick(f) { this.ticks.push(f); return f; }
  update(dt) { for (const f of this.ticks) f(dt); this.sky?.position.copy(G.head); }
  height() { return 0; }
  normal(x, z) { const e = 0.6, h = this.height(x, z); return V(h - this.height(x + e, z), e, h - this.height(x, z + e)).normalize(); }
  // round obstacles, stored in a coarse grid
  solid(x, z, r, y0 = -1e3, y1 = 1e3) { const s = { x, z, r, y0, y1 }; const a = Math.floor((x - r) / 8), b = Math.floor((x + r) / 8), c = Math.floor((z - r) / 8), d = Math.floor((z + r) / 8); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const k = i + ',' + j; if (!this.solids.has(k)) this.solids.set(k, []); this.solids.get(k).push(s); } return s; }
  push(p, rad, y = 0, small = 0) { const L = this.solids.get(Math.floor(p.x / 8) + ',' + Math.floor(p.z / 8)); if (L) for (const s of L) { if (s.off || s.r < small || y > s.y1 || y + 1.4 < s.y0) continue; const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), m = s.r + rad; if (d < m && d > 1e-4) { p.x = s.x + (dx / d) * m; p.z = s.z + (dz / d) * m; } }
    for (const s of this.movers || []) { if (s.off || y > s.y1 || y + 1.4 < s.y0) continue; const h = s.h + rad, dx = p.x - s.x, dz = p.z - s.z; if (Math.abs(dx) < h && Math.abs(dz) < h) { if (Math.abs(dx) > Math.abs(dz)) p.x = s.x + Math.sign(dx) * h; else p.z = s.z + Math.sign(dz) * h; } } return p; } // movers: square blocks that slide about
  road(x, z) { return this.height(x, z); }
  // the nearest safe, flat, open place to (x, z) with r metres of room
  flat(x, z, r = 2.5, max = 70) {
    let best = null, bs = 1e9; for (let d = 0; d <= max; d += 2) for (let k = 0, n = d ? Math.ceil(d * 1.6) : 1; k < n; k++) { const a = (k / n) * 6.2832, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (Math.hypot(X, Z) > this.limit - 14) continue; const h = this.road(X, Z); let lo = h, hi = h, bad = false; for (let i = 0; i < 12 && !bad; i++) { const q = r * (i % 2 ? 1 : 0.55), A = (i / 12) * 6.2832, u = X + Math.cos(A) * q, v = Z + Math.sin(A) * q, y = this.road(u, v); lo = Math.min(lo, y); hi = Math.max(hi, y); if (this.isHot?.(u, y, v) || (this.waterY !== undefined && y < this.waterY + 0.25)) bad = true; } if (bad) continue; const p = this.push({ x: X, z: Z }, r * 0.8, h, 0.45); if (Math.hypot(p.x - X, p.z - Z) > 0.01) continue; const s = d * 0.05 + ((hi - lo) / r) * 9; if (s < bs) { bs = s; best = V(X, h, Z); } if (best && d > 24 && bs < 3) return best; } return best || V(x, this.road(x, z), z);
  }
  // what does Ellie's arm hit along a ray?
  ray(o, d, max = 40) {
    max = Math.min(max, this.armRange || 99);
    let best = null; const st = 0.35;
    if (!this.zeroG) for (let t = 0.8; t < max; t += st + t * 0.012) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; const g = this.height(x, z, y); if (y < g) { best = { t, p: V(x, g, z) }; break; } }
    for (const p of this.platforms || []) { if (!p.float || p.off) continue; const t = clamp((p.x - o.x) * d.x + (p.y - o.y) * d.y + (p.z - o.z) * d.z, 0, max), q = V(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t); if (t > 1 && Math.hypot(q.x - p.x, q.z - p.z) < p.r + 0.3 && Math.abs(q.y - p.y) < 0.6 + p.r * 0.35 && (!best || t < best.t + 1)) best = { t, p: V(p.x, p.y, p.z), platform: p }; }
    for (const a of this.anchors || []) { const c = a.p, t = clamp((c.x - o.x) * d.x + (c.y - o.y) * d.y + (c.z - o.z) * d.z, 0, max); const q = V(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t), r = a.r + t * 0.03; if (q.distanceTo(c) < r && (!best || t < best.t)) best = { t, p: c.clone().addScaledVector(d, -Math.min(a.r, 1.2)), anchor: a }; }
    return best;
  }
  applyBlue() { const b = G.save.settings.blue; G.scene.environment = b ? blueEnvironment().texture : this.env?.texture || null; if (this.sun) { this.sun.color.set(b ? 0xfff3dc : this.sunColor); this.sun.intensity = b ? 3 : this.sunPower; } if (this.hemi) { this.hemi.color.set(b ? 0xbfe0ff : this.skyColor); this.hemi.intensity = b ? 2.2 : this.hemiPower; } G.renderer.toneMappingExposure = b ? 1.15 : this.exposure || 1; }
  dispose() { this.alive = false; G.scene.remove(this.group); disposeTree(this.group); this.env?.dispose(); }
}

const noiseTex = (() => { let t; return () => { if (t) return t; const n = 256, d = new Uint8Array(n * n * 4), r = rng(7), g = []; for (const c of [16, 32, 64, 128]) { const a = new Float32Array(c * c); for (let i = 0; i < a.length; i++) a[i] = r(); g.push([c, a]); }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0, w = 0.5; for (const [c, a] of g) { const fx = (x / n) * c, fy = (y / n) * c, ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, q = fy - iy, s = (i, j) => a[(j % c) * c + (i % c)]; v += w * ((s(ix, iy) * (1 - u) + s(ix + 1, iy) * u) * (1 - q) + (s(ix, iy + 1) * (1 - u) + s(ix + 1, iy + 1) * u) * q); w *= 0.62; } v = v / 1.2 + (r() - 0.5) * 0.14; const k = (y * n + x) * 4, b = clamp(v * 255, 0, 255); d[k] = d[k + 1] = d[k + 2] = b; d[k + 3] = 255; }
  t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.userData.shared = true; t.needsUpdate = true; return t; }; })();

// The helmet lamp lights the ground where the sun does not reach (rover headlights when you drive).
G.lamp = { p: { value: V(0, -999, 0) }, d: { value: V(0, 0, -1) }, i: { value: 0 } };
const lampColor = (t) => { const m = Math.max(...t); return m < 0.02 ? new THREE.Color(0.3, 0.3, 0.32) : new THREE.Color(...t.map((v) => 0.05 + (v / m) * 0.27)); };
function aimLamp(dt) { const L = G.lamp, r = G.player.seat, on = G.save.settings.blue ? 0 : r ? 2.1 : 1; if (r) { L.p.value.copy(r.tilt.localToWorld(V(0, 1.25, -1.7))); L.d.value.set(0, -0.12, -1).transformDirection(r.tilt.matrixWorld); } else { L.p.value.copy(G.head).y += 0.12; L.d.value.lerp(V(0, -0.22, 0).add(G.headDir).normalize(), 1 - Math.exp(-14 * dt)).normalize(); } L.i.value = damp(L.i.value, on, 5, dt); }

function groundMaterial(map, w) {
  return new THREE.ShaderMaterial({
    toneMapped: false, uniforms: { map: { value: map }, noise: { value: noiseTex() }, uBlue: G.blue, tint: { value: new THREE.Color(...w.tint) }, lampC: { value: lampColor(w.tint) }, lampP: G.lamp.p, lampD: G.lamp.d, lampI: G.lamp.i },
    vertexShader: 'varying vec2 vU;varying vec3 vP;varying float vD;void main(){vU=uv;vP=position;vec4 e=modelViewMatrix*vec4(position,1.);vD=length(e.xyz);gl_Position=projectionMatrix*e;}',
    fragmentShader: `uniform sampler2D map,noise;uniform float uBlue,lampI;uniform vec3 tint,lampC,lampP,lampD;varying vec2 vU;varying vec3 vP;varying float vD;
      void main(){vec3 c=texture2D(map,vU).rgb;
        float k=exp(-vD*.075),n=.5;if(k>.02){n=texture2D(noise,vP.xz*.42).r*.55+texture2D(noise,vP.zx*2.3+.37).r*.45;c*=mix(1.,.62+n*.76,k*.9);}
        if(lampI>.001){vec3 L=lampP-vP;float d=length(L);L/=d;float cone=smoothstep(.70,.97,dot(-L,lampD));if(cone>0.){vec3 N=normalize(cross(dFdx(vP),dFdy(vP)));if(N.y<0.)N=-N;float l=dot(c,vec3(.3,.59,.11));c+=lampC*lampI*cone*(.25+.75*max(dot(N,L),0.))*(.55+n*.9)*exp(-l*9.)/(1.+d*d*.012);}}
        if(uBlue>.001){float l=dot(c,vec3(.3,.59,.11));vec3 b=c*1.02+mix(tint,vec3(.55,.75,1.),.35)*(.30*exp(-l*2.2));b=mix(b,vec3(.36,.58,.90),1.-exp(-vD*.00028));c=mix(c,b,uBlue);}
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
}

// Lava, liquid methane and glowing water
export function liquid(kind, size, skyTex) {
  const m = new THREE.ShaderMaterial({
    toneMapped: false, uniforms: { t: { value: 0 }, noise: { value: noiseTex() }, uBlue: G.blue, sky: { value: skyTex }, kind: { value: { lava: 0, methane: 1, glow: 2 }[kind] } },
    vertexShader: 'varying vec3 vP;varying vec3 vV;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vV=w.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `uniform sampler2D noise,sky;uniform float t,uBlue,kind;varying vec3 vP;varying vec3 vV;${BLUE_GLSL}
      vec3 skyc(vec3 d){return texture2D(sky,vec2(.5+atan(d.x,-d.z)*.15915494,.5+asin(clamp(d.y,-1.,1.))*.31830989)).rgb;}
      void main(){vec3 c;float D=length(vV);vec2 p=vP.xz;
        if(kind<.5){vec2 q=p*.045;float a=texture2D(noise,q+t*.0035).r,b=texture2D(noise,q*2.7-t*.006+a*.35).r;float cr=1.-smoothstep(.0,.085,abs(a+b*.6-.80));float hot=smoothstep(.56,.80,texture2D(noise,q*.33-t*.002).r);
          c=mix(vec3(.018,.010,.008)+b*.03,vec3(1.,.30,.035)*1.2,clamp(cr*.95+hot*.75,0.,1.));c+=vec3(1.,.55,.12)*pow(cr,4.)*.7;c=mix(c,vec3(.75,.24,.06),1.-exp(-D*.0011));}
        else{vec3 v=vV/D;vec2 e=vec2(texture2D(noise,p*.11+t*.012).r,texture2D(noise,p*.13-t*.010).r)-.5;vec3 n=normalize(vec3(e.x*.10,1.,e.y*.10));vec3 r=reflect(v,n);r.y=abs(r.y);float f=.12+.88*pow(1.-max(dot(-v,n),0.),4.);
          vec3 s=skyc(r);if(uBlue>.001){vec3 b=blueSky(r,normalize(vec3(.4,.6,-.5)),t);s=mix(s,b*b,uBlue);}
          vec3 base=kind<1.5?vec3(.030,.014,.004):vec3(.0,.13,.15)+vec3(.02,.42,.42)*pow(texture2D(noise,p*.06+t*.004).r,3.)*1.6;base=mix(base,base+vec3(.02,.12,.22),uBlue);c=mix(base,s,f);}
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), m); o.onBeforeRender = () => { m.uniforms.t.value = G.time; }; return o;
}

export function hologram(color = 0x66d9ff) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { c: { value: new THREE.Color(color) }, t: { value: 0 }, on: { value: 0.75 } },
    vertexShader: '#include <common>\nvarying vec3 vN,vV;varying float vY;void main(){vec4 w=modelMatrix*vec4(position,1.);vY=w.y;vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: 'uniform vec3 c;uniform float t,on;varying vec3 vN,vV;varying float vY;void main(){float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),1.6);float s=.72+.28*sin(vY*90.-t*5.);float g=.94+.06*sin(t*31.);gl_FragColor=vec4(c*(.14+f*.95)*s*g*on,1.);}' });
}

export function beam(color = 0x7fe9ff, h = 160, r = 0.9) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { c: { value: new THREE.Color(color) }, t: { value: 0 } }, vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 c;uniform float t;varying vec2 vU;void main(){float a=pow(1.-vU.y,1.7)*(.42+.12*sin(vU.y*60.-t*4.));gl_FragColor=vec4(c*a,1.);}' });
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20, 1, true).translate(0, h / 2, 0), m); o.onBeforeRender = () => { m.uniforms.t.value = G.time; }; o.frustumCulled = false; return o;
}

// The launch ring: step in to fly back to the big ship.
export function launchRing() {
  const g = new THREE.Group(); mesh(cyl(1.7, 1.8, 0.1, 40), mat(C.dark, { m: 0.6 }), 0, 0.05, 0, g); const r = mesh(new THREE.TorusGeometry(1.5, 0.07, 10, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3aa7ff, toneMapped: false }), 0, 0.14, 0, g); const b = beam(0x4fb4ff, 60, 1.35); g.add(b); g.userData = { ring: r, beam: b }; b.visible = false; return g;
}

const PROP = [['Rocket', 'rocket', 4.6], ['Lunar Lander', 'lander', 2.6], ['Ice Lander', 'lander', 2.6], ['Pluto Lander', 'lander', 2.6], ['Habitat', 'habitat', 6.6], ['Lake Outpost', 'habitat', 6.6], ['Solar Relay', 'satellite', 1.6], ['Mission Flag', 'flag', 0.08]];
export const bpos = (p) => V(p[0], p[2], -p[1]);
export const bquat = (q) => new THREE.Quaternion(q[1], q[3], -q[2], q[0]);

// A very cheap stand-in for a rock that is far away: 80 triangles that hug the original.
export function lowPoly(geo) {
  const p = geo.attributes.position, c = geo.attributes.color, ico = new THREE.IcosahedronGeometry(1, 1), q = ico.attributes.position, P = [], K = []; for (let i = 0; i < q.count; i++) { let b = 0, bd = -1e9; for (let j = 0; j < p.count; j++) { const d = p.getX(j) * q.getX(i) + p.getY(j) * q.getY(i) + p.getZ(j) * q.getZ(i); if (d > bd) { bd = d; b = j; } } P.push(p.getX(b), p.getY(b), p.getZ(b)); if (c) K.push(c.getX(b), c.getY(b), c.getZ(b)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (c) g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.computeVertexNormals(); return g;
}
// A light copy of a plant for far away: nearby corners merge into one, and thin stems become flat slivers.
export function lightPlant(geo, cells = 9) {
  const g0 = geo.index ? geo.toNonIndexed() : geo, p = g0.attributes.position, c = g0.attributes.color; g0.computeBoundingBox(); const lo = g0.boundingBox.min, size = g0.boundingBox.getSize(V()), step = Math.max(size.x, size.y, size.z) / cells, cell = new Map(), key = [];
  for (let i = 0; i < p.count; i++) { const k = [p.getX(i) - lo.x, p.getY(i) - lo.y, p.getZ(i) - lo.z].map((x) => Math.round(x / step)).join(); key.push(k); let e = cell.get(k); if (!e) cell.set(k, (e = { v: V(), n: 0 })); e.v.x += p.getX(i); e.v.y += p.getY(i); e.v.z += p.getZ(i); e.n++; } for (const e of cell.values()) e.v.divideScalar(e.n);
  const P = [], K = [], seen = new Set(), edges = new Set(), stems = new Map(), pair = (a, b) => (a < b ? a + '|' + b : b + '|' + a), put = (v, i) => { P.push(v.x, v.y, v.z); if (c) K.push(c.getX(i), c.getY(i), c.getZ(i)); };
  for (let i = 0; i < p.count; i += 3) { const k = [key[i], key[i + 1], key[i + 2]], u = [...new Set(k)]; if (u.length === 3) { const id = [...u].sort().join('|'); if (seen.has(id)) continue; seen.add(id); k.forEach((q, j) => { edges.add(pair(q, k[(j + 1) % 3])); put(cell.get(q).v, i + j); }); } else if (u.length === 2) stems.set(pair(u[0], u[1]), [u[0], u[1], i]); }
  for (const [id, [a, b, i]] of stems) { if (edges.has(id)) continue; const A = cell.get(a).v, B = cell.get(b).v, w = V(step * 0.09, 0, step * 0.05); for (const s of [1, -1]) { put(A.clone().addScaledVector(w, s), i); put(A.clone().addScaledVector(w, -s), i); put(B, i); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (c) g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.computeVertexNormals(); return g;
}
// Rocks, crystals and plants: detailed when close to where you start, cheap when far away.
export function scatter(L, g, A, w, { keep, solid = true, anchor = 0.8, reach = 1e9 }) {
  const srcs = w.inst.map((n, k) => g.scene.getObjectByName(('SRC_' + n).replace(/\s/g, '_')) || g.scene.children[k]), sizes = srcs.map((o) => { o?.geometry?.computeBoundingSphere(); return (o?.geometry?.boundingSphere.radius || 0.5) * 2; }); const by = w.inst.map(() => [[], []]), m = new THREE.Matrix4(), q = new THREE.Quaternion(), lodAt = G.standalone ? 0.075 : 0.035, tri = srcs.map((o) => (o?.geometry ? (o.geometry.index || o.geometry.attributes.position).count / 3 : 0)), plantAt = G.standalone ? 9 : 40;
  // on a headset, worlds with too many rocks lose their smallest far ones until the rest is cheap enough to draw
  let less = 1; if (solid && G.standalone) for (; less < 6; less *= 1.15) { let sum = 0; for (let i = 0; i < A.length; i += 11) { const r = A.subarray(i, i + 11), size = r[8] * sizes[r[0]], d = Math.hypot(r[1], r[2]); if (keep(r, size / less)) sum += size / Math.max(d - 22, 3) < lodAt * less ? Math.min(80, tri[r[0]]) : tri[r[0]]; } if (sum < 170000) break; }
  for (let i = 0; i < A.length; i += 11) { const r = A.subarray(i, i + 11), size = r[8] * sizes[r[0]]; if (!keep(r, size / less)) continue; const dist = Math.hypot(r[1], r[2], solid ? 0 : r[3]); by[r[0]][size / Math.max(dist - 22, 3) < lodAt * less || (dist > plantAt && /Plant/.test(w.inst[r[0]])) || (dist > plantAt * 2 && size < 3 && /Crystal/.test(w.inst[r[0]])) ? 1 : 0].push(r); }
  by.forEach((LL, k) => {
    const src = srcs[k]; if (!src) return; const cr = /Crystal/.test(w.inst[k]), pl = /Plant/.test(w.inst[k]), ice = /Ice/.test(w.inst[k]) && !solid;
    const mt = cr ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, flatShading: true }) : new THREE.MeshLambertMaterial({ vertexColors: true }); void ice;
    if (cr || pl) mt.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=diffuseColor.rgb*${cr ? '0.55' : '0.35'};`); };
    const R = src.geometry.boundingSphere;
    LL.forEach((list, far) => {
      if (!list.length) return; const im = new THREE.InstancedMesh(far && pl ? lightPlant(src.geometry) : far && cr ? lightPlant(src.geometry, 13) : far ? lowPoly(src.geometry) : src.geometry, mt, list.length);
      list.forEach((r, i) => { const p = V(r[1], r[3], -r[2]), s = V(r[8], r[10], r[9]); q.set(r[4], r[6], -r[5], r[7]); m.compose(p, q, s); im.setMatrixAt(i, m); const rr = R.radius * Math.max(r[8], r[9]); if (solid) { if (rr > 0.45 && !pl) { const c = R.center.clone().applyMatrix4(m); if (c.y + rr * 0.6 > L.ground0(c.x, c.z) + 0.35) { L.solid(c.x, c.z, rr * (cr ? 0.45 : 0.62), c.y - rr, c.y + rr * 0.55); if (rr > anchor) L.anchors.push({ p: c, r: rr * 0.8 }); } } } else if (rr > anchor && p.length() < reach) L.anchors.push({ p: R.center.clone().applyMatrix4(m), r: rr * 0.8 }); });
      im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); L.group.add(im);
    });
  });
}

// ---------- a walkable planet, built from the Blender bake ----------
// The lava map is sampled from a coarser mesh, which leaves thin gaps: grow it by one cell, then shrink it back.
function closeGaps(a, n) { const pass = (s, any) => { const o = new Uint8Array(s.length); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let v = any ? 0 : 1; for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) { const q = Math.min(n - 1, Math.max(0, j + y)) * n + Math.min(n - 1, Math.max(0, i + x)); if (any) v |= s[q] ? 1 : 0; else v &= s[q] ? 1 : 0; } o[j * n + i] = v; } return o; }; return pass(pass(a, true), false); }

export class Surface extends Level {
  constructor(id) { super(id); this.def = WORLDS[id]; this.gravity = this.def.g; this.limit = this.def.limit || 330; }
  async load() {
    const d = `assets/worlds/${this.id}/`, G0 = this.group;
    const [w, hb, ...tx] = await Promise.all([loadJSON(d + 'world.json'), loadBin(d + 'heights.bin'), loadTex(d + 'sky.webp', { mips: false }), ...[0, 1, 2, 3].map((i) => loadTex(d + `t${i}.webp`))]);
    if (!this.alive) return; const sky = tx.shift(); this.w = w; const H = new Float32Array(hb); this.win = []; let off = 0;
    for (const [W, N] of w.win) { this.win.push({ W, N, s: (2 * W) / (N - 1), h: H.subarray(off, off + N * N) }); off += N * N; }
    this.win.forEach((q, i) => { const m = new THREE.Mesh(this.ground(q, this.win[i - 1]), groundMaterial(tx[i], w)); m.matrixAutoUpdate = false; m.frustumCulled = i < 1; m.renderOrder = i === 0 ? -1 : 0; G0.add(m); });
    this.sunDir = bpos(w.sun.dir).normalize(); this.sunColor = new THREE.Color(...w.sun.c); this.sunPower = w.sun.e; this.exposure = 2 ** (w.ev || 0); this.skyColor = new THREE.Color(...w.skyAvg); this.hemiPower = 2.4;
    this.sun = new THREE.DirectionalLight(this.sunColor, this.sunPower); this.sun.position.copy(this.sunDir).multiplyScalar(100); this.hemi = new THREE.HemisphereLight(this.skyColor, new THREE.Color(...w.tint), this.hemiPower); this.fill = new THREE.AmbientLight(0xffffff, 0.12); G0.add(this.sun, this.sun.target, this.hemi, this.fill);
    this.sky = makeSky(sky, this.sunDir); G0.add(this.sky); this.env = envFrom(sky);
    if (w.water) { this.waterY = w.water.z; this.liquid = w.water.kind; const l = (this.sea = liquid(w.water.kind, 11000, sky)); l.position.y = w.water.z; G0.add(l); }
    if (w.hazard) this.hazard = closeGaps(new Uint8Array(await loadBin(d + 'hazard.bin')), w.hazard);
    await Promise.all([this.rocks(d, w), this.crew(d), this.props(w)]);
    const s = this.def.spawn; this.spawn = { p: V(s[0], this.height(s[0], s[1]), s[1]), yaw: s[2] || 0 };
    this.tick(aimLamp); this.applyBlue(); G.scene.add(G0);
  }
  ground(q, inner) {
    const { W, N, s, h } = q, P = [], U = [], I = [], put = (i, j, dy = 0) => { const x = -W + i * s, y = -W + j * s; let z = h[j * N + i]; if (inner && Math.abs(x) < inner.W - 0.01 && Math.abs(y) < inner.W - 0.01) z -= s * 0.12; P.push(x, z + dy, -y); U.push((x + W) / (2 * W), (y + W) / (2 * W)); };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) put(i, j);
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { if (inner) { const x0 = -W + i * s, y0 = -W + j * s, e = inner.W - 0.01; if (x0 > -e && x0 + s < e && y0 > -e && y0 + s < e) continue; } const a = j * N + i, b = a + 1, c = a + N, d = c + 1; I.push(a, b, d, a, d, c); }
    // skirts hide the seams between rings
    const edge = []; for (let i = 0; i < N; i++) edge.push([i, 0]); for (let j = 1; j < N; j++) edge.push([N - 1, j]); for (let i = N - 2; i >= 0; i--) edge.push([i, N - 1]); for (let j = N - 2; j >= 0; j--) edge.push([0, j]);
    const base = P.length / 3; for (const [i, j] of edge) put(i, j, -s * 1.5 - 1); for (let k = 0; k < edge.length - 1; k++) { const a = edge[k][1] * N + edge[k][0], b = edge[k + 1][1] * N + edge[k + 1][0]; I.push(a, base + k, b, b, base + k, base + k + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
  }
  sample(q, x, y) { const { W, N, s, h } = q, fx = clamp((x + W) / s, 0, N - 1.001), fy = clamp((y + W) / s, 0, N - 1.001), i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, a = h[j * N + i], b = h[j * N + i + 1], c = h[(j + 1) * N + i], d = h[(j + 1) * N + i + 1]; return u > v ? a + (b - a) * u + (d - b) * v : a + (d - c) * u + (c - a) * v; }
  ground0(x, z) { const y = -z, a = Math.max(Math.abs(x), Math.abs(y)); return this.sample(a < this.win[0].W ? this.win[0] : a < this.win[1].W ? this.win[1] : this.win[2], x, y); }
  // the ground plus any ramps built on it
  road(x, z) { let h = this.ground0(x, z); for (const r of this.ramps || []) { const y = r(x, z); if (y > h) h = y; } return h; }
  // Floating platforms only count from above, so you can walk underneath them. y is where your feet are.
  height(x, z, y) { let h = this.road(x, z); for (const p of this.platforms || []) if (!p.off && Math.hypot(x - p.x, z - p.z) < p.r && !(p.float && y !== undefined && y < p.y - 0.8)) h = Math.max(h, p.y); return h; }
  under(x, z, y) { let b = null; for (const p of this.platforms || []) if (!p.off && Math.abs(p.y - y) < 0.4 && Math.hypot(x - p.x, z - p.z) < p.r) b = p; return b; }
  isHot(x, y, z) {
    if (this.liquid === 'lava' && y < this.waterY + 0.35 && this.height(x, z) < this.waterY + 0.1) return true;
    if (this.hazard) { const W = this.win[1].W, n = this.w.hazard; const i = Math.floor(((x + W) / (2 * W)) * n), j = Math.floor(((-z + W) / (2 * W)) * n); if (i >= 0 && j >= 0 && i < n && j < n && this.hazard[j * n + i] && y < this.height(x, z) + 0.3 && !(this.platforms || []).some((p) => Math.hypot(x - p.x, z - p.z) < p.r)) return true; }
    return false;
  }
  async rocks(d, w) {
    const [g, ib] = await Promise.all([loadGLB(d + 'rocks.glb'), loadBin(d + 'inst.bin')]); this.anchors = this.anchors || []; const near = G.standalone ? 0.022 : 0.012;
    scatter(this, g, new Float32Array(ib), w, { solid: true, anchor: 0.8, keep: (r, size) => size / Math.max(Math.hypot(r[1], r[2]) - 25, 4) >= near && !(this.def.clear || []).some(([x, z, rr]) => Math.hypot(r[1] - x, -r[2] - z) < rr + size * 0.5) });
    for (const h of w.heroes || []) { const src = g.scene.getObjectByName(('SRC_' + h.n).replace(/\s/g, '_')); if (!src) continue; const o = new THREE.Mesh(src.geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.1, flatShading: true })); o.material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*0.6;'); }; o.position.copy(bpos(h.p)); o.quaternion.copy(bquat(h.q)); o.scale.set(h.s[0], h.s[2], h.s[1]); this.group.add(o); const r = Math.max(h.d[0], h.d[1]) * 0.32; this.solid(o.position.x, o.position.z, r); this.anchors.push({ p: o.position.clone().add(V(0, h.d[2] * 0.4, 0)), r }); }
  }
  async crew(d) {
    try { const g = await loadGLB(d + 'crew.glb'); this.crewMat = hologram(); this.echo = []; for (const o of [...g.scene.children]) { if (!o.isMesh && !o.children.length) continue; o.traverse((n) => { if (n.isMesh) n.material = this.crewMat; }); const b = new THREE.Box3().setFromObject(o), c = b.getCenter(V()); if ((this.def.clear || []).some(([x, z, r]) => Math.hypot(c.x - x, c.z - z) < r)) continue; this.group.add(o); this.echo.push(c); } this.tick(() => { this.crewMat.uniforms.t.value = G.time; }); } catch (e) { console.warn('crew', e); }
  }
  async props(w) {
    this.prop = {}; const add = async (name, p, q, s, r) => { const o = await model(name); o.position.copy(p); o.quaternion.copy(q); o.scale.setScalar(s); this.group.add(o); const g = this.ground0(p.x, p.z); if (r) this.solid(p.x, p.z, r * s, -1e3, g + 40); (this.anchors ||= []).push({ p: p.clone().add(V(0, name === 'rocket' ? 14 * s : 3, 0)), r: name === 'rocket' ? 3 : 2 }); this.prop[name] = o; return o; };
    const jobs = []; for (const p of w.props) { const k = PROP.find((k) => p.n.startsWith(k[0])); if (k) jobs.push(add(k[1], bpos(p.p), bquat(p.q), p.s[0], k[2])); else if (p.n === 'Rover') this.roverAt = [p.p[0], -p.p[1]]; else if (p.n === 'Sail Probe') this.sailAt = [p.p[0], -p.p[1]]; }
    if (this.def.lander) { const [x, z] = this.def.lander; jobs.push(add('lander', V(x, this.ground0(x, z) - 0.05, z), new THREE.Quaternion(), 1, 2.6).then(() => { const b = blob(9, 0.6); b.position.set(x, this.ground0(x, z) + 0.05, z); this.group.add(b); })); }
    await Promise.all(jobs); const [x, z] = this.def.ring; this.ring = launchRing(); this.ring.position.set(x, this.ground0(x, z), z); this.group.add(this.ring);
  }
}
