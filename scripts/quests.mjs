// Quest proof: open each map/mode with ?debug=quests, let src/game/QuestProof.js finish
// every side quest (teleport + bot rides), screenshot each quest's moment at 1440x900,
// print one table. Exit 1 if any quest was not completed or the page logged an error.
// node scripts/quests.mjs [baseUrl] [case ...]   case = story:shymbulak | free:shymbulak | three:karaganda ...
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const base = (process.argv[2] && process.argv[2].startsWith('http') ? process.argv[2] : 'http://localhost:5190/').replace(/\/?$/, '/');
const cases = process.argv.slice(process.argv[2] && process.argv[2].startsWith('http') ? 3 : 2);
const RUN = cases.length ? cases : ['story:shymbulak', 'story:burabay', 'story:karaganda', 'free:shymbulak', 'three:shymbulak'];
const LANG = process.env.LANG_UI || 'ru';
mkdirSync('docs/shots', { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required', '--window-size=1440,900'],
});
const all = [];
const problems = [];
for (const c of RUN) {
  const [mode, map] = c.split(':');
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  await page.evaluateOnNewDocument(() => { window.__questRunner = true; });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  const url = `${base}?mode=${mode}&map=${map}&autostart=1&debug=quests&lang=${LANG}`;
  console.log(`\n▶ ${c}  ${url}`);
  await page.goto(url, { waitUntil: 'load' });
  const t0 = Date.now();
  let ack = 0, res = null;
  while (Date.now() - t0 < 480000) {
    await sleep(120);
    const st = await page.evaluate(() => ({ shot: window.__questShot || null, p: window.__questProof || null })).catch(() => null);
    if (!st) continue;
    if (st.shot && st.shot.n > ack) {
      ack = st.shot.n;
      const file = `docs/shots/quest-${map}-${mode}-${st.shot.name}.png`;
      await page.screenshot({ path: file });
      console.log('  shot', file);
      await page.evaluate((n) => { window.__questShotAck = n; }, ack);
    }
    if (st.p && st.p.finished) { res = st.p; break; }
  }
  if (!res) { problems.push(`${c}: proof did not finish`); res = (await page.evaluate(() => window.__questProof).catch(() => null)) || { rows: [] }; }
  if (res.error) problems.push(`${c}: ${res.error.split('\n')[0]}`);
  for (const r of res.rows) { all.push(r); if (r.result !== 'done') problems.push(`${c}: ${r.quest} → ${r.result}`); }
  if (errors.length) problems.push(`${c}: console errors: ${errors.slice(0, 3).join(' | ')}`);
  console.log(`  ${res.rows.length} rows in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  await page.close();
}
await browser.close();

const pad = (s, n) => String(s).padEnd(n);
console.log('\nQUEST PROOF');
console.log(pad('map', 10) + pad('mode', 7) + pad('quest', 14) + pad('kind', 10) + pad('result', 9) + pad('how', 24) + pad('secs', 7) + 'note');
for (const r of all) console.log(pad(r.map, 10) + pad(r.mode, 7) + pad(r.quest, 14) + pad(r.kind, 10) + pad(r.result, 9) + pad(r.how, 24) + pad(r.secs, 7) + (r.note || ''));
if (problems.length) { console.log(`\nQUESTS: FAIL (${problems.length})\n- ` + problems.join('\n- ')); process.exit(1); }
console.log(`\nQUESTS: PASS — ${all.length} quest steps done; shots in docs/shots/quest-*.png`);
