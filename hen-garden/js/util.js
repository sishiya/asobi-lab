// 共通の道具: 乱数・ノイズ・風・どの材質にも同じ「太陽・雲の影・透ける光・空気」を足す fx()
import * as THREE from 'three';

export function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

const P = new Float32Array(65536); { const r = rng(7); for (let i = 0; i < 65536; i++) P[i] = r(); }
export function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const g = (i, j) => P[(i & 255) + ((j & 255) << 8)];
  return lerp(lerp(g(xi, yi), g(xi + 1, yi), u), lerp(g(xi, yi + 1), g(xi + 1, yi + 1), u), v);
}
export function fbm(x, y, o = 4) { let s = 0, a = .5, n = 0; for (let i = 0; i < o; i++) { s += a * vnoise(x, y); n += a; a *= .5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; } return s / n; }

// つなぎ目のないノイズの絵（4つの細かさを RGBA に）
function noiseTex() {
  const N = 256, d = new Uint8Array(N * N * 4), r = rng(21);
  for (let c = 0; c < 4; c++) {
    const out = new Float32Array(N * N); let amp = 1, tot = 0;
    for (let cells = [4, 8, 16, 32][c]; cells <= 128; cells *= 2) {
      const g = new Float32Array(cells * cells).map(() => r());
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const gx = x / N * cells, gy = y / N * cells, i = gx | 0, j = gy | 0, fx = gx - i, fy = gy - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), i1 = (i + 1) % cells, j1 = (j + 1) % cells;
        out[y * N + x] += amp * lerp(lerp(g[j * cells + i], g[j * cells + i1], u), lerp(g[j1 * cells + i], g[j1 * cells + i1], u), v);
      }
      tot += amp; amp *= .5;
    }
    for (let i = 0; i < N * N; i++) d[i * 4 + c] = clamp((out[i] / tot - .5) * 1.7 + .5) * 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

export const G = { // どの材質も見る値
  uTime: { value: 0 }, uNoise: { value: noiseTex() }, uWind: { value: new THREE.Vector4(.8, .6, 1, 0) }, // xz の向き・強さ・ながれた距離
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunGlow: { value: new THREE.Color() }, uFogCol: { value: new THREE.Color() }, uFogDen: { value: .006 },
  uCloud: { value: .5 },
};

export const WIND_GLSL = `
uniform float uTime; uniform sampler2D uNoise; uniform vec4 uWind;
// 風のむら: 大きな波（ガスト）が庭をわたり、小さなゆれがのる。0..1.4
float gust(vec2 p){
  vec2 q = p - uWind.xy*uWind.w;
  float a = textureLod(uNoise, q*.021, 0.).r;
  float b = textureLod(uNoise, q*.083 + .37, 0.).g;
  return uWind.z*(smoothstep(.32,.85,a)*1.05 + b*.35);
}`;
const FRAG = `
uniform vec3 uSunDir, uSunGlow, uFogCol; uniform float uFogDen, uCloud;
vec3 fxSunC = vec3(0.), fxSunD = vec3(0.,1.,0.);
vec3 fxW(vec3 vp){ return cameraPosition - vp*mat3(viewMatrix); }
float cloudShade(vec3 w){ vec2 q = w.xz + uSunDir.xz/max(uSunDir.y,.15)*-w.y; float n = texture2D(uNoise, q*.0085 - uWind.xy*uWind.w*.0045).r; return mix(1., smoothstep(.38,.62,n)*.8+.2, uCloud); }
vec3 airlight(vec3 col, vec3 w){
  vec3 d = w - cameraPosition; float l = length(d); d /= l;
  float hz = exp(-max(w.y,0.)*.02);
  float f = 1. - exp(-l*uFogDen*hz);
  float g = pow(max(dot(d,uSunDir),0.),5.);
  return mix(col, uFogCol + uSunGlow*g, f);
}`;

// mat に足す。o: uniforms / vPars / vNormal / vBegin / fPars / color / normal / ao（式）/ trans（式 vec3。裏から透ける色）/ end
export function fx(mat, o = {}) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, G, o.uniforms || {});
    let v = s.vertexShader, f = s.fragmentShader;
    v = v.replace('#include <common>', `#include <common>\n${WIND_GLSL}\n${o.vPars || ''}`);
    if (o.vNormal) v = v.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${o.vNormal}`);
    if (o.vBegin) v = v.replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vBegin}`);
    if (o.vEnd) v = v.replace(/\}\s*$/, o.vEnd + '\n}');
    if (f.includes('#include <lights_fragment_begin>')) {
      const lb = THREE.ShaderChunk.lights_fragment_begin.replaceAll('RE_Direct( directLight,', 'directLight.color *= cloudShade(fxW(vViewPosition)); fxSunC = directLight.color; fxSunD = directLight.direction; RE_Direct( directLight,');
      f = f.replace('#include <common>', `#include <common>\n${WIND_GLSL}\n${FRAG}\n${o.fPars || ''}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${o.color || ''}`)
        .replace('#include <lights_fragment_begin>', lb)
        .replace('#include <aomap_fragment>', `
          ${o.trans ? `{ vec3 tc = ${o.trans}; float back = max(-dot(normal,fxSunD),0.)*.75 + .25; float fwd = pow(max(dot(-normalize(vViewPosition),fxSunD),0.),3.);
            reflectedLight.directDiffuse += tc*fxSunC*RECIPROCAL_PI*(back + fwd*1.1); }` : ''}
          ${o.spec ? `reflectedLight.directSpecular *= ${o.spec}; reflectedLight.indirectSpecular *= ${o.spec};` : ''}
          ${o.ao ? `{ float ao = ${o.ao}; reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao; }` : ''}`)
        .replace('#include <fog_fragment>', `gl_FragColor.rgb = airlight(clamp(gl_FragColor.rgb, 0., 24.), fxW(vViewPosition));`);
      if (o.normalBegin) f = f.replace('#include <normal_fragment_begin>', o.normalBegin);
      if (o.normal) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.normal}`);
      if (o.metal) f = f.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${o.metal}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.emis}`);
      if (o.rough) f = f.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${o.rough}`);
    } else if (o.depthFrag) f = f.replace('#include <common>', `#include <common>\n${o.fPars || ''}`).replace('#include <alphatest_fragment>', `${o.depthFrag}\n#include <alphatest_fragment>`);
    s.vertexShader = v; s.fragmentShader = f;
  };
  const key = (o.key || '') + mat.type; mat.customProgramCacheKey = () => key + (o.vBegin || '').length + (o.color || '').length;
  return mat;
}
// 影のほうにも同じゆれを
export const fxDepth = (o, extra = {}) => fx(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide, ...extra }), { ...o, color: '', key: (o.key || '') + 'D' });

// いくつもの形を1つに（同じ属性だけ）
export class Geo {
  constructor(names) { this.n = names; this.d = Object.fromEntries(names.map(([k]) => [k, []])); this.i = []; this.c = 0; }
  v(o) { for (const [k, s] of this.n) { const a = o[k]; if (s === 1) this.d[k].push(a ?? 0); else for (let j = 0; j < s; j++) this.d[k].push(a ? a[j] : 0); } return this.c++; }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  build(normals = false) { const g = new THREE.BufferGeometry(); for (const [k, s] of this.n) g.setAttribute(k, new THREE.Float32BufferAttribute(this.d[k], s)); g.setIndex(this.i); if (normals) g.computeVertexNormals(); return g; }
}
