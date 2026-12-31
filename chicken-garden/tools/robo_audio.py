# 「あさをまもれ」の音: Stable Audio 3 で作った素材（audio-studio の outputs/）を、曲は 150BPM・1拍目が 0 秒に、効果音は当たる瞬間が 0 秒に来るようにそろえる
#   python tools/robo_audio.py [素材のフォルダ]（numpy と ffmpeg を使う）→ audio/bgm-robo*.ogg, audio/rb-*.ogg
import numpy as np, subprocess, sys, os
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'audio'); O = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/tools/audio-studio-mcp/outputs'); SR = 44100
def load(p): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).reshape(-1, 2).astype(np.float64)
src = lambda n: load(os.path.join(O, n + '.wav'))
def save(n, x, q=5): subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-map_metadata', '-1', '-c:a', 'libvorbis', '-q:a', str(q), os.path.join(D, n + '.ogg')], input=np.clip(x, -.99, .99).astype(np.float32).tobytes(), check=True); print(n, '%.2fs peak %.2f' % (len(x) / SR, abs(x).max()))
def fade(x, a, b): x = x.copy(); i, j = int(a * SR), int(b * SR); x[:i] *= np.linspace(0, 1, i)[:, None]; x[-j:] *= np.linspace(1, 0, j)[:, None] ** 1.5; return x
def peak(x, v=.9): return x * v / abs(x).max()
def sat(x, d): return np.tanh(x * d) / np.tanh(d)
# ---- 曲: [素材, 測った BPM, 1拍目の位置, 使いはじめ（そろえたあとの秒）, 長さ]
ref = load(os.path.join(D, 'bgm-boss.ogg')); RMS = np.sqrt((ref ** 2).mean())
for out, n, bpm, ph, a, L, flat in [('bgm-robo1', 'robo-combine_v2', 149.65, .029, 4.8, 28.8, .55), ('bgm-robo2', 'robo-battle_v4', 149.60, .008, 9.6, 35.2, .25), ('bgm-robo3', 'robo-dawn_v4', 149.65, .029, 0, 48.0, .3)]:
    x = src(n); r = 150 / bpm; t = np.arange(int((len(x) / r) - 2)) * r + ph * SR; t = t[t < len(x) - 2]; i = t.astype(int); f = (t - i)[:, None]; x = x[i] * (1 - f) + x[i + 1] * f # 速さをぴったりに
    x = x[int(a * SR):int((a + L) * SR)]; w = int(1.6 * SR); e = np.array([np.sqrt((x[k:k + w] ** 2).mean()) for k in range(0, len(x) - w // 2, w)]); g = (e.mean() / np.maximum(e, e.mean() * .3)) ** flat; x *= np.interp(np.arange(len(x)), np.arange(len(g)) * w + w / 2, g)[:, None]
    x = sat(x * RMS * 1.08 / np.sqrt((x ** 2).mean()), 1.05); save(out, fade(x, .002, .6))
# ---- 効果音: いちばん大きい山の 35% をこえる所を 0 秒に
def cut(n, L, v=.9, d=1.6, pre=.002, fo=.25):
    x = src(n); m = abs(x).max(1); h = SR // 400; e = np.sqrt((m[:len(m) // h * h].reshape(-1, h) ** 2).mean(1)); s = max(0, int(np.argmax(e > e.max() * .35)) * h - int(pre * SR)); x = x[s:s + int(L * SR)]; return fade(peak(sat(x / abs(x).max(), d), v), .001, min(fo, len(x) / SR * .6))
for out, n, L in [('rb-punch1', 'rb-punch_v3', 1.6), ('rb-punch2', 'rb-punch_v4', 1.6), ('rb-clang1', 'rb-clang_v1', 1.1), ('rb-clang2', 'rb-clang_v3', 1.1), ('rb-dock1', 'rb-dock_v3', 1.2), ('rb-dock2', 'rb-dock_v4', 1.2), ('rb-roar1', 'rb-roar_v3', 2.9), ('rb-roar2', 'rb-roar_v4', 2.6)]: save(out, cut(n, L), 4)
save('rb-blast', cut('rb-blast_v1', 6, .95, 2.2, fo=2.5), 4)
save('rb-buzz', fade(peak(src('rb-buzz_v1')[int(.2 * SR):int(5.6 * SR)], .8), .25, .4), 3)
c = src('rb-charge_v1')[:int(4.05 * SR)]; k = np.linspace(.12, 1, len(c))[:, None] ** 1.4; save('rb-charge', fade(peak(c * k, .85), .05, .02), 4) # 鳴り終わりが、縮んで静まる瞬間
# 一瞬の風切り: 山を 0.30 秒に
w = src('rb-whoosh_v2'); p = int(np.argmax(np.convolve(abs(w).max(1), np.ones(2000) / 2000, 'same'))); s = p - int(.30 * SR); w = np.vstack([np.zeros((max(0, -s), 2)), w[max(0, s):p + int(.45 * SR)]]); save('rb-whoosh', fade(peak(w, .85), .05, .25), 4)
# 熱線: 3本を重ねて、6.4 秒とぎれずに鳴らす
N = int(6.9 * SR); y = np.zeros((N, 2))
for n, a, at, L in [('rb-beam_v4', .17, 0, 2.6), ('rb-beam_v3', .25, .5, 3.3), ('rb-beam_v2', .5, 2.6, 2.9), ('rb-beam_v3', .4, 4.2, 2.7)]:
    q = src(n)[int(a * SR):int((a + L) * SR)]; q = q / np.sqrt((q ** 2).mean()); m = int(.5 * SR); q[-m:] *= np.linspace(1, 0, m)[:, None]; q[:m if at else 1] *= np.linspace(0, 1, m if at else 1)[:, None]; i = int(at * SR); q = q[:N - i]; y[i:i + len(q)] += q
save('rb-beam', fade(peak(sat(y * .3, 1.3), .92), .002, .35), 4)
e = src('rb-embers_v1')[int(.3 * SR):int(11.6 * SR)]; save('rb-embers', fade(peak(e, .7), .6, 1.5), 3)
# ---- 第3版の音: 郊外の夜・ボス登場・こわれる音・熱線の前後・バトルゲームの曲（25.6 秒 = 16 小節でつながる）
save('rb-braam', cut('rb-braam_v2', 4.2, .95, 1.6, fo=1.5), 4); save('rb-crush1', cut('rb-crush_v1', 1.5, .9, 1.8, fo=.4)); save('rb-crush2', cut('rb-crush_v3', 1.7, .9, 1.8, fo=.4)); save('rb-zap', cut('rb-zap_v1', 1.4, .85, 1.3, fo=.4)); save('rb-gust', cut('rb-gust_v1', 6.5, .9, 1.4, fo=2), 3)
q = src('rb-suck_v3'); m = np.convolve(abs(q).max(1), np.ones(900) / 900, 'same'); b = np.argmax(m); d = b + int(np.argmax(m[b:] < m[b] * .12)); save('rb-suck', fade(peak(q[max(0, d - int(1.9 * SR)):d], .9), .1, .015), 4); print('suck 秒', (d - max(0, d - int(1.9 * SR))) / SR)
q = src('rb-frogs_v2')[int(.3 * SR):int(12.0 * SR)]; n = int(1.5 * SR); w = np.linspace(0, 1, n)[:, None]; q[:n] = q[:n] * np.sqrt(w) + q[-n:] * np.sqrt(1 - w); save('rb-frogs', peak(q[:-n], .6), 3)
x = src('robo-game_v1'); r = 150 / 149.97; t = np.arange(int(len(x) / r - 2)) * r; i = t.astype(int); f = (t - i)[:, None]; x = x[i] * (1 - f) + x[i + 1] * f; ph = .368; lo = np.convolve(x.mean(1), np.ones(180) / 180, 'same'); en = [sum(np.sqrt((lo[int((ph + .4 * (b + 4 * k)) * SR):][:3500] ** 2).mean()) for k in range(8, 30)) for b in range(4)]; b0 = int(np.argmax(en)); print('小節の頭', en, b0)
a = int((ph + .4 * (b0 + 4 * 9) - .004) * SR); L = int(25.6 * SR); y = x[a:a + L].copy(); n = int(.05 * SR); w = np.linspace(0, 1, n)[:, None]; y[-n:] = y[-n:] * (1 - w) + x[a - n:a] * w; save('bgm-robo-game', sat(y * RMS * 1.02 / np.sqrt((y ** 2).mean()), 1.05))
# ---- 第4版の音: 苦戦の曲（16 秒 = 10 小節）・重い着地・装甲がちぎれる音
save('rb-slam', cut('rb-slam_v2', 4.6, .95, 1.7, fo=1.6), 4); save('rb-break1', cut('rb-break_v1', 1.8, .9, 1.7, fo=.5)); save('rb-break2', cut('rb-break_v2', 2.0, .9, 1.7, fo=.5))
x = src('robo-struggle_v4'); x = x[int(9.223 * SR):int(25.223 * SR)]; x *= np.interp(np.arange(len(x)) / SR, [0, 6, 11, 16], [.75, .8, 1, 1.25])[:, None]; save('bgm-robo-fall', fade(sat(x * RMS * 1.0 / np.sqrt((x ** 2).mean()), 1.05), .004, .35))
# ---- 磨き: 割れる芯・がれき・光線の高いところ・すれちがい・かぶとの2段・ための上がり・反撃の3小節
save('rb-crack', cut('rb-crack_v2', 1.4, .95, 1.8, fo=.4)); save('rb-debris', cut('rb-debris_v2', 3.6, .85, 1.5, fo=1.2), 4); save('rb-lock2', cut('rb-final-lock_v1', 2.2, .92, 1.4, fo=.8), 4)
x = src('rb-flyby_v1'); p = int(np.argmax(np.convolve(abs(x).max(1), np.ones(2000) / 2000, 'same'))); s = max(0, p - int(.34 * SR)); save('rb-flyby', fade(peak(sat(x[s:p + int(.75 * SR)] / abs(x).max(), 1.4), .9), .06, .35), 4)
x = src('rb-riser_v1'); m = np.convolve(abs(x).max(1), np.ones(900) / 900, 'same'); b = np.argmax(m); d = b + int(np.argmax(m[b:] < m[b] * .25)); save('rb-riser', fade(peak(x[:d], .85), .3, .03), 4)
N = int(5.6 * SR); y = np.zeros((N, 2))
for n, a, at, L in [('rb-beam-hi_v3', .1, 0, 2.8), ('rb-beam-hi_v1', .5, 0, 2.6), ('rb-beam-hi_v2', 1.0, 1.9, 2.6), ('rb-beam-hi_v3', .8, 3.2, 2.4), ('rb-beam-hi_v1', .8, 3.6, 2.0)]:
    q = src(n)[int(a * SR):int((a + L) * SR)]; q = q / np.sqrt((q ** 2).mean()); m = int(.5 * SR); q[-m:] *= np.linspace(1, 0, m)[:, None]; q[:m if at else 1] *= np.linspace(0, 1, m if at else 1)[:, None]; i = int(at * SR); q = q[:N - i]; y[i:i + len(q)] += q
F = np.fft.rfft(y, axis=0); f = np.fft.rfftfreq(len(y), 1 / SR); y = np.fft.irfft(F * (1 / (1 + (160 / np.maximum(f, 1)) ** 4))[:, None], len(y), axis=0); save('rb-beamhi', fade(peak(sat(y * .2, 1.0), .7), .002, .3), 5)
x = src('robo-rise_v4'); a = int((14.4 - .018 - .004) * SR); x = x[a:a + int(4.8 * SR)]; x = x * np.linspace(.85, 1.2, len(x))[:, None]; save('bgm-robo-rise', fade(sat(x * RMS * 1.08 / np.sqrt((x ** 2).mean()), 1.05), .004, .12))
