// 「あさをまもれ」の舞台。庭（js/main.js）の描画・群れ・音をそのまま借りて、押されてから町とロボを作る
import * as THREE from 'three';
import { G, clamp, lerp, sstep } from '../util.js';
import { TX } from '../i18n.js';
import { makeCitySky, SKYU, CU, FU } from './city.js';
import { buildSuburb } from './suburb.js';
import { Beetle, MU } from './beetle.js';
import { buildField } from './field.js';
import { Robot, LOCK, P } from './robot.js';
import { Story, K, T0 } from './story.js';
import { GameUI, SIDE } from './game.js';
import { makeName } from './name.js';
import { Chicks } from './chicks.js';
import { Maw } from './maw.js';
import { Guard } from './guard.js';
const C = (r, g, b) => new THREE.Color(r, g, b), $ = s => document.querySelector(s);
const GT = { night: { az: 2.75, el: .42, sun: C(.50, .66, 1), I: 3.6, top: C(.03, .055, .16), hor: C(.30, .24, .34), fog: C(.075, .085, .15), glow: C(.10, .09, .13), den: .016, exp: 1.25, sat: 1.0, env: 1.0 }, morning: { az: -2.62, el: .40, sun: C(1, .74, .45), I: 11.5, top: C(.16, .42, 1.05), hor: C(1.12, 1.05, .92), fog: C(.72, .76, .74), glow: C(1.05, .7, .38), den: .0068, exp: .86, sat: 1.06, env: 1.25 } };
const SFX = ['punch1', 'punch2', 'clang1', 'clang2', 'dock1', 'dock2', 'roar1', 'roar2', 'blast', 'buzz', 'charge', 'whoosh', 'beam', 'embers', 'braam', 'crush1', 'crush2', 'zap', 'gust', 'suck', 'frogs', 'slam', 'break1', 'break2', 'crack', 'debris', 'lock2', 'flyby', 'riser', 'beamhi', 'step', 'rattle', 'bossroar', 'chicks', 'shard1', 'shard2', 'jaw1', 'jaw2', 'bluebeam', 'soar', 'gulp', 'ray', 'stomp', 'tread'];
const KEYS = { ArrowLeft: 'guard', KeyA: 'guard', KeyZ: 'guard', ArrowRight: 'punch', KeyD: 'punch', KeyX: 'punch', ArrowUp: 'special', KeyW: 'special', KeyC: 'special' };
export class Robo {
  // o: { renderer, post, snd, cam, flock, garden, sun, sky, SKY, low, shadow, makeEnv, caption, restore }
  constructor(o) { Object.assign(this, o); this.ready = false; this.dawn = this.clk = 0; }
  get on() { return !!this.story?.on; }
  get fighting() { return !!this.story?.game.on; }
  get scene() { return this.story.mode === 'garden' ? this.garden : this.city; }
  get sunDir() { return this.story.mode === 'garden' ? G.uSunDir.value : SKYU.uSunDir.value; }
  load() { this.snd.load([...['robo1', 'robo2', 'robo3', 'robo-game', 'robo-fall', 'robo-rise', 'robo-boss', 'robo-gather'].map(n => `bgm-${n}.ogg`), ...SFX.map(n => `rb-${n}.ogg`)]); }
  // 用意: 少しずつ作り、全部の場面を1回ずつ描いておく（拍に合わせた動きが、はじめての場面でひっかからないように）
  async build(gap, warm = true) {
    if (this.ready) return; const o = this, { renderer, post, snd, cam, flock, garden, low } = this, pm = new THREE.PMREMGenerator(renderer), city = this.city = new THREE.Scene();
    const csun = new THREE.DirectionalLight(0xffffff, 5); csun.castShadow = true; csun.shadow.mapSize.set(this.shadow, this.shadow); Object.assign(csun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 60 }); csun.shadow.bias = -.0003; csun.shadow.normalBias = .010; csun.shadow.radius = 1.6; city.add(csun, csun.target); await gap();
    const keep = {}; for (const k in SKYU) keep[k] = SKYU[k].value?.clone?.() ?? SKYU[k].value; const csky = makeCitySky(city), envS = new THREE.Scene();
    const cenv = [0, .3, 1].map(e => { SKYU.uDawn.value = e; SKYU.uDisk.value = 0; SKYU.uSunDir.value.set(.02, .08, 1).normalize(); const g = new THREE.Mesh(new THREE.CircleGeometry(60, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: C(.05, .045, .05).lerp(C(.35, .24, .19), e) })); g.position.y = -1.2; const gl = new THREE.Mesh(new THREE.CylinderGeometry(12, 12, 1.6, 40, 1, true), new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: C(.34, .20, .11).lerp(C(.45, .30, .24), e) })); gl.position.y = -.6; const k = new THREE.Mesh(new THREE.BoxGeometry(5, 2.2, .1), new THREE.MeshBasicMaterial({ color: C(1.6, 2.1, 3.4).multiplyScalar(1 - e * .8) })); k.position.set(-6, 7, -4); k.lookAt(0, 0, 0); envS.add(csky, g, gl, k); const t = pm.fromScene(envS, .02, .03, 200).texture; envS.remove(g, gl, k); city.add(csky); SKYU.uDisk.value = 1; return t; }); pm.dispose(); await gap();
    for (const n of ['night', 'morning']) { const a = GT[n], s = a.sun.clone(); if (n === 'night') s.multiplyScalar(.12); a.rt = this.makeEnv(a.top, a.hor, s, this.SKY.uGround.value.clone()); } await gap();
    const town = buildSuburb(city, low); await gap(); const field = buildField(city, low); await gap(); const beetle = new Beetle(city); await gap(); const robot = new Robot(city, flock); beetle.root.visible = false; await gap(); const chicks = new Chicks(city, low, csky), maw = new Maw(robot), guard = new Guard(city, low); await gap();
    const mats = s => { const l = new Set(); s.traverse(m => m.material?.isMeshStandardMaterial && l.add(m.material)); return l; }, cM = mats(city), birdM = new Set(flock.birds.map(b => b.mesh.material)), envI = (l, v) => { for (const m of l) m.envMapIntensity = v; }; let lk = '';
    const look = this.look = {
      garden(n) { const a = GT[n], F = post.mFin.uniforms, d = G.uSunDir.value.set(Math.sin(a.az) * Math.cos(a.el), Math.sin(a.el), Math.cos(a.az) * Math.cos(a.el)), S = o.SKY; o.sun.position.copy(d).multiplyScalar(32); o.sun.color.copy(a.sun); o.sun.intensity = a.I; S.uTop.value.copy(a.top); S.uHor.value.copy(a.hor); S.uSunCol.value.copy(a.sun).multiplyScalar(n === 'night' ? .12 : 1); G.uFogCol.value.copy(a.fog).multiplyScalar(.85); G.uSunGlow.value.copy(a.glow); G.uFogDen.value = a.den; G.uCloud.value = .3; garden.environment = a.rt; envI(mats(garden), a.env); F.uExp.value = a.exp; F.uSat.value = a.sat; post.o.ray = .5; flock.uAmb.value.copy(a.hor).lerp(a.top, .4).multiplyScalar(.7); lk = n; },
      city(e, up) { const F = post.mFin.uniforms, d = sstep(.18, .75, e); SKYU.uDawn.value = e; SKYU.uSunDir.value.set(.018, lerp(-.02, .085, sstep(.15, 1, e)), 1).normalize(); if (up) G.uSunDir.value.copy(SKYU.uSunDir.value); else G.uSunDir.value.set(-.62, .60, .50).normalize(); csun.color.copy(up ? C(1, .60, .30) : C(.46, .62, 1)); csun.intensity = up ? 17 * d : 3.0 * (1 - .4 * sstep(0, .2, e)); if (story?.stage.visible) { csun.intensity = 6; csun.color.setRGB(1, .93, .85); } G.uFogCol.value.copy(C(.030, .042, .095)).lerp(C(.52, .36, .32), e); G.uSunGlow.value.copy(C(.10, .055, .06)).lerp(C(.75, .36, .14), e); G.uFogDen.value = lerp(.030, .013, e) * lerp(1, .32, sstep(2, 9, cam.position.y)); G.uCloud.value = 0; CU.uDay.value = sstep(.3, .95, e); const n = e < .12 ? 0 : e < .5 ? 1 : 2; if (lk !== 'c' + n) { lk = 'c' + n; city.environment = cenv[n]; } envI(cM, 1.05); envI(birdM, lerp(1.9, 1.05, sstep(.1, .5, e))); const gold = up ? sstep(.3, .9, e) : 0; F.uExp.value = lerp(1.35, .86, e) + .24 * gold; F.uSat.value = 1.05 + .16 * gold; post.o.ray = lerp(.08, .26, sstep(.2, .7, e)); flock.uAmb.value.setRGB(.1, .1, .16);
        const c = story?.sunC ?? robot.pos; csun.target.position.copy(c); csun.position.copy(c).addScaledVector(G.uSunDir.value, 28); },
    }; let story = null;
    const press = k => story.game.press(k), rel = () => story.game.release(), ui = this.ui = new GameUI($('#fight'), cam, press, rel);
    story = this.story = new Story({ name: makeName(), name2: makeName({ id: 'rname', ja: ['オオトリ', '十一羽合体'], en: ['OOTORI', 'Eleven birds, one giant'] }), city, garden, flock, town, field, beetle, robot, chicks, maw, guard, post, snd, look, low, TX, hold: () => { this.story.camera(cam, 0); post.hold(city, cam, SKYU.uSunDir.value); }, gameUI: ui, caption: this.caption, onEnd: () => this.stop() }); Object.assign(this, { town, field, beetle, robot }); await gap();
    // 画面そのものも押せる: 左がわで まもる、右がわで なぐる
    const cv = renderer.domElement; cv.addEventListener('pointerdown', e => { if (this.fighting && !document.body.classList.contains('held')) press(SIDE(e.clientX, innerWidth)); }); for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => this.fighting && rel());
    addEventListener('keydown', e => { if (!this.fighting || e.repeat || document.body.classList.contains('held') || e.ctrlKey || e.metaKey) return; const k = KEYS[e.code]; if (k && !e.target.matches?.('input')) { e.preventDefault(); press(k); } }); addEventListener('keyup', e => KEYS[e.code] === 'guard' && this.on && rel());
    if (warm) { const ray = post.o.ray; renderer.compile(city, cam); await gap(); story.game.skip = true; for (const t of [-1, 2, 9, 14, 18, 24, 31, 37, 45, 52, 55, 60.6, 63.5, 66.7, 71.5, 76, 80.6, 85, 89.4, 92, 94, 97, 98.8, 99.6, 100.4, 101.7, 103, 104.7, 108.2, 111.7, 114.2, 117.2, 120.2, 122.8, 123.6, 127.2, 131.6, 134, 136, 138.7, 143, 149, 154.5]) { this.quiet(() => { story.start(); if (t > K.sky && t < K.home) robot.begin(); story.T = t; this.tick(1 / 60); this.show(); }); await gap(); } story.game.skip = false; this.quiet(() => story.stop()); story.vfx.clear(); story.fire.clear(); post.o.ray = ray; }
    this.ready = true;
  }
  // 下準備の空回しは、音を出さない（ここで音を切らないと、幕のうらで全場面の効果音がいちどに鳴る）
  quiet(f) { const s = this.snd, on = s.isOn; s.isOn = false; try { f(); } finally { s.engine(0); s.aloft = false; s.isOn = on; } }
  start() { this.ray0 ??= this.post.o.ray; this.load(); this.story.start(); }
  // 庭へもどす。群れ・光・カメラを、もとどおりに
  stop() {
    const s = this.story, f = this.flock; if (!s.on) return; s.stop(); s.set('garden'); s.gather(false); s.vfx.clear(); s.fire.clear(); f.birds.forEach((b, i) => b.go('idle', .4 + (i % 5) * .5)); f.home = { x: .2, z: .1 }; f.nextZoom = 9; this.snd.aloft = false; this.post.o.ray = this.ray0; this.post.uc.uAp.value = 1; this.post.mFin.uniforms.uWhite.value = 0; const c = this.cam; c.near = .06; c.far = 900; c.up.set(0, 1, 0); this.restore();
  }
  // 確かめ用: 時刻 t まで早送りする。game が真なら、バトルゲームに入って t 秒のところまで
  get kit() { return { K, T0, LOCK, P, MU, CU, FU, G, THREE }; }
  seek(t, game = 0) { const s = this.story; if (!s.on || s.T > t || game) this.start(); s.game.skip = !game; let n = 0; while (s.on && n++ < 9000 && (game ? !(s.game.on && s.game.t >= game) && !s.game.done : s.T < t)) { this.tick(game ? 1 / 60 : Math.min(1 / 30, Math.max(1e-4, t - s.T))); s.camera(this.cam, 0); } s.game.skip = false; if (!game && t >= K.rush) s.game.done = true; return s.T; }
  leaveGame() { if (this.fighting) { this.story.game.skip = true; this.story.game.end(); this.story.game.skip = false; } }
  tick(dt) { this.story.live = dt > 0; this.story.update(dt); }
  // dt を渡さなければ、下準備の1枚
  show(dt = 1 / 60) { this.story.camera(this.cam, dt); this.renderer.info.reset(); if (this.story.mode === 'garden') this.grass().update(this.cam); this.post.render(this.scene, this.cam, this.sunDir); }
}
