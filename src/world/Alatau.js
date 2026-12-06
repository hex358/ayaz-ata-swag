// The real Zailiysky Alatau around the Shymbulak run.
// Heights: public/terrain/shymbulak.bin, baked by scripts/bake-terrain.mjs from the AWS Open Data Terrain Tiles
// (SRTM-derived, see README). The game run is a straight line toward -Z; the real one bends (Talgar bowl ->
// Shymbulak base -> Medeu gorge). A smooth warp maps game (x, s) to real (east, north): near the run the real valley
// floor (the "spine") is pulled onto the run, far away the mountains stand where one rotation puts them
// (Pik Talgar behind-right, Almaty ahead down the valley).
// Rendering: a fine band along the run (16 m rows, out to 3 km) and a coarse ring out to ~25 km. The vertex shader
// slides far vertices toward the eye along their view ray (same pixel, smaller depth), so 25 km fit the 2.6 km camera.
import * as THREE from 'three';
import { PAL } from './palette.js';
import { smooth, mulberry32 } from './Track.js';

const E0 = 3190;                       // real height of the Talgar Pass (N1) in the baked data = game y 0
const AX = { e: -0.6523, n: 0.758 };   // the run axis: N1 -> Medeu rink, bearing 319.3 deg
const RT = { e: 0.758, n: 0.6523 };    // to the right of it (game +x)
const KF = 1.12;                       // far field: real metres per game metre along the run
// the spine: game s -> real (east, north) metres from N1. docs/MAPS.md A.1 nodes + the valley floor traced in the data
const SPINE = [
  [-6000, 4941, -3404], [0, 0, 0], [1555, -913, 629], [2860, -1898, 1338], [3450, -2422, 1626],
  [3784, -2921, 1873], [4215, -3165, 2549], [4785, -3678, 3350], [5091, -3920, 3800], [5800, -4249, 4937],
  [8921, -6883, 6609], [12065, -9393, 8502], [14776, -11331, 10397],
];
const TAN = SPINE.map((p, i) => {
  const a = SPINE[Math.max(0, i - 1)], b = SPINE[Math.min(SPINE.length - 1, i + 1)];
  return [(b[1] - a[1]) / (b[0] - a[0]), (b[2] - a[2]) / (b[0] - a[0])];
});
// fine band (s range, half width, row step) and the coarse ring (extent, step)
// (40 m rows behind the start, where only the intro camera looks: the pass and the peaks behind it)
const B0 = -5200, BF = -1500, B1 = 7500, BW = 3000, BSTEP = 16;
const BAND_ROWS = [];
for (let s = B0; s < BF; s += 40) BAND_ROWS.push(s);
for (let s = BF; s <= B1 + 0.1; s += BSTEP) BAND_ROWS.push(s);
const R_S0 = -16000, R_S1 = 26000, R_X = 24000, RSTEP = 250;
const SLIDE0 = 7000; // endless runs: past this the mountains travel with the rider (the Medeu valley stays ahead)

// ---- shared sky light (Sky.js writes it every time the time of day changes)
export const SKY = {
  uLightDir: { value: new THREE.Vector3(0, 1, 0) }, uLightCol: { value: new THREE.Color(1, 1, 1) },
  uAmb: { value: new THREE.Color(0.3, 0.35, 0.5) }, uHaze: { value: new THREE.Color(0.6, 0.6, 0.7) },
  uNight: { value: 0 }, uDay: { value: 0 }, uTime: { value: 0 },
};
/** how many real backdrops are on screen (Sky hides its painted Alatau ranges while one is) */
export const ALATAU = { live: 0 };

// ---- data
let loading = null;
/** load the heightfield once; resolves to the parsed grids, or null (offline / file://): then the painted ranges stay */
export function loadAlatau() {
  if (!loading) {
    const url = ((import.meta.env && import.meta.env.BASE_URL) || './') + 'terrain/shymbulak.bin';
    loading = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => (b ? parse(b) : null)).catch(() => null);
  }
  return loading;
}
function parse(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0) !== 0x41595452) return null; // "AYTR"
  const n = dv.getUint16(6, true);
  let o = 24;
  const grids = [];
  for (let i = 0; i < n; i++) { grids.push({ e0: dv.getFloat32(o, true), n0: dv.getFloat32(o + 4, true), c: dv.getFloat32(o + 8, true), nx: dv.getUint16(o + 12, true), ny: dv.getUint16(o + 14, true) }); o += 16; }
  for (const g of grids) { g.h = new Int16Array(buf, o, g.nx * g.ny); o += g.nx * g.ny * 2; }
  return { fine: grids[0], coarse: grids[1] };
}
function gridH(g, e, n) {
  const fx = Math.max(0, Math.min(g.nx - 1.001, (e - g.e0) / g.c)), fy = Math.max(0, Math.min(g.ny - 1.001, (n - g.n0) / g.c));
  const i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * g.nx + i, h = g.h;
  return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + g.nx] * (1 - u) + h[k + g.nx + 1] * u) * v;
}
/** real height (m) at east/north metres from N1: the 40 m grid near the resort, the 150 m one beyond */
export function realHeight(D, e, n) {
  const f = D.fine;
  const de = Math.min(e - f.e0, f.e0 + f.c * (f.nx - 1) - e), dn = Math.min(n - f.n0, f.n0 + f.c * (f.ny - 1) - n);
  const wf = Math.max(0, Math.min(1, Math.min(de, dn) / 400));
  const hc = wf < 1 ? gridH(D.coarse, e, n) : 0;
  return wf > 0 ? hc + (gridH(f, e, n) - hc) * wf : hc;
}

function spineAt(s, out) {
  const P = SPINE, n = P.length;
  if (s <= P[0][0] || s >= P[n - 1][0]) {
    const [a, b] = s <= P[0][0] ? [P[0], P[1]] : [P[n - 2], P[n - 1]];
    const k = (s - a[0]) / (b[0] - a[0]);
    out.e = a[1] + (b[1] - a[1]) * k; out.n = a[2] + (b[2] - a[2]) * k;
    return out;
  }
  let i = 0;
  while (P[i + 1][0] < s) i++;
  const a = P[i], b = P[i + 1], h = b[0] - a[0], t = (s - a[0]) / h;
  const t2 = t * t, t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
  out.e = h00 * a[1] + h10 * h * TAN[i][0] + h01 * b[1] + h11 * h * TAN[i + 1][0];
  out.n = h00 * a[2] + h10 * h * TAN[i][1] + h01 * b[2] + h11 * h * TAN[i + 1][1];
  return out;
}

const _sp = { e: 0, n: 0 }, _q = { e: 0, n: 0 };

export class Alatau {
  /** @param D parsed heightfield, tr the run (Track) it wraps around */
  constructor(scene, tr, D) {
    this.scene = scene; this.tr = tr; this.D = D;
    this.group = new THREE.Group();
    scene.add(this.group);
    this._offTable();
    this.mat = this._material();
    const [go, gc] = this._bandGeos();
    this.band = this._mesh(go);
    this.corr = this._mesh(gc, true);
    this.ring = this._mesh(this._ringGeo());
    this.lights = this._cityLights();
    ALATAU.live++;
    this.alive = true;
  }

  // ---------------------------------------------------------------- warp
  /** game (x, s) -> real east/north metres from N1 */
  toReal(x, s, out, cxs = this.tr.cx(s)) {
    spineAt(s, _sp);
    const Tn = _sp.e * AX.e + _sp.n * AX.n, L = _sp.e * RT.e + _sp.n * RT.n;
    const f = 1 - smooth(1500, 9000, Math.abs(x - cxs));
    const T = KF * s + (Tn - KF * s) * f, lat = x + f * (L - cxs);
    out.e = T * AX.e + lat * RT.e; out.n = T * AX.n + lat * RT.n;
    return out;
  }
  /** real east/north -> game {x, s} (fixed-point iteration on the warp) */
  toGame(e, n, out) {
    const T = e * AX.e + n * AX.n, lat = e * RT.e + n * RT.n;
    let s = T / KF, x = lat;
    for (let it = 0; it < 18; it++) {
      this.toReal(x, s, _q);
      const de = e - _q.e, dn = n - _q.n;
      s += (de * AX.e + dn * AX.n) / 1.2; x += de * RT.e + dn * RT.n;
    }
    out.x = x; out.s = s;
    return out;
  }
  /** game height of the real ground under game (x, s) */
  realY(x, s, cxs) {
    this.toReal(x, s, _q, cxs);
    return realHeight(this.D, _q.e, _q.n) - E0 + this.off(s);
  }

  /** vertical offset so the real valley floor meets the run (the game run drops a little less than the real one) */
  _offTable() {
    const tr = this.tr, N = 601, raw = new Float32Array(N);
    for (let k = 0; k < N; k++) {
      const s = k * 10;
      spineAt(s, _sp);
      // the valley floor: lowest point within 60 m of the spine
      let lo = Infinity;
      for (const d of [-60, -30, 0, 30, 60]) lo = Math.min(lo, realHeight(this.D, _sp.e + d * RT.e, _sp.n + d * RT.n));
      raw[k] = tr.baseY(s) - (lo - E0);
    }
    const sm = new Float32Array(N);
    for (let k = 0; k < N; k++) {
      let a = 0, c = 0;
      for (let j = Math.max(0, k - 15); j <= Math.min(N - 1, k + 15); j++) { a += raw[j]; c++; }
      sm[k] = a / c;
    }
    this.offT = sm;
  }
  off(s) {
    const f = Math.max(0, Math.min(599.999, s / 10)), i = f | 0;
    return this.offT[i] + (this.offT[i + 1] - this.offT[i]) * (f - i);
  }

  // ---------------------------------------------------------------- meshes
  /**
   * The fine band: rows across the run (16 m apart, 40 m behind the start), columns at fixed offsets from the run's
   * centre line. Its middle (the run's own corridor, |u| <= 185) is a separate mesh drawn only where the game's
   * streamed terrain is not: far ahead it continues the piste, close by the real snow and trees take over.
   */
  _bandGeos() {
    const tr = this.tr, fin = tr.finishS;
    const cols = [];
    for (const u of [0, 12, 24, 36, 50, 66, 84, 104, 126, 150, 170]) { cols.push({ u, kind: 0 }); if (u) cols.push({ u: -u, kind: 0 }); }
    cols.push({ u: -185, kind: 1 }, { u: 180, kind: 1 });                             // the seam with the game terrain
    for (let u = 200; u <= 700; u += 25) cols.push({ u, kind: 2 }, { u: -u, kind: 2 });
    for (let u = 790; u <= BW; u += 90) cols.push({ u, kind: 2 }, { u: -u, kind: 2 });
    cols.sort((a, b) => a.u - b.u);
    const nu = cols.length, nr = BAND_ROWS.length;
    const qL = cols.findIndex((c) => c.u === -185), qR = cols.findIndex((c) => c.u === 180);
    const pos = new Float32Array(nu * nr * 3), info = new Float32Array(nu * nr * 3);
    let k = 0;
    for (let r = 0; r < nr; r++) {
      const s = BAND_ROWS[r], cxs = tr.cx(s), off = this.off(s), w0 = tr.halfWidthBase(s);
      // behind the start gate the real pass takes over, and past the Medeu finish the real gorge
      const back = Math.max(smooth(-130, -480, s), smooth(fin + 120, fin + 420, s));
      for (let q = 0; q < nu; q++) {
        const { u, kind } = cols[q];
        const x = cxs + u;
        const tY = tr.terrainY(x, s);
        const hR = this.realY(x, s, cxs);
        const w = kind === 2 ? Math.max(back, smooth(185, 480, Math.abs(u))) : back;
        const sink = kind === 0 ? 0.6 : kind === 1 ? 0.2 : 0;
        const y = (tY - sink) + (hR - (tY - sink)) * w;
        pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = -s;
        // real height for the snow line / forest belt; how much of the run's corridor this is; groomed piste
        info[k * 3] = y - off + E0; info[k * 3 + 1] = 1 - w; info[k * 3 + 2] = (1 - smooth(w0 + 2, w0 + 14, Math.abs(u))) * (1 - back);
        k++;
      }
    }
    const outer = [], corr = [];
    for (let r = 0; r < nr - 1; r++) for (let q = 0; q < nu - 1; q++) {
      const a = r * nu + q, b = a + 1, c = a + nu, d = c + 1;
      (q >= qL && q < qR ? corr : outer).push(a, b, c, b, d, c);
    }
    const all = new THREE.BufferGeometry();
    all.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    all.setIndex(outer.concat(corr));
    all.computeVertexNormals();
    const mk = (idx) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', all.attributes.position);
      g.setAttribute('normal', all.attributes.normal);
      g.setAttribute('aInfo', new THREE.BufferAttribute(info, 3));
      g.setIndex(idx);
      return g;
    };
    const go = mk(outer), gc = mk(corr);
    gc.setAttribute('aInfo', go.attributes.aInfo);
    all.dispose();
    this.corrPerRow = (qR - qL) * 6;
    gc.addGroup(0, corr.length, 0); gc.addGroup(0, 0, 0);
    return [go, gc];
  }

  /** the coarse ring: a 250 m grid out to ~25 km with a hole where the fine band is */
  _ringGeo() {
    const tr = this.tr;
    const nx = Math.round((2 * R_X) / RSTEP) + 1, nr = Math.round((R_S1 - R_S0) / RSTEP) + 1;
    const pos = new Float32Array(nx * nr * 3), info = new Float32Array(nx * nr * 3);
    const deep = new Uint8Array(nx * nr);
    let k = 0;
    for (let r = 0; r < nr; r++) {
      const s = R_S0 + r * RSTEP, cxs = tr.cx(s), off = this.off(s);
      for (let q = 0; q < nx; q++) {
        const x = -R_X + q * RSTEP;
        const hR = this.realY(x, s, cxs);
        const inBand = s > B0 && s < B1 && Math.abs(x - cxs) < BW;
        deep[k] = s > B0 + RSTEP && s < B1 - RSTEP && Math.abs(x - cxs) < BW - RSTEP ? 1 : 0;
        pos[k * 3] = x; pos[k * 3 + 1] = hR - (inBand ? 14 : 0); pos[k * 3 + 2] = -s;
        info[k * 3] = hR - off + E0; info[k * 3 + 1] = 0; info[k * 3 + 2] = -1; // -1: the coarse ring
        k++;
      }
    }
    const idx = [];
    for (let r = 0; r < nr - 1; r++) for (let q = 0; q < nx - 1; q++) {
      const a = r * nx + q, b = a + 1, c = a + nx, d = c + 1;
      if (deep[a] && deep[b] && deep[c] && deep[d]) continue;
      idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aInfo', new THREE.BufferAttribute(info, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  _mesh(geo, multi = false) {
    const m = new THREE.Mesh(geo, multi ? [this.mat] : this.mat);
    m.frustumCulled = false;
    m.renderOrder = 1; // after the run's own terrain and forest: the depth test skips what they hide
    this.group.add(m);
    return m;
  }

  _material() {
    const C = (h) => new THREE.Color(h);
    // real north in game space: x = north . right, z = -(north . axis)
    const north = new THREE.Vector3(RT.n, 0, -AX.n).normalize();
    return new THREE.ShaderMaterial({
      fog: true,
      uniforms: {
        ...SKY,
        uR0: { value: 650 }, uR1: { value: 2520 }, uSink: { value: 0 },
        uSnow: { value: C(PAL.snow) }, uPiste: { value: C(PAL.piste) }, uShade: { value: C(PAL.snowShade) }, uRock: { value: C(PAL.rock) }, uRockDark: { value: C(PAL.talgarRock) },
        uSpruce: { value: C(PAL.alpineSpruce) }, uMeadow: { value: C(PAL.foothill) }, uCityGlow: { value: C(PAL.cityGlow) },
        uNorth: { value: north },
        fogColor: { value: new THREE.Color() }, fogDensity: { value: 0.0035 }, fogNear: { value: 1 }, fogFar: { value: 2000 },
      },
      vertexShader: /* glsl */`
        attribute vec3 aInfo;               // real height (m), the run's own corridor (0..1), groomed piste (0..1; -1: coarse ring)
        uniform float uR0, uR1, uSink;
        varying vec3 vN, vW, vInfo; varying float vD;
        void main(){
          vec4 w = modelMatrix * vec4(position, 1.0);
          w.y -= uSink * aInfo.y;
          vec3 v = w.xyz - cameraPosition;
          float d = length(v);
          // past uR0 the vertex slides toward the eye along its ray: same pixel, depth squeezed under uR1
          float r = d < uR0 ? d : uR0 + (uR1 - uR0) * (1.0 - exp(-(d - uR0) / (uR1 - uR0)));
          vW = w.xyz; vD = d; vInfo = aInfo;
          vN = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + v * (r / max(d, 0.001)), 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uLightDir, uLightCol, uAmb, uHaze, uSnow, uPiste, uShade, uRock, uRockDark, uSpruce, uMeadow, uCityGlow, uNorth;
        uniform float uNight, uDay;
        uniform vec3 fogColor; uniform float fogDensity;
        varying vec3 vN, vW, vInfo; varying float vD;
        float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        // value noise with its slope (x: value, yz: gradient)
        vec3 vnd(vec2 p){
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
          float a = h21(i), b = h21(i + vec2(1.0, 0.0)), c = h21(i + vec2(0.0, 1.0)), d = h21(i + vec2(1.0, 1.0));
          return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y,
                      du * (vec2(b - a, c - a) + (a - b - c + d) * u.yx));
        }
        void main(){
          float e = vInfo.x, coarse = step(vInfo.z, -0.5), piste = max(vInfo.z, 0.0), wild = 1.0 - piste;
          vec2 p = vW.xz;
          vec3 n0 = normalize(vN);
          vec3 A = vnd(p * 0.0045), B = vnd(p * 0.016), Cn = vnd(p * 0.07);
          float n1 = A.x, n2 = B.x, n3 = Cn.x;
          float nz = n1 * 0.55 + n2 * 0.3 + n3 * 0.15;
          // crags and gullies the 40 m data cannot hold, on the steep ground, fading out far away
          float steep0 = 1.0 - n0.y;
          float bk = wild * smoothstep(0.05, 0.28, steep0 + coarse * 0.08) * (1.0 - smoothstep(9000.0, 22000.0, vD));
          vec2 g = A.yz * 0.0045 * 160.0 + B.yz * 0.016 * 45.0 * (1.0 - smoothstep(2500.0, 8000.0, vD));
          vec3 n = normalize(n0 + vec3(g.x, 0.0, g.y) * 0.5 * bk);
          float slope = 1.0 - n.y + coarse * 0.07;
          float hl = length(n0.xz);
          vec2 fall = hl > 0.03 ? n0.xz / hl : vec2(0.0, 1.0);
          float north = dot(fall, uNorth.xz) * smoothstep(0.03, 0.14, hl);    // 1 = the slope faces north, 0 = flat
          vec3 col = mix(uSnow, uPiste, piste);
          // rock: steep faces, aretes and couloir walls; snow lies in streaks down the fall line
          float streak = h21(vec2(floor(dot(p, vec2(-fall.y, fall.x)) / 38.0), 3.0));
          float rockK = smoothstep(0.15, 0.3, slope + (nz - 0.5) * 0.2 + (streak - 0.5) * 0.16 + smoothstep(3400.0, 4300.0, e) * 0.05);
          col = mix(col, mix(uRockDark, uRock, n2 * 0.6), rockK * wild * 0.92);
          // Tian Shan spruce: from ~1500 to ~2750 m, thickest on the shady north slopes, dark crowns with snow between
          float belt = smoothstep(1450.0, 1700.0, e) * (1.0 - smoothstep(2500.0, 2850.0, e + (n2 - 0.5) * 300.0));
          float forest = belt * smoothstep(-0.8, -0.1, north) * (1.0 - smoothstep(0.34, 0.52, slope)) * smoothstep(0.26, 0.46, nz);
          float crowns = mix(0.75, 0.45 + 0.55 * step(0.45, h21(floor(p / 7.0))), 1.0 - smoothstep(900.0, 3000.0, vD));
          col = mix(col, uSpruce, forest * crowns * wild);
          // dry grass, juniper and orchards under thin snow: the foothills and the sunny slopes in the belt
          float low = 1.0 - smoothstep(1200.0, 1750.0, e + (n1 - 0.5) * 420.0);
          float sunny = belt * smoothstep(-0.3, -0.8, north) * smoothstep(0.06, 0.22, slope);
          col = mix(col, uMeadow, clamp(low * 0.65 + sunny * 0.35, 0.0, 1.0) * smoothstep(0.3, 0.62, n2 + n3 * 0.2) * wild);
          // light: a soft wrap on the snow, the sky from above, blue shade on the far side of the ridges.
          // A low sun only reaches the high ground: warm peaks over blue valleys
          float ndl = dot(n, uLightDir);
          float wrap = clamp((ndl + 0.2) / 1.2, 0.0, 1.0);
          float lowSun = 1.0 - smoothstep(0.06, 0.4, uLightDir.y);
          float reach = mix(1.0, smoothstep(1700.0, 3500.0, e + (n1 - 0.5) * 500.0), lowSun * 0.85);
          vec3 shade = mix(vec3(1.0), uShade, smoothstep(0.2, -0.25, ndl) * 0.6);
          vec3 lit = col * (uLightCol * wrap * wrap * 1.15 * reach + uAmb * (0.5 + 0.5 * n.y) * shade);
          // haze: the run's own fog close by, aerial perspective further out; the low valleys hold more of it
          float fScene = 1.0 - exp(-fogDensity * fogDensity * vD * vD);
          float lowAir = 1.0 - smoothstep(1300.0, 3600.0, e);
          float fAir = 1.0 - exp(-vD * 0.00008 * (0.45 + 1.1 * lowAir));
          float fog = mix(fScene, fAir, smoothstep(420.0, 1300.0, vD));
          // the valley haze is bluer than the sky; at night the haze over Almaty glows warm with the city lights
          vec3 hz = mix(uHaze, uHaze * vec3(0.78, 0.82, 0.95), lowAir * smoothstep(1200.0, 6000.0, vD));
          hz = mix(hz, uCityGlow * 0.5, uNight * (1.0 - uDay) * (1.0 - smoothstep(1000.0, 1900.0, e)) * 0.55);
          gl_FragColor = vec4(mix(lit, hz, clamp(fog, 0.0, 0.96)), 1.0);
        }`,
    });
  }

  /** the game's own terrain is streamed over [s0, s1] (World calls this when its chunks change): skip the corridor there */
  setHole(s0, s1) {
    const R = BAND_ROWS, n = R.length - 1;
    let a = 0;
    while (a < n && R[a] < s0) a++;            // first row of quads starting at or after s0
    let b = a;
    while (b < n && R[b + 1] <= s1) b++;       // rows [a, b) lie inside the streamed terrain
    const per = this.corrPerRow, gr = this.corr.geometry.groups;
    gr[0].start = 0; gr[0].count = a * per;
    gr[1].start = b * per; gr[1].count = (n - b) * per;
  }

  // ---------------------------------------------------------------- the lights of Almaty
  _cityLights() {
    const D = this.D, rnd = mulberry32(1854);
    const pos = [], col = [], size = [];
    const g = { x: 0, s: 0 };
    const cSod = new THREE.Color(PAL.sodium), cWin = new THREE.Color(PAL.windowGlow), cLed = new THREE.Color(PAL.ledWhite), cLan = new THREE.Color(PAL.lantern);
    const add = (e, n, lift, c, sz) => {
      this.toGame(e, n, g);
      pos.push(g.x, realHeight(D, e, n) - E0 + this.off(g.s) + lift, -g.s);
      col.push(c.r, c.g, c.b); size.push(sz);
    };
    // the city sits on the plain below ~1250 m; its streets are a north-south / east-west grid
    const flat = (e, n) => {
      const h = realHeight(D, e, n);
      if (h > 1250) return false;
      const gx = realHeight(D, e + 150, n) - realHeight(D, e - 150, n), gy = realHeight(D, e, n + 150) - realHeight(D, e, n - 150);
      return Math.hypot(gx, gy) / 300 < 0.16;
    };
    for (let n = 6500; n <= 24000; n += 420) {
      const avenue = Math.round(n / 420) % 5 === 0;
      for (let e = -26000; e <= -1500; e += avenue ? 70 : 110) {
        if (rnd() < 0.25 || !flat(e, n)) continue;
        add(e + (rnd() - 0.5) * 20, n + (rnd() - 0.5) * 20, 6, avenue ? cSod : rnd() < 0.2 ? cLed : cSod, avenue ? 2.6 : 1.7);
      }
    }
    for (let e = -26000; e <= -1500; e += 420) {
      const avenue = Math.round(e / 420) % 6 === 0;
      for (let n = 6500; n <= 24000; n += avenue ? 70 : 110) {
        if (rnd() < 0.25 || !flat(e, n)) continue;
        add(e + (rnd() - 0.5) * 20, n + (rnd() - 0.5) * 20, 6, avenue ? cSod : rnd() < 0.2 ? cLed : cSod, avenue ? 2.6 : 1.7);
      }
    }
    // windows and yards between the streets
    for (let i = 0; i < 5000; i++) {
      const e = -26000 + rnd() * 24500, n = 6500 + rnd() * 17500;
      if (!flat(e, n)) continue;
      add(e, n, 4 + rnd() * 30, rnd() < 0.7 ? cWin : cLan, 1.3 + rnd() * 0.8);
    }
    // the Medeu road down the gorge: follow the valley floor from the rink toward the city
    let e = -4249, n = 4937, hd = -0.75;
    for (let k = 0; k < 110; k++) {
      let best = null;
      for (let a = -1.2; a <= 1.21; a += 0.15) {
        const qe = e + Math.sin(hd + a) * 80, qn = n + Math.cos(hd + a) * 80, h = realHeight(D, qe, qn);
        if (!best || h < best.h) best = { qe, qn, h, a };
      }
      e = best.qe; n = best.qn; hd += best.a * 0.5;
      add(e + 14, n, 7, cSod, 2.1);
    }
    // the Kok-Tobe TV tower above the city: a column of lights, a red lamp on top
    const tE = -10930, tN = 12771;
    for (let h = 0; h <= 370; h += 18) add(tE, tN, 8 + h, h > 360 ? new THREE.Color(PAL.garlandA) : cLed, h > 360 ? 3.4 : 2.2);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    this.lightMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { ...SKY, uR0: this.mat.uniforms.uR0, uR1: this.mat.uniforms.uR1, uHazeK: { value: 1 } },
      vertexShader: /* glsl */`
        attribute float aSize; attribute vec3 color;
        uniform float uR0, uR1, uTime;
        varying vec3 vC; varying float vD;
        void main(){
          vec4 w = modelMatrix * vec4(position, 1.0);
          vec3 v = w.xyz - cameraPosition;
          float d = length(v);
          float r = d < uR0 ? d : uR0 + (uR1 - uR0) * (1.0 - exp(-(d - uR0) / (uR1 - uR0)));
          float tw = 0.8 + 0.2 * sin(uTime * (2.0 + fract(position.x * 0.37) * 3.0) + position.z);
          vC = color * tw; vD = d;
          gl_PointSize = aSize;
          gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + v * (r / max(d, 0.001)), 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform float uNight, uDay;
        varying vec3 vC; varying float vD;
        void main(){
          vec2 q = gl_PointCoord - 0.5;
          float a = smoothstep(0.5, 0.15, length(q));
          float on = (0.12 + 0.88 * smoothstep(0.2, 0.7, uNight)) * (1.0 - uDay);
          float haze = exp(-vD * 0.000035);
          gl_FragColor = vec4(vC * a * on * (0.35 + 1.5 * haze), 1.0);
        }`,
    });
    const pts = new THREE.Points(geo, this.lightMat);
    pts.frustumCulled = false;
    pts.renderOrder = 2;
    this.group.add(pts);
    return pts;
  }

  /** endless runs past the Medeu: the mountains travel with the rider; the run's own corridor sinks out of the way */
  update(dt, sPlayer) {
    SKY.uTime.value += dt;
    const over = sPlayer - SLIDE0;
    if (over > 0) {
      const tr = this.tr;
      this.group.position.set(0, tr.baseY(sPlayer) - tr.baseY(SLIDE0), -over);
      this.mat.uniforms.uSink.value = 40 * smooth(0, 60, over);
    } else if (this.group.position.z !== 0) {
      this.group.position.set(0, 0, 0);
      this.mat.uniforms.uSink.value = 0;
    }
  }

  dispose() {
    if (!this.alive) return;
    this.alive = false;
    ALATAU.live--;
    this.scene.remove(this.group);
    this.band.geometry.dispose(); this.corr.geometry.dispose(); this.ring.geometry.dispose(); this.lights.geometry.dispose();
    this.mat.dispose(); this.lightMat.dispose();
  }
}
