// Shared DSP helpers for the procedural audio engine.
// Everything here is pure Web Audio + plain JS: no samples, no libraries.

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const dbToGain = (db) => Math.pow(10, db / 20);

const NOTE_INDEX = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

/** 'C4' -> 60, 'Bb3' -> 58, 'F#5' -> 78. Numbers pass through. */
export function noteToMidi(name) {
  if (typeof name === 'number') return name;
  const m = /^([A-Ga-g])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`Bad note name: ${name}`);
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  return NOTE_INDEX[m[1].toLowerCase()] + acc + (parseInt(m[3], 10) + 1) * 12;
}

/** Small deterministic PRNG (mulberry32). */
export function makeRng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seamlessly looping noise buffer. color: white | pink | brown */
export function makeNoiseBuffer(ctx, seconds = 2, color = 'white', seed = 7) {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const fade = Math.floor(sr * 0.05);
  const gen = new Float32Array(len + fade);
  const r = makeRng(seed);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
  for (let i = 0; i < gen.length; i++) {
    const w = r() * 2 - 1;
    if (color === 'pink') {
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      gen[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    } else if (color === 'brown') {
      last = (last + 0.02 * w) / 1.02;
      const x = last * 3.5;
      b6 = x - b5 + 0.997 * b6; // DC blocker (b5 = previous input)
      b5 = x;
      gen[i] = b6;
    } else {
      gen[i] = w;
    }
  }
  // remove DC
  let mean = 0;
  for (let i = 0; i < gen.length; i++) mean += gen[i];
  mean /= gen.length;
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = gen[i] - mean;
  // crossfade the head with the continuation of the tail -> click-free loop
  for (let i = 0; i < fade; i++) {
    const w = i / fade;
    d[i] = (gen[len + i] - mean) * (1 - w) + d[i] * w;
  }
  return buf;
}

function periodic(ctx, n, fn) {
  const re = new Float32Array(n + 1);
  const im = new Float32Array(n + 1);
  for (let k = 1; k <= n; k++) {
    const [a, b] = fn(k);
    re[k] = a;
    im[k] = b;
  }
  return ctx.createPeriodicWave(re, im);
}

/** Band-limited, harmonically rolled-off waves (no raw squares). */
export function makeWaves(ctx) {
  const roll = (k, c) => Math.exp(-k / c);
  const pulse = (d, c) => (k) => [
    (Math.sin(2 * Math.PI * k * d) / (Math.PI * k)) * roll(k, c),
    ((1 - Math.cos(2 * Math.PI * k * d)) / (Math.PI * k)) * roll(k, c),
  ];
  return {
    pulse12: periodic(ctx, 48, pulse(0.125, 9)),
    pulse25: periodic(ctx, 48, pulse(0.25, 9)),
    square: periodic(ctx, 40, (k) => [0, k % 2 ? (4 / (Math.PI * k)) * roll(k, 7) : 0]),
    tri: periodic(ctx, 24, (k) => [0, k % 2 ? (8 / (Math.PI * Math.PI * k * k)) * ((k - 1) / 2 % 2 ? -1 : 1) : 0]),
    saw: periodic(ctx, 48, (k) => [0, (2 / (Math.PI * k)) * (k % 2 ? 1 : -1) * roll(k, 10)]),
    warm: periodic(ctx, 24, (k) => [0, (1 / k) * roll(k, 3.5)]),
    organ: periodic(ctx, 8, (k) => [0, [0, 1, 0.45, 0.22, 0.12, 0.05, 0.03, 0.02, 0.01][k] || 0]),
    voice: periodic(ctx, 40, (k) => [0, (1 / k) * roll(k, 7)]),
    flute: periodic(ctx, 8, (k) => [0, [0, 1, 0.3, 0.13, 0.05, 0.03, 0.012, 0.008, 0.004][k] || 0]),
  };
}

/** Generated stereo impulse response: early taps + damped exponential tail. */
export function makeImpulse(ctx, { seconds = 1.2, preDelay = 0.01, damp0 = 9000, damp1 = 1500, seed = 3, early = 6 } = {}) {
  const sr = ctx.sampleRate;
  const len = Math.max(1, Math.floor(sr * seconds));
  const buf = ctx.createBuffer(2, len, sr);
  const pd = Math.floor(preDelay * sr);
  for (let ch = 0; ch < 2; ch++) {
    const r = makeRng(seed + ch * 101);
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = pd; i < len; i++) {
      const t = (i - pd) / sr;
      const frac = i / len;
      const fc = damp0 * Math.pow(damp1 / damp0, frac);
      const a = 1 - Math.exp((-2 * Math.PI * fc) / sr);
      lp += a * ((r() * 2 - 1) - lp);
      const env = Math.exp((-6.91 * t) / (seconds * 0.85));
      const tailFade = frac > 0.92 ? (1 - frac) / 0.08 : 1;
      d[i] = lp * env * tailFade;
    }
    for (let e = 0; e < early; e++) {
      const at = pd + Math.floor((0.004 + r() * 0.045) * sr);
      if (at < len) d[at] += (r() < 0.5 ? -1 : 1) * (0.5 - e * 0.06);
    }
  }
  return buf;
}

/**
 * Soft limiter curve. WaveShaper input is pre-scaled by 1/range, so the curve
 * maps actual signal values in [-range, range]. Linear below `knee`, then a
 * tanh shoulder that never exceeds `ceiling` (0.891 = -1 dBFS).
 */
export function makeSoftClipCurve(ceiling = 0.891, knee = 0.6, range = 4, n = 8193) {
  const c = new Float32Array(n);
  const span = ceiling - knee;
  for (let i = 0; i < n; i++) {
    const x = ((i / (n - 1)) * 2 - 1) * range;
    const ax = Math.abs(x);
    const y = ax <= knee ? ax : knee + span * Math.tanh((ax - knee) / span);
    c[i] = Math.sign(x) * y;
  }
  return c;
}

/** Disconnect a list of nodes when `src` ends (no leaks). */
export function cleanupOnEnd(src, nodes, onDone) {
  src.onended = () => {
    for (const n of nodes) {
      try { n.disconnect(); } catch (_) { /* already gone */ }
    }
    if (onDone) onDone();
  };
}

/** Percussive envelope on an AudioParam: fast attack, exponential decay to silence. */
export function perc(param, t, peak, attack, decay) {
  param.setValueAtTime(0, t);
  param.linearRampToValueAtTime(peak, t + attack);
  param.exponentialRampToValueAtTime(Math.max(peak * 1e-4, 1e-5), t + attack + decay);
  param.linearRampToValueAtTime(0, t + attack + decay + 0.01);
  return t + attack + decay + 0.02;
}

/** ADSR with release at t+dur. Returns stop time. */
export function adsr(param, t, dur, peak, a = 0.005, d = 0.08, s = 0.6, r = 0.08) {
  const sus = peak * s;
  const end = t + Math.max(dur, a + 0.001);
  param.setValueAtTime(0, t);
  param.linearRampToValueAtTime(peak, t + a);
  if (end > t + a) param.setTargetAtTime(sus, t + a, Math.max(0.005, d / 3));
  param.setTargetAtTime(0, end, Math.max(0.005, r / 4));
  param.linearRampToValueAtTime(0, end + r + 0.02);
  return end + r + 0.03;
}

// ---------------------------------------------------------------- pre-rendered
// Short one-shot buffers rendered once in JS, then replayed with
// BufferSource (cheap at runtime, rich in timbre).

/** One sleigh-bell shake: a cluster of tiny inharmonic jingles + shaker hiss. */
export function renderSleigh(ctx, seed = 1, seconds = 0.32) {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  const r = makeRng(seed * 977 + 13);
  const jingles = 9;
  for (let j = 0; j < jingles; j++) {
    const t0 = Math.floor((r() * r()) * 0.05 * sr);
    const amp = 0.35 + r() * 0.65;
    const f1 = 2500 + r() * 2900;
    const ratios = [1, 1.47 + r() * 0.1, 2.09 + r() * 0.15, 2.76 + r() * 0.2];
    const decs = ratios.map(() => 0.025 + r() * 0.07);
    const ph = ratios.map(() => r() * Math.PI * 2);
    const atk = Math.max(1, Math.floor(sr * 0.0004));
    for (let i = t0; i < len; i++) {
      const t = (i - t0) / sr;
      let s = 0;
      for (let p = 0; p < 4; p++) {
        const f = f1 * ratios[p];
        if (f > sr * 0.45) continue;
        s += Math.sin(ph[p] + 2 * Math.PI * f * t) * Math.exp(-t / decs[p]) / (p + 1);
      }
      d[i] += s * amp * 0.5 * Math.min(1, (i - t0) / atk);
    }
  }
  // shaker hiss (high-passed noise)
  let prev = 0, hp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const w = r() * 2 - 1;
    hp = 0.85 * (hp + w - prev);
    prev = w;
    d[i] += hp * 0.22 * Math.exp(-t / 0.035) * Math.min(1, t / 0.003);
  }
  normalize(d, 0.9);
  fadeEdges(d, sr);
  return buf;
}

/** Crackle: random tiny pops, envelope shaped. Used for fireworks and the fireplace. */
export function renderCrackle(ctx, { seconds = 1.2, seed = 5, density = 90, shape = 'burst', loop = false } = {}) {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  const r = makeRng(seed * 31 + 7);
  const count = Math.floor(density * seconds);
  for (let k = 0; k < count; k++) {
    let pos = r();
    if (shape === 'burst') pos = Math.pow(pos, 1.6); // denser at start
    const at = Math.floor(pos * (len - sr * 0.01));
    const amp = (0.2 + r() * 0.8) * (shape === 'burst' ? 1 - pos * 0.7 : 1);
    const plen = Math.floor(sr * (0.0008 + r() * 0.003));
    const tone = r();
    let lp = 0;
    for (let i = 0; i < plen && at + i < len; i++) {
      const w = r() * 2 - 1;
      lp += (0.25 + tone * 0.7) * (w - lp);
      d[at + i] += lp * amp * Math.exp(-i / (plen * 0.35));
    }
  }
  normalize(d, 0.9);
  if (!loop) fadeEdges(d, sr);
  return buf;
}

/** Vinyl bed: soft warm hiss + sparse clicks, loops cleanly. */
export function renderVinyl(ctx, seconds = 4, seed = 9) {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  const r = makeRng(seed);
  let lp = 0, lp2 = 0;
  for (let i = 0; i < len; i++) {
    const w = r() * 2 - 1;
    lp += 0.18 * (w - lp);
    lp2 += 0.05 * (lp - lp2);
    d[i] = (lp - lp2) * 0.12;
  }
  const clicks = Math.floor(seconds * 5);
  for (let k = 0; k < clicks; k++) {
    const at = Math.floor(r() * (len - 400));
    const amp = (r() < 0.15 ? 0.6 : 0.18) * (0.5 + r());
    const sign = r() < 0.5 ? -1 : 1;
    for (let i = 0; i < 60; i++) d[at + i] += sign * amp * Math.exp(-i / 6) * (i % 2 ? -0.4 : 1);
  }
  // loop crossfade
  const fade = Math.floor(sr * 0.03);
  for (let i = 0; i < fade; i++) {
    const w = i / fade;
    d[i] = d[i] * w + d[len - fade + i] * (1 - w);
  }
  normalize(d, 0.5);
  return buf;
}

function normalize(d, target) {
  let peak = 0;
  for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  if (peak > 0) {
    const g = target / peak;
    for (let i = 0; i < d.length; i++) d[i] *= g;
  }
}

function fadeEdges(d, sr) {
  const a = Math.min(d.length, Math.floor(sr * 0.001));
  for (let i = 0; i < a; i++) d[i] *= i / a;
  const b = Math.min(d.length, Math.floor(sr * 0.02));
  for (let i = 0; i < b; i++) d[d.length - 1 - i] *= i / b;
}
