// Arches (қақпа): 60 numbered festive gates over the Shymbulak run, fewer on the shorter maps.
// Handmade look: wooden posts wrapped in red felt with the qoshqar-muiz ornament, ram-horn curls,
// a shanyrak crown with gold rays, a felt number plate and warm bulbs (emissive only, no lights).
// Everything is instanced (one draw call per part for all arches); nothing casts shadows.
// Riding through an arch = a level. Missed arches stay dark. Friendly movers (rolling snowballs,
// a skier crossing, a swaying sign) stand before the later arches; they only bump, never knock down.
import * as THREE from 'three';
import { PAL, mat } from './palette.js';
import { mulberry32, clamp } from './Track.js';
import { createNPC } from './characters.js';
import { levelParams, LEVEL_COUNT } from '../game/Levels.js';
import { t as tr } from '../ui/i18n.js';

const RISE = 0.9;          // beam arc rise, m
const BEAM_Y = 5.42;       // beam centre height at the posts
const POST_HALF = 0.28;    // half thickness of a post
const PLATE_Y = 4.85;      // number plate centre
const CROWN_Y = 7.2;       // shanyrak centre
const BULBS_BEAM = 21, BULBS_POST = 7, BULBS = BULBS_BEAM + BULBS_POST * 2;
const ROPE = 2.9;          // swaying sign: rope length
const WARM = [PAL.lantern, PAL.garlandB, PAL.garlandA, PAL.windowGlow];

const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion(), _qy = new THREE.Quaternion();
const _ax = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const _c = new THREE.Color();
const _pose = { x: 0, y: 0, z: 0, s: 0, u: 0, cyc: 0, k: 1, dir: 1, low: 0 };
const smooth = (x) => x * x * (3 - 2 * x);
const frac = (x) => x - Math.floor(x);

// ---------------------------------------------------------------- layout
/** Where the arches stand. Called by Level once the spine is placed. Returns null when this mode has none. */
export function planArches(level) {
  const { map, track: t, mode } = level;
  if (mode !== 'story' && mode !== 'arches') return null;
  const L = map.length;
  const N = map.id === 'shymbulak' ? LEVEL_COUNT : Math.max(10, Math.round((LEVEL_COUNT * L) / 5800));
  const s0 = 70, s1 = L - 60;
  // keep-out: kicker flights, the gully cornice, named gates, fork noses and ends, house doors
  const keep = [];
  for (const f of level.fixed) {
    if (f.type === 'kicker') keep.push([f.s - 8, f.s + f.L + 38]);
    else if (f.type === 'gate') keep.push([f.s - 16, f.s + 16]);
    else if (f.type === 'ring') keep.push([f.s - 10, f.s + 10]);
    else if (f.type === 'quest') keep.push([f.s - 12, f.s + 12]);
  }
  for (const lp of t.lips) keep.push([lp.s - 30, lp.s + 115]);
  for (const f of t.forks) { keep.push([f.s0 - 12, f.s0 + 88]); keep.push([f.s1 - 128, f.s1 + 10]); }
  for (const h of level.houses) keep.push([h.s - 32, h.s + 46]);
  const blocked = (s) => keep.find(([a, b]) => s > a && s < b);
  const S = [];
  for (let n = 1; n <= N; n++) {
    let s = s0 + ((n - 1) * (s1 - s0)) / (N - 1);
    for (let k = 0; k < 6; k++) {
      const b = blocked(s);
      if (!b) break;
      // to the nearer free edge (forward when the run would get too tight)
      const back = b[0] - 1, fwd = b[1] + 1;
      s = s - back < fwd - s && (!S.length || back - S[S.length - 1] > 48) ? back : fwd;
    }
    if (S.length && s < S[S.length - 1] + 48) s = S[S.length - 1] + 48;
    S.push(Math.min(s, s1 + 20));
  }
  const levels = [];
  let prevS = 24;
  S.forEach((s, i) => {
    const n = i + 1;
    const p = levelParams(n, N);
    const w0 = t.halfWidthBase(s);
    // lanes at this s: the main line plus one per fork island
    const lanes = [0];
    for (const f of t.forks) if (t.islandHW(f, s) > 0.3) lanes.push(f.side);
    const gates = lanes.map((lane) => {
      let lo = -w0, hi = w0;
      for (const f of t.forks) {
        const hw = t.islandHW(f, s);
        if (hw <= 0.3) continue;
        const uc = t.islandU(f, s);
        if (lane === 0) { if (f.side < 0) lo = Math.max(lo, uc + hw); else hi = Math.min(hi, uc - hw); }
        else if (lane === f.side) { if (lane < 0) hi = uc - hw; else lo = uc + hw; }
      }
      const w = Math.max(5.5, Math.min(p.opening, hi - lo - 5));
      let u = lane ? t.laneU(lane, s) : clamp(0, lo + w / 2 + 2.5, hi - w / 2 - 2.5);
      // story: the arch before / after a house leans toward its door, so both fit one line
      if (mode === 'story' && lanes.length === 1) {
        for (const h of level.houses) {
          const ds = s - h.s;
          const k = ds < -30 && ds > -150 ? 0.42 : ds > 44 && ds < 120 ? 0.3 : 0;
          if (k) u = h.u * k;
        }
        u = clamp(u, -w0 + w / 2 + 3, w0 - w / 2 - 3);
      }
      return { n, lane, s, u, w };
    });
    levels.push({ n, s, p, gates, len: s - prevS, state: 0 });
    prevS = s;
  });
  return { N, levels };
}

// ---------------------------------------------------------------- shared assets (built once)
let ASSETS = null;
function feltTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  const css = (v) => '#' + new THREE.Color(v).getHexString();
  g.fillStyle = css(PAL.feltOrnament); g.fillRect(0, 0, 128, 256);
  // cream stitches top and bottom
  g.fillStyle = css(PAL.felt);
  for (let x = 4; x < 128; x += 14) { g.fillRect(x, 10, 8, 4); g.fillRect(x, 242, 8, 4); }
  // qoshqar-muiz: a stem with two ram horns curling outward, twice
  g.strokeStyle = css(PAL.ornament); g.lineWidth = 9; g.lineCap = 'round'; g.lineJoin = 'round';
  for (const cy of [80, 176]) {
    g.beginPath(); g.moveTo(64, cy + 36); g.lineTo(64, cy); g.stroke();
    for (const sd of [-1, 1]) {
      g.beginPath();
      for (let i = 0; i <= 30; i++) {
        const u = i / 30, a = Math.PI + u * Math.PI * 2.2, r = 24 * (1 - u * 0.7);
        const x = 64 + sd * 24 + sd * Math.cos(a) * r, y = cy + Math.sin(a) * r;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}
/** the same felt for the beam: horns side by side, tiles along the beam */
function bandTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  const css = (v) => '#' + new THREE.Color(v).getHexString();
  g.fillStyle = css(PAL.feltOrnament); g.fillRect(0, 0, 256, 64);
  g.fillStyle = css(PAL.ornament); g.fillRect(0, 3, 256, 4); g.fillRect(0, 57, 256, 4);
  g.strokeStyle = css(PAL.felt); g.lineWidth = 5; g.lineCap = 'round';
  for (const cx of [64, 192]) {
    for (const sd of [-1, 1]) {
      g.beginPath();
      for (let i = 0; i <= 26; i++) {
        const u = i / 26, a = Math.PI + u * Math.PI * 2.2, r = 15 * (1 - u * 0.7);
        const x = cx + sd * 15 + sd * Math.cos(a) * r, y = 34 + Math.sin(a) * r;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    g.fillStyle = css(PAL.ornament);
    g.beginPath(); g.moveTo(cx + 64, 20); g.lineTo(cx + 72, 32); g.lineTo(cx + 64, 44); g.lineTo(cx + 56, 32); g.closePath(); g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}
/** 8 x 8 atlas of felt number plates 1..64 */
function plateAtlas() {
  const W = 160, H = 100;
  const c = document.createElement('canvas'); c.width = W * 8; c.height = H * 8;
  const g = c.getContext('2d');
  const css = (v) => '#' + new THREE.Color(v).getHexString();
  for (let i = 0; i < 64; i++) {
    const x = (i % 8) * W, y = Math.floor(i / 8) * H;
    g.fillStyle = css(PAL.felt); g.fillRect(x, y, W, H);
    g.fillStyle = css(PAL.feltOrnament); g.fillRect(x, y, W, 9); g.fillRect(x, y + H - 9, W, 9);
    // stitches and gold corner diamonds
    g.fillStyle = css(PAL.ribbon);
    for (let k = x + 6; k < x + W - 6; k += 12) { g.fillRect(k, y + 3, 6, 2); g.fillRect(k, y + H - 5, 6, 2); }
    g.fillStyle = css(PAL.ornament);
    for (const [dx, dy] of [[14, 22], [W - 14, 22], [14, H - 22], [W - 14, H - 22]]) {
      g.beginPath(); g.moveTo(x + dx, y + dy - 7); g.lineTo(x + dx + 6, y + dy); g.lineTo(x + dx, y + dy + 7); g.lineTo(x + dx - 6, y + dy); g.closePath(); g.fill();
    }
    g.fillStyle = css(PAL.chapanDark);
    g.font = '800 64px "Unbounded Variable", "Nunito Variable", system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(i + 1), x + W / 2, y + H / 2 + 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}
function merge(list) {
  // tiny merge: non-indexed position + normal + uv
  let n = 0;
  const parts = list.map(([geo, m4]) => { const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m4); n += g.attributes.position.count; return g; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  let o = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    o += g.attributes.position.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.computeBoundingSphere();
  return out;
}
const at = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
/** a curved beam over a unit span (x in -0.5..0.5); y is absolute so scaling x keeps the rise */
function beamGeo(y0, h, d, rise, frontOnly = false, repeat = 1) {
  const seg = 18, pos = [], nor = [], uv = [];
  const P = (xu, dy, dz) => [xu, y0 + rise * Math.cos(Math.PI * xu) + dy, dz];
  const quad = (a, b, c, e, n) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...e); for (let i = 0; i < 6; i++) nor.push(...n);
    const U = (p) => (p[0] + 0.5) * repeat, V = (p) => (p[1] - y0 - rise * Math.cos(Math.PI * p[0])) / h + 0.5;
    for (const p of [a, b, c, a, c, e]) uv.push(U(p), V(p));
  };
  for (let i = 0; i < seg; i++) {
    const a = -0.5 + i / seg, b = -0.5 + (i + 1) / seg;
    const ny = 1, nz = 1;
    if (frontOnly) { quad(P(a, -h / 2, d / 2), P(b, -h / 2, d / 2), P(b, h / 2, d / 2), P(a, h / 2, d / 2), [0, 0, nz]); continue; }
    // counter-clockwise seen from outside: top, bottom, front (+z, toward the rider), back
    quad(P(a, h / 2, d / 2), P(b, h / 2, d / 2), P(b, h / 2, -d / 2), P(a, h / 2, -d / 2), [0, ny, 0]);
    quad(P(a, -h / 2, -d / 2), P(b, -h / 2, -d / 2), P(b, -h / 2, d / 2), P(a, -h / 2, d / 2), [0, -ny, 0]);
    quad(P(a, -h / 2, d / 2), P(b, -h / 2, d / 2), P(b, h / 2, d / 2), P(a, h / 2, d / 2), [0, 0, nz]);
    quad(P(b, -h / 2, -d / 2), P(a, -h / 2, -d / 2), P(a, h / 2, -d / 2), P(b, h / 2, -d / 2), [0, 0, -nz]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return g;
}
function hornGeo() {
  // ram horn (qoshqar-muiz) curling outward from the post top, authored for the right post
  const C = new THREE.Vector2(0.42, BEAM_Y + 0.32);
  const pts = [];
  for (let i = 0; i <= 26; i++) {
    const u = i / 26, a = Math.PI + 0.25 - u * Math.PI * 1.9, r = 0.45 * (1 - u * 0.68);
    pts.push(new THREE.Vector3(C.x + Math.cos(a) * r, C.y + Math.sin(a) * r, 0));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.075, 6, false);
}

function assets() {
  if (ASSETS) return ASSETS;
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const felt = new THREE.MeshStandardMaterial({ map: feltTexture(), roughness: 0.95, metalness: 0 });
  const band = new THREE.MeshStandardMaterial({ map: bandTexture(), roughness: 0.95, metalness: 0 });
  const plateMat = new THREE.MeshStandardMaterial({ map: plateAtlas(), roughness: 0.9, metalness: 0 });
  plateMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec2 aCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = vMapUv * 0.125 + aCell;\n#endif');
  };
  plateMat.customProgramCacheKey = () => 'archPlate';
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const rayMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  ASSETS = {
    // a post: wood core and top block / felt bands / gold finial and rings / snow cap and mound
    postWood: merge([[box(0.48, 6.6, 0.48), at(0, 2.1, 0)], [box(0.7, 0.26, 0.7), at(0, 5.5, 0)]]),
    postFelt: merge([[box(0.56, 1.0, 0.56), at(0, 1.45, 0)], [box(0.56, 1.0, 0.56), at(0, 3.75, 0)]]),
    postGold: merge([[new THREE.ConeGeometry(0.15, 0.34, 6), at(0, 5.95, 0)], [new THREE.SphereGeometry(0.1, 8, 6), at(0, 6.16, 0)],
      ...[0.92, 1.98, 3.22, 4.28].map((y) => [box(0.61, 0.06, 0.61), at(0, y, 0)])]),
    postSnow: merge([[box(0.8, 0.12, 0.8), at(0, 5.69, 0)], [new THREE.SphereGeometry(0.62, 9, 5), at(0, 0, 0, 0, 0, 0, 1, 0.35, 1)]]),
    beamWood: beamGeo(BEAM_Y, 0.4, 0.38, RISE),
    beamSnow: beamGeo(BEAM_Y + 0.26, 0.12, 0.44, RISE),
    beamBand: beamGeo(BEAM_Y, 0.3, 0.42, RISE, true, 6),
    horn: hornGeo(),
    // the centre: shanyrak ring with crossed bars, the plate frame and its ropes / gold rays / the felt plate
    crownWood: merge([
      [new THREE.TorusGeometry(0.75, 0.09, 6, 22), at(0, CROWN_Y, 0)],
      ...[-0.24, 0.24].map((o) => [box(1.42, 0.07, 0.08), at(0, CROWN_Y + o, 0)]),
      ...[-0.24, 0.24].map((o) => [box(0.07, 1.42, 0.08), at(o, CROWN_Y, 0)]),
      [box(2.06, 1.3, 0.1), at(0, PLATE_Y, -0.02)],
      ...[-0.72, 0.72].map((x) => [box(0.05, 0.75, 0.05), at(x, PLATE_Y + 1.0, 0)]),
    ]),
    crownGold: merge(Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      return [new THREE.ConeGeometry(0.09, 0.34, 4), at(Math.cos(a) * 0.98, CROWN_Y + Math.sin(a) * 0.98, 0, 0, 0, a - Math.PI / 2)];
    }).concat([[new THREE.SphereGeometry(0.13, 8, 6), at(0, CROWN_Y, 0.05)]])),
    plate: new THREE.PlaneGeometry(1.86, 1.12).translate(0, PLATE_Y, 0.04),
    bulb: new THREE.IcosahedronGeometry(0.1, 0).scale(1, 1.25, 1),
    snowball: new THREE.IcosahedronGeometry(1, 1),
    pole: new THREE.CylinderGeometry(0.09, 0.11, 4.7, 6).translate(0, 2.35, 0),
    bar: new THREE.BoxGeometry(9.6, 0.14, 0.14),
    rope: new THREE.BoxGeometry(0.04, ROPE, 0.04).translate(0, -ROPE / 2, 0),
    board: new THREE.BoxGeometry(2.0, 0.9, 0.1),
    felt, band, plateMat, bulbMat, rayMat,
    hornMat: mat(PAL.ornament, { side: THREE.DoubleSide }),
  };
  return ASSETS;
}

// ---------------------------------------------------------------- the arches in a run
export class Arches {
  constructor(scene, plan, track, fx) {
    this.track = track;
    this.fx = fx;
    this.levels = plan ? plan.levels : [];
    this.N = plan ? plan.N : 0;
    this.next = 1;
    this.passed = 0;
    this.missed = 0;
    this.time = 0;
    this.root = new THREE.Group();
    this.root.name = 'arches';
    scene.add(this.root);
    if (!this.levels.length) return;
    const A = assets();
    const t = track;
    const gates = (this.gates = []);
    for (const L of this.levels) for (const g of L.gates) gates.push(g);
    const G = gates.length;
    // world placement of each gate: centre, forward (downhill) and right axes, rotation
    for (const g of gates) {
      const d = t.dcx(g.s), len = Math.hypot(d, 1);
      g.fx = d / len; g.fz = -1 / len; g.rx = 1 / len; g.rz = d / len;
      g.rot = -Math.atan(d);
      g.x = t.cx(g.s) + g.u; g.z = -g.s;
      const half = g.w / 2 + POST_HALF;
      const yl = t.terrainY(g.x - half * g.rx, g.s), yr = t.terrainY(g.x + half * g.rx, g.s);
      g.y = Math.min(yl, yr) + 0.05;
      g.posts = [-1, 1].map((sd) => ({ x: g.x + sd * half * g.rx, z: g.z + sd * half * g.rz }));
      g.dPrev = 0;
    }
    const inst = (geo, material, count) => {
      const m = new THREE.InstancedMesh(geo, material, count);
      m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false;
      this.root.add(m);
      return m;
    };
    const wood = mat(PAL.wood), woodDark = mat(PAL.woodDark), gold = mat(PAL.ornament), snow = mat(PAL.snow);
    const post = [inst(A.postWood, wood, G * 2), inst(A.postFelt, A.felt, G * 2), inst(A.postGold, gold, G * 2), inst(A.postSnow, snow, G * 2)];
    const beam = [inst(A.beamWood, wood, G), inst(A.beamSnow, snow, G), inst(A.beamBand, A.band, G)];
    const horn = inst(A.horn, A.hornMat, G * 2);
    const crown = inst(A.crownWood, woodDark, G);
    this.rays = inst(A.crownGold, A.rayMat, G);
    this.plates = inst(A.plate, A.plateMat, G);
    this.bulbs = inst(A.bulb, A.bulbMat, G * BULBS);
    const cell = new Float32Array(G * 2);
    gates.forEach((g, i) => {
      g.idx = i;
      _qy.setFromAxisAngle(_up, g.rot);
      _m.compose(_p.set(g.x, g.y, g.z), _qy, _s.set(1, 1, 1));
      for (const m of [crown, this.rays, this.plates]) m.setMatrixAt(i, _m);
      const span = g.w + POST_HALF * 2;
      _m2.makeScale(span, 1, 1).premultiply(_m);
      for (const m of beam) m.setMatrixAt(i, _m2);
      [-1, 1].forEach((sd, k) => {
        const px = g.posts[k].x, pz = g.posts[k].z;
        _m2.compose(_p.set(px, g.y, pz), _qy, _s.set(1, 1, 1));
        for (const m of post) m.setMatrixAt(i * 2 + k, _m2);
        _m2.compose(_p.set(px, g.y + 5.45 * (1 - 1.45), pz), _qy, _s.set(sd * 1.45, 1.45, 1.45));
        horn.setMatrixAt(i * 2 + k, _m2);
      });
      const num = Math.min(64, g.n) - 1;
      cell[i * 2] = (num % 8) / 8; cell[i * 2 + 1] = 1 - (Math.floor(num / 8) + 1) / 8;
      // bulbs: a sagging line under the beam and a spiral down each post (gate-local, then to world)
      g.bulb0 = i * BULBS;
      for (let b = 0; b < BULBS; b++) {
        if (b < BULBS_BEAM) {
          const xu = -0.5 + (b + 0.5) / BULBS_BEAM;
          const sag = Math.sin(Math.PI * frac((b + 0.5) / 7)); // three little swags
          _p.set(xu * span, BEAM_Y + RISE * Math.cos(Math.PI * xu) - 0.3 - 0.32 * sag, 0.26);
        } else {
          const k = b - BULBS_BEAM, sd = k < BULBS_POST ? -1 : 1, j = k % BULBS_POST;
          const a = j * 1.15 + (sd > 0 ? 0.6 : 0);
          _p.set(sd * (g.w / 2 + POST_HALF) + Math.cos(a) * 0.4, 4.95 - j * 0.68, Math.sin(a) * 0.4);
        }
        _p.applyMatrix4(_m);
        _m2.makeTranslation(_p.x, _p.y, _p.z);
        this.bulbs.setMatrixAt(i * BULBS + b, _m2);
      }
    });
    this.plates.geometry = A.plate.clone();
    this.plates.geometry.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 2));
    this.ownPlateGeo = this.plates.geometry;
    for (const m of this.root.children) if (m.isInstancedMesh) m.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < G; i++) this._paint(gates[i], 0);
    // friendly movers before the later arches, deterministic per map
    this.levels.forEach((L) => {
      const rnd = mulberry32(9137 + L.n * 7919 + Math.round(L.s));
      const g = L.gates[0];
      L.movers = [];
      for (let k = 0; k < L.p.movers; k++) {
        const kind = L.p.kinds[(k + L.n) % L.p.kinds.length];
        const side = rnd() < 0.5 ? -1 : 1, d = L.p.d;
        if (kind === 'snowball') {
          const span = 8 + 4 * d, r = 0.7 + 0.35 * d, sA = L.s - 36 - k * 7;
          L.movers.push({ kind, r, sA, ds: 12, uA: g.u - side * span, uB: g.u + side * span, rate: L.p.moverK / (4.4 - 1.2 * d), ph: rnd(), dir: side });
        } else if (kind === 'skier') {
          L.movers.push({ kind, r: 0.75, sA: L.s - 25 - k * 6, uA: g.u - 9, uB: g.u + 9, rate: L.p.moverK / 6, ph: rnd(), dir: side });
        } else {
          L.movers.push({ kind, r: 1.0, sA: L.s - 15 - k * 5, u: g.u, amp: 0.8, rate: L.p.moverK / 3, ph: rnd(), dir: side });
        }
      }
      for (const m of L.movers) { m.hit = -1; m.hitT = 0; }
    });
    // pools: snowballs (instanced), crossing skiers, swaying signs
    this.balls = inst(A.snowball, mat(PAL.snow), 12);
    this.balls.count = 0;
    this.skiers = [];
    this.signs = [];
    this.calm = 1;
  }

  // ---------------------------------------------------------------- state
  /** bulbs + plate + rays of one gate: 0 ahead (soft warm), 1 passed (gold), 2 missed (dark), 3 next (pulsing) */
  _paint(g, state, pulse = 0) {
    const b0 = g.bulb0, idx = g.idx;
    for (let b = 0; b < BULBS; b++) {
      if (state === 1) _c.set(PAL.giftGold).multiplyScalar(2.6);
      else if (state === 2) _c.set(PAL.woodDark).multiplyScalar(0.35);
      else _c.set(WARM[b % 4]).multiplyScalar(state === 3 ? 1.15 + 0.8 * pulse : 0.85);
      this.bulbs.setColorAt(b0 + b, _c);
    }
    _c.setScalar(state === 1 ? 1.35 : state === 2 ? 0.5 : 1);
    if (state === 1) _c.g *= 0.95, _c.b *= 0.75;
    this.plates.setColorAt(idx, _c);
    _c.set(PAL.ornament).multiplyScalar(state === 1 ? 2.4 : state === 2 ? 0.4 : state === 3 ? 1 + 0.6 * pulse : 0.9);
    this.rays.setColorAt(idx, _c);
    this.bulbs.instanceColor.needsUpdate = true;
    this.plates.instanceColor.needsUpdate = true;
    this.rays.instanceColor.needsUpdate = true;
  }

  _paintLevel(L) { for (const g of L.gates) this._paint(g, L.state === 0 && L.n === this.next ? 3 : L.state); }

  /** «60 арок»: start at level n (earlier arches count as passed) */
  skipTo(n, lit = true) {
    for (const L of this.levels) {
      if (L.n < n) { L.state = lit ? 1 : 0; L.passedGate = L.gates[0]; } else L.state = 0;
      this._paintLevel(L);
    }
    this.next = n;
    this.fresh = true;
  }

  /** after a soft retry: level n is armed again; a few tries in, the movers calm down */
  rearm(n, tries = 0) {
    for (const L of this.levels) if (L.n >= n && L.state === 2) { L.state = 0; this.missed = Math.max(0, this.missed - 1); }
    this.next = n;
    this.fresh = true;
    this.calm = tries >= 2 ? Math.max(0.55, 1 - 0.15 * (tries - 1)) : 1;
    this.assistBoost = tries >= 3 ? 0.5 : 0;
    for (const L of this.levels) this._paintLevel(L);
    for (const L of this.levels) if (L.movers) for (const m of L.movers) m.hit = -1;
  }

  // ---------------------------------------------------------------- per frame
  update(dt, game) {
    if (!this.levels.length) return;
    this.time += dt * this.calm;
    const P = game.player;
    const riding = game.phase === 'ride' && !(game.run && game.run.busy);
    if (riding) this._check(dt, game, P);
    // the next arch breathes softly
    const L = this.levels[this.next - 1];
    if (L && L.state === 0) { const pulse = 0.5 + 0.5 * Math.sin(this.time * 4); for (const g of L.gates) this._paint(g, 3, pulse); }
    this._movers(dt, game, P, riding);
    if (riding) game.ui.setArches(game.run ? Math.min(this.N, game.run.level) : this.passed, this.N, game.run ? 0 : this.missed, game.run ? game.run.levelT : null);
  }

  _check(dt, game, P) {
    let L = this.levels[this.next - 1];
    if (!L || L.state !== 0) return; // (a soft retry is on its way)
    const teleported = Math.abs(P.s - (this.lastS ?? P.s)) > 8;
    this.lastS = P.s;
    if (this.fresh || teleported) {
      this.fresh = false;
      // a jump ahead (debug start, a house visit) skips the arches behind the rider with one soft cue
      if (P.s > L.s + 6) {
        if (game.run) { this._miss(L, game); return; }
        let k = 0;
        while (L && P.s > L.s + 6) { L.state = 2; this.missed++; this._paintLevel(L); k++; L = this.levels[L.n]; }
        this.next = L ? L.n : this.levels.length + 1;
        if (k) { game.audio.sfx('uiBack'); game.ui.toast(tr('arch_missed'), 'ice'); }
        if (!L) return;
        this._paintLevel(L);
      }
      for (const g of L.gates) g.dPrev = (P.pos.x - g.x) * g.fx + (P.pos.z - g.z) * g.fz;
      return;
    }
    for (const g of L.gates) {
      const d = (P.pos.x - g.x) * g.fx + (P.pos.z - g.z) * g.fz;
      const lat = (P.pos.x - g.x) * g.rx + (P.pos.z - g.z) * g.rz;
      // first levels (and after a few tries): a gentle pull toward the opening
      const assist = Math.max(L.p.assist, game.run ? this.assistBoost || 0 : 0);
      if (assist > 0 && d < 0 && d > -30 && Math.abs(lat) < g.w / 2 + 9 && P.onGround && P.state === 'ride') {
        const pull = clamp(-lat, -2, 2) * assist * 1.4 * dt;
        P.pos.x += pull * g.rx; P.pos.z += pull * g.rz;
      }
      if (g.dPrev < 0 && d >= 0) {
        if (Math.abs(lat) < g.w / 2 - 0.15 && P.pos.y - g.y < 6.4) { this._pass(L, g, game, P); return; }
        this.lastCross = { n: L.n, lane: g.lane, lat: +lat.toFixed(1), w: g.w, dy: +(P.pos.y - g.y).toFixed(1), st: P.state }; // (for the test bot log)
      }
      g.dPrev = d;
    }
    if (P.s > L.s + 6) this._miss(L, game);
  }

  _pass(L, g, game, P) {
    L.state = 1; L.passedGate = g;
    this.passed++;
    this.next = L.n + 1;
    this._paintLevel(L);
    const nx = this.levels[this.next - 1]; if (nx) this._paintLevel(nx);
    // confetti at the crown and a burst that travels with the rider for a moment
    _p.set(g.x, g.y + 5.6, g.z);
    this.fx.confetti(_p, 50);
    const cols = WARM;
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 3;
      this.fx.glow.emit(P.pos.x, P.pos.y + 2.2, P.pos.z, P.vel.x * 0.85 + Math.cos(a) * r, 3 + Math.random() * 4, P.vel.z * 0.85 + Math.sin(a) * r,
        { color: i % 5 === 0 ? PAL.giftGold : cols[i % 4], size: 0.12 + Math.random() * 0.1, life: 1 + Math.random() * 0.6, g: 5, drag: 0.6, bright: 1.6 });
    }
    const run = game.run ? game.run.pass(L.n) : null;
    const A = game.audio;
    A.sfx('pickup', { chain: Math.min(13, Math.floor(((L.n - 1) * 14) / this.N)) });
    A.sfx(L.n % 10 === 0 || L.n === this.N ? 'questDone' : 'checkpoint');
    let text = tr('arch_level').replace('{n}', L.n).replace('{N}', this.N);
    if (run && run.quick) text += ' · ' + tr('arch_quick');
    game.ui.toast(text, 'gold');
    if (run && L.n % 10 === 0 && L.n < this.N) game.ui.toast(tr('arch_saved'), 'ice');
    game.score += 100 + L.n * 10;
  }

  _miss(L, game) {
    L.state = 2;
    L.why = this.lastCross && this.lastCross.n === L.n ? this.lastCross : { none: true, p: [+game.player.pos.x.toFixed(1), +game.player.s.toFixed(0)], g: L.gates.map((g) => +g.x.toFixed(1)), st: game.player.state };
    this.missed++;
    this._paintLevel(L);
    game.audio.sfx('uiBack');
    game.ui.toast(tr(game.run ? 'arch_retry' : 'arch_missed'), 'ice');
    if (game.run) game.run.miss();
    else { this.next = L.n + 1; const nx = this.levels[this.next - 1]; if (nx) this._paintLevel(nx); }
  }

  /** pose of a mover at the current time into _pose */
  _pose(m) {
    const t = this.track, ph = this.time * m.rate + m.ph;
    _pose.cyc = Math.floor(ph);
    if (m.kind === 'snowball') {
      const f = frac(ph);
      _pose.u = m.uA + (m.uB - m.uA) * f;
      _pose.s = m.sA + m.ds * f;
      _pose.k = Math.min(1, f / 0.07, (1 - f) / 0.07);
      _pose.roll = (f * Math.hypot(m.uB - m.uA, m.ds)) / m.r;
    } else if (m.kind === 'skier') {
      const g = frac(ph), f = g < 0.5 ? g * 2 : 2 - g * 2;
      _pose.u = m.uA + (m.uB - m.uA) * smooth(f);
      _pose.s = m.sA;
      _pose.dir = g < 0.5 ? 1 : -1;
      _pose.k = 1;
    } else {
      const th = m.amp * Math.sin(ph * Math.PI * 2);
      _pose.th = th;
      _pose.u = m.u + ROPE * Math.sin(th);
      _pose.s = m.sA;
      _pose.low = 4.4 - ROPE * Math.cos(th) - 0.9; // board bottom above the snow
      _pose.k = 1;
    }
    _pose.x = t.cx(_pose.s) + _pose.u;
    _pose.z = -_pose.s;
    _pose.y = t.terrainY(_pose.x, _pose.s);
    return _pose;
  }

  _movers(dt, game, P, riding) {
    const A = assets();
    let nb = 0, ns = 0, ng = 0;
    const from = Math.max(1, this.next - 1), to = Math.min(this.levels.length, this.next + 2);
    for (let n = from; n <= to; n++) {
      const L = this.levels[n - 1];
      if (!L.movers || !L.movers.length) continue;
      for (const m of L.movers) {
        const q = this._pose(m);
        m.hitT = Math.max(0, m.hitT - dt);
        if (m.kind === 'snowball') {
          if (m.hit === q.cyc || q.k <= 0.01 || nb >= this.balls.instanceMatrix.count) continue;
          _ax.set(-m.ds, 0, -(m.uB - m.uA)).normalize(); // roll axis: up x direction of travel
          _q.setFromAxisAngle(_ax, q.roll);
          const r = m.r * q.k;
          _m.compose(_p.set(q.x, q.y + r * 0.92, q.z), _q, _s.set(r, r, r));
          this.balls.setMatrixAt(nb++, _m);
          if (riding && P.onGround && P.state === 'ride' && Math.hypot(P.pos.x - q.x, P.pos.z - q.z) < m.r + 0.5) {
            m.hit = q.cyc;
            this.fx.poof(_p.set(q.x, q.y + 0.4, q.z), 46, 0.55);
            this._bump(game, P, 0.72, Math.sign(m.uB - m.uA) * 2.6, 'snowPoof');
          }
        } else if (m.kind === 'skier') {
          if (ns >= 4) continue;
          if (!this.skiers[ns]) { const npc = createNPC('skier'); npc.group.traverse((o) => { if (o.isMesh) o.castShadow = false; }); this.root.add(npc.group); this.skiers[ns] = npc; }
          const npc = this.skiers[ns++];
          npc.group.visible = true;
          npc.group.position.set(q.x, q.y, q.z);
          npc.group.rotation.y = -q.dir * 1.25;
          npc.update(dt, { t: this.time, happy: false, talking: false });
          if (riding && m.hitT <= 0 && P.onGround && P.state === 'ride' && Math.hypot(P.pos.x - q.x, P.pos.z - q.z) < m.r + 0.45) {
            m.hitT = 1.2;
            this._bump(game, P, 0.75, q.dir * 2.2, 'snowPoof');
          }
        } else {
          if (ng >= 4) continue;
          if (!this.signs[ng]) this.signs[ng] = this._makeSign(A);
          const sg = this.signs[ng++];
          sg.group.visible = true;
          const cx = this.track.cx(m.sA) + m.u;
          sg.group.position.set(cx, this.track.terrainY(cx, m.sA), -m.sA);
          sg.group.rotation.y = -Math.atan(this.track.dcx(m.sA));
          sg.pivot.rotation.z = q.th;
          const lat = P.pos.x - q.x;
          if (riding && m.hitT <= 0 && P.state === 'ride' && Math.abs(P.s - m.sA) < 0.7 && Math.abs(lat) < 1.45 && q.low < P.pos.y - this.track.ground(P.pos.x, P.s) + 1.5) {
            m.hitT = 1.2;
            this._bump(game, P, 0.78, Math.sign(lat || 1) * 1.8, 'land');
          }
          // the gantry poles: a friendly push out
          for (const sd of [-1, 1]) {
            const px = cx + sd * 4.7;
            if (riding && Math.abs(P.s - m.sA) < 0.6 && Math.abs(P.pos.x - px) < 0.55) { P.pos.x = px - sd * 0.56; P.bump(0.85); }
          }
        }
      }
    }
    this.balls.count = nb;
    if (nb) this.balls.instanceMatrix.needsUpdate = true;
    for (let i = ns; i < this.skiers.length; i++) this.skiers[i].group.visible = false;
    for (let i = ng; i < this.signs.length; i++) this.signs[i].group.visible = false;
    if (riding) this._posts(game, P);
  }

  /** the arch posts never knock you down: a soft push out of the way */
  _posts(game, P) {
    if (P.state !== 'ride' || !P.onGround) return;
    for (let n = Math.max(1, this.next - 1); n <= Math.min(this.levels.length, this.next); n++) {
      for (const g of this.levels[n - 1].gates) {
        if (Math.abs(P.s - g.s) > 1.5) continue;
        for (const p of g.posts) {
          const dx = P.pos.x - p.x, dz = P.pos.z - p.z, d = Math.hypot(dx, dz);
          if (d < POST_HALF + 0.42 && d > 1e-4) {
            P.pos.x = p.x + (dx / d) * (POST_HALF + 0.43); P.pos.z = p.z + (dz / d) * (POST_HALF + 0.43);
            if ((this.postT || 0) < this.time) { this.postT = this.time + 0.6; P.bump(0.85); game.audio.sfx('land', { hard: 0.3 }); game.camRig.shake(0.2, 0.2); }
          }
        }
      }
    }
  }

  _bump(game, P, k, push, sound) {
    P.bump(k);
    P.vel.x += push;
    game.audio.sfx(sound, { hard: 0.25 });
    game.camRig.shake(0.25, 0.2);
    if (!game.run) game.ui.toast(tr('bonus_poof'));
  }

  _makeSign(A) {
    const group = new THREE.Group();
    const wood = mat(PAL.wood), woodDark = mat(PAL.woodDark);
    for (const sd of [-1, 1]) { const p = new THREE.Mesh(A.pole, woodDark); p.position.x = sd * 4.7; group.add(p); }
    const bar = new THREE.Mesh(A.bar, wood); bar.position.y = 4.45; group.add(bar);
    const pivot = new THREE.Group(); pivot.position.y = 4.4; group.add(pivot);
    for (const sd of [-1, 1]) { const r = new THREE.Mesh(A.rope, woodDark); r.position.x = sd * 0.75; pivot.add(r); }
    const board = new THREE.Mesh(A.board, A.felt); board.position.y = -ROPE - 0.4; pivot.add(board);
    this.root.add(group);
    return { group, pivot };
  }

  /** what the test bot should steer around in the next ~32 m: arch posts and where the movers will be */
  botObstacles(P, out) {
    if (!this.levels.length) return out;
    const v = Math.max(8, P.speed);
    const t0 = this.time;
    for (let n = Math.max(1, this.next - 1); n <= Math.min(this.levels.length, this.next + 1); n++) {
      const L = this.levels[n - 1];
      for (const g of L.gates) {
        const ds = g.s - P.s;
        if (ds > 1.5 && ds < 32) for (const p of g.posts) out.push({ ds, x0: p.x - 0.9, x1: p.x + 0.9 });
      }
      for (const m of L.movers || []) {
        const ds = m.sA - P.s;
        if (ds < 1.5 || ds > 32) continue;
        this.time = t0 + (ds / v) * this.calm;
        const q = this._pose(m);
        this.time = t0;
        if (m.kind === 'sign' && q.low > 1.6) continue;
        const r = m.kind === 'sign' ? 1.1 : m.r;
        out.push({ ds, x0: q.x - r - 1.3, x1: q.x + r + 1.3, soft: true });
        if (m.kind === 'sign') { const cx = this.track.cx(m.sA) + m.u; out.push({ ds, x0: cx - 5.5, x1: cx - 3.9 }, { ds, x0: cx + 3.9, x1: cx + 5.5 }); }
      }
    }
    return out;
  }

  /** the gate the test bot should aim for: the next arch in its lane */
  botGate(P, lane) {
    const L = this.levels[this.next - 1];
    if (!L || L.state !== 0) return null;
    return L.gates.find((g) => g.lane === lane) || L.gates[0];
  }

  dispose() {
    this.root.parent && this.root.parent.remove(this.root);
    for (const m of this.root.children) if (m.isInstancedMesh) m.dispose();
    if (this.ownPlateGeo) this.ownPlateGeo.dispose();
  }
}
