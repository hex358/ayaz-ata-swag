// AU2 audio check: every track and every effect rendered offline (peak / rms / NaN),
// the recorded-file pipeline exercised with generated test files, and a realtime
// pass over the public API. Prints PASS/FAIL per line and a RESULT.
// usage: node scripts/audio-check.mjs   (AUDIO_PORT=5195 by default)
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const PORT = +(process.env.AUDIO_PORT || 5195);
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--bypass-lock'], { stdio: ['ignore', 'pipe', 'pipe'] });
let viteOut = '';
vite.stdout.on('data', (d) => { viteOut += d; });
vite.stderr.on('data', (d) => { viteOut += d; });
const stop = () => { try { vite.kill('SIGTERM'); } catch (_) { /* gone */ } };
process.on('exit', stop);

// generated stand-ins for recorded files (our own tones, never shipped)
const tmp = mkdtempSync(path.join(tmpdir(), 'au2-'));
const gen = (name, lavfi, secs, ch = 2) => {
  const out = path.join(tmp, name);
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', lavfi, '-t', String(secs), '-ac', String(ch), '-c:a', 'libmp3lame', '-b:a', '96k', out]);
  if (r.status !== 0) throw new Error('ffmpeg failed for ' + name);
  return readFileSync(out);
};
const FILES = {
  'music.mp3': gen('music.mp3', 'sine=frequency=220:sample_rate=44100', 6),
  'cheer.mp3': gen('cheer.mp3', 'anoisesrc=color=pink:amplitude=0.4:sample_rate=44100', 1.5, 1),
  'note.mp3': gen('note.mp3', 'sine=frequency=220:sample_rate=44100,afade=t=out:st=0.05:d=1.2,volume=0.8', 1.3, 1),
  'broken.mp3': Buffer.from('this is not audio'),
};

async function waitServer() {
  for (let i = 0; i < 100; i++) {
    try { const r = await fetch(`http://localhost:${PORT}/audio-test.html`); if (r.ok) return; } catch (_) { /* not yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('vite did not start:\n' + viteOut);
}

let fail = false;
const line = (ok, text) => { if (!ok) fail = true; console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); };
const f3 = (x) => x.toFixed(3);
let browser;
try {
  await waitServer();
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--no-first-run', '--mute-audio'] });
  const page = await browser.newPage();
  const errors = [], warnings = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); if (m.type() === 'warn' || m.type() === 'warning') warnings.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const m = /\/audio\/__selftest\/([\w.]+)$/.exec(req.url());
    if (m && FILES[m[1]]) req.respond({ status: 200, contentType: 'audio/mpeg', body: FILES[m[1]] });
    else req.continue();
  });
  await page.goto(`http://localhost:${PORT}/audio-test.html`, { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => !!window.AudioEngine);

  // 1) every track in the selector: several sections, calm (0.3) and full (1.0) intensity
  const tracks = await page.evaluate(() => window.audio.tracks.map((t) => t.id).filter((id) => id !== 'off' && id !== 'shuffle'));
  console.log('\nTRACKS (offline, 8 s windows; peak after the limiter, raw = before it)');
  for (const id of tracks) {
    const offsets = id === 'dombra' ? [0, 16, 40, 72, 88, 104] : [0];
    for (const offset of offsets) {
      const r = await page.evaluate(async (tid, off) => {
        const A = window.AudioEngine;
        const lo = await A.renderOffline(tid, 8, { intensity: 0.3, offset: off });
        const hi = await A.renderOffline(tid, 8, { intensity: 1, offset: off });
        const raw = await A.renderOffline(tid, 8, { intensity: 1, offset: off, raw: true });
        return { lo, hi, raw };
      }, id, offset);
      const ok = !r.lo.nan && !r.hi.nan && r.lo.peak < 0.99 && r.hi.peak < 0.99 && r.lo.rms > 0.02 && r.hi.rms > 0.02;
      line(ok, `${(id + (offsets.length > 1 ? '@' + offset + 's' : '')).padEnd(14)} calm peak ${f3(r.lo.peak)} rms ${f3(r.lo.rms)} | full peak ${f3(r.hi.peak)} rms ${f3(r.hi.rms)} | raw peak ${f3(r.raw.peak)}${r.lo.nan || r.hi.nan ? ' NaN!' : ''}`);
    }
  }

  // 2) every effect on its own (active part only for rms)
  const names = await page.evaluate(() => window.AudioEngine.sfxNames);
  console.log('\nSFX (offline; rms over the audible part)');
  for (const name of names) {
    const r = await page.evaluate(async (n) => {
      const secs = n === 'midnightBells' ? 8 : n === 'win' || n === 'cheer' ? 5 : 3;
      const opts = { land: { hard: 1 }, pickup: { chain: 5 }, trickLanded: { points: 5000, mult: 6 }, firework: { pan: 0.5 }, archPass: { level: 6 } }[n] || {};
      return window.AudioEngine.renderOffline('off', secs, { sfx: { name: n, opts }, activeRms: true });
    }, name);
    const ok = !r.nan && r.peak < 0.99 && r.activeRms > 0.02;
    line(ok, `${name.padEnd(15)} peak ${f3(r.peak)} rms ${f3(r.activeRms)}${r.nan ? ' NaN!' : ''}`);
  }
  // arch chime must climb with the level
  const arch = await page.evaluate(async () => {
    const out = [];
    for (const level of [1, 2, 3, 6, 11]) out.push((await window.AudioEngine.renderOffline('off', 1.2, { sfx: { name: 'archPass', opts: { level } }, pitch: true })).pitch);
    return out;
  });
  line(arch.every((p, i) => i === 0 || p > arch[i - 1]), `archPass pitch climbs by level: ${arch.map((p) => Math.round(p)).join(' < ')} Hz`);

  // 3) recorded-file pipeline with generated stand-ins (slots reset by the reload below)
  console.log('\nFILES (generated stand-ins served for /audio/__selftest/*)');
  const files = await page.evaluate(async () => {
    const A = window.AudioEngine;
    const { MUSIC, SFX, DOMBRA } = A.assets;
    MUSIC.jbcalm.file = '__selftest/music.mp3';
    SFX.cheer = { files: ['__selftest/cheer.mp3'], gain: 0.6, bus: 'hall' };
    DOMBRA.notes[57] = '__selftest/note.mp3';
    const music = await A.renderOffline('jbcalm', 8);
    const cheer = await A.renderOffline('off', 3, { sfx: { name: 'cheer' }, activeRms: true });
    // dombra sampler: the bank hands back the recorded note, repitched
    const ctx = new OfflineAudioContext(2, 44100, 44100);
    const eng = new A({ context: ctx });
    await eng.unlock();
    await eng.samples.preloadSmall();
    const s = eng.samples.dombra(62);
    const sampler = { ok: !!s, rate: s ? s.rate : 0 };
    // a broken file: warning, synth fallback, no error
    SFX.crash = { files: ['__selftest/broken.mp3'], gain: 0.6 };
    const crash = await A.renderOffline('off', 2, { sfx: { name: 'crash' }, activeRms: true });
    const list = new A().tracks.map((t) => t.id);
    return { music, cheer, sampler, crash, list };
  });
  line(files.music.file && !files.music.nan && files.music.peak < 0.99 && files.music.rms > 0.02, `recorded track plays (FileTrack): peak ${f3(files.music.peak)} rms ${f3(files.music.rms)}`);
  line(files.cheer.file && files.cheer.peak < 0.99 && files.cheer.activeRms > 0.02, `recorded effect plays: peak ${f3(files.cheer.peak)} rms ${f3(files.cheer.activeRms)}`);
  line(files.sampler.ok && Math.abs(files.sampler.rate - Math.pow(2, 5 / 12)) < 1e-6, `dombra sampler repitches the nearest note (A3 -> D4 rate ${f3(files.sampler.rate)})`);
  line(!files.crash.file && files.crash.activeRms > 0.02, 'broken file falls back to the synth');
  line(files.list.indexOf('jbcalm') === 1 && files.list[0] === 'dombra', `selector: dombra first, shipped recording next (${files.list.slice(0, 4).join(', ')} …)`);
  const warnBroken = warnings.some((w) => w.includes('broken.mp3'));
  line(warnBroken, 'broken file reported as a warning, not an error');

  // 4) realtime: shuffle swaps on a loop boundary, hooks, every effect once, voices come back
  await page.reload({ waitUntil: 'networkidle0' });
  await page.click('#start');
  await page.waitForFunction(() => window.audio.ready, { timeout: 5000 });
  const live = await page.evaluate(async (list) => {
    const a = window.audio;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const out = {};
    a.playTrack('dombra'); await sleep(300);
    out.title = a.currentTrack;
    a.music.shuffleMin = 2; // test only: change after the first loop boundary past 2 s
    a.playTrack('shuffle'); await sleep(200);
    const first = a.nowPlaying;
    out.shuffleSel = a.currentTrack;
    let changed = false;
    for (let i = 0; i < 140 && !changed; i++) { await sleep(500); changed = a.nowPlaying !== first; }
    out.shuffle = { first, then: a.nowPlaying, changed, sel: a.currentTrack };
    a.playTrack('dombra'); await sleep(200);
    for (let l = 1; l <= 15; l++) { a.archPass(l); await sleep(60); }
    a.questDone(); await sleep(300);
    a.archPass(NaN); a.archPass('x'); a.archPass(-3);
    for (const n of list) { a.sfx(n, {}); await sleep(80); }
    a.setAmbience('finish'); await sleep(400); a.setAmbience('mountain');
    out.peakVoices = a.stats.voices;
    await sleep(7000);
    a.playTrack('off'); a.setAmbience('off');
    await sleep(6000);
    out.after = a.stats.voices;
    return out;
  }, names);
  line(live.title === 'dombra', `title track is the dombra Jingle Bells (${live.title})`);
  line(live.shuffleSel === 'shuffle' && live.shuffle.changed && live.shuffle.sel === 'shuffle', `shuffle «Аралас» moves on at a loop end: ${live.shuffle.first} -> ${live.shuffle.then}`);
  line(live.after <= 2, `voices released: peak ${live.peakVoices}, after stop ${live.after}`);
  const realErrors = errors.filter(Boolean);
  line(realErrors.length === 0, `console errors: ${realErrors.length}${realErrors.length ? '\n  ' + realErrors.slice(0, 5).join('\n  ') : ''}`);
  console.log(`console warnings: ${warnings.length}${warnings.length ? '\n  ' + warnings.slice(0, 6).join('\n  ') : ''}`);
} catch (e) {
  fail = true;
  console.error('audio-check crashed:', e);
} finally {
  if (browser) await browser.close();
  stop();
}
console.log(fail ? '\nRESULT: FAIL' : '\nRESULT: PASS');
process.exit(fail ? 1 : 0);
