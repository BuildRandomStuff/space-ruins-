import * as THREE from 'three';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';
import { G } from './util.js';

const gltf = new GLTFLoader(), bitmaps = new THREE.TextureLoader(), models = {}, texs = {};

export function loadTex(url, { srgb = true, mips = true, shared = false, repeat = false } = {}) {
  if (shared && texs[url]) return texs[url];
  const p = new Promise((ok) => bitmaps.load(url, (t) => {
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = G.standalone ? 4 : 8;
    if (!mips) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.userData.shared = shared; ok(t);
  }, undefined, () => { console.warn('texture missing', url); const t = new THREE.DataTexture(new Uint8Array([90, 90, 100, 255]), 1, 1); t.needsUpdate = true; ok(t); }));
  if (shared) texs[url] = p; return p;
}
export const loadJSON = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });
export const loadBin = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.arrayBuffer(); });
export const loadGLB = (u) => new Promise((ok, no) => gltf.load(u, ok, undefined, no));

// Props carry metal / roughness / glow per vertex (attribute _pbr) and one colour atlas, so each is a single draw call.
export function pbrMaterial(map, { glow = 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ map, color: 0xffffff, roughness: 1, metalness: 1 }); m.userData.shared = true; m.userData.glow = { value: glow };
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = m.userData.glow;
    s.vertexShader = 'attribute vec3 _pbr; varying vec3 vPbr;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPbr=_pbr;');
    s.fragmentShader = 'varying vec3 vPbr; uniform float uGlow;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vPbr.y,0.08,1.0);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vPbr.x*0.85;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*vPbr.z*0.45*uGlow;');
  };
  return m;
}

// Returns a fresh copy of a converted Blender prop. Geometry and textures are shared between copies.
export async function model(name) {
  models[name] ||= Promise.all([loadGLB(`assets/models/${name}.glb`), loadTex(`assets/models/${name}.webp`, { shared: true })]).then(([g, t]) => {
    t.flipY = false; t.needsUpdate = true; const m = pbrMaterial(t);
    g.scene.traverse((o) => { if (o.isMesh) { o.material = m; o.userData.keep = true; } }); return g.scene;
  });
  const s = (await models[name]).clone(true); s.traverse((o) => { if (o.isMesh) o.userData.keep = true; }); return s;
}
export const planetTex = (n) => loadTex(`assets/planets/${n}.webp`, { shared: true });
