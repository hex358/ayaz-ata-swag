// Riding feel in numbers, no browser: carve response, cruise and tuck speed, power slide,
// plus kicker air times for reference. Plain node: `npm run feel`. Exit code 1 on a miss.
import * as THREE from 'three';
import { Track } from '../src/world/Track.js';
import { Player } from '../src/game/Player.js';

const DT = 1 / 120;
const SECTION = 1900; // story track, 600 m around here average 0.25 grade (the run's mean is 0.24)
const rig = { group: new THREE.Group(), update() {} };
const track = new Track({ seed: 7, finishS: 5000 });
const P = new Player(track, rig);

const idle = { steer: 0, tuck: false, brake: false, flip: 0, jump: false, jumpHeld: false, jumpRelease: false, jumpNow: false, grab: false };
const input = (o = {}) => ({ ...idle, ...o });
const run = (secs, inp) => { for (let i = 0, n = Math.round(secs / DT); i < n; i++) P.update(DT, inp); };
const start = (s, speed) => { P.reset(s, speed); P.events.length = 0; };

const results = [];
const check = (name, value, unit, lo, hi) => {
  const ok = value >= lo && value <= hi;
  results.push(ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name.padEnd(38)} ${value.toFixed(unit === 'ms' ? 0 : 2).padStart(7)} ${unit}   (want ${lo === -Infinity ? '<' : lo + '..'}${hi})`);
};

// 1. carve response: steer = 1 from a straight line at cruise speed
{
  start(SECTION, 24);
  run(0.5, input());
  const rates = [];
  let yaw = P.yaw;
  for (let i = 0; i < Math.round(0.5 / DT); i++) {
    P.update(DT, input({ steer: 1 }));
    rates.push((P.yaw - yaw) / DT); yaw = P.yaw;
  }
  const max = Math.max(...rates);
  const i50 = rates.findIndex((r) => r >= max * 0.5);
  console.log(`     carve: speed ${P.speed.toFixed(1)} m/s, peak yaw rate ${max.toFixed(2)} rad/s (radius ${(P.speed / max).toFixed(1)} m)`);
  check('steer=1 -> 50 % of max yaw rate', (i50 + 1) * DT * 1000, 'ms', -Infinity, 150);
}
// 1b. a clean carve keeps its speed (reference)
{
  start(SECTION, 24);
  run(0.5, input());
  const v0 = P.speed;
  run(0.4, input({ steer: 1 })); run(0.8, input({ steer: -1 })); run(0.4, input({ steer: 1 }));
  console.log(`     carve S-turns 1.6 s: ${v0.toFixed(1)} -> ${P.speed.toFixed(1)} m/s`);
}
// 2. cruise: 20 s hands off on an average section
{
  start(SECTION, 15);
  run(20, input());
  check('cruise after 20 s hands off', P.speed, 'm/s', 22, 26);
  console.log(`     (s ${SECTION} -> ${P.s.toFixed(0)}, ${Math.abs(P.pos.x - track.cx(P.s)).toFixed(1)} m off the centre line)`);
}
// 3. tuck
{
  start(SECTION, 15);
  run(20, input({ tuck: true }));
  check('tuck after 20 s', P.speed, 'm/s', 30, 34);
}
// 4. power slide: brake + steer for 1 s from cruise
{
  start(SECTION, 24);
  run(0.5, input());
  const v0 = P.speed, yaw0 = P.yaw;
  run(1, input({ brake: true, steer: 1 }));
  check('power slide decel (1 s, brake+steer)', v0 - P.speed, 'm/s²', 6, 9);
  console.log(`     skis swung ${(P.yaw - yaw0).toFixed(2)} rad, sideslip ${P.slip.toFixed(2)} rad`);
}
// 4b. hockey stop: brake alone
{
  start(SECTION, 24);
  run(0.5, input());
  const v0 = P.speed;
  run(1, input({ brake: true }));
  check('hockey stop decel (1 s, brake)', v0 - P.speed, 'm/s²', 6, 8);
}
// 4c. jump pop off flat snow: velocity gained along the surface normal
{
  const pop = (label, hold, last, lo, hi) => {
    start(SECTION, 22);
    run(0.3, input());
    if (hold > 0) run(hold, input({ jumpHeld: true }));
    const n = P.normal.clone(), vn0 = P.vel.dot(n);
    P.update(DT, input(last));
    check(label, P.vel.dot(n) - vn0, 'm/s', lo, hi);
  };
  pop('tap Space pop (press+release in a frame)', 0, { jump: true, jumpRelease: true }, 5.2, 5.8);
  pop('full load pop (hold 0.5 s, release)', 0.5, { jumpRelease: true }, 8.6, 9.2);
  pop('swipe-up pop', 0, { jump: true, jumpNow: true }, 6.6, 7.4);
}
// 5. kickers of the story tutorial (reference; the browser check is scripts/air.mjs)
{
  const kick = (s0, u, w, L, H) => track.addRamp({ s0, x0: track.cx(s0) + u, w, L, H });
  kick(282, 0, 7, 6.5, 1.5);
  kick(430, -2, 8, 8, 2.6);
  for (const [name, s0, u] of [['tutorial kicker s=282', 282, 0], ['big kicker s=430', 430, -2]]) {
    for (const [how, speed, hold] of [['rolled off', 23, false], ['rolled off', 31, false], ['loaded pop', 23, true], ['loaded pop', 31, true]]) {
      start(s0 - 40, speed);
      P.pos.x = track.cx(P.s) + u; P.pos.y = track.ground(P.pos.x, P.s);
      let t = 0, air = 0, lands = 0;
      while (t < 6 && !lands) {
        const near = P.s > s0 - 14;
        P.update(DT, input({ jumpHeld: hold && near && P.onGround }));
        for (const e of P.events) if (e.type === 'land') { lands++; air = e.airT; }
        P.events.length = 0;
        t += DT;
      }
      console.log(`     ${name}: ${how} at ${speed} m/s -> ${air.toFixed(2)} s air`);
    }
  }
}

const fails = results.filter((r) => !r).length;
console.log(fails ? `\nFEEL: FAIL (${fails})` : '\nFEEL: PASS');
process.exit(fails ? 1 : 0);
