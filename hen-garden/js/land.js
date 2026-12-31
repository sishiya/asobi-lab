// 大地・空・草
import * as THREE from 'three';
import { fbm, vnoise, rng, clamp, lerp, sstep, fx, G, WIND_GLSL } from './util.js';

export const SIZE = 48, N = 385;            // 地面の表（12.5cm きざみ）: 高さ・草の丈・土・かげり
export const YARD = { x: 9, z: 7.5 };       // 柵の中
export const TREE = { x: -4.3, z: -3.6 }, COOP = { x: 5.4, z: -4.6, r: 1.35 };
export const BATH = [{ x: -2.4, z: -1.3, r: .95 }, { x: 3.1, z: -2.9, r: .8 }]; // 砂あびの場所

export function heightAt0(x, z) {
  const r = Math.hypot(x, z);
  let h = .34 * (fbm(x * .13 + 5, z * .13 + 5, 3) - .5) + .07 * (fbm(x * .7, z * .7, 3) - .5);
  for (const b of BATH) h -= .055 * Math.exp(-((x - b.x) ** 2 + (z - b.z) ** 2) / (b.r * b.r * .5));
  h += .12 * Math.exp(-((x - TREE.x) ** 2 + (z - TREE.z) ** 2) / .9);
  h += sstep(26, 260, r) * (6 + 34 * fbm(x * .009 + 3, z * .009 + 8, 4)) - sstep(14, 50, r) * 1.1;
  return h;
}
const T = new Float32Array(N * N * 4);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x = (i / (N - 1) - .5) * SIZE, z = (j / (N - 1) - .5) * SIZE;
  const n1 = fbm(x * .34 + 40, z * .34 + 12, 4), n2 = fbm(x * 1.3 + 4, z * 1.3 + 90, 3);
  const bl = (cx, cz, r) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r));
  let soil = 0;
  for (const b of BATH) soil = Math.max(soil, 1.25 * bl(b.x, b.z, b.r * 1.15));
  soil = Math.max(soil, .95 * bl(TREE.x, TREE.z, 1.25), 1.2 * bl(COOP.x - .3, COOP.z + 1.5, 1.5));
  // 踏まれた小道: 小屋から庭のまん中、砂あびへ
  const px = lerp(COOP.x - .6, -2.4, clamp((COOP.x - .6 - x) / 7)), pz = -3 + 1.7 * Math.sin((x - 4) * .42) + .8 * Math.sin(x * .9);
  soil = Math.max(soil, .85 * Math.exp(-((z - pz) ** 2) / .5) * sstep(-3.4, -1.8, x) * sstep(6, 4.6, x));
  soil = sstep(.42, .78, soil + (n1 - .5) * 1.1 + (n2 - .5) * .55);
  const inYard = Math.max(Math.abs(x) / YARD.x, Math.abs(z) / YARD.z), edge = sstep(.86, 1.0, inYard);
  let len = .15 + .27 * sstep(.4, .72, n1) * (.5 + n2) + .75 * edge + .25 * sstep(1.05, 1.5, inYard);
  len *= 1 - soil * .95; soil *= 1 - edge * .8;
  let ao = 1 - .45 * bl(TREE.x, TREE.z, .55);
  const cx = Math.max(Math.abs(x - COOP.x) - .75, 0), cz = Math.max(Math.abs(z - COOP.z) - .6, 0); ao *= 1 - .75 * Math.exp(-(cx * cx + cz * cz) * 9);
  T.set([heightAt0(x, z), clamp(len, 0, 1.6), soil, ao], (j * N + i) * 4);
}
export function sample(x, z, c = 0) {
  const u = clamp((x / SIZE + .5) * (N - 1), 0, N - 1.001), v = clamp((z / SIZE + .5) * (N - 1), 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = (j * N + i) * 4 + c;
  return lerp(lerp(T[k], T[k + 4], a), lerp(T[k + N * 4], T[k + N * 4 + 4], a), b);
}
export const heightAt = (x, z) => Math.max(Math.abs(x), Math.abs(z)) < SIZE / 2 - .2 ? sample(x, z) : heightAt0(x, z);

const half = new Uint16Array(T.length); for (let i = 0; i < T.length; i++) half[i] = THREE.DataUtils.toHalfFloat(T[i]);
const mapTex = new THREE.DataTexture(half, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
mapTex.magFilter = mapTex.minFilter = THREE.LinearFilter; mapTex.needsUpdate = true;
const MAPUV = `vec2 mapUv(vec2 p){ return (p/${SIZE.toFixed(1)}+.5)*${((N - 1) / N).toFixed(6)} + ${(.5 / N).toFixed(6)}; }`;

// ---- 踏みあと: にわとりが通ると草がたおれ、ゆっくり起きる（xy=たおす向き, z=強さ, w=体の下のかげ） ----
export const TR = 22; // 広さ m
export class Trail {
  constructor(max) {
    const mk = () => new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, depthBuffer: false });
    this.a = mk(); this.b = mk(); this.max = max;
    this.u = { uPrev: { value: null }, uDt: { value: 0 }, uB: { value: Array.from({ length: max }, () => new THREE.Vector4(99, 99, 0, 0)) }, uV: { value: Array.from({ length: max }, () => new THREE.Vector4()) } };
    this.scene = new THREE.Scene(); this.cam = new THREE.Camera();
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `varying vec2 vU; uniform sampler2D uPrev; uniform float uDt; uniform vec4 uB[${max}], uV[${max}];
      void main(){ vec4 p = texture2D(uPrev, vU); p.xyz *= exp(-uDt*.32); vec2 w = (vU-.5)*${TR.toFixed(1)}; float occ = 0.;
        for(int i=0;i<${max};i++){ vec2 d = w - uB[i].xy; float r = uB[i].z; vec2 fw = uV[i].xy;
          vec2 q = vec2(dot(d,vec2(fw.y,-fw.x))*1.35, dot(d,fw)); float l = length(q)/r;
          float k = smoothstep(1.,.25,l)*uB[i].w;
          vec2 dir = normalize(d/max(length(d),.001)*.8 + fw*.6 + .0001);
          if(k > p.z){ p.xyz = mix(p.xyz, vec3(dir*k, k), min(1., uDt*14.)); }
          occ = max(occ, smoothstep(1.7,.1,l)); }
        gl_FragColor = vec4(p.xyz, occ); }` })));
    this.tex = { value: this.a.texture };
  }
  update(r, dt) { this.u.uPrev.value = this.a.texture; this.u.uDt.value = dt; const o = r.getRenderTarget(); r.setRenderTarget(this.b); r.render(this.scene, this.cam); r.setRenderTarget(o);[this.a, this.b] = [this.b, this.a]; this.tex.value = this.a.texture; }
}

// ---- 土の細かい絵を GPU で焼く（法線 xy・高さ・粒のちがい） ----
function bakeSoil(r) {
  const mk = () => new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false, type: THREE.HalfFloatType });
  const h = mk(), o = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 });
  const vs = 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }', cam = new THREE.Camera(), sc = new THREE.Scene(), m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); sc.add(m);
  const run = (fs, u, t) => { m.material = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: u }); r.setRenderTarget(t); r.render(sc, cam); };
  run(`varying vec2 vU; uniform sampler2D uNoise;
    vec3 h3(vec2 p){ vec3 q = vec3(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)),dot(p,vec2(419.2,371.9))); return fract(sin(q)*43758.5453); }
    vec2 crumb(vec2 p, float n, float s){ vec2 i=floor(p*n), f=fract(p*n); float b=0., id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec3 h=h3(mod(i+g,n)+s); float rr=.18+.42*h.z*h.z; float d=length(g+h.xy-f); float k=sqrt(max(0.,1.-d*d/(rr*rr)))*rr*1.6; if(k>b){b=k;id=h.x;} } return vec2(b,id); }
    void main(){ vec4 n = texture2D(uNoise,vU), n2 = texture2D(uNoise,vU*4.);
      vec2 a=crumb(vU,14.,3.), b=crumb(vU,34.,11.), c=crumb(vU,80.,23.);
      float big = a.x*step(.62,n.b);
      float h = n.r*.35 + n.b*.2 + n2.b*.1 + big*.5 + b.x*.28*smoothstep(.35,.6,n.g) + c.x*.13;
      gl_FragColor=vec4(h, big>.05?a.y:b.y, 0.,1.); }`, { uNoise: G.uNoise }, h);
  run(`varying vec2 vU; uniform sampler2D t; float H(vec2 o){ return texture2D(t,fract(vU+o/1024.)).r; }
    void main(){ vec2 c=texture2D(t,vU).rg; vec2 d=vec2(H(vec2(-1,0))-H(vec2(1,0)),H(vec2(0,-1))-H(vec2(0,1)))*7.; gl_FragColor=vec4(d*.5+.5, c.r, c.g); }`, { t: { value: h.texture } }, o);
  r.setRenderTarget(null); h.dispose(); return o.texture;
}

export function makeGround(renderer, scene, trail) {
  const U = { uMap: { value: mapTex }, uSoil: { value: bakeSoil(renderer) }, uTrail: trail.tex };
  const mat = fx(new THREE.MeshStandardMaterial({ roughness: .95 }), {
    key: 'ground', uniforms: U,
    fPars: `uniform sampler2D uMap,uSoil,uTrail; ${MAPUV} vec3 gN; float gAo, gR;`,
    color: `{ vec3 w = fxW(vViewPosition); vec4 m = texture2D(uMap, mapUv(w.xz)); float dist = length(w-cameraPosition);
      vec4 nz = texture2D(uNoise, w.xz*.05), nz2 = texture2D(uNoise, w.xz*.61);
      vec4 a = texture2D(uSoil, w.xz*.72), b = texture2D(uSoil, mat2(.8,.6,-.6,.8)*w.xz*.19+.3);
      float h = a.b*.65+b.b*.5;
      vec3 soil = mix(vec3(.072,.044,.026), vec3(.29,.205,.128), smoothstep(.22,.72,h)); soil *= .72+.55*nz.g; soil = mix(soil, soil*vec3(1.12,.93,.78), nz.b);
      soil = mix(soil, vec3(.3,.27,.23)*(.5+a.a*.7), step(.93,a.a)*smoothstep(.4,.6,a.b)); // 小石
      float s = smoothstep(.15,.75, m.b + (h-.5)*.7);
      vec3 turf = mix(vec3(.03,.042,.012), vec3(.075,.085,.028), nz2.b);         // 草の根もと: 枯れ草と土
      vec3 far = mix(vec3(.075,.105,.03), vec3(.15,.16,.055), nz.r*.7+nz2.g*.4);
      turf = mix(turf, far, smoothstep(3.,13.,dist));
      vec3 c = mix(turf, soil, s);
      float hill = smoothstep(55.,120., length(w.xz)); vec4 fz = texture2D(uNoise, w.xz*.0045), fz2 = texture2D(uNoise, w.xz*.03);
      c = mix(c, mix(vec3(.022,.05,.016), vec3(.14,.19,.055), smoothstep(.48,.56,fz.g))*(.6+fz2.b*.8), hill);
      vec4 tr = max(abs(w.x),abs(w.z)) < ${(TR / 2 - .1).toFixed(1)} ? texture2D(uTrail, w.xz/${TR.toFixed(1)}+.5) : vec4(0.);
      gAo = m.a*(1.-.72*tr.w)*mix(1.,.6+.5*smoothstep(.2,.6,h),s)*mix(.55,1.,max(s,smoothstep(5.,20.,dist)));
      diffuseColor.rgb = c*mix(1.,m.a,.4);
      vec2 dn = (a.xy-.5)*1.5 + (b.xy-.5)*1.1; gN = vec3(-dn.x, 0., -dn.y)*mix(.35,1.,s)*smoothstep(40.,4.,dist); }`,
    normal: `normal = normalize(normal + (viewMatrix*vec4(-gN,0.)).xyz);`, ao: 'gAo',
  });
  const g = new THREE.PlaneGeometry(SIZE, SIZE, N - 1, N - 1); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, sample(p.getX(i), p.getZ(i)));
  g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m);
  // 遠くの丘
  const seg = 160, ring = 70, pos = [], idx = [];
  for (let j = 0; j <= ring; j++) { const r = 20 + 560 * Math.pow(j / ring, 2.1); for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r; pos.push(x, heightAt0(x, z) - (j < 6 ? .12 : 0), z); } }
  for (let j = 0; j < ring; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i; idx.push(a, a + 1, a + seg + 1, a + 1, a + seg + 2, a + seg + 1); }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fg.setIndex(idx); fg.computeVertexNormals();
  scene.add(new THREE.Mesh(fg, mat));
}

// ---- 草: 1枚ずつ。カメラの前のまわりを、つなぎ目なしでくり返して植える ----
export function makeGrass(scene, trail, layers) {
  const r = rng(5), all = [];
  for (const L of layers) {
    const S = L.seg, g = new THREE.InstancedBufferGeometry(), pos = [], idx = [];
    for (let i = 0; i <= S; i++) { const t = i / S; if (i === S) pos.push(0, t, 0); else pos.push(-1, t, 0, 1, t, 0); }
    for (let i = 0; i < S; i++) { const a = i * 2; if (i === S - 1) idx.push(a, a + 1, a + 2); else idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx);
    const off = new Float32Array(L.count * 4), rn = new Float32Array(L.count * 4);
    for (let i = 0; i < L.count; i++) { off[i * 4] = r() * L.R; off[i * 4 + 1] = r() * L.R; off[i * 4 + 2] = r() * 6.283; off[i * 4 + 3] = r(); for (let k = 0; k < 4; k++) rn[i * 4 + k] = r(); }
    g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4)); g.setAttribute('aRn', new THREE.InstancedBufferAttribute(rn, 4)); g.instanceCount = L.count;
    const U = { uMap: { value: mapTex }, uTrail: trail.tex, uC: { value: new THREE.Vector2() }, uHole: { value: L.hole || 0 } };
    const mat = fx(new THREE.MeshStandardMaterial({ roughness: .62, side: THREE.DoubleSide }), {
      key: 'grass' + L.R, uniforms: U,
      vPars: `attribute vec4 aOff, aRn; uniform sampler2D uMap, uTrail; uniform vec2 uC; uniform float uHole; varying vec3 vCol; varying vec2 vT; ${MAPUV}
        vec3 gP, gNn;
        void blade(){
          vec2 p = mod(aOff.xy - uC, ${L.R.toFixed(1)}) - ${(L.R / 2).toFixed(1)} + uC;
          vec4 m = textureLod(uMap, mapUv(p), 0.); vec4 n = textureLod(uNoise, p*.19, 0.), n2 = textureLod(uNoise, p*.045, 0.), n3 = textureLod(uNoise, p*.9, 0.);
          float ed = max(abs(p.x-uC.x),abs(p.y-uC.y))/${(L.R / 2).toFixed(1)};
          float vis = smoothstep(1.,.82,ed); if(uHole>0.) vis *= .25+.75*smoothstep(uHole*.7, uHole, length(p-uC));
          float dist = length(vec3(p.x,m.r,p.y)-cameraPosition);
          float tuft = smoothstep(.3,.75,n3.b);
          float H = (.12+m.g)*step(.03,m.g)*(.06+.13*aRn.x*aRn.x+.07*tuft)*${(L.h || 1).toFixed(2)};
          float seed = step(.988,aRn.y)*step(.3,m.g); H *= 1.+seed*1.1;
          vis *= smoothstep(.35,.95,dist); vis *= step(aRn.w*.9, smoothstep(.02,.13,m.g)); H *= vis;
          float t = position.y, W = ${(L.w || .0034).toFixed(4)}*(.6+.8*aRn.z)*(1.+dist*${(L.wd || .1).toFixed(3)});
          vec2 dir = vec2(cos(aOff.z),sin(aOff.z));
          vec4 tr = max(abs(p.x),abs(p.y)) < ${(TR / 2 - .1).toFixed(1)} ? textureLod(uTrail, p/${TR.toFixed(1)}+.5, 0.) : vec4(0.);
          float g = gust(p); float fl = sin(uTime*(5.+aRn.x*4.)+aRn.y*40.+p.x*2.);
          vec2 bend = dir*(.2+.75*aOff.w*aOff.w+seed*-.1) + uWind.xy*g*(.75+.25*fl)*(.5+m.g*.6) + tr.xy*2.3;
          float bl = length(bend); float k = 1./sqrt(1.+bl*bl*.8); H *= 1.-.35*tr.z;
          float tt = t*t;
          gP = vec3(p.x,m.r-.004,p.y) + vec3(bend.x*tt, t, bend.y*tt)*H*k;
          vec2 side = vec2(-dir.y,dir.x);
          float prof = seed>.5 ? mix(.45, 1.5*smoothstep(1.,.86,t), smoothstep(.68,.76,t)) : (1.-pow(t,2.2))*.95+.05;
          gP.xz += side*position.x*W*prof*step(.001,H);
          vec3 tg = normalize(vec3(bend.x*2.*t, 1., bend.y*2.*t)), sd = vec3(side.x,0.,side.y);
          vec3 nn = normalize(cross(sd,tg)); nn *= sign(nn.y+.0001); nn = normalize(nn + sd*position.x*.45);
          gNn = normalize(mix(nn, vec3(0.,1.,0.), .45));
          vec3 g1 = mix(vec3(.052,.098,.017), vec3(.115,.155,.03), n.g), g2 = mix(vec3(.19,.255,.05), vec3(.33,.34,.095), n2.r*.6+aRn.z*.4);
          g1 = mix(g1, vec3(.04,.095,.03), smoothstep(.55,.75,n.b)*.7);
          vCol = mix(g1, g2, t*t*.9+.05);
          float dry = step(.9-.12*n2.g, aRn.y); vCol = mix(vCol, mix(vec3(.21,.15,.065),vec3(.5,.4,.21),t), dry*.85);
          vCol = mix(vCol, vec3(.36,.27,.13), seed*smoothstep(.6,.72,t));
          vT = vec2(mix(1.,t,.95)*mix(1.,.5,tr.w)*m.a + (1.-m.a)*0., mix(.12,1.,smoothstep(0.,.75,t*smoothstep(0.,.05,H)+ (1.-smoothstep(0.,.05,H))))*(1.-.6*tr.w*(1.-t))*m.a);
        }`,
      vNormal: `blade(); objectNormal = gNn;`, vBegin: `transformed = gP;`,
      fPars: 'varying vec3 vCol; varying vec2 vT;', color: 'diffuseColor.rgb = vCol*mix(.45,1.,vT.y);',
      normalBegin: 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
      trans: 'diffuseColor.rgb*vec3(1.05,1.12,.45)*vT.y*.95', ao: 'vT.y', spec: '.6',
    });
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m);
    all.push({ m, U, L });
  }
  const d = new THREE.Vector3();
  return { all, update(cam) { cam.getWorldDirection(d); const l = Math.hypot(d.x, d.z) || 1; for (const { U, L } of all) U.uC.value.set(cam.position.x + d.x / l * L.R * .4, cam.position.z + d.z / l * L.R * .4); } };
}

// ---- 空 ----
export const SKY = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() }, uGround: { value: new THREE.Color(.13, .125, .06) }, uDisk: { value: 1 }, ...G };
export function makeSky(scene) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: SKY,
    vertexShader: 'varying vec3 vD; void main(){ vD = (modelMatrix*vec4(position,0.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vD*400.+cameraPosition,1.); }',
    fragmentShader: `varying vec3 vD; uniform vec3 uTop,uHor,uSunCol,uSunDir,uGround; uniform float uDisk,uCloud; ${WIND_GLSL}
      float cl(vec2 p){ vec4 a=texture2D(uNoise,p), b=texture2D(uNoise,p*3.7+.2); return a.r*.6+a.b*.2+b.g*.14+b.a*.1; }
      void main(){ vec3 d=normalize(vD); float y=max(d.y,0.); float s=max(dot(d,uSunDir),0.);
        vec3 c = mix(uHor,uTop,1.-exp(-y*4.6)); c += uSunCol*(pow(s,6.)*.16+pow(s,40.)*.35+pow(s,300.)*1.2);
        vec2 p = d.xz/(y+.16)*.055 - uWind.xy*uWind.w*.0006; float n = cl(p), n2 = cl(p + uSunDir.xz*.012);
        float m = smoothstep(.54,.7,n)*smoothstep(.015,.16,y)*(.35+.65*uCloud);
        vec3 cc = mix(uHor*1.05+uTop*.15, uHor*.55+uSunCol*(.5+.9*pow(s,3.)), clamp(.5+(n-n2)*5.,0.,1.)); c = mix(c, cc, m*.85);
        c += uSunCol*smoothstep(.99985,.99995,s)*40.*uDisk*(1.-m*.8);
        c = mix(c, uGround*(uHor*.6+uTop*.4+uSunCol*.25), smoothstep(0.,-.08,d.y)*(1.-uDisk*.0));
        gl_FragColor=vec4(c,1.); }` });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat); m.frustumCulled = false; m.renderOrder = -1; scene.add(m); return m;
}
