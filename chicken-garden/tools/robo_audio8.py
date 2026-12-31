# 「夜明け」第8版の音: 姿の見えるボスの足音。遠くの rb-stomp（くぐもった）とくらべて、当たる音・路面のくだける音・あとのがれきがはっきり聞こえる
# 250〜900Hz の「鳴り」は木の床に聞こえるので、のこさない。中ほどの厚みは、音の高さのない雑音でうめる
#   <audio-studio の .venv の python> tools/robo_audio8.py → audio/rb-tread.ogg
import os
H = os.path.dirname(os.path.abspath(__file__)); t = open(os.path.join(H, 'robo_audio5.py'), encoding='utf8').read(); __file__ = os.path.join(H, 'robo_audio5.py'); exec(t[:t.index("save('rb-step'")]) # 道具だけ借りる
N = int(2.2 * SR); q = np.arange(N) / SR; rng = np.random.default_rng(8); L8 = lambda n: load(os.path.join(D, n + '.ogg'))
def fit(x, at=0): y = np.zeros((N, 2)); i = int(at * SR); m = min(len(x), N - i); y[i:i + m] = x[:m]; return y
one = lambda x: x / abs(x).max(); env = lambda d, a=.0015: (np.minimum(q / a, 1) * np.exp(-q * d))[:, None]; nz = lambda lo, hi: one(band(rng.standard_normal((N, 2)), lo, hi))
f = 34 + 62 * np.exp(-q * 16); boom = np.sin(2 * np.pi * np.cumsum(f) / SR)[:, None] * env(5.5, .003) * np.ones((1, 2)) # 落ちこむ低い音
low = one(fit(band(src('rb-step_v1')[:N], 30, 140))) * env(2.2, .004)
body = nz(130, 700) * env(17) # 当たった瞬間の厚み（鳴らない）
crk = one(fit(band(L8('rb-crush1'), 1100, 9000))) * env(6); hit = nz(1500, 8000) * env(48, .0006); deb = one(fit(band(L8('rb-debris'), 900, 8000), .09)) * env(2.6)
rms = lambda x: x / np.sqrt((x[:int(.25 * SR)] ** 2).mean()) # 頭の 0.25 秒の強さをそろえてから混ぜる
save('rb-tread', fade(peak(sat(one(1.0 * rms(boom) + .4 * rms(low) + .80 * rms(body) + .62 * rms(crk) + .42 * rms(hit) + .30 * rms(deb)), 1.9), .95), .0005, .7))
F = lambda n: (lambda x: [round(100 * v, 1) for v in (lambda P, fr: [P[(fr >= a) & (fr < b)].sum() / P.sum() for a, b in [(0, 150), (150, 1000), (1000, 12000)]])(abs(np.fft.rfft(x.mean(1))) ** 2, np.fft.rfftfreq(len(x), 1 / SR))])(L8(n))
print('低・中・高の割合%', {n: F(n) for n in ['rb-stomp', 'rb-step', 'rb-tread']})
