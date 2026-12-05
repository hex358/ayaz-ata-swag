// Look-check screenshots at 1440x900: title, a ride on each map, a house interior, the Medeu finish.
// node scripts/look.mjs [baseUrl] [outDir]   (default http://localhost:5188/ -> docs/shots/look-*.png)
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';

const [base = 'http://localhost:5188/', out = 'docs/shots'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required', '--window-size=1440,900'],
});
const shots = [
  { name: 'boot', q: '?lang=kk', boot: true },
  { name: 'title', q: '?lang=ru', wait: 5000 },
  { name: 'ride-shymbulak', q: '?mode=story&map=shymbulak&lang=ru&autostart=1&bot=1', wait: 11000 },
  { name: 'ride-burabay', q: '?mode=story&map=burabay&lang=ru&autostart=1&bot=1', wait: 11000 },
  { name: 'ride-karaganda', q: '?mode=story&map=karaganda&lang=ru&autostart=1&bot=1', wait: 11000 },
  // the bot taps through dialogue: hand the house back to the clock-driven lines so the room stays on screen
  { name: 'house', q: '?mode=story&map=shymbulak&lang=ru&autostart=1&bot=1&debug=house', until: (s) => s.state === 'interior', then: () => { window.__app.input.bot = null; }, after: 1800, max: 40000 },
  { name: 'finish', q: '?mode=story&map=shymbulak&lang=ru&autostart=1&bot=1&debug=finish,puppy,night', until: (s) => s.phase === 'finish' || s.phase === 'done', after: 2500, max: 40000 },
];
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
for (const sh of shots) {
  if (only && !only.includes(sh.name)) continue;
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', (e) => errs.push(String(e.message || e)));
  await page.goto(base + sh.q, { waitUntil: sh.boot ? 'domcontentloaded' : 'load' });
  if (sh.boot) {
    // the storytelling loader: shoot as soon as its first line is in
    for (let i = 0; i < 200; i++) { if (await page.evaluate(() => !!document.getElementById('boot-line')?.textContent)) break; await sleep(20); }
    await sleep(120);
    await page.screenshot({ path: `${out}/look-${sh.name}.png` });
    console.log(sh.name.padEnd(16), await page.evaluate(() => document.getElementById('boot-line')?.textContent || 'gone'));
    await page.close();
    continue;
  }
  const st = () => page.evaluate(() => { const a = window.__app; if (!a) return {}; return { state: a.state, phase: a.game.phase, fps: Math.round(a.fps), q: +a.pipeline.quality.toFixed(2), tier: a.pipeline.tier }; });
  if (sh.until) {
    const t0 = Date.now();
    while (Date.now() - t0 < sh.max) { const s = await st(); if (sh.until(s)) break; await sleep(150); }
    if (sh.then) await page.evaluate(sh.then);
    await sleep(sh.after);
  } else await sleep(sh.wait);
  const s = await st();
  await page.screenshot({ path: `${out}/look-${sh.name}.png` });
  console.log(sh.name.padEnd(16), JSON.stringify(s), errs.length ? 'ERR ' + errs.slice(0, 2).join(' | ') : '');
  await page.close();
}
await browser.close();
