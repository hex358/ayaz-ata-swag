// Headless smoke test of the built game (dist/). Fails on console errors or a broken path.
// title -> story ride (bot) -> story finish -> result -> three-minute end -> free ride.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = +(process.env.SMOKE_PORT || 4179);
const BASE = `http://127.0.0.1:${PORT}`;
const SHOTS = 'docs/shots';
mkdirSync(SHOTS, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fails = [];
const log = (...a) => console.log('[smoke]', ...a);

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { stdio: 'pipe' });
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(BASE); up = r.ok; } catch { await sleep(250); }
}
if (!up) { console.error('preview server did not start'); server.kill(); process.exit(1); }

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: process.env.SMOKE_SWIFT ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--window-size=1280,720'] : ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required', '--window-size=1280,720'],
});

async function open(path, name) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  await page.goto(BASE + path, { waitUntil: 'load' });
  page._errors = errors;
  page._name = name;
  return page;
}
const state = (page) => page.evaluate(() => {
  const a = window.__app; if (!a) return null;
  const g = a.game; const P = g.player;
  return { state: a.state, phase: g.phase, s: P.s, speed: P.speed, score: g.score, fps: a.fps, delivered: g.delivered, chunks: g.world.chunks.size, tang: g.tangerines, timeLeft: g.timeLeft };
});
const check = (cond, msg) => { if (!cond) { fails.push(msg); log('FAIL', msg); } else log('ok', msg); };

try {
  // 1. title
  {
    const p = await open('/', 'title');
    await sleep(3500);
    const st = await state(p);
    check(st && st.state === 'title', 'title screen is up');
    check(st && st.chunks > 3, 'world streamed around the start');
    const visible = await p.evaluate(() => !document.getElementById('title').hidden && !!document.getElementById('play'));
    check(visible, 'title has the Play button');
    await p.screenshot({ path: `${SHOTS}/smoke-title.png` });
    check(p._errors.length === 0, 'title: no console errors ' + p._errors.slice(0, 3).join(' | '));
    await p.close();
  }
  // 2. story ride with the bot
  {
    const p = await open('/?mode=story&autostart=1&bot=1', 'ride');
    let st = null;
    for (let i = 0; i < 26; i++) {
      await sleep(1000);
      st = await state(p);
      if (i === 8) await p.screenshot({ path: `${SHOTS}/smoke-ride.png` });
      if (st && st.state === 'interior' && !p._shotInt) { p._shotInt = true; await sleep(1200); await p.screenshot({ path: `${SHOTS}/smoke-interior.png` }); }
    }
    log('ride state', JSON.stringify(st));
    check(st && ['play', 'interior'].includes(st.state), 'story: still playing after 26 s');
    check(st && st.s > 200, `story: rider moved down the slope (s=${st && st.s.toFixed(0)})`);
    check(st && st.score > 0, 'story: scored something');
    await p.screenshot({ path: `${SHOTS}/smoke-ride2.png` });
    check(p._errors.length === 0, 'ride: no console errors ' + p._errors.slice(0, 3).join(' | '));
    await p.close();
  }
  // 3. story finish -> result
  {
    const p = await open('/?mode=story&autostart=1&bot=1&debug=finish', 'finish');
    let st = null;
    for (let i = 0; i < 75; i++) {
      await sleep(1000);
      st = await state(p);
      if (i === 12) await p.screenshot({ path: `${SHOTS}/smoke-finish.png` });
      if (st && st.state === 'result') break;
    }
    check(st && st.state === 'result', 'story: reaches the result screen');
    await sleep(800);
    await p.screenshot({ path: `${SHOTS}/smoke-result.png` });
    // ride again
    await p.evaluate(() => document.getElementById('again').click());
    await sleep(2500);
    st = await state(p);
    check(st && st.state === 'play', 'result: «Ride again» restarts');
    check(p._errors.length === 0, 'finish: no console errors ' + p._errors.slice(0, 3).join(' | '));
    await p.close();
  }
  // 4. three minutes (shortened)
  {
    const p = await open('/?mode=three&autostart=1&bot=1&debug=short', 'three');
    let st = null;
    for (let i = 0; i < 45; i++) { await sleep(1000); st = await state(p); if (st && st.state === 'result') break; }
    check(st && st.state === 'result', 'three: timer ends in a result');
    check(p._errors.length === 0, 'three: no console errors ' + p._errors.slice(0, 3).join(' | '));
    await p.close();
  }
  // 4b. regression: restart right after «Time's up» must not get the old result card
  {
    const p = await open('/?mode=three&autostart=1&bot=1&debug=short', 'three-restart');
    for (let i = 0; i < 80; i++) { await sleep(250); const st = await state(p); if (st && st.phase === 'done') break; }
    await p.keyboard.press('Escape');
    await sleep(200);
    await p.evaluate(() => document.getElementById('restart').click());
    await sleep(3000);
    const st = await state(p);
    check(st && st.state === 'play' && st.phase === 'ride', `three: restart after time-up stays in the new run (state=${st && st.state})`);
    check(p._errors.length === 0, 'three-restart: no console errors ' + p._errors.slice(0, 3).join(' | '));
    await p.close();
  }
  // 5. free ride + pause
  {
    const p = await open('/?mode=free&autostart=1&bot=1', 'free');
    await sleep(6000);
    await p.keyboard.press('Escape');
    await sleep(500);
    let st = await state(p);
    check(st && st.state === 'pause', 'free: Esc pauses');
    await p.screenshot({ path: `${SHOTS}/smoke-pause.png` });
    await p.evaluate(() => document.getElementById('endrun').click());
    await sleep(800);
    st = await state(p);
    check(st && st.state === 'result', 'free: «End the run» shows the result');
    check(p._errors.length === 0, 'free: no console errors ' + p._errors.slice(0, 3).join(' | '));
    await p.close();
  }
  // 5b. every map loads, rides and reaches its finish scene
  for (const map of ['burabay', 'karaganda']) {
    const p = await open(`/?mode=story&map=${map}&autostart=1&bot=1&debug=finish`, 'map-' + map);
    let st = null;
    for (let i = 0; i < 80; i++) { await sleep(1000); st = await state(p); if (st && st.state === 'result') break; }
    check(st && st.state === 'result', `${map}: story reaches the result screen`);
    check(p._errors.length === 0, `${map}: no console errors ` + p._errors.slice(0, 3).join(' | '));
    await p.close();
  }
  // 5c. «60 арок»: the mode is on the title, a missed arch brings you back softly, the last arches lead to the result
  {
    const p = await open('/?mode=arches&autostart=1&debug=arch&at=12', 'arches-retry');
    await sleep(2500);
    const hasMode = await p.evaluate(() => !!document.querySelector('[data-m="arches"]'));
    check(hasMode, 'arches: «60 арок» button is on the title');
    // ride far off the line: the arch is missed, the run puts the rider back before it
    await p.evaluate(() => { const g = window.__app.game; g.player.pos.x += 34; });
    let r = null;
    for (let i = 0; i < 24; i++) {
      await sleep(500);
      r = await p.evaluate(() => { const g = window.__app.game; return { mode: g.mode, level: g.run && g.run.level, retries: g.run && g.run.retries, s: g.player.s, state: window.__app.state }; });
      if (r.retries > 0 && r.s < 1250) break;
    }
    log('arches retry', JSON.stringify(r));
    check(r && r.mode === 'arches' && r.retries >= 1 && r.level === 12 && r.state === 'play', 'arches: a missed arch sends the rider back to the last one');
    check(p._errors.length === 0, 'arches-retry: no console errors ' + p._errors.slice(0, 3).join(' | '));
    await p.close();
  }
  {
    const p = await open('/?mode=arches&autostart=1&bot=1&debug=arch&at=57', 'arches-end');
    let st = null, shot = false;
    for (let i = 0; i < 80; i++) {
      await sleep(1000);
      st = await p.evaluate(() => { const a = window.__app, g = a.game; return { state: a.state, level: g.run && g.run.level, passed: g.arches.passed, hud: !document.getElementById('archc').hidden }; });
      if (!shot && st.passed >= 1) { shot = true; await p.screenshot({ path: `${SHOTS}/smoke-arches.png` }); check(st.hud, 'arches: the level counter is on the HUD'); }
      if (st.state === 'result') break;
    }
    log('arches end', JSON.stringify(st));
    check(st && st.state === 'result' && st.level > 60, 'arches: the bot rides through the last arches to the result');
    await sleep(800);
    await p.screenshot({ path: `${SHOTS}/smoke-arches-result.png` });
    check(p._errors.length === 0, 'arches-end: no console errors ' + p._errors.slice(0, 3).join(' | '));
    await p.close();
  }
  // 6. phone layout
  {
    const p = await browser.newPage();
    await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const errors = []; p.on('pageerror', (e) => errors.push(String(e.message)));
    await p.goto(BASE + '/', { waitUntil: 'load' });
    await sleep(3000);
    const ov = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    check(!ov, 'phone: no sideways scroll on the title');
    await p.screenshot({ path: `${SHOTS}/smoke-phone.png` });
    // play with touch: tap Play, hold right, swipe up to jump
    await p.tap('#play');
    await sleep(1500);
    const s0 = await p.evaluate(() => window.__app.game.player.s);
    const x0 = await p.evaluate(() => window.__app.game.player.pos.x);
    await p.touchscreen.touchStart(360, 600);
    await sleep(900);
    await p.touchscreen.touchEnd();
    const x1 = await p.evaluate(() => window.__app.game.player.pos.x);
    await p.touchscreen.touchStart(195, 700);
    await p.touchscreen.touchMove(195, 600);
    await p.touchscreen.touchEnd();
    await sleep(150);
    const air = await p.evaluate(() => window.__app.game.player.state);
    await sleep(2500);
    const st = await state(p);
    check(st && st.state === 'play' && st.s > s0 + 20, `phone: touch ride moves on (s ${s0.toFixed(0)} -> ${st && st.s.toFixed(0)})`);
    check(x1 !== x0, 'phone: holding the right side steers');
    log('phone: after swipe up the rider was', air);
    const pb = await p.evaluate(() => { const r = document.getElementById('pausebtn').getBoundingClientRect(); return Math.min(r.width, r.height); });
    check(pb >= 44, `phone: pause button is ${pb}px (>= 44)`);
    await p.screenshot({ path: `${SHOTS}/smoke-phone-ride.png` });
    check(errors.length === 0, 'phone: no page errors');
    await p.close();
  }
} catch (e) {
  fails.push('exception: ' + e.message);
  console.error(e);
} finally {
  await browser.close();
  server.kill();
}

if (fails.length) { console.log(`\nSMOKE: FAIL (${fails.length})\n- ` + fails.join('\n- ')); process.exit(1); }
console.log('\nSMOKE: PASS — screenshots in docs/shots/');
process.exit(0);
