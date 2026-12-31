// にわとりの体: 背骨の曲線にそって太さを決めた体に、羽根を1枚ずつ、かわら屋根のように重ねて植える。
// +Z が前、+Y が上。単位 m（めんどりの標準の大きさ）。骨はぜんぶ平ら（親子なし）で、flock.js が毎こま位置を決める。
import * as THREE from 'three';
import { rng, fx, fxDepth, Geo, G, lerp, clamp, sstep } from './util.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export const B = { body: 0, n0: 1, n1: 2, n2: 3, n3: 4, head: 5, tail: 6, wL: 7, wR: 8, thL: 9, thR: 10, shL: 11, shR: 12, ftL: 13, ftR: 14, toL: 15, toR: 16, jaw: 17 }, NB = 18;
const REG = { body: 0, neck: 1, wing: 2, tail: 3, skin: 4, beak: 5, leg: 6, eye: 7, fluff: 8, saddle: 9, prim: 10 };

// 体つき
export const SHAPE = {
  hen: { neckA: [.26, .078], headB: [.386, .138], hip: [.21, -.012], knee: [.044, .168, .028], hock: [.046, .092, -.034], foot: [.046, .014, .006], fat: 1.07, tail: 'hen', comb: .62, headS: 1, dens: 1 },
  cock: { neckA: [.298, .078], headB: [.478, .128], hip: [.245, -.012], knee: [.044, .2, .03], hock: [.047, .112, -.036], foot: [.047, .014, .008], fat: .93, tail: 'cock', comb: 1.25, headS: 1.06, dens: 1, up: .036 },
  chick: { neckA: [.232, .055], headB: [.306, .082], hip: [.19, -.005], knee: [.042, .15, .02], hock: [.045, .085, -.026], foot: [.045, .012, .01], fat: 1.02, tail: 'none', comb: 0, headS: 2.15, dens: 1, chick: true },
};
// 首の曲線（つけ根 A・頭のつけ根 H と、それぞれの向き）。形を作るときも、動かすときも同じ式
export function neckCurve(A, dA, H, dH, out) {
  const L = A.distanceTo(H) * .42 + .012, c1 = out.c1.copy(A).addScaledVector(dA, L), c2 = out.c2.copy(H).addScaledVector(dH, -L);
  for (let i = 0; i < 4; i++) { const t = i / 3, u = 1 - t; out.p[i].set(0, 0, 0).addScaledVector(A, u * u * u).addScaledVector(c1, 3 * u * u * t).addScaledVector(c2, 3 * u * t * t).addScaledVector(H, t * t * t); out.t[i].set(0, 0, 0).addScaledVector(A, -3 * u * u).addScaledVector(c1, 3 * u * u - 6 * u * t).addScaledVector(c2, 6 * u * t - 3 * t * t).addScaledVector(H, 3 * t * t).normalize(); }
  return out;
}
export const mkCurve = () => ({ p: [V(), V(), V(), V()], t: [V(), V(), V(), V()], c1: V(), c2: V() });
const mB = new THREE.Matrix4(), xx = V(), zz = V();
export function frameQ(tan, right, q) { zz.crossVectors(right, tan).normalize(); xx.crossVectors(tan, zz).normalize(); return q.setFromRotationMatrix(mB.makeBasis(xx, tan, zz)); }
export const DA = V(0, .82, .57).normalize(), DH = V(0, .96, .28).normalize();

export function restBones(S) {
  const P = Array.from({ length: NB }, () => V()), Q = Array.from({ length: NB }, () => new THREE.Quaternion()), R = V(1, 0, 0), set = (i, x, y, z) => P[i].set(x, y, z);
  set(0, 0, S.hip[0], S.hip[1]); const c = neckCurve(V(0, ...S.neckA), DA, V(0, ...S.headB), DH, mkCurve());
  for (let i = 0; i < 4; i++) { P[1 + i].copy(c.p[i]); frameQ(c.t[i], R, Q[1 + i]); }
  set(5, 0, ...S.headB); set(6, 0, S.hip[0] + .065, -.125); set(17, 0, S.headB[0] + .008 * S.headS, S.headB[1] + .034 * S.headS);
  for (const s of [0, 1]) { const m = s ? -1 : 1; set(7 + s, m * .062, S.hip[0] + .062, .055); set(9 + s, m * S.knee[0], S.knee[1], S.knee[2]); set(11 + s, m * S.hock[0], S.hock[1], S.hock[2]); set(13 + s, m * S.foot[0], S.foot[1], S.foot[2]); set(15 + s, m * S.foot[0], S.foot[1] - .006, S.foot[2] + .03); }
  return { P, Q };
}

const NAMES = [['position', 3], ['normal', 3], ['skinIndex', 4], ['skinWeight', 4], ['aF', 4], ['aR', 2], ['aSp', 3], ['aSn', 3]]; // aF: 羽根の中の横・縦、乱数、体の中の前後。aR: 部位・毛羽だち

export function buildHen(kind, lod = 1) {
  const S = SHAPE[kind], r = rng(kind.length * 31 + 5), g = new Geo(NAMES), dy = S.hip[0] - .21, up = S.up || 0;
  const W = (...a) => { const i = [0, 0, 0, 0], w = [0, 0, 0, 0]; let s = 0; a.forEach(([b, k], j) => { i[j] = b; w[j] = k; s += k; }); return { skinIndex: i, skinWeight: w.map(x => x / s) }; };
  // ---- 体の芯
  const nc = (() => { const c = mkCurve(), A = V(0, ...S.neckA), H = V(0, ...S.headB), L = A.distanceTo(H) * .42 + .012; return new THREE.CubicBezierCurve3(A, A.clone().addScaledVector(DA, L), H.clone().addScaledVector(DH, -L), H); })();
  const keys = [[V(0, .292 + dy, -.168), .012, .012], [V(0, .278 + dy, -.145), .036, .034], [V(0, .254 + dy, -.1), .064, .062], [V(0, .234 + dy, -.05), .08, .08], [V(0, .226 + dy, .0), .086, .086], [V(0, .23 + dy * .97, .042), .08, .083]];
  if (S.chick) keys.splice(0, 6, [V(0, .225, -.115), .012, .012], [V(0, .22, -.098), .042, .044], [V(0, .21, -.06), .07, .074], [V(0, .205, -.015), .082, .085], [V(0, .21, .03), .076, .08]);
  const nr = S.chick ? [[.0, .066, .07], [.35, .05, .052], [.7, .043, .044], [1, .042, .042]] : [[.0, .068, .074], [.22, .054, .06], [.45, .041, .045], [.7, .031, .033], [.88, .026, .027], [1, .022, .023]];
  for (const [t, a, b] of nr) keys.push([nc.getPoint(t), a * (kind === 'cock' && t > .1 ? 1.08 : 1), b]);
  keys.forEach((k, i) => { if (i < keys.length - nr.length) { k[1] *= S.fat; k[2] *= S.fat; } });
  const cv = new THREE.CatmullRomCurve3(keys.map(k => k[0]), false, 'centripetal'), nK = keys.length - 1, nBody = nK - nr.length + 1;
  const cr = (a, t) => { const i = Math.min(nK - 1, Math.floor(t)), f = t - i, p = j => keys[clamp(j, 0, nK)][a]; const p0 = p(i - 1), p1 = p(i), p2 = p(i + 1), p3 = p(i + 2); return .5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f); };
  const surf = (k, a) => { // k: 0..nK（尾→頭）、a: 0=背, π=腹
    const t = clamp(k / nK, 0, 1), c = cv.getPoint(t), tg = cv.getTangent(t), rt = V(1, 0, 0), u = V().crossVectors(tg, rt).normalize(); // u=背のほう
    if (u.y < 0 && tg.z > .3) u.negate(); if (tg.z <= .3 && u.z > 0) u.negate();
    const w = cr(1, k), h = cr(2, k), sa = Math.sin(a), ca = Math.cos(a), belly = ca < 0 ? 1.06 : 1;
    const p = c.clone().addScaledVector(rt, sa * w).addScaledVector(u, ca * h * belly); const n = rt.clone().multiplyScalar(sa / w).addScaledVector(u, ca / h).normalize(); return { p, n, t: tg, k };
  };
  const bw = k => { const n = clamp((k - (nBody - .75)) / (nK - nBody + .75)) * 3.6; if (n <= 0) return W([0, 1]); if (n < .6) return W([0, 1 - n / .6], [1, n / .6]); const q = clamp((n - .6) / 3 * 4, 0, 4), i = Math.min(3, Math.floor(q)), f = q - i; return W([1 + i, 1 - f], [i === 3 ? 5 : 2 + i, f]); };
  { const U = 40, A = 20, id = []; for (let i = 0; i <= U; i++) { const k = i / U * nK, row = []; for (let j = 0; j <= A; j++) { const s = surf(k, j / A * 6.28318); row.push(g.v({ position: s.p.addScaledVector(s.n, -.004).toArray(), normal: s.n.toArray(), ...bw(k), aF: [0, .3, .5, k / nK], aR: [S.chick ? REG.fluff : k > nBody ? REG.neck : REG.body, 0] })); } id.push(row); } for (let i = 0; i < U; i++) for (let j = 0; j < A; j++) g.quad(id[i][j], id[i + 1][j], id[i + 1][j + 1], id[i][j + 1]); }

  // ---- 羽根1枚。o: p つけ根, d 向き, n 表, L 長さ, w 幅, bend そり（先が n と逆へ）, cup 横の丸み, side 横への曲がり, reg, sk, sp ひらいたときの {p,d,n,L}
  const prof = { round: [.42, .86, 1, .84, .34], long: [.45, .8, .95, .86, .3], thin: [.6, .9, .85, .6, .12], quill: [.55, .9, 1, .95, .45] };
  const shape = (o, P) => { const out = [], R = P.length; let c = o.p.clone(), d = o.d.clone().normalize(), n = o.n.clone().addScaledVector(d, -o.n.dot(d)).normalize(); for (let i = 0; i < R; i++) { const s = V().crossVectors(d, n).normalize(), hw = o.w / 2 * P[i]; for (const k of [-1, 0, 1]) out.push([c.clone().addScaledVector(s, k * hw).addScaledVector(n, k ? -(o.cup ?? .22) * hw : 0).addScaledVector(d, k === 0 && i === R - 1 ? o.L * .07 : 0), n.clone().addScaledVector(s, k * .42).normalize()]); c = c.addScaledVector(d, o.L / (R - 1)); d = d.clone().addScaledVector(n, -(o.bend || 0) / (R - 1)).addScaledVector(s, (o.side || 0) / (R - 1)).normalize(); n = V().crossVectors(s, d).normalize(); } return out; };
  const feather = o => {
    let P = prof[o.prof || 'round']; if (o.fine) P = Array.from({ length: 9 }, (_, i) => i === 8 ? .12 : .55 + .45 * Math.sin((i + 1) / 8 * 2.4)); const a = shape(o, P), b = o.sp ? shape({ ...o, bend: .12, side: 0, ...o.sp }, P) : null, rn = r(), id = [], R = P.length;
    a.forEach(([p, n], q) => { const i = Math.floor(q / 3), k = q % 3 - 1; id.push(g.v({ position: p.toArray(), normal: n.toArray(), ...o.sk, aF: [k, i / (R - 1), rn, o.k ?? .4], aR: [o.reg, (o.fz ?? .5) * i / (R - 1)], aSp: b ? b[q][0].clone().sub(p).toArray() : 0, aSn: b ? b[q][1].clone().sub(n).toArray() : 0 })); });
    for (let i = 0; i < R - 1; i++) for (let k = 0; k < 2; k++) { const q = i * 3 + k; g.quad(id[q], id[q + 1], id[q + 4], id[q + 3]); }
  };
  const jit = q => (r() - .5) * q;
  if (S.chick) { // ひよこ: 細い綿毛
    const N = Math.round(3000 * lod); for (let i = 0; i < N; i++) { const k = .15 + Math.pow(r(), .85) * (nK - .15), s = surf(k, r() * 6.283); feather({ p: s.p.addScaledVector(s.n, -.003), d: s.t.clone().multiplyScalar(-1).addScaledVector(s.n, .75 + r() * .5).add(V(jit(.5), jit(.5) - .15, jit(.5))), n: s.n, L: .024 + r() * .02, w: .0062, bend: .5, reg: REG.fluff, sk: bw(k), k: k / nK, prof: 'thin', fz: 1.2 }); }
  } else {
    // 胴: 尾から頭へ列。うしろの列から植えて、前の列が上にかぶさる
    const rows = Math.round(17 * Math.sqrt(lod)), k0 = .55, k1 = nBody + .35;
    for (let i = 0; i < rows; i++) { const k = lerp(k0, k1, i / (rows - 1)), w = cr(1, k), n = Math.max(8, Math.round(w * 6.283 / .0205 * Math.sqrt(lod))); for (let j = 0; j < n; j++) { const a = (j + (i % 2) * .5 + jit(.35)) / n * 6.283, s = surf(k + jit(.12), a), bel = -Math.cos(a), rear = sstep(3, .8, k) * sstep(-.2, .5, bel); const fl = rear; feather({ p: s.p.addScaledVector(s.n, .0015), d: s.t.clone().multiplyScalar(-1).addScaledVector(s.n, .1 + fl * .35).add(V(jit(.12), jit(.12) - .1 * Math.abs(Math.sin(a)), jit(.12))), n: s.n, L: (.04 + jit(.006)) * (1 + fl * .35), w: .031, bend: .32 + fl * .5, reg: fl > .5 ? REG.fluff : REG.body, sk: bw(k), k: k / nK, prof: fl > .5 ? 'thin' : 'round', fz: .35 + fl * .7 }); } }
    // 首（頸羽）: 細長く、肩にかかる
    const NR = Math.round(15 * Math.sqrt(lod)), ck = kind === 'cock'; for (let i = 0; i < NR; i++) { const k = lerp(nBody + .25, nK - .05, Math.pow(i / (NR - 1), .9)), w = cr(1, k), n = Math.max(9, Math.round(w * 6.283 / .0125 * Math.sqrt(lod))), f = i / (NR - 1); for (let j = 0; j < n; j++) { const a = (j + (i % 2) * .5 + jit(.4)) / n * 6.283, s = surf(Math.min(nK, k + jit(.1)), a); feather({ p: s.p.addScaledVector(s.n, .001), d: s.t.clone().multiplyScalar(-1).addScaledVector(s.n, .1).add(V(jit(.12), jit(.1), jit(.12))), n: s.n, L: lerp(ck ? .078 : .052, .02, Math.pow(f, 1.2)), w: lerp(ck ? .0165 : .019, .011, f), bend: .22, reg: REG.neck, sk: bw(k), k: k / nK, prof: ck ? 'thin' : 'long', fz: .6 }); } }
    // おんどりの腰の飾り羽
    if (ck) for (let i = 0; i < 90 * lod; i++) { const s = surf(lerp(1.1, 2.7, r()), (r() < .5 ? -1 : 1) * (.25 + r() * 1.05)); feather({ p: s.p.addScaledVector(s.n, .004), d: s.t.clone().multiplyScalar(-.8).add(V(Math.sign(s.p.x) * .14, -.5 - r() * .3, 0)), n: s.n, L: .085 + r() * .035, w: .0115, bend: .25, reg: REG.saddle, sk: W([0, 1]), prof: 'thin', fz: .9, k: .2 }); }
  }
  // ---- 頭
  const hs = S.headS, H = V(0, S.headB[0] + .012 * hs, S.headB[1] + .016 * hs), hw = W([5, 1]), hp = (x, y, z) => H.clone().add(V(x, y, z).multiplyScalar(hs));
  const headP = (la, lo) => { const c = Math.cos(la), z = c * Math.cos(lo), x = c * Math.sin(lo), y = Math.sin(la), f = Math.max(0, z); return V(x * (.0186 - f * f * .0055), y * (.0205 - f * f * .0065) + .001 * f, z * (z > 0 ? .0285 : .0225)); };
  { for (let i = 0; i < 315; i++) r(); const A = S.chick ? 14 : 26, B = S.chick ? 20 : 40, ids = new Map(), hs0 = (i, j) => { const la = -1.571 + i / A * 3.1416, lo = j / B * 6.2832; return headP(la, lo); }, vt = (i, j, R) => { const k = i + ',' + j + ',' + R; if (!ids.has(k)) { const p = hs0(i, j), n = V(p.x / .00034, p.y / .0004, p.z / .0007).normalize(); ids.set(k, g.v({ position: hp(p.x, p.y, p.z).toArray(), normal: n.toArray(), ...hw, aF: [0, .45, .5, .97], aR: [R, 0] })); } return ids.get(k); };
    for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) { const p = hs0(i + .5, j + .5), R = S.chick ? REG.fluff : p.z > -.002 - p.y * .1 && p.y < .0165 ? REG.skin : REG.neck; g.quad(vt(i, j, R), vt(i, j + 1, R), vt(i + 1, j + 1, R), vt(i + 1, j, R)); } }
  for (let i = 0; i < (S.chick ? 900 : 200) * lod; i++) { const la = -1.3 + r() * 2.8, lo = r() * 6.283, p = headP(la, lo), n = V(p.x, p.y, p.z * .6).normalize(); if (S.chick ? p.z > .021 || Math.hypot(Math.abs(p.x) - .015, p.y - .004, p.z - .012) < .0075 : (p.z > .001 - p.y * .1 && p.y < .017) || p.z > .017) continue; feather({ p: hp(p.x, p.y, p.z), d: V(n.x * .3, -.25 + n.y * .3, -1).addScaledVector(n, S.chick ? .5 : .16), n, L: (S.chick ? .012 : .0145) * hs, w: (S.chick ? .0024 : .0072) * hs, bend: .35, reg: S.chick ? REG.fluff : REG.neck, sk: hw, k: .97, prof: S.chick ? 'thin' : 'long', fz: .2 }); }
  const ball = (c, rad, reg, sk, sc = V(1, 1, 1), f = null) => { const id = [], A = 8, C = 12; for (let i = 0; i <= A; i++) { const row = []; for (let j = 0; j <= C; j++) { const la = -1.571 + i / A * 3.1416, lo = j / C * 6.2832, n = V(Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)), p = n.clone().multiply(sc).multiplyScalar(rad); if (f) f(p); row.push(g.v({ position: c.clone().add(p).toArray(), normal: n.clone().divide(sc).normalize().toArray(), ...sk, aF: [n.x, n.y, n.z, 0], aR: [reg, 0] })); } id.push(row); } for (let i = 0; i < A; i++) for (let j = 0; j < C; j++) g.quad(id[i][j], id[i][j + 1], id[i + 1][j + 1], id[i + 1][j]); };
  for (const s of [-1, 1]) { ball(hp(s * .0135, .0045, .0105), .0052 * hs, REG.eye, hw, V(.75, 1, 1)); if (!S.chick) ball(hp(s * .0158, -.0065, -.0035), .0058, REG.skin, hw, V(.35, 1.15, .85)); }
  // くちばし（上と下）
  const beak = (up2, sk) => { const id = [], n = 7, m = 8; for (let i = 0; i <= n; i++) { const t = i / n, row = [], rr = Math.pow(1 - t, .62); for (let j = 0; j <= m; j++) { const a = (up2 ? 0 : 3.1416) + j / m * 3.1416, x = Math.cos(a) * .0082 * rr, y = Math.sin(a) * (up2 ? .0088 : .0052) * rr; row.push(g.v({ position: hp(x, y - .0035 - (up2 ? t * t * .0065 : t * t * .001), .0225 + t * (up2 ? .0235 : .0175) * (S.chick ? .5 : 1)).toArray(), normal: V(Math.cos(a), Math.sin(a), .4).normalize().toArray(), ...sk, aF: [0, t, .5, 0], aR: [REG.beak, 0] })); } id.push(row); } for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) g.quad(id[i][j], id[i][j + 1], id[i + 1][j + 1], id[i + 1][j]); };
  beak(true, hw); beak(false, W([17, 1]));
  // とさか（単冠）と肉ぜん: 厚みのある板
  const slab = (pts, base, thick, sk) => { const n = pts.length, side = [[], []], mid = pts.map((p, i) => p.clone().add(base[i]).multiplyScalar(.5)); for (const s of [0, 1]) for (let i = 0; i < n; i++) { const m = s ? -1 : 1; side[s].push([base[i], thick], [mid[i], thick * 1.05], [pts[i], thick * .3]); } const id = side.map((q, s) => q.map(([p, t]) => g.v({ position: hp(p.x + (s ? -t : t), p.y, p.z).toArray(), normal: [s ? -1 : 1, .15, 0], ...sk, aF: [0, .8, .5, 0], aR: [REG.skin, 0] }))); for (let i = 0; i < n - 1; i++) for (let k = 0; k < 2; k++) { const a = i * 3 + k; g.quad(id[0][a], id[0][a + 3], id[0][a + 4], id[0][a + 1]); g.quad(id[1][a], id[1][a + 1], id[1][a + 4], id[1][a + 3]); } for (let i = 0; i < n - 1; i++) g.quad(id[0][i * 3 + 2], id[0][i * 3 + 5], id[1][i * 3 + 5], id[1][i * 3 + 2]); };
  if (S.comb) {
    const c = S.comb, top = [], bs = [], M = 40; for (let i = 0; i <= M; i++) { const t = i / M, z = lerp(.027, -.026, t), arch = Math.sin(clamp(t * 1.02 + .02) * 3.1416), tooth = Math.pow(Math.abs(Math.sin(t * 3.1416 * 5 + .2)), .8); const y0 = .0165 - Math.pow((t - .42) * 1.5, 2) * .016; bs.push(V(0, y0 - .003, z)); top.push(V(Math.sin(t * 4) * .0015, y0 + c * (.006 + .021 * Math.pow(arch, .6) * (.45 + .55 * tooth)), z - t * .006 - tooth * .003 * c)); } slab(top, bs, .0021 + c * .0009, hw);
    for (const s of [-1, 1]) ball(hp(s * .0062, -.0165 - .0065 * c, .0195), .0085 * (.62 + c * .5), REG.skin, W([5, .75], [17, .25]), V(.28, 1.35 + c * .15, .85), p => { p.z -= p.y * .1; });
  }
  // ---- つばさ: たたんだ形と、ひらいた形の両方を持つ
  for (const s of [1, -1]) {
    const bone = s > 0 ? 7 : 8, sk = W([bone, 1]), cy = .247 + dy, cz = -.028, E = V(.098 * S.fat, .092, .172), SH = V(s * .062, S.hip[0] + .062, .055);
    const wp = (z, y) => { const a = clamp(1 - ((z - cz) / E.z) ** 2 - ((y - cy) / E.y) ** 2, .04, 1), x = E.x * Math.sqrt(a); return { p: V(s * x, y, z), n: V(s * x / E.x ** 2, (y - cy) / E.y ** 2, (z - cz) / E.z ** 2).normalize() }; };
    const cs = S.chick ? .45 : 1, open = (t, c, L, w, ang) => ({ p: SH.clone().add(V(s * (.01 + t * .205) * cs, .006 - c * .012, (.025 - c * .055 - t * t * .03) * cs)), d: V(s * Math.sin(ang), -.03, -Math.cos(ang)), n: V(0, 1, 0), L, w });
    if (S.chick) { for (let i = 0; i < 40; i++) { const t = r(), q = r(), f = wp(lerp(.035, -.06, t), .235 - q * .045); feather({ p: f.p, d: V(0, -.25, -1).addScaledVector(f.n, .25), n: f.n, L: .034, w: .01, bend: .3, reg: REG.fluff, sk, prof: 'thin', k: .5, fz: .6, sp: open(t, q, .034, .01, t) }); } continue; }
    // 風切（下の層から）
    for (let i = 0; i < 9; i++) { const t = i / 8, f = wp(lerp(-.055, -.02, t), lerp(.205, .25, t) + dy); feather({ p: f.p.addScaledVector(f.n, .001 + t * .003), d: V(-s * .1, .06 + t * .1, -1), n: f.n, L: .122, w: .02, bend: .16, reg: REG.prim, sk, prof: 'quill', k: .3, fz: .1, sp: open(.6 + .4 * (1 - t), .5, .135, .03, .25 + (1 - t) * 1.0) }); }
    for (let i = 0; i < 11; i++) { const t = i / 10, f = wp(lerp(-.005, -.075, t), lerp(.196, .272, t) + dy); feather({ p: f.p.addScaledVector(f.n, .005 + t * .003), d: V(-s * .06, .0 + t * .05, -1), n: f.n, L: .108 - t * .022, w: .031, bend: .25, reg: REG.wing, sk, prof: 'quill', k: .3, fz: .12, sp: open(.58 * (1 - t), .55, .115, .036, .12) }); }
    // 雨おおい
    const CR = [[-.03, 10, .052, .027], [.0, 10, .044, .025], [.026, 9, .038, .024], [.048, 8, .034, .022], [.066, 6, .03, .02]]; CR.forEach(([z0, n, L, w], q) => { for (let i = 0; i < n; i++) { const t = (i + .5) / n, y = lerp(.19, .3, t) + dy + jit(.004), f = wp(z0 - Math.abs(t - .5) * -.018 - t * .012 + jit(.005), y); feather({ p: f.p.addScaledVector(f.n, .009 - q * .0005), d: V(-s * .05, -.03, -1).addScaledVector(f.n, .06), n: f.n, L: L + jit(.004), w: w * 1.12, bend: .25, reg: REG.wing, sk, k: .45, fz: .2, sp: open((1 - t) * .9 + .04, .36 - q * .09, L * .95, w * 1.35, .1 + (1 - t) * .5) }); } });
  }
  // ---- 尾
  const TB = V(0, .287 + dy, -.13), tw = W([6, 1]);
  if (S.tail === 'hen') {
    for (let l = 0; l < 2; l++) for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const t = i / 6, el = lerp(1.12, .18, t); feather({ p: TB.clone().add(V(s * (.004 + t * .021), .004 - t * .024 - l * .004, .004)), d: V(s * (.1 + t * .2), Math.sin(el), -Math.cos(el) * 1.0), n: V(s, .32 + t * .35, .25), L: (.108 - t * .012) * (l ? .72 : 1), w: .036, bend: .12, side: 0, cup: .12, reg: REG.tail, sk: tw, prof: 'quill', k: .05, fz: .15 }); }
    for (let i = 0; i < 46 * lod; i++) { const a = jit(3.6), rr = r(); feather({ p: TB.clone().add(V(Math.sin(a) * (.02 + rr * .018), Math.cos(a) * .026 - .006, .012 + rr * .026)), d: V(Math.sin(a) * .32, .42 + Math.cos(a) * .3, -1), n: V(Math.sin(a), Math.cos(a), .35), L: .055 + r() * .014, w: .029, bend: .3, reg: REG.body, sk: W([6, .7], [0, .3]), k: .1, fz: .35 }); }
  } else if (S.tail === 'cock') {
    for (const s of [-1, 1]) { for (let i = 0; i < 7; i++) { const t = i / 6, el = lerp(1.3, .4, t); feather({ p: TB.clone().add(V(s * (.004 + t * .02), .004 - t * .024, 0)), d: V(s * (.08 + t * .16), Math.sin(el), -Math.cos(el)), n: V(s, .3, .25), L: .135, w: .037, bend: .15, cup: .12, reg: REG.tail, sk: tw, prof: 'quill', k: .05, fz: .1 }); }
      for (let i = 0; i < 9; i++) { const t = i / 8, el = lerp(1.5, .75, t) + jit(.1); feather({ p: TB.clone().add(V(s * (.006 + t * .02), .012 - t * .02, .008)), d: V(s * (.07 + t * .22), Math.sin(el), -Math.cos(el)), n: V(s * .35, Math.cos(el) + .1, Math.sin(el)), L: lerp(.33, .17, t) + jit(.02), w: lerp(.03, .02, t), bend: lerp(2.0, 1.5, t), cup: .3, reg: REG.tail, sk: tw, fine: true, k: .05, fz: .75 }); } }
    for (let i = 0; i < 60 * lod; i++) { const a = jit(3.8), rr = r(); feather({ p: TB.clone().add(V(Math.sin(a) * (.02 + rr * .02), Math.cos(a) * .026 - .006, .012 + rr * .03)), d: V(Math.sin(a) * .35, .3 + Math.cos(a) * .3, -1), n: V(Math.sin(a), Math.cos(a), .35), L: .075 + r() * .03, w: .017, bend: .6, reg: REG.saddle, sk: W([6, .7], [0, .3]), prof: 'long', k: .1, fz: .4 }); }
  }
  // ---- あし
  const lathe = (a, b, ra, rb, wa, wb, reg, seg, sid, shp) => { const d = b.clone().sub(a), t = d.clone().normalize(), s = V().crossVectors(t, Math.abs(t.z) > .8 ? V(0, 1, 0) : V(0, 0, 1)).normalize(), u = V().crossVectors(s, t), id = []; for (let i = 0; i <= seg; i++) { const f = i / seg, row = [], rr = shp ? shp(f) : lerp(ra, rb, f); for (let j = 0; j <= sid; j++) { const an = j / sid * 6.2832, n = s.clone().multiplyScalar(Math.cos(an)).addScaledVector(u, Math.sin(an)); row.push(g.v({ position: a.clone().addScaledVector(d, f).addScaledVector(n, rr).toArray(), normal: n.toArray(), ...(f < .5 ? wa : wb), aF: [an / 3.14159 - 1, f * d.length() * 100, .5, .3], aR: [reg, 0] })); } id.push(row); } for (let i = 0; i < seg; i++) for (let j = 0; j < sid; j++) g.quad(id[i][j], id[i + 1][j], id[i + 1][j + 1], id[i][j + 1]); return { s, u, t, d }; };
  const lt = S.chick ? .85 : 1;
  for (const s of [1, -1]) {
    const o = s > 0 ? 0 : 1, m = p => V(s * p[0], p[1], p[2]), K = m(S.knee), Hk = m(S.hock), F = m(S.foot), T = W([9 + o, 1]), SH = W([11 + o, 1]), FT = W([13 + o, 1]), TO = W([15 + o, 1]);
    const rad = f => lerp(.043, .0095, Math.pow(f, .75)) * (f < .12 ? .8 + f * 1.7 : 1), fr = lathe(K, Hk, 0, 0, T, T, S.chick ? REG.fluff : REG.body, 8, 12, f => rad(f) - .002);
    const RW = S.chick ? 9 : 9; for (let i = RW - 1; i >= 0; i--) { const f = i / RW, n = Math.round(lerp(14, 8, f) * (S.chick ? 2 : 1)); for (let j = 0; j < n; j++) { const an = (j + (i % 2) * .5 + jit(.3)) / n * 6.283, nn = fr.s.clone().multiplyScalar(Math.cos(an)).addScaledVector(fr.u, Math.sin(an)); feather({ p: K.clone().addScaledVector(fr.d, f).addScaledVector(nn, rad(f)), d: fr.t.clone().addScaledVector(nn, .16), n: nn, L: lerp(.044, .024, f), w: lerp(.028, .013, f) * (S.chick ? .4 : 1), bend: .5, reg: S.chick ? REG.fluff : REG.body, sk: T, k: .3, fz: .35 }); } }
    lathe(Hk.clone().add(V(0, .006, .002)), F, 0, 0, SH, SH, REG.leg, 10, 10, f => (.0062 + .0022 * Math.pow(1 - f, 3) + .0016 * f * f * f) * lt); ball(Hk, .0083 * lt, REG.leg, SH); ball(F.clone().add(V(0, -.002, 0)), .0085 * lt, REG.leg, FT, V(1, .85, 1));
    const toe = (ang, L) => { const d = V(Math.sin(ang), 0, Math.cos(ang)), g0 = F.clone().add(V(0, -.006, 0)), md = g0.clone().addScaledVector(d, L * .5).add(V(0, .0005, 0)), e = g0.clone().addScaledVector(d, L).add(V(0, -.002, 0)), cl = e.clone().addScaledVector(d, .011).add(V(0, -.003, 0)), fwd = Math.cos(ang) > 0 ? TO : FT; lathe(g0, md, .0052 * lt, .0046 * lt, FT, fwd, REG.leg, 3, 7); lathe(md, e, .0048 * lt, .0036 * lt, fwd, fwd, REG.leg, 3, 7); lathe(e, cl, .0028, .0006, fwd, fwd, REG.beak, 2, 6); };
    toe(0, .056 * lt); toe(.62, .045 * lt); toe(-.62, .045 * lt); toe(3.14 - s * .25, .024 * lt); if (kind === 'cock') lathe(Hk.clone().lerp(F, .62), Hk.clone().lerp(F, .6).add(V(-s * .006, .004, -.021)), .0035, .0008, SH, SH, REG.beak, 3, 6);
  }
  const geo = g.build(); geo.userData = { rest: restBones(S), S }; return geo;
}

// ---- 羽の色もよう（種類ごと） ----
// base 地, neck 首, tail 尾, edge ふちどりの色と強さ, bar 横じまの強さ, leg, sheen 黒い羽の緑のつや
const c = (r, g, b) => new THREE.Color(r, g, b);
export const BREED = {
  red: { base: c(.27, .07, .022), neck: c(.36, .115, .03), tail: c(.03, .02, .016), wing: c(.24, .058, .02), edge: c(.4, .15, .05), pat: [.35, 0, .1, 0], leg: c(.55, .37, .09) },        // ロードアイランドレッド
  buff: { base: c(.52, .29, .085), neck: c(.58, .3, .07), tail: c(.1, .05, .025), wing: c(.47, .235, .06), edge: c(.66, .43, .17), pat: [.4, 0, .1, 0], leg: c(.42, .36, .33) },       // 名古屋種ふう
  white: { base: c(.74, .71, .64), neck: c(.76, .71, .6), tail: c(.74, .72, .67), wing: c(.75, .72, .66), edge: c(.84, .82, .77), pat: [.3, 0, 0, 0], leg: c(.7, .47, .08) },            // 白色レグホン
  barred: { base: c(.5, .49, .47), neck: c(.54, .53, .5), tail: c(.46, .46, .45), wing: c(.48, .47, .455), edge: c(.085, .085, .09), pat: [0, 1, 0, 0], leg: c(.66, .45, .12) },          // 横斑プリマスロック
  black: { base: c(.016, .017, .02), neck: c(.018, .02, .022), tail: c(.013, .016, .018), wing: c(.016, .018, .02), edge: c(.035, .038, .04), pat: [.3, 0, 1, 0], leg: c(.13, .13, .14) }, // 黒（緑のつや）
  laced: { base: c(.56, .54, .5), neck: c(.42, .41, .39), tail: c(.035, .035, .04), wing: c(.54, .52, .48), edge: c(.018, .02, .023), pat: [1, 0, .4, 1], leg: c(.66, .46, .13) },       // 銀のふちどり（ワイアンドット）
  gold: { base: c(.033, .026, .022), neck: c(.62, .27, .042), tail: c(.012, .02, .018), wing: c(.26, .062, .02), edge: c(.72, .36, .07), pat: [.35, 0, 1, 2], leg: c(.58, .42, .13) },   // おんどり（赤笹）
  chick: { base: c(.93, .72, .27), neck: c(.95, .75, .29), tail: c(.8, .55, .14), wing: c(.78, .52, .13), edge: c(.9, .72, .3), pat: [.2, 0, 0, 0], leg: c(.75, .45, .16) },
};
export function henMaterial(br, uni) {
  const U = { uBase: { value: br.base }, uNeck: { value: br.neck }, uTail: { value: br.tail }, uWingC: { value: br.wing }, uEdge: { value: br.edge }, uPat: { value: new THREE.Vector4(...br.pat) }, uLeg: { value: br.leg }, uMech: { value: 0 }, uSp: { value: 0 }, uGlowC: { value: new THREE.Color(1, .35, .06) }, uPow: { value: 0 }, uFire: { value: 0 }, uCtl: { value: new THREE.Vector4() }, ...uni };
  const o = {
    key: 'hen', uniforms: U,
    // 舵: ひらいた翼のうしろの羽を、付け根をちょうつがいにして上げ下げする（uCtl: x 補助翼, y フラップ, zw 左右のスポイラー＝雨おおい）
    vPars: 'attribute vec4 aF; attribute vec2 aR; attribute vec3 aSp, aSn; uniform float uSpread, uFluff; uniform vec3 uRuf; uniform float uMech, uSp; uniform vec4 uCtl; varying vec2 vM; float ctl(){ if(aR.x<1.5||(aR.x>2.5&&aR.x<9.5)) return 0.; float sd=sign(position.x+aSp.x); return uSpread*(aR.x>9.5?uCtl.x*sd+uCtl.y*.25:aF.w<.4?uCtl.y+uCtl.x*sd*.45:-(sd>0.?uCtl.z:uCtl.w)); } float mFld(vec3 p, float r){ return clamp(p.y/.56,0.,1.)*.72 + r*.16 + .2*smoothstep(.41,.47,p.y)*step(0.,p.z); } varying vec4 vF; varying float vR; varying float vY; varying vec3 vO;',
    vNormal: 'objectNormal = normalize(objectNormal + aSn*uSpread); { float a=ctl()*smoothstep(.1,.3,aF.y); if(a!=0.){ float c=cos(a),s=sin(a); objectNormal.yz=vec2(objectNormal.y*c+objectNormal.z*s,objectNormal.z*c-objectNormal.y*s); } }',
    vBegin: `{ vF = aF; vR = aR.x; vY = position.y; vO = position; float fd = mFld(position, aF.z); vM = vec2(uMech*1.36-.12-fd, uSp*1.36-.12-fd); float isF = step(.0001,aR.y); float wv = exp(-pow((vM.x-.04)*20.,2.)) + exp(-pow((vM.y-.04)*20.,2.)); transformed += aSp*uSpread; { float g=ctl(); if(g!=0.){ float w=max(aF.y-.2,0.)*(aF.w<.4?.125:.062); transformed.y-=sin(g)*w; transformed.z+=(1.-cos(g))*w; } } float a = aR.y; vec3 n0 = normalize(normal + aSn*uSpread);
      float fl = sin(uTime*(6.+aF.z*7.)+aF.z*50.+position.z*30.); transformed += n0*(isF*aF.y*wv*.009 + a*a*uFluff*.03 + a*a*uRuf.y*.011*(.6+.4*fl)) + vec3(uRuf.x,0.,uRuf.z)*a*a*.016*(.75+.25*fl); }`,
  };
  const m = fx(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .6 }), { ...o,
    fPars: `uniform vec3 uBase,uNeck,uTail,uWingC,uEdge,uLeg; uniform vec4 uPat; varying vec4 vF; varying float vR; varying float vY; varying vec3 vO; float fRough; float fMe; vec3 fEm; uniform vec3 uGlowC; uniform float uPow, uMech, uFire; varying vec2 vM; float fSkin; float fSheen; vec3 fTr;`,
    color: `{ float R = floor(vR+.5); float x = vF.x, t = vF.y; vec3 col = uBase; fRough=.62; fSkin=0.; fSheen=0.; fTr=vec3(.35); float ax=abs(x);
      if(R==4.){ col = mix(vec3(.36,.018,.014), vec3(.5,.05,.032), texture2D(uNoise,vec2(vF.z,vY*9.)).a); float pa=texture2D(uNoise,vO.zy*38.+vO.x*11.).b, pb=texture2D(uNoise,vO.zy*13.+vO.x*5.).a, pd=smoothstep(.25,.8,pa); col*=(.86+.26*pd)*(.90+.2*pb); fRough=.62-.24*pd; fSkin=1.; fTr=vec3(1.3,.35,.25); }
      else if(R==5.){ col = mix(uLeg*.75+.05, vec3(.62,.5,.3), t); fRough=.35; fTr=vec3(.3,.2,.1); }
      else if(R==6.){ float sc = smoothstep(.0,.25,abs(fract(t*2.6)-.5)); col = uLeg*(.62+.5*sc); fRough=.5; fTr=vec3(.2,.12,.05); }
      else if(R==7.){ float d = length(vF.yz-vec2(.0,.0)); col = d<(uPat.x==.2?.9:.42) ? vec3(.004) : d<.86 ? mix(vec3(.62,.2,.03),vec3(.42,.1,.015),smoothstep(.45,.85,d)) : vec3(.05,.02,.015); fRough=.06; fTr=vec3(0.); }
      else {
        float nk = R==1. ? 1. : 0.;
        col = R==1. ? uNeck : R==3. ? uTail : R==2. ? uWingC : R==10. ? mix(uWingC,uTail,.55) : R==9. ? (uPat.w>1.5 ? uNeck : uBase) : uBase;
        float edge = smoothstep(.45,.95,max(ax*.98, (t-.72)*3.4)); float hard = smoothstep(.5,.62,max(ax*.86,(t-.7)*2.9));
        float lace = uPat.w>.5&&uPat.w<1.5 ? hard : edge*uPat.x;
        if(R==8.) lace *= .25;
        if(uPat.w>1.5 && R!=1. && R!=9.) lace = 0.;
        if(uPat.w>1.5 && (R==1.||R==9.)){ lace = edge*.8; col = mix(col, vec3(.3,.07,.015), smoothstep(.5,0.,ax)*.55*smoothstep(1.,.3,t)); }
        if(uPat.w>.5&&uPat.w<1.5&&R==1.) lace = 1.-hard;
        col = mix(col, uEdge, clamp(lace,0.,1.));
        if(uPat.y>.5){ float f = R==3.||R==10. ? 5.5 : R==1. ? 3. : R==2. ? 3.6 : 2.6; float b = smoothstep(.3,.68,abs(fract(t*f+.18-ax*.09+vF.z*.22)*2.-1.)); col = mix(col, uEdge, b*.93); }
        float dp = fwidth(t)*26.; float barb = sin((t*22.+ax*7.)*6.2832*1.1); col *= 1. + barb*.13*clamp(1.5-dp*.8,0.,1.);
        col *= 1. - .22*smoothstep(.09,.02,ax)*step(.001,ax+t); col = mix(col, col*1.7+.01, smoothstep(.05,.0,ax)*.35);
        col *= mix(R==8.?.8:mix(.45,.86,smoothstep(.15,.6,dot(col,vec3(.33)))),1.05,smoothstep(.0,.55,t))*(.76+.44*vF.z); { float fr = texture2D(uNoise, vec2(x*.55+vF.z*7., t*.16+vF.z*3.)).a; if(t>.02 && max(ax-.62, (t-.8)*1.7)*1.6 + fr*.75 > 1.0 && vM.x<.03) discard; col *= .84+.32*fr; }
        fSheen = uPat.z*step(dot(col,vec3(.33)),.06); fRough = mix(.66,.42,fSheen); if(R==8.) fRough=.9;
        fTr = R==8. ? vec3(1.) : R==1.||R==9. ? vec3(.6) : vec3(.32);
      }
      fMe = smoothstep(.0,.05,vM.x)*step(.0001,uMech); fEm = vec3(0.); float sp = smoothstep(0.,.05,vM.y);
      if(fMe>0.){ float ed = max(ax,(t-.8)*4.6), fine = smoothstep(.55,.12,fwidth(ax)+fwidth(t)), ln = smoothstep(.9,.98,ed)*fine; float isF = R<4.||R>7.5 ? 1. : 0.; vec4 sc = texture2D(uNoise, vec2(vF.x*.06+vF.z, t*.9)); vec3 m; float ro = .13+.13*sc.a;
        if(R==4.) m = vec3(.72,.05,.035); else if(R==5.) m = vec3(.9,.72,.4); else if(R==6.) m = vec3(.5,.52,.56)*(.55+.6*smoothstep(.1,.2,abs(fract(t*.9)-.5))); else if(R==7.) m = vec3(.02);
        else if(R==1.) m = vec3(.86,.55,.2); else if(R==2.) m = vec3(.5,.035,.025); else if(R==3.) m = vec3(.12,.17,.27); else if(R==10.) m = vec3(.42,.44,.49); else if(R==9.) m = vec3(.86,.5,.16); else m = vec3(.3,.32,.37);
        vec3 s2 = R==4. ? vec3(.75,.05,.03) : R==1.||R==9. ? vec3(.74,.4,.09) : R==3. ? vec3(.1,.2,.42) : R==2. ? vec3(.8,.82,.86) : R==10. ? vec3(.12,.24,.5) : R==6. ? m : vec3(.74,.76,.8);
        m = mix(m,s2,sp*step(.5,abs(R-7.))); m *= .8+.35*vF.z; m *= 1.+.55*smoothstep(.66,.8,ed)*smoothstep(.94,.86,ed)*isF*fine; ro = mix(.42,ro,fine); m = mix(m, m*.2, ln*isF); ro = mix(ro,.6,ln*isF);
        float pow2 = uPow*(.75+.25*sin(uTime*7.+vF.z*30.)); if(R==7.){ float d=length(vF.yz); fEm = uGlowC*(smoothstep(.8,.3,d)*9.+.6)*(.35+uPow); }
        if((R==3.||R==10.)&&t>.2) fEm += uGlowC*mix(.12,smoothstep(.09,.03,ax),fine)*1.7*pow2; if(R==4.) fEm += uGlowC*.12*pow2;
        col = mix(col,m,fMe); fRough = mix(fRough,ro,fMe); fTr *= 1.-fMe; fSheen *= 1.-fMe; fSkin = max(fSkin,fMe); }
      { float g1 = smoothstep(-.02,.02,vM.x)*smoothstep(.085,.02,vM.x)*step(.001,uMech)*step(uMech,.999), g2 = smoothstep(-.02,.02,vM.y)*smoothstep(.085,.02,vM.y); fEm += (uGlowC*3.4*g1 + vec3(.2,.7,1.)*3.4*g2)*(.05+.95*smoothstep(.62,.95,max(ax,t))); }
      if(uFire>0.){ if(uFire>.5&&(R==2.||R==10.||R==3.)) discard; float q=texture2D(uNoise,vec2(vF.x*.10+vF.z*3.,t*.7-uTime*.55)).b, w=texture2D(uNoise,vec2(vF.z*5.,t*1.9-uTime*1.3)).a; float hh=q*.65+w*.45+.25*smoothstep(.12,.0,ax)-.35*smoothstep(.5,1.,ax); vec3 fc=mix(vec3(.55,.02,.012),vec3(2.7,.42,.04),smoothstep(.15,.5,hh)); fc=mix(fc,vec3(6.,2.5,.40),smoothstep(.45,.85,hh)); if(R==4.) fc=vec3(4.2,.5,.05)*(.6+w); if(R==5.||R==6.) fc=vec3(3.,1.3,.25)*(.5+.6*q); if(R==7.) fc=vec3(10.,7.6,4.)*smoothstep(1.,.2,length(vF.yz)); fEm=mix(fEm,fc,uFire); col*=1.-.9*uFire; fTr*=1.-uFire; }
      diffuseColor.rgb = col; }`, metal: 'metalnessFactor = fMe*mix(.95,.55,smoothstep(0.,.05,vM.y));', emis: 'totalEmissiveRadiance += fEm;',
    rough: 'roughnessFactor = fRough;', spec: '(fSkin>.5||fRough<.2 ? 1. : .3+.35*fSheen)',
    normal: `{ float R=floor(vR+.5); if(R<4.||R>7.5){ vec3 vd=normalize(vViewPosition); if(fSheen>.01){ float nv=dot(normal,vd); vec3 ir = .5+.5*cos(6.2832*(vec3(.0,.33,.62)+nv*.9+.35)); diffuseColor.rgb += ir*vec3(.012,.05,.035)*fSheen*pow(1.-abs(nv),.7); } }
      else if(R==4.&&uMech<.5&&uFire<.5){ float px=length(fwidth(vO)), q=smoothstep(.0004,.00015,px)*smoothstep(.00001,.00004,px); if(q>0.){ // 大写しのときだけ: 肌の細かなつぶとしわ
        vec3 p=vO*vec3(1.,1.,1.); float a=texture2D(uNoise,p.zy*14.+p.x*6.).a, b=texture2D(uNoise,p.zy*vec2(26.,30.)+p.x*14.).b, w=abs(texture2D(uNoise,p.zy*vec2(5.,15.)+p.x*3.).a-.5)*2.; float h=(smoothstep(.0,.22,w)*.5+smoothstep(.35,.7,b)*.55+a*.4)*.00036*q; vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition), r1=cross(dy,normal), r2=cross(normal,dx); float dt=dot(dx,r1); normal=normalize(abs(dt)*normal-sign(dt)*(dFdx(h)*r1+dFdy(h)*r2)); diffuseColor.rgb*=mix(1.,(.62+.25*smoothstep(.0,.3,w))*(.72+.4*b),q); } } }`,
    ao: 'mix(.45,1.,smoothstep(-.9,.45,(normal*mat3(viewMatrix)).y))*mix(.6,1.,smoothstep(.02,.2,vY))', trans: 'diffuseColor.rgb*fTr',
  });
  m.metalness = 0; return { mat: m, depth: fxDepth(o) };
}
