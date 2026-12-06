import { smooth } from './util.js';

// d is metres ridden downhill. World: X = x, Z = -d, Y = height.
// The line and its bends come from the seed of the run (setLine in spawner.js
// draws them and keeps them rideable). These are the numbers of seed 2027.
export const LINE = { a1: 26, f1: 210, p1: 0, a2: 11, f2: 83, p2: 1.7, b1: 5, g1: 75, q1: 0, b2: 2.2, g2: 31, q2: 2, w: 0.6 };
const L = LINE;
export const centerX = (d) => (L.a1 * Math.sin(d / L.f1 + L.p1) + L.a2 * Math.sin(d / L.f2 + L.p2)) * smooth(140, 460, d);
export const centerSlope = (d) => (centerX(d + 1) - centerX(d - 1)) * 0.5;
export const baseY = (d) => -0.2 * d + L.b1 * Math.sin(d / L.g1 + L.q1) + L.b2 * Math.sin(d / L.g2 + L.q2);

// For a stretch one bank can open into a second lane beside the piste: the
// fork where a mini-game waits. lane: { d, len, side, w, type, chunk }.
// The lane runs on a shelf above the piste with a wall of ice along its
// edge, so the way in is a jump off the kicker at its mouth; at its end the
// shelf comes down and the lane runs back into the piste.
const lanes = [];
const MOUTH = 40; // metres over which a lane opens and closes
export const LIFT = 2.6; // how far the shelf stands above the piste
export const addLane = (l) => lanes.push(l);
export const dropLanes = (keep) => {
  for (let i = lanes.length - 1; i >= 0; i--) if (!keep(lanes[i])) lanes.splice(i, 1);
};
// the lane that covers any part of d0..d1
export const laneNear = (d0, d1 = d0) => lanes.find((l) => d1 >= l.d && d0 <= l.d + l.len) || null;

// side: -1 the left edge, 1 the right edge, 0 the piste without its lanes
export function halfWidth(d, side = 0) {
  let hw = 15 + 2.5 * Math.sin(d / 130 + L.w);
  if (side) for (const l of lanes) if (l.side === side && d > l.d && d < l.d + l.len) hw += l.w * smooth(l.d, l.d + MOUTH, d) * (1 - smooth(l.d + l.len - MOUTH, l.d + l.len, d));
  return hw;
}
// the middle of a lane, in metres from the centreline
export const laneU = (l, d) => l.side * (halfWidth(d, l.side) - l.w / 2);
// the lane whose wall stands at d: from its mouth to where it comes back down
export const laneWall = (d) => lanes.find((l) => d > l.d - 4 && d < l.d + l.len - MOUTH) || null;
// how much the shelf of a lane lifts the snow at u metres from the centreline
function lift(u, d) {
  for (const l of lanes) {
    if (d <= l.d || d >= l.d + l.len || u * l.side <= 0) continue;
    const e = halfWidth(d);
    return LIFT * smooth(l.d, l.d + MOUTH, d) * (1 - smooth(l.d + l.len - MOUTH, l.d + l.len, d)) * smooth(e - 1, e + 3, u * l.side);
  }
  return 0;
}

export function terrainY(x, d) {
  const u = x - centerX(d);
  const a = Math.abs(u) - halfWidth(d, u < 0 ? -1 : 1);
  let y = baseY(d) + 0.004 * u * u;
  if (a > 0) {
    y += a < 14 ? 0.045 * a * a : 8.82 + 1.26 * (a - 14);
    y += 0.35 * Math.sin(x * 0.31 + d * 0.07) * Math.sin(d * 0.19) * Math.min(1, a / 5);
  }
  return lanes.length ? y + lift(u, d) : y;
}

// Kickers add height on top of the terrain; the lip ends in a drop, and the
// physics turns that drop into a launch.
const ramps = [];
export const addRamp = (r) => ramps.push(r);
export const dropRamps = (keep) => {
  for (let i = ramps.length - 1; i >= 0; i--) if (!keep(ramps[i])) ramps.splice(i, 1);
};
export function rampAt(x, d) {
  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i];
    if (d >= r.d && d <= r.d + r.len && Math.abs(x - r.x) <= r.w * 0.5) return r;
  }
  return null;
}
// the first kicker that starts within `reach` metres ahead of d; lane: only one that stands in a side lane, or only one that does not
export const nextRamp = (d, reach, lane = false) => ramps.find((r) => r.d > d && r.d - d < reach && !!r.lane === lane) || null;
export const rampH = (r, d) => r.h * Math.pow((d - r.d) / r.len, 1.6);
export function groundY(x, d) {
  const r = rampAt(x, d);
  return terrainY(x, d) + (r ? rampH(r, d) : 0);
}
