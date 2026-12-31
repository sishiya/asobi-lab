// 夜明け前の空と、街ぜんたいで見る値（あかり・朝・焼け野原）。町は suburb.js
import * as THREE from 'three';
import { fx, G, rng, clamp, WIND_GLSL } from '../util.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const HS = 'float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }';
export const SKYU = { uDawn: { value: 0 }, uDisk: { value: 1 }, uSunDir: { value: V(0, .05, 1).normalize() } };
export function makeCitySky(scene) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...G, ...SKYU },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*viewMatrix*vec4(position*100.+cameraPosition,1.); gl_Position.z=gl_Position.w*.99999; }',
    fragmentShader: `varying vec3 vD; uniform vec3 uSunDir; uniform float uDawn,uDisk; uniform vec3 uFogCol,uSunGlow; ${WIND_GLSL} ${HS}
      void main(){ vec3 d=normalize(vD); float y=max(d.y,0.), s=max(dot(d,uSunDir),0.), a=atan(d.x,d.z), e=uDawn, hz=pow(max(dot(normalize(d.xz+1e-5),normalize(uSunDir.xz)),0.),2.);
        vec3 top=mix(vec3(.012,.026,.085),vec3(.10,.24,.58),e), mid=mix(vec3(.05,.085,.22),vec3(.62,.62,.72),e), hor=mix(mix(vec3(.10,.11,.24),vec3(.62,.26,.20),hz),mix(vec3(.85,.66,.60),vec3(2.1,1.05,.42),hz),e);
        vec3 c=mix(hor,mix(mid,top,smoothstep(.12,.7,y)),1.-exp(-y*mix(7.,5.,e)));
        vec2 q=d.xz/(y+.12)*.07-uWind.xy*uWind.w*.0012; float n=texture2D(uNoise,q).r*.6+texture2D(uNoise,q*3.1+.2).b*.27+texture2D(uNoise,q*9.).a*.13, n2=texture2D(uNoise,q+normalize(uSunDir.xz)*.02).r*.6+texture2D(uNoise,(q+normalize(uSunDir.xz)*.02)*3.1+.2).b*.27+.065;
        float cl=smoothstep(.46,.72,n)*smoothstep(.01,.12,y); vec3 lit=mix(mix(vec3(.05,.06,.13),vec3(.55,.20,.20),hz*exp(-y*5.)),mix(vec3(.85,.58,.56),vec3(2.4,1.15,.55),hz),e); c=mix(c,lit*(.55+clamp(.5+(n-n2)*5.,0.,1.)*.9),cl*.8);
        vec3 g=floor(d*120.); float st=h21(g.xy+g.z*7.3); vec3 gf=fract(d*120.)-.5; c+=step(.9965,st)*smoothstep(.35,.0,length(gf))*(1.-cl)*(1.-e)*smoothstep(.05,.3,y)*vec3(.9,1.,1.3)*(.4+2.*h21(g.yz));
        c+=vec3(1.,.55,.22)*(pow(s,12.)*.5+pow(s,90.)*1.4)*e; c+=vec3(1.,.72,.40)*smoothstep(.99925,.9996,s)*42.*uDisk*e;
        float mt=.018+.035*texture2D(uNoise,normalize(d.xz+1e-5)*.13).r+.012*texture2D(uNoise,normalize(d.xz+1e-5)*.6).b; c=mix(c,mix(vec3(.022,.03,.075),vec3(.42,.34,.42),e)+hz*e*vec3(.5,.22,.08),smoothstep(mt+.0015,mt-.0015,d.y)); c=mix(c,(uFogCol+uSunGlow*pow(s,5.)),smoothstep(.012,-.05,d.y));
        gl_FragColor=vec4(c,1.); }` })); m.frustumCulled = false; m.renderOrder = -5; scene.add(m); return m;
}
export const CU = { uEat: { value: new THREE.Vector4(0, 0, 0, 1) }, uDay: { value: 0 }, uHop: { value: new THREE.Vector4(0, 0, 0, 9) }, uSafe: { value: new THREE.Vector4(0, 0, 0, 0) } };
export const EAT = 'uniform vec4 uEat,uSafe; uniform float uDay; float alive(vec2 p){ float k=smoothstep(uEat.z-uEat.w,uEat.z+uEat.w,distance(p,uEat.xy)); return max(k, smoothstep(uSafe.z,uSafe.z*.6,distance(p,uSafe.xy))*uSafe.w); }';
// 街のはずれの原っぱ（z > 34）。uBn: 焼けた円 [x, z, 半径, おき火の熱]・uFan: 焼けのこる扇のかなめ [x, z, つよさ]（ロボのうしろ＝街のほう）
export const FU = { uBn: { value: new THREE.Vector4(0, 50, 0, 0) }, uFan: { value: new THREE.Vector3(0, 44, 0) } };
export const BURNT = `uniform vec4 uBn; uniform vec3 uFan; float burnt(vec2 p,out float eg){ if(uBn.z<.01){ eg=0.; return 0.; } float n=texture2D(uNoise,p*.11).r*.6+texture2D(uNoise,p*.47).b*.4, d=distance(p,uBn.xy)+(n-.5)*5.; vec2 q=p-uFan.xy; float an=atan(abs(q.x),-q.y)+(n-.5)*.4, f=smoothstep(.74,.60,an)*smoothstep(-.7,.1,-q.y)*uFan.z; eg=exp(-abs(d-uBn.z)*1.3)*(1.-f); return smoothstep(uBn.z+.6,uBn.z-.6,d)*(1.-f); }`;

// 地面の穴 [x, z, 半径よこ, 半径たて]。中は weight.js の Craters が描く
export const HOLE = { uHole: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) } };
export const INHOLE = 'uniform vec4 uHole[8]; float inHole(vec2 p){ float m=9.; for(int i=0;i<8;i++){ vec4 h=uHole[i]; if(h.z>0.) m=min(m,length((p-h.xy)/h.zw)); } return m; }';
// 合体の背景: 色の光がロボの中心へ流れこむ、変身のときだけの空間。uK 0〜1、uC ＝ いまはまった部品の色
export const STAGE = { uK: { value: 0 }, uB: { value: 0 }, uS: { value: 0 }, uC: { value: new THREE.Color(1, .6, .2) }, uCt: { value: new THREE.Vector3(0, 0, 1) } };
export function makeStage(scene) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...G, ...STAGE },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*viewMatrix*vec4(position*90.+cameraPosition,1.); gl_Position.z=gl_Position.w*.9999; }',
    fragmentShader: `varying vec3 vD; uniform float uK,uB,uS; uniform vec3 uC,uCt; ${WIND_GLSL} ${HS}
      vec3 pal(float t){ t=fract(t)*5.; vec3 a=vec3(.62,.03,.10),b=vec3(1.05,.30,.05),c=vec3(1.15,.72,.12),d=vec3(.05,.42,.62),e=vec3(.20,.06,.60); return t<1.?mix(a,b,t):t<2.?mix(b,c,t-1.):t<3.?mix(c,d,smoothstep(0.,1.,t-2.)):t<4.?mix(d,e,t-3.):mix(e,a,t-4.); }
      void main(){ vec3 d=normalize(vD), z=normalize(uCt), x=normalize(cross(vec3(0.,1.,0.),z)), y=cross(z,x); vec2 q=vec2(dot(d,x),dot(d,y)); float cz=dot(d,z), r=acos(clamp(cz,-1.,1.)), a=atan(q.y,q.x)/6.2832; float t=uS;
        vec3 c=pal(a*1.+r*.16-t*.035)*(.10+.34*smoothstep(1.7,.1,r)); c*=.75+.35*sin(r*5.-t*2.2);
        for(int i=0;i<3;i++){ float fi=float(i), n=46.+fi*38., u=a*n+fi*3.7+t*(.10-.07*fi), id=floor(u), h=h21(vec2(mod(id,n),fi*7.)); float w=abs(fract(u)-.5)*2., L=log(max(r,.02))*1.1+t*(.9+.8*h)*(1.+.35*fi)+h*9., f=fract(L); c+=pal(h+fi*.3)*step(.52,h21(vec2(mod(id,n),fi+3.)))*smoothstep(1.,.15,w)*smoothstep(0.,.55,f)*smoothstep(1.,.92,f)*(.55+.75*uB)*smoothstep(.10,.75,r); }
        for(int i=0;i<2;i++){ float fi=float(i); vec2 g=vec2(a*(26.+fi*18.),r*(5.+fi*3.)+t*(.35+.2*fi)), id=vec2(mod(floor(g.x),26.+fi*18.),floor(g.y)); vec2 o=vec2(h21(id),h21(id+9.1))-.5; vec2 e=(fract(g)-.5-o*.6)*vec2(max(sin(r),.1)*6.2832/(26.+fi*18.)*(5.+fi*3.),1.); float l=length(e), tw=pow(.5+.5*sin(t*(3.+4.*h21(id+2.))+o.x*40.),3.); float sp=smoothstep(.020,.0,min(abs(e.x),abs(e.y)))*smoothstep(.22,.0,l)+smoothstep(.06,.0,l); c+=mix(vec3(1.),pal(h21(id+4.)),.4)*sp*tw*step(.45,h21(id+6.))*2.6; c+=pal(h21(id+5.))*smoothstep(.20,.185,l)*(.35+.65*smoothstep(.13,.19,l))*step(.80,h21(id+8.))*.35; }
        c+=uC*(exp(-r*r*3.2)*(.16+.34*uB)+exp(-pow((r-.25-1.6*(1.-uB))/.10,2.))*.3*uB); c=c/(1.+.30*max(c.r,max(c.g,c.b))); gl_FragColor=vec4(c*uK*.85,1.); }` })); m.frustumCulled = false; m.renderOrder = -4; m.visible = false; scene.add(m); return m;
}
