// 親玉がわって出る雲。板を重ねず、空の雲（world.js の clouds）と同じ色の決め方で、箱の中を画素ごとに光を追う。
// 模様は世界の側に置き、雲の面と同じ速さで手前へ流す。親玉の体の手前までで止めるので、境目が切れない
import * as THREE from 'three';
import { G, clamp, lerp, sstep } from './util.js';
import { noise3 } from './world.js';
export class Mist {
  constructor(parent, low, sunC, deck) {
    const N = low ? 22 : 30, lo = [-7.5, deck - 2.4, 12], hi = [7.5, deck + 5.6, 25], g = new THREE.BoxGeometry(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]); g.translate((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2); const f = a => a.map(v => v.toFixed(2)).join(',');
    const U = this.u = { uN3: { value: noise3() }, uSunDir: G.uSunDir, uSunC: sunC, uC: { value: new THREE.Vector3(0, deck, 18.5) }, uM: { value: new THREE.Vector4() }, uK: { value: new THREE.Vector4() }, uB: { value: new THREE.Vector4(0, -99, 18.5, 2) }, uG: { value: new THREE.Vector4() }, uF: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: U, vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `precision highp sampler3D; varying vec3 vW; uniform sampler3D uN3; uniform vec3 uSunDir,uSunC,uC; uniform vec4 uM,uK,uB,uG; uniform float uF;
      // uM: もりあがりの高さ・広さ, 輪の半径・高さ ／ uK: 体からたれる雲のこさ, 体の高さ, 全体のこさ
      float den(vec3 p,bool lo){ vec3 q=p-uC; float r=length(q.xz*vec2(.82,1.)); float bump=uM.x*exp(-r*r/(uM.y*uM.y))+uM.w*exp(-pow((r-uM.z)/1.15,2.)); vec3 k=p+vec3(0.,-uF*.32,uF*2.06); float n=texture(uN3,k*vec3(.050,.062,.050)).r*.62+texture(uN3,k*.137+.3).r*.38-.5; if(!lo) n+=(texture(uN3,k*.33).g-.5)*.26+(texture(uN3,k*.92+uF*.03).g-.5)*.13;
        float am=smoothstep(0.,1.3,bump); float d=(bump-.55-q.y)*.85+n*(1.2+2.6*am); d*=smoothstep(-2.1,-.6,q.y)*smoothstep(6.0,3.2,r)*smoothstep(.05,.6,bump);
        float s=(1.-length((p.xz-uB.xz)*vec2(1.,1.1))/2.5)*1.5-.35+n*3.4; s*=smoothstep(-.9,.1,q.y)*smoothstep(uK.y+.2,uK.y-1.7,q.y)*uK.x; return clamp(max(d,s)*1.25,0.,1.)*uK.z; }
      void main(){ vec3 ro=cameraPosition, rd=normalize(vW-ro), iv=1./(rd+vec3(1e-6)), A=(vec3(${f(lo)})-ro)*iv, B=(vec3(${f(hi)})-ro)*iv, mn=min(A,B), mx=max(A,B); float t0=max(max(mn.x,mn.y),max(mn.z,0.)), t1=min(min(mx.x,mx.y),mx.z); vec3 oc=ro-uB.xyz; float b=dot(oc,rd), h=b*b-dot(oc,oc)+uB.w*uB.w; if(h>0.){ float e=-b-sqrt(h); if(e>t0) t1=min(t1,e); } if(t1<=t0) discard;
        float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*.6+.2, st=(t1-t0)/${N}., T=1.; vec3 L=vec3(0.); float mu=max(dot(rd,uSunDir),0.), ph=.62+2.4*pow(mu,9.)+.55*mu*mu;
        for(int i=0;i<${N};i++){ vec3 p=ro+rd*(t0+st*(float(i)+j)); float d=den(p,false); if(d<.004) continue; float sh=den(p+uSunDir*.45,true)*.7+den(p+uSunDir*1.3,true)*1.3; float li=exp(-sh*1.25)*.88+.12*exp(-sh*.25); vec3 c=uSunC*li*ph*(1.-.75*exp(-d*7.))*.62+mix(vec3(.30,.38,.56),vec3(.50,.63,.88),clamp((p.y-uC.y+1.6)/3.,0.,1.))*.80; c=mix(c,vec3(.72,.80,.92),.16); vec3 e=p-uG.xyz; float g=exp(-dot(e,e)*.20)*uG.w; c=mix(c,c*vec3(1.,.55,.45),min(1.,g*1.2)); c+=vec3(1.5,.13,.04)*g*(1.2-.6*d); float a=1.-exp(-d*st*1.55); L+=T*a*c; T*=1.-a; if(T<.02) break; }
        if(T>.995) discard; gl_FragColor=vec4(L,1.-T); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false; parent.add(this.mesh);
  }
  clear() { this.mesh.visible = false; }
  // a: 親玉が出てくる時刻からの秒, p: 親玉の場所, glow: 赤い光の強さ。時刻だけで決まる
  at(a, pre, p, glow, t) {
    const U = this.u, k = sstep(-pre, .25, a), o = clamp(a - .15, 0, 9), open = 1 - Math.exp(-o * 1.5), fall = 1 - sstep(.5, 2.9, a); this.mesh.visible = a > -pre && a < 4.2; if (!this.mesh.visible) return;
    U.uM.value.set(lerp(0, 2.5, k * k) * (1 - sstep(.1, .85, a)), lerp(1.5, 2.3, k), lerp(1.7, 4.2, open), 2.15 * sstep(.05, .5, a) * fall); U.uK.value.set(sstep(.3, .8, a) * (1 - sstep(1.7, 3.6, a)), p ? p.y - U.uC.value.y : -9, sstep(-pre, -pre + .9, a) * (1 - sstep(2.9, 4.2, a)), 0); if (p) U.uB.value.set(p.x, p.y, p.z, 2.06); else U.uB.value.y = -99; U.uC.value.x = p ? p.x * .5 : 0; U.uG.value.set(p ? p.x : 0, p ? p.y + .4 : U.uC.value.y - .9, (p ? p.z : 18.5) - 2, glow); U.uF.value = t;
  }
}
