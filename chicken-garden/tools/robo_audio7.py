# 「夜明け」第7版の音: 遠くの巨大な足音を、土と空気ごしのくぐもった響きに（もとの rb-step は 250〜1000Hz の鳴りが、木の床を歩くように聞こえた）
#   <audio-studio の .venv の python> tools/robo_audio7.py → audio/rb-stomp.ogg
import os
H = os.path.dirname(os.path.abspath(__file__)); t = open(os.path.join(H, 'robo_audio5.py'), encoding='utf8').read(); __file__ = os.path.join(H, 'robo_audio5.py'); exec(t[:t.index("save('rb-step'")]) # 道具だけ借りる
x = cut(src('rb-step_v1'), 3.4, fo=1.6); n = len(x); q = np.arange(n) / SR
low = band(x, 24, 120); low /= abs(low).max(); mid = band(sat(low, 6), 170, 380); mid /= abs(mid).max() # 低い音から作った倍音だけを足す（小さいスピーカーでも聞こえるように）
rng = np.random.default_rng(7); air = band(rng.standard_normal((n, 2)), 40, 150); air *= (np.minimum(q / .05, 1) * np.exp(-q * 1.9))[:, None]; air /= abs(air).max() # あとに残る地鳴り
y = band(low * .75 + .62 * mid + .34 * air, 24, 420); y[:int(.012 * SR)] *= np.linspace(0, 1, int(.012 * SR))[:, None]; save('rb-stomp', fade(peak(sat(y / abs(y).max(), 1.3), .95), .004, 1.4))
