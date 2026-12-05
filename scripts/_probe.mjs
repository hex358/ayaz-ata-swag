import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal'] });
for (const map of ['shymbulak', 'burabay', 'karaganda']) {
  const p = await b.newPage(); await p.setViewport({ width: 800, height: 500 });
  await p.goto(`http://localhost:5190/?mode=story&map=${map}`);
  await p.waitForFunction(() => window.__app && window.__app.game, { timeout: 60000 });
  const r = await p.evaluate(() => {
    const g = window.__app.game, L = g.level, tr = g.track;
    const out = { L: g.finishS, houses: L.houses.map((h) => [h.s, h.side, +h.u.toFixed(1)]), cps: g.map.checkpoints, kickers: [], hw: [] };
    for (let i = 0; i * 100 < g.finishS; i++) for (const it of L.segment(i)) {
      if (it.type === 'kicker') out.kickers.push([Math.round(it.s), +it.u.toFixed(1), +it.H.toFixed(1), +it.L.toFixed(1)]);
    }
    for (let s = 0; s < g.finishS; s += 250) out.hw.push([s, ...tr.halfWidths(s).map((x) => +x.toFixed(0))]);
    return out;
  });
  console.log(map, JSON.stringify(r));
  await p.close();
}
await b.close();
