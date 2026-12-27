import * as THREE from 'three';
import { G } from './util.js';

// Shared GLSL: the friendly daytime sky used by Blue Sky mode. No black, no stars, no looming planets.
export const BLUE_GLSL = /* glsl */`
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}
vec3 blueSky(vec3 d,vec3 sun,float t){
  float y=d.y;vec3 c=mix(vec3(.50,.74,.96),vec3(.13,.40,.86),smoothstep(-.02,.75,y));
  c=mix(c,vec3(.62,.82,.98),smoothstep(.0,-.5,y)*.85);
  float s=max(dot(d,sun),0.);c+=vec3(1.,.93,.75)*(pow(s,900.)*1.4+pow(s,12.)*.10);
  if(abs(y)>.03){vec2 q=d.xz/(abs(y)+.16)*1.3+t*.006;float k=smoothstep(.50,.80,fbm(q));c=mix(c,vec3(1.),k*smoothstep(.03,.22,abs(y))*.88);}
  return c;}
`;

// Sky from a Blender panorama (equirectangular, already colour graded) that cross-fades to blue sky.
export function makeSky(tex, sunDir) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, toneMapped: false, fog: false,
    uniforms: { map: { value: tex }, uBlue: G.blue, sun: { value: sunDir.clone().normalize() }, t: { value: 0 }, bright: { value: 1 } },
    vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.99999;}',
    fragmentShader: `uniform sampler2D map;uniform float uBlue,t,bright;uniform vec3 sun;varying vec3 vD;${BLUE_GLSL}
      void main(){vec3 d=normalize(vD),c=vec3(0.);
        if(uBlue<.999){vec2 uv=vec2(.5+atan(d.x,-d.z)*.15915494,.5+asin(clamp(d.y,-1.,1.))*.31830989);c=texture2D(map,uv).rgb*bright;}
        if(uBlue>.001){vec3 b=blueSky(d,sun,t);b*=b;c=mix(c,b,uBlue);}
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), m); s.renderOrder = -10; s.frustumCulled = false;
  s.onBeforeRender = (r, sc, cam) => { m.uniforms.t.value = G.time; }; s.userData.follow = true; return s;
}

// Reflections and soft light for props, made from the sky itself.
export function envFrom(tex) {
  const p = new THREE.PMREMGenerator(G.renderer); const was = tex.mapping; tex.mapping = THREE.EquirectangularReflectionMapping; const rt = p.fromEquirectangular(tex); tex.mapping = was; tex.needsUpdate = true; p.dispose(); return rt;
}
let blueEnv = null;
export function blueEnvironment() {
  if (blueEnv) return blueEnv;
  const w = 64, h = 32, d = new Uint8Array(w * h * 4); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const v = j / (h - 1), k = (j * w + i) * 4, up = Math.max(0, v - 0.5) * 2; const c = v > 0.5 ? [200 - 90 * up, 222 - 50 * up, 250] : [150, 165, 180]; d.set([...c, 255], k); }
  const t = new THREE.DataTexture(d, w, h); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; blueEnv = envFrom(t); return blueEnv;
}
