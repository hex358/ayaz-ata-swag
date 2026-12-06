// Headless FPS of the Shymbulak story ride with the bot (S1 acceptance: >= 55).
// node scripts/fps-s1.mjs [baseUrl] [seconds]   -> average FPS per 2 s window, and with the real mountains hidden
import puppeteer from 'puppeteer-core';
const BASE = process.argv[2] || 'http://localhost:5194';
const SECS = +(process.argv[3] || 24);
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required', '--window-size=1280,720'] });
async function run(hide) {
  const p = await browser.newPage();
  await p.setViewport({ width: 1280, height: 720 });
  await p.goto(`${BASE}/?mode=story&map=shymbulak&autostart=1&bot=1`, { waitUntil: 'load', timeout: 180000 });
  await sleep(2500);
  // count frames in the page: requestAnimationFrame ticks over each window
  const out = [];
  for (let t = 0; t < SECS; t += 2) {
    const r = await p.evaluate((hide) => new Promise((res) => {
      const w = window.__app.game.world;
      if (w.alatau) w.alatau.group.visible = !hide;
      let n = 0; const t0 = performance.now();
      const tick = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(tick); else res({ fps: n / ((performance.now() - t0) / 1000), s: window.__app.game.player.s, q: window.__app.pipeline.quality, live: !!w.alatau }); };
      requestAnimationFrame(tick);
    }), hide);
    out.push(r);
  }
  await p.close();
  const avg = out.reduce((a, r) => a + r.fps, 0) / out.length, min = Math.min(...out.map((r) => r.fps));
  console.log(`${hide ? 'mountains hidden ' : 'real mountains   '} avg ${avg.toFixed(1)} min ${min.toFixed(1)} fps; s ${out[0].s.toFixed(0)} -> ${out[out.length - 1].s.toFixed(0)}; quality ${out.map((r) => r.q.toFixed(2)).join(' ')}; live ${out[0].live}`);
}
await run(false);
if (process.env.COMPARE) await run(true);
await browser.close();
