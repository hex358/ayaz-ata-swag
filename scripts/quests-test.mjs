import assert from 'node:assert/strict';
import { QUESTS, KIDS, fillMailbox, active, claim, commit, checkpoint, progress } from '../src/quests.js';
const data = () => ({cookies:0,boards:['classic'],letters:[],done:0,mail:0});
const D=data(); fillMailbox(D);
assert.equal(D.letters.length,3); assert.ok(active(D));
assert.ok(Object.keys(QUESTS).length >= 10);
const R=Object.fromEntries(['tricks','bestLine','cookiesAll','nears','gifts','bestCombo','perfects','grabs','arches','asyks','rings','baige','mergen','crashes'].map(k=>[k,0]));
Object.assign(R,{found:'mitten',win:true});
const letter=D.letters.find(l=>l.q==='find_mitten'); assert.ok(letter);
assert.equal(progress(letter,R,'delivery'),1);
commit(D,R,'delivery'); const i=D.letters.indexOf(letter); const before=D.cookies;
const reward=claim(D,i); assert.equal(D.cookies,before+reward.r); assert.equal(D.chain[0],1);
assert.equal(claim(D,i),null,'replacement cannot be claimed twice');
assert.equal(D.stamps.length,1);
const restored=JSON.parse(JSON.stringify(D)); fillMailbox(restored); assert.equal(restored.chain[0],1);
for(let j=0;j<60;j++) { const l=D.letters[0]; l.p=l.n; const result=claim(D,0); assert.ok(result); assert.equal(D.letters.length,3); }
assert.equal(D.stamps.length,12); assert.ok(D.letters.every(l=>QUESTS[l.q]));
for(const q of Object.keys(QUESTS)) assert.ok(Number.isFinite(progress({q,p:0,n:10},R,'delivery')),q);
console.log(`QUESTS PASS: ${Object.keys(QUESTS).length} types, ${KIDS.length} children, rewards, chains, save roundtrip, 60 claims`);

const D2=data(); fillMailbox(D2); const trick=D2.letters.find(l=>l.q==='tricks');
const R2={...R,tricks:4,questEligible:D2.letters.filter(l=>l.open)};
assert.equal(checkpoint(D2,R2,'delivery'),true);
assert.equal(trick.p,4); checkpoint(D2,R2,'delivery'); assert.equal(trick.p,4,'checkpoint is idempotent');
R2.tricks=7; checkpoint(D2,R2,'delivery'); assert.equal(trick.p,7,'only the delta is counted');
const closed=D2.letters.find(l=>l!==trick); closed.open=false; closed.q='cookies'; closed.p=0; closed.n=40;
R2.cookiesAll=100; checkpoint(D2,R2,'delivery'); assert.equal(closed.p,0,'closed letter cannot progress');
const reload=JSON.parse(JSON.stringify(D2)); assert.equal(reload.letters.find(l=>l.q==='tricks').p,7,'progress survives reload before finish');
console.log('CHECKPOINT PASS: incremental, idempotent, unopened ineligible, reload before finish');
