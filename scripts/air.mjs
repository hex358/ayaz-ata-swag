// Measure air time / height of every landing during a bot run.
import puppeteer from 'puppeteer-core';
const url = process.argv[2] || 'http://localhost:5173/?mode=story&autostart=1&bot=1';
const secs = +(process.argv[3] || 40);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
await p.goto(url);
await p.evaluate(() => { window.__lands = []; window.__crashes = []; });
const t0 = Date.now();
let last = null;
while ((Date.now() - t0) / 1000 < secs) {
  await new Promise((r) => setTimeout(r, 100));
  const r = await p.evaluate(() => { const P = window.__app?.game?.player; if (!P) return null; return { L: P.lastLanding, s: P.s, st: P.state, v: P.speed, why: P.lastCrashReason, x: P.pos.x - window.__app.game.track.cx(P.s) }; });
  if (r && r.L && r.L !== last && JSON.stringify(r.L) !== JSON.stringify(last)) { last = r.L; console.log(`s=${r.s.toFixed(0)} air=${r.L.airT.toFixed(2)}s h=${r.L.height.toFixed(1)}m spin=${r.L.spinDeg} flips=${r.L.flips} ok=${r.L.ok} clean=${r.L.clean} v=${r.v.toFixed(1)}`); }
  if (r && r.st === 'crash' && !p._c) { p._c = true; console.log(`CRASH at s=${r.s.toFixed(0)} u=${r.x.toFixed(1)} why=${r.why}`); } else if (r && r.st !== 'crash') p._c = false;
  if (await p.evaluate(() => window.__app?.state === 'result')) break;
}
// how the run ended: a story run needs ~7 min of wall time (the clock stops inside the houses)
const end = await p.evaluate(() => { const a = window.__app, g = a?.game; if (!g) return null; return { state: a.state, s: Math.round(g.player.s), delivered: g.delivered, of: g.level.houses.length, timeLeft: g.timeLeft === Infinity ? null : +g.timeLeft.toFixed(1), atFinish: g.timeAtFinish === undefined ? null : +g.timeAtFinish.toFixed(1), late: !!g.late }; });
console.log('END', JSON.stringify(end), `wall=${((Date.now() - t0) / 1000).toFixed(0)}s`);
await b.close();
