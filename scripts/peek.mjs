// Dev helper: open a URL headless, take timed screenshots, print game state.
// node scripts/peek.mjs "<url>" <seconds> <shotEvery> [prefix] [WxH]
import puppeteer from 'puppeteer-core';
const [url, secs = '10', every = '5', prefix = 'peek', size = '1280x720'] = process.argv.slice(2);
const [W, H] = size.split('x').map(Number);
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal', `--window-size=${W},${H}`] });
const page = await browser.newPage();
await page.setViewport({ width: W, height: H });
const errs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
await page.goto(url, { waitUntil: 'load' });
const t0 = Date.now();
let n = 0;
while ((Date.now() - t0) / 1000 < +secs) {
  await new Promise((r) => setTimeout(r, +every * 1000));
  const st = await page.evaluate(() => { const a = window.__app; if (!a) return null; const g = a.game, P = g.player; return { st: a.state, ph: g.phase, s: +P.s.toFixed(0), v: +P.speed.toFixed(1), pst: P.state, score: g.score, del: g.delivered, tang: g.tangerines, fps: +a.fps.toFixed(0), tl: +g.timeLeft.toFixed(0), q: +a.pipeline.quality.toFixed(2), tier: a.pipeline.tier }; });
  console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', JSON.stringify(st));
  await page.screenshot({ path: `docs/shots/${prefix}-${n++}.png` });
}
console.log('errors:', errs.slice(0, 8).join('\n') || 'none');
await browser.close();
