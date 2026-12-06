import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import {mkdir, readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../', import.meta.url));
let server;
if (!process.env.RUSH_URL) {
 server=createServer(async(req,res)=>{
  try {
   const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
   const file=path.resolve(root,'.'+(name==='/'?'/index.html':name));
   if(!file.startsWith(root)){res.writeHead(403);res.end();return;}
   const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};
   res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(await readFile(file));
  }catch{res.writeHead(404);res.end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
}
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal','--autoplay-policy=no-user-gesture-required']});
const base=process.env.RUSH_URL || `http://127.0.0.1:${server.address().port}`;
const errors=[];
await mkdir('shots',{recursive:true});
try {
 const p=await browser.newPage(); p.on('pageerror',e=>errors.push(e.message));
 await p.setViewport({width:1280,height:720});
 const seeds=[2027,12345,86420];
 for(const seed of seeds){
  await p.goto(`${base}/?seed=${seed}&auto=main&fast=8`,{waitUntil:'load'});
  await p.waitForFunction(()=>!!window.__game,{timeout:30000});
  assert.equal(await p.evaluate(()=>__game.seed),seed);
  const original=await p.evaluate(()=>JSON.stringify(__game.fair));
  await p.reload({waitUntil:'load'}); await p.waitForFunction(()=>!!window.__game);
  assert.equal(await p.evaluate(()=>JSON.stringify(__game.fair)),original,'seed determinism');
  await p.evaluate(()=>__game.start('delivery'));
  await p.waitForFunction(()=>__game.state==='play',{timeout:30000});
  await new Promise(r=>setTimeout(r,1000));
  await p.screenshot({path:`shots/seed-${seed}-ride.png`});
  await p.waitForFunction(()=>__game.state==='result',{timeout:120000});
  const result=await p.evaluate(()=>{const g=__game,r=g.run;const before=g.save.data.cookies;g.showResult();return {seed:g.seed,reason:r.reason,win:r.win,gifts:r.gifts,quota:r.quota,arches:r.arches,t:r.t,duplicate:g.save.data.cookies!==before};});
  assert.equal(result.duplicate,false);assert.ok(result.win,JSON.stringify(result));
  console.log('RUN PASS',JSON.stringify(result));
 }
 // A found letter is saved during the run, before the finish animation.
 await p.goto(base+'/?seed=2027',{waitUntil:'load'}); await p.waitForFunction(()=>!!window.__game);
 await p.evaluate(()=>{localStorage.clear();}); await p.reload({waitUntil:'load'}); await p.waitForFunction(()=>!!window.__game);
 await p.evaluate(()=>{__game.start('delivery');}); await p.waitForFunction(()=>__game.state==='play');
 await p.evaluate(()=>{__game.run.found='mitten';});
 await p.waitForFunction(()=>__game.save.data.letters.some(l=>l.q==='find_mitten' && l.p===1));
 await p.reload({waitUntil:'load'}); await p.waitForFunction(()=>!!window.__game);
 assert.ok(await p.evaluate(()=>__game.save.data.letters.some(l=>l.q==='find_mitten' && l.p===1)),'quest completion survives reload before finish');
 console.log('SAVE PASS: quest checkpoint survives reload mid-run');
 await p.setViewport({width:375,height:812,isMobile:true,hasTouch:true});
 await p.goto(base,{waitUntil:'load'});await p.waitForFunction(()=>!!window.__game);
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await new Promise(r=>setTimeout(r,900));
 const targets=await p.evaluate(()=>[...document.querySelectorAll('#menu .row,#tabs button')].map(e=>{const r=e.getBoundingClientRect();return {h:r.height,x:r.x,right:r.right};}));
 assert.ok(targets.every(r=>r.h>=44 && r.x>=0 && r.right<=375),'phone targets are visible and at least 44px');
 await p.screenshot({path:'shots/phone-title.png'});
 assert.deepEqual(errors,[]); console.log('SMOKE PASS: 3 complete seeded runs, replay determinism, reward guard, mobile width, no page errors');
} finally {await browser.close();if(server) await new Promise(r=>server.close(r));}
