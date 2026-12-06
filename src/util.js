export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
// a negative step must never overshoot: it once threw the camera 1e41 m away
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * Math.max(0, dt)));
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const TAU = Math.PI * 2;

// mulberry32 lives in rng.js with the seeds of a run
export { rng } from './rng.js';

export const fmt = (n) => Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ');
