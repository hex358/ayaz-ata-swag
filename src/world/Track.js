// Track = the shape of the mountain. Pure math, no three.js objects here.
// Coordinates: the run goes toward -Z. s = distance along the run = -z.
// Lateral offset u = x - cx(s). Height y = ground(x, s).

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

// cheap 2D value noise
function hash2(i, j) {
  let h = (i * 374761393 + j * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y) {
  const i = Math.floor(x), j = Math.floor(y);
  const fx = x - i, fy = y - j;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export class Track {
  constructor({ seed = 7, length = Infinity, finishS = Infinity, flatStart = 18, terrain = {} } = {}) {
    this.T = { grade: 0.25, gradeVar: 0.06, width: 15, widthVar: 3, bankH: 11, bankK: 320, bankLin: 0.17, curve: 1, rough: 0.9, ...terrain };
    this.seed = seed;
    this.length = length;
    this.finishS = finishS;
    this.flatStart = flatStart;
    this.ph = [seed * 0.37, seed * 1.13, seed * 2.71];
    this.H = new Float32Array(0); // height table, 1 m step
    this.ramps = [];   // {s0, x0, w, L, H}
    this.pockets = []; // {s, side:+1|-1, extra, sigma}
    this.pads = [];    // {x, s, r, y} flat building pads
    // optional real-place layout: a section profile, cornice lips and forested fork islands
    this.prof = this.T.profile || null;
    if (this.prof) {
      this.profEnd = this.prof[this.prof.length - 1][0];
      const n = Math.ceil(this.profEnd) + 2;
      this.Wt = new Float32Array(n); this.Bt = new Float32Array(n);
      for (let i = 0; i < n; i++) { this.Wt[i] = this._pv(i, 2); this.Bt[i] = this._pv(i, 3); }
    }
    this.lips = (this.T.lips || []).map(([ls, d]) => ({ s: ls, d }));
    this.forks = (this.T.forks || []).map((f) => ({ hw: 7.5, ridge: 2.4, ...f }));
    this._ensure(2000);
  }

  /** profile column at s: smoothstep between knots, so grade and width never step */
  _pv(s, col) {
    const P = this.prof;
    if (s <= P[0][0]) return P[0][col];
    const n = P.length;
    if (s >= P[n - 1][0]) return P[n - 1][col];
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m][0] <= s) lo = m; else hi = m; }
    const a = P[lo], b = P[hi];
    return a[col] + (b[col] - a[col]) * smooth(a[0], b[0], s);
  }
  _tab(T, s) {
    const i = Math.floor(s);
    if (i < 0) return T[0];
    if (i >= T.length - 1) return T[T.length - 1];
    const f = s - i;
    return T[i] * (1 - f) + T[i + 1] * f;
  }
  /** bank height multiplier (scree walls in the bowl, a flat shelf at the base) */
  bankScale(s) {
    if (!this.prof) return 1;
    const b = this._tab(this.Bt, s);
    return s > this.profEnd ? b + (1 - b) * smooth(this.profEnd, this.profEnd + 200, s) : b;
  }
  /** total height of the cornice steps above s (a hard edge: the rider takes off there) */
  lipDrop(s) {
    let d = 0;
    for (let k = 0; k < this.lips.length; k++) if (s >= this.lips[k].s) d += this.lips[k].d;
    return d;
  }

  // ---- fork islands: forested ridges that split the piste into lanes -------------
  _islandK(f, s) {
    if (s < f.s0 || s > f.s1) return 0;
    return smooth(f.s0, f.s0 + 70, s) * (1 - smooth(f.s1 - 110, f.s1 - 15, s));
  }
  islandU(f, s) { return f.side * (0.45 * this.halfWidthBase(s) + 2.2 * Math.sin(s * 0.009 + f.s0)); }
  islandHW(f, s) { return f.hw * this._islandK(f, s); }
  /** is lateral offset u on a fork island (plus margin)? */
  onIsland(u, s, margin = 0) {
    for (let k = 0; k < this.forks.length; k++) {
      const f = this.forks[k];
      const hw = this.islandHW(f, s);
      if (hw > 0.3 && Math.abs(u - this.islandU(f, s)) < hw + margin) return true;
    }
    return false;
  }
  /** fork lane at lateral offset u: -1 left, 0 main line, 1 right */
  lane(u, s) {
    let l = 0;
    for (let k = 0; k < this.forks.length; k++) {
      const f = this.forks[k];
      if (this.islandHW(f, s) <= 0.3) continue;
      const uc = this.islandU(f, s);
      if (f.side < 0 && u < uc) l = -1;
      else if (f.side > 0 && u > uc) l = 1;
    }
    return l;
  }
  /** lateral centre of a lane (the main line keeps to the centre line) */
  laneU(l, s) {
    if (!l) return 0;
    for (let k = 0; k < this.forks.length; k++) {
      const f = this.forks[k];
      const hw = this.islandHW(f, s);
      if (f.side !== l || hw <= 0.3) continue;
      const uc = this.islandU(f, s), w = this.halfWidthBase(s);
      return l < 0 ? (-w + uc - hw) / 2 : (uc + hw + w) / 2;
    }
    return 0;
  }
  _islandY(u, s) {
    let y = 0;
    for (let k = 0; k < this.forks.length; k++) {
      const f = this.forks[k];
      const hw = this.islandHW(f, s);
      if (hw <= 0.05) continue;
      const d = Math.abs(u - this.islandU(f, s));
      if (d >= hw) continue;
      const c = Math.cos((d / hw) * Math.PI * 0.5);
      y += f.ridge * (hw / f.hw) * c * c * (0.85 + 0.3 * vnoise(u * 0.3 + k * 7, s * 0.05));
    }
    return y;
  }

  // ---- centre line ---------------------------------------------------------
  cx(s) {
    const [a, b, c] = this.ph;
    const tame = smooth(0, 220, s); // straight-ish start for the tutorial
    return tame * this.T.curve * (22 * Math.sin(s * 0.0042 + a) + 9 * Math.sin(s * 0.0105 + b) + 3.5 * Math.sin(s * 0.023 + c));
  }
  dcx(s) { return (this.cx(s + 0.5) - this.cx(s - 0.5)); }

  /** Downhill grade (drop per metre) — varies by section; flat at start and finish. */
  grade(s) {
    let k = this.T.grade + this.T.gradeVar * Math.sin(s * 0.0031 + this.ph[0]) + this.T.gradeVar * 0.5 * Math.sin(s * 0.0093 + 2.0);
    if (this.prof) {
      // real sections; a little life on the steeper pitches only (benches, the lip and the gully stay exact)
      const base = this._pv(s, 1);
      const pk = base + this.T.gradeVar * (0.6 * Math.sin(s * 0.011 + this.ph[0]) + 0.4 * Math.sin(s * 0.029 + 2.0)) * smooth(0.15, 0.22, base);
      const f = smooth(this.profEnd, this.profEnd + 200, s); // endless runs go on like any mountain
      k = pk * (1 - f) + k * f;
    }
    k *= smooth(this.flatStart * 0.25, this.flatStart + 40, s) * 0.85 + 0.15;
    if (this.finishS < Infinity) { const f = smooth(this.finishS - 15, this.finishS + 45, s); k = k * (1 - f) + 0.01 * f; }
    return k;
  }

  _ensure(n) {
    if (this.H.length > n) return;
    const len = Math.ceil((n + 500) / 500) * 500;
    const H = new Float32Array(len);
    H.set(this.H);
    let i0 = this.H.length;
    if (i0 === 0) { H[0] = 0; i0 = 1; }
    for (let i = i0; i < len; i++) H[i] = H[i - 1] - this.grade(i - 0.5);
    this.H = H;
  }

  baseY(s) {
    if (s <= 0) return -s * 0.05; // a little rise behind the start
    this._ensure(s + 2);
    const i = Math.floor(s), f = s - i;
    const y = this.H[i] * (1 - f) + this.H[i + 1] * f;
    return this.lips.length ? y - this.lipDrop(s) : y;
  }

  halfWidthBase(s) {
    if (this.prof) {
      const w = this._tab(this.Wt, s) + this.T.widthVar * Math.sin(s * 0.006 + this.ph[1]);
      if (s <= this.profEnd) return w;
      const g = this.T.width + this.T.widthVar * Math.sin(s * 0.006 + this.ph[1]);
      return w + (g - w) * smooth(this.profEnd, this.profEnd + 200, s);
    }
    return this.T.width + this.T.widthVar * Math.sin(s * 0.006 + this.ph[1]) + (s < 120 ? 6 : 0);
  }

  /** left/right half widths including house pockets */
  halfWidths(s) {
    const w = this.halfWidthBase(s);
    let wl = w, wr = w;
    for (let k = 0; k < this.pockets.length; k++) {
      const p = this.pockets[k];
      const d = (s - p.s) / p.sigma;
      if (d > -3 && d < 3) {
        const add = p.extra * Math.exp(-d * d);
        if (p.side > 0) wr += add; else wl += add;
      }
    }
    if (this.finishS < Infinity) {
      const f = smooth(this.finishS - 60, this.finishS + 20, s) * 40;
      wl += f; wr += f;
    }
    return [wl, wr, w];
  }

  /** Ground height without ramps. */
  terrainY(x, s) {
    const c = this.cx(s);
    const u = x - c;
    const [wl, wr, w0] = this.halfWidths(s);
    const bu = clamp(u, -w0, w0);
    // the piste is a shallow bowl; on wide real-place sections the rise to the edge stays ~1.6 m
    let y = this.baseY(s) + (this.prof ? 1.6 / (w0 * w0) : 0.0032) * bu * bu;
    let e = 0;
    if (u > wr) e = u - wr; else if (u < -wl) e = -wl - u;
    if (e > 0) {
      const bs = this.prof ? this.bankScale(s) : 1;
      y += bs * (this.T.bankH * (1 - Math.exp(-(e * e) / this.T.bankK)) + this.T.bankLin * e);
      y += (vnoise(x * 0.06, s * 0.06) - 0.5) * Math.min(e, 10) * 0.45 * (this.prof ? 0.5 + 0.5 * bs : 1);
    }
    if (this.forks.length) y += this._islandY(u, s);
    // soft rolls on the piste (tiny, for life)
    y += (vnoise(x * 0.045 + 31.7, s * 0.03) - 0.5) * this.T.rough;
    const pads = this.pads;
    for (let k = 0; k < pads.length; k++) {
      const p = pads[k];
      const ds = s - p.s;
      if (ds < -p.r - 10 || ds > p.r + 10) continue;
      const d = Math.hypot(x - p.x, ds);
      if (d < p.r + 9) { const w = 1 - smooth(p.r, p.r + 9, d); y += (p.y - y) * w; }
    }
    return y;
  }

  rampY(x, s) {
    let best = 0;
    const rs = this.ramps;
    for (let k = 0; k < rs.length; k++) {
      const r = rs[k];
      const t = (s - r.s0) / r.L;
      if (t < 0 || t > 1) continue;
      const dx = Math.abs(x - r.x0) - r.w * 0.5;
      if (dx > 0.6) continue;
      let h = r.H * Math.pow(t, 1.35);
      if (dx > 0) h *= 1 - dx / 0.6;
      if (h > best) best = h;
    }
    return best;
  }

  ground(x, s) { return this.terrainY(x, s) + this.rampY(x, s); }

  /** Surface normal (world space, z = -s). */
  normal(x, s, out) {
    const e = 0.6;
    const hx = this.ground(x + e, s) - this.ground(x - e, s);
    let hz = this.ground(x, s - e) - this.ground(x, s + e); // z = -s, so +z means -s
    if (this.lips.length) hz += this.lipDrop(s - e) - this.lipDrop(s + e); // a cornice edge is a step, not a slope
    // gradient wrt world x and z
    const gx = hx / (2 * e), gz = hz / (2 * e);
    let nx = -gx, ny = 1, nz = -gz;
    const l = Math.hypot(nx, ny, nz);
    out.x = nx / l; out.y = ny / l; out.z = nz / l;
    return out;
  }

  /** Inside the groomed piste? (for powder sound / slowdown) */
  offPiste(x, s) {
    const u = x - this.cx(s);
    const [wl, wr] = this.halfWidths(s);
    const off = u > wr + 0.5 ? u - wr : u < -wl - 0.5 ? -wl - u : 0;
    if (off || !this.forks.length) return off;
    // fork islands are ungroomed ridges
    for (let k = 0; k < this.forks.length; k++) {
      const f = this.forks[k];
      const hw = this.islandHW(f, s);
      if (hw < 1.5) continue;
      const d = hw - 1 - Math.abs(u - this.islandU(f, s));
      if (d > 0) return d;
    }
    return 0;
  }

  addRamp(r) { this.ramps.push(r); }
  addPad(p) { this.pads.push(p); }
  /** forget ramps far behind the rider (endless runs) */
  prune(sPlayer) {
    if (this.ramps.length > 40) this.ramps = this.ramps.filter((r) => r.s0 + r.L > sPlayer - 150);
  }
  addPocket(p) { this.pockets.push(p); }
}

export { clamp, smooth, vnoise };
