// 機械の部品: おんどりの骨ごとに、体を作ったときの座標のままで部品をつける。LOCK の時刻（はまる瞬間）に合わせて、折りたたまれた所から すべる・回る
import * as THREE from 'three';
import { fx, G, clamp } from './util.js';
import { B } from './hen.js';
import { KEY } from './keys.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const S = (a, b, t) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };
// 部品がはまる時刻（短編の秒。曲の拍 0.5 秒の上）。[名前, 何番目か（同時なら配列）, 時刻, 重さ 1小 2中 3大, 鳴る音の高さ]。音・火花・ゆれ・光は、ぜんぶここから出る
export const MO = KEY.morph, LOCK = [
  ['leg', [1], 8, 2, 62], ['leg', [3], 8.5, 2, 65], ['leg', [0], 9, 2, 67], ['leg', [2], 9.5, 2, 69], ['core', [0], 12, 3, 62],
  ['spine', [0], 13.5, 1, 69], ['spine', [1], 13.75, 1, 72], ['spine', [2], 14, 1, 74], ['spine', [3], 14.5, 2, 77], ['head', [0, 2], 16.5, 2, 74], ['head', [1, 3], 17, 1, 81],
  ['wing', [0, 1], 20.5, 3, 62], ['boost', [0], 21, 2, 65], ['boost', [1], 21.5, 2, 69], ['main', [0], 22, 3, 62],
  ['swing', [0, 3], MO + 1, 2, 67], ['swing', [1, 4], MO + 1.5, 2, 70], ['swing', [2, 5], MO + 2, 3, 62], ['rcs', [0], MO + 2.5, 1, 74], ['rcs', [1], MO + 2.75, 1, 79], ['ring', [0], MO + 3.5, 3, 55],
  ['ram', [0], MO + 4.25, 2, 70], ['ram', [1], MO + 4.5, 2, 74], ['dome', [0], MO + 5, 3, 67]].map(([name, idx, t, tier, note]) => ({ name, idx, t, tier, note }));

const metal = (r, g, b, ro = .3, me = .95) => fx(new THREE.MeshStandardMaterial({ color: new THREE.Color(r, g, b), roughness: ro, metalness: me, side: THREE.DoubleSide }), { key: 'mecha', vPars: 'varying vec3 vL;', vBegin: 'vL = position;', fPars: 'varying vec3 vL;',
  color: '{ vec4 n = texture2D(uNoise, vL.xy*7.+vL.z*5.); vec3 q = abs(fract(vL*34.)-.5); float ln = smoothstep(.492,.475,max(q.x,max(q.y,q.z))); diffuseColor.rgb *= (.78+.4*n.b)*mix(.45,1.,ln); }' });

// 炎: 長さ1の筒（-z へのびる）。芯は白く、外はゆれる
export function flameMat(col) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { ...G, uCol: { value: col }, uThr: { value: 0 } },
    vertexShader: `uniform float uTime,uThr; uniform sampler2D uNoise; varying vec3 vN,vP; varying float vT,vA; void main(){ vT=uv.y; vA=uv.x; vec3 p=position; float n=textureLod(uNoise,vec2(vA*.5,vT*.35-uTime*1.7),0.).b-.5; p.xy*=1.+n*vT*1.3; vN=normalize(normalMatrix*vec3(position.xy,.12)); vec4 v=modelViewMatrix*vec4(p,1.); vP=v.xyz; gl_Position=projectionMatrix*v; }`,
    fragmentShader: `uniform float uTime,uThr; uniform vec3 uCol; uniform sampler2D uNoise; varying vec3 vN,vP; varying float vT,vA; void main(){ float f=abs(dot(normalize(vN),normalize(-vP))); float n=texture2D(uNoise,vec2(vA*.5,vT*.5-uTime*2.4)).b; float e=pow(f,1.6)*smoothstep(1.,.15,vT+n*.45-.1)*uThr; float dia=.75+.5*pow(abs(sin(vT*22.)),6.)*(1.-vT); vec3 c=mix(uCol,vec3(1.,.93,.8),smoothstep(.55,1.,f)*(1.-vT)*.9); gl_FragColor=vec4(c*e*5.*dia,1.); }` });
}
export function flameGeo() { const p = [], n = [], u = [], id = [], A = 20, L = 14; for (let j = 0; j <= L; j++) { const t = j / L, r = (.75 + .55 * Math.sin(Math.min(1, t * 3.2) * 1.6)) * (1 - t * t * .93); for (let i = 0; i <= A; i++) { const a = i / A * 6.28318; p.push(Math.cos(a) * r, Math.sin(a) * r, -t); n.push(0, 0, 1); u.push(i / A, t); } } for (let j = 0; j < L; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i; id.push(a, a + 1, a + A + 2, a, a + A + 2, a + A + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(id); return g; }

export class Mecha {
  constructor(bird) {
    this.b = bird; this.root = new THREE.Group(); this.bones = {}; this.parts = []; this.flames = []; this.glowC = bird.uni.uGlowC.value;
    const steel = metal(.5, .52, .57), dark = metal(.09, .1, .12, .4), gold = metal(.9, .6, .2, .25), red = metal(.6, .04, .03, .28), white = metal(.8, .82, .86, .3, .5), navy = metal(.05, .13, .34, .22, .8);
    this.mats = { steel, dark, gold, white, navy }; this.nozzle = null;
    this.glow = new THREE.MeshBasicMaterial({ color: 0xffffff }); this.hot = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const lathe = (pts, s = 24) => { const g = new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), s); g.rotateX(Math.PI / 2); return g; }; // z のまわり
    const M = (g, m, p = [0, 0, 0], r = [0, 0, 0], s = 1) => { const o = new THREE.Mesh(g, m); o.position.set(...p); o.rotation.set(...r); o.scale.setScalar(s); o.castShadow = o.receiveShadow = !m.isMeshBasicMaterial; return o; };
    const part = (name, bone, at, from, make, sub = 0) => { const h = this.bones[bone] ??= (() => { const g = new THREE.Group(); g.matrixAutoUpdate = false; this.root.add(g); return g; })(); const o = new THREE.Group(); o.position.set(...at); make(o); h.add(o); this.parts.push({ name, o, at: V(...at), from: V(...from), r0: o.rotation.clone(), turn: [0, 0, 0], i: this.parts.filter(p => p.name === name).length, bone }); return o; };
    const fg = flameGeo(); const flame = (o, p, r, L, kind) => { const m = new THREE.Mesh(fg, flameMat(kind === 'ion' ? new THREE.Color(.12, .5, 1.4) : new THREE.Color(1.2, .42, .08))); m.position.set(...p); m.scale.set(r, r, L); m.frustumCulled = false; m.renderOrder = 6; o.add(m); this.flames.push({ m, r, L, kind }); };
    const nozzle = r => lathe([[r * .62, .0], [r * .5, -.012], [r * .8, -.03], [r * 1.12, -.055], [r * 1.04, -.054], [r * .7, -.028], [0, -.02]]);
    this.nozzle = nozzle;
    // 背中の左右のブースター（向きが変わる）
    this.boost = [1, -1].map(s => part('boost', B.body, [s * .088, .352, -.085], [-s * .035, -.12, .03], o => {
      o.add(M(lathe([[0, .085], [.01, .082], [.019, .066], [.0245, .04], [.0255, -.03], [.021, -.045], [0, -.045]]), red), M(lathe([[.0262, .03], [.0275, .026], [.0275, .012], [.0262, .008]]), gold), M(lathe([[.0262, -.012], [.0275, -.016], [.0275, -.024], [.0262, -.028]]), steel), M(nozzle(.022), dark, [0, 0, -.045]), M(lathe([[.018, 0], [.0, -.002]]), this.hot, [0, 0, -.068]));
      for (let i = 0; i < 3; i++) o.add(M(new THREE.BoxGeometry(.003, .03, .045), steel, [Math.cos(i * 2.1 + .5) * .03, Math.sin(i * 2.1 + .5) * .03, -.03], [0, 0, i * 2.1 + .5 - 1.57]));
      o.add(M(new THREE.CylinderGeometry(.007, .009, .05, 10), steel, [-s * .02, -.022, 0], [0, 0, -s * .9])); flame(o, [0, 0, -.095], .02, .3, 'fire');
      { const sh = new THREE.Shape(); sh.moveTo(.018, 0); sh.lineTo(-.020, .046); sh.lineTo(-.034, .046); sh.lineTo(-.026, 0); const rs = new THREE.Shape(); rs.moveTo(0, 0); rs.lineTo(-.008, .046); rs.lineTo(-.027, .043); rs.lineTo(-.024, .002); const ex = (q, d) => { const g = new THREE.ExtrudeGeometry(q, { depth: d, bevelEnabled: true, bevelSize: .0008, bevelThickness: .0008, bevelSegments: 1 }); g.translate(0, 0, -d / 2); g.rotateY(-Math.PI / 2); return g; }; const fin = new THREE.Group(); fin.position.set(s * .006, .022, -.004); fin.rotation.z = -s * .30; const rud = new THREE.Group(); rud.position.z = -.0275; rud.add(M(ex(rs, .0018), red), M(new THREE.CylinderGeometry(.0017, .0017, .046, 8).translate(0, .023, 0).rotateX(-.17), gold)); fin.add(M(ex(sh, .0028), white), rud); o.add(fin); (this.rud ??= []).push(rud); } // 垂直尾翼と方向舵
    }));
    // 尾の下の主エンジン
    part('main', B.body, [0, .285, -.17], [0, .01, .12], o => { o.add(M(lathe([[.045, .03], [.046, -.01], [.038, -.022], [.03, -.024]]), steel), M(nozzle(.034), dark, [0, 0, -.02]), M(lathe([[.026, 0], [0, -.002]]), this.hot, [0, 0, -.05])); flame(o, [0, 0, -.07], .03, .42, 'fire'); });
    // 胸の炉
    part('core', B.n0, [0, .275, .158], [0, 0, -.05], o => { o.rotation.x = -.12; o.add(M(new THREE.TorusGeometry(.021, .0045, 10, 30), steel), M(new THREE.TorusGeometry(.0145, .0022, 8, 26), gold, [0, 0, .003]), M(new THREE.SphereGeometry(.012, 20, 12), this.glow, [0, 0, -.002], [0, 0, 0])); for (let i = 0; i < 6; i++) o.add(M(new THREE.BoxGeometry(.004, .009, .006), dark, [Math.cos(i * 1.047) * .0235, Math.sin(i * 1.047) * .0235, .001], [0, 0, i * 1.047 + 1.57])); });
    // 背骨の板
    for (let i = 0; i < 4; i++) part('spine', B.body, [0, .372 - i * .001 - (i === 0 ? .006 : 0), .035 - i * .042], [0, -.04, 0], o => { o.add(M(new THREE.BoxGeometry(.026 - i * .002, .012, .034), i % 2 ? steel : gold, [0, 0, 0], [-.12, 0, 0]), M(new THREE.BoxGeometry(.007, .004, .024), this.glow, [0, .0075, 0], [-.12, 0, 0])); }, i * .16);
    // 頭: 目のレンズの輪、耳の円盤とアンテナ
    const hs = 1.06, hy = .478 + .012 * hs, hz = .128 + .016 * hs; for (const s of [1, -1]) {
      part('head', B.head, [s * .0168 * hs, hy + .0045 * hs, hz + .0105 * hs], [-s * .012, 0, 0], o => { o.rotation.y = s * 1.35; o.add(M(new THREE.TorusGeometry(.0068, .0019, 8, 22), steel), M(new THREE.TorusGeometry(.0088, .0009, 6, 22), gold)); });
      part('head', B.head, [s * .0185 * hs, hy - .005, hz - .006], [-s * .015, 0, 0], o => { o.add(M(new THREE.CylinderGeometry(.0085, .0095, .007, 18), steel, [0, 0, 0], [0, 0, 1.57]), M(new THREE.CylinderGeometry(.0042, .0042, .0085, 14), this.glow, [0, 0, 0], [0, 0, 1.57])); if (s > 0) o.add(M(new THREE.CylinderGeometry(.0009, .0014, .058, 6), steel, [.002, .024, -.018], [-.6, 0, 0]), M(new THREE.SphereGeometry(.0028, 10, 8), this.glow, [.002, .049, -.0345])); }, .3);
      // あし: 腿の装甲と、すねのピストン
      const K = V(s * .044, .2, .03), H = V(s * .047, .112, -.036), F = V(s * .047, .014, .008), tb = s > 0 ? B.thL : B.thR, sb = s > 0 ? B.shL : B.shR;
      part('leg', tb, [s * .072, .172, .012], [-s * .03, 0, 0], o => { o.rotation.x = .63; for (let q = 0; q < 3; q++) { const g = new THREE.SphereGeometry(.036 - q * .0035, 18, 10, .35, Math.PI - .7, .62, 1.25); g.scale(1, 1.05, .5); g.rotateY(s * Math.PI / 2); o.add(M(g, q === 1 ? steel : red, [s * (.0015 - q * .001), .026 - q * .022, 0])); } o.add( M(new THREE.CylinderGeometry(.011, .011, .012, 16), steel, [s * .014, .012, 0], [0, 0, 1.57]), M(new THREE.CylinderGeometry(.005, .005, .0135, 12), this.glow, [s * .0145, .012, 0], [0, 0, 1.57])); }, .1);
      part('leg', sb, [H.x, H.y, H.z], [0, .05, .012], o => { o.add(M(new THREE.CylinderGeometry(.0115, .0115, .024, 18), steel, [0, 0, 0], [0, 0, 1.57]), M(new THREE.CylinderGeometry(.006, .006, .0255, 14), gold, [0, 0, 0], [0, 0, 1.57])); const d = F.clone().sub(H), a = Math.atan2(d.z, -d.y), L = d.length(); for (const q of [-1, 1]) { const g = new THREE.Group(); g.rotation.x = -a; g.add(M(new THREE.CylinderGeometry(.0042, .0042, L * .5, 10), dark, [q * .0085, -L * .3, -.004]), M(new THREE.CylinderGeometry(.0023, .0023, L * .42, 8), steel, [q * .0085, -L * .68, -.004])); o.add(g); } }, .3);
      // つばさ: 骨組みと先の噴き出し口（ひらいたときだけ見せる）
      const wb = s > 0 ? B.wL : B.wR; part('wing', wb, [s * .062, .312, .062], [0, 0, 0], o => { o.add(M(new THREE.CylinderGeometry(.0055, .0085, .2, 12), steel, [s * .1, .006, .0], [0, 0, 1.57 * -s])); for (let i = 0; i < 3; i++) o.add(M(new THREE.CylinderGeometry(.0098, .0098, .014, 14), i % 2 ? red : gold, [s * (.035 + i * .062), .006, 0], [0, 0, 1.57])); o.add(M(new THREE.SphereGeometry(.0165, 18, 12), steel)); });
      // ---- 宇宙仕様: 大きな後退翼（3枚羽）
      for (let i = 0; i < 3; i++) part('swing', wb, [s * (.1 + i * .045), .318 - i * .003, .055 - i * .03], [-s * .06, -.01, .015], o => { const L = .36 - i * .055, sh = new THREE.Shape(); sh.moveTo(0, .02); sh.lineTo(L * .93, -.115 - i * .012); sh.lineTo(L, -.15 - i * .014); sh.lineTo(L * .86, -.15 - i * .012); sh.lineTo(0, -.055); const g = new THREE.ExtrudeGeometry(sh, { depth: .003, bevelEnabled: true, bevelSize: .0018, bevelThickness: .0014, bevelSegments: 1 }); g.rotateX(Math.PI / 2); if (s < 0) { g.scale(-1, 1, 1); } o.add(M(g, i % 2 ? navy : white)); const a = Math.atan2(.135, L * .93), len = Math.hypot(L * .93, .135); o.add(M(new THREE.BoxGeometry(len, .0035, .0035), this.glow, [s * L * .465, .001, -.0475], [0, s * a, 0])); for (let q = 1; q < 5; q++) o.add(M(new THREE.BoxGeometry(.0022, .002, .07), gold, [s * L * q * .17, .0022, -.018 - q * .024])); }, i * .2);
      part('rcs', B.body, [s * .084, .262, .035], [-s * .045, 0, 0], o => { const pod = lathe([[0, .085], [.007, .08], [.016, .06], [.0215, .03], [.022, -.02], [.018, -.05], [.011, -.062], [0, -.062]]); pod.scale(.8, 1.15, 1); o.rotation.z = -s * .25; o.add(M(pod, white), M(lathe([[.0225, .012], [.0236, .009], [.0236, -.006], [.0225, -.009]]).scale(.8, 1.15, 1), navy), M(new THREE.BoxGeometry(.0024, .006, .07), this.glow, [s * .0172, .004, .004])); for (let i = 0; i < 3; i++) o.add(M(new THREE.CylinderGeometry(.0034, .0042, .007, 10), dark, [s * .016, -.012, .03 - i * .03], [0, 0, 1.57])); o.add(M(new THREE.CylinderGeometry(.0022, .0022, .07, 8), steel, [s * .012, .021, .0], [1.571, 0, 0])); });
    }
    // 宇宙仕様: うしろの輪と4つのイオンエンジン、頭のドーム、胸のくさび
    part('ring', B.body, [0, .295, -.235], [0, 0, .16], o => { o.add(M(new THREE.TorusGeometry(.082, .0075, 12, 44), white), M(new THREE.TorusGeometry(.082, .003, 8, 44), this.glow, [0, 0, .0075])); for (let i = 0; i < 4; i++) { const a = i * 1.5708 + .785, x = Math.cos(a) * .082, y = Math.sin(a) * .082; o.add(M(lathe([[0, .06], [.012, .05], [.022, .02], [.023, -.02], [.018, -.028]]), i % 2 ? white : navy, [x, y, 0]), M(nozzle(.022), dark, [x, y, -.02]), M(lathe([[.018, 0], [0, -.002]]), this.hot, [x, y, -.043]), M(new THREE.CylinderGeometry(.005, .005, .08, 8), steel, [x * .5, y * .5, .012], [0, 0, a + 1.5708])); flame(o, [x, y, -.07], .02, .62, 'ion'); } });
    this.dome = part('dome', B.head, [0, hy + .002, hz - .002], [0, 0, 0], o => { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uSunDir: G.uSunDir }, vertexShader: 'varying vec3 n,v; void main(){ n=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); v=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'varying vec3 n,v; uniform vec3 uSunDir; void main(){ vec3 N=normalize(n),W=normalize(v); float f=pow(1.-max(dot(N,W),0.),3.); float s=pow(max(dot(N,normalize(W+uSunDir)),0.),260.); vec3 r=reflect(-W,N); float b=smoothstep(.1,-.6,r.y); gl_FragColor=vec4(vec3(.35,.6,.95)*f*.9+vec3(.12,.3,.7)*b*.16+vec3(9.)*s, f*.55+s+.04); }' }); const d = M(new THREE.SphereGeometry(.063, 40, 28), m); d.renderOrder = 5; d.castShadow = false; o.add(d, M(lathe([[.030, .001], [.0335, .003], [.0358, 0], [.0364, -.005], [.0345, -.010], [.030, -.011]], 40), white, [0, -.0525, -.012], [-1.84, 0, 0]), M(new THREE.TorusGeometry(.0366, .0008, 8, 44), this.glow, [0, -.0545, -.0125], [1.3, 0, 0])); });
    for (const s of [1, -1]) part('ram', B.n0, [s * .03, .283, .172], [s * .05, 0, -.06], o => { const g = new THREE.ConeGeometry(.034, .13, 3); g.rotateX(1.571); g.scale(.62, 1.25, 1); o.rotation.y = -s * .32; o.add(M(g, s > 0 ? white : white), M(new THREE.BoxGeometry(.003, .004, .085), this.glow, [s * .012, .012, .005])); });
    // 折りたたんだときの向き（はまるときに 0 へもどる）
    const T = { leg: [.0, 0, 0], core: [0, 0, 2.2], spine: [-1.1, 0, 0], head: [0, 0, 1.6], wing: [0, 0, 0], boost: [-1.0, 0, 0], main: [0, 0, 1.2], swing: [0, 1.35, 0], rcs: [1.4, 0, 0], ring: [0, 0, 1.571], ram: [0, .9, 0], dome: [0, 0, 0] };
    for (const p of this.parts) { const s = p.at.x < 0 ? -1 : 1, t = T[p.name]; p.turn = [t[0], t[1] * s, t[2] * s]; const L = LOCK.find(l => l.name === p.name && l.idx.includes(p.i)); p.lock = L.t; p.tier = L.tier; p.dur = p.name === 'swing' || p.name === 'ring' ? .42 : .26 + .05 * L.tier; }
    this.root.visible = false; this.jolt = this.pulse = 0;
  }
  // 時刻 T の形: ため（少し逆へ）→ 加速しながら動く → はまる → わずかに行きすぎて止まる
  pose(T) {
    let j = 0, u = 0; for (const l of LOCK) { const t = T - l.t; if (t >= 0 && t < .8) { const a = [0, .22, .55, 1][l.tier]; j += a * Math.exp(-t * 10) * Math.sin(t * 34 + .5); u = Math.max(u, a * Math.exp(-t * 7)); } } this.jolt = j; this.pulse = u;
    for (const p of this.parts) { const t = T - p.lock, g = -p.dur - .2; p.k = t < g ? 0 : 1; if (!p.k) continue; const w = clamp((t + p.dur) / p.dur), e = Math.pow(w, 2.6), an = t < -p.dur ? S(g, -p.dur, t) * .16 : .16 * (1 - w), st = t > 0 ? Math.exp(-t * 20) * Math.sin(t * 52) * .09 : 0; p.e = e - an + st; p.s = p.name === 'dome' ? .3 + .7 * e + st : .5 + .5 * S(g, -p.dur * .5, t) + st * .35; }
  }
  at(p, v) { return v.copy(p.o.position).applyMatrix4(p.o.parent.matrix); }
  // thr: 推力 {fire, ion} 、swivel: ブースターの向き（1=真下）
  update(thr, swivel, power) {
    for (const r of this.rud) r.rotation.y = this.rudder || 0;
    for (const p of this.parts) { p.o.visible = p.k > 0; if (!p.k) continue; const f = 1 - p.e; p.o.position.copy(p.at).addScaledVector(p.from, f); p.o.scale.setScalar(p.s); p.o.rotation.set(p.r0.x + p.turn[0] * f - (p.name === 'boost' ? 1.5708 * swivel : 0), p.r0.y + p.turn[1] * f, p.r0.z + p.turn[2] * f); }
    for (const f of this.flames) { const t = f.kind === 'ion' ? thr.ion : thr.fire; f.m.visible = t > .01; f.m.material.uniforms.uThr.value = Math.min(1.3, t); f.m.scale.set(f.r * (.8 + .3 * t), f.r * (.8 + .3 * t), f.L * (.25 + t) * (1 + .08 * Math.sin(G.uTime.value * 53 + f.r * 900))); }
    const c = this.glowC; this.glow.color.copy(c).multiplyScalar(.4 + 4.5 * power * (thr.ion > thr.fire ? .5 : 1) + 7 * this.pulse); this.hot.color.setRGB(1.2, .5, .15).lerp(new THREE.Color(.3, .8, 1.6), thr.ion > thr.fire ? 1 : 0).multiplyScalar(.05 + 5 * Math.max(thr.fire, thr.ion));
    const I = new THREE.Matrix4(); for (const k in this.bones) { const g = this.bones[k]; g.matrix.multiplyMatrices(this.b.bones[k].matrixWorld, this.b.inv[k]); g.matrixWorldNeedsUpdate = true; }
  }
}
