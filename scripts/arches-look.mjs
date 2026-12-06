// Dev helper for the arches (L60): open a URL headless at 1440x900, take timed screenshots into
// docs/shots/, print the arch / level state.
// node scripts/arches-look.mjs "<url>" <seconds> <shotEvery> [prefix] [WxH]
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
const [url, secs = '10', every = '5', prefix = 'arch', size = '1440x900'] = process.argv.slice(2);
const [W, H] = size.split('x').map(Number);
mkdirSync('docs/shots', { recursive: true });
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal', `--window-size=${W},${H}`] });
const page = await browser.newPage();
await page.setViewport({ width: W, height: H });
const errs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
await page.goto(url, { waitUntil: 'load' });
// optional: LOOK_JS="<code>" runs in the page after LOOK_AT seconds (camera poses for close-ups)
if (process.env.LOOK_JS) { await new Promise((r) => setTimeout(r, +(process.env.LOOK_AT || 3) * 1000)); console.log('js:', JSON.stringify(await page.evaluate(process.env.LOOK_JS))); }
const t0 = Date.now();
let n = 0;
while ((Date.now() - t0) / 1000 < +secs) {
  await new Promise((r) => setTimeout(r, +every * 1000));
  const st = await page.evaluate(() => {
    const a = window.__app; if (!a) return null;
    const g = a.game, P = g.player, A = g.arches;
    return { st: a.state, ph: g.phase, s: +P.s.toFixed(0), v: +P.speed.toFixed(1), pst: P.state, del: g.delivered, fps: +a.fps.toFixed(0), next: A.next, passed: A.passed, missed: A.missed, N: A.N, run: g.run ? { lvl: g.run.level, retries: g.run.retries, t: +g.run.totalT.toFixed(1) } : null };
  });
  console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', JSON.stringify(st));
  await page.screenshot({ path: `docs/shots/${prefix}-${n++}.png` });
}
const miss = await page.evaluate(() => window.__app && window.__app.game.arches.levels.filter((L) => L.state === 2).map((L) => L.n + '@' + Math.round(L.s) + (L.why ? ' ' + JSON.stringify(L.why) : '')));
console.log('missed levels:', JSON.stringify(miss));
const flog = await page.evaluate(() => (window.__log || []).join('\n'));
if (flog) (await import('node:fs')).writeFileSync(`docs/shots/${prefix}-log.txt`, flog);
console.log('errors:', errs.slice(0, 8).join('\n') || 'none');
await browser.close();
