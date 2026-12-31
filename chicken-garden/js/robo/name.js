// 大写しの名前（ボスと、合体したロボ）。どんと出て、さいごは赤い線が右へ走りぬけ、字を連れて消える。時刻だけで動く（止めれば止まる）
import { clamp } from '../util.js';
const HOLD = 1.22, END = 1.60, ease = x => x * x * (3 - 2 * x);
export function makeName({ id = 'bname', ja = ['ヨルグライ', '夜を喰らう甲虫'], en = ['YORUGURAI', 'The beetle that devours the night'] } = {}) {
  const el = document.createElement('div'), pair = i => `<span lang="ja">${ja[i]}</span><span lang="en">${en[i]}</span>`; el.id = id; el.className = 'nm'; el.hidden = true; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<div class="tx"><b>${pair(0)}</b><i>${pair(1)}</i></div><u></u>`; document.body.append(el); const tx = el.firstChild, bar = el.lastChild; let last = null;
  return t => {
    const on = t >= 0 && t < END; if (on !== last) { el.hidden = !on; last = on; } if (!on) return;
    const k = clamp(t / .09), hit = t > .09 ? Math.exp(-(t - .09) * 13) : 0, out = ease(clamp((t - HOLD) / .24)), tail = ease(clamp((t - HOLD - .08) / .26)), slip = out * out * 5;
    tx.style.opacity = clamp(t / .03); tx.style.transform = `translate(${hit * Math.sin(t * 95) * 14 + slip * innerWidth * .01}px,${hit * Math.sin(t * 121 + 1) * 11}px) scale(${1 + 1.9 * (1 - k) ** 2 + .015 * t})`;
    tx.style.clipPath = t < HOLD ? 'none' : `polygon(${out * 118 - 6}% -30%,130% -30%,130% 130%,${out * 118 - 14}% 130%)`; // 左から、ななめにぬぐわれる
    const a = tail, b = 1 - (1 - clamp((t - .06) / .16)) ** 3; bar.style.clipPath = `inset(-2px ${(1 - b) * 100}% -2px ${a * 100}%)`; bar.style.transform = `translateX(${slip * 1.6}vw) scaleY(${1 + 1.6 * Math.sin(Math.PI * clamp((t - HOLD) / .34))})`;
  };
}
