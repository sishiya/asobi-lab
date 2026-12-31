// 開始ボタンを押してから話が始まるまでに、鳴ってしまう音がないかを確かめる: node chicken-garden/tools/start-noise.mjs [t-robo|t-go]
import { serve, safeContext, ROOT } from '../../tools/playwright/lib.mjs';
import { createRequire } from 'node:module'; import path from 'node:path';
const { chromium } = createRequire(path.join(ROOT, 'tools/playwright/x.js'))('playwright'), id = process.argv[2] || 't-robo';
const sv = await serve(), br = await chromium.launch({ args: ['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const cx = await safeContext(br, sv.origin, { width: 1280, height: 720 }), p = await cx.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); await p.goto(`${sv.origin}/chicken-garden/index.html`); await p.waitForSelector('body.ready', { timeout: 120000 }); await p.waitForTimeout(1500);
  await p.evaluate(() => { const s = __demo.snd, C = window.__calls = {}, P = window.__pk = []; for (const k of ['play', 'thump', 'hiss', 'tone', 'lock', 'heart', 'voice', 'track']) { const f = s[k]; if (!f) continue; s[k] = function (...a) { if (s.isOn && s.x?.state === 'running' && !(k === 'track' && !a[0])) { const o = __demo.robo?.on && !__demo.robo.busy || __demo.saga?.on; if (!o) { const n = k + (k === 'play' ? ':' + a[0] : ''); C[n] = (C[n] || 0) + 1; } } return f.apply(this, a); }; }
    const t = setInterval(() => { if (!s.x) return; if (!window.__an) { const a = window.__an = s.x.createAnalyser(); a.fftSize = 2048; s.main.connect(a); } const b = new Float32Array(2048); __an.getFloatTimeDomainData(b); let m = 0; for (const v of b) m = Math.max(m, Math.abs(v)); const wait = document.body.classList.contains('waiting') || document.body.classList.contains('leaving'); if (wait) P.push(+m.toFixed(3)); }, 40); });
  await p.click('#' + id); await p.waitForFunction(id => id === 't-go' ? !document.body.classList.contains('leaving') && document.body.classList.contains('saga') : __demo.robo?.on && !__demo.robo.busy && !document.body.classList.contains('leaving'), id, { timeout: 120000 });
  console.log(id, JSON.stringify(await p.evaluate(() => { const C = window.__calls, n = Object.values(C).reduce((a, b) => a + b, 0); return { calls: n, top: Object.entries(C).sort((a, b) => b[1] - a[1]).slice(0, 14), peak: Math.max(0, ...__pk), n: __pk.length, loud: __pk.filter(v => v > .02).length }; })));
} finally { await br.close(); sv.close(); }
