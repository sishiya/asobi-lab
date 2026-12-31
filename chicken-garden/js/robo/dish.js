// 庭のえさ皿と麦つぶ。遠い足音を、いちばん先に知らせる。動きは時刻だけで決まる
import * as THREE from 'three';
import { fx, rng, clamp } from '../util.js';
import { heightAt } from '../land.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R0 = .105, GR = 3.6;
export class Dish {
  constructor(scene) {
    const r = rng(88), g = this.g = new THREE.Group(); scene.add(g); g.visible = false;
    const pf = [[0, .004], [.070, .004], [.084, .008], [.100, .026], [.105, .030], [.109, .029], [.108, .025], [.098, .015], [.086, .001], [.07, 0], [0, 0]].map(p => new THREE.Vector2(...p)), lg = new THREE.LatheGeometry(pf, 72), p = lg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), q = Math.hypot(x, z) / R0; p.setXYZ(i, x * (1 + .012 * Math.sin(a * 3 + 1)), p.getY(i) + .0022 * Math.sin(a * 5 + 2) * q * q, z * (1 + .012 * Math.sin(a * 3 + 1))); } lg.computeVertexNormals();
    const pan = this.pan = new THREE.Mesh(lg, fx(new THREE.MeshStandardMaterial({ color: 0x9aa3a8, roughness: .42, metalness: .8, side: THREE.DoubleSide }), { key: 'dish', vPars: 'varying vec3 vO;', vBegin: 'vO=position;', fPars: 'varying vec3 vO; float dR;', color: '{ float n=texture2D(uNoise,vO.xz*7.).b, f=texture2D(uNoise,vO.xz*31.+vO.y*9.).a, ru=smoothstep(.56,.72,n*.6+f*.4+smoothstep(.09,.106,length(vO.xz))*.10); diffuseColor.rgb=mix(diffuseColor.rgb*(.62+.6*f),vec3(.20,.085,.035)*(.6+f),ru); dR=.34+.3*f+.4*ru; }', rough: 'roughnessFactor=dR;' })); pan.castShadow = pan.receiveShadow = true; g.add(pan);
    const kg = new THREE.SphereGeometry(1, 14, 10), k = kg.attributes.position; for (let i = 0; i < k.count; i++) { const x = k.getX(i), y = k.getY(i), z = k.getZ(i); k.setXYZ(i, x * .0030 * (1 - .3 * z * z), (y - .35 * Math.exp(-x * x * 22) * Math.max(0, y)) * .0026 * (1 - .2 * z * z), z * .0062); } kg.computeVertexNormals();
    const N = this.n = 96; this.im = new THREE.InstancedMesh(kg, fx(new THREE.MeshStandardMaterial({ roughness: .55 }), { key: 'grain', vPars: 'varying vec3 vO;', vBegin: 'vO=position;', fPars: 'varying vec3 vO;', color: '{ float n=texture2D(uNoise,vO.xz*60.).a; diffuseColor.rgb*=.75+.5*n; diffuseColor.rgb*=mix(1.,.55,smoothstep(.0052,.0062,abs(vO.z))); }' }), N); this.im.castShadow = this.im.receiveShadow = true; this.im.frustumCulled = false; g.add(this.im); const C = new THREE.Color();
    // 0 番が主役の1つぶ: ひとつだけ、皿のまん中の、なにもない所にいる
    this.L = Array.from({ length: N }, (_, i) => { const a = r() * 6.283, d = i ? .022 + .058 * Math.sqrt(r()) : 0; this.im.setColorAt(i, i ? C.setRGB(.62, .36, .12).multiplyScalar(.75 + .5 * r()) : C.setRGB(.95, .58, .20)); return { x: Math.cos(a) * d, z: Math.sin(a) * d, y: .0066 + (i > 60 ? .004 : 0), w: r() * 6.283, h: r(), k: i ? .9 + .3 * r() : 1.35, v: [0, 1, 2, 3].map(() => [r() - .5, r() - .5, r(), r()]) }; });
  }
  put(x, z) { this.g.position.set(x, heightAt(x, z) + .001, z); }
  at(x, y, z) { return V(x, y, z).add(this.g.position); }
  // T: 時刻、S: 足音の時刻4つ
  update(T, S) {
    const A = [.010, .030, .055, .090], M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = V(), p = V(); let py = 0, tx = 0, tz = 0;
    const w4 = T - S[3]; if (w4 > 0) { const up = .034, t1 = 2 * Math.sqrt(2 * up / GR); if (w4 < t1) { const u = w4 / t1; py = 4 * up * u * (1 - u); tx = .5 * Math.sin(u * 3.14); tz = -.28 * Math.sin(u * 3.14); } else { const u = w4 - t1, d = Math.exp(-u * 7); py = .006 * Math.abs(Math.sin(u * 26)) * d; tx = .10 * Math.sin(u * 34) * d; tz = .10 * Math.cos(u * 34) * d; } }
    this.pan.position.y = py; this.pan.rotation.set(tx, .3, tz);
    this.L.forEach((o, i) => { let x = o.x, z = o.z, y = 0, rx = 0, ry = o.w, base = o.y;
      S.forEach((t0, j) => { const u = T - t0 - .02 - o.h * .025; if (u <= 0) return; const hero = !i, [vx, vz, a, b] = o.v[j], h = A[j] * (hero ? 1 : j < 1 ? .16 + .12 * a : j < 2 ? .3 + .35 * a : .45 + .6 * a), T1 = 2 * Math.sqrt(2 * h / GR), out = j === 3 && (hero || a > .45), far = (hero ? .012 : .016) * (j + 1) * (j > 2 ? 2.4 : .55); let c = 0, tt = u, hh = h, L = T1, go = 0; while (c < 4 && tt > L) { go += [.62, .25, .1, .03][c]; tt -= L; hh *= .16; L *= .4; c++; } if (c < 4) { const k = tt / L; y += 4 * hh * k * (1 - k); go += [.62, .25, .1, .03][c] * k; rx += (c ? 1 : 3) * Math.sin(k * 3.14) * (a - .5) * 3; ry += k * (b - .5) * (c ? .5 : 3); }
        const m = Math.hypot(x, z) || 1, dx = out ? (x / m || .8) * .085 : 0, dz = out ? (z / m || .4) * .085 : 0; x += (vx * far * 2 + dx) * Math.min(1, go); z += (vz * far * 2 + dz) * Math.min(1, go); if (out) base = base + (.0022 - base) * Math.min(1, go * 1.2); });
      const d = Math.hypot(x, z); if (d < R0 && w4 < 0 && d > .078) { x *= .078 / d; z *= .078 / d; } if (d < R0) y = Math.max(y, 0) + py * .9; M.compose(p.set(x, base + y, z), q.setFromEuler(e.set(rx, ry, 0)), s.setScalar(o.k)); this.im.setMatrixAt(i, M); }); this.im.instanceMatrix.needsUpdate = true;
  }
}
