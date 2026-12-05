// Toy people of Ayaz Ata on Shymbulak: soft vinyl figures from a cosy diorama.
//
// Big round heads, glossy dot eyes that blink, rosy cheeks, small smiles, round
// bodies, thick mittens and chunky boots. Everything is built here from smooth
// primitives (spheres, capsules, lathes, tori), merged per material per joint and
// cached, so every instance of a kind shares its geometry (no per-instance GPU
// buffers, nothing to dispose). Poses are plain joint rotations, no skinning.
//
// Conventions (same as models.js): Y up, metres, face -Z, origin at the feet.
// Colours only from PAL, materials only from mat()/glow() with smooth shading,
// so the game's shading (toon ramp, rim) applies to the toys as to everything else.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PAL, mat, glow } from './palette.js';

const TAU = Math.PI * 2;
const HALF_PI = Math.PI / 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const clamp01 = (v) => clamp(v, 0, 1);
const lerp = (a, b, t) => a + (b - a) * t;
const SMOOTH = { flatShading: false };
const C = (color) => mat(color, SMOOTH);
const SPARK = () => glow(PAL.uiInk, 1.15); // eye highlight: unlit, under the bloom threshold

// ---------------------------------------------------------------------------
// Geometry: cached smooth primitives (templates only, never rendered directly)
// ---------------------------------------------------------------------------
const GEO = new Map();
const r3 = (n) => Math.round(n * 1000) / 1000;
function cached(key, make) {
  let g = GEO.get(key);
  if (!g) { g = make(); GEO.set(key, g); }
  return g;
}
const ball = (r, w = 28, h = 20) => cached(`b${r3(r)},${w},${h}`, () => new THREE.SphereGeometry(r, w, h));
/** lower half of a sphere (a bowl): flattened, it reads as a D-shaped open grin */
const bowl = (r, w = 20, h = 10) => cached(`bowl${r3(r)},${w},${h}`, () => new THREE.SphereGeometry(r, w, h, 0, TAU, HALF_PI, HALF_PI));
const capsule = (r, len, cs = 6, rs = 16) => cached(`c${r3(r)},${r3(len)},${cs},${rs}`, () => new THREE.CapsuleGeometry(r, len, cs, rs));
const ring = (R, tube, rs = 10, ts = 32, arc = TAU) =>
  cached(`t${r3(R)},${r3(tube)},${rs},${ts},${r3(arc)}`, () => new THREE.TorusGeometry(R, tube, rs, ts, arc));
const rod = (rt, rb, h, s = 12) => cached(`r${r3(rt)},${r3(rb)},${r3(h)},${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s, 1));
const rbox = (w, h, d, r) => cached(`x${r3(w)},${r3(h)},${r3(d)},${r3(r)}`, () => new RoundedBoxGeometry(w, h, d, 3, r));
/** Smooth surface of revolution through profile points [r, y] (bottom to top). */
function lathe(key, pts, segs = 36, phiStart = 0, phiLen = TAU, div = 26) {
  return cached(`l${key},${segs},${r3(phiStart)},${r3(phiLen)}`, () => {
    const curve = new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const p = curve.getPoints(div).map((v) => new THREE.Vector2(Math.max(0, v.x), v.y));
    return new THREE.LatheGeometry(p, segs, phiStart, phiLen);
  });
}

// ---------------------------------------------------------------------------
// Baking: pieces of one joint merged per material, cached by key.
// ---------------------------------------------------------------------------
const BAKED = new Map();
const _bp = new THREE.Vector3(), _bq = new THREE.Quaternion(), _bs = new THREE.Vector3(), _be = new THREE.Euler();
/** Matrix from position [x,y,z], rotation (Euler array or Quaternion) and scale (number or [x,y,z]). */
function M4(pos, rot, scl) {
  _bp.set(pos ? pos[0] : 0, pos ? pos[1] : 0, pos ? pos[2] : 0);
  if (rot && rot.isQuaternion) _bq.copy(rot);
  else if (rot) _bq.setFromEuler(_be.set(rot[0], rot[1], rot[2], rot[3] || 'XYZ'));
  else _bq.identity();
  if (scl == null) _bs.set(1, 1, 1);
  else if (typeof scl === 'number') _bs.setScalar(scl);
  else _bs.set(scl[0], scl[1], scl[2]);
  return new THREE.Matrix4().compose(_bp, _bq, _bs);
}
function mergeAll(list) {
  if (list.length === 1) return list[0];
  const indexed = list.every((g) => g.index);
  const ready = indexed ? list : list.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of ready) for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
  const out = mergeGeometries(ready, false);
  return out || ready[0];
}
function bake(key, build) {
  let parts = BAKED.get(key);
  if (parts) return parts;
  const byMat = new Map();
  /** put(geometry, material, pos | Matrix4, rot, scale) */
  const put = (geo, material, pos, rot, scl) => {
    const m = pos && pos.isMatrix4 ? pos : M4(pos, rot, scl);
    const g = geo.clone().applyMatrix4(m);
    let list = byMat.get(material);
    if (!list) byMat.set(material, (list = []));
    list.push(g);
  };
  build(put);
  parts = [];
  for (const [material, list] of byMat) {
    const geometry = mergeAll(list);
    geometry.computeBoundingSphere();
    parts.push({ geometry, material });
  }
  BAKED.set(key, parts);
  return parts;
}
function attach(j, key, build) {
  for (const { geometry, material } of bake(key, build)) j.add(new THREE.Mesh(geometry, material));
  return j;
}
function joint(parent, x = 0, y = 0, z = 0, name) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (name) g.name = name;
  parent.add(g);
  return g;
}

// --- placement helpers -------------------------------------------------------
/** point on a head sphere: yaw to the right (+X), pitch up, lifted off the surface */
function onFace(R, yaw, pitch, lift = 0, c = null) {
  const r = R + lift, cp = Math.cos(pitch);
  return [(c ? c[0] : 0) + Math.sin(yaw) * cp * r, (c ? c[1] : 0) + Math.sin(pitch) * r, (c ? c[2] : 0) - Math.cos(yaw) * cp * r];
}
/** rotation that turns local -Z to the face normal at (yaw, pitch), then rolls */
function faceQ(yaw, pitch, roll = 0) {
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, -yaw, roll, 'YXZ'));
}
const qMul = (a, b) => a.clone().multiply(b);
const qRoll = (r) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), r);
const qFromY = (x, y, z) => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, y, z).normalize());
/** capsule spanning two points */
function limb(put, material, a, b, r) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = d.length();
  put(capsule(r, Math.max(0.001, len)), material, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], qFromY(d.x, d.y, d.z));
}
/** sub-pieces placed inside a frame matrix */
const inFrame = (put, frame) => (geo, material, pos, rot, scl) => put(geo, material, frame.clone().multiply(M4(pos, rot, scl)));

/** Qoshqar-muiz (ram horn) ornament in the local XY plane, facing +Z, ~0.07 m wide at k = 1. */
function qoshqar(put, material, frame, k = 1) {
  const P = inFrame(put, frame.clone().multiply(M4(null, null, k)));
  P(capsule(0.0065, 0.026, 4, 8), material, [0, -0.016, 0]);
  P(ring(0.016, 0.0068, 6, 18, Math.PI * 1.45), material, [-0.016, 0.008, 0]);
  P(ring(0.016, 0.0068, 6, 18, Math.PI * 1.45), material, [0.016, 0.008, 0], [0, Math.PI, 0]);
  P(ball(0.007, 8, 6), material, [0, 0.03, 0]);
}

/** dot eyes with a highlight, built around the eye joint (blink = scale.y of that joint) */
function eyesInto(put, { R, yaw, pitch, size, eyeY, aspect = 1.12 }) {
  const ink = C(PAL.toyEye), spark = SPARK();
  for (const s of [-1, 1]) {
    const p = onFace(R, s * yaw, pitch, -size * 0.18);
    p[1] -= eyeY;
    put(ball(size, 24, 18), ink, p, faceQ(s * yaw, pitch), [0.86, aspect, 0.5]);
    const h = onFace(R, s * yaw - size * 0.55 / R, pitch + size * 0.5 / R, size * 0.22);
    h[1] -= eyeY;
    put(ball(size * 0.3, 12, 10), spark, h);
    const h2 = onFace(R, s * yaw + size * 0.3 / R, pitch - size * 0.45 / R, size * 0.2);
    h2[1] -= eyeY;
    put(ball(size * 0.13, 8, 6), spark, h2);
  }
}

/** rosy cheeks */
function cheeksInto(put, R, yaw, pitch, size, c) {
  for (const s of [-1, 1]) put(ball(size, 20, 14), C(PAL.blush), onFace(R, s * yaw, pitch, -size * 0.2, c), faceQ(s * yaw, pitch), [1, 0.72, 0.3]);
}

/** blink clock shared by every toy: returns the eye openness 0..1 */
function blinker(seed = Math.random()) {
  const st = { clock: 0, next: 0.6 + seed * 3 };
  return (dt) => {
    st.clock += dt;
    const b = st.clock - st.next;
    if (b < 0) return 1;
    if (b < 0.16) return 0.1 + 0.9 * Math.abs(b - 0.08) / 0.08;
    st.next = st.clock + (Math.random() < 0.2 ? 0.25 : 1.8 + Math.random() * 3.4);
    return 1;
  };
}

// ===========================================================================
// AYAZ ATA: round toy grandfather in a deep-blue chapan on red skis.
// ===========================================================================
const HIP = 0.5;          // standing hip (waist) height
const THIGH = 0.19, SHIN = 0.19, ANKLE_Y = 0.17, FOOT_X = 0.14;
const NECK = 0.44;        // head joint above the waist
const HR = 0.31;          // head radius
const HC = 0.27;          // head centre above the head joint
const EYE_P = -0.05;      // eye pitch on the head
const BEARD_PIVOT = [0, HC - 0.12, -0.2];
const HAT_Y = HC + HR * 0.6;

const torsoPts = [[0, -0.08], [0.27, -0.07], [0.3, 0], [0.315, 0.1], [0.305, 0.2], [0.27, 0.3], [0.2, 0.385], [0.1, 0.44], [0, 0.46]];
const skirtPts = (k = 1, d = 0) => [[0, -0.27], [0.25 * k + d, -0.285], [0.352 * k + d, -0.27], [0.362 * k + d, -0.2], [0.346 * k + d, -0.12], [0.326 * k + d, -0.04], [0.305 * k + d, 0.03]];
const crownPts = [[0.25, -0.04], [0.252, 0.05], [0.24, 0.14], [0.21, 0.23], [0.155, 0.3], [0.08, 0.345], [0, 0.36]];

function buildSkis(put) {
  const ski = C(PAL.ski), stripe = C(PAL.ribbon), boot = C(PAL.woodDark), fur = C(PAL.fur), sole = C(PAL.pole);
  for (const s of [-1, 1]) {
    const x = s * FOOT_X;
    put(rbox(0.12, 0.034, 1.5, 0.014), ski, [x, 0.017, 0.06]);
    put(rbox(0.12, 0.034, 0.21, 0.014), ski, [x, 0.058, -0.785], [0.5, 0, 0]);
    put(rbox(0.032, 0.006, 1.1, 0.0025), stripe, [x, 0.0355, 0.14]);
    put(rbox(0.1, 0.03, 0.24, 0.012), sole, [x, 0.045, -0.04]);
    // chunky felt boots with a fur top
    put(ball(0.1, 24, 16), boot, [x, 0.1, -0.075], null, [1.02, 0.7, 1.4]);
    put(capsule(0.082, 0.07, 6, 18), boot, [x, 0.15, 0.015]);
    put(ring(0.078, 0.036, 10, 30), fur, [x, 0.215, 0.015], [HALF_PI, 0, 0]);
  }
}

function buildAyazBody(put) {
  const chapan = C(PAL.chapan), gold = C(PAL.ornament), fur = C(PAL.fur);
  put(lathe('ayazTorso', torsoPts), chapan);
  // gold sash with a knot and two tails
  put(ring(0.308, 0.046, 12, 48), gold, [0, 0.01, 0], [HALF_PI, 0, 0]);
  put(ball(0.058, 18, 14), gold, [0.13, 0.01, -0.285], null, [1, 0.85, 0.8]);
  put(capsule(0.03, 0.11), gold, [0.155, -0.085, -0.305], [0.12, 0, 0.22]);
  put(capsule(0.028, 0.09), gold, [0.105, -0.075, -0.31], [0.12, 0, -0.18]);
  // fluffy fur collar
  put(ring(0.165, 0.078, 14, 40), fur, [0, 0.43, 0], [HALF_PI, 0, 0]);
}

function buildAyazSkirt(put) {
  const chapan = C(PAL.chapan), gold = C(PAL.ornament), fur = C(PAL.fur);
  put(lathe('ayazSkirt', skirtPts()), chapan, null, null, null);
  // white fur hem and front placket, gold piping
  put(ring(0.345, 0.056, 14, 56), fur, [0, -0.262, 0], [HALF_PI, 0, 0]);
  put(lathe('ayazPlacket', skirtPts(1, 0.012), 24, Math.PI - 0.13, 0.26, 20), fur);
  for (const e of [-1, 1]) put(lathe('ayazPlacketGold' + e, skirtPts(1, 0.016), 4, Math.PI + e * 0.13 - 0.018, 0.036, 20), gold);
  put(ring(0.362, 0.011, 8, 56), gold, [0, -0.205, 0], [HALF_PI, 0, 0]);
  put(ring(0.338, 0.009, 8, 56), gold, [0, -0.1, 0], [HALF_PI, 0, 0]);
  // qoshqar-muiz ram horns around the hem (not over the placket)
  for (let i = 0; i < 12; i++) {
    const a = (i + 0.5) * (TAU / 12);
    if (Math.abs(a - Math.PI) < 0.3) continue;
    const r = 0.36;
    qoshqar(put, gold, M4([Math.sin(a) * r, -0.152, Math.cos(a) * r], [-0.17, a, 0, 'YXZ']), 1.15);
  }
}

function buildAyazHead(put) {
  const skin = C(PAL.skin), white = C(PAL.beard), nose = C(PAL.cheek);
  const c = [0, HC, 0];
  put(ball(HR, 40, 30), skin, c);
  put(ball(0.058, 20, 16), nose, onFace(HR, 0, -0.11, -0.012, c), null, [1.05, 0.92, 0.95]);
  cheeksInto(put, HR, 0.6, -0.15, 0.07, c);
  // bushy brows
  for (const s of [-1, 1]) {
    const yaw = s * 0.31, p = 0.24;
    put(capsule(0.03, 0.07, 6, 12), white, onFace(HR, yaw, p, 0.014, c), qMul(faceQ(yaw, p), qRoll(HALF_PI - s * 0.22)));
    put(ball(0.036, 14, 10), white, onFace(HR, s * 0.47, p - 0.05, 0.01, c));
  }
  // moustache: two soft puffs curling up at the ends
  for (const s of [-1, 1]) {
    put(ball(0.074, 22, 16), white, [s * 0.072, HC - 0.093, -0.282], [0, s * 0.35, s * 0.32], [1.45, 0.7, 0.85]);
    put(ball(0.04, 14, 10), white, [s * 0.165, HC - 0.06, -0.245]);
  }
  // sideburns and white hair at the back, under the hat
  for (const s of [-1, 1]) {
    put(ball(0.1, 20, 14), white, onFace(HR, s * 1.12, -0.32, -0.03, c));
    put(ball(0.09, 20, 14), white, onFace(HR, s * 1.42, -0.04, -0.035, c));
    put(ball(0.1, 20, 14), white, onFace(HR, s * 2.1, -0.12, -0.04, c));
  }
  put(ball(0.2, 24, 16), white, [0, HC - 0.06, 0.15], null, [1.35, 0.85, 0.95]);
}

function buildAyazEyes(put) {
  eyesInto(put, { R: HR, yaw: 0.3, pitch: EYE_P, size: 0.046, eyeY: HR * Math.sin(EYE_P) });
}

function buildAyazBeard(put) {
  const white = C(PAL.beard);
  put(ball(0.25, 32, 24), white, [0, -0.15, 0.08], null, [1.1, 1.08, 0.78]);
  put(ball(0.2, 28, 20), white, [0, -0.03, 0.06], null, [1.2, 0.72, 0.8]);
  put(ball(0.16, 24, 18), white, [0, -0.25, -0.03], null, [1.15, 1.05, 0.72]);
  for (let i = 0; i < 7; i++) {
    const a = -1.2 + i * 0.4;
    put(ball(0.09 + 0.02 * Math.cos(a), 20, 14), white, [Math.sin(a) * 0.23, -0.3 - Math.cos(a) * 0.11, 0.06 - Math.cos(a) * 0.06]);
  }
  for (const s of [-1, 1]) {
    put(ball(0.1, 20, 14), white, [s * 0.25, -0.09, 0.14]);
    put(ball(0.1, 20, 14), white, [s * 0.23, -0.21, 0.12]);
  }
}

function buildAyazMouth(put) {
  put(ring(0.03, 0.0085, 8, 20, Math.PI * 0.72), C(PAL.toyMouth), [0, 0.012, 0], [0, 0, Math.PI * 1.14]);
}
function buildAyazMouthO(put) {
  put(ball(0.024, 16, 12), C(PAL.toyMouth), [0, 0, 0], null, [0.9, 1.15, 0.4]);
}

function buildAyazHat(put) {
  const blue = C(PAL.chapan), fur = C(PAL.fur), gold = C(PAL.ornament), red = C(PAL.bag);
  put(lathe('ayazCrown', crownPts), blue);
  put(ring(0.258, 0.076, 16, 48), fur, [0, 0, 0], [HALF_PI, 0, 0]);
  put(ring(0.249, 0.011, 8, 48), gold, [0, 0.1, 0], [HALF_PI, 0, 0]);
  put(ring(0.222, 0.009, 8, 48), gold, [0, 0.2, 0], [HALF_PI, 0, 0]);
  qoshqar(put, gold, M4([0, 0.15, -0.234], [-0.25, Math.PI, 0, 'YXZ']), 2.1);
  put(ball(0.021, 14, 10), red, [0, 0.148, -0.25]);
}

function buildTuft(put) {
  const white = C(PAL.fur), grey = C(PAL.silver), gold = C(PAL.ornament);
  put(ball(0.03, 14, 12), white, [0, 0.1, 0], null, [0.9, 3.6, 0.6]);
  for (let i = 0; i < 6; i++) {
    const a = i * (TAU / 6) + 0.3, tilt = 0.5;
    const d = [Math.sin(a) * Math.sin(tilt), Math.cos(tilt), Math.cos(a) * Math.sin(tilt)];
    put(ball(0.028, 14, 12), i % 2 ? grey : white, [d[0] * 0.085, d[1] * 0.085, d[2] * 0.085], qFromY(d[0], d[1], d[2]), [0.85, 3.0, 0.55]);
  }
  put(ball(0.036, 16, 12), gold, [0, 0, 0]);
}

function buildAyazArm(put) {
  const blue = C(PAL.chapan), fur = C(PAL.fur), gold = C(PAL.ornament);
  put(capsule(0.08, 0.19, 8, 18), blue, [0, -0.105, 0]);
  put(ring(0.086, 0.009, 8, 28), gold, [0, -0.218, 0], [HALF_PI, 0, 0]);
  put(ring(0.074, 0.043, 12, 30), fur, [0, -0.268, 0], [HALF_PI, 0, 0]);
}
const buildMitten = (s, color, r = 0.088) => (put) => {
  const m = C(color);
  put(ball(r, 24, 18), m, [0, -0.01, 0], null, [0.92, 1.08, 0.88]);
  put(ball(r * 0.45, 14, 10), m, [-s * r * 0.68, r * 0.12, -r * 0.52], [0.4, 0, s * 0.5], [0.9, 1.35, 0.9]);
};
function buildPole(put, len = 0.95) {
  const ink = C(PAL.pole), gold = C(PAL.ornament);
  put(rod(0.013, 0.013, len, 10), ink, [0, -len / 2 + 0.02, 0]);
  put(capsule(0.025, 0.06, 6, 12), ink, [0, 0, 0]);
  put(ring(0.046, 0.009, 8, 24), gold, [0, -len + 0.13, 0], [HALF_PI, 0, 0]);
  put(rod(0.004, 0.012, 0.05, 8), ink, [0, -len - 0.005, 0]);
}

function buildSack(put) {
  const bag = C(PAL.bag), gold = C(PAL.ornament), dark = C(PAL.woodDark);
  const flat = [1, 1, 0.8];
  put(lathe('sack', [[0, -0.29], [0.15, -0.285], [0.25, -0.22], [0.3, -0.1], [0.295, 0.02], [0.25, 0.13], [0.17, 0.21], [0.11, 0.26], [0.1, 0.29]]), bag, null, null, flat);
  put(ring(0.12, 0.046, 12, 32), bag, [0, 0.3, 0], [HALF_PI, 0, 0], flat);
  put(ball(0.11, 20, 10), dark, [0, 0.296, 0], null, [1, 0.22, 0.8]);
  put(ring(0.122, 0.022, 10, 32), gold, [0, 0.245, 0], [HALF_PI, 0, 0], flat);
  // little gold bow on the back, toward the chase camera
  for (const s of [-1, 1]) put(ring(0.034, 0.012, 8, 18), gold, [s * 0.04, 0.245, 0.115], [0, s * 0.5, s * 0.5]);
  put(ball(0.022, 12, 10), gold, [0, 0.245, 0.118]);
  qoshqar(put, gold, M4([0, -0.04, 0.24], null), 2.4);
}
function buildSackGifts(put) {
  const rib = C(PAL.ribbon);
  const gift = (color, size, pos, rot) => {
    const f = M4(pos, rot);
    const P = inFrame(put, f);
    P(rbox(size, size, size, size * 0.2), C(color));
    P(rbox(size + 0.006, size + 0.006, size * 0.24, size * 0.08), rib);
    P(rbox(size * 0.24, size + 0.006, size + 0.006, size * 0.08), rib);
    P(ring(size * 0.18, size * 0.07, 6, 14), rib, [-size * 0.15, size * 0.55, 0], [0, 0.5, 0.3]);
    P(ring(size * 0.18, size * 0.07, 6, 14), rib, [size * 0.15, size * 0.55, 0], [0, -0.5, -0.3]);
  };
  gift(PAL.giftGreen, 0.13, [-0.035, 0.05, 0.0], [0.25, 0.4, 0.2]);
  gift(PAL.giftGold, 0.105, [0.06, 0.035, 0.03], [-0.2, -0.5, -0.25]);
}

// --- Bublik's head (in the sack and on the full puppy) ---------------------
const PR = 0.125;                 // puppy head radius
const PHC = [0, 0.11, 0];         // head centre above the neck joint
const PEYE_P = 0.1;
function buildPupHead(put) {
  const fur = C(PAL.pup), cream = C(PAL.pupCream), ink = C(PAL.toyEye);
  put(ball(PR, 32, 24), fur, PHC, null, [1.08, 0.96, 1.0]);
  put(ball(0.07, 24, 18), cream, [0, PHC[1] - 0.042, -0.094], null, [1.15, 0.82, 0.95]);
  put(ball(0.05, 18, 14), cream, onFace(PR, 0, 0.42, -0.035, PHC), faceQ(0, 0.42), [0.62, 1.25, 0.35]);
  put(ball(0.027, 16, 12), ink, [0, PHC[1] - 0.01, -0.163], null, [1.35, 0.95, 0.9]);
  put(ball(0.0075, 8, 6), SPARK(), [-0.009, PHC[1] - 0.0, -0.186]);
  put(ring(0.017, 0.0052, 6, 14, Math.PI * 0.75), C(PAL.toyMouth), [0, PHC[1] - 0.052, -0.155], [0.25, 0, Math.PI * 1.125]);
  cheeksInto(put, PR, 0.72, -0.18, 0.032, PHC);
}
function buildPupEyes(put) {
  eyesInto(put, { R: PR * 1.02, yaw: 0.42, pitch: PEYE_P, size: 0.031, eyeY: PR * 1.02 * Math.sin(PEYE_P), aspect: 1.1 });
}
const buildPupEar = (s) => (put) => put(ball(0.062, 20, 14), C(PAL.pupEar), [s * 0.022, -0.058, 0.0], [0.1, 0, s * 0.22], [0.52, 1.32, 0.95]);
function buildPupTongue(put) { put(ball(0.026, 14, 10), C(PAL.tongue), [0, -0.012, -0.012], [0.4, 0, 0], [1, 0.42, 1.35]); }
function buildPupCollar(put) {
  put(ring(0.078, 0.02, 10, 30), C(PAL.giftRed), [0, 0.012, 0], [HALF_PI + 0.25, 0, 0]);
  put(ball(0.024, 14, 10), C(PAL.ornament), [0, -0.028, -0.082]);
}

/** puppy head with joints for eyes, ears and tongue; returns the animated bits */
function pupHead(parent) {
  const head = attach(joint(parent), 'pup/head', buildPupHead);
  const eyeY = PR * 1.02 * Math.sin(PEYE_P);
  const eyes = attach(joint(head, PHC[0], PHC[1] + eyeY, PHC[2]), 'pup/eyes', buildPupEyes);
  const ears = [-1, 1].map((s) => {
    const e = attach(joint(head, s * 0.1, PHC[1] + 0.075, 0.012), 'pup/ear' + s, buildPupEar(s));
    e.userData.s = s;
    return e;
  });
  const tongue = attach(joint(head, 0, PHC[1] - 0.068, -0.13), 'pup/tongue', buildPupTongue);
  return { head, eyes, ears, tongue };
}

// ---------------------------------------------------------------------------
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _dir = new THREE.Vector3();
const _down = new THREE.Vector3(0, -1, 0);
/** turn a pole (hanging along local -Y of its hand) to a direction in the rider's frame */
function aimPole(pole, chain, x, y, z) {
  _dir.set(x, y, z).normalize();
  _qa.setFromUnitVectors(_down, _dir);
  _qb.identity();
  for (const j of chain) _qb.multiply(j.quaternion);
  pole.quaternion.copy(_qb.invert().multiply(_qa));
}

export function createAyazAta() {
  const group = new THREE.Group();
  group.name = 'AyazAta';

  const skis = attach(joint(group), 'ayaz/skis', buildSkis);
  const hips = joint(group, 0, HIP, 0);
  const legs = [];
  for (const s of [-1, 1]) {
    const thigh = attach(joint(hips, s * FOOT_X, 0, 0), 'ayaz/thigh', (put) => put(capsule(0.075, THIGH - 0.03, 6, 14), C(PAL.chapanDark), [0, -THIGH / 2, 0]));
    const shin = attach(joint(thigh, 0, -THIGH, 0), 'ayaz/shin', (put) => put(capsule(0.068, SHIN - 0.02, 6, 14), C(PAL.chapanDark), [0, -SHIN / 2, 0]));
    legs.push({ thigh, shin, s });
  }
  const body = attach(joint(hips), 'ayaz/body', buildAyazBody);
  const skirt = attach(joint(body), 'ayaz/skirt', buildAyazSkirt);
  const head = attach(joint(body, 0, NECK, 0), 'ayaz/head', buildAyazHead);
  const eyes = attach(joint(head, 0, HC + HR * Math.sin(EYE_P), 0), 'ayaz/eyes', buildAyazEyes);
  const beard = attach(joint(head, ...BEARD_PIVOT), 'ayaz/beard', buildAyazBeard);
  const mouth = attach(joint(beard, 0, -0.038, -0.098), 'ayaz/mouth', buildAyazMouth);
  const mouthO = attach(joint(beard, 0, -0.035, -0.1), 'ayaz/mouthO', buildAyazMouthO);
  mouthO.visible = false;
  const hat = attach(joint(head, 0, HAT_Y, 0.015), 'ayaz/hat', buildAyazHat);
  hat.rotation.x = 0.1;
  const tuft = attach(joint(hat, 0, 0.345, 0), 'ayaz/tuft', buildTuft);

  const arms = [];
  for (const s of [-1, 1]) {
    const arm = attach(joint(body, s * 0.265, 0.34, 0), 'ayaz/arm', buildAyazArm);
    const hand = attach(joint(arm, 0, -0.33, 0), 'ayaz/mitten' + s, buildMitten(s, PAL.bag));
    const pole = attach(joint(hand, 0, -0.01, 0), 'ayaz/pole', (put) => buildPole(put));
    arms.push({ arm, hand, pole, s });
  }
  const [armL, armR] = arms;

  const sack = attach(joint(body, 0, 0.3, 0.385), 'ayaz/sack', buildSack);
  sack.rotation.x = 0.22;
  const gifts = attach(joint(sack, 0, 0.3, 0), 'ayaz/gifts', buildSackGifts);
  // Bublik peeks out of the sack toward the camera behind (+Z), paws on the rim
  const puppyInBag = joint(sack, 0, 0.27, 0.0);
  puppyInBag.rotation.y = Math.PI;
  puppyInBag.name = 'puppyInBag';
  const pup = pupHead(puppyInBag);
  attach(joint(puppyInBag), 'pup/paws', (put) => {
    for (const s of [-1, 1]) put(ball(0.04, 16, 12), C(PAL.pupCream), [s * 0.075, 0.035, -0.075], [0.3, 0, 0], [1, 0.72, 1.25]);
  });
  puppyInBag.visible = false;

  const parts = {
    skis, hips, body, skirt, head, eyes, beard, hat, tuft, sack, gifts, puppyInBag,
    armL: armL.arm, armR: armR.arm, handL: armL.hand, handR: armR.hand, poleL: armL.pole, poleR: armR.pole,
    legL: legs[0].thigh, legR: legs[1].thigh,
  };

  // --- animation --------------------------------------------------------------
  const st = { speed: 0, lean: 0, crouch: 0, grab: 0, wave: 0, crash: 0, air: 0, phase: 0, look: Math.random() * 10 };
  const blink = blinker(), pupBlink = blinker();
  function update(dt = 0, s = {}) {
    dt = clamp(dt || 0, 0, 0.1);
    const t = s.t ?? 0;
    const k = 1 - Math.exp(-dt * 12);
    st.speed += (clamp01(s.speed01 ?? 0) - st.speed) * k;
    st.lean += (clamp(s.lean ?? 0, -1, 1) - st.lean) * k;
    st.crouch += (clamp01(s.crouch ?? 0) - st.crouch) * k;
    st.grab += ((s.grab ? 1 : 0) - st.grab) * k;
    st.wave += ((s.wave ? 1 : 0) - st.wave) * k;
    st.air += ((s.airborne ? 1 : 0) - st.air) * k;
    st.crash += ((s.crashed ? 1 : 0) - st.crash) * (1 - Math.exp(-dt * 7));
    st.look += dt;
    const sp = st.speed, ground = 1 - st.air, still = (1 - sp) * ground;

    // hips + legs (two-bone IK down to the boots, which never leave the skis)
    const c = clamp01(Math.max(st.crouch, st.grab * 0.95, st.crash * 0.6, st.air * 0.5) + sp * 0.1);
    const breathe = Math.sin(t * 2.2) * 0.009 * still;
    // in the air the knees come up: skis rise toward the body instead of the hips dropping
    const skiLift = st.air * 0.08 + st.grab * st.air * 0.05;
    skis.position.y = skiLift;
    const hipY = HIP - c * 0.19 * (1 - st.air * 0.5) + breathe;
    const hx = st.lean * 0.04;
    hips.position.set(hx, hipY, c * 0.035);
    const d = Math.min(THIGH + SHIN - 0.001, Math.max(0.08, hipY - ANKLE_Y - skiLift));
    const a1 = Math.acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1));
    const knee = Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN), -1, 1));
    for (const L of legs) {
      L.thigh.rotation.set(a1, 0, Math.atan2(hx, d));
      L.shin.rotation.x = -(Math.PI - knee);
    }

    // body: lean into turns, tuck with speed, squash when crouched, slump on crash
    const pitch = -(0.04 + sp * 0.16 + c * 0.26 + st.grab * 0.3 + st.crash * 0.15) + st.air * 0.06;
    body.rotation.set(pitch, 0, -st.lean * 0.3 + st.crash * 0.32);
    body.scale.set(1 + c * 0.035, 1 - c * 0.05 + breathe * 1.5, 1 + c * 0.035);
    skirt.rotation.x = -pitch * 0.55;
    skirt.scale.set(1 + c * 0.07, 1 - c * 0.32, 1 + c * 0.07);
    const lookAround = Math.sin(st.look * 0.5) * 0.16 * still * (1 - st.wave);
    head.rotation.set(-pitch * 0.7 - st.crash * 0.35 + st.wave * 0.06, st.lean * 0.22 + lookAround, st.lean * 0.12 + st.crash * 0.25 + st.wave * Math.sin(t * 4.5) * 0.06);
    hat.rotation.set(0.1 + sp * 0.12 + st.air * 0.08, 0, st.crash * 0.35 - st.lean * 0.06);
    tuft.rotation.set(sp * 0.5 + st.air * 0.3 + Math.sin(t * 7) * 0.06 * sp, 0, Math.sin(t * 2.3) * 0.09 + st.lean * 0.25);

    // arms: poles forward on the snow, out for balance in the air
    st.phase += dt * (2.4 + 2.6 * sp);
    const amp = Math.min(1, sp * 5) * (0.4 - 0.28 * sp) * ground * (1 - st.crash);
    const swing = Math.sin(st.phase) * amp;
    const flap = Math.sin(t * 5) * 0.12 * st.air;
    let rx = 0.45 + sp * 0.25 + swing, rz = 0.3;
    let lx = 0.45 + sp * 0.25 - swing, lz = -0.3;
    rx = lerp(rx, 0.35, st.air); rz = lerp(rz, 1.0 + flap, st.air);
    lx = lerp(lx, 0.35, st.air); lz = lerp(lz, -1.0 - flap, st.air);
    rx = lerp(rx, 0.8, st.grab); rz = lerp(rz, 0.16, st.grab);
    lx = lerp(lx, 0.05, st.wave); lz = lerp(lz, -2.55 + Math.sin(t * 9) * 0.38, st.wave);
    rx = lerp(rx, -0.3, st.crash); rz = lerp(rz, 1.25, st.crash);
    lx = lerp(lx, -0.3, st.crash * (1 - st.wave)); lz = lerp(lz, -1.25, st.crash * (1 - st.wave));
    armR.arm.rotation.set(rx, 0, rz);
    armL.arm.rotation.set(lx, 0, lz);
    armR.hand.position.y = -0.33 - 0.07 * st.grab;

    // poles: aimed in the rider's frame, so they never fly over the head
    for (const A of arms) {
      const sx = A.s;
      let x = sx * 0.16, y = -1, z = 0.3 + sp * 1.1 + (sx > 0 ? swing : -swing) * 0.4;
      x = lerp(x, sx * 0.55, st.air); y = lerp(y, -0.6, st.air); z = lerp(z, 0.75, st.air);
      if (sx > 0) { x = lerp(x, 0.3, st.grab); y = lerp(y, -0.2, st.grab); z = lerp(z, 1.0, st.grab); }
      else { x = lerp(x, -0.16, st.wave); y = lerp(y, -1, st.wave); z = lerp(z, 0.03, st.wave); }
      x = lerp(x, sx * 0.9, st.crash); y = lerp(y, -0.25, st.crash); z = lerp(z, 0.4, st.crash);
      aimPole(A.pole, [body, A.arm], x, y, z);
    }

    // beard and sack bounce with speed
    const bounce = Math.sin(t * 17) * sp * ground;
    beard.rotation.x = bounce * 0.06 + st.air * 0.22 + st.crash * 0.12 + Math.sin(t * 2.2) * 0.015;
    beard.scale.set(1 + bounce * 0.02, 1 - bounce * 0.035, 1);
    sack.rotation.x = 0.22 + Math.sin(t * 11 + 0.7) * 0.08 * sp * ground - st.air * 0.2;
    sack.rotation.z = -st.lean * 0.15;
    sack.position.y = 0.3 + Math.abs(Math.sin(t * 11)) * 0.025 * sp * ground + st.air * 0.04;
    gifts.visible = !puppyInBag.visible;
    if (puppyInBag.visible) {
      puppyInBag.rotation.z = Math.sin(t * 3) * 0.15;
      puppyInBag.position.y = 0.27 + Math.abs(Math.sin(t * 5)) * 0.015;
      for (const e of pup.ears) e.rotation.z = e.userData.s * (0.15 + Math.sin(t * 6 + e.userData.s) * 0.12 + sp * 0.3);
      pup.eyes.scale.y = pupBlink(dt);
      pup.tongue.visible = sp > 0.3;
    }

    // face: blink, squeeze shut on a crash, happy squint while waving
    eyes.scale.y = blink(dt) * (1 - st.crash * 0.85) * (1 - st.wave * 0.25);
    mouthO.visible = st.crash > 0.5;
    mouth.visible = !mouthO.visible;
  }
  update(0, {});
  return { group, parts, update };
}

// ===========================================================================
// NPCs: one soft doll, dressed per kind.
// ===========================================================================
const N_HIP = 0.3, N_NECK = 0.4, N_HR = 0.27, N_HC = N_HR * 0.86, N_ARM = [0.235, 0.33];
const N_EYE_P = -0.07, N_MOUTH_P = -0.34;
const coatPts = (B, long) => (long
  ? [[0, -0.25], [B * 1.02, -0.255], [B * 1.1, -0.215], [B * 1.05, -0.09], [B * 1.0, 0.03], [B * 0.96, 0.14], [B * 0.86, 0.24], [B * 0.66, 0.32], [B * 0.36, 0.385], [0, 0.405]]
  : [[0, -0.13], [B * 0.9, -0.135], [B * 1.0, -0.1], [B * 1.02, 0.0], [B * 0.98, 0.12], [B * 0.88, 0.23], [B * 0.68, 0.32], [B * 0.36, 0.385], [0, 0.405]]);
const hemY = (long) => (long ? -0.24 : -0.125);
const hemR = (B, long) => (long ? B * 1.06 : B * 0.96);
/** coat radius at body height y (rough, for placing things on the coat) */
function coatR(B, long, y) {
  const pts = coatPts(B, long);
  for (let i = 1; i < pts.length; i++) if (y <= pts[i][1]) { const [r0, y0] = pts[i - 1], [r1, y1] = pts[i]; return lerp(r0, r1, (y - y0) / (y1 - y0 || 1)); }
  return 0;
}
const hc = [0, N_HC, 0];

const NPC_LOOK = {
  apa: { u: 1.06, head: 1.0, B: 0.335, long: true, coat: PAL.giftRed, trim: PAL.fur, pants: PAL.chapanDark, boots: PAL.woodDark, mitten: PAL.fur, seed: 1, furBoots: true },
  boy: { u: 0.8, head: 1.12, B: 0.28, long: false, coat: PAL.giftGreen, trim: PAL.fur, pants: PAL.chapanDark, boots: PAL.woodDark, mitten: PAL.giftRed, seed: 2, furBoots: true },
  girl: { u: 0.78, head: 1.12, B: 0.28, long: false, flare: true, coat: PAL.garlandA, trim: PAL.fur, pants: PAL.chapanDark, boots: PAL.woodLight, mitten: PAL.fur, seed: 3, furBoots: true },
  miner: { u: 1.2, head: 0.95, B: 0.31, long: false, coat: PAL.tangerine, trim: PAL.silver, pants: PAL.pole, boots: PAL.pole, mitten: PAL.woodDark, seed: 4 },
  akshakar: { u: 1.12, head: 0.98, B: 0.27, long: true, coat: PAL.akshakar, trim: PAL.fur, pants: PAL.silver, boots: PAL.fur, mitten: PAL.silver, seed: 5 },
  skier: { u: 1.12, head: 0.95, B: 0.27, long: false, coat: PAL.garlandB, trim: PAL.chapan, pants: PAL.chapanDark, boots: PAL.pole, mitten: PAL.giftRed, seed: 6, ski: true },
};

// --- base doll pieces -------------------------------------------------------
function baseLegs(put, L) {
  const pants = C(L.pants), boots = C(L.boots);
  if (L.ski) {
    // knees bent in a ski stance, skis flat on the snow
    for (const s of [-1, 1]) {
      const x = s * 0.1;
      limb(put, pants, [x, N_HIP - 0.02, 0.03], [x, 0.19, -0.09], 0.062);
      limb(put, pants, [x, 0.19, -0.09], [x, 0.11, 0.0], 0.058);
      put(rbox(0.13, 0.13, 0.24, 0.045), boots, [x, 0.095, -0.01]);
      put(rbox(0.1, 0.03, 1.36, 0.012), C(PAL.chapan), [x, 0.015, -0.03]);
      put(rbox(0.1, 0.03, 0.17, 0.012), C(PAL.chapan), [x, 0.05, -0.76], [0.5, 0, 0]);
      put(rbox(0.03, 0.006, 1.0, 0.0025), C(PAL.uiInk), [x, 0.0325, 0.02]);
    }
    return;
  }
  for (const s of [-1, 1]) {
    const x = s * 0.1;
    put(capsule(0.064, 0.12, 6, 14), pants, [x, 0.2, 0]);
    put(ball(0.084, 22, 16), boots, [x, 0.062, -0.03], null, [1, 0.76, 1.38]);
    put(capsule(0.07, 0.035, 6, 16), boots, [x, 0.11, 0.0]);
    if (L.furBoots) put(ring(0.066, 0.028, 10, 26), C(PAL.fur), [x, 0.15, 0.0], [HALF_PI, 0, 0]);
  }
}
function baseBody(put, L) {
  const coat = C(L.coat), trim = C(L.trim);
  const pts = coatPts(L.B, L.long);
  if (L.flare) { pts[1][0] *= 1.12; pts[2][0] *= 1.1; }
  put(lathe(`coat${L.B},${L.long},${!!L.flare}`, pts), coat);
  put(ring(hemR(L.B, L.long) * (L.flare ? 1.1 : 1), 0.04, 12, 44), trim, [0, hemY(L.long), 0], [HALF_PI, 0, 0]);
}
function baseHead(put, L) {
  const skin = C(PAL.skin);
  put(ball(N_HR, 36, 28), skin, hc);
  for (const s of [-1, 1]) put(ball(0.05, 16, 12), skin, onFace(N_HR, s * 1.5, -0.06, -0.012, hc), null, [0.6, 1, 0.9]);
  put(ball(0.026, 14, 10), skin, onFace(N_HR, 0, -0.17, -0.006, hc), null, [1.15, 0.9, 0.9]);
  cheeksInto(put, N_HR, 0.6, -0.2, 0.056, hc);
}
function baseEyes(put) {
  eyesInto(put, { R: N_HR, yaw: 0.34, pitch: N_EYE_P, size: 0.041, eyeY: N_HR * Math.sin(N_EYE_P) });
}
function baseMouth(put) { put(ring(0.025, 0.0072, 8, 20, Math.PI * 0.72), C(PAL.toyMouth), [0, 0.008, -0.004], [0, 0, Math.PI * 1.14]); }
function baseMouthOpen(put) {
  put(bowl(0.03, 20, 10), C(PAL.toyMouth), [0, 0, 0], null, [1.1, 1.15, 0.3]);
  put(ball(0.016, 12, 8), C(PAL.tongue), [0, -0.022, -0.006], null, [1.25, 0.55, 0.4]);
}
function baseArm(put, L) {
  put(capsule(0.064, 0.15, 8, 16), C(L.coat), [0, -0.09, 0]);
  put(ring(0.058, 0.03, 10, 26), C(L.trim), [0, -0.215, 0], [HALF_PI, 0, 0]);
}

/** soft beanie (lathe) sitting on the head, with a rolled band and pompom */
function beanie(put, color, band, pom, pomR = 0.075, tall = 1) {
  const R = N_HR;
  put(lathe(`beanie${tall}`, [[R * 1.035, R * 0.18], [R * 1.045, R * 0.42], [R * 0.92, R * 0.78 * tall], [R * 0.62, R * 1.03 * tall], [0, R * 1.16 * tall]]), C(color), hc);
  put(ring(R * 1.0, 0.046, 12, 40), C(band), [0, N_HC + R * 0.22, 0], [HALF_PI + 0.05, 0, 0]);
  if (pom) put(ball(pomR, 20, 16), C(pom), [0, N_HC + R * 1.16 * tall + pomR * 0.55, 0]);
}

const NPC_DRESS = {
  apa: {
    head(put) {
      const R = N_HR, scarf = C(PAL.fur), gold = C(PAL.ornament);
      // white kimeshek: hood over the head and shoulders, a soft rim around the face
      put(ball(R * 1.12, 32, 24), scarf, [0, N_HC + 0.03, 0.075]);
      put(ring(R * 0.8, 0.045, 14, 44), scarf, [0, N_HC - 0.005, -R * 0.56], [0.08, 0, 0]);
      put(ring(R * 0.8 + 0.043, 0.009, 8, 44), gold, [0, N_HC - 0.005, -R * 0.53], [0.08, 0, 0]);
      put(ball(R * 1.02, 28, 20), scarf, [0, N_HC - 0.2, 0.08], null, [1.28, 0.7, 1.02]);
      put(ball(0.05, 16, 12), scarf, [0, N_HC - R * 0.98, -R * 0.42]);
      // round gold glasses
      for (const s of [-1, 1]) put(ring(0.05, 0.0075, 8, 30), gold, onFace(R, s * 0.34, N_EYE_P, 0.022, hc), faceQ(s * 0.34, N_EYE_P));
      put(capsule(0.006, 0.05, 4, 8), gold, onFace(R, 0, N_EYE_P + 0.03, 0.026, hc), qMul(faceQ(0, N_EYE_P), qRoll(HALF_PI)));
    },
    body(put, L) {
      const gold = C(PAL.ornament);
      // cream apron with a gold band, gold buttons above it
      put(lathe('apaApron', coatPts(L.B * 1.025, true).slice(1, 6), 28, Math.PI - 0.48, 0.96, 20), C(PAL.felt));
      put(lathe('apaApronBand', [[L.B * 1.13, -0.19], [L.B * 1.12, -0.16]], 28, Math.PI - 0.48, 0.96, 4), gold);
      for (let i = 0; i < 3; i++) {
        const y = 0.13 + i * 0.075;
        put(ball(0.018, 12, 10), gold, [0, y, -coatR(L.B, true, y) - 0.004]);
      }
      put(ring(coatR(L.B, true, hemY(true) + 0.05) + 0.006, 0.009, 8, 44), gold, [0, hemY(true) + 0.05, 0], [HALF_PI, 0, 0]);
    },
  },
  boy: {
    head(put) { beanie(put, PAL.giftRed, PAL.fur, PAL.fur, 0.08); },
    body(put, L) {
      const scarf = C(PAL.giftGold), stripe = C(PAL.giftRed);
      put(ring(0.155, 0.052, 12, 36), scarf, [0, 0.37, 0], [HALF_PI, 0, 0]);
      // knitted scarf end hanging over the coat, red stripes and a fringe
      const zf = (y) => -coatR(L.B, false, y) - 0.022;
      put(rbox(0.085, 0.17, 0.035, 0.016), scarf, [0.085, 0.25, zf(0.25)], [0.32, 0, 0.12]);
      for (const y of [0.22, 0.27]) put(rbox(0.088, 0.016, 0.038, 0.006), stripe, [0.085 - (0.25 - y) * 0.12, y, zf(y) - 0.002], [0.32, 0, 0.12]);
      for (let i = 0; i < 4; i++) put(capsule(0.008, 0.025, 3, 6), scarf, [0.06 + i * 0.016, 0.155, zf(0.155) - 0.02], [0.32, 0, 0.12]);
      for (let i = 0; i < 2; i++) put(capsule(0.012, 0.035, 4, 8), C(PAL.woodLight), [0, 0.06 + i * 0.09, -coatR(L.B, false, 0.06 + i * 0.09) - 0.006], [0, 0, HALF_PI]);
    },
  },
  girl: {
    head(put) {
      const R = N_HR, hair = C(PAL.woodDark), bob = C(PAL.garlandB);
      put(ball(R * 1.05, 32, 24), hair, [0, N_HC + 0.02, 0.045]);
      // two braids over the shoulders with yellow bobbles
      for (const s of [-1, 1]) {
        for (let k = 0; k < 5; k++) put(ball(0.05 - k * 0.004, 16, 12), hair, [s * (R * 0.9 - k * 0.012), N_HC - 0.08 - k * 0.062, 0.02 - k * 0.022], null, [1, 1.2, 1]);
        put(ball(0.03, 14, 10), bob, [s * (R * 0.9 - 0.06), N_HC - 0.08 - 5 * 0.062 + 0.02, 0.02 - 5 * 0.022]);
      }
      beanie(put, PAL.giftTeal, PAL.fur, PAL.fur, 0.095, 1.05);
    },
    body(put, L) {
      put(ring(0.16, 0.05, 12, 36), C(PAL.fur), [0, 0.375, 0], [HALF_PI, 0, 0]);
      for (let i = 0; i < 2; i++) { const y = 0.05 + i * 0.09; put(ball(0.02, 12, 10), C(PAL.ornament), [0, y, -coatR(L.B, false, y) - 0.004]); }
    },
  },
  miner: {
    head(put) {
      const R = N_HR, hard = C(PAL.giftGold), ink = C(PAL.pole), tache = C(PAL.woodDark);
      put(lathe('hardhat', [[R * 1.07, R * 0.26], [R * 1.08, R * 0.5], [R * 0.92, R * 0.86], [R * 0.52, R * 1.1], [0, R * 1.17]]), hard, hc);
      put(rod(R * 1.24, R * 1.26, 0.024, 44), hard, [0, N_HC + R * 0.27, -0.025]);
      put(capsule(0.024, R * 1.25, 6, 12), hard, [0, N_HC + R * 1.1, 0.01], [HALF_PI, 0, 0]);
      put(rod(0.05, 0.056, 0.065, 20), ink, [0, N_HC + R * 0.62, -R * 1.0], [HALF_PI, 0, 0]);
      put(rod(0.042, 0.042, 0.012, 20), glow(PAL.windowGlow, 2.8), [0, N_HC + R * 0.62, -R * 1.0 - 0.036], [HALF_PI, 0, 0]);
      // a proper miner's moustache
      for (const s of [-1, 1]) put(ball(0.046, 16, 12), tache, onFace(R, s * 0.11, -0.25, 0.006, hc), [0, s * 0.3, s * 0.28], [1.45, 0.62, 0.8]);
    },
    body(put, L) {
      const silver = C(PAL.silver), blk = C(PAL.pole), wht = C(PAL.fur), org = C(PAL.tangerine);
      for (const y of [-0.02, 0.12]) put(ring(coatR(L.B, false, y) + 0.004, 0.016, 8, 44), silver, [0, y, 0], [HALF_PI, 0, 0]);
      // «Шахтёр» scarf: orange, black, white
      put(ring(0.16, 0.054, 12, 36), blk, [0, 0.37, 0], [HALF_PI, 0, 0]);
      const cols = [org, blk, wht, org, blk];
      cols.forEach((m, i) => {
        const y = 0.3 - i * 0.055;
        put(rbox(0.09, 0.056, 0.03, 0.012), m, [0.085, y, -coatR(L.B, false, y) - 0.02], [0.12, 0, 0.16]);
      });
    },
    arm(put) { put(ring(0.067, 0.013, 8, 24), C(PAL.silver), [0, -0.15, 0], [HALF_PI, 0, 0]); },
  },
  akshakar: {
    head(put) {
      const R = N_HR, hair = C(PAL.woodDark), fur = C(PAL.fur), silver = C(PAL.silver);
      put(ball(R * 1.04, 32, 24), hair, [0, N_HC + 0.015, 0.04]);
      // tall white fur hat with a silver band and ornament
      put(lathe('akshakarHat', [[R * 1.09, R * 0.24], [R * 1.14, R * 0.55], [R * 1.08, R * 0.95], [R * 0.82, R * 1.24], [R * 0.4, R * 1.4], [0, R * 1.44]]), fur, hc);
      put(ring(R * 1.12, 0.012, 8, 44), silver, [0, N_HC + R * 0.38, 0], [HALF_PI, 0, 0]);
      qoshqar(put, silver, M4(onFace(R * 1.14, 0, 0.62, 0, hc), [-0.35, Math.PI, 0, 'YXZ']), 1.9);
      put(ball(0.045, 16, 12), C(PAL.akshakar), [0, N_HC + R * 1.46, 0]);
      // long braid down the back, silver tie and tassel
      for (let k = 0; k < 8; k++) put(ball(0.052 - k * 0.003, 16, 12), hair, [0, N_HC - 0.1 - k * 0.078, R * 0.86 + k * 0.014], [0.2, 0, 0], [1, 1.25, 0.9]);
      put(ring(0.03, 0.012, 8, 18), silver, [0, N_HC - 0.1 - 8 * 0.078 + 0.03, R * 0.86 + 8 * 0.014], [HALF_PI, 0, 0]);
      put(ball(0.035, 14, 10), hair, [0, N_HC - 0.1 - 8 * 0.078 - 0.015, R * 0.86 + 8 * 0.014], null, [0.9, 1.3, 0.9]);
      for (const s of [-1, 1]) put(ball(0.014, 10, 8), silver, onFace(R, s * 1.5, -0.3, 0.005, hc));
    },
    body(put, L) {
      const silver = C(PAL.silver);
      put(lathe('akshakarPlacket', coatPts(L.B * 1.012, true), 6, Math.PI - 0.035, 0.07, 22), silver);
      put(ring(coatR(L.B, true, hemY(true) + 0.055) + 0.006, 0.012, 8, 44), silver, [0, hemY(true) + 0.055, 0], [HALF_PI, 0, 0]);
      put(ring(coatR(L.B, true, 0.03) + 0.006, 0.016, 8, 44), silver, [0, 0.03, 0], [HALF_PI, 0, 0]);
      put(ring(0.15, 0.05, 12, 36), C(PAL.fur), [0, 0.375, 0], [HALF_PI, 0, 0]);
    },
  },
  skier: {
    head(put) {
      const R = N_HR;
      put(lathe('helmet', [[R * 1.06, R * 0.2], [R * 1.08, R * 0.5], [R * 0.93, R * 0.88], [R * 0.52, R * 1.1], [0, R * 1.16]]), C(PAL.giftTeal), hc);
      // goggles pushed up on the helmet: dark frame, orange mirror lens, a glint
      put(ring(R * 1.075, 0.015, 8, 44), C(PAL.pole), [0, N_HC + R * 0.55, 0], [HALF_PI + 0.06, 0, 0]);
      put(rbox(0.22, 0.095, 0.05, 0.04), C(PAL.pole), onFace(R * 1.08, 0, 0.56, 0.0, hc), faceQ(0, 0.56));
      put(rbox(0.19, 0.07, 0.04, 0.032), C(PAL.fire), onFace(R * 1.08, 0, 0.56, 0.012, hc), faceQ(0, 0.56));
      put(ball(0.012, 8, 6), SPARK(), onFace(R * 1.08, -0.16, 0.6, 0.034, hc));
    },
    body(put, L) {
      put(lathe('skierZip', coatPts(L.B * 1.01, false), 4, Math.PI - 0.02, 0.04, 20), C(PAL.pole));
      put(ring(0.15, 0.045, 12, 36), C(PAL.chapan), [0, 0.375, 0], [HALF_PI, 0, 0]);
    },
    pole(put) { buildPole(put, 0.78); },
  },
};

export function createNPC(kind = 'skier') {
  const k = NPC_LOOK[kind] ? kind : 'skier';
  const L = NPC_LOOK[k], D = NPC_DRESS[k];
  const group = new THREE.Group();
  group.name = `NPC_${k}`;
  const rig = joint(group);
  rig.scale.setScalar(L.u);
  attach(joint(rig), `npc/${k}/legs`, (put) => baseLegs(put, L));
  const body = attach(joint(rig, 0, N_HIP, 0), `npc/${k}/body`, (put) => { baseBody(put, L); D.body?.(put, L); });
  const head = attach(joint(body, 0, N_NECK - 0.02, 0), `npc/${k}/head`, (put) => { baseHead(put, L); D.head?.(put, L); });
  head.scale.setScalar(L.head);
  const eyes = attach(joint(head, 0, N_HC + N_HR * Math.sin(N_EYE_P), 0), 'npc/eyes', baseEyes);
  const mouthJ = joint(head, ...onFace(N_HR, 0, N_MOUTH_P, 0, hc));
  mouthJ.quaternion.copy(faceQ(0, N_MOUTH_P));
  attach(mouthJ, 'npc/mouth', baseMouth);
  const smile = mouthJ.children[0];
  const mouthOpen = attach(joint(mouthJ, 0, 0.006, -0.002), 'npc/mouthOpen', baseMouthOpen);
  const arms = [], hands = [];
  for (const s of [-1, 1]) {
    const arm = attach(joint(body, s * N_ARM[0], N_ARM[1], 0), `npc/${k}/arm`, (put) => { baseArm(put, L); D.arm?.(put, L); });
    arm.rotation.z = s * 0.28;
    const hand = attach(joint(arm, 0, -0.265, 0), `npc/${k}/hand${s}`, buildMitten(s, L.mitten, 0.072));
    if (D.pole) attach(joint(hand, 0, -0.01, 0), `npc/${k}/pole`, (put) => D.pole(put, L));
    arms.push(arm); hands.push(hand);
  }
  const poles = D.pole ? hands.map((h) => h.children[h.children.length - 1]) : null;
  const skier = !!L.ski;
  const seed = L.seed * 1.7 + Math.random() * 4;
  const st = { happy: 0, talk: 0 };
  const blink = blinker();
  function update(dt = 0, s = {}) {
    dt = clamp(dt || 0, 0, 0.1);
    const t = (s.t ?? 0) + seed;
    const kk = 1 - Math.exp(-dt * 8);
    st.happy += ((s.happy ? 1 : 0) - st.happy) * kk;
    st.talk += ((s.talking ? 1 : 0) - st.talk) * kk;
    const h = st.happy, tk = st.talk, b = Math.sin(t * 2.1);
    // hop with a soft squash on landing
    const hop = Math.abs(Math.sin(t * 6.5));
    const squash = h * Math.pow(1 - hop, 4) * 0.09;
    rig.position.y = h * hop * 0.2 * L.u;
    rig.scale.set(L.u * (1 + squash * 0.6), L.u * (1 - squash), L.u * (1 + squash * 0.6));
    body.scale.set(1 + b * 0.012, 1 + b * 0.022, 1 + b * 0.012);
    body.rotation.set(skier ? -0.22 + h * 0.18 : 0, 0, Math.sin(t * 1.1) * 0.035 * (1 - h));
    head.rotation.set(
      (skier ? 0.18 - h * 0.15 : 0) + tk * Math.sin(t * 9) * 0.13 - h * 0.12,
      tk * Math.sin(t * 2.7) * 0.2 + Math.sin(t * 0.45) * 0.18 * (1 - tk) * (1 - h),
      Math.sin(t * 1.3) * 0.06,
    );
    // arms: rest by the sides (or poles forward), wave both when happy, gesture when talking
    const wave = Math.sin(t * 12) * 0.35;
    const restX = skier ? 0.55 : 0, restZ = skier ? 0.3 : 0.28;
    arms[1].rotation.set(lerp(restX, 0.1, h) + tk * (0.7 + Math.sin(t * 5) * 0.3), 0, lerp(restZ, 2.5 + wave, h));
    arms[0].rotation.set(lerp(restX, 0.1, h), 0, lerp(-restZ, -2.5 - wave, h));
    if (poles) for (let i = 0; i < 2; i++) {
      const sx = i ? 1 : -1;
      aimPole(poles[i], [body, arms[i]], lerp(sx * 0.15, sx * 0.3, h), lerp(-1, 1, h), lerp(0.45, 0.1, h));
    }
    const open = Math.max(h * 0.85, tk * (0.25 + 0.6 * Math.abs(Math.sin(t * 11))));
    mouthOpen.visible = open > 0.06;
    mouthOpen.scale.set(1, Math.max(0.05, open), 1);
    smile.visible = open < 0.3;
    eyes.scale.y = blink(dt) * (1 - h * 0.4);
  }
  update(0, {});
  return { group, update };
}

// ===========================================================================
// Bublik: a round ginger puppy, big head, floppy ears, wagging tail. Faces -Z.
// ===========================================================================
let toyPup = false;
/** characters.js switches the puppy (models.createPuppy) to the toy one */
export function setToyPuppy(on) { toyPup = !!on; }
export function toyPuppyOn() { return toyPup; }

export function createPuppy() {
  const group = new THREE.Group();
  group.name = 'Puppy';
  const rig = joint(group);
  const body = attach(joint(rig, 0, 0.19, 0.03), 'pup/body', (put) => {
    const fur = C(PAL.pup), cream = C(PAL.pupCream);
    put(ball(0.12, 28, 20), fur, [0, 0, 0], null, [0.95, 0.9, 1.3]);
    put(ball(0.085, 22, 16), cream, [0, -0.005, -0.105], null, [1, 1.1, 0.8]);
    put(ball(0.08, 22, 16), cream, [0, -0.055, 0.0], null, [1.05, 0.6, 1.4]);
  });
  const legs = [];
  for (const [x, z] of [[-0.062, -0.095], [0.062, -0.095], [-0.062, 0.1], [0.062, 0.1]]) {
    const leg = attach(joint(body, x, -0.06, z), 'pup/leg', (put) => {
      put(capsule(0.035, 0.05, 6, 12), C(PAL.pup), [0, -0.045, 0]);
      put(ball(0.041, 16, 12), C(PAL.pupCream), [0, -0.1, -0.012], null, [1, 0.7, 1.25]);
    });
    legs.push(leg);
  }
  const neck = joint(body, 0, 0.065, -0.13);
  attach(neck, 'pup/collar', buildPupCollar);
  const pup = pupHead(neck);
  const tail = attach(joint(body, 0, 0.05, 0.15), 'pup/tail', (put) => {
    put(capsule(0.025, 0.07, 6, 12), C(PAL.pup), [0, 0.045, 0.02], [0.5, 0, 0]);
    put(ball(0.034, 14, 10), C(PAL.pupCream), [0, 0.095, 0.045]);
  });
  const st = { run: 0 };
  const blink = blinker();
  function update(dt = 0, s = {}) {
    dt = clamp(dt || 0, 0, 0.1);
    const t = s.t ?? 0;
    st.run += ((s.running ? 1 : 0) - st.run) * (1 - Math.exp(-dt * 8));
    const r = st.run, f = 14;
    tail.rotation.set(-0.3 + r * 0.4, 0, Math.sin(t * (13 + 9 * r)) * 0.7);
    rig.position.y = r * Math.abs(Math.sin(t * f)) * 0.06;
    rig.rotation.x = r * Math.sin(t * f) * 0.08;
    body.scale.set(1, 1 + Math.sin(t * 2.4) * 0.02 * (1 - r), 1);
    legs.forEach((L, i) => { L.rotation.x = r * Math.sin(t * f + (i % 2 ? Math.PI : 0) + (i > 1 ? 0.5 : 0)) * 0.8; });
    pup.head.rotation.set((1 - r) * Math.sin(t * 0.9) * 0.08 - r * 0.1, (1 - r) * Math.sin(t * 0.6) * 0.25, (1 - r) * Math.sin(t * 1.7) * 0.2);
    for (const e of pup.ears) e.rotation.set(-r * 0.6 * Math.abs(Math.sin(t * f)), 0, e.userData.s * (0.12 + r * 0.45 * Math.abs(Math.sin(t * f)) + Math.sin(t * 2 + e.userData.s) * 0.06));
    pup.tongue.visible = r > 0.3;
    pup.eyes.scale.y = blink(dt);
  }
  update(0, {});
  return { group, update };
}
