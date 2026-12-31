// 木・葉・花・柵・小屋・石・漂うもの
import * as THREE from 'three';
import { rng, fx, fxDepth, Geo, G, lerp, clamp, sstep, WIND_GLSL } from './util.js';
import { heightAt, sample, TREE, COOP, YARD, BATH } from './land.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const BUMP = `vec3 bump(vec3 n, float h, float k){ vec3 vp=-vViewPosition, dx=dFdx(vp), dy=dFdy(vp); vec3 r1=cross(dy,n), r2=cross(n,dx); float det=dot(dx,r1); vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2)*k; return normalize(max(abs(det),1e-9)*n-g); }`;

// ---- 木目・樹皮 ----
const WN = [['position', 3], ['normal', 3], ['aW', 4]];
function tube(g, pts, rad, sides, rnd, seed, cap = false) {
  const n = pts.length, rows = []; let ref = V(.31, .1, .93), along = 0;
  for (let i = 0; i < n; i++) {
    const t = pts[Math.min(i + 1, n - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize(); if (i) along += pts[i].distanceTo(pts[i - 1]);
    const s = V().crossVectors(t, ref).normalize(), u = V().crossVectors(s, t).normalize(); ref = u;
    const row = []; for (let k = 0; k <= sides; k++) { const a = k / sides * 6.28318, kk = k % sides, c = Math.cos(a), q = Math.sin(a), r = rad[i] * (1 + .13 * Math.sin(kk * 2.4 + seed * 9 + along * 1.3)); const nn = s.clone().multiplyScalar(c).addScaledVector(u, q); row.push(g.v({ position: pts[i].clone().addScaledVector(nn, r).toArray(), normal: nn.toArray(), aW: [along, c * .12 + seed * 7, q * .12, seed] })); }
    rows.push(row);
    if (cap && (i === 0 || i === n - 1)) { const d = i ? t : t.clone().negate(), c0 = g.v({ position: pts[i].toArray(), normal: d.toArray(), aW: [0, seed, 0, seed] }); const rr = row.map(id => g.v({ position: g.d.position.slice(id * 3, id * 3 + 3), normal: d.toArray(), aW: [0, seed + .3, 0, seed] })); for (let k = 0; k < sides; k++) i ? g.tri(c0, rr[k + 1], rr[k]) : g.tri(c0, rr[k], rr[k + 1]); }
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) g.quad(rows[i][k], rows[i + 1][k], rows[i + 1][k + 1], rows[i][k + 1]);
}
function plank(g, a, b, w, t, face, r) {
  const d = b.clone().sub(a), L = d.length(); d.normalize(); const f = face.clone().addScaledVector(d, -face.dot(d)).normalize(), s = V().crossVectors(d, f), sd = r() * 9, j = () => (r() - .5) * .006;
  const P = []; for (const e of [0, 1]) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) P.push([(e ? b : a).clone().addScaledVector(s, x * w / 2 + j()).addScaledVector(f, y * t / 2 + j()).addScaledVector(d, j()), [e * L, x * w / 2 + sd * 3, y * t / 2, sd]]);
  for (const [q, nn] of [[[0, 1, 5, 4], f.clone().negate()], [[3, 7, 6, 2], f], [[1, 2, 6, 5], s], [[0, 4, 7, 3], s.clone().negate()], [[0, 3, 2, 1], d.clone().negate()], [[4, 5, 6, 7], d]]) {
    const v = q.map(k => g.v({ position: P[k][0].toArray(), normal: nn.toArray(), aW: P[k][1] }));
    const [p0, p1, p2] = q.map(k => P[k][0]), fn = V().crossVectors(p1.clone().sub(p0), p2.clone().sub(p0)); fn.dot(nn) > 0 ? g.quad(...v) : g.quad(v[3], v[2], v[1], v[0]);
  }
}
const woodMat = (bark) => fx(new THREE.MeshStandardMaterial({ roughness: .88, shadowSide: THREE.DoubleSide }), {
  key: bark ? 'bark' : 'wood', vPars: 'attribute vec4 aW; varying vec4 vW;', vBegin: 'vW = aW;', fPars: `varying vec4 vW; float wh; vec3 wP; ${BUMP}`,
  color: bark ? `{ wP = fxW(vViewPosition); vec4 a = texture2D(uNoise, vec2(vW.x*.55, atan(vW.z, vW.y-vW.w*7.)*.32)), b = texture2D(uNoise, vec2(vW.x*2.1, atan(vW.z, vW.y-vW.w*7.)*1.27));
      wh = abs(a.b-.5)*1.3 + b.b*.5; diffuseColor.rgb = mix(vec3(.045,.034,.026), vec3(.23,.185,.14), smoothstep(.1,.75,wh))*(.75+.5*a.r);
      float ms = smoothstep(.45,.75, texture2D(uNoise, wP.xz*.5+wP.y*.3).g + clamp(-(vNormal*mat3(viewMatrix)).z,0.,1.)*.2 - wP.y*.16); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075,.105,.028)*(.6+b.a), ms*.75); }`
    : `{ wP = fxW(vViewPosition); vec4 a = texture2D(uNoise, vec2(vW.x*.09+vW.w, vW.y*1.7+vW.z*1.7)), b = texture2D(uNoise, vec2(vW.x*.35+vW.w, vW.y*7.+vW.z*7.));
      wh = a.b*.4 + b.a*.6; float cr = smoothstep(.34,.2,b.b); vec3 c = mix(vec3(.13,.098,.068), vec3(.40,.335,.26), smoothstep(.25,.8,wh)); c *= .72+.56*fract(vW.w*3.7); c = mix(c, vec3(dot(c,vec3(.33)))*vec3(1.03,1.,.94), .35);
      c *= 1.-cr*.65; wh -= cr*.5; float up = (vNormal*mat3(viewMatrix)).y; float ms = smoothstep(.5,.72, texture2D(uNoise, wP.xz*.6+wP.y*.2).g + up*.13 - .06); c = mix(c, vec3(.10,.125,.04), ms*.5); diffuseColor.rgb = c; }`,
  spec: '.3', normal: `normal = bump(normal, wh, ${bark ? '.02' : '.0045'});`, ao: 'mix(.35,1.,smoothstep(-.05,.5,wP.y))',
});

// ---- 葉のついた小枝の絵 ----
function sprigTex(seed, long, many) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true }), r = rng(seed);
  const leaf = (px, py, a, L, W, sh) => {
    x.save(); x.translate(px, py); x.rotate(a); const g = x.createLinearGradient(-W, 0, W, 0), k = v => `rgb(${v},${v},${v})`; g.addColorStop(0, k(sh * .8)); g.addColorStop(.48, k(sh * 1.02)); g.addColorStop(.52, k(sh * .82)); g.addColorStop(1, k(sh)); x.fillStyle = g;
    x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(W * 1.25, -L * .28, W * .8, -L * .75, 0, -L); x.bezierCurveTo(-W * .8, -L * .75, -W * 1.25, -L * .28, 0, 0); x.fill();
    x.strokeStyle = k(Math.min(255, sh * 1.25)); x.lineWidth = 2.4; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -L * .95); x.stroke(); x.lineWidth = 1; for (let i = 1; i < 6; i++) for (const s of [-1, 1]) { x.beginPath(); x.moveTo(0, -L * i / 7); x.lineTo(s * W * .75 * Math.sin(i / 6.5 * 3), -L * (i / 7 + .13)); x.stroke(); } x.restore();
  };
  if (many) { for (let i = 0; i < 150; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 200; leaf(256 + Math.cos(a) * d, 270 + Math.sin(a) * d, a + 1.57 + (r() - .5) * 2, 44 + r() * 26, 15 + r() * 8, 130 + r() * 120); } } else {
  x.strokeStyle = '#6a5a48'; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); x.moveTo(256, 510); x.quadraticCurveTo(240 + r() * 40, 300, 256, 130); x.stroke();
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const y = 440 - i * 58 + r() * 24; leaf(256, y, s * (.75 + r() * .55), (long ? 175 : 150) * (1 - i * .045) * (.85 + r() * .3), (long ? 34 : 52) * (.85 + r() * .3), 165 + r() * 70); }
  leaf(256, 160, (r() - .5) * .3, 150, long ? 32 : 48, 215); }
  const im = x.getImageData(0, 0, S, S), d = im.data; for (let i = 0; i < d.length; i += 4) { const a = d[i + 3]; if (a < 250) { const k = a ? 1 : 0; d[i] = k ? d[i] : 175; d[i + 1] = k ? d[i + 1] : 175; d[i + 2] = k ? d[i + 2] : 175; } }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), S, S); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const LEAF_V = `attribute vec3 aOut; attribute float aSeed; varying float vSeed; varying float vH; varying float vS; uniform vec3 uSunDir;
 vec3 toL(vec3 w){
 #ifdef USE_INSTANCING
   mat3 m=mat3(instanceMatrix); return (w*m)/dot(m[0],m[0]);
 #else
   return w;
 #endif
 }
 vec3 iPos(){
 #ifdef USE_INSTANCING
   return instanceMatrix[3].xyz;
 #else
   return vec3(0.);
 #endif
 }`;
const leafOpt = (key, amp, tint, uni) => ({ // far は木ごと回した形なので、外向きはもう木の中の向き
  key, uniforms: { uSprig: uni.map }, vPars: LEAF_V, fPars: 'varying float vSeed; varying float vH; varying float vS;',
  vNormal: `objectNormal = normalize(mix(normalize(objectNormal), ${key === 'far' ? 'normalize(aOut)' : 'normalize(toL(aOut))'}, .62));`,
  vBegin: `{ vec3 ip = iPos(); vSeed = aSeed; vS = smoothstep(-1.,.75, dot(${key === 'far' ? 'mat3(instanceMatrix)*aOut/length(instanceMatrix[0].xyz)' : 'aOut'}, uSunDir)); vS = .12+.88*vS; vH = ip.y; float g = gust(ip.xz + aOut.xz*2.); float ph = aSeed*40. + dot(ip,vec3(1.3,.7,1.1));
    vec3 w = vec3(uWind.x,-.12,uWind.y)*g*${amp}*.6 + vec3(sin(uTime*2.3+ph),cos(uTime*3.1+ph)*.6,sin(uTime*2.7+ph*1.3))*${amp}*(.12+g*.35);
    vec3 fl = vec3(sin(uTime*9.+ph*3.),cos(uTime*11.+ph*2.),sin(uTime*8.+ph))*${amp}*.16*g*position.y; transformed += toL(w + fl); }`,
  normalBegin: 'float faceDirection = gl_FrontFacing?1.:-1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
  color: `diffuseColor.rgb *= ${tint}; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(1.45,1.15,.55), step(.95,vSeed)*.7);`,
  trans: 'diffuseColor.rgb*vec3(1.05,1.12,.4)*vS*' + (key === 'far' ? '.6' : '1.25'), spec: key === 'far' ? '.06' : '.35',
});
function leafMat(key, map, amp, tint) {
  const u = { map: { value: map } };
  const m = fx(new THREE.MeshStandardMaterial({ map, alphaTest: .42, side: THREE.DoubleSide, roughness: .5, alphaToCoverage: true }), { ...leafOpt(key, amp, tint, u), ao: '(.45+.55*vS)*mix(.42,1.,smoothstep(-.6,.7,(vNormal*mat3(viewMatrix)).y))' });
  const d = fxDepth({ key, vPars: LEAF_V, vBegin: leafOpt(key, amp, tint, u).vBegin }, { map, alphaTest: .42 }); return [m, d];
}
const card = (() => { const p = [], u = [], n = [], id = []; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const x = i / 2 - .5, y = j / 2; p.push(x, y - .04, -Math.abs(x) * .22 - y * y * .12); u.push(i / 2, 1 - y); n.push(x * .8, .25, 1); } for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const a = j * 3 + i; id.push(a, a + 1, a + 4, a, a + 4, a + 3); } return { p, u, n, id }; })();

function bigTree(scene, q) {
  const r = rng(77), g = new Geo(WN), ends = [];
  const grow = (p, d, L, rad, dep) => {
    const pts = [p.clone()], rs = [rad], S = dep === 0 ? 7 : 4; let c = p.clone(), dir = d.clone(); const r1 = rad * (dep === 0 ? .62 : .58);
    for (let i = 1; i <= S; i++) { dir.add(V((r() - .5) * .3, (r() - .5) * .16 + (dep > 1 ? .05 : .03), (r() - .5) * .3)).normalize(); c = c.clone().addScaledVector(dir, L / S); pts.push(c); rs.push(lerp(rad, r1, i / S)); }
    if (dep === 0) { rs[0] = rad * 1.75; rs[1] = rad * 1.12; }
    tube(g, pts, rs, [13, 9, 7, 5, 4, 3][dep], r, r());
    if (dep >= 2) for (let i = 1; i < pts.length; i++) ends.push([pts[i], dir.clone(), dep]);
    if (dep === 5) return;
    const k = dep === 0 ? 5 : dep < 3 ? 3 : 2;
    for (let i = 0; i < k; i++) {
      const a = i / k * 6.283 + r() * 1.1, sp = dep === 0 ? .62 + r() * .25 : .45 + r() * .4, s = V().crossVectors(dir, V(.3, .2, .9)).normalize(), u = V().crossVectors(s, dir);
      const nd = dir.clone().multiplyScalar(Math.cos(sp)).addScaledVector(s, Math.cos(a) * Math.sin(sp)).addScaledVector(u, Math.sin(a) * Math.sin(sp)); if (dep < 2) nd.y = Math.max(nd.y, .22);
      grow(pts[S - (dep && i ? 1 : 0)], nd.normalize(), L * (dep === 0 ? .92 : .74) * (.8 + r() * .35), r1 * (.62 + r() * .2), dep + 1);
    }
  };
  grow(V(TREE.x, heightAt(TREE.x, TREE.z) - .15, TREE.z), V(.1, 1, .06).normalize(), 2.05, .2, 0);
  const wood = new THREE.Mesh(g.build(), woodMat(true)); wood.castShadow = wood.receiveShadow = true; scene.add(wood);
  const map = sprigTex(3, false), [m, dm] = leafMat('leaf', map, '.09', 'vec3(1.)');
  const n = Math.round(5000 * q), bg = new THREE.InstancedBufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(card.p, 3)); bg.setAttribute('normal', new THREE.Float32BufferAttribute(card.n, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(card.u, 2)); bg.setIndex(card.id);
  const im = new THREE.InstancedMesh(bg, m, n), out = new Float32Array(n * 3), sd = new Float32Array(n), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), C = new THREE.Color();
  let cen = V(); ends.forEach(e => cen.add(e[0])); cen.divideScalar(ends.length); cen.y -= .6;
  for (let i = 0; i < n; i++) {
    const e = ends[Math.floor(r() * ends.length)], p = e[0].clone().add(V(r() - .5, r() - .5, r() - .5).multiplyScalar(.34));
    const o = p.clone().sub(cen).normalize(), y = e[1].clone().add(V(r() - .5, r() - .7, r() - .5).multiplyScalar(1.9)).addScaledVector(o, .5).normalize(), z = o.clone().add(V(r() - .5, r() - .1, r() - .5).multiplyScalar(1.5)).normalize(), x = V().crossVectors(y, z).normalize(); z.crossVectors(x, y);
    const s = (.2 + r() * .13) / Math.sqrt(q) ; M.makeBasis(x, y, z); Q.setFromRotationMatrix(M); M.compose(p, Q, V(s, s, s)); im.setMatrixAt(i, M); o.toArray(out, i * 3); sd[i] = r();
    C.setRGB(lerp(.12, .24, r()), lerp(.23, .34, r()), lerp(.045, .075, r())); im.setColorAt(i, C);
  }
  bg.setAttribute('aOut', new THREE.InstancedBufferAttribute(out, 3)); bg.setAttribute('aSeed', new THREE.InstancedBufferAttribute(sd, 1)); im.customDepthMaterial = dm; im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
}

function farTrees(scene, q) {
  const r = rng(31), g = new Geo([['position', 3], ['normal', 3], ['uv', 2], ['aOut', 3], ['aSeed', 1]]);
  const blobs = [[0, .62, 0, .34], [.24, .5, .1, .25], [-.22, .52, -.06, .26], [.05, .5, -.26, .24], [-.06, .46, .25, .23], [.04, .82, .02, .2]];
  for (let i = 0; i < 1500 * q; i++) {
    const b = blobs[Math.floor(r() * blobs.length)], o = V(r() - .5, r() - .42, r() - .5).normalize(), p = V(b[0], b[1], b[2]).addScaledVector(o, b[3] * (.6 + Math.sqrt(r()) * .5)), y = V(r() - .5, r() - .2, r() - .5).normalize(), z = o.clone().add(V(r() - .5, r() - .5, r() - .5)).normalize(), x = V().crossVectors(y, z).normalize(); z.crossVectors(x, y); const s = (.1 + r() * .07) / Math.sqrt(q), sd = r(), on = p.clone().sub(V(0, .5, 0)).normalize().add(o).normalize(), id = [];
    for (let k = 0; k < 9; k++) id.push(g.v({ position: p.clone().addScaledVector(x, card.p[k * 3] * s).addScaledVector(y, card.p[k * 3 + 1] * s).addScaledVector(z, card.p[k * 3 + 2] * s).toArray(), normal: on.toArray(), uv: [card.u[k * 2], card.u[k * 2 + 1]], aOut: on.toArray(), aSeed: sd }));
    for (let k = 0; k < card.id.length; k += 3) g.tri(id[card.id[k]], id[card.id[k + 1]], id[card.id[k + 2]]);
  }
  const geo = g.build(), tg = new Geo(WN); tube(tg, [V(0, -.05, 0), V(.01, .2, 0), V(0, .5, .01), V(0, .75, 0)], [.045, .03, .022, .008], 7, r, .3); const tgeo = tg.build();
  const [m, dm] = leafMat('far', sprigTex(8, true, true), '.02', 'vec3(1.)'), wm = woodMat(true), T = [], B = [], C = new THREE.Color();
  for (let i = 0; i < 74; i++) { const a = -2.75 + r() * 2.9 + (i % 5 === 0 ? 2.6 : 0), d = 19 + r() * r() * 120; const x = Math.cos(a) * d, z = Math.sin(a) * d; T.push([x, z, 5 + r() * 5.5]); }
  for (let i = 0; i < 34; i++) { const side = i % 3; const x = side === 0 ? -YARD.x - .9 - r() * .8 : side === 1 ? YARD.x + .9 + r() * .8 : lerp(-YARD.x, YARD.x, r()), z = side === 2 ? -YARD.z - 1.0 - r() * 1.2 : lerp(-YARD.z - 1, YARD.z * .6, r()); B.push([x, z, 1 + r() * 1.1]); }
  const place = (list, bush) => {
    const a = new THREE.InstancedMesh(geo, m, list.length), w = new THREE.InstancedMesh(tgeo, wm, list.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion();
    list.forEach(([x, z, h], i) => { Q.setFromAxisAngle(UP, r() * 6.28); const y = heightAt(x, z) - (bush ? h * .34 : .1); M.compose(V(x, y, z), Q, V(h, h, h)); a.setMatrixAt(i, M); w.setMatrixAt(i, M); C.setRGB(lerp(.07, .2, r()), lerp(.16, .26, r()), lerp(.035, .06, r())); a.setColorAt(i, C); });
    a.customDepthMaterial = dm; a.castShadow = bush; a.receiveShadow = bush; a.frustumCulled = w.frustumCulled = false; scene.add(a); if (!bush) scene.add(w);
  };
  place(T, false); place(B, true);
}

// ---- 花 ----
const PN = [['position', 3], ['normal', 3], ['aC', 3], ['aP', 1]];
function petals(g, c, ax, n, R, w, cup, col, ccol, cr, pm = 1, notch = 0) {
  const s = V().crossVectors(ax, V(.2, .1, .97)).normalize(), u = V().crossVectors(s, ax);
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.2832, d = s.clone().multiplyScalar(Math.cos(a)).addScaledVector(u, Math.sin(a)), t = V().crossVectors(ax, d), P = (l, k, h) => c.clone().addScaledVector(d, l * R).addScaledVector(t, k * w * R).addScaledVector(ax, h * R + (i % 2) * .03 * R);
    const nn = ax.clone().addScaledVector(d, -cup * .7).normalize(), N = k => nn.clone().addScaledVector(t, k * .35).normalize().toArray(), v = (l, k, h, sh) => g.v({ position: P(l, k, h).toArray(), normal: N(k), aC: col.map(q => q * sh), aP: pm });
    const a0 = v(.1, 0, 0, .7), b0 = v(.6, -.42, cup * .35, .9), b1 = v(.6, .42, cup * .35, .9), c0 = v(.97, -.36, cup * .75, 1), c1 = v(.97, .36, cup * .75, 1), m = v(1 - notch, 0, cup * .8, 1.05); g.tri(a0, b0, b1); g.quad(b0, c0, c1, b1); g.tri(c0, m, c1);
  }
  const top = g.v({ position: c.clone().addScaledVector(ax, cr * .7).toArray(), normal: ax.toArray(), aC: ccol }), ring = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * 6.2832, d = s.clone().multiplyScalar(Math.cos(a)).addScaledVector(u, Math.sin(a)); ring.push(g.v({ position: c.clone().addScaledVector(d, cr).addScaledVector(ax, cr * .12).toArray(), normal: d.clone().add(ax).normalize().toArray(), aC: ccol.map(q => q * .6) })); } for (let i = 0; i < 8; i++) g.tri(top, ring[i], ring[i + 1]);
}
function strip(g, pts, w, col, face) { let pr = null; pts.forEach((p, i) => { const t = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), s = V().crossVectors(t, face).normalize(), ww = w * (i === pts.length - 1 ? .25 : 1), n = V().crossVectors(s, t).normalize().toArray(), k = .6 + .4 * i / pts.length; const a = g.v({ position: p.clone().addScaledVector(s, -ww).toArray(), normal: n, aC: col.map(q => q * k) }), b = g.v({ position: p.clone().addScaledVector(s, ww).toArray(), normal: n, aC: col.map(q => q * k) }); if (pr) g.quad(pr[0], pr[1], b, a); pr = [a, b]; }); }
function flowers(scene, q) {
  const r = rng(90), GR = [.13, .21, .05];
  const mat = fx(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .6 }), {
    key: 'flower', vPars: LEAF_V.replace('attribute vec3 aOut; attribute float aSeed; varying float vSeed; varying float vH; varying float vS;', '') + 'attribute vec3 aC; attribute float aP; varying vec4 vC; varying float vY;',
    vBegin: `{ vC = vec4(aC, aP); vec3 ip = iPos(); vec3 wp = (mat3(instanceMatrix)*position); vY = wp.y; float g = gust(ip.xz); float k = wp.y*wp.y*.5 + wp.y*.12; float ph = ip.x*5.+ip.z*3.;
      transformed += toL((vec3(uWind.x,0.,uWind.y)*g*(1.+.3*sin(uTime*4.+ph)) + vec3(sin(uTime*1.9+ph),0.,cos(uTime*2.3+ph))*.12*(.3+g))*k); }`,
    fPars: 'varying vec4 vC; varying float vY;', color: `{ vec3 tint = diffuseColor.rgb; diffuseColor.rgb = mix(vC.rgb, vC.rgb*tint, vC.a); }`, trans: 'diffuseColor.rgb*mix(vec3(1.,1.1,.5),vec3(1.),vC.a)*.95', ao: 'mix(.3,1.,smoothstep(0.,.16,vY))',
  });
  const cosmos = new Geo(PN);
  for (let k = 0; k < 4; k++) {
    const a = k * 1.7 + r(), h = .5 + r() * .34, o = V(Math.cos(a), 0, Math.sin(a)), p = [0, .3, .6, .85, 1].map(t => o.clone().multiplyScalar(t * t * .16 + .01).add(V(Math.sin(t * 5 + k) * .012, h * t, 0))); strip(cosmos, p, .0028, GR, V(o.z, 0, -o.x)); strip(cosmos, p, .0028, GR, o);
    const ax = o.clone().multiplyScalar(.75).add(V(0, .8, .25)).normalize(); petals(cosmos, p[4], ax, 8, .043, .8, .22, [1, 1, 1], [.75, .45, .03], .0085, 1, .05);
    for (let j = 1; j < 4; j++) for (const s of [-1, 1]) { const b = p[j], d = V(Math.cos(a + s * 1.4 + j), .5, Math.sin(a + s * 1.4 + j)).normalize(); for (let l = 0; l < 5; l++) { const m = b.clone().addScaledVector(d, .025 + l * .017), e = m.clone().add(V(Math.cos(l * 2.1 + j) * .035, .03, Math.sin(l * 2.1 + j) * .035)); strip(cosmos, [b.clone().addScaledVector(d, l * .015), m, e], .0013, GR, UP); } }
  }
  const daisy = new Geo(PN); { const p = [V(0, 0, 0), V(.006, .06, 0), V(.012, .115, .004)]; strip(daisy, p, .0014, GR, V(0, 0, 1)); strip(daisy, p, .0014, GR, V(1, 0, 0)); petals(daisy, p[2], V(.2, .95, .15).normalize(), 15, .0155, .3, .12, [1, 1, 1], [.8, .5, .03], .0055); for (let i = 0; i < 6; i++) { const a = i * 1.05; strip(daisy, [V(0, .004, 0), V(Math.cos(a) * .025, .014, Math.sin(a) * .025), V(Math.cos(a) * .045, .008, Math.sin(a) * .045)], .006, GR, UP); } }
  const dan = new Geo(PN); { const p = [V(0, 0, 0), V(-.004, .05, .003), V(0, .1, .006)]; strip(dan, p, .0016, [.25, .25, .1], V(0, 0, 1)); strip(dan, p, .0016, [.25, .25, .1], V(1, 0, 0)); for (let k = 0; k < 3; k++) petals(dan, p[2].clone().add(V(0, k * .0025, 0)), V(.1 * (k - 1), 1, .1).normalize(), 16, .017 - k * .0042, .24, .15 + k * .25, [.95, .62, .03], [.85, .5, .02], .004, 0); for (let i = 0; i < 8; i++) { const a = i * .785 + .2; strip(dan, [V(0, .004, 0), V(Math.cos(a) * .04, .02, Math.sin(a) * .04), V(Math.cos(a) * .075, .014, Math.sin(a) * .075), V(Math.cos(a) * .1, .004, Math.sin(a) * .1)], .0085, GR, UP); } }
  const clover = new Geo(PN); for (let k = 0; k < 9; k++) { const a = k * 2.4, d = .012 + .013 * Math.sqrt(k) * 1.3, h = .022 + r() * .03, p = V(Math.cos(a) * d * 2, h, Math.sin(a) * d * 2); strip(clover, [V(p.x * .4, 0, p.z * .4), p], .0009, GR, V(0, 0, 1)); petals(clover, p, V((r() - .5) * .5, 1, (r() - .5) * .5).normalize(), 3, .0125, 1.15, .12, [.1, .19, .055], [.1, .19, .055], .001, 0, .14); }
  const put = (geo, n, pick, tint, sc) => {
    n = Math.round(n * q); const im = new THREE.InstancedMesh(geo.build(), mat, n), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), C = new THREE.Color(); let i = 0, tr = 0;
    while (i < n && tr++ < n * 30) { const [x, z] = pick(); if (sample(x, z, 2) > .35 || Math.hypot(x - TREE.x, z - TREE.z) < .6 || (Math.abs(x - COOP.x) < 1 && Math.abs(z - COOP.z) < .9)) continue; const s = sc[0] + r() * (sc[1] - sc[0]); Q.setFromAxisAngle(UP, r() * 6.28); M.compose(V(x, heightAt(x, z) - .005, z), Q, V(s, s, s)); im.setMatrixAt(i, M); C.set(...tint()); im.setColorAt(i, C); i++; }
    im.count = i; im.frustumCulled = false; im.receiveShadow = true; im.castShadow = geo === cosmos; if (im.castShadow) im.customDepthMaterial = fxDepth({ key: 'flower', vPars: LEAF_V + '', vBegin: '' }); scene.add(im);
  };
  const near = (sx, sz) => [(r() + r() - 1) * sx, (r() + r() - 1) * sz];
  const border = () => { const k = r(); return k < .62 ? [lerp(-YARD.x + .3, YARD.x - .5, r()), -YARD.z + .35 + r() * r() * 1.1] : k < .82 ? [-YARD.x + .35 + r() * r() * .9, lerp(-YARD.z, 3, r())] : [YARD.x - .35 - r() * r() * .9, lerp(-2.5, 3.5, r())]; };
  put(cosmos, 360, border, () => { const k = r(); return k < .42 ? [.78, .2, .42] : k < .7 ? [.88, .5, .66] : k < .9 ? [.92, .88, .88] : [.42, .02, .12]; }, [.85, 1.45]);
  const cl = Array.from({ length: 26 }, () => near(10, 9)); const clump = () => { const c = cl[Math.floor(r() * cl.length)]; return [c[0] + (r() + r() - 1) * 1.1, c[1] + (r() + r() - 1) * 1.1]; };
  put(daisy, 1500, clump, () => [.93, .92, .9], [.8, 1.35]); put(dan, 330, () => near(10, 9), () => [1, 1, 1], [.8, 1.25]); put(clover, 3600, clump, () => [1, 1, 1], [.9, 1.7]);
}

// ---- 柵・小屋・切り株・石 ----
export const POSTS = [], STUMP = { x: 1.9, z: -4.9 };
function props(scene, q) {
  const r = rng(12), g = new Geo(WN), b = new Geo(WN), X = YARD.x, Z = YARD.z;
  const cs = [[-X, -Z], [X, -Z], [X, Z], [-X, Z]];
  for (let e = 0; e < 4; e++) {
    const [ax, az] = cs[e], [bx, bz] = cs[(e + 1) % 4], L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 1.9), P = [];
    for (let i = 0; i <= n; i++) { const t = i / n, x = lerp(ax, bx, t) + (r() - .5) * .06, z = lerp(az, bz, t) + (r() - .5) * .06, y = heightAt(x, z), l = V((r() - .5) * .07, 0, (r() - .5) * .07); P.push([x, y, z]); if (i < n) tube(g, [V(x, y - .1, z), V(x + l.x * .5, y + .5, z + l.z * .5), V(x + l.x, y + .98 + r() * .09, z + l.z)], [.056, .052, .047], 8, r, r(), true); }
    for (let i = 0; i < n; i++) for (const h of [.34, .62, .88]) { const a = P[i], c = P[i + 1], dx = (c[0] - a[0]) * .05, dz = (c[2] - a[2]) * .05, hh = () => h + (r() - .5) * .05, m = V((a[0] + c[0]) / 2, (a[1] + c[1]) / 2 + h - .012, (a[2] + c[2]) / 2); tube(g, [V(a[0] - dx, a[1] + hh(), a[2] - dz), m, V(c[0] + dx, c[1] + hh(), c[2] + dz)], [.03, .034, .028], 7, r, r(), true); }
  }
  // 小屋（足つき・ななめ板の屋根）
  const O = V(COOP.x, heightAt(COOP.x, COOP.z), COOP.z), w = .72, d = .55, y0 = .42, y1 = 1.22, at = (x, y, z) => V(O.x + x, O.y + y, O.z + z);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) plank(b, at(sx * (w - .04), -.1, sz * (d - .04)), at(sx * (w - .04), y1, sz * (d - .04)), .08, .08, V(0, 0, 1), r);
  plank(b, at(-w, y0, 0), at(w, y0, 0), d * 2, .04, UP, r);
  const wall = (n, f) => { for (let i = 0; i < n; i++) f((i + .5) / n); };
  wall(11, t => { const x = lerp(-w, w, t), door = Math.abs(x + .16) < .2; plank(b, at(x, door ? .93 : y0 - .02, d), at(x, y1 + .02, d), .126, .022, V(0, 0, 1), r); plank(b, at(x, y0 - .02, -d), at(x, y1 + .02, -d), .126, .022, V(0, 0, 1), r); });
  for (const s of [-1, 1]) { wall(9, t => { const z = lerp(-d, d, t), top = y1 + (1 - Math.abs(z) / d) * .36; plank(b, at(s * w, y0 - .02, z), at(s * w, top, z), .118, .022, V(1, 0, 0), r); }); for (let k = 0; k < 7; k++) { const t = k / 6.4, z = s * (d + .16) * (1 - t), y = y1 - .1 + .47 * t, n = V(0, .72, s * .6).normalize(); plank(b, at(-w - .16, y + .03 + (k % 2) * .004, z), at(w + .16, y + .03, z), .15, .022, n.clone().add(V(0, 0, s * .12)), r); } }
  plank(b, at(-w - .17, y1 + .415, 0), at(w + .17, y1 + .415, 0), .1, .05, UP, r);
  plank(b, at(-.38, y0 - .02, d + .02), at(-.38, .96, d + .02), .05, .03, V(0, 0, 1), r); plank(b, at(.06, y0 - .02, d + .02), at(.06, .96, d + .02), .05, .03, V(0, 0, 1), r); plank(b, at(-.42, .95, d + .02), at(.1, .95, d + .02), .06, .03, V(0, 0, 1), r);
  const ra = at(-.16, y0, d), rb = at(-.16, .0, d + 1.05); plank(b, ra, rb, .28, .025, UP, r); for (let i = 1; i < 8; i++) { const p = ra.clone().lerp(rb, i / 8); p.y += .022; plank(b, p.clone().add(V(-.13, 0, 0)), p.clone().add(V(.13, 0, 0)), .025, .018, UP, r); }
  // 切り株
  const S = STUMP, sy = heightAt(S.x, S.z); tube(g, [V(S.x, sy - .1, S.z), V(S.x, sy + .06, S.z), V(S.x + .01, sy + .3, S.z)], [.33, .26, .235], 14, r, .42, true);
  const wm = woodMat(false); for (const [k, mt] of [[g, wm], [b, wm]]) { const m = new THREE.Mesh(k.build(), mt); m.castShadow = m.receiveShadow = true; scene.add(m); }
  const dark = new THREE.Mesh(new THREE.BoxGeometry(w * 1.9, .78, d * 1.9), new THREE.MeshBasicMaterial({ color: 0x050302 })); dark.position.copy(at(0, .84, 0)); scene.add(dark);
  // 石
  const sg = new THREE.IcosahedronGeometry(1, 3), sp = sg.attributes.position; for (let i = 0; i < sp.count; i++) { const v = V().fromBufferAttribute(sp, i), k = .8 + .22 * Math.sin(v.x * 2.7 + 1) * Math.cos(v.z * 2.3) + .1 * Math.sin(v.y * 5 + v.x * 4); sp.setXYZ(i, v.x * k, v.y * k * .66, v.z * k * .85); } sg.computeVertexNormals();
  const sm = fx(new THREE.MeshStandardMaterial({ roughness: .85 }), { key: 'stone', vPars: 'varying vec3 vL;', vBegin: 'vL = position;', fPars: `varying vec3 vL; float sh; ${BUMP}`, color: `{ vec4 a=texture2D(uNoise,vL.xy*.21+vL.z*.13), b=texture2D(uNoise,vL.zy*.9+vL.x*.4); sh=a.b*.5+b.a*.5; diffuseColor.rgb*= .55+.8*sh; diffuseColor.rgb=mix(diffuseColor.rgb, vec3(.12,.14,.05), smoothstep(.55,.7,a.g)*.6*step(0.,vL.y)); }`, normal: 'normal = bump(normal, sh, .006);', ao: 'smoothstep(-.7,.4,vL.y)' });
  const st = new THREE.InstancedMesh(sg, sm, 150), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), C = new THREE.Color();
  for (let i = 0; i < 150; i++) { let x, z; const big = i < 26; do { x = (r() - .5) * 17; z = (r() - .5) * 14; } while (big ? Math.abs(x) < 6.5 && Math.abs(z) < 5.5 : sample(x, z, 2) < .3 && r() < .8); const s = big ? .06 + r() * .12 : .008 + r() * r() * .03; Q.setFromAxisAngle(UP, r() * 6.3); M.compose(V(x, heightAt(x, z) + s * .15, z), Q, V(s, s, s)); st.setMatrixAt(i, M); const k = .2 + r() * .16; C.setRGB(k * 1.05, k, k * .9); st.setColorAt(i, C); }
  st.castShadow = st.receiveShadow = true; st.frustumCulled = false; scene.add(st);
  // 落ち葉とわら
  const lg = new Geo(PN); { const c = [.95, .95, .95], P = [[0, 0, 0], [-.4, .012, .5], [.4, .01, .5], [-.33, .2, 1], [.33, .16, 1], [0, .1, 1.45], [0, -.08, .5], [0, .02, 1]].map(p => g => lg.v({ position: p.map((q, i) => i === 1 ? q * 1.2 : q * .7), normal: [p[0] * .7, 1, .1], aC: c, aP: 1 })).map(f => f()); lg.tri(P[0], P[1], P[6]); lg.tri(P[0], P[6], P[2]); lg.quad(P[1], P[3], P[7], P[6]); lg.quad(P[6], P[7], P[4], P[2]); lg.tri(P[3], P[5], P[7]); lg.tri(P[7], P[5], P[4]); }
  const lm = fx(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .7 }), { key: 'litter', spec: '.25', trans: 'diffuseColor.rgb*.5' });
  const litter = (geo, n, sz, pick, col) => { const m = new THREE.InstancedMesh(geo, lm, n); for (let i = 0; i < n; i++) { const [x, z] = pick(), s = sz[0] + r() * (sz[1] - sz[0]), e = .02; const nn = V(heightAt(x - e, z) - heightAt(x + e, z), .04, heightAt(x, z - e) - heightAt(x, z + e)).normalize(); Q.setFromUnitVectors(UP, nn.add(V((r() - .5) * .5, 0, (r() - .5) * .5)).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(UP, r() * 6.3)); M.compose(V(x, heightAt(x, z) + .003, z), Q, V(s, s, s)); m.setMatrixAt(i, M); C.setRGB(...col()); m.setColorAt(i, C); } m.receiveShadow = true; m.castShadow = true; m.frustumCulled = false; scene.add(m); };
  litter(lg.build(), Math.round(900 * q), [.018, .036], () => { const a = r() * 6.3, d = Math.sqrt(r()) * 5.5; return [TREE.x + .8 + Math.cos(a) * d, TREE.z + .8 + Math.sin(a) * d]; }, () => { const k = r(); return k < .5 ? [.3, .17, .06] : k < .8 ? [.42, .3, .08] : [.2, .1, .045]; });
  const sgx = new THREE.BoxGeometry(.05, .05, 1); litter(sgx, Math.round(900 * q), [.025, .075], () => { let x, z, k = 0; do { x = (r() - .5) * 15; z = (r() - .5) * 12; } while (sample(x, z, 2) < .35 && k++ < 40); return [x, z]; }, () => { const k = .7 + r() * .5; return [.5 * k, .38 * k, .19 * k]; });
}

// ---- 光の中の綿毛・虫、ちょう、舞う葉 ----
function floaters(scene) {
  const r = rng(4), n = 420, a = new Float32Array(n * 3), g = new THREE.BufferGeometry(); for (let i = 0; i < n * 3; i++) a[i] = r(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...G, uSunCol: { value: G.uSunGlow.value } }, vertexShader: `${WIND_GLSL} varying float vA; uniform vec3 uSunDir;
    void main(){ vec3 p = position; float id = p.x*91.+p.y*37.; vec3 b = vec3(10.,2.6,10.); vec3 w = p*b; w.xz += uWind.xy*uWind.w*(.12+.1*p.y); w += vec3(sin(uTime*.7+id),sin(uTime*.5+id*2.)*.7,cos(uTime*.6+id*3.))*.16;
      vec3 c = cameraPosition - b*.5; c.y = 0.; w = mod(w-c,b)+c; w.y += .06; vec4 v = viewMatrix*vec4(w,1.); gl_Position = projectionMatrix*v; float d=-v.z; gl_PointSize = min(18., (4.+fract(id)*7.)*projectionMatrix[1][1]/d*1.3);
      vec3 vd=normalize(w-cameraPosition); vA = (.05+pow(max(dot(vd,uSunDir),0.),4.)*1.2)*smoothstep(.3,1.2,d)*smoothstep(5.,3.5,d)*(.4+.6*sin(uTime*2.+id*7.)*sin(uTime*1.3+id)); }`,
    fragmentShader: `varying float vA; uniform vec3 uSunCol; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(uSunCol*2.2, max(vA,0.)*smoothstep(1.,.1,d)); }` });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 5; scene.add(p);
  // ちょう（紋白蝶）
  const w = []; for (const s of [-1, 1]) w.push(0, 0, .006, s * .023, 0, .017, s * .024, 0, .002, 0, 0, .004, s * .024, 0, .002, s * .015, 0, -.013, 0, 0, .004, s * .015, 0, -.013, 0, 0, -.006);
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(w, 3)); bg.setAttribute('normal', new THREE.Float32BufferAttribute(w.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  const bm = new THREE.InstancedMesh(bg, fx(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, color: 0xf6f1df }), { key: 'butter', vPars: 'varying vec2 vB;', vBegin: `{ vB = position.xz; float id = float(gl_InstanceID)*2.4; float t = uTime*.42+id*5.; float fl = sin(uTime*(26.+id)+id)*.75+.35; float ax=abs(position.x); vec3 q = vec3(sign(position.x)*ax*cos(fl), ax*sin(fl), position.z);
      vec3 c = vec3(sin(t)*3.2+cos(t*.6+id)*1.6, .55+.28*sin(t*2.7+id)+.06*sin(uTime*7.+id), cos(t*.8)*2.6-1.5+id*.3); vec2 h = normalize(vec2(cos(t)*3.2-sin(t*.6+id)*.96, -sin(t*.8)*2.1)+.001); transformed = c + vec3(q.x*h.y+q.z*h.x, q.y, -q.x*h.x+q.z*h.y); }`, fPars: 'varying vec2 vB;', color: 'diffuseColor.rgb *= mix(1.,.12,smoothstep(.0185,.0215,abs(vB.x))*step(.008,vB.y)); diffuseColor.rgb*=mix(.5,1.,smoothstep(.001,.004,abs(vB.x)));', trans: 'diffuseColor.rgb*.7' }), 3);
  const I = new THREE.Matrix4(); for (let i = 0; i < 3; i++) bm.setMatrixAt(i, I); bm.frustumCulled = false; scene.add(bm);
  // 舞いおちる葉
  const L = 26, lm = new THREE.InstancedMesh(new THREE.CircleGeometry(.02, 6).scale(.62, 1, 1), fx(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, color: 0x9a7a22 }), { key: 'fall', vBegin: `{ float id=float(gl_InstanceID)*1.713; float T=9.+fract(id)*7.; float k=fract(uTime/T+id*.37); vec3 a = vec3(uTime*2.1+id*9., uTime*1.3+id, uTime*1.7+id*3.); vec3 q=transformed; q.yz = mat2(cos(a.x),sin(a.x),-sin(a.x),cos(a.x))*q.yz; q.xz = mat2(cos(a.y),sin(a.y),-sin(a.y),cos(a.y))*q.xz;
      vec3 s = vec3(${TREE.x.toFixed(1)}+(fract(id*3.1)-.5)*5., 4.2, ${TREE.z.toFixed(1)}+(fract(id*5.7)-.5)*5.); s += vec3(uWind.x*k*3.4+sin(uTime*1.4+id*4.)*.3, -4.4*k, uWind.y*k*3.4+cos(uTime*1.2+id*4.)*.3); transformed = s+q*smoothstep(.45,1.3,distance(s,cameraPosition)); }`, trans: 'diffuseColor.rgb' }), L);
  for (let i = 0; i < L; i++) lm.setMatrixAt(i, I); lm.frustumCulled = false; lm.castShadow = false; scene.add(lm);
}
export function makePlants(scene, q) { bigTree(scene, q); farTrees(scene, q); flowers(scene, q); props(scene, q); floaters(scene); }
