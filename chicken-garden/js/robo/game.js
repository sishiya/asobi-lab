// バトルゲーム: 物語の 48 秒（着地して、にらみ合ったところ）で時計を止めて、遊ぶ人に1戦わたす。小節の頭で物語にもどる
// 決まりは3つだけ: 輪がとじる瞬間に「まもる」と敵のよろいが開く／開いている間の「なぐる」がよくきく／ためた力で「コケコッコー」
// 拍に合わせて押すと強い。さわらなければ、にわとりが自分で戦う
import * as THREE from 'three';
import { clamp, lerp, sstep as S } from '../util.js';
import { P, mixPose } from './robot.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), BEAT = .4, PI = Math.PI, LOOP = 25.6, RZ = 1.3, BZ = -1.35, WIN = .32, JUST = .15;
const EZ = { snap: w => Math.pow(w, 3), out: w => 1 - Math.pow(1 - w, 3), s: w => w * w * (3 - 2 * w) };
// 敵の技 [予告の拍の数, つよさ]
const MOVES = [[4, 9], [4, 9], [2, 7], [4, 9], [3, 8], [2, 7], [2, 7], [4, 14]];
export class Game {
  constructor(story, ui, TX) { Object.assign(this, { s: story, ui, TX, on: false, done: false, skip: false }); }
  reset() { this.on = this.done = false; this.ui.show(false); }
  now0() { Object.assign(this, { hits: null, blast: 0, up: 0, ps: null, kick: 0, ring: 0, bz0: undefined, gAt: 0, b: null }); }
  start() { const G = this; G.now0(); Object.assign(G, { on: true, t: 0, hp: 100, ehp: 100, pw: 0, combo: 0, last: -9, seen: -9, auto: false, touched: false, busy: 0, guardT: -9, held: false, stop: 0, atk: null, nMove: 0, next: 6.4, open: 0, over: 0, hurtT: -9, spec: -9, stats: { just: 0, hit: 0 }, rk: [[0, P('guard'), 's', RZ], [1, P('guard'), 's', RZ]], bk: [[0, -5.4, .80, .16, 0], [2.4, BZ, .86, .05, 0]] }); G.ui.show(true); G.ui.say(G.TX('かまえ', 'Ready'), 1.4); G.sync(); }
  // ---- 操作
  press(k, by = 'you') { if (!this.on || this.over || this.t < 2.4) return; if (by === 'you') { this.seen = this.t; this.touched = true; this.auto = false; } if (k === 'guard') this.guard(); else if (k === 'punch') this.punch(); else if (this.pw >= 100) this.crow(); this.ui.tap(k); }
  release() { this.held = false; }
  pose() { return this.at(this.rk, this.t); }
  at(L, t) { let i = 0; while (i < L.length - 2 && t >= L[i + 1][0]) i++; const a = L[i], b = L[i + 1], w = (EZ[b[2]] || EZ.s)(clamp((t - a[0]) / Math.max(.001, b[0] - a[0]))); return [mixPose(a[1], b[1], w), lerp(a[3], b[3], w)]; }
  act(...k) { const [p, z] = this.pose(), t = this.t; this.rk = [[t, p, 's', z], ...k.map(([d, n, o, e, q = 0]) => [t + d, P(n, o), e, RZ + q])]; }
  bug(...k) { const c = this.bz(); this.bk = [[this.t, ...c], ...k.map(q => [this.t + q[0], ...q.slice(1)])]; }
  bz() { const L = this.bk, t = this.t; let i = 0; while (i < L.length - 2 && t >= L[i + 1][0]) i++; const a = L[i], b = L[i + 1] ?? a, w = (EZ[b[5]] || EZ.s)(clamp((t - a[0]) / Math.max(.001, b[0] - a[0]))); return [1, 2, 3, 4].map(j => lerp(a[j], b[j], w)); }
  now(w = 0) { return this.s.snd.x ? this.s.snd.x.currentTime + w : 0; }
  snd(n, g = .8, o = {}, w = 0) { this.s.snd.play(n, this.now(w), { gain: g, wet: .2, ...o }); }
  onBeat() { const f = this.t / BEAT, d = Math.abs(f - Math.round(f)) * BEAT; return d < .095; }
  guard() { if (this.t < this.busy) return; this.guardT = this.t; this.held = true; this.act([.06, 'block', {}, 'snap', .02], [.36, 'block', {}, 's', .02], [.62, 'guard', {}, 's']); this.snd('servo1', .25, { rate: 1.5 }); }
  punch() {
    if (this.t < this.busy) return; const G = this, s = G.s, n = G.t - G.last < 1.1 ? G.combo + 1 : 1; G.combo = n; G.last = G.t; const fin = n % 4 === 0, ob = G.onBeat(), d = fin ? .20 : .11; G.busy = G.t + (fin ? .52 : .24); G.guardT = -9;
    if (fin) G.act([.12, 'windU', {}, 'out', .05], [d, 'upper', {}, 'snap', -.42], [.42, 'upper', {}, 's', -.42], [.74, 'guard', {}, 's']); else { const R = n % 2; G.act([.05, R ? 'windR' : 'windL', {}, 'out', .04], [d, R ? 'hitR' : 'hitL', {}, 'snap', -.26], [.22, R ? 'hitR' : 'hitL', {}, 's', -.24], [.46, 'guard', {}, 's']); }
    G.snd('rb-whoosh', .35, { rate: 1.7 }, d - .30 / 1.7); G.hits = { t: G.t + d, fin, ob };
  }
  land({ fin, ob }) {
    const G = this, s = G.s, op = G.open > G.t, p = s.beetle.at(0, .12, 1.18); if (G.atk && G.atk.t - G.t < .16) return; // 敵の一撃とぶつかったら、敵が勝つ
    const dm = (op ? 5.2 : 1.7) * (fin ? 2 : 1) * (ob ? 1.4 : 1); G.ehp = Math.max(0, G.ehp - dm); G.pw = Math.min(100, G.pw + (op ? 7 : 5) * (ob ? 1.4 : 1)); G.stats.hit++; s.strike(p, (fin ? 1.25 : .75) * (ob ? 1.12 : 1), op); G.stop = fin ? .09 : .045; G.kick = fin ? .30 : .12; G.snd(op ? 'rb-punch' + (1 + G.combo % 2) : 'rb-clang' + (1 + G.combo % 2), op ? .95 : .55, { rate: fin ? .85 : 1 }); if (!op) G.snd('rb-punch1', .45); s.snd.thump(G.now(), fin ? 1.2 : .8, 70, .5);
    if (ob) s.snd.tone(G.now(), 62 + [0, 4, 7, 12][(G.combo - 1) % 4], .06, .9); G.ui.pop(p, ob ? G.TX('ピタリ', 'On beat') : '', ob); if (fin) { s.smash(rnd(-.5, .5), 2.0 + rnd(0, .7), .32, 'hen', .7); if (op) s.flash = .12; } if (G.combo > 1) G.ui.combo(G.combo);
  }
  crow() { const G = this, s = G.s; if (G.t < G.busy) return; G.pw = 0; G.spec = G.t; G.busy = G.t + 1.5; G.atk = null; G.ring = 0; G.next = G.t + 4; G.act([.22, 'breath', {}, 's'], [.38, 'crow', {}, 'snap'], [1.15, 'crow', {}, 's'], [1.5, 'guard', {}, 's']); G.snd('rb-suck', .5, { rate: 1.9, end: true }, .36); G.snd('crow1', 1.25, { wet: .7 }, .36); G.ui.say(G.TX('コケコッコー！', 'COCK-A-DOODLE-DOO!'), 1.1); G.blast = G.t + .4; }
  hurt(k) { const G = this, s = G.s; G.hp = Math.max(0, G.hp - k); G.hurtT = G.t; G.combo = 0; G.busy = G.t + .5; G.hits = null; G.act([.07, 'block', { hz: -.22, cp: .4, hp: .4 }, 'snap', .62], [.34, 'block', { hz: -.16, cp: .3, hp: .3 }, 's', .66], [.75, 'guard', {}, 's']); s.strike(s.robot.at('chest', V(0, .2, .25)), 1.3, true); s.shake = 1.2; G.stop = .08; G.snd('rb-punch2', 1, { rate: .75 }); G.snd('cluck3', .8, {}, .15); s.smash(rnd(-.8, .8), RZ + 1.0 + rnd(0, .5), .55, 'hen', .9);
    if (G.hp <= 0) { G.busy = G.t + 1.7; G.act([.1, 'land', {}, 'snap', .5], [.4, 'knee', {}, 's', .5], [1.1, 'knee', {}, 's', .5], [1.6, 'guard', {}, 's']); G.up = G.t + 1.2; G.next = G.t + 3.2; G.ui.say(G.TX('ふんばれ！', 'Hang on!'), 1.2); for (let i = 0; i < 4; i++) G.snd('cluck' + (1 + i * 2), .7, {}, .5 + i * .2); } }
  // ---- 毎コマ
  update(dt) {
    const G = this, s = G.s, m = s.beetle, r = s.robot, d = s.snd.track(['robo-game', G.t % LOOP], 1); const T0 = G.t; if (G.stop > 0) G.stop -= dt; G.t += dt * (1 + clamp((d || 0) * 1.4, -.12, .12)); const t = G.t, ob = Math.floor(t / BEAT), b0 = Math.floor(T0 / BEAT); s.beat = Math.exp(-(t % BEAT) / BEAT * 4.5); s.bar = Math.exp(-(t % 1.6) / BEAT * 3);
    if (T0 < 2.4 && t >= 2.4) { G.ui.say(G.TX('はじめ！', 'Fight!'), .9); G.snd('rb-dock1', .8); G.snd('rb-roar2', .6); s.shake = .5; G.ui.hint(true); } if (!G.touched && t > 9.6 && !G.auto) G.auto = true; if (G.touched && t - G.seen > 9) G.auto = true;
    if (!G.over && t > 2.4) {
      // 敵の技: 拍の上で予告し、拍の上で当たる
      if (!G.atk && t >= G.next && t > G.open + .2) { const [n, k] = MOVES[G.nMove++ % MOVES.length], b = Math.ceil(t / BEAT + .02) * BEAT; G.atk = { s: b, t: b + n * BEAT, k, n }; G.bug([b - t, BZ, .86, .05, 0], [b - t + .25, BZ - .5, 1.22, -.44, 0, 'out'], [b - t + n * BEAT - .16, BZ - .62, 1.24, -.46, 0], [b - t + n * BEAT, BZ + .55, .84, .18, 0, 'snap'], [b - t + n * BEAT + .25, BZ + .40, .86, .1, 0, 'out'], [b - t + n * BEAT + .9, BZ, .86, .05, 0]); }
      const A = G.atk; if (A) { for (let i = 0; i < A.n; i++) { const w = A.s + i * BEAT; if (T0 < w && t >= w) { s.snd.tone(G.now(), 74 + i * 2, .05, .4); if (!i) { G.snd('rb-roar2', .35, { rate: 1.35, max: .6 }); MUr(s, 1.8); } } } G.ring = clamp((t - A.s) / (A.t - A.s)); if (T0 < A.t - .30 && t >= A.t - .30) G.snd('rb-whoosh', .5);
        if (T0 < A.t && t >= A.t) G.resolve(A); } else G.ring = 0;
      if (G.hits && t >= G.hits.t) { const h = G.hits; G.hits = null; G.land(h); }
      if (G.blast && t >= G.blast) { G.blast = 0; const p = r.at('head', V(0, .49, .3)); for (const [k, L] of [[3.2, .5], [5.4, .8], [8, 1.1]]) s.vfx.ring(p, k, [4, 2.6, 1.1], L); s.vfx.burst(p, 4.6, [3.4, 2, .8], .8); s.vfx.sparks(p, 120, 7, [9, 5, 2], .012, .9); s.rip(p, .011, 1.6, 1.1); s.shake = 1.2; s.flash = .25; G.ehp = Math.max(0, G.ehp - 20); G.open = t + 3.4; G.bug([.12, BZ - 1.0, 1.3, -.6, .1, 'out'], [.9, BZ - .5, 1.0, -.2, 0], [1.6, BZ, .86, .05, 0]); s.strike(m.at(0, .12, 1.18), 1.6, true); s.smash(0, .4, 1.5, 'hen', .45, ['gable', 'hip', 'cloth', 'ant', 'solar', 'sign']); G.snd('rb-blast', .55, { max: 1.2 }); }
      if (G.auto && ob !== b0) G.think(ob); if (G.gAt && t >= G.gAt) { G.gAt = 0; if (G.auto && G.atk) G.press('guard', 'hen'); } if (G.up && t >= G.up) { G.up = 0; G.hp = 55; }
      if (G.ehp <= 0 || t > 70) { G.over = Math.ceil((t + 1.5) / 1.6) * 1.6; G.atk = null; G.ring = 0; G.bug([.15, BZ - .9, 1.15, -.5, .12, 'out'], [.9, -3.6, .86, .1, 0], [G.over - t, -5.4, .80, .16, 0]); G.act([.15, 'upper', {}, 'snap', -.1], [.8, 'upper', {}, 's', -.1], [1.3, 'guard', {}, 's'], [9, 'guard', {}, 's']); G.ui.say(G.TX('おしかえした！', 'Pushed back!'), 1.5); G.snd('crow2', .9); s.strike(m.at(0, .12, 1.18), 1.7, true); }
    }
    if (G.over && t >= G.over) return G.end();
    // ---- 体を動かす（当たった瞬間は止める）
    if (G.stop <= 0 || !G.ps) { [G.ps, G.z] = G.pose(); G.b = G.bz(); } G.kick = (G.kick || 0) * Math.exp(-7 * dt); const [bz, by, bp, br] = G.b, op = G.open > t ? 1 : 0; m.p.set(0, by + Math.sin(t * 2.6) * .015, bz - G.kick); m.yaw = 0; m.pit = bp - G.kick * .5; m.rol = br + (op ? Math.sin(t * 9) * .05 : 0); m.k = 1.25; m.air = 0; m.fast = Math.abs(bz - (G.bz0 ?? bz)) > .02; G.bz0 = bz; m.ely = lerp(m.ely, op * .9, 1 - Math.exp(-10 * dt)); m.open = op ? .7 : G.atk ? S(.0, .4, G.ring) : .1; m.root.visible = true; s.legs(48); if (G.wasUp && !G.atk) { s.snd.play('rb-tread', 0, { gain: .45, rate: .95, wet: .2, lp: 2600 }); s.snd.thump(0, .35, 58, .5); } G.wasUp = !!G.atk; const rear = G.atk ? S(0, .3, G.ring) * (1 - S(.88, 1, G.ring)) : 0; for (const i of [0, 3]) { const L = m.legs[i]; L.ov = rear > .01 ? m.foot(L).lerp(m.at(L.s * .95, .25, 1.25), rear) : null; } s.mu(op, G.ring, s.beat); m.update(dt);
    const ps = { ...G.ps }; ps.hy += Math.sin(t * 7.854) * .008; r.pos.set(0, s.town.sink(0, G.z), G.z); r.yaw = PI; r.tilt.set(0, 0, 0, 1); const sp = t - G.spec; for (let i = 0; i < 7; i++) r.ch[i] = Math.max(clamp(G.pw / 100 * 7 - (6 - i)) * (.5 + .4 * s.beat), sp > 0 && sp < 1.2 ? 1 : 0); r.lift = G.pw >= 100 ? .5 : .15; r.pw = .7 + .3 * s.beat + (sp > 0 && sp < 1.2 ? .8 : 0); r.th = clamp(1 - (t - G.last) * 4) * .8; r.shout = sp > .3 && sp < 1.2 ? 1 : 0; r.scare = clamp(1 - (t - G.hurtT) * 1.5); r.cheer = 0; r.fly = [null, null]; r.update(dt, 40, ps); for (const u of r.unit) { u.bird.mesh.visible = true; u.bird.update(dt); } r.after(); s.keyL.position.copy(r.at('chest', V(0, .45, .9))); s.keyL.intensity = 1.6 + r.pw;
    G.ui.draw(G, dt);
  }
  resolve(A) {
    const G = this, s = G.s, g = G.t - G.guardT, p = s.beetle.horn(0).lerp(s.beetle.horn(1), .5); G.atk = null; G.next = Math.ceil((G.t + BEAT * [5, 6, 3, 5][G.nMove % 4]) / BEAT) * BEAT; s.dust(V(0, 0, .6), 18, 2.4, .6); s.smash(rnd(-1.9, 1.9), -1.2 + rnd(-.6, .6), .3, 'bug', 1);
    if (g < JUST) { G.open = G.t + 4.2; G.next = G.open + .4; G.pw = Math.min(100, G.pw + 26); G.stats.just++; G.act([.05, 'grap', {}, 'snap', -.1], [.30, 'grap', {}, 's', -.05], [.55, 'guard', {}, 's']); G.busy = G.t + .12; G.stop = .13; s.strike(p, 1.35, false); s.flash = .14; G.ui.say(G.TX('みごと！ よろいが開いた', 'Perfect! Armor open'), 1.3); G.snd('rb-clang1', .9, { rate: .8 }); G.snd('lock4', .6); s.snd.tone(G.now(), 86, .07, 1.6); G.bug([.14, BZ - .5, 1.1, -.35, .15, 'out'], [.6, BZ, .9, -.1, 0]); G.ui.hint(false); }
    else if (g < WIN || (G.held && g < 2.5)) { G.pw = Math.min(100, G.pw + 12); G.stop = .07; G.hp = Math.max(1, G.hp - A.k * .12); s.strike(p, 1, false); G.act([.05, 'block', { hz: -.12 }, 'snap', .25], [.35, 'guard', {}, 's']); G.snd('rb-clang2', .7); s.smash(rnd(.4, .9) * (Math.random() < .5 ? 1 : -1), RZ + .6, .28, 'hen', .6); G.open = G.t + 1.5; G.ui.pop(p, G.TX('ふせいだ', 'Blocked'), false); }
    else G.hurt(A.k);
  }
  // さわらないときの、にわとりの考え（拍ごと）
  think(b) { const G = this, A = G.atk; if (G.pw >= 100) return G.press('special', 'hen'); if (A) { const left = A.t - G.t; if (left < BEAT * 1.01) { G.gAt = A.t - (G.nMove % 3 ? .10 : .25); } return; } if (G.next - G.t < .5 && G.open < G.t) return; if (G.open > G.t || b % 2 === 0) G.press('punch', 'hen'); }
  end() { this.on = false; this.done = true; this.ui.show(false); this.s.beetle.ely = 0; this.s.resume(); }
  leave() { if (this.on) this.end(); }
  sync() { this.ui.draw(this, 0); }
  camera() { const t = this.t, s = this.s, k = S(0, 2.2, t), o = this.over ? S(this.over - 1.4, this.over, t) : 0, tall = s.tall, sw = Math.sin(t * .35) * .18, near = clamp(1 - (t - this.spec) / 1.4) * (t - this.spec > 0 ? 1 : 0); if (tall) return [V(lerp(1.9, 2.7, k) - near * .5, lerp(.5, 1.9, k) + .05 * Math.sin(t * .6), lerp(1.6, 4.3, k) + sw), V(-.05, .72 + near * .2, -.35 + o * .1), 56, null, .15, 1.0]; return [V(lerp(2.0, tall ? 5.0 : 4.6, k) - near * .8, lerp(.4, tall ? 1.55 : 1.25, k) + .05 * Math.sin(t * .6), -.25 + sw), V(0, tall ? .78 : .88 + near * .2, -.45 + o * .1), tall ? 50 : 42, null, .15, 1.0]; }
}
// 画面をさわって戦う: 左がわ＝まもる、右がわ＝なぐる
export const SIDE = (x, w) => x < w / 2 ? 'guard' : 'punch';
const rnd = (a, b) => a + Math.random() * (b - a), MUr = (s, v) => { s.rage = v; };
// 画面の上の札・ボタン。3D の中の点に、輪や字を合わせる
export class GameUI {
  constructor(el, cam, press, release) {
    this.el = el; this.cam = cam; const q = s => el.querySelector(s); Object.assign(this, { h: q('#hpA i'), e: q('#hpB i'), p: q('#pow i'), sp: q('#bS'), rg: q('.ring'), sy: q('.say'), cb: q('.combo'), hi: q('.tip'), pp: q('.pop') });
    for (const [id, k] of [['#bG', 'guard'], ['#bP', 'punch'], ['#bS', 'special']]) { const b = q(id); b.addEventListener('pointerdown', e => { e.preventDefault(); press(k); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, release); b.addEventListener('click', e => { if (e.detail === 0) press(k); }); }
  }
  show(v) { this.el.hidden = !v; document.body.classList.toggle('fight', v); if (v) { this.hint(false); this.sy.className = 'say'; this.cb.textContent = ''; } }
  say(s, L) { this.sy.textContent = s; this.sy.className = 'say'; void this.sy.offsetWidth; this.sy.style.setProperty('--l', L + 's'); this.sy.className = 'say on'; }
  hint(v) { this.hi.classList.toggle('on', v); }
  combo(n) { this.cb.innerHTML = `<b>${n}</b> ${document.documentElement.lang === 'en' ? 'hits' : 'れんだ'}`; this.cb.className = 'combo'; void this.cb.offsetWidth; this.cb.className = 'combo on'; }
  pop(p, s, g) { if (!s) return; this.put(this.pp, p); this.pp.textContent = s; this.pp.className = 'pop'; void this.pp.offsetWidth; this.pp.className = 'pop on' + (g ? ' g' : ''); }
  put(el, p) { const v = p.clone().project(this.cam); el.style.left = (v.x * .5 + .5) * 100 + '%'; el.style.top = (.5 - v.y * .5) * 100 + '%'; }
  tap(k) { const b = this.el.querySelector({ guard: '#bG', punch: '#bP', special: '#bS' }[k]); b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 110); }
  draw(g) { this.h.style.transform = `scaleX(${g.hp / 100})`; this.e.style.transform = `scaleX(${g.ehp / 100})`; this.p.style.transform = `scaleX(${g.pw / 100})`; this.sp.classList.toggle('on', g.pw >= 100); this.el.classList.toggle('auto', !!g.auto); this.el.classList.toggle('open', g.open > g.t); this.el.style.setProperty('--b', (g.s.beat || 0).toFixed(2)); const r = this.rg, k = g.ring || 0; r.style.opacity = k > 0 ? Math.min(1, k * 4) : 0; if (k > 0) { this.put(r, g.s.beetle.at(0, .15, 1.2)); r.style.setProperty('--k', (1 + 2.4 * (1 - k)).toFixed(3)); r.classList.toggle('now', (1 - k) * (g.atk ? g.atk.n * BEAT : 1) < .2); } }
}
