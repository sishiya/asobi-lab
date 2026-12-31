// 光と煙の粒: 火花・蒸気・ひらめき・輪。生まれたときの値だけ渡し、あとの動きは GPU が時刻から決める
import * as THREE from 'three';
import { G, rng } from './util.js';
const R = rng(505), rr = (a, b) => a + R() * (b - a), v = new THREE.Vector3();
export const SPARK = 0, STEAM = 1, GLOW = 2, RING = 3, WAVE = 4, BURST = 5;
export class Vfx {
  constructor(n = 900) {
    this.n = n; this.i = 0; this.t = 0; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
    const at = (k, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.P = at('iP', 3); this.V = at('iV', 4); this.L = at('iL', 4); this.C = at('iC', 3); for (let i = 0; i < n; i++) this.L.array[i * 4] = -99;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uT: this.uT = { value: 0 }, uNoise: G.uNoise, uGr: { value: 0 } },
      vertexShader: `attribute vec3 iP,iC; attribute vec4 iV,iL; uniform float uT; varying vec2 u; varying vec3 c; varying vec3 k; varying float wy; uniform float uGr; void main(){ wy=9.; u=position.xy; c=iC; float a=(uT-iL.x)/iL.y; k=vec3(a,iL.w,fract(iL.x*7.13)); if(a<0.||a>1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
        float t=uT-iL.x, d=iV.w; vec3 p=iP+iV.xyz*(1.-exp(-d*t))/d; vec4 q=viewMatrix*vec4(p,1.); float s=iL.z;
        if(iL.w<.5){ float gv=step(iL.z,.006); p.y-=.9*t*t*gv; q=viewMatrix*vec4(p,1.); vec3 w=mat3(viewMatrix)*(iV.xyz*exp(-d*t)-vec3(0.,1.8*t*gv,0.)); vec2 f=normalize(w.xy+1e-4); float l=s*(1.2+min(9.,length(w)*3.))*(1.-a*.6); q.xy+=f*u.x*l+vec2(-f.y,f.x)*u.y*s*(1.-a); }
        else { if(iL.w>1.5) q.z+=min(.08,-q.z*.2); float z=iL.w<1.5?s*(.35+1.5*sqrt(a)):iL.w<2.5?s*(.55+.45*a):iL.w>4.5?s:s*(.12+.88*(1.-pow(1.-a,2.5))); if(uGr>.5&&iL.w>1.5&&iL.w<2.5) z=min(z,max(.02,-q.z*.085)); q.xy+=u*z; wy=(dot(viewMatrix[1].xyz,q.xyz)+cameraPosition.y)/max(z,.05); } gl_Position=projectionMatrix*q; }`,
      fragmentShader: `varying vec2 u; varying vec3 c,k; varying float wy; uniform float uGr; uniform sampler2D uNoise; void main(){ float a=k.x, r=length(u), f; if(k.y<.5){ f=exp(-u.y*u.y*5.)*smoothstep(1.,.2,abs(u.x))*(1.-a*a); gl_FragColor=vec4(c*f,0.); }
        else if(k.y<1.5&&uGr>.5){ vec2 q=u*.15+vec2(k.z,k.z*2.7); float n=texture2D(uNoise,q).b*.62+texture2D(uNoise,q*3.1+a*.05).r*.38, m=texture2D(uNoise,q+vec2(-.012,.03)).b*.62+texture2D(uNoise,q*3.1+a*.05+vec2(-.03,.07)).r*.38; f=smoothstep(.95,.25,r+(n-.5)*1.5)*smoothstep(1.,.8,r)*smoothstep(0.,.08,a)*pow(1.-a,1.5)*.60; float li=.62+.42*u.y+(n-m)*5.; gl_FragColor=vec4(c*clamp(li,.22,1.9)*f,f); } // 光を上から受ける、もくもくした土けむり
        else if(k.y<1.5){ float n=texture2D(uNoise,u*.13+k.z).b; f=smoothstep(1.,.1,r+(n-.5)*1.1)*smoothstep(1.,.75,r)*smoothstep(0.,.08,a)*pow(1.-a,1.6)*.42; gl_FragColor=vec4(c*f,f); }
        else if(k.y<2.5){ f=(exp(-r*r*7.)+exp(-r*r*50.)*1.6)*smoothstep(1.,.6,r)*pow(1.-a,2.2); gl_FragColor=vec4(c*f,0.); }
        else if(k.y>4.5){ vec2 d=u/max(r,.001); float n=texture2D(uNoise,d*.17+k.z).r*.6+texture2D(uNoise,d*.41+k.z*1.7).g*.4, ray=smoothstep(mix(.40,.54,uGr),mix(.74,.80,uGr),n), fr=(.35+.65*n)*(1.-pow(1.-a,3.)); f=(ray*exp(-r*mix(2.4,3.4,uGr))*smoothstep(fr+.02,fr*.35,r)*smoothstep(a*.55-.12,a*.55+.2,r)*1.5+exp(-r*r*26.)*pow(1.-a,4.)*.8)*pow(1.-a,1.5)*smoothstep(1.,.8,r); gl_FragColor=vec4(c*f,0.); } // むらのある光のすじ（輪郭の円は出さない）
        else if(k.y>3.5){ float g=atan(u.y,u.x), e=(1.-a)*.055, w=0.; for(int i=0;i<4;i++){ float fi=float(i), n=texture2D(uNoise,vec2(g*.32+fi*.13,k.z+a*.5+fi*.21)).r-.5; float R=.90-fi*.15*(.6+.4*a)+sin(g*(34.+fi*9.)+a*30.)*e*n*2.2; w+=exp(-((r-R)/(.006+.004*a))*((r-R)/(.006+.004*a)))*(1.-fi*.2); } f=w*smoothstep(1.,.96,r)*smoothstep(0.,.06,a)*pow(1.-a,1.4); gl_FragColor=vec4(c*f,0.); }
        else { float n=texture2D(uNoise,u/max(r,.01)*.09+k.z).r; float w=.022+.05*a; f=(exp(-((r-.86)/w)*((r-.86)/w))+.05*smoothstep(.3,.86,r)*step(r,.86))*smoothstep(1.,.93,r)*pow(1.-a,1.7)*(.25+1.1*smoothstep(.3,.7,n)); gl_FragColor=vec4(c*f,0.); } if(uGr>.5&&k.y>.5) gl_FragColor*=smoothstep(0.,.42,wy); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 9;
  }
  // kind, 場所, 速さ, とまりやすさ, 命（秒）, 大きさ, 色
  put(kind, p, vx, vy, vz, drag, life, size, col) { const i = this.i = (this.i + 1) % this.n; this.P.array.set([p.x, p.y, p.z], i * 3); this.V.array.set([vx, vy, vz, drag], i * 4); this.L.array.set([this.t, life, size, kind], i * 4); this.C.array.set(col, i * 3); this.d = true; }
  sparks(p, n, pow, col = [6, 3.2, 1.1], size = .0022, life = .42, dir) { for (let i = 0; i < n; i++) { v.set(rr(-1, 1), rr(-.6, 1), rr(-1, 1)).normalize(); if (dir) v.addScaledVector(dir, 1).normalize(); const s = pow * rr(.35, 1.25); this.put(SPARK, p, v.x * s, v.y * s, v.z * s, 3.4, life * rr(.5, 1.3), size * rr(.6, 1.4), col); } }
  steam(p, n, pow, size = .07, col = [.75, .78, .82], life = .8) { for (let i = 0; i < n; i++) this.put(STEAM, p, rr(-1, 1) * pow, rr(-.1, .7) * pow, rr(-1, 1) * pow, 3, life * rr(.6, 1.3), size * rr(.6, 1.4), col); }
  glow(p, size, col, life = .22) { this.put(GLOW, p, 0, 0, 0, 1, life, size, col); }
  ring(p, size, col, life = .5) { this.put(RING, p, 0, 0, 0, 1, life, size, col); }
  burst(p, size, col, life = .8) { this.put(BURST, p, 0, 0, 0, 1, life, size, col); }
  wave(p, size, col = [.7, 1.7, 3], life = 1.1) { this.put(WAVE, p, 0, 0, 0, 1, life, size, col); }
  update(dt) { this.t += dt; this.uT.value = this.t; if (this.d) { for (const a of [this.P, this.V, this.L, this.C]) a.needsUpdate = true; this.d = false; } }
  clear() { for (let i = 0; i < this.n; i++) this.L.array[i * 4] = -99; this.d = true; }
}
