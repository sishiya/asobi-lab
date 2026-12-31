// さいごの虫: ガイマイゴミムシダマシの幼虫（ミールワームの近い仲間）。夜の力がぬけた敵が、小さな幼虫にもどった姿
// 頭・胸3節・腹9節。体は背すじの点（頭→尾）にそって、毎コマ組み直す
import * as THREE from 'three';
import { fx, clamp, lerp, sstep } from '../util.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), NS = 78, NR = 18;
export const LEN = .175, RAD = .0112;
export class Larva {
  constructor(scene) {
    const g = this.g = new THREE.BufferGeometry(), id = [], uv = []; this.pos = new Float32Array((NS + 1) * (NR + 1) * 3); this.nor = new Float32Array(this.pos.length);
    for (let i = 0; i <= NS; i++) for (let j = 0; j <= NR; j++) { uv.push(j / NR, i / NS); if (i < NS && j < NR) { const a = i * (NR + 1) + j, b = a + NR + 1; id.push(a, b, a + 1, b, b + 1, a + 1); } }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(id);
    this.u = { uGl: { value: 0 } }; const mat = fx(new THREE.MeshStandardMaterial({ roughness: .34, side: THREE.DoubleSide }), { key: 'larva', uniforms: this.u, vPars: 'varying vec2 vU;', vBegin: 'vU=uv;', fPars: 'varying vec2 vU; uniform float uGl; vec3 lE;',
      // 背がわ（u=.25）は茶色の帯、節のつぎめと腹はうすい黄色
      color: '{ float s=vU.y*13., f=fract(s), up=.5+.5*sin(vU.x*6.2832), jn=smoothstep(.16,.02,min(f,1.-f)); vec3 pale=vec3(.72,.47,.19), tan_=vec3(.40,.17,.045), dk=vec3(.13,.045,.018); vec3 c=mix(pale,tan_,smoothstep(.25,.8,up)*(.55+.45*smoothstep(.15,.6,f))); c=mix(c,pale*1.1,jn*.75); c=mix(c,dk,smoothstep(1.05,.75,s)); c=mix(c,tan_*.7,smoothstep(12.2,12.9,s)); c*=.88+.24*texture2D(uNoise,vU*vec2(1.5,6.)).a; diffuseColor.rgb=c; lE=vec3(5.,.75,.10)*jn*uGl*step(1.,s); }', metal: ' ', emis: 'totalEmissiveRadiance+=lE+diffuseColor.rgb*.05;' });
    this.root = new THREE.Group(); this.root.visible = false; scene.add(this.root); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.root.add(m);
    const lm = fx(new THREE.MeshStandardMaterial({ color: 0x8a5424, roughness: .45 }), { key: 'std' }), cone = new THREE.ConeGeometry(.0016, .012, 6).translate(0, .006, 0); this.limb = Array.from({ length: 10 }, () => { const q = new THREE.Mesh(cone, lm); q.frustumCulled = false; this.root.add(q); return q; }); // 足6・触角2・尾の突起2
    this.sp = Array.from({ length: NS + 1 }, () => V()); this.fr = this.sp.map(() => ({ s: V(), n: V() }));
  }
  // at(d, o): 頭からの長さ d（0〜LEN）の所の背すじ。cut: 頭から飲みこまれた長さ。ph: 足の動き
  update(at, ph, cut = 0) {
    const { sp, fr, pos, nor } = this, t = V(), hid = [], r = i => { const u = i / NS, s = u * 13, f = s % 1, w = Math.sin(Math.PI * f); let k = u < .077 ? .80 * Math.sqrt(clamp(1 - Math.pow(1 - u / .077, 2))) : lerp(.88, 1, sstep(.077, .35, u)) * (.88 + .12 * Math.pow(w, .45)); k *= u > .8 ? Math.sqrt(clamp(1 - Math.pow((u - .8) / .2, 2.6))) : 1; return RAD * k * (1 + .07 * Math.sin(u * 19 - ph)) * sstep(cut - .004, cut + .004, u * LEN + 1e-5); };
    for (let i = 0; i <= NS; i++) at(Math.max(cut, i / NS * LEN), sp[i]);
    for (let i = 0; i <= NS; i++) { t.subVectors(sp[Math.max(0, i - 1)], sp[Math.min(NS, i + 1)]); if (t.lengthSq() < 1e-12) t.set(0, 1, .01); t.normalize(); const F = fr[i]; F.s.crossVectors(UP, t); if (F.s.lengthSq() < .02) F.s.copy(i ? fr[i - 1].s : V(1, 0, 0)); F.s.normalize(); if (i && F.s.dot(fr[i - 1].s) < 0) F.s.negate(); F.n.crossVectors(t, F.s).normalize(); const R = r(i), dr = (r(Math.min(NS, i + 1)) - r(Math.max(0, i - 1))) / (2 * LEN / NS);
      for (let j = 0; j <= NR; j++) { const a = j / NR * 6.28319, c = Math.cos(a), s = Math.sin(a) * .88, k = (i * (NR + 1) + j) * 3; for (const [q, x] of [[0, 'x'], [1, 'y'], [2, 'z']]) { const d = F.s[x] * c + F.n[x] * s; pos[k + q] = sp[i][x] + d * R; nor[k + q] = d + t[x] * clamp(dr, -2, 2); } } }
    this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true;
    this.limb.forEach((q, n) => { const s = n % 2 ? -1 : 1, h = n >> 1, i = [9, 15, 21, 2, NS - 2][h], F = fr[i], R = Math.max(r(i), .004), d = V(); t.subVectors(sp[Math.max(0, i - 2)], sp[i + (i < NS - 1 ? 2 : 0)]).normalize(); q.visible = i / NS * LEN > cut + .004; if (h < 3) d.copy(F.s).multiplyScalar(s * .85).addScaledVector(F.n, -.75).addScaledVector(t, .5 * Math.sin(ph * 1.5 + h * 2.1 + (s > 0 ? 0 : 3.14))); else if (h === 3) d.copy(t).addScaledVector(F.s, s * .7).addScaledVector(F.n, .25); else d.copy(t).multiplyScalar(-1).addScaledVector(F.s, s * .35).addScaledVector(F.n, .8); d.normalize(); q.quaternion.setFromUnitVectors(UP, d); q.position.copy(sp[i]).addScaledVector(d, R * .72); q.scale.setScalar(h === 4 ? .55 : h === 3 ? .8 : 1); });
  }
}
