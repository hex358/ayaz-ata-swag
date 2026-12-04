// Rebuild the game N times and report GPU resource counts (leak probe).
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal', '--js-flags=--expose-gc'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
await p.goto(process.argv[2] || 'http://localhost:5173/');
await new Promise((r) => setTimeout(r, 2500));
const info = () => p.evaluate(() => { const m = window.__app.pipeline.renderer.info.memory; return `geo=${m.geometries} tex=${m.textures} heap=${(performance.memory.usedJSHeapSize / 1e6).toFixed(0)}MB`; });
console.log('start', await info());
for (let i = 1; i <= 20; i++) {
  await p.evaluate(() => window.__app._rebuild());
  await new Promise((r) => setTimeout(r, 250));
  if (i % 10 === 0) { await p.evaluate(() => window.gc && window.gc()); console.log('rebuilds', i, await info()); }
}
await b.close();
