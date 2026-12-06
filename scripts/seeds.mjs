// Check the generator without a browser: node scripts/seeds.mjs [count] [seed ...]
// Every seed is built chunk by chunk and run through the validator.
import { validateRun, placeQuestTarget, setRun, weather } from '../src/spawner.js';
import { dailySeed } from '../src/rng.js';

const args = process.argv.slice(2).map(Number);
const n = args[0] || 200;
const seeds = args.length > 1 ? args.slice(1) : [dailySeed(), 2027, ...Array.from({ length: n - 2 }, (_, k) => 1 + ((k * 7919 + 13) % 999999))];
let bad = 0;
const issues = {};
for (const s of seeds) {
  const v = validateRun(s);
  if (!v.ok) {
    bad++;
    for (const i of v.issues) issues[i.replace(/[\d.]+/g, '#')] = (issues[i.replace(/[\d.]+/g, '#')] || 0) + 1;
  }
  if (seeds.length <= 12 || !v.ok) {
    setRun('delivery', s);
    const w = weather(s);
    console.log(s, v.ok ? 'ok ' : 'BAD', `arches ${v.arches} houses ${v.houses} kickers ${v.kickers} est ${v.est}s slope ${v.slope} repairs ${v.repairs}`, `snow ${w.snow} aurora ${w.aurora.toFixed(2)} hue ${w.hue}`, 'lost@' + Math.round(placeQuestTarget('lost').d), 'house@' + Math.round(placeQuestTarget('house').d), v.issues.slice(0, 3).join('; '));
  }
}
console.log(`${seeds.length} seeds, ${seeds.length - bad} fair, ${bad} turned down`, issues);

if (bad) process.exitCode = 1;
