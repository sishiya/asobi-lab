# 短編と庭の音の素材を切り出す。もとは audio-studio（Stable Audio 3、手元で生成）の出力 hen-*.wav
# 実行（ホームの tools から）: ~/tools/audio-studio-mcp/.venv/Scripts/python.exe chicken-garden/tools/audio.py
import subprocess, numpy as np, os, wave
O = os.path.expanduser('~/tools/audio-studio-mcp/outputs/hen-'); D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'audio'); SR = 44100
def load(n, ch=1): r = subprocess.run(['ffmpeg', '-v', 'error', '-i', O + n + '.wav', '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout; return np.frombuffer(r, np.float32).reshape(-1, ch).copy()
def lp(x, f): # やわらかい低域通過（耳ざわりな高音をおさえる）
    F = np.fft.rfft(x, axis=0); w = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(F / np.sqrt(1 + (w[:, None] / f) ** 4), len(x), axis=0).astype(np.float32)
def fade(x, a, b): n = len(x); a = max(1, int(a * SR)); b = int(b * SR); x[:a] *= np.linspace(0, 1, a)[:, None]; x[n - b:] *= (np.cos(np.linspace(0, np.pi, b)) * .5 + .5)[:, None]; return x
def env(x, h=44): m = np.abs(x).max(1); k = len(m) // h; return m[:k * h].reshape(k, h).max(1)
def onset(x, lo=0, hi=9e9): e = env(x); j = np.arange(len(e)); d = np.array([e[i:i + 8].max() - (e[max(0, i - 25):i].mean() if i else 0) for i in j]); d[(j * 44 / SR < lo) | (j * 44 / SR > hi)] = -1; return max(0, int(d.argmax()) * 44 - 60)
def attack(x, a, b): # a〜b 秒のいちばん大きい打点の、立ち上がり（はまる瞬間に、いちばん大きい音が来るように）
    q = x[int(a * SR):int(b * SR)]; e = np.sqrt(np.convolve((q ** 2).mean(1), np.ones(176) / 176, 'same')); k = int(e.argmax())
    while k > 0 and e[k] > .22 * e.max(): k -= 1
    return int(a * SR) + k
def out(n, x, peak, br=0):
    x = x * (peak / np.abs(x).max()); p = os.path.join(D, n); b = (np.clip(x, -1, 1) * 32767).astype('<i2').tobytes()
    if br: subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', str(x.shape[1]), '-i', '-', '-map_metadata', '-1', '-c:a', 'libvorbis', '-b:a', f'{br}k', p + '.ogg'], input=b, check=True)
    else:
        with wave.open(p + '.wav', 'wb') as w: w.setnchannels(x.shape[1]); w.setsampwidth(2); w.setframerate(SR); w.writeframes(b)
    print(n, f'{len(x) / SR:.2f}s')
def cut(n, a, b, fi=.002, fo=.08, f=9000, ch=1): return fade(lp(load(n, ch)[int(a * SR):int(b * SR)], f), fi, fo)
def swell(x, a, b): # 最後の一打の余韻を、とぎれさせずに b 秒の爆発まで押しあげる。余韻の和音を細かく重ねてのばし（同じ調のまま）、一打を逆に回した音を足す
    i, j = int(a * SR), int(b * SR); n = j - i; g = int(.18 * SR); w = np.hanning(g)[:, None]; r = np.random.default_rng(7); q = np.zeros((n + 2 * g, 2), np.float32); s = x[i + int(.06 * SR):i + int(.34 * SR)]
    for k in range(-g // 2, n + g // 2, g // 6): o = int(r.integers(0, len(s) - g)); e = s[o:o + g]; q[k + g // 2:k + g // 2 + g] += e * w / max(.02, np.sqrt((e ** 2).mean())) * .05
    q = q[g // 2:g // 2 + n]; q *= np.sqrt((x[i - SR:i] ** 2).mean()) / np.sqrt((q ** 2).mean()); t = np.linspace(0, 1, n)[:, None]; m = np.minimum(1, t / .15); y = x.copy(); y[i:j] += q * m * (.62 + .75 * t ** 1.6) + x[i:j][::-1] * .8 * t ** 1.5; y[j:] *= np.exp(-np.arange(len(y) - j) / SR * 9)[:, None]; return y
def under(x): # 惑星の曲は静かな立ち上がりから始める（曲の途中をつながずに、最後の一打を太陽に飛びこむ瞬間に合わせるため）。頭がうすくならないよう、前の曲のつづき（11秒から）を下に重ねて、4.2秒で引きつぐ
    r = subprocess.run(['ffmpeg', '-v', 'error', '-ss', '11', '-t', '4.4', '-i', os.path.join(D, 'bgm-cosmos.ogg'), '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout; c = np.frombuffer(r, np.float32).reshape(-1, 2); n = int(4.2 * SR); t = np.arange(n)[:, None] / SR; y = x.copy(); y[:n] += c[:n] * (1 - np.exp(-t / .18)) * np.cos(np.clip((t - 1.8) / 2.4, 0, 1) * np.pi / 2); return y
import sys
if __name__ == '__main__':
    BG = sys.argv[1:] # 名前を書くと、その曲だけ作る
    if not BG:
        for i, v in enumerate([1, 2, 3, 4]): x = load(f'lock_v{v}'); o = onset(x, .5, 1.3) / SR; o = attack(x, o, o + .35) / SR if v in (2, 3) else o; print('lock', v, round(o, 3)); out(f'lock{i + 1}', cut(f'lock_v{v}', o, min(2, o + .8), .0015, .45, 6500), .9)
        for i, v in enumerate([1, 3]): x = load(f'latch_v{v}'); o = onset(x) / SR; out(f'latch{i + 1}', cut(f'latch_v{v}', o, o + .3, .001, .2, 5200), .8)
        out('servo1', cut('servo_v1', .25, .79, .12, .03, 4200), .7); out('servo2', cut('servo_v3', .85, 1.45, .15, .03, 4200), .7) # 終わりが、はまる瞬間
        out('charge', cut('charge_v1', 0, 4, .4, .02, 6000, 2), .8, 128); out('ignite', cut('ignite_v1', .13, 8, .004, 2.5, 5000, 2), .9, 128)
        for i, v in enumerate([2, 3, 1]): x = load(f'blast_v{v}'); o = onset(x, 0, .3) / SR; out(f'blast{i + 1}', cut(f'blast_v{v}', o, o + 1.5, .0015, .9, 5200), .9, 96)
        out('moon', cut('moon_v1', 0, 9, .002, 3.5, 7000, 2), .95, 128)
        out('crow1', cut('crow_v4', .06, 2.42, .01, .1, 9000), .85, 96); out('crow2', cut('crow_v3', .04, 2.25, .01, .1, 9000), .85, 96); out('crow3', cut('crow_v1', .03, 2.0, .01, .1, 9000), .85, 96)
        x = load('cluck_v1'); k = 0
        for n, ts in [('cluck_v1', [.08, .42, .72, .99, 3.91, 4.44]), ('cluck_v4', [.42, .73, 1.30]), ('cluck_v3', [.40])]:
            for t in ts: k += 1; L = .5 if n == 'cluck_v3' else .13; out(f'cluck{k}', cut(n, t - .03, t + L, .008, .04, 9000), .8)
        out('cackle1', cut('cackle_v2', 1.95, 3.15, .01, .1, 9000), .85, 96); out('cackle2', cut('cackle_v1', 1.7, 3.0, .01, .1, 9000), .85, 96)
    # 曲: 場面ごとに別の曲。頭の拍を 0 にそろえ、大きさ（RMS）もそろえる。[もと, 名前, はじめ, 長さ, ねらう大きさ]
    for n, s, a, L, v in [('flight_v2', 'flight', 0, 50, .17), ('sea_v1', 'sea', 4.022, 11, .16), ('wave2_v2', 'wave', 12.785, 31, .165), ('boss_v1', 'boss', 9.611, 59, .165), ('launch_v2', 'launch', .013, 15, .17), ('cosmos_v1', 'cosmos', 0, 19, .13), ('planets_v1', 'planets', .53, 36, .15), ('phoenix_v1', 'phoenix', 32.91, 27, .19), ('elegy_v2', 'elegy', .013, 17, .10)]:
        if BG and s not in BG: continue
        x = lp(load('bgm-' + n, 2)[int(a * SR):int((a + L) * SR)], 14000); x = swell(x, 29.52, 30.5) if s == 'planets' else x; x = fade(x, .01, .25); g = v / np.sqrt((x ** 2).mean()); x = np.tanh(x * g * 1.1) / 1.1; x = under(x) if s == 'planets' else x; print('  RMS', round(float(np.sqrt((x ** 2).mean())), 3)); out('bgm-' + s, x, float(np.abs(x).max()), 128)
