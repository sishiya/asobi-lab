# 「夜明け」第6版の音: 隊列の飛行（つづく風）・ひよこの集結の曲（長い版）・ひとつづきの熱線・ごくん（元は手元の Stable Audio。robo_audio5.py の続き）
#   <audio-studio の .venv の python> tools/robo_audio6.py → audio/bgm-robo-gather.ogg, rb-soar.ogg, rb-ray.ogg, rb-gulp.ogg
import os, re, numpy as np
H = os.path.dirname(os.path.abspath(__file__)); t = open(os.path.join(H, 'robo_audio5.py'), encoding='utf8').read(); __file__ = os.path.join(H, 'robo_audio5.py'); exec(t[:t.index("save('rb-step'")]) # 道具（load・save・fade・body…）だけ借りる
def beat(x): h = 256; m = band(x, 20, 9000).mean(1); e = np.sqrt((m[:len(m) // h * h].reshape(-1, h) ** 2).mean(1)); o = np.maximum(np.diff(e), 0); q = np.arange(len(o)) * h / SR; return max(((o * np.maximum(0, np.cos((q - p) / .4 * 2 * np.pi)) ** 24).sum(), p) for p in np.arange(0, .4, .005))[1]
db = lambda x: 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9)
def loop(x, L, m=.7): # つなぎ目のわからない、のばした音
    n, M = int(L * SR), int(m * SR); y = np.zeros((n + len(x), 2)); i = 0
    while i < n: q = x.copy(); q[-M:] *= np.cos(np.linspace(0, np.pi / 2, M))[:, None]; q[:M] *= (np.sin(np.linspace(0, np.pi / 2, M))[:, None] if i else 1); y[i:i + len(q)] += q; i += len(q) - M
    y = y[:n]; w = np.hanning(int(.36 * SR)); w /= w.sum(); k = int(.18 * SR); q = np.pad((y ** 2).mean(1), k, 'edge'); N2 = len(q) + len(w); e = np.fft.irfft(np.fft.rfft(q, N2) * np.fft.rfft(w, N2), N2)[2 * k:2 * k + n]; return y / np.sqrt(np.maximum(e, 1e-9))[:, None] # 大きさのむらをならす
rms = lambda x: x / np.sqrt((x ** 2).mean()); env = lambda n, a, b: np.interp(np.arange(n) / SR, a, b)[:, None]
save('rb-soar', fade(peak(src('rb-soar_v1')[int(1.0 * SR):int(5.6 * SR)], .7), .7, 1.2))
g = src('rb-gulp_v3')[int(.0 * SR):int(.46 * SR)]; save('rb-gulp', fade(peak(sat(body(g, .5), 1.4), .9), .004, .12))
# 曲: もとの 9.6 秒（6小節目）から 21.6 秒ぶん。大きくなる所（もとの 19.2 秒）が、ひよこの波がとどく 107.2 秒に合う
x = src('robo-gather-long_v3'); p = beat(x); s = 9.6 + (p if p < .2 else p - .4) - .006; print('拍', p); x = x[int(s * SR):int((s + 21.6) * SR)]; ref = load(os.path.join(D, 'bgm-boss.ogg')); R = np.sqrt((ref ** 2).mean())
x = rms(sat(body(x, .2), 1.0) * env(len(x), [0, 4, 9.4, 9.6, 17, 21.6], [1.5, 1.8, 2.3, .95, 1.05, 1.35])) * R * 1.0; save('bgm-robo-gather', fade(x, .02, .08)); print([round(db(x[int(a * SR):int((a + 1.6) * SR)]), 1) for a in np.arange(0, 21, 1.6)])
# 熱線: 9.6 秒、いちども切れない。1.6 秒・3.2 秒で、音が明るく太くなるだけ
N = 9.6; c = lambda n: rms(body(src(n)[int(.5 * SR):int(3.4 * SR)], 1.0)); lo = band(loop(c('rb-beam_v2'), N), 90, 12000); hi = loop(c('rb-beam-hi_v1'), N); bl = loop(rms(body(src('rb-bluebeam_v2')[int(.2 * SR):int(2.4 * SR)], .8)), N, .5); n = len(lo)
y = lo * env(n, [0, .08, 1.4, 2.0, 3.0, 3.7, 9.6], [.2, .75, .8, 1, 1, 1.15, 1.15]) + hi * env(n, [0, .3, 1.4, 2.0, 3.0, 3.7, 9.6], [0, .25, .3, .75, .8, 1.0, 1.1]) + bl * env(n, [0, 2.8, 3.8, 8, 9.6], [0, 0, .8, 1.1, 1.1])
y = fade(peak(sat(y * .3, 1.3), .92), .004, .9); save('rb-ray', y, 4); print([round(db(y[int(a * SR):int((a + .2) * SR)]), 1) for a in np.arange(0, 9.6, .4)])
