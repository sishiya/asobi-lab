# 「夜明け」第8版の音: 姿の見えるボスの足音。遠くの rb-stomp（くぐもった）とおなじ重さで、路面のくだける音がはっきり聞こえる
# いちばん強い瞬間を、どの音もファイルの頭（＝足が着いた瞬間）にそろえる。あとはへっていくだけ（おくれてふくらむと、足とずれて聞こえる）
# 250〜900Hz の「鳴り」は木の床に聞こえるので、のこさない。中ほどの厚みは、音の高さのない雑音でうめる
#   <audio-studio の .venv の python> tools/robo_audio8.py → audio/rb-tread.ogg
import os
H = os.path.dirname(os.path.abspath(__file__)); t = open(os.path.join(H, 'robo_audio5.py'), encoding='utf8').read(); __file__ = os.path.join(H, 'robo_audio5.py'); exec(t[:t.index("save('rb-step'")]) # 道具だけ借りる
N = int(2.4 * SR); q = np.arange(N) / SR; rng = np.random.default_rng(8); L8 = lambda n: load(os.path.join(D, n + '.ogg')); hop = 220
def level(x): m = x[:len(x) // hop * hop].reshape(-1, hop, 2); return np.sqrt((m ** 2).mean((1, 2)))
def head(x, pre=.004): i = max(0, int(level(x).argmax() * hop - pre * SR)); y = np.zeros((N, 2)); z = x[i:i + N]; y[:len(z)] = z; return y # いちばん強い所を頭に
def shape(x, d, a=.001): # 自分の大きさの波をならしてから、決めた速さでへらす（途中でふくらまない）
    e = np.interp(np.arange(N), np.arange(N // hop) * hop, np.convolve(np.pad(level(x), 3, 'edge'), np.ones(7) / 7, 'valid')); g = np.minimum(1 / np.maximum(e, e.max() * .12), 6 / e.max()); return x * (g * np.minimum(q / a, 1) * d(q))[:, None]
ex = lambda *k: (lambda t: sum(w * np.exp(-t * d) for w, d in k)); nz = lambda lo, hi: band(rng.standard_normal((N, 2)), lo, hi); rms = lambda x: x / np.sqrt((x[:int(.12 * SR)] ** 2).mean())
f = 36 + 70 * np.exp(-q * 18); boom = np.sin(2 * np.pi * np.cumsum(f) / SR)[:, None] * (np.minimum(q / .002, 1) * np.exp(-q * 4.5))[:, None] * np.ones((1, 2)) # 落ちこむ低い音
low = shape(head(band(src('rb-step_v1'), 40, 190)), ex((1, 3.0)), .002) # 体の重さ。あとにのこる
body = shape(nz(120, 520), ex((1, 13), (.18, 4)), .0015) # 当たった厚み
crk = shape(head(band(L8('rb-crush1'), 700, 9000)), ex((1, 10), (.30, 3.2))); crk2 = shape(head(band(L8('rb-crush2'), 900, 9000)), ex((1, 12), (.22, 3.0))) # 路面がくだける
deb = shape(head(band(L8('rb-debris'), 900, 7000)), ex((1, 4.2)), .03) # あとのがれき
y = 1.0 * rms(boom) + .95 * rms(low) + .55 * rms(body) + .42 * rms(crk) + .26 * rms(crk2) + .10 * rms(deb); y = sat(y / abs(y).max(), 3.0); save('rb-tread', fade(peak(y, .95), .0004, .9))
db = lambda v: np.round(20 * np.log10(v + 1e-9), 1)
for n in ['rb-stomp', 'rb-tread']:
    x = L8(n); print(n, *(f'{k}:' + str([float(db(level(band(x, lo, hi))[i * 10:i * 10 + 10].max())) for i in range(16)]) for k, lo, hi in [('全', 20, 16000), ('高', 700, 12000)]), sep='\n  ')
