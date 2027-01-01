import * as THREE from 'three';
import { G, clamp, lerp, damp, sstep, angDiff } from './util.js';
import { YARD, makeGround, makeGrass, makeSky, SKY, Trail, heightAt, TREE, COOP } from './land.js';
import { makePlants } from './plants.js';
import { Flock } from './flock.js';
import { Post } from './post.js';
import { Sound } from './sound.js';
import { Saga, KEY } from './saga.js';
import { TX, onLang } from './i18n.js';

const Q = new URLSearchParams(location.search), $ = s => document.querySelector(s);
const phone = matchMedia('(pointer:coarse)').matches || Math.min(innerWidth, innerHeight) < 500, tier = Q.get('q') || (phone ? 'low' : 'high');
const T = { high: { near: 230000, far: 230000, w: .0028, seg: 4, plants: 1, hen: 1, shadow: 4096, msaa: 4, dof: 44, pr: 1.5, ray: .55 }, low: { near: 52000, far: 60000, w: .0064, seg: 3, plants: .42, hen: .45, shadow: 2048, msaa: 2, dof: 20, pr: 1.25, ray: .55 } }[tier];

let renderer; try { renderer = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: false, powerPreference: 'high-performance' }); } catch (e) { $('#load').textContent = TX('この端末では 3D の表示（WebGL）が使えませんでした。', 'This device could not start 3D graphics (WebGL).'); throw e; }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.info.autoReset = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(33, 1, .06, 900), trail = new Trail(16);
const sun = new THREE.DirectionalLight(0xffffff, 9); sun.castShadow = true; sun.shadow.mapSize.set(T.shadow, T.shadow); Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 8.5, bottom: -7.5, near: 1, far: 70 }); sun.shadow.bias = -.0003; sun.shadow.normalBias = .006; sun.shadow.radius = 1.6; scene.add(sun, sun.target);

// ---- 時間: 朝・昼・夕 ----
const C = (r, g, b) => new THREE.Color(r, g, b);
const TIMES = {
  morning: { az: -2.62, el: .45, sun: C(1, .74, .45), I: 11.5, top: C(.16, .42, 1.05), hor: C(1.12, 1.05, .92), fog: C(.72, .76, .74), glow: C(1.05, .7, .38), den: .0068, exp: .86, sat: 1.06, cloud: .4, env: 1.25 },
  noon: { az: -2.35, el: .92, sun: C(1, .93, .82), I: 11, top: C(.15, .37, .95), hor: C(.85, 1.05, 1.25), fog: C(.52, .64, .78), glow: C(.35, .33, .28), den: .0042, exp: .95, sat: 1.08, cloud: .75, env: 1.1 },
  evening: { az: 2.62, el: .2, sun: C(1, .5, .2), I: 11, top: C(.2, .28, .6), hor: C(1.2, .72, .42), fog: C(.52, .38, .32), glow: C(1.35, .6, .22), den: .0095, exp: .95, sat: 1.04, cloud: .35, env: 1.3 },
};
const cur = {}; const pm = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene(); let envRT = null, tw = null;
function applyTime(a) {
  const d = G.uSunDir.value.set(Math.sin(a.az) * Math.cos(a.el), Math.sin(a.el), Math.cos(a.az) * Math.cos(a.el)); sun.position.copy(d).multiplyScalar(32); sun.color.copy(a.sun); sun.intensity = a.I;
  SKY.uTop.value.copy(a.top); SKY.uHor.value.copy(a.hor); SKY.uSunCol.value.copy(a.sun); G.uFogCol.value.copy(a.fog).multiplyScalar(.85); G.uSunGlow.value.copy(a.glow); G.uFogDen.value = a.den; G.uCloud.value = a.cloud;
  post.mFin.uniforms.uExp.value = a.exp; post.mFin.uniforms.uSat.value = a.sat; flock.uAmb.value.copy(a.hor).lerp(a.top, .4).multiplyScalar(.7);
  const gy = a.top.r * .3 + a.top.g * .5 + a.top.b * .2; SKY.uTop.value.lerp(new THREE.Color(gy, gy, gy), .5); SKY.uDisk.value = 0; envScene.add(sky); const o = envRT; envRT = pm.fromScene(envScene, .02, .1, 1000); scene.add(sky); SKY.uDisk.value = 1; SKY.uTop.value.copy(a.top); scene.environment = envRT.texture; o?.dispose(); if (envI !== a.env) { envI = a.env; scene.traverse(m => { if (m.material?.isMeshStandardMaterial) m.material.envMapIntensity = envI; }); }
}
// 短編の舞台の、まわりの光
function makeEnv(top, hor, sunC, ground) { const k = { t: SKY.uTop.value.clone(), h: SKY.uHor.value.clone(), s: SKY.uSunCol.value.clone(), g: SKY.uGround.value.clone(), c: G.uCloud.value }; SKY.uTop.value.copy(top); SKY.uHor.value.copy(hor); SKY.uSunCol.value.copy(sunC); SKY.uGround.value.copy(ground); G.uCloud.value = 0; SKY.uDisk.value = 0; envScene.add(sky); const o = pm.fromScene(envScene, .02, .1, 1000); scene.add(sky); SKY.uDisk.value = 1; SKY.uTop.value.copy(k.t); SKY.uHor.value.copy(k.h); SKY.uSunCol.value.copy(k.s); SKY.uGround.value.copy(k.g); G.uCloud.value = k.c; return o.texture; }
// シューティングの表示: 盾の数・親玉ののこり・はじめの案内
const H = {}; function hud(o) { const b = document.body.classList; if (H.on !== o.on) { H.on = o.on; b.toggle('shoot', o.on); } result(o.on ? o.res ?? -1 : -1, o.r); if (!o.on) return; if (H.s !== o.shield) { H.s = o.shield; $('#shield').innerHTML = '<i class="f"></i>'.repeat(o.shield) + '<i></i>'.repeat(4 - o.shield); $('#shield').setAttribute('aria-label', TX(`盾 ${o.shield}`, `Shield ${o.shield}`)); } if (H.b !== o.boss) { H.b = o.boss; $('#boss').classList.toggle('on', o.boss >= 0); $('#boss i').style.transform = `scaleX(${Math.max(0, o.boss)})`; } if (H.a !== o.auto) { H.a = o.auto; b.toggle('auto', o.auto); } if (H.h !== o.hint) { H.h = o.hint; $('#how').classList.toggle('on', o.hint); } }
// 結果: 時刻 t（秒）だけで決まる。行が順にすべりこみ、数字が上がり、最後に印がどんと出る
const R = $('#res'); let Rk = ''; function result(t, r) { const on = t >= 0 && !!r; if (R.hidden === on) { R.hidden = !on; document.body.classList.toggle('result', on); Rk = ''; } if (!on) return; const e = x => 1 - Math.pow(1 - clamp(x), 3); if (!Rk) { Rk = r.rank; $('#rank b').textContent = $('#rank b').dataset.r = r.rank; $('#rank').className = 'r' + r.rank; R.querySelector('small').textContent = ' / ' + r.total; }
  const h = R.querySelector('h2'), k = e(t / .45); h.style.opacity = k; h.style.transform = `translateX(${(1 - k) * 90}px)`; R.style.setProperty('--line', e((t - .1) / .7)); R.querySelectorAll('dl>div').forEach((d, i) => { const q = e((t - .25 - i * .25) / .35), n = e((t - .30 - i * .25) / .6), b = d.querySelector('b'), v = r[b.dataset.k] * n; d.style.opacity = q; d.style.setProperty('--k', q); d.style.transform = `translateX(${(1 - q) * 90}px)`; b.textContent = b.dataset.k === 'time' ? `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, '0')}` : Math.round(v); });
  const u = clamp((t - 1.6) / .15), s = $('#rank'); s.style.opacity = u; s.style.transform = `scale(${1 + 2.2 * (1 - u) ** 2 + (t > 1.75 ? .10 * Math.exp(-(t - 1.75) * 9) * Math.sin((t - 1.75) * 34) : 0)})`; s.style.setProperty('--fl', t > 1.75 ? Math.exp(-(t - 1.75) * 4) : 0); R.style.opacity = 1 - clamp((t - 5.05) / .3); }
let saga = null, soaking = null; const gap = (n = 0) => new Promise(r => setTimeout(r, n)), frame = () => new Promise(r => { let k = 0; const f = () => k++ ? 0 : r(); requestAnimationFrame(() => setTimeout(f, 0)); setTimeout(f, 120); }), body = document.body.classList;
// タイトルを見ているあいだに、短編の用意を少しずつすませておく
function makeSaga() { saga ??= new Saga({ canvas: $('#c'), ui: hud, sunL: sun, caption: t => { const e = $('#cap'); if (t) e.textContent = t; e.classList.toggle('on', !!t); }, flock, garden: scene, renderer, post, snd, cam, low: tier === 'low', makeEnv, setTime: n => setTime(n, true), refreshGarden: () => applyTime(cur), w: Math.round(innerWidth * pr), h: Math.round(innerHeight * pr), onEnd() { hold(false); document.body.classList.remove('saga'); cam.fov = innerWidth < innerHeight ? 42 : 33; cam.updateProjectionMatrix(); fade = 0; setMode('auto'); nextShot(true); } });
  return saga; }
const soak = () => soaking ??= makeSaga().soak(async () => { if (saga.hurry) await gap(); else await frame(); while ((Power.away && !manualClock) || robo?.busy || robo?.on) await gap(300); });
// もうひとつの話「あさをまもれ」（js/robo/）。押されてから読みこむ
let robo = null; const show = () => saga?.on ? saga : robo?.on ? robo : null;
const makeRobo = async () => { const { Robo } = await import('./robo/stage.js?v=10'); robo ??= new Robo({ renderer, post, snd, cam, flock, garden: scene, sun, sky, SKY, low: tier === 'low', shadow: T.shadow, makeEnv, grass: () => grass, caption: t => { const e = $('#cap'); if (t) e.textContent = t; e.classList.toggle('on', !!t); }, restore() { hold(false); body.remove('saga'); envI = 0; tw = null; setTime('morning', true); cam.fov = innerWidth < innerHeight ? 42 : 33; cam.updateProjectionMatrix(); fade = 0; setMode('auto'); nextShot(true); } }); return robo; };
async function startRobo() { if (show() || body.contains('leaving')) return; const t0 = performance.now(); wake(); body.add('leaving'); if (!robo?.ready) body.add('waiting', 'town'); await gap(manualClock ? 0 : 320);
  try { await makeRobo(); robo.busy = true; if (!robo.ready) { robo.load(); await robo.build(async () => { await gap(manualClock ? 0 : 12); while (Power.away && !manualClock) await gap(300); }, !manualClock); } while (Power.away && !manualClock) await gap(300); } catch (e) { console.error(e); if (robo) robo.busy = false; body.remove('leaving', 'waiting', 'town'); return; }
  robo.start(); robo.busy = false; body.remove('titling'); document.activeElement?.blur?.(); $('#hint').classList.add('off'); $('#set').hidden = true; body.add('saga'); await frame(); await frame(); body.remove('leaving', 'waiting', 'town'); startRobo.ms = Math.round(performance.now() - t0); }
// 押した瞬間に幕がおり、用意ができたら幕があがる
async function startSaga() { if (show() || body.contains('leaving')) return; const t0 = performance.now(); makeSaga(); wake(); body.add('leaving'); if (!saga.ready) body.add('waiting'); await gap(manualClock ? 0 : 320); saga.hurry = true; if (manualClock) saga.prepare(); else await soak(); while (Power.away && !manualClock) await gap(300);
  saga.start(); body.remove('titling'); document.activeElement?.blur?.(); $('#hint').classList.add('off'); $('#set').hidden = true; body.add('saga'); saga.hurry = false; await frame(); await frame(); body.remove('leaving', 'waiting'); startSaga.ms = Math.round(performance.now() - t0); }
$('#go').onclick = $('#t-go').onclick = startSaga; $('#go2').onclick = $('#t-robo').onclick = startRobo; $('#t-look').onclick = () => { wake(); body.remove('titling'); $('#go').focus({ preventScroll: true }); $('#go').blur(); }; $('#skip').onclick = () => saga?.on ? saga.skipShoot() : robo?.leaveGame();
// 途中で止める: Esc・スペース・⏸。絵も音も計算も止まる
let held = false; function hold(on) { if (held === on) return; held = on; document.body.classList.toggle('held', on); $('#pause').hidden = !on; if (on) { cancelAnimationFrame(raf); raf = 0; snd.x?.suspend(); $('#cont').focus({ preventScroll: true }); } else { document.activeElement?.blur?.(); if (snd.isOn && snd.x) snd.x.resume(); if (!raf && !manualClock && !Power.away) { last = performance.now(); raf = requestAnimationFrame(loop); } } }
$('#hold').onclick = () => show() && hold(true); $('#cont').onclick = () => hold(false); $('#quit').onclick = () => { hold(false); show()?.stop(); };
addEventListener('keydown', e => { if (!show() || e.repeat || (e.target.matches?.('input') && e.code !== 'Escape')) return; if (e.code === 'Escape' || e.code === 'Space') { if (held && e.code === 'Space' && document.activeElement?.closest?.('#pause')) return; e.preventDefault(); document.activeElement?.blur?.(); hold(!held); } else if (e.code === 'Enter' && saga?.on && saga.shooting && !held && !document.activeElement?.closest?.('button')) { if (R.hidden) saga.skipShoot(); else saga.shoot.skipRes(); } });
let envI = 0; const mix = (a, b, t) => { const o = {}; for (const k in b) o[k] = b[k].isColor ? a[k].clone().lerp(b[k], t) : k === 'az' ? a.az + angDiff(a.az, b.az) * t : lerp(a[k], b[k], t); return o; };
function setTime(n, now) { $('#time').value = n; if (now) { Object.assign(cur, TIMES[n]); applyTime(cur); } else tw = { a: { ...cur }, b: TIMES[n], t: 0, n: 0 }; snd.time = n; }

// ---- 作る ----
const post = new Post(renderer, T), snd = new Sound();
let sky, grass, flock;
function build() {
  sky = makeSky(scene); makeGround(renderer, scene, trail);
  grass = makeGrass(scene, trail, [{ count: T.near, R: 9, seg: T.seg, w: T.w, wd: .1 }, { count: T.far, R: 34, seg: 2, w: T.w * 1.5, wd: .16, hole: 4, h: 1.1 }]);
  makePlants(scene, T.plants); flock = new Flock(scene, T.hen); flock.cb.push((n, b) => snd.on(n, b, cam));
  flock.eye = cam.position;
}

// ---- カメラ ----
const INV = 'asobi-lab/hen-garden/invert', inv = { x: false, y: true }; try { Object.assign(inv, JSON.parse(localStorage.getItem(INV) || '{}')); } catch { }
const view = { yaw: .35, pitch: .13, dist: 5.6, t: new THREE.Vector3(0, .32, 0), foc: 5 }, want = { yaw: .35, pitch: .13, dist: 5.6, t: new THREE.Vector3(0, .32, 0) };
let mode = 'auto', who = null, shot = null, fade = 1, fadeT = 1; const pick = f => { let l = flock.birds.filter(f); if (!l.length) l = flock.birds; return l[Math.floor(Math.random() * l.length)]; };
// 自動のカメラ: いつも、光へ向かって撮る（羽と草がふちどられる）
const antiSun = () => { const d = G.uSunDir.value; return Math.atan2(-d.x, -d.z); };
const SHOTS = [
  () => ({ T: 17, yaw: antiSun() - .5, dy: .035, pitch: .12, dist: 5.4, y: .42, f: () => flock.home }),
  () => ({ T: 11, yaw: antiSun() + .5, dy: -.05, pitch: .06, dist: 1.75, y: .27, b: pick(b => b.kind === 'hen' && b.st !== 'run') }),
  () => ({ T: 10, yaw: antiSun() - .75, dy: .05, pitch: .05, dist: 1.9, y: .32, b: flock.birds[0] }),
  () => ({ T: 13, yaw: antiSun() + .7, dy: .03, pitch: .09, dist: 3.3, y: .3, b: flock.mother }),
  () => ({ T: 11, yaw: antiSun() + .15, dy: .05, pitch: .1, dist: 2.7, y: .25, b: flock.birds.find(b => b.st === 'bath') || pick(b => b.kind === 'hen') }),
  () => ({ T: 14, yaw: antiSun() - .2, dy: -.03, pitch: .3, dist: 7.6, y: .2, f: () => flock.home }),
]; let si = 0;
function nextShot(first) { const n = SHOTS[si++ % SHOTS.length](); const go = () => { shot = n; n.t = 0; const p = n.b || n.f(); view.t.set(p.x, heightAt(p.x, p.z) + n.y, p.z); view.yaw = n.yaw; view.pitch = n.pitch; view.dist = n.dist * asp(); view.foc = view.dist; fadeT = 1; }; if (first) go(); else { fadeT = 0; setTimeout(() => mode === 'auto' ? go() : (fadeT = 1), 380); } }
const asp = () => clamp(1.25 / cam.aspect, 1, 1.9);
function setMode(m, b = null) { mode = m; who = b; fadeT = 1; $('#auto').setAttribute('aria-pressed', m === 'auto'); $('#follow').setAttribute('aria-pressed', m === 'follow'); if (m === 'auto') { shot = null; nextShot(); } else { Object.assign(want, { yaw: view.yaw, pitch: view.pitch, dist: view.dist }); want.t.copy(view.t); if (b) { want.dist = Math.min(want.dist, 2.2 * asp()); want.pitch = clamp(want.pitch, .08, .16); } } }
function camera(dt) {
  if (mode === 'auto') { const s = shot; if (s) { s.t += dt; view.yaw += s.dy * dt; const p = s.b || s.f(), k = s.b ? 3.2 : 1; view.t.x = damp(view.t.x, p.x, k, dt); view.t.z = damp(view.t.z, p.z, k, dt); view.t.y = damp(view.t.y, heightAt(p.x, p.z) + s.y, k, dt); if (s.t > s.T && fadeT === 1) nextShot(); } }
  else { if (who) want.t.set(who.x, heightAt(who.x, who.z) + (who.chick ? .1 : .27), who.z); view.yaw += angDiff(view.yaw, want.yaw) * (1 - Math.exp(-9 * dt)); view.pitch = damp(view.pitch, want.pitch, 9, dt); view.dist = damp(view.dist, want.dist, 6, dt); view.t.lerp(want.t, 1 - Math.exp(-(who ? 5 : 9) * dt)); }
  const c = Math.cos(view.pitch); let D = view.dist; const ux = Math.sin(view.yaw) * c, uz = Math.cos(view.yaw) * c; // 柵の外へは、高く上がったときだけ出る
  if (view.t.y + Math.sin(view.pitch) * D < 1.9) { const lim = (p, u, m) => Math.abs(u) < 1e-4 ? 99 : Math.max(.7, (Math.sign(u) * m - p) / u); D = Math.min(D, lim(view.t.x, ux, YARD.x - .4), lim(view.t.z, uz, YARD.z - .4)); }
  cam.position.set(view.t.x + ux * D, view.t.y + Math.sin(view.pitch) * D, view.t.z + uz * D);
  for (const [x, z, r] of [[TREE.x, TREE.z, .7], [COOP.x, COOP.z, 1.5]]) { const dx = cam.position.x - x, dz = cam.position.z - z, d = Math.hypot(dx, dz); if (d < r) { cam.position.x = x + dx / d * r; cam.position.z = z + dz / d * r; } }
  cam.position.y = Math.max(cam.position.y, heightAt(cam.position.x, cam.position.z) + .13); cam.lookAt(view.t); cam.updateMatrixWorld();
  // ピント: ねらった所。大写しほどぼける
  view.foc = damp(view.foc, cam.position.distanceTo(view.t), 6, dt); post.uc.uFocus.value = view.foc; post.uc.uAp.value = lerp(1.15, 1.9, sstep(1, 6, view.foc)) * (Q.has('nodof') ? 0 : 1);
}
// ---- 指とマウス ----
const cv = $('#c'), pts = new Map(); let moved = 0, pinch = 0;
const ray = new THREE.Raycaster(), nd = new THREE.Vector2();
function tap(x, y) { if (show()) return;
  nd.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); ray.setFromCamera(nd, cam); const o = ray.ray.origin, d = ray.ray.direction; let best = null, bd = 1e9; const c = new THREE.Vector3();
  for (const b of flock.birds) { c.set(b.x, b.y + b.s * .25, b.z); const t = c.clone().sub(o).dot(d), e = ray.ray.distanceToPoint(c); if (t > 0 && e < b.s * .21 + t * .008 && t < bd) { bd = t; best = b; } } if (best) return setMode('follow', best);
  for (let t = .2; t < 30; t += .04) { const px = o.x + d.x * t, py = o.y + d.y * t, pz = o.z + d.z * t; if (py < heightAt(px, pz)) { flock.scatter(px, pz); $('#hint').classList.add('off'); return; } }
}
const manual = () => { if (show()) return; if (mode === 'auto') setMode('free'); };
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1) moved = 0; else moved = 99; pinch = 0; $('#set').hidden = true; });
cv.addEventListener('pointermove', e => {
  const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy); if (moved < 7) return; manual();
  if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) want.dist = clamp(want.dist * pinch / d, .9, 13); pinch = d; return; }
  if (e.buttons & 2) { const s = view.dist * .0012, c = Math.cos(view.yaw), n = Math.sin(view.yaw); if (who) setMode('free'); want.t.x = clamp(want.t.x - (dx * c + dy * n) * s, -8, 8); want.t.z = clamp(want.t.z - (-dx * n + dy * c) * s, -6.5, 6.5); return; }
  want.yaw -= dx * .005 * (inv.x ? -1 : 1); want.pitch = clamp(want.pitch - dy * .004 * (inv.y ? -1 : 1), -.05, 1.3);
});
const up = e => { if (!pts.delete(e.pointerId)) return; pinch = 0; if (e.type === 'pointerup' && moved < 7 && e.button !== 2) tap(e.clientX, e.clientY); };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('wheel', e => { e.preventDefault(); manual(); want.dist = clamp(want.dist * Math.exp(e.deltaY * .001), .9, 13); }, { passive: false });
$('#auto').onclick = () => setMode('auto'); $('#follow').onclick = () => { const i = who ? flock.birds.indexOf(who) + 1 : 0; setMode('follow', flock.birds[i % flock.birds.length]); };
$('#time').onchange = e => { setTime(e.target.value); e.target.blur(); }; onLang(() => { const o = $('#time').options; [['朝', 'Dawn'], ['昼', 'Noon'], ['夕', 'Dusk']].forEach((w, i) => o[i].textContent = TX(...w)); });
// 音ははじめから入り。ただし、最初に画面をさわるまでは鳴らさない（切ったら、次に開いたときも切ったまま）
const MEM = 'asobi-lab/hen-garden/sound', mem = { on: true, voice: 100, main: 50 }; try { Object.assign(mem, JSON.parse(localStorage.getItem(MEM) || '{}')); } catch { } const keepMem = () => { try { localStorage.setItem(MEM, JSON.stringify(mem)); } catch { } };
let woke = false; function wake() { if (woke) return; woke = true; if (mem.on && !snd.isOn) flip(); }
const showSnd = on => { $('#snd').setAttribute('aria-pressed', on); $('#snd2').setAttribute('aria-pressed', on); queueMicrotask(() => drag || showMain()); $('#snd2 span').textContent = on ? TX('音を切る', 'Sound off') : TX('音を出す', 'Sound on'); }; onLang(() => showSnd(woke ? snd.isOn : mem.on));
async function flip() { showSnd(!snd.isOn); const on = await snd.toggle(); showSnd(on); return on; }
addEventListener('pointerup', e => { if (!body.contains('titling') && !e.target.closest?.('#snd,#snd2,#vpop')) wake(); });
const vols = document.querySelectorAll('[data-vol]'), showVol = () => { snd.vol = Math.pow(mem.voice / 100, 1.5); vols.forEach(v => { v.value = mem.voice; v.nextElementSibling.textContent = mem.voice; v.setAttribute('aria-valuetext', mem.voice + '%'); }); }; showVol();
// 動かし終えたら、ひと声鳴いて大きさがわかる（止めているあいだは、試しの声のあいだだけ音を通す）
let tryT = 0; async function tryVoice() { if (!mem.on || !snd.x) return; clearTimeout(tryT); if (held) { snd.mx.gain.setTargetAtTime(0, snd.x.currentTime, .01); snd.eg?.gain.setTargetAtTime(0, snd.x.currentTime, .01); await snd.x.resume(); } snd.play('cluck3', 0, { gain: .9, wet: .2 }); tryT = setTimeout(() => { if (held) snd.x.suspend(); }, 900); }
vols.forEach(v => { v.oninput = () => { mem.voice = +v.value; showVol(); }; v.onchange = () => { wake(); keepMem(); tryVoice(); }; });
const setOn = async on => { woke = true; mem.on = on; keepMem(); if (snd.isOn !== on) await flip(); }; $('#snd').onclick = () => setOn(!snd.isOn);
// 全体の音量。音のボタンは、クリックで入り切り、おしたまま上下で音量。カーソルをのせる・指でさわると、下に音量のバーが出る（バーもじかに動かせる）
const mains = document.querySelectorAll('[data-main]'), pop = $('#vpop'), sb = $('#snd2'), level = () => (woke ? snd.isOn : mem.on) ? mem.main : 0;
const showMain = (v = level()) => { snd.mainVol = Math.pow(mem.main / 100, 1.5); mains.forEach(e => { e.value = v; e.nextElementSibling.textContent = v; e.setAttribute('aria-valuetext', v + '%'); }); pop.style.setProperty('--v', v / 100); pop.firstElementChild.textContent = v; pop.setAttribute('aria-valuenow', v); };
const setMain = v => { v = clamp(Math.round(v), 0, 100); if (v) { mem.main = v; if (!snd.isOn) setOn(true); } else if (snd.isOn) setOn(false); showMain(v); }; // 0 まで下げたら「切」。前の大きさは覚えておく
let popT = 0, drag = null; const popOn = ms => { clearTimeout(popT); const r = sb.getBoundingClientRect(); pop.style.left = r.left + r.width / 2 + 'px'; pop.style.top = r.bottom + 6 + 'px'; pop.tabIndex = 0; pop.classList.add('on'); if (ms) popOff(ms); }, popOff = ms => { clearTimeout(popT); popT = setTimeout(() => { if (!drag && document.activeElement !== pop) { pop.classList.remove('on'); pop.tabIndex = -1; } }, ms); };
for (const el of [sb, pop]) { el.addEventListener('pointerenter', e => e.pointerType === 'mouse' && popOn()); el.addEventListener('pointerleave', e => e.pointerType === 'mouse' && popOff(350)); }
sb.addEventListener('focus', () => sb.matches(':focus-visible') && popOn()); sb.addEventListener('blur', () => popOff(150)); pop.addEventListener('blur', () => popOff(150));
const atBar = e => { const r = pop.lastElementChild.getBoundingClientRect(); return (r.bottom - e.clientY) / r.height * 100; };
for (const el of [sb, pop]) el.addEventListener('pointerdown', e => { if (e.button || drag) return; el.setPointerCapture(e.pointerId); popOn(); drag = { id: e.pointerId, el, y: e.clientY, v: level(), keep: mem.main, go: el === pop }; if (el === pop) { e.preventDefault(); setMain(atBar(e)); } });
for (const el of [sb, pop]) el.addEventListener('pointermove', e => { if (drag?.id !== e.pointerId) return; const d = drag.y - e.clientY; if (!drag.go && Math.abs(d) < 6) return; drag.go = true; if (el === pop) setMain(atBar(e)); else setMain(d > 0 ? drag.v + d / clamp(drag.y - 6, 24, 110) * (100 - drag.v) : drag.v + d / 110 * drag.v); }); // ボタンは画面の上のはしなので、上へは、はしまでで 100 になるように
let dragged = false; const dragEnd = e => { if (drag?.id !== e.pointerId) return; dragged = drag.go && drag.el === sb; if (drag.go && !level()) mem.main = drag.keep; drag = null; keepMem(); showMain(); popOff(e.pointerType === 'mouse' && e.target.matches(':hover') ? 1e4 : 2500); setTimeout(() => dragged = false, 50); };
for (const el of [sb, pop]) for (const k of ['pointerup', 'pointercancel']) el.addEventListener(k, dragEnd);
sb.onclick = () => { if (dragged) return; setOn(!snd.isOn); }; mains.forEach(e => { e.oninput = () => setMain(+e.value); e.onchange = () => { keepMem(); tryVoice(); }; });
pop.addEventListener('keydown', e => { const d = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5 }[e.code]; if (d) { e.preventDefault(); e.stopPropagation(); setMain(level() + d); keepMem(); } }); showMain();
$('#gear').onclick = () => { const s = $('#set'); s.hidden = !s.hidden; };
const showInv = () => document.querySelectorAll('[data-inv]').forEach(b => b.setAttribute('aria-pressed', String(inv[b.dataset.inv] === (b.dataset.val === '1')))); document.querySelectorAll('[data-inv]').forEach(b => b.onclick = () => { inv[b.dataset.inv] = b.dataset.val === '1'; try { localStorage.setItem(INV, JSON.stringify(inv)); } catch { } showInv(); }); showInv();

// ---- 大きさ・軽さ: 重ければ画素をへらす ----
let pr = Math.min(devicePixelRatio, T.pr), ms = 12, slow = 0;
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 42 : 33; cam.updateProjectionMatrix(); post.size(Math.round(w * pr), Math.round(h * pr)); if (saga) { saga.w = Math.round(w * pr); saga.h = Math.round(h * pr); } if (saga?.ready) saga.size(Math.round(w * pr), Math.round(h * pr)); }
addEventListener('resize', () => { resize(); if (held) draw(1e-4); });

function step(dt) {
  G.uTime.value += dt; const t = G.uTime.value, W = G.uWind.value; W.z = .5 + .28 * Math.sin(t * .13) + .22 * Math.sin(t * .31 + 1); W.w += dt * (1.4 + W.z * 1.7); snd.wind(W.z, t);
  if (tw) { tw.t = Math.min(1, tw.t + dt / 2.6); if (++tw.n % 3 === 0 || tw.t === 1) { Object.assign(cur, mix(tw.a, tw.b, sstep(0, 1, tw.t))); applyTime(cur); } if (tw.t === 1) tw = null; }
  if (robo?.on) { robo.tick(dt); if (!robo.on || robo.story.mode === 'city') return; }
  if (saga?.on) saga.update(dt); if (saga?.on && saga.look) { saga.hero.update(dt); return; }
  if (!robo?.on) flock.update(dt); flock.birds.forEach((b, i) => { const s = b.s; trail.u.uB.value[i].set(b.x, b.z, (b.chick ? .1 : .19 * s) * (b.st === 'bath' ? 1.3 : 1), b.air || b.puppet ? 0 : 1); trail.u.uV.value[i].set(Math.sin(b.yaw), Math.cos(b.yaw), 0, 0); }); if (saga?.on && saga.T > KEY.fire && saga.T < KEY.lift + 2) { trail.u.uB.value[0].set(saga.p0?.x ?? saga.hero.x, saga.p0?.z ?? saga.hero.z, .8, 1); trail.u.uV.value[0].set(0, 0, 0, 0); } trail.update(renderer, dt);
}
function draw(dt) { if (robo?.on) return robo.show(dt); if (saga?.on) { renderer.info.reset(); saga.camera(cam, dt); if (!saga.look) grass.update(cam); post.render(saga.scene, cam, G.uSunDir.value); return; } camera(dt); grass.update(cam); fade = damp(fade, fadeT, 9, dt); post.mFin.uniforms.uFade.value = fade; post.mFin.uniforms.uTime.value = G.uTime.value; renderer.info.reset(); post.render(scene, cam, G.uSunDir.value); }
let last = 0, raf = 0; function loop(n) { raf = requestAnimationFrame(loop); const real = Math.min(200, n - last); last = n; const dt = Math.min(.05, real / 1000); if (dt <= 0 || (saga?.hurry && !saga.on) || robo?.busy) return; step(dt); draw(dt); ms = ms * .95 + real * .05; if (G.uTime.value > 4) { slow = ms > 24 ? slow + real : 0; if (slow > 2500 && pr > .6) { pr = Math.max(.6, pr * .82); slow = 0; ms = 16; resize(); } } }
Power.on({ pause() { cancelAnimationFrame(raf); raf = 0; }, resume() { if (!raf && !manualClock && !held) { last = performance.now(); raf = requestAnimationFrame(loop); } } });
const manualClock = Q.has('still');

await new Promise(r => setTimeout(r, 30)); build(); resize(); setTime(Q.get('t') in TIMES ? Q.get('t') : 'morning', true); nextShot(true);
for (let i = 0; i < 90; i++) step(1 / 30); // はじめから、群れが動いているところに
window.__demo = { startSaga, startRobo, startRobo_ms: () => startRobo.ms, get robo() { return robo; }, seek(t, sh = 0, we = 0) { saga.skip = !sh; saga.start(); saga.skip = false; if (sh) saga.cleared = false; let n = 0; while ((sh ? !(saga.shooting && (we ? saga.shoot.won && saga.shoot.t - saga.shoot.won >= we : saga.shoot.t >= sh)) : saga.T < t) && saga.on && n++ < 9000) { step(1 / 30); saga.mecha.update(saga.thr, saga.swiv, saga.hero.uni.uPow.value); } return saga.T; }, get saga() { return saga; }, get held() { return !!held; }, snd, THREE, scene, cam, flock, view, want, renderer, G, post, step, draw, setMode, setTime, sun, tap, get ms() { return ms; }, soak, startSaga_ms: () => startSaga.ms, get pr() { return pr; }, look(x, y, z, tx, ty, tz) { mode = 'fixed'; const d = new THREE.Vector3(x - tx, y - ty, z - tz); view.dist = want.dist = d.length(); view.yaw = want.yaw = Math.atan2(d.x, d.z); view.pitch = want.pitch = Math.asin(d.y / view.dist); view.t.set(tx, ty, tz); want.t.copy(view.t); view.foc = view.dist; fade = fadeT = 1; who = null; } };
makeSaga(); body.toggle('titling', !manualClock || Q.has('title')); draw(.016); body.add('ready'); if (!manualClock && !Power.away) { last = performance.now(); raf = requestAnimationFrame(loop); }
if (!manualClock) setTimeout(soak, 400);
