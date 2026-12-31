// ことば（ja／en）。はじめの決め方は index.html の頭の1行（あそびラボ・まなびラボ共通の localStorage「manabi-lang」）。
// HTML は <span lang="ja">…</span><span lang="en">…</span> の対（いまのことばでないほうを CSS で隠す）、属性は data-ja と data-en、js の文は TX(日本語, 英語)。
// 開きなおさずに切りかえる（用意ずみの短編と、庭のようすをそのまま残すため）
const root = document.documentElement, cb = [];
export const TX = (ja, en) => (root.lang === 'en' ? en : ja);
export const onLang = f => { cb.push(f); f(); };
export function setLang(l, keep = true) {
  root.lang = l; document.title = TX('にわとりの庭', 'Chicken Garden'); if (keep) try { localStorage.setItem('manabi-lang', l); } catch { }
  for (const e of document.querySelectorAll('[data-en]')) e.setAttribute('aria-label', TX(e.dataset.ja, e.dataset.en));
  for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', String(b.dataset.lang === l)); for (const f of cb) f();
}
for (const b of document.querySelectorAll('[data-lang]')) b.addEventListener('click', () => setLang(b.dataset.lang)); setLang(root.lang === 'en' ? 'en' : 'ja', false);
