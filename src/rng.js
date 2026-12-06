// One number makes one night on the mountain. The same seed gives the same
// line, kickers, houses, arches, forks and weather on every machine, so a run
// can be shared as a number: ?seed=12345.

// mulberry32
export function rng(seed) {
  let s = seed >>> 0;
  const f = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (a, b) => a + (b - a) * f();
  f.int = (a, b) => Math.floor(f.range(a, b + 1));
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.chance = (p) => f() < p;
  return f;
}

// seeds are kept short enough to read aloud: 1 .. 999 999
export const MAX_SEED = 999999;
const fold = (n) => 1 + ((((n >>> 0) % MAX_SEED) + MAX_SEED) % MAX_SEED);

// a stream of its own for one part of the run, so adding a new part never
// shifts the ones already there
export const sub = (seed, salt) => rng(Math.imul(seed, 2654435761) ^ Math.imul(salt + 1, 40503));

// «Трасса дня»: the local date, the same track for everyone today
export function dailySeed(date = new Date()) {
  const ymd = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
  return fold(Math.floor(rng(ymd)() * 4294967296));
}

// «Новый заезд»: a fresh seed from the browser's random source
export function newSeed() {
  const a = new Uint32Array(1);
  if (globalThis.crypto && crypto.getRandomValues) crypto.getRandomValues(a);
  else a[0] = Date.now() * 2654435761;
  return fold(a[0]);
}

// ?seed=12345 in the address, or 0 when there is none
export function urlSeed() {
  if (typeof location === 'undefined') return 0;
  const v = Number(new URLSearchParams(location.search).get('seed'));
  return Number.isFinite(v) && v > 0 ? fold(Math.floor(v) - 1) : 0;
}

// the next seed to try when one is turned down: the same for everyone
export const nextSeed = (seed) => fold(Math.floor(rng(seed * 7 + 3)() * 4294967296));
