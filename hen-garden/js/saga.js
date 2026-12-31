// 「旅立ち」の前半: おんどりが機械の体になり、空・海・山をこえて、シューティングまで。つづきは finale.js
// 時刻 T（秒）だけで場面が決まる。CUTS がカット割り、KEY が大事な時刻。
import * as THREE from 'three';
import { G, clamp, lerp, sstep, damp, rng } from './util.js';
import { heightAt } from './land.js';
import { Mecha, LOCK, flameMat, flameGeo } from './mecha.js';
import { Vfx } from './vfx.js';
import { Shoot } from './shoot.js';
import { World } from './world.js';
import { carveMoon, makeEarth, makeMoon } from './space.js';
import { KEY } from './keys.js';
import { Finale } from './finale.js';
import { Watch } from './watch.js';
import { sculptAll } from './beasts.js';
export { KEY };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
// 進めぐあい: 音の合図は、この秒数だけ先に予約して、ぴったりの時刻に鳴らす
const AHEAD = .22;
const ez = (a, b, t) => { const k = clamp((t - a) / (b - a)); return k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; }, R = rng(66), rr = (a, b) => a + R() * (b - a);

// 山の高さ（world.js の hgt と同じ式。飛ぶ高さを決めるため）
const fr = x => x - Math.floor(x), hh = (x, y) => { let a = fr(x * .1031), b = fr(y * .1031), c = fr(x * .1031); const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fr((a + b) * c); };
const nd = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * f * (f * (f * 6 - 15) + 10), v = g * g * g * (g * (g * 6 - 15) + 10), du = 30 * f * f * (f * (f - 2) + 1), dv = 30 * g * g * (g * (g - 2) + 1), a = hh(i, j), b = hh(i + 1, j), c = hh(i, j + 1), d = hh(i + 1, j + 1), k = a - b - c + d; return [a + (b - a) * u + (c - a) * v + k * u * v, du * (b - a + k * v), dv * (c - a + k * u)]; };
const mountain = (x, z) => { let px = x * .0003, py = z * .0003, dx = 0, dy = 0, a = 0, b = 1; for (let i = 0; i < 7; i++) { const n = nd(px, py); dx += n[1]; dy += n[2]; a += b * n[0] / (1 + dx * dx + dy * dy); b *= .5; const q = .8 * px + .6 * py; py = (-.6 * px + .8 * py) * 2; px = q * 2; } const m = sstep(14500, 20500, z); return a * (150 + 1750 * m) - 40 - 330 * m; };

export class Saga {
  constructor(c) { Object.assign(this, c); this.cost = []; this.fire = new THREE.PointLight(0xff8a3c, 0, 7, 1.6); this.garden.add(this.fire); this.on = false; this.T = 0; this.ready = false; this.shake = 0; }
  // 用意は小分け。prepare() は残りを一気に、soak() はタイトルを見せながら少しずつ
  prepare() { this.job ??= this.steps(); while (!this.ready) this.tick(); }
  tick() { const t = performance.now(); let r; do r = this.job.next(); while (!r.done && r.value === undefined && performance.now() - t < (this.hurry ? 120 : 9)); this.cost.push(Math.round(performance.now() - t)); if (r.done) this.ready = true; return r.value; }
  async soak(gap) { this.job ??= this.steps(); while (!this.ready) { const v = this.tick(); if (v?.then) await v; await gap(); } }
  *steps() {
    this.ray0 = this.post.o.ray; const f = this.flock, low = this.low; this.hero = f.birds[0]; this.mecha = new Mecha(this.hero); this.mecha.root.visible = false; this.garden.add(this.mecha.root); yield 1; this.vfx = new Vfx(low ? 600 : 1100); this.garden.add(this.vfx.mesh);
    this.sheen = new THREE.PointLight(0x9fd0ff, 0, 4, 1.2);
    const S = this.stage = new THREE.Scene(); this.world = new World(low); S.add(this.world.mesh); { const w = this.world, r = this.renderer; this.early = Promise.all([w.mAir, w.mSpace].map(m => { w.q.material = m; return r.compileAsync?.(w.sc, w.cam); })); } yield 1; // いちばん重い空の絵は、形を作っているあいだに裏で組み立てる
    yield* sculptAll(low); yield 1; this.watch = new Watch(this); yield 1; yield* carveMoon(low); yield 1; this.earth = makeEarth(); S.add(this.earth); this.moon = makeMoon(low); S.add(this.moon); yield 1;
    const L = this.light = new THREE.DirectionalLight(0xffffff, 10); L.castShadow = true; L.shadow.mapSize.set(2048, 2048); Object.assign(L.shadow.camera, { left: -.62, right: .62, top: .62, bottom: -.62, near: .1, far: 6 }); L.shadow.bias = -.0004; L.shadow.normalBias = .004; S.add(L, L.target, this.sheen); this.shoot = new Shoot(this); yield 1;
    // 大気の壁: 先の光る殻と、うしろへ流れる尾
    const g = new THREE.SphereGeometry(1, 48, 32, 0, 6.2832, 0, 1.75); g.rotateX(Math.PI / 2); this.plasma = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...G, uK: { value: 0 }, uC: { value: new THREE.Color(2.0, .46, .05) } }, vertexShader: 'uniform float uTime; uniform sampler2D uNoise; varying vec3 vN,vP; varying float vz; varying vec2 vU; void main(){ vU=uv; vz=position.z; vec3 p=position; p.z=p.z>0.?p.z:p.z*9.; float n=textureLod(uNoise,vec2(uv.x*2.,uv.y*.6-uTime*1.4),0.).b-.5; p.xy*=1.+n*.18*smoothstep(1.,-.2,vz); vN=normalize(normalMatrix*normal); vec4 v=modelViewMatrix*vec4(p,1.); vP=v.xyz; gl_Position=projectionMatrix*v; }', fragmentShader: 'uniform float uK,uTime; uniform vec3 uC; uniform sampler2D uNoise; varying vec3 vN,vP; varying float vz; varying vec2 vU; void main(){ float f=1.-abs(dot(normalize(vN),normalize(-vP))); float n=texture2D(uNoise,vec2(vU.x*3.,vU.y*.5-uTime*1.9)).b, m=texture2D(uNoise,vec2(vU.x*7.,vU.y*.8-uTime*3.1)).a; float s=smoothstep(.35,.8,n*.6+m*.4); float e=(pow(f,1.7)*smoothstep(1.,.72,f)*1.35)*(.12+1.6*s)*smoothstep(-.16,.62,vz); gl_FragColor=vec4(mix(uC,vec3(3.,2.2,1.5),pow(f,3.)*s)*e*uK*2.2,1.); }' })); this.plasma.frustumCulled = false; this.plasma.renderOrder = 7; S.add(this.plasma);
    // 速さの線
    const N = 120, lp = new Float32Array(N * 6), le = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const a = R() * 6.283, d = .7 + Math.pow(R(), .7) * 5, x = Math.cos(a) * d, y = Math.sin(a) * d, z = R(); lp.set([x, y, z, x, y, z], i * 6); le.set([0, 1], i * 2); } const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3)); lg.setAttribute('aE', new THREE.BufferAttribute(le, 1)); this.lines = new THREE.LineSegments(lg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: G.uTime, uK: { value: 0 }, uV: { value: 20 }, uC: { value: new THREE.Color(.8, .9, 1) } }, vertexShader: 'attribute float aE; uniform float uTime,uV,uK; varying float a; void main(){ vec3 p=position; float z=fract(p.z-uTime*uV*.03)*26.-13.; p.z=z-aE*uV*(.02+.06*fract(p.x*3.3)); a=(1.-aE)*smoothstep(13.,8.,abs(z))*(.35+.9*fract(p.x*7.7+p.y*3.1)); vec4 v=modelViewMatrix*vec4(p,1.); a*=smoothstep(.4,2.,-v.z); gl_Position=projectionMatrix*v; }', fragmentShader: 'uniform float uK; uniform vec3 uC; varying float a; void main(){ gl_FragColor=vec4(uC*a*a*uK,1.); }' })); this.lines.frustumCulled = false; this.lines.renderOrder = 6; S.add(this.lines);
    // 遠くから見た光の点と尾、海のしぶき
    this.spark = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 1 }, uC: { value: new THREE.Color(.35, .8, 1.6) } }, vertexShader: 'varying vec2 u; void main(){ u=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; uniform float uK; uniform vec3 uC; void main(){ float r=length(u); float s=exp(-r*r*60.)*9.+exp(-r*7.)*1.3*smoothstep(1.,.5,r)+exp(-abs(u.y)*70.)*exp(-abs(u.x)*4.5)*2.*smoothstep(1.,.6,abs(u.x)); gl_FragColor=vec4((uC+vec3(.5)*exp(-r*r*90.))*s*uK,1.); }' })); this.spark.renderOrder = 8; S.add(this.spark);
    this.tail = new THREE.Mesh(flameGeo(), flameMat(new THREE.Color(1.5, .62, .16))); this.tail.frustumCulled = false; this.tail.renderOrder = 7; S.add(this.tail);
    const M = low ? 420 : 1100, sp = new Float32Array(M * 3); for (let i = 0; i < M * 3; i++) sp[i] = R(); const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); this.spray = new THREE.Points(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: G.uTime, uK: { value: 0 }, uNoise: G.uNoise, uPx: { value: 700 } }, vertexShader: 'uniform float uTime,uPx,uK; varying float a,s; void main(){ vec3 r=position; float t=fract(uTime*(1.1+r.x*.7)+r.y*7.); float sd=r.z>.5?1.:-1.; float side=.12+t*(1.1+r.x*1.2); vec3 p=vec3(sd*(side+.25*fract(r.y*37.)),-.6+t*(1.-t)*(1.2+fract(r.z*7.3)*4.6),-t*(5.+r.y*7.)+.15); vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; gl_PointSize=(.006+.018*pow(fract(r.x*13.7),4.))*projectionMatrix[1][1]/max(-v.z,.1)*uPx; a=.9*(1.-t)*step(fract(r.x*91.),.75)*smoothstep(0.,.08,t)*smoothstep(1.0,2.4,-v.z); s=r.y*9.; }', fragmentShader: 'varying float a,s; uniform float uK; uniform sampler2D uNoise; void main(){ vec2 p=gl_PointCoord-.5; float d=length(p)*2.; float n=texture2D(uNoise,p*.2+s).b; gl_FragColor=vec4(vec3(2.1,1.85,1.6),a*min(uK,1.)*smoothstep(1.,.3,d+(n-.5)*.3)); }' })); this.spray.frustumCulled = false; this.spray.renderOrder = 5; S.add(this.spray);
    // 山の上の道すじ: まわりのいちばん高い所を見て、なめらかに
    const Z0 = 17800, st = 25, H = []; for (let i = 0; i < 120; i++) { const z = Z0 + i * st; let m = -1e9; for (let a = -2; a <= 5; a++) for (let b = -2; b <= 2; b++) m = Math.max(m, mountain(this.px(z) + b * 22, z + a * 30)); H.push(m); } for (let k = 0; k < 3; k++) for (let i = 2; i < H.length - 2; i++) H[i] = (H[i - 2] + H[i - 1] + H[i] + H[i + 1] + H[i + 2]) / 5; this.alt = z => { const u = clamp((z - Z0) / st, 0, H.length - 1.01), i = u | 0; return lerp(H[i], H[i + 1], u - i); };
    yield 1; // 使う環境の光
    const E = (t, h, s, gr) => this.makeEnv(new THREE.Color(...t), new THREE.Color(...h), new THREE.Color(...s), new THREE.Color(...gr)); this.lift0 = this.post.mFin.uniforms.uLift.value.clone(); this.envSky = E([.16, .4, 1.0], [1.1, 1.1, 1.1], [1, .78, .5], [.5, .55, .6]); this.envSpace = E([.004, .006, .012], [.03, .045, .09], [1.6, 1.45, 1.3], [.5, 1.4, 3.3]);
    yield 1; this.fin = new Finale(this); this.size(this.w, this.h); this.idle(); yield 1; yield* this.warm();
  }
  // 庭のほうに足したものを、見えないようにしておく
  idle() { this.mecha.root.visible = false; this.vfx.clear(); this.fin.eye.visible = this.fin.rim.visible = false; this.fin.tear.hide(); }
  // 途中で引っかからないように、出てくるものを全部1度描いておく。1つ終わるごとに、庭のようすを元にもどす
  *warm() {
    const m = this.mecha, r = this.renderer, cam = this.cam, shot = () => { this.post.render(this.scene, cam, G.uSunDir.value); r.getContext().finish(); };
    const wrap = f => { const keep = [], sun = G.uSunDir.value.clone(), u = this.hero.uni, sv = ['uMech', 'uSp', 'uPow', 'uFire'].map(k => u[k].value), all = root => root.traverse(o => { keep.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; }); m.root.visible = true; for (const p of m.parts) Object.assign(p, { k: 1, e: 1, s: 1 }); m.update({ fire: 1, ion: 1 }, 0, 1); this.scene = this.garden; f(all); for (const [o, v, c] of keep) { o.visible = v; o.frustumCulled = c; } for (const p of m.parts) p.k = 0; this.setLook(0); this.garden.add(this.hero.mesh, m.root); this.idle(); G.uSunDir.value.copy(sun); ['uMech', 'uSp', 'uPow', 'uFire'].forEach((k, i) => u[k].value = sv[i]); };
    let p; // 先に、シェーダーの組み立てだけを裏で
    wrap(all => { this.earth.place(0, 0, -50, 5); all(m.root); p = r.compileAsync?.(m.root, cam, this.garden); }); yield p; wrap(all => { this.setLook(1); all(this.stage); p = r.compileAsync?.(this.stage, cam); }); yield p; yield this.early;
    wrap(all => { this.vfx.glow(V(), .1, [1, 1, 1]); this.vfx.update(.01); all(m.root); shot(); }); yield 1;
    for (const k of [1, 2]) { wrap(() => { this.setLook(k); this.world.render(r, cam, new THREE.Vector3(0, 3000, 0), k === 2); r.getContext().finish(); }); yield 1; const n = this.stage.children.length, q = 4; for (let i = 0; i < q; i++) { if (k === 2 && i) break; wrap(all => { this.setLook(k); this.hero.mesh.frustumCulled = false; const S = this.stage.children.slice(), off = []; if (k === 1) S.forEach((o, j) => { if (o.isLight || o === this.hero.mesh || o === m.root || o === this.light.target) return; if (j % q === i) all(o); else { off.push([o, o.visible]); o.visible = false; } }); this.shoot.quadWarm(); shot(); for (const [o, v] of off) o.visible = v; }); yield 1; } }
    for (let k = 0; k < 7; k++) { wrap(() => { this.setLook(2); this.hero.mesh.frustumCulled = false; this.fin.warm(shot, k); }); yield 1; }
  }
  px(z) { return Math.sin((z - 17800) * .0045) * 90; }
  size(w, h) { this.w = w; this.h = h; this.world?.size(w, h); }
  start() {
    this.prepare(); const h = this.hero, f = this.flock; this.on = true; this.T = this.clock = 0; this.ctl = { a: 0, e: 0, r: 0, f: 0, l: 0, s: 0, w: V() }; this.cueT = this.fxT = -1; this.cleared = !!this.skip; this.shooting = false; this.shoot.stop(); this.fin.start(); this.snd.air(1); this.vfx.clear(); this.fire.intensity = 0; this.padT = 4; this.padI = 0; this.scene = this.garden; this.place0(); for (const k of ['uMech', 'uSp', 'uPow', 'uFire']) h.uni[k].value = 0;
    this.mecha.root.visible = true; this.garden.add(h.mesh, this.mecha.root); this.peck = false; this.fled = false; this.setTime('morning'); this.setLook(0);
  }
  // はじめの場面の並び（終わりに、ここへもどってくる）
  place0() {
    const f = this.flock; f.grains.length = 0; f.nextZoom = 1e9; f.home = { x: -.5, z: -1.7 };
    f.birds.forEach((b, i) => { b.puppet = b.pm = null; b.pend = 0; b.air = b.vy = 0; if (i) { const a = i * 2.4, d = 1 + (i % 5) * .75; if (b.chick) { b.x = f.mother.x + Math.cos(a) * .4; b.z = f.mother.z + Math.sin(a) * .4; } else { b.x = clamp(-.2 + Math.cos(a) * d * 1.35, -3.3, 3.9); b.z = -1.5 + Math.sin(a) * d * .55; } b.go(i % 3 ? 'forage' : 'idle', rr(3, 8)); } else { b.x = -1.5; b.z = 2.35; b.yaw = Math.PI / 2; b.v = 0; b.go('hero', 999, { fn: (dt, t, H, p) => this.act(dt, t, H, p) }); } b.gy = undefined; b.y = heightAt(b.x, b.z); for (const l of b.legs) { l.loc = null; l.ov = null; l.sw = false; b.neutral(l, l.w); l.yaw = b.yaw; } });
  }
  stop() {
    const slept = this.T > KEY.eye; this.on = false; this.hero.uni.uCtl.value.set(0, 0, 0, 0); const f = this.flock, h = this.hero; this.fin.stop(); h.go('idle', 2); h.sharp = false; h.puppet = h.pm = null; if (!slept) Object.assign(h, { x: .4, z: .6, v: 0 }); f.birds.forEach((b, i) => i && b.st === 'hero' && b.go('idle', rr(.5, 2.5))); for (const l of h.legs) { l.loc = null; h.neutral(l, l.w); } h.go('walk', 5, { x: -1, z: 1, spd: .35 }); for (const k of ['uMech', 'uSp', 'uPow', 'uFire']) h.uni[k].value = 0; this.mecha.root.visible = false; h.mesh.visible = true; this.garden.add(h.mesh); h.mesh.material.envMapIntensity = 1.25; f.home = { x: .2, z: .1 }; f.nextZoom = 9; this.snd.engine(0); this.snd.track(null); this.shooting = false; this.shoot.stop(); this.vfx.clear(); this.fire.intensity = 0; this.post.o.ray = this.ray0; this.setLook(0); this.post.uc.uAp.value = 1; this.setTime('morning'); this.onEnd();
  }
  setLook(m) { // 0 庭, 1 空, 2 宇宙
    this.look = m; const u = this.post.mFin.uniforms; (m ? this.stage : this.garden).add(this.vfx.mesh); if (m === 0) { if (this.lift0) u.uLift.value.copy(this.lift0); this.refreshGarden(); this.scene = this.garden; } else { this.scene = this.stage; this.stage.add(this.hero.mesh, this.mecha.root); G.uFogDen.value = 0; G.uCloud.value = 0; this.stage.environment = m === 1 ? this.envSky : this.envSpace; u.uSat.value = m === 1 ? 1.1 : 1.06; } const e = [1.25, 1.1, 1][m]; for (const o of [this.hero.mesh, this.mecha.root]) o.traverse(q => { if (q.material?.isMeshStandardMaterial) q.material.envMapIntensity = e; }); this.exp = [.86, .74, .9][m]; if (m) u.uLift.value.setRGB(m === 2 ? 0 : .003, m === 2 ? 0 : .003, m === 2 ? .001 : .004);
  }
  // ---- 庭での芝居
  act(dt, t, h, pecking) {
    const b = this.hero, T = this.T, K = KEY, j = this.mecha.jolt; t.hy -= .016 * j; t.roll += .03 * j; b.turnK = 4; b.sharp = true; h.yaw *= .5;
    if (T < 12.2) { b.want = T > 2.2 && T < 4.2 ? 0 : T < 7 ? .34 : .27; b.wantYaw = Math.PI / 2; if (T > 2.4 && !this.peck) { this.peck = true; b.peck(3); } pecking(); if (T > 5 && T < 5.5) { h.yaw = .9; h.roll = .3; } if (T > 6.4) { t.roll += Math.sin(T * 60) * .012; } return; }
    b.want = 0; b.wantYaw = T < 20 ? 1.15 : .42; const sh = Math.sin(T * 71) * .02 * (1 - sstep(15, 16, T)); t.roll += sh; t.pitch += -.04;
    if (T < 14.6) { const e = sstep(12.6, 13, T); t.spread = .55 * e; t.wing = .3 * e; h.yaw = lerp(h.yaw, 1.45, e); h.pitch = .55 * e; h.roll = 0; }
    else if (T < 16.6) { const e = sstep(14.7, 15, T); t.spread = .2 * (1 - e); h.yaw = lerp(1.45, -.5, e); h.pitch = lerp(.55, .0, e); }
    else if (T < 20) { const q = [-.55, .2, .2, .75, .35, .35][Math.min(5, Math.floor((T - 16.6) / .5))]; h.yaw = q; h.roll = [0, .25, 0, -.2, 0, 0][Math.min(5, Math.floor((T - 16.6) / .5))]; h.pitch = -.03; b.hk = 40; }
    else if (T < K.fire) { const e = Math.pow(clamp((T - 20.18) / .32), 2.2) + (T > 20.5 ? Math.exp(-(T - 20.5) * 9) * Math.sin((T - 20.5) * 30) * .07 : 0), c = sstep(22.25, 22.45, T) * (1 - sstep(23.75, 24, T)); t.spread = Math.min(1, e); t.wing = .42 * e + .16 * c; t.pitch = -.24 * e - .06 * c; h.yaw = 0; h.roll = 0; h.p.y += .035 * c; h.p.z += .02 * c; h.pitch = -.55 * c; t.jaw = .5 * c; }
    else { const e = sstep(K.fire, K.fire + .6, T), k = sstep(K.fire, K.fire + .3, T); t.spread = 1; t.wing = lerp(.42, -.02, e); t.pitch = .05 * e; t.hy = -.05 * e; h.yaw = h.roll = 0; h.pitch = -.12 * e; h.p.y -= .03 * e; t.roll += Math.sin(T * 83) * .02 * k; t.hy += Math.sin(T * 97) * .003 * k; }
  }
  // カメラ（方角 a）と主役のあいだに入った鶏を、カットの変わり目に主役のうしろへ移す
  clearLane(a, far = 3.4) { const h = this.hero, s = Math.sin(a), c = Math.cos(a); this.flock.birds.forEach((b, i) => { if (b === h) return; const x = b.x - h.x, z = b.z - h.z, f = x * s + z * c, w = x * c - z * s; if (f < -.7 || f > far || Math.abs(w) > 1.7) { const L = Math.hypot(x, z) || 1; if (L < 6) b.go('walk', 5, { x: b.x + x / L * 1.5, z: b.z + z / L * 1.5, spd: .2 }); return; } // 近くの鶏は、外へゆっくり歩く
      const k = -(1.7 + (i % 4) * .45), e = (i % 2 ? 1 : -1) * (.9 + (i % 5) * .35); b.x = h.x + s * k + c * e; b.z = h.z + c * k - s * e; for (const l of b.legs) { l.sw = false; b.neutral(l, l.w); } b.go('walk', 4, { x: b.x + s * -1.5, z: b.z + c * -1.5, spd: .25 }); }); }
  // 体のまん中を p に、向きを q に
  root(p, q) { const s = this.hero.s; (this.hero.pm ??= new THREE.Matrix4()).compose(p, q, V(s, s, s)).multiply(new THREE.Matrix4().makeTranslation(0, -.3, .0)); this.hero.x = p.x; this.hero.z = p.z; }
  fly(o = {}) { // 飛ぶ姿勢
    const b = this.hero; if (b.puppet) return; b.go('hero', 999, { fn() { } }); const C0 = Math.cos(b.yaw), S0 = Math.sin(b.yaw), F0 = b.legs.map(l => { const x = l.w.x - b.x, z = l.w.z - b.z, f = b.S.foot; return this.look ? [l.side * f[0], f[1], f[2]] : [(x * C0 - z * S0) / b.s, f[1], (x * S0 + z * C0) / b.s]; }); b.yaw = 0; b.puppet = (dt, t, h) => { const T = this.clock, k = this.tuck ?? 1; const fd = this.fold || 0; t.spread = 1 - .16 * fd; t.sweep = .40 * fd; t.wing = -.07 * fd + lerp(.1, .02 + Math.sin(T * 2.1) * .05, k) + (this.wingUp || 0); t.pitch = 0; t.tail = -.55 * k + this.ctl.e * .55; t.tailY = -this.ctl.r * .5; h.p.y += lerp(0, -.1, k); h.p.z += lerp(0, .105, k); h.pitch = lerp(-.1, .04, k) + (this.hp || 0) + .10 * this.mecha.jolt; t.hy -= .012 * this.mecha.jolt; h.yaw = this.hy || 0; h.roll = 0; t.jaw = this.jaw || 0; b.legs.forEach((l, i) => { const f = F0[i]; l.yaw = 0; l.lift = damp(l.lift, 1 * k, 5, dt); (l.loc ??= V()).set(lerp(f[0], l.side * .036, k), lerp(f[1], .205, k), lerp(f[2], -.27, k)); }); };
  }
  // 舵: 体の向きの変わり方（角速度と、その変わり目）から逆算する。右へ傾くなら左の補助翼が下・右が上、頭を上げるなら尾が上、曲がるほうへ方向舵。空気のない所では動かない
  surfaces(dt) {
    const o = this.ctl, T = this.T, K = KEY, m = this.hero.pm, q = this.cq ??= new THREE.Quaternion(), p = this.cp ??= new THREE.Quaternion(), w = V(); let on = this.shooting ? 1 : T > K.lift ? 1 - sstep(K.ion + 1, K.plasma + 1.2, T) : 0;
    if (m && dt > 1e-4) { m.decompose(this.cv ??= V(), q, this.cs ??= V()); const d = p.clone().invert().multiply(q); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w); w.set(d.x, d.y, d.z).multiplyScalar(2 / dt); if (w.length() > 20) w.copy(o.w); p.copy(q); }
    const a = w.clone().sub(o.w).divideScalar(Math.max(dt, .008)); o.w.lerp(w, 1 - Math.exp(-14 * dt)); const N = (x, l) => l * Math.tanh(x / l), t = this.clock, j = (f, s) => Math.sin(t * f + s) * Math.sin(t * f * .37 + s * 2);
    const chk = T > K.pose + .9 && T < K.pose + 1.7 && !this.shooting ? Math.sin((T - K.pose - .9) / .8 * Math.PI * 2) : 0; // 飛び立つ前の、舵の点検
    const pull = Math.max(0, -o.w.x), brake = this.shooting ? 0 : sstep(K.dive + 3.0, K.dive + 3.7, T) * (1 - sstep(K.sea + .2, K.sea + 1.1, T)), flap = this.shooting ? 0 : sstep(K.dive + 3.8, K.dive + 4.6, T) * (1 - sstep(K.sea + 1.2, K.sea + 2.4, T));
    const A = on * (N(o.w.z * .34 + a.z * .012, .62) + .07 * j(6.1, 0)) + chk * .5, E = on * (N(-o.w.x * .5 - a.x * .012, .5) + .05 * j(5.3, 2)) + chk * .3, Ru = on * (N(o.w.y * .9 - o.w.z * .10, .5) + .05 * j(4.7, 4)) + chk * .4, F = on * (.5 * flap + N(pull * .30, .32)), S = i => on * Math.min(1.05, .95 * brake + Math.max(0, N(o.w.z * i * .30, .8) - .12));
    const k = 1 - Math.exp(-16 * dt); o.a += (A - o.a) * k; o.e += (E - o.e) * k; o.r += (Ru - o.r) * k; o.f += (F - o.f) * k * .5; o.l += (S(-1) - o.l) * k; o.s += (S(1) - o.s) * k; this.hero.uni.uCtl.value.set(o.a, o.f, o.l, o.s); this.mecha.rudder = -o.r;
  }
  update(dt) {
    const u = this.hero.uni, m = this.mecha, K = KEY; this.surfaces(dt); this.vfx.update(dt * (this.shooting ? this.shoot.slow : 1)); this.clock += dt;
    if (this.shooting) { this.play(dt); return; }
    // 曲が鳴っているときは、曲の時計に少しずつ合わせる（こまが落ちても、音と動きがずれない）
    this.snd.aloft = this.T > K.sky && this.T < K.eye; this.snd.air(this.T < K.climb ? 1 : this.fin.air(this.T)); this.snd.muffle(this.T < K.space ? 1 : this.fin.muffle(this.T)); const want = this.song(this.T), d = this.snd.track(want, this.duck(this.T)); this.sync = want && this.snd.cur ? clamp(d * .6, -.05, .05) : 0; const T0 = this.T, T = this.T += dt * (1 + this.sync); if (T > K.end) { this.stop(); return; }
    if (T >= K.climb && !this.cleared) { this.T = K.climb - 1e-3; this.shooting = true; this.shoot.start(); if (!this.hero.puppet) this.fly(); this.play(dt); return; }
    for (const [t, a] of [[11.25, 1.2], [13, .95], [19.75, .97], [20.72, 3.5], [K.pose, .76], [K.fire + .3, .68]]) if (T0 < t && T >= t) this.clearLane(a);
    // 体の変化
    u.uMech.value = T < 5.2 ? 0 : clamp(lerp(0, .3, clamp((T - 5.2) / 4.8)) + lerp(0, .42, clamp((T - 10.2) / 5.3)) + lerp(0, .28, clamp((T - 15.6) / 2.6))); u.uSp.value = clamp((T - K.morph - .3) / 4); m.pose(T);
    const pw = u.uPow.value = clamp(.9 * sstep(16.6, 17.1, T) * (.88 + .12 * Math.sin(T * 6.283)) + .45 * sstep(K.pose, K.pose + .6, T) + (T > 6 && T < 16.6 ? .16 * Math.max(0, Math.sin(T * 6.283)) : 0) + m.pulse * .9, 0, 2);
    u.uGlowC.value.setRGB(1, .35, .06).lerp(new THREE.Color(.1, .62, 1.5), sstep(K.morph + 1.5, K.morph + 4.5, T));
    // 推力
    const lift = T - K.lift; const fire = T < K.fire ? 0 : T < K.lift ? .3 * sstep(K.fire, K.fire + .12, T) + .3 * sstep(K.fire + .4, K.lift, T) + .04 * Math.sin(T * 60) : lerp(.62, 1, sstep(.7, 1.8, lift)) + .05 * Math.sin(T * 47), ion = 0; this.thr = { fire, ion }; this.swiv = 1 - sstep(.7, 2.3, lift);
    this.flight(dt, T, lift); this.fold = T < K.climb || T >= K.eye ? 0 : this.fold; this.hits(T0, T); this.cues(T);
    this.snd.engine(Math.max(this.thr.fire * .8, this.thr.ion * .5), .8);
  }
  play(dt) { // シューティング
    const g = this.shoot, d = this.snd.track(g.music(), g.won ? 1 - .85 * sstep(1.7, 2.2, g.t - g.won) + .42 * sstep(3.3, 4.4, g.t - g.won) : sstep(-.2, 1.2, g.t) * .92); g.update(dt * (1 + (this.snd.cur ? clamp(d * .6, -.05, .05) : 0))); const K = KEY; if (this.look !== 1) this.setLook(1);
    for (const o of [this.plasma, this.lines, this.spark, this.tail, this.spray, this.earth, this.moon]) o.visible = false; const W = this.world.u; W.uT.value = this.clock; W.uSpc.value = 0; W.uBird.value.w = 0; W.uCov.value = .52; G.uSunDir.value.set(.74, .20, .46).normalize(); this.light.color.setRGB(1, .68, .42); this.light.intensity = 13; this.tuck = 1; this.wingUp = clamp(-g.vy * .1, -.2, .2) + .06; this.hp = clamp(-g.vy * .05, -.15, .15); this.hy = 0; this.jaw = 0; this.shake = .05 + g.shakeK; this.flash = g.flash - g.dim; this.watch.hide(); this.space = false; this.thr = { fire: .95 + .06 * Math.sin(this.clock * 47), ion: 0 }; this.swiv = 0; this.mecha.pose(K.climb); this.hero.uni.uPow.value = 1 + .25 * Math.sin(g.t * 15.7);
    const { P, A } = g.pose(); this.root(P, new THREE.Quaternion().setFromEuler(new THREE.Euler(...A, 'YXZ'))); this.p = P; this.wp = V(g.x * 2 + 60 * Math.sin(this.clock * .12), 2720 + 60 * Math.sin(this.clock * .23), 20600 + this.clock * 200); this.sheen.color.setRGB(1, .72, .46); this.sheen.intensity = 5.5; this.sheen.position.set(P.x + .35, P.y + .95, P.z - 1.15); this.lines.visible = true; const bk = g.late(); if (bk > .01) { this.sheen.color.setRGB(1, .5, .18); this.sheen.intensity = 5.5 + 34 * bk; this.sheen.position.set(P.x + .5, P.y + .5, P.z - 1.3); } const l = this.lines.material.uniforms; this.lines.quaternion.identity(); l.uK.value = .16; l.uV.value = 46; l.uC.value.setRGB(1, .9, .75); this.finish(dt, P); this.snd.engine(.42, .7);
    if (g.done) { this.shooting = false; this.cleared = true; g.stop(); this.cueT = K.climb - .01; this.T = K.climb; }
  }
  // シューティングをとばして、変形の場面へ
  skipShoot() { if (!this.shooting) return; this.shoot.done = true; this.cut0 = this.clock; }
  // どの曲の、どこか
  song(T) { const K = KEY; return T < 17 ? null : T < K.sea ? ['flight', T - 17] : T < K.mount ? ['sea', T - K.sea] : T < K.climb ? ['flight', T - K.mount + 38] : this.fin.song(T); }
  duck(T) { return T < KEY.climb ? .95 : this.fin.duck(T); }
  // はまった瞬間の、火花・蒸気・光・ゆれ
  hits(a, b) {
    const m = this.mecha, X = this.vfx, q = V(); for (const l of LOCK) if (l.t > a && l.t <= b) { const bl = l.t > KEY.morph, col = bl ? [1.6, 3.6, 6.5] : [6.5, 3.2, 1]; m.update(this.thr, this.swiv, 1); for (const p of m.parts) if (p.name === l.name && l.idx.includes(p.i)) { m.at(p, q); if (l.name === 'dome') { X.burst(q, .16, [.8, 1.7, 3.4], .5); continue; } X.sparks(q, [0, 7, 14, 30][l.tier], [0, .5, .85, 1.25][l.tier], col, .004, .42); X.glow(q, [0, .05, .08, .13][l.tier], col, .24); if (l.tier === 3 && !bl) X.steam(q, 7, .34, .055); if (l.tier === 3 && bl) X.burst(q, .24, [.7, 1.5, 2.8], .45); } if (l.name === 'wing') this.flock.birds.length && G.uWind && (this.gustT = b); }
    const at = (t, f) => { if (t > a && t <= b) f(); }, K = KEY;
    at(K.pose + .1, () => { m.parts.forEach(p => p.name === 'core' && X.burst(m.at(p, q), .62, [3.4, 1.7, .55], .95)); });
    at(K.fire, () => { for (let i = 0; i < 34; i++) { const a = R() * 6.283, v = rr(.7, 3.4), x = this.p.x + Math.cos(a) * .1, z = this.p.z + Math.sin(a) * .1; X.put(1, V(x, heightAt(x, z) + rr(.03, .09), z), Math.cos(a) * v, rr(.02, .22), Math.sin(a) * v, rr(2.4, 4), rr(.7, 1.5), rr(.08, .20), [.62, .47, .31]); } // 土けむりが地面をはって、まちまちに広がる
      X.sparks(V(this.p.x, this.p.y - .1, this.p.z), 26, 1.6, [6, 3, 1], .003, .6); });
    at(K.ion, () => {  X.glow(V(0, -.15, -.1), .9, [1.4, 3.4, 7], .5); });
  }
  flight(dt, T, l) {
    const K = KEY, b = this.hero, q = new THREE.Quaternion(), E = (p, y = 0, r = 0) => q.setFromEuler(new THREE.Euler(p, y, r, 'YXZ')); this.shake = 0; this.wp = null; this.space = false; this.fadeK = 1; this.flash = 0;
    const vis = (o, v) => o.visible = v; const st = T >= K.sky; if (this.stage) { vis(this.plasma, false); vis(this.lines, false); vis(this.spark, false); vis(this.tail, false); vis(this.spray, false); vis(this.earth, false); vis(this.moon, false); this.watch.hide(); }
    this.fire.intensity = !st && T > K.fire ? (T < K.lift ? 9 * this.thr.fire + 5 * Math.exp(-(T - K.fire) * 6) : 8 * Math.exp(-l * .9)) * (1 + .15 * Math.sin(T * 71)) : 0; if (this.fire.intensity) this.fire.position.set(b.x, heightAt(b.x, b.z) + .2, b.z); this.sheen.intensity = 0; if (T >= K.climb) { this.fin.flight(dt, T); return; }
    if (!st) { if (this.look !== 0) this.setLook(0);
      if (T > K.fire) { this.shake = .32; const gy = heightAt(b.x, b.z), n = l < 1.6 ? 5 : 0; for (let i = 0; i < n * dt * 60 * .5; i++) { const a = R() * 6.283; this.flock.dust(b.x + Math.cos(a) * .5, gy + .01, b.z + Math.sin(a) * .5, 1, rr(.15, .7), Math.cos(a) * rr(3, 8), Math.sin(a) * rr(3, 8), R() < .5); } if (!this.fled) { this.fled = true; this.flock.birds.forEach((o, i) => i && o.startle(b.x, b.z, 1)); } }
      if (l > 0) { if (!b.puppet) { this.p0 = V(b.x, heightAt(b.x, b.z) + .3 * b.s, b.z); this.y0 = b.yaw; this.fly(); } this.tuck = sstep(.5, 1.8, l); this.p = this.p0.clone().add(V(Math.sin(this.y0), 0, Math.cos(this.y0)).multiplyScalar(.12 * l * l)); this.p.y += .32 * l * l + .5 * Math.pow(Math.max(0, l - .8), 3.1); E(-1.42 * sstep(.6, 2.2, l), this.y0, 0); this.root(this.p, q);
        { const g0 = heightAt(this.p.x, this.p.z); this.du = Math.min(6, (this.du || 0) + dt * 75); const nd = Math.floor(this.du); this.du -= nd; for (let i = 0; i < nd && l < 1.7; i++) { const a = R() * 6.283, w = rr(1.6, 4.2); this.flock.dust(this.p.x + Math.cos(a) * .25, g0 + rr(.08, .2), this.p.z + Math.sin(a) * .25, 1, rr(.5, 1), Math.cos(a) * w, Math.sin(a) * w, 1); } if (l > 1) for (let i = 0; i < nd; i++) this.flock.dust(this.p.x, this.p.y - 1.05, this.p.z, 1, rr(.8, 1.5), rr(-.4, .4), rr(-.4, .4), 1); } this.flash = 2.6 * sstep(K.sky - .32, K.sky, T); }
      else this.p = V(b.x, b.y + .28, b.z);
      return; }
    // ---- ここから別の舞台。おんどりは原点ちかくにいて、世界のほうが動く
    if (!b.puppet) this.fly(); this.tuck = 1; this.wingUp = this.hp = this.hy = this.jaw = 0; const W = this.world.u, sun = G.uSunDir.value, C = this.light.color; W.uT.value = T; W.uSpc.value = 0; W.uBird.value.w = 0; let P = V(), A = [0, 0, 0]; const wob = Math.sin(T * 1.7) * .02;
    const lines = (k, v, c) => { this.lines.visible = k > 0; this.lines.quaternion.identity(); const o = this.lines.material.uniforms; o.uK.value = k; o.uV.value = v; o.uC.value.setRGB(...(c || [.8, .9, 1])); };
    if (this.look !== 1) this.setLook(1); C.setRGB(1, .82, .6); this.light.intensity = 10;
    if (T < K.dive) { const t = T - K.sky; sun.set(-.86, .3, -.32).normalize(); W.uCov.value = .53; this.wp = V(0, 1750 + 2100 * (1 - Math.exp(-t * .55)), -3000 + t * 170); A = [-1.05 * (1 - sstep(1.5, 5, t)) + wob, 0, .25 * Math.sin(t * .9)]; P.y = lerp(-2.2, 0, sstep(0, 1.4, t)); this.flash = 2.6 * (1 - sstep(0, .9, t)); lines(.14, 25); this.lines.quaternion.setFromEuler(new THREE.Euler(...A)); this.shake = .12 * (1 - sstep(0, 3, t)); }
    else if (T < K.sea) { // 頭を下げて、雲をつきぬけ、海のすぐ上で引きおこす
      const t = T - K.dive, y = u => { const x = clamp(u / 5.9); return .62 + 2950 * (1 - x * x * x * (x * (x * 6 - 15) + 10)); }, vz = lerp(330, 95, sstep(2.2, 5.4, t)), k = sstep(.1, 1.1, t); sun.set(.52, .2, .8).normalize(); W.uCov.value = lerp(.47, .42, sstep(2.6, 5.9, t)); this.dz = t < dt * 1.5 ? 0 : (this.dz || 0) + vz * dt; const vy = (y(t + .05) - y(t - .05)) / .1; A = [Math.tanh(-Math.atan2(vy, 420) / .85) * .85 + wob, 0, .55 * Math.sin(t * 1.25) * (1 - sstep(4.2, 5.6, t))]; const zEnd = 9000; this.wp = V(300, Math.max(.62, y(t)) + .06 * Math.sin((T - K.sea) * 1.3), zEnd - 95 * (K.sea - T) - 520 * (1 - sstep(0, 5.4, t))); const near = 1 - sstep(1.5, 14, this.wp.y); W.uBird.value.set(300, 0, this.wp.z, near); W.uSpr.value = 1 + .9 * near; for (let i = 0; i < 2 && t > .5 && t < 3.4 && this.wp.y > 1550 && this.wp.y < 2400; i++) this.vfx.put(1, V((Math.random() - .5) * 5, (Math.random() - .5) * 3 - 1, 4 + Math.random() * 3), 0, 1, -14, .3, .5 + .3 * Math.random(), .55, [.80, .74, .68]); this.spray.visible = near > .01; this.spray.material.uniforms.uK.value = near; this.spray.material.uniforms.uPx.value = this.h * .5; lines(.12 + .16 * k * (1 - sstep(4.6, 5.8, t)), 60); this.lines.quaternion.setFromEuler(new THREE.Euler(...A)); this.shake = .10 + .22 * k * (1 - sstep(4.8, 5.8, t)); this.wingUp = -.10 * k * (1 - sstep(4.2, 5, t)) + .22 * sstep(4.3, 5, t) * (1 - sstep(5.3, 6, t)); this.hp = -.2 * sstep(4.2, 4.9, t) * (1 - sstep(5.3, 6, t)); }
    else if (T < K.mount) { const t = T - K.sea; sun.set(.52, .2, .8).normalize(); W.uCov.value = .42; this.wp = V(300, .62 + .06 * Math.sin(t * 1.3), 9000 + t * 95); A = [wob, 0, lerp(0, -.75, ez(4.2, 5.4, t)) + lerp(0, .75, ez(5.8, 7.2, t))]; W.uBird.value.set(300, 0, this.wp.z, 1); W.uSpr.value = 1 + .9 * Math.exp(-t * 1.1) + .5 * Math.exp(-Math.pow((t - 4.9) * 1.6, 2)); this.spray.visible = true; this.spray.material.uniforms.uK.value = 1; this.spray.material.uniforms.uPx.value = this.h * .5; lines(.12, 60); this.shake = lerp(.10, .12, sstep(0, 1, t)); }
    else if (T < K.mount + 3) this.watch.peak(T - K.mount, dt, P, A, lines);
    else { const t = T - K.mount, z = 17900 + t * 230; sun.set(.8, .36, -.3).normalize(); const up = ez(8.1, 11, t); W.uCov.value = lerp(.36, .50, sstep(6, 9, t)); const dx = this.px(z + 10) - this.px(z); this.wp = V(this.px(z), lerp(Math.max(60, this.alt(z)) + 320, 2900, up), z); A = [Math.atan2(this.alt(z - 25) - this.alt(z + 25), 50) * .7 * (1 - up) - 1.12 * Math.sin(Math.PI * clamp((t - 8) / 3.3)), dx * .09, Math.sin((z - 17800) * .0045) * .8 * (1 - up) - 6.2832 * ez(8.5, 10.3, t)]; const bu = sstep(8, 8.6, t); this.thr.fire = 1 + .3 * bu; this.wingUp = -.16 * bu * (1 - sstep(10, 10.8, t)); lines(.14 + .22 * bu, 45 + 25 * bu); this.lines.quaternion.setFromEuler(new THREE.Euler(A[0], A[1], 0, 'YXZ')); // 風の筋は、いつも頭の向いているほうから尾のほうへ流れる
      this.shake = .13 + .22 * bu * (1 - sstep(10, 11, t)); if (t < 9) this.watch.choughs(t - 3, dt); }
    E(...A); this.root(P, q); this.p = P; this.finish(dt, P);
  }
  finish(dt, P) { this.light.position.copy(G.uSunDir.value).multiplyScalar(3).add(P); this.light.target.position.copy(P); this.light.target.updateMatrixWorld(); }
  // ---- カメラ
  camera(cam, dt) {
    const T = this.T, K = KEY, p = this.p || V(); this.post.o.ray = this.look ? (this.look === 1 ? .1 : .05) : this.ray0 * (this.T >= K.earth && this.T < K.eye ? .45 : 1); if (!this.look) this.hero.mesh.material.envMapIntensity = 1.25 + 1.1 * this.hero.uni.uMech.value; const at = V(), c = V(), s = Math.sin, por = clamp(1.3 / cam.aspect, 1, 2.1); let fov = 34, ap = 0, foc = 0, roll = 0, cuts = [[0, 0], [6.2, 1], [10.2, 2], [11.25, 26], [13, 2], [15.8, 3], [19.75, 4], [20.72, 7], [K.pose, 24], [K.fire + .3, 5], [K.lift + 1.4, 6], [K.sky, 8], [K.dive, 11], [K.sea, 9], [K.mount, 12], [K.mount + 3, 10]];
    let n = 0; while (n < cuts.length - 1 && T >= cuts[n + 1][0]) n++; const i = this.shooting ? 30 : T >= K.climb ? 100 : cuts[n][1], t = T - cuts[n][0], h = this.hero; this.cut = i; const near = () => { ap = 1.1; };
    switch (i) {
      case 0: at.set(p.x + .1, p.y - .02, p.z); c.set(p.x + .55 - t * .05, p.y + .18, p.z + 2.5 * por); near(); break;
      case 1: at.set(p.x + .05, p.y - .165, p.z); c.set(p.x + .42 - t * .05, p.y - .06, p.z + .80 * Math.min(por, 1.5)); near(); break;
      case 26: { const a = 1.32 - t * .12; at.set(p.x + .06, p.y + .07, p.z); c.set(p.x + s(a) * .95 * Math.min(por, 1.3), p.y + .04 + t * .02, p.z + Math.cos(a) * .95 * Math.min(por, 1.3)); fov = 33; near(); break; }
      case 2: { const a = .5 + (T - 10.2) * .17; at.set(p.x, p.y + .02, p.z); c.set(p.x + s(a) * 1.55, p.y + .12, p.z + Math.cos(a) * 1.55 * Math.min(por, 1.4)); near(); break; }
      case 3: { const k = h.P[5].clone().applyMatrix4(h.mesh.matrix); this.hs = this.hs && t > .05 ? this.hs.lerp(k, 1 - Math.exp(-3 * dt)) : k; at.copy(this.hs).add(V(0, .015, 0)); c.copy(at).add(V(.36 - t * .02, .03, .42)); fov = 30; near(); break; }
      case 4: { const a = .42 + .55 - t * .09; at.set(p.x, p.y + .05, p.z); c.set(p.x + s(a) * 1.75 * por, p.y - .05 + t * .02, p.z + Math.cos(a) * 1.75 * por); near(); break; }
      case 5: at.set(p.x, p.y + .0, p.z); c.set((this.p0 || p).x + 1.15, heightAt(p.x + 1.15, p.z + 1.4) + .4, (this.p0 || p).z + 1.4 * por); fov = 42; near(); break;
      case 6: { const o = this.p0; at.set(p.x, p.y, p.z); c.set(o.x + 2.3, heightAt(o.x + 2.3, o.z + 2.1) + .3, o.z + 2.1 * por); fov = clamp(126 / Math.max(.5, c.distanceTo(p)) * Math.min(por, 1.5), 7, 44); ap = .3; break; }
      case 7: { const a = 1.15 + 2.3 + t * .2; at.set(p.x, p.y + .1, p.z); c.set(p.x + s(a) * 1.0 * Math.min(por, 1.35), p.y + .72 - t * .06, p.z + Math.cos(a) * 1.0 * Math.min(por, 1.35)); fov = 33; near(); break; }
      case 24: { const a = .42 + .34 - t * .1; at.set(p.x, p.y + .17, p.z); c.set(p.x + s(a) * 1.75 * por, p.y - .16, p.z + Math.cos(a) * 1.75 * por); fov = 34; near(); break; }
      case 30: { const o = this.shoot.camera(c, at); fov = o.fov; roll = o.roll; break; }
      case 8: { const a = 2.55 - t * .16; at.set(0, lerp(-.3, .05, sstep(0, 2, t)), 0); c.set(s(a + Math.PI) * -2.4 * por, .62 - t * .04, Math.cos(a - Math.PI) * 2.4 * por); c.set(lerp(1.15, .5, t / 6.75) * por, lerp(.42, .16, t / 6.75), lerp(1.75, 1.2, sstep(0, 6.75, t)) * por); fov = 42; break; }
      case 11: { // うしろ上から、いっしょに落ちていく。海が近づいたら、横へ回りこむ
        const A = new THREE.Quaternion().setFromEuler(new THREE.Euler(clamp(this.pit ?? 0, 0, .40), 0, 0)), e = ez(3.9, 6, t), h0 = this.hero.pm ? new THREE.Euler().setFromRotationMatrix(this.hero.pm, 'YXZ').x : 0; this.pit = t < .05 ? h0 : damp(this.pit ?? h0, h0, 3.2, dt); const a = lerp(3.32, 3.55, e); c.set(s(a) * 2.15 * por, lerp(1.0, 1.15, e), Math.cos(a) * lerp(2.15, 1.9, e) * por).applyQuaternion(A); at.set(0, lerp(.05, .02, e), lerp(1.4, .2, e)).applyQuaternion(A); fov = lerp(54, 46, e); roll = .10 * s(t * 1.25) * (1 - e); break; }
      case 12: { const o = this.watch.peakCam(c, at, t, por); fov = o.fov; ap = o.ap; break; }
      case 9: { const a = lerp(3.55, 1.25, ez(1.5, 6.8, t)); at.set(0, .02, .2); c.set(s(a) * 1.9 * por, lerp(1.15, -.22, sstep(1.5, 5, t)), Math.cos(a) * 1.9 * por); fov = 46; // 降りてきたときのカメラの場所から、そのまま引きつぐ
        const h0 = this.hero.pm ? new THREE.Euler().setFromRotationMatrix(this.hero.pm, 'YXZ').x : 0; this.pit = damp(this.pit ?? h0, h0, 3.2, dt); const A = new THREE.Quaternion().setFromEuler(new THREE.Euler(clamp(this.pit, 0, .40), 0, 0)), w = sstep(0, 2.4, t); c.lerp(V(s(3.55) * 2.15 * por, 1.15, Math.cos(3.55) * 1.9 * por).applyQuaternion(A), 1 - w); at.lerp(V(0, .02, .2).applyQuaternion(A), 1 - w); break; }
      case 10: { const a = lerp(3.7, 2.5, ez(.5, 6.5, t)); const Q = p; at.set(0, .05, .5); const w = sstep(5, 6.4, t) * (1 - .55 * sstep(7.2, 8, t)); c.set(s(a) * (1.8 + .5 * w) * por, .28 - .62 * w, Math.cos(a) * (1.8 + .5 * w) * por); at.y += .18 * w; fov = 52 + 6 * w; roll = .12 * s(t * .9); break; }
      case 100: { const o = this.fin.camera(c, at, cam, dt, por); fov = o.fov; roll = o.roll; ap = o.ap; break; }
    }
    { const u = this.mecha.pulse; if (u > .01 && !this.shooting) { fov *= 1 - .055 * u; this.shake = Math.max(this.shake, .16 * u); } }
    if (this.shake > 0) { const w = this.clock * 31, k = this.shake * .012 * c.distanceTo(at); c.x += s(w * 1.1) * k * .6 + s(w * 2.3) * k * .4; c.y += s(w * 1.37 + 1) * k * .6; at.x += s(w * 1.7 + 2) * k * .5; at.y += s(w * 1.9) * k * .5; }
    if (!this.look) c.y = Math.max(c.y, heightAt(c.x, c.z) + .1); const nr = this.fin.nearK || .06; if (Math.abs(cam.fov - fov) > .01 || cam.near !== nr) { cam.near = nr; cam.fov = fov; cam.updateProjectionMatrix(); } cam.position.copy(c); cam.up.set(0, 1, 0); cam.lookAt(at); if (roll) cam.rotateZ(roll); cam.updateMatrixWorld(); this.fin.ripples(cam); this.fin.sun.face(cam); this.fin.phx.face(cam); if (this.look) this.fin.nova.quaternion.copy(cam.quaternion); if (this.spark) this.spark.quaternion.copy(cam.quaternion);
    this.mecha.update(this.thr, this.swiv, this.hero.uni.uPow.value);
    const P = this.post; P.uc.uFocus.value = c.distanceTo(foc || at); P.uc.uAp.value = ap * (i === 3 ? .55 : i === 1 ? .8 : 1); const inn = T < .6 ? T / .6 : 1, br = i === 12 || i === 10 ? sstep(0, .25, t) : 1; P.mFin.uniforms.uFade.value = inn * (T > K.out ? 1 - sstep(K.out, K.end - .3, T) : 1) * (.35 + .65 * br); P.mFin.uniforms.uExp.value = this.exp * Math.max(.06, 1 + (this.flash || 0) + .16 * this.mecha.pulse * !this.shooting); P.mFin.uniforms.uTime.value = this.clock;
    this.watch.shadow(); if (this.look && this.wp) { const cp = this.wp.clone().add(c); if (this.wp.y < 100 && !this.space) cp.y = Math.max(cp.y, .45); this.world.render(this.renderer, cam, cp, this.space); }
  }
  // ---- 音の合図: 少し先のぶんまで予約して、T ちょうどに鳴らす
  cues(T) {
    const s = this.snd, K = KEY; this.CUE ??= [
      ...LOCK.map((l, i) => [l.t, w => s.lock(w, l.tier, l.note, i)]),
      ...Array.from({ length: 76 }, (_, i) => 5.5 + i * .125).filter(t => t < 7.8 || (t > 10 && t < 11.8) || (t > 12.6 && t < 13.3) || t > 14.8).filter(t => t < 16.3 && !LOCK.some(l => l.t - t > -.03 && l.t - t < .27)).map((t, i) => [t, w => s.play('latch' + (1 + i % 2), w, { gain: .05 + .035 * (i % 4 === 0), rate: 1.25 + (i * 7 % 5) * .07, pan: Math.sin(i * 1.3) * .45, wet: .5 })]), // 羽根が1枚ずつ板に変わる、こまかいカチカチ
      [16, w => s.play('charge', w + 4.5, { gain: .34, end: true })], [K.pose + .08, w => s.play('crow1', w, { gain: .95, wet: .55 })], [K.pose, w => s.tone(w, 50, .09, 2.4)],
      [K.fire, w => { s.play('ignite', w, { gain: .62 }); s.thump(w, 1, 70, .8); }], [K.lift, w => { s.thump(w, 1.1, 64, 1.3); s.hiss(w, 2.6, .16, 900); }], [K.sky, w => s.hiss(w, 2.2, .16, 1500)], [K.dive, w => s.hiss(w, 4.6, .15, 1100)], [K.dive + 1.7, w => s.hiss(w, 1.2, .14, 700)], [K.sea - .75, w => { s.hiss(w, 2.2, .20, 2400); s.thump(w, .5, 70, .7); }], [K.sea + 4.6, w => s.hiss(w, 1.2, .12, 1900)], [K.mount, w => s.hiss(w, 1.4, .1, 1400)], ...this.fin.cues(s)];
    const lim = this.cleared ? 1e9 : K.climb - .02, to = Math.min(T + (s.isOn ? AHEAD : 0), lim); if (s.isOn && s.x) { const now = s.x.currentTime; for (const [t, f] of this.CUE) if (t > this.cueT && t <= to) f(Math.max(now, now + t - T - s.lat)); if (T > this.padT && T < 17) { s.pad(now, this.padI++); this.padT += 4; } } this.cueT = Math.max(this.cueT, to);
  }
}
