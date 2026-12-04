// Headless verification for the audio engine.
// usage: node verify.mjs <projectRoot> [--quick]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';

const root = process.argv[2];
const require = createRequire(root + '/package.json');
const puppeteer = require('puppeteer-core');
const PORT = 5199;

const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
let viteOut = '';
vite.stdout.on('data', (d) => { viteOut += d; });
vite.stderr.on('data', (d) => { viteOut += d; });
const stop = () => { try { vite.kill('SIGTERM'); } catch (_) {} };
process.on('exit', stop);

async function waitServer() {
  for (let i = 0; i < 100; i++) {
    try { const r = await fetch(`http://localhost:${PORT}/audio-test.html`); if (r.ok) return; } catch (_) {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('vite did not start:\n' + viteOut);
}

const errors = [];
const warnings = [];
let browser;
try {
  await waitServer();
  browser = await puppeteer.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required', '--no-first-run', '--mute-audio'],
  });
  const page = await browser.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
    if ((m.type() === 'warning' || m.type() === 'warn')) warnings.push(m.text());
  });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(`http://localhost:${PORT}/audio-test.html`, { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => !!window.AudioEngine);

  // 1) offline renders of every track
  const tracks = ['jingle', 'shchedryk', 'dombra', 'tau', 'calm', 'off'];
  const res = await page.evaluate(async (ids) => {
    const out = {};
    for (const id of ids) {
      const t0 = performance.now();
      const r = await window.AudioEngine.renderOffline(id, 8);
      const hi = await window.AudioEngine.renderOffline(id, 8, { intensity: 1 });
      const raw = await window.AudioEngine.renderOffline(id, 8, { intensity: 1, raw: true });
      out[id] = { ...r, peakHi: hi.peak, rmsHi: hi.rms, nanHi: hi.nan, rawPeakHi: raw.peak, ms: Math.round(performance.now() - t0) };
    }
    return out;
  }, tracks);
  console.log('\nTRACKS (8 s offline render; default intensity 0.5 | intensity 1.0 | raw = before soft limiter @1.0)');
  let fail = false;
  for (const id of tracks) {
    const r = res[id];
    const ok = id === 'off' ? !r.nan && r.peak < 0.99 : r.peak < 0.99 && r.rms > 0.02 && !r.nan && !r.nanHi && r.peakHi < 0.99;
    if (!ok) fail = true;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${id.padEnd(10)} peak ${r.peak.toFixed(3)} rms ${r.rms.toFixed(4)} nan ${r.nan} | hi peak ${r.peakHi.toFixed(3)} rms ${r.rmsHi.toFixed(4)} nan ${r.nanHi} | raw peak ${r.rawPeakHi.toFixed(3)} (${r.ms} ms)`);
  }

  // 2) every sfx offline (raw, pre-limiter) for level balance
  const names = await page.evaluate(() => window.AudioEngine.sfxNames);
  const sfxRes = await page.evaluate(async (list) => {
    const o = {};
    for (const name of list) {
      const secs = name === 'midnightBells' ? 9 : name === 'win' ? 5 : 3.5;
      const opts = { land: { hard: 1 }, pickup: { chain: 5 }, trickLanded: { points: 5000, mult: 6 }, firework: { pan: 0.5 } }[name] || {};
      o[name] = await window.AudioEngine.renderOffline('off', secs, { raw: true, sfx: { name, opts } });
    }
    return o;
  }, names);
  console.log('\nSFX (offline, raw pre-limiter peak / rms)');
  for (const n of names) {
    const r = sfxRes[n];
    const ok = !r.nan && r.peak > 0.001;
    if (!ok) fail = true;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${n.padEnd(14)} peak ${r.peak.toFixed(3)} rms ${r.rms.toFixed(4)}${r.nan ? ' NaN!' : ''}`);
  }

  // 3) realtime: unlock, call every public API, every sfx once
  await page.click('#start');
  await page.waitForFunction(() => window.audio.ready, { timeout: 5000 });
  const live = await page.evaluate(async (list) => {
    const a = window.audio;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const log = [];
    a.setVolumes({ master: 0.9, music: 0.55, sfx: 0.85 });
    for (const id of ['shchedryk', 'dombra', 'tau', 'calm', 'jingle']) { a.playTrack(id); await sleep(400); }
    a.setMusicIntensity(1); await sleep(200);
    for (const k of ['interior', 'finish', 'mountain']) { a.setAmbience(k); await sleep(200); }
    for (let i = 0; i < 30; i++) { a.updateRide({ speed: i / 30, carve: Math.sin(i), airborne: i > 20, powder: i % 2 === 0, tuck: i > 10, onGround: i <= 20 }); await sleep(16); }
    for (const n of list) { a.sfx(n, {}); await sleep(90); }
    a.sfx('doesNotExist');
    // hostile inputs from game code must never throw
    a.sfx('trickTick', { step: 2.7 }); await sleep(60);
    a.sfx('firework', { pan: NaN }); a.sfx('pickup', { chain: 'x' }); a.sfx('land', null);
    a.sfx('comboUp', { mult: 3.5 }); a.sfx('trickLanded', { points: undefined, mult: -4 }); a.sfx('nearMiss', { pan: 'left' });
    a.updateRide({ speed: NaN, carve: Infinity }); a.updateRide(); a.setMusicIntensity(NaN); a.setVolumes({ music: 'loud' });
    a.npcTalk(''); a.npcTalk('...', { voice: NaN }); a.npcTalk(null);
    log.push(['talk1', a.npcTalk('Сәлеметсіз бе, Аяз Ата!', { voice: 0.7 })]);
    await sleep(300);
    log.push(['talk2', a.npcTalk('Hello there, how are you doing today? Nice snow!', { voice: 1.6 })]);
    log.push(['talkLong', a.npcTalk('Очень длинная фраза '.repeat(20), { voice: 1 })]);
    a.duck(true); await sleep(200); a.duck(false);
    a.setPaused(true); await sleep(300); a.setPaused(false);
    a.setMuted(true); await sleep(100); a.setMuted(false);
    log.push(['voicesPeak', a.stats.voices]);
    await sleep(7000);
    log.push(['voicesAfter7s', a.stats.voices]);
    a.updateRide({ speed: 0 });
    a.playTrack('off'); a.setAmbience('off');
    await sleep(6000);
    log.push(['voicesAfterOff', a.stats.voices, 'fading', a.stats.fading, 'track', a.currentTrack]);
    return log;
  }, names);
  console.log('\nLIVE', JSON.stringify(live));

  const realErrors = errors.filter(Boolean);
  console.log(`\nconsole errors: ${realErrors.length}`);
  realErrors.forEach((e) => console.log('  ERR', e));
  console.log(`console warnings: ${warnings.length}`);
  warnings.forEach((w) => console.log('  WARN', w));
  if (realErrors.length) fail = true;
  console.log(fail ? '\nRESULT: FAIL' : '\nRESULT: PASS');
} catch (e) {
  console.error('verify crashed:', e);
} finally {
  if (browser) await browser.close();
  stop();
}
