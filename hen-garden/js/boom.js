// 親玉の最期の絵: 立体の火の玉（中は火、外は煙）と、尾を引いて飛ぶかけら
import * as THREE from 'three';
import { G } from './util.js';
import { noise3 } from './world.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rr = (a, b) => a + Math.random() * (b - a);
export class Fire {
  constructor(stage, low, n = 11) {
    const g = new THREE.PlaneGeometry(2, 2), base = { vertexShader: 'varying vec3 q; varying vec3 vC; uniform float uR; void main(){ vC=(modelViewMatrix*vec4(0.,0.,0.,1.)).xyz; vec3 d=normalize(vC), x=normalize(cross(vec3(0.,1.,0.),d)), y=cross(d,x); q=vC+(x*position.x+y*position.y)*uR*1.25-d*uR*.6; gl_Position=projectionMatrix*vec4(q,1.); }',
      fragmentShader: `precision highp sampler3D; varying vec3 q,vC; uniform sampler3D uN3; uniform float uR,uA,uSeed; uniform vec3 uSunDir;
      void main(){ vec3 rd=normalize(q); float b=dot(vC,rd), h=b*b-dot(vC,vC)+uR*uR; if(h<=0.) discard; h=sqrt(h); float t0=max(b-h,.05), t1=b+h; mat3 W=transpose(mat3(viewMatrix)); float n=${low ? '14.' : '30.'}, j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), st=(t1-t0)/n, T=1.; vec3 L=vec3(0.); float cool=exp(-uA*1.25), thin=smoothstep(3.4,.9,uA);
        for(int i=0;i<${low ? 14 : 30};i++){ vec3 p=W*(rd*(t0+(float(i)+j)*st)-vC)/uR; float r=length(p); vec3 s=p*(.34-.05*uA)-normalize(p+1e-4)*uA*.05+vec3(uSeed,uSeed*.37,uA*.03); float a=texture(uN3,s).r, c=texture(uN3,s*2.9+.3).r, e=texture(uN3,s*7.3).g, m=a*.52+c*.31+e*.17; float d=clamp((.80-r+(m-.5)*1.75-(1.-thin)*.8)*4.2,0.,1.)*smoothstep(1.,.80,r); if(d<.01) continue; float ht=(.80-r*.66+(m-.5)*3.7)*1.25*cool-.10*uA; vec3 f=mix(vec3(1.0,.07,.01),vec3(5.2,1.35,.16),smoothstep(.18,.62,ht)); f=mix(f,vec3(15.,9.5,4.6),smoothstep(.62,1.15,ht)); f*=smoothstep(.10,.32,ht); float li=.5+.5*dot(normalize(p+1e-4),uSunDir); vec3 sm=vec3(.17,.155,.15)*(.35+2.4*li*li)*(.45+.9*m); float k=1.-exp(-d*st/uR*9.5); L+=T*k*(f+sm*(1.-smoothstep(.3,.8,ht))); T*=1.-k; if(T<.02) break; } gl_FragColor=vec4(L,1.-T); }` };
    this.f = Array.from({ length: n }, () => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...base, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uN3: { value: noise3() }, uR: { value: 1 }, uA: { value: 0 }, uSeed: { value: 0 }, uSunDir: G.uSunDir } })); m.frustumCulled = false; m.visible = false; m.renderOrder = 7; stage.add(m); return { m, R: 0, a: -1, life: 0, v: V() }; }); this.i = 0; this.tr = [];
  }
  // 火の玉: 場所・大きさ・遅れ・命（秒）・ふくらむ速さ
  put(p, R, delay = 0, life = 1.2, k = 5, v = V()) { const f = this.f[this.i = (this.i + 1) % this.f.length]; Object.assign(f, { R, a: -delay, life, k, on: true }); f.v.copy(v); f.m.position.copy(p); f.m.material.uniforms.uSeed.value = Math.random() * 7; }
  // 尾を引くかけら
  trails(p, n, pow) { for (let i = 0; i < n; i++) { const d = V(rr(-1, 1), rr(-.55, 1), rr(-1, 1)).normalize(); this.tr.push({ p: p.clone().addScaledVector(d, .8), v: d.multiplyScalar(pow * rr(.55, 1.25)), a: 0, L: rr(1.1, 2) }); } }
  update(dt, vfx) {
    for (const f of this.f) { if (!f.on) { f.m.visible = false; continue; } f.a += dt; if (f.a > f.life * 1.0) { f.on = false; f.m.visible = false; continue; } f.m.visible = f.a > 0; if (f.a <= 0) continue; f.m.position.addScaledVector(f.v, dt); const u = f.m.material.uniforms; u.uR.value = f.R * (.16 + .84 * (1 - Math.exp(-f.a * f.k))) * (1 + f.a * .06); u.uA.value = f.a / f.life * 3.4; }
    for (const t of this.tr) { t.a += dt; t.v.multiplyScalar(Math.exp(-.9 * dt)); t.v.y -= 3.2 * dt; const o = t.p.clone(); t.p.addScaledVector(t.v, dt); const k = 1 - t.a / t.L; if (k <= 0 || dt < 1e-5) continue; for (let j = 0; j < 2; j++) { const q = o.clone().lerp(t.p, j / 2); vfx.put(1, q, 0, .15, 0, 2, .5 + .8 * k, .16 + .34 * k, [.24 + 1.7 * k * k, .19 + .7 * k * k * k, .18 + .15 * k * k * k]); } vfx.glow(t.p, .34 * k + .05, [7 * k, 3 * k, .9 * k], .09); } this.tr = this.tr.filter(t => t.a < t.L);
  }
  clear() { for (const f of this.f) { f.on = false; f.m.visible = false; } this.tr = []; }
}
