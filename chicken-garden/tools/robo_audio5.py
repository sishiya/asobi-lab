# 「夜明け」第5版の音: 足音・ボス登場・ひよこの大群・ため・青い熱線・盾・口（元は手元の Stable Audio。robo_audio.py の続き）
#   <audio-studio の .venv の python> tools/robo_audio5.py（numpy と ffmpeg）→ audio/bgm-robo-boss.ogg, bgm-robo-gather.ogg, rb-*.ogg
# 小さいスピーカーでも聞こえるように、低い音には必ず 150〜800Hz の成分をまぜる（はじめの登場音は 8 割が 150Hz 以下で、聞こえなかった）
import numpy as np, subprocess, sys, os
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'audio'); O = os.path.expanduser('~/tools/audio-studio-mcp/outputs'); SR = 44100
def load(p): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).reshape(-1, 2).astype(np.float64)
src = lambda n: load(os.path.join(O, n + '.wav'))
def save(n, x, q=4):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-map_metadata', '-1', '-c:a', 'libvorbis', '-q:a', str(q), os.path.join(D, n + '.ogg')], input=np.clip(x, -.99, .99).astype(np.float32).tobytes(), check=True)
    F = abs(np.fft.rfft(x.mean(1))) ** 2; f = np.fft.rfftfreq(len(x), 1 / SR); print(n, '%.2fs peak %.2f 150Hzより上 %.0f%%' % (len(x) / SR, abs(x).max(), 100 * F[f > 150].sum() / F.sum()))
def fade(x, a, b): x = x.copy(); i, j = int(a * SR), int(b * SR); x[:i] *= np.linspace(0, 1, i)[:, None]; x[-j:] *= np.linspace(1, 0, j)[:, None] ** 1.5; return x
def peak(x, v=.9): return x * v / abs(x).max()
def sat(x, d): return np.tanh(x * d) / np.tanh(d)
def band(x, lo, hi): F = np.fft.rfft(x, axis=0); f = np.maximum(np.fft.rfftfreq(len(x), 1 / SR), 1); g = 1 / np.sqrt((1 + (lo / f) ** 6) * (1 + (f / hi) ** 6)); return np.fft.irfft(F * g[:, None], len(x), axis=0)
def cut(x, L, v=.9, d=1.5, fo=.4, th=.35):
    m = abs(x).max(1); h = SR // 400; e = np.sqrt((m[:len(m) // h * h].reshape(-1, h) ** 2).mean(1)); s = max(0, int(np.argmax(e > e.max() * th)) * h - 90); x = x[s:s + int(L * SR)]; return fade(peak(sat(x / abs(x).max(), d), v), .001, fo)
def body(x, k, d=9): y = band(sat(x / abs(x).max(), d), 170, 1100); return x / abs(x).max() + k * y / abs(y).max() # 低い音から倍音を作って足す
save('rb-step', peak(sat(body(cut(src('rb-step_v1'), 3.4, fo=1.4), .75), 1.3), .95))
x = src('rb-rattle_v1'); save('rb-rattle', fade(peak(x[int(.69 * SR):int(1.3 * SR)], .8), .001, .2))
save('rb-bossroar', cut(src('rb-bossroar_v2'), 3.7, .95, 1.8, .9, .25)); save('rb-chicks', fade(peak(src('rb-chicks_v2')[int(.2 * SR):int(11.8 * SR)], .8), .6, 1.2), 3)
save('rb-shard1', cut(src('rb-shard_v1'), .8)); save('rb-shard2', cut(src('rb-shard_v3'), .8)); save('rb-jaw1', cut(src('rb-jaw_v1'), 1.3)); save('rb-jaw2', cut(src('rb-jaw_v3'), 1.3))
# 青い熱線: 5.2 秒とぎれずに
N = int(5.2 * SR); y = np.zeros((N, 2))
for n, at in [('rb-bluebeam_v2', 0), ('rb-bluebeam_v4', 0), ('rb-bluebeam_v3', 1.1), ('rb-bluebeam_v2', 2.2), ('rb-bluebeam_v4', 3.1)]:
    q = body(src(n)[int(.2 * SR):int(2.4 * SR)], .8); q = q / np.sqrt((q ** 2).mean()); m = int(.6 * SR); q[-m:] *= np.linspace(1, 0, m)[:, None]
    if at: q[:m] *= np.linspace(0, 1, m)[:, None]
    i = int(at * SR); q = q[:N - i]; y[i:i + len(q)] += q
save('rb-bluebeam', fade(peak(sat(y * .3, 1.3), .92), .002, .5))
# 曲: 拍の頭を探して、150BPM の目盛りにそろえる
ref = load(os.path.join(D, 'bgm-boss.ogg')); RMS = np.sqrt((ref ** 2).mean())
def beat(x):
    h = 256; m = band(x, 20, 9000).mean(1); e = np.sqrt((m[:len(m) // h * h].reshape(-1, h) ** 2).mean(1)); o = np.maximum(np.diff(e), 0); t = np.arange(len(o)) * h / SR; best = max(((o * np.maximum(0, np.cos((t - p) / .4 * 2 * np.pi)) ** 24).sum(), p) for p in np.arange(0, .4, .005)); p = best[1]
    ac = [o[np.abs((t - p - .4 * b) % 1.6) < .03].sum() for b in range(4)]; return p, int(np.argmax(ac)), [round(a, 2) for a in ac]
def tune(n, a, L, ramp, out, fo):
    x = src(n); p, b, ac = beat(x); s = p + .4 * b + a - .006; print(n, '拍', round(p, 3), b, ac); x = x[int(max(0, s) * SR):int((s + L) * SR)]; x = x * np.interp(np.arange(len(x)) / SR, *ramp)[:, None]; save(out, fade(sat(body(x, .25) * 1, 1.0) * RMS * 1.1 / np.sqrt((sat(body(x, .25), 1.0) ** 2).mean()) * .95, .004, fo))
tune('robo-boss-enter_v3', 0, 8.6, ([0, 9], [1, 1.05]), 'bgm-robo-boss', 1.2)
tune('robo-gather_v1', 4.8, 13.6, ([0, 5, 9, 13.6], [.62, .85, 1.05, 1.4]), 'bgm-robo-gather', .08)
