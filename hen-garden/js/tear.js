// 地上の鶏の涙: 目のふちからあふれた大つぶが、ふた筋になってほおをつたい、あごの先からつぎつぎに落ちる。頭の骨の空間（めんどりの寸法）に置く
// 水は「色」を持たせない。下の肌がすけて見え、光の来る側に小さな照り、反対の底に集まった光の三日月だけを足す
import * as THREE from 'three';
import { G, clamp, lerp, sstep } from './util.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const H = V(0, .386 + .012, .138 + .016); // 頭のまん中（hen.js の hp と同じ）
const skin = (y, z, up = 0) => { const f = Math.max(0, z / .0285), rx = .0186 - f * f * .0055, ry = .0205 - f * f * .0065; return V(rx * Math.sqrt(Math.max(.05, 1 - (y / ry) ** 2 - (z / .0285) ** 2)) + up, y, z); }; // ほおの表面
const LINE = [[-.0010, .0116], [-.0034, .0121], [-.0060, .0120], [-.0088, .0124], [-.0114, .0122], [-.0136, .0119], [-.0152, .0118]];
const VS = 'varying vec3 vN,vP; varying vec2 vU; void main(){ vU=uv; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }';
const DROP = `varying vec3 vN,vP; varying vec2 vU; uniform vec3 uSunDir; uniform float uA;
  void main(){ vec3 n=normalize(vN), v=normalize(cameraPosition-vP); float nv=clamp(dot(n,v),0.,1.); vec3 L=normalize(uSunDir+vec3(0.,.55,0.)), lt=L-v*dot(L,v); lt/=max(length(lt),.2); vec3 nt=n-v*nv; float s=dot(nt,lt), e=1.-nv;
    float rim=smoothstep(.45,.95,e)*(1.-smoothstep(.95,1.,e)); float moon=smoothstep(.25,.80,-s)*smoothstep(.10,.45,nv); float spot=smoothstep(.30,.12,length(nt-lt*.52)); float win=smoothstep(.16,.05,length(nt+lt*.30-normalize(cross(v,lt)+1e-4)*.34));
    vec3 c=vec3(2.9,1.55,.80)*moon*.95+vec3(13.,10.5,7.6)*spot+vec3(1.5,1.3,1.2)*win+vec3(.85,.62,.52)*rim*max(s,0.)+vec3(.10,.06,.05); gl_FragColor=vec4(c*uA,(.10+.42*rim*max(.35-s,0.))*uA); }`;
const FILM = `varying vec3 vN,vP; varying vec2 vU; uniform vec3 uSunDir; uniform float uA,uK,uG;
  void main(){ if(vU.x>uK) discard; vec3 n=normalize(vN), v=normalize(cameraPosition-vP), h=normalize(v+normalize(uSunDir+vec3(0.,.55,0.))); float sp=pow(max(dot(n,h),0.),70.), w=pow(max(dot(n,h),0.),9.); float en=smoothstep(0.,.10,vU.x)*smoothstep(0.,.10,max(uK,.2)-vU.x+.02), br=.65+.35*sin(vU.x*41.)*sin(vU.x*17.+1.); gl_FragColor=vec4((vec3(8.,6.2,4.4)*sp*br+vec3(.34,.22,.17)*w)*uA*uG*en,.05*uA*en); }`;
const LINE2 = LINE.map(([y, z], i) => [y - .0004, z + .0030 + .0012 * Math.min(1, i / 4)]); // もうひと筋（くちばし寄り）
const N = 6, STEP = .34, LIFE = N * STEP, h1 = x => { const v = Math.sin(x * 127.1) * 43758.5453; return v - Math.floor(v); }; let GEO = null;
export class Tear {
  constructor(scene) {
    const mk = (g, fs, G1 = 1) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uSunDir: G.uSunDir, uA: { value: 1 }, uK: { value: 1 }, uG: { value: G1 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: VS, fragmentShader: fs })); m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; m.renderOrder = 8; scene.add(m); return m; };
    GEO ??= (() => { // しずく: 上がすぼまった形。形は全員で使いまわす
      const S = new THREE.SphereGeometry(1, 28, 22), p = S.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = y > 0 ? 1 - .52 * Math.pow(y, 1.5) : 1; p.setXYZ(i, p.getX(i) * k, y > 0 ? y * 1.28 : y, p.getZ(i) * k); } S.computeVertexNormals();
      const c = [LINE, LINE2].map(L => new THREE.CatmullRomCurve3(L.map(([y, z]) => skin(y, z, .0001)))), lid = []; for (let i = 0; i <= 14; i++) { const a = lerp(-2.75, -.45, i / 14); lid.push(V(.0150 + .0009 * Math.sin(i / 14 * Math.PI), .0045 + Math.sin(a) * .00485, .0105 + Math.cos(a) * .00485)); }
      return { S, c, wet: c.map(q => new THREE.TubeGeometry(q, 70, .00085, 8, false)), pool: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lid), 50, .00072, 8, false) }; })();
    this.wet = GEO.wet.map(g => mk(g, FILM, .9)); this.pool = mk(GEO.pool, FILM, 1.6); this.d = Array.from({ length: N }, () => mk(GEO.S, DROP)); this.all = [...this.wet, this.pool, ...this.d];
  }
  hide() { for (const m of this.all) m.visible = false; }
  // M: 頭の骨の行列、t: 泣きはじめてからの秒、b: だれか（ひよこは頭の大きさと場所がちがう）
  show(M, t, b, cam) { const big = cam ? 1 + 1.25 * sstep(.35, 1.1, cam.distanceTo(new THREE.Vector3().setFromMatrixPosition(M))) : 1; // 引きの絵でも、こぼれるのが見えるように
    const C = b?.S?.chick, hs = C ? b.S.headS : 1, B = M.clone().multiply(C ? new THREE.Matrix4().makeTranslation(0, b.S.headB[0] + .012 * hs, b.S.headB[1] + .016 * hs).scale(V(hs, hs, hs)) : new THREE.Matrix4().makeTranslation(H.x, H.y, H.z)), sc = B.getMaxScaleOnAxis(), q0 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(B)), q = new THREE.Quaternion();
    this.pool.visible = t > 0; this.pool.matrix.copy(B); this.pool.material.uniforms.uA.value = sstep(0, .6, t); this.pool.matrixWorldNeedsUpdate = true; const far = [0, 0];
    this.d.forEach((d, i) => { const w0 = t - .15 - i * STEP; if (w0 < 0) { d.visible = false; return; }
      // ふくらむ → ためらって → するりとすべり、あごの先でひと呼吸ためてから、ぽろりと落ちる。落ちたらつぎのしずくになる
      const n = Math.floor(w0 / LIFE), id = i + n * N + (b?.s || 0) * 7, u = w0 - n * LIFE, L = (i + n) % 2, k = .72 + .55 * h1(id), T1 = .30 + .10 * h1(id + 3), T2 = T1 + .62 + .22 * h1(id + 5), grow = sstep(0, .30, u), w = clamp((u - T1) / (T2 - T1)), s = w < .3 ? .14 * sstep(0, .3, w) : lerp(.14, 1, Math.pow((w - .3) / .7, 1.6)), hang = sstep(T2 - .04, T2 + .13, u), f = Math.max(0, u - T2 - .13), r = .00245 * k * (.25 + .75 * grow) * (C ? .6 : 1) * big; far[L] = Math.max(far[L], n ? 1 : s);
      const p = GEO.c[L].getPoint(clamp(s)); p.x += r * .22; p.applyMatrix4(B); p.y -= (.0012 * hang) * sc + 3.4 * f * f; if (f > .38) { d.visible = false; return; }
      const v = clamp((w - .3) * 3) * (1 - hang), str = 1 + .34 * v + .30 * hang * Math.exp(-f * 12); q.copy(q0).slerp(new THREE.Quaternion(), hang); d.visible = true; d.material.uniforms.uA.value = grow; d.matrix.compose(p, q, V(r * lerp(.62, .92, hang), r * str, r * .94 / Math.sqrt(str)).multiplyScalar(sc)); d.matrixWorldNeedsUpdate = true; });
    this.wet.forEach((m, L) => { this.far ??= [0, 0]; this.far[L] = t < .1 ? 0 : Math.max(this.far[L], far[L]); m.visible = !C && this.far[L] > .02; m.matrix.copy(B); m.matrixWorldNeedsUpdate = true; m.material.uniforms.uK.value = this.far[L]; m.material.uniforms.uA.value = .9; });
  }
}
