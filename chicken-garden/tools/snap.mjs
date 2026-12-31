// 時計を止めて撮る: node chicken-garden/tools/snap.mjs 名前 [--t=morning] [--size=1280x720] [--q=high] [--js="..."] → _dev/shots/hen/<名前>.png
import { serve, launch, safeContext, ROOT } from '../../tools/playwright/lib.mjs';
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
const { chromium } = createRequire(path.join(ROOT, 'tools/playwright/x.js'))('playwright');
const a = process.argv.slice(2), opt = (k, d) => (a.find(x => x.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d; const [w, h] = opt('size', '1280x720').split('x').map(Number);
const sv = await serve(), br = await chromium.launch({ channel: opt('ch', undefined), args: ['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
try { const cx = await safeContext(br, sv.origin, { width: w, height: h }), p = await cx.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => { if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 1500)); });
  await p.goto(`${sv.origin}/chicken-garden/?still&q=${opt('q', 'high')}&t=${opt('t', 'morning')}${opt('qs', '')}`); await p.waitForFunction('window.__demo', null, { timeout: 90000 }); if (!a.includes('--ui')) await p.addStyleTag({ content: '#go,#hold,#skip,#snd2,body::before,body::after,#load,#bar,#hint,#title,#veil{display:none!important}#c{transition:none!important;opacity:1!important}' }); else await p.waitForTimeout(2600);
  const dir = path.join(ROOT, '_dev/shots/hen'); fs.mkdirSync(dir, { recursive: true }); const shots = opt('js', '').split('@@'); let i = 0;
  for (const s of shots) { const r = await p.evaluate(async js => { const D = window.__demo; const f = new (async () => {}).constructor('D', js); const r = await f(D); D.draw(.016); D.draw(.016); return r; }, s || ''); if (r !== undefined && r !== null) console.log(JSON.stringify(r)); await p.screenshot({ path: path.join(dir, `${a[0]}${shots.length > 1 ? '-' + i++ : ''}.png`) }); }
  console.log(await p.evaluate(() => { const g = __demo.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return [g.getParameter(e.UNMASKED_RENDERER_WEBGL), JSON.stringify(__demo.renderer.info.render), __demo.flock.tris.join()].join(' | '); }));
} finally { await br.close(); sv.close(); }
