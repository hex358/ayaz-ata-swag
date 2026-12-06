// Shymbulak likeness shots (S1): real Zailiysky Alatau backdrop and the resort landmarks.
// node scripts/shots-s1.mjs [baseUrl] [prefix]   (default http://localhost:5194, writes docs/shots/s1-*.png)
// Each shot: story mode, the rider parked at s, a fixed camera relative to the rider, UI hidden, 1440x900.
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';

const BASE = process.argv[2] || 'http://localhost:5194';
const PREFIX = process.argv[3] || 's1';
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
mkdirSync('docs/shots', { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// cam / look are offsets from the parked rider in world metres (x right, y up, z = -s downhill)
const SHOTS = [
  { name: 'top', s: 40, night: 0.12, cam: [6, 14, 30], look: [-30, -60, -420] },
  { name: 'top-back', s: 40, night: 0.12, cam: [-4, 6, -22], look: [40, 40, 300] },
  { name: 'mid', s: 1440, night: 0.3, cam: [10, 12, 24], look: [-30, -30, -220] },
  { name: 'base', s: 3330, night: 0.5, cam: [8, 16, 30], look: [-10, -25, -200] },
  { name: 'gondola', s: 3600, night: 0.55, cam: [-30, 10, 20], look: [-20, -40, -300] },
  { name: 'medeu-night', s: 5560, night: 0.88, cam: [4, 22, 30], look: [0, -60, -400] },
  { name: 'ride', s: 900, night: 0.2, chase: true },
];

const browser = await puppeteer.launch({
  executablePath: CHROME, headless: true,
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required', '--window-size=1440,900'],
});
const errs = [];
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
for (const sh of SHOTS) {
  if (only && !only.includes(sh.name)) continue;
  const p = await browser.newPage();
  await p.setViewport({ width: 1440, height: 900 });
  p.on('pageerror', (e) => errs.push(sh.name + ': ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(sh.name + ': ' + m.text()); });
  await p.goto(`${BASE}/?mode=story&map=shymbulak&autostart=1&at=${sh.s}`, { waitUntil: 'load', timeout: 180000 });
  // wait for the ride to start (autostart), the real mountains to load and the world to stream around the rider
  await p.waitForFunction(() => { const a = window.__app; return a && a.state === 'play' && a.game.phase === 'ride' && a.game.world.alatau; }, { timeout: 120000, polling: 250 });
  await p.evaluate((sh) => {
    const a = window.__app, g = a.game;
    g.cfg = { ...g.cfg, night0: sh.night, night1: sh.night };
    g.timeLeft = 1e6; g.storyTime = 1e6;
    document.getElementById('ui').style.visibility = 'hidden';
    if (sh.chase) return;
    const P = g.player;
    P.reset(sh.s, 0); P.frozen = true; P.frozenDecel = 1e3;
    const V = P.pos.constructor;
    window.__shot = { cam: new V(...sh.cam).add(P.pos), look: new V(...sh.look).add(P.pos) };
    g.camRig.setCinematic(window.__shot.cam, window.__shot.look);
  }, sh);
  // let the world stream in (one chunk per frame) and the sky bake
  await sleep(sh.chase ? 3500 : 5000);
  if (!sh.chase) await p.evaluate((sh) => { const g = window.__app.game; g.player.reset(sh.s, 0); g.player.frozen = true; g.camRig.setCinematic(window.__shot.cam, window.__shot.look); g.camRig.snap(g.player); }, sh);
  await sleep(1200);
  const st = await p.evaluate(() => ({ fps: +window.__app.fps.toFixed(0), s: +window.__app.game.player.s.toFixed(0), q: window.__app.pipeline.quality }));
  await p.screenshot({ path: `docs/shots/${PREFIX}-${sh.name}.png` });
  console.log(sh.name, JSON.stringify(st));
  await p.close();
}
console.log('errors:', errs.slice(0, 6).join('\n') || 'none');
await browser.close();
