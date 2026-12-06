// Instrument voices. Every voice: own envelope, starts/stops on the audio
// clock, disconnects itself on end. Signature for pitched voices:
//   kit.<name>(dest, time, midi, durSeconds, velocity, opts)
import {
  clamp, mtof, makeRng, makeWaves, makeNoiseBuffer, renderSleigh, renderCrackle,
  renderVinyl, cleanupOnEnd, perc, adsr,
} from './core.js';
import { DOMBRA } from './assets.js';

const DOMBRA_SAMPLE_GAIN = DOMBRA.gain ?? 0.9;

/** Offline RBJ band-pass (constant peak gain), added into `out`. */
function bandpassInto(x, out, fc, q, gain, sr) {
  const w = (2 * Math.PI * fc) / sr;
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  const b0 = alpha / a0, b2 = -alpha / a0, a1 = (-2 * Math.cos(w)) / a0, a2 = (1 - alpha) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let n = 0; n < x.length; n++) {
    const xn = x[n];
    const y = b0 * xn + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = xn; y2 = y1; y1 = y;
    out[n] += y * gain;
  }
}

export class Kit {
  constructor(ctx) {
    this.ctx = ctx;
    this.waves = makeWaves(ctx);
    this.white = makeNoiseBuffer(ctx, 2, 'white', 11);
    this.pink = makeNoiseBuffer(ctx, 3, 'pink', 12);
    this.brown = makeNoiseBuffer(ctx, 4, 'brown', 13);
    this.sleighBufs = [1, 2, 3, 4, 5].map((s) => renderSleigh(ctx, s));
    this.crackleBufs = [1, 2, 3].map((s) => renderCrackle(ctx, { seed: s, seconds: 1.3, density: 70 }));
    this.vinylBuf = renderVinyl(ctx, 4.3, 9);
    this.ks = new Map();
    this.rng = makeRng(4242);
    this.voices = 0;
    this.maxVoices = 170;     // hard cap for everything (SFX may use the headroom)
    this.musicVoiceCap = 110; // music stops adding notes above this
    this.pitch = 1;           // one-shot pitch multiplier (sfx jitter); 1 outside a jittered sfx call
    this.bank = null;         // SampleBank (recorded files), set by the engine
  }

  r() { return this.rng(); }
  busy(extra = 0) { return this.voices + extra > this.maxVoices; }

  /** Envelope gain that is silent until its first automation event (avoids a 1-sample blip at default gain 1). */
  _env() {
    const g = this.ctx.createGain();
    g.gain.value = 0;
    return g;
  }

  _src(src, stopAt, nodes) {
    this.voices++;
    src.start(src._t0 ?? 0);
    src.stop(stopAt);
    cleanupOnEnd(src, nodes, () => { this.voices--; });
  }

  _pan(dest, pan) {
    if (!pan) return { input: dest, nodes: [] };
    const p = this.ctx.createStereoPanner();
    p.pan.value = clamp(pan, -1, 1);
    p.connect(dest);
    return { input: p, nodes: [p] };
  }

  _osc(wave, freq, t) {
    const o = this.ctx.createOscillator();
    if (this.waves[wave]) o.setPeriodicWave(this.waves[wave]);
    else o.type = wave;
    o.frequency.setValueAtTime(freq * this.pitch, t);
    o._t0 = t;
    return o;
  }

  // ------------------------------------------------------------ primitives
  /** Generic pitched blip. o: { freq, to, glide, wave, gain, a, d, pan, lp, q, hp, vib, sustain, dur, detune } */
  tone(dest, t, o) {
    if (this.busy()) return t;
    const ctx = this.ctx;
    const osc = this._osc(o.wave || 'sine', o.freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to * this.pitch, t + (o.glide ?? o.d ?? 0.2));
    if (o.detune) osc.detune.setValueAtTime(o.detune, t);
    const g = this._env();
    const nodes = [osc, g];
    let head = g;
    const { input, nodes: pn } = this._pan(dest, o.pan);
    nodes.push(...pn);
    if (o.lp || o.hp || o.bp) {
      const f = ctx.createBiquadFilter();
      f.type = o.bp ? 'bandpass' : o.lp ? 'lowpass' : 'highpass';
      f.frequency.setValueAtTime(o.bp || o.lp || o.hp, t);
      if (o.lpTo) f.frequency.exponentialRampToValueAtTime(o.lpTo, t + (o.d ?? 0.3));
      f.Q.value = o.q ?? 0.7;
      g.connect(f);
      head = f;
      nodes.push(f);
    }
    head.connect(input);
    osc.connect(g);
    let end;
    if (o.sustain) end = adsr(g.gain, t, o.dur ?? 0.2, o.gain ?? 0.3, o.a ?? 0.005, o.dd ?? 0.08, o.s ?? 0.7, o.r ?? 0.06);
    else end = perc(g.gain, t, o.gain ?? 0.3, o.a ?? 0.004, o.d ?? 0.2);
    if (o.vib) {
      const lfo = this.ctx.createOscillator();
      const lg = this.ctx.createGain();
      lg.gain.value = 0;
      lfo.frequency.value = o.vibRate || 5.5;
      lg.gain.setValueAtTime(0, t);
      lg.gain.linearRampToValueAtTime(o.freq * o.vib, t + (o.vibDelay ?? 0.12));
      lfo.connect(lg).connect(osc.frequency);
      lfo._t0 = t;
      nodes.push(lfo, lg);
      this.voices++;
      lfo.start(t); lfo.stop(end);
      lfo.onended = () => { this.voices--; };
    }
    this._src(osc, end, nodes);
    return end;
  }

  /** Filtered noise burst. o: { buf, ft, f, fTo, q, gain, a, d, hold, pan, panTo, rate } */
  noise(dest, t, o) {
    if (this.busy()) return t;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = o.buf || this.white;
    src.loop = true;
    if (o.rate) src.playbackRate.value = o.rate;
    const f = ctx.createBiquadFilter();
    f.type = o.ft || 'bandpass';
    f.frequency.setValueAtTime((o.f || 1000) * this.pitch, t);
    if (o.fTo) f.frequency.exponentialRampToValueAtTime(o.fTo * this.pitch, t + (o.fDur ?? (o.a ?? 0.005) + (o.d ?? 0.2)));
    f.Q.value = o.q ?? 1;
    const g = this._env();
    const nodes = [src, f, g];
    let out = dest;
    if (o.pan || o.panTo) {
      const p = ctx.createStereoPanner();
      p.pan.setValueAtTime(clamp(o.pan || 0, -1, 1), t);
      if (o.panTo !== undefined) p.pan.linearRampToValueAtTime(clamp(o.panTo, -1, 1), t + (o.a ?? 0.005) + (o.d ?? 0.2));
      p.connect(dest);
      out = p;
      nodes.push(p);
    }
    src.connect(f).connect(g).connect(out);
    let end;
    const a = o.a ?? 0.004;
    if (o.hold) {
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(o.gain ?? 0.3, t + a);
      g.gain.setValueAtTime(o.gain ?? 0.3, t + a + o.hold);
      g.gain.exponentialRampToValueAtTime(1e-4, t + a + o.hold + (o.d ?? 0.2));
      g.gain.linearRampToValueAtTime(0, t + a + o.hold + (o.d ?? 0.2) + 0.01);
      end = t + a + o.hold + (o.d ?? 0.2) + 0.02;
    } else {
      end = perc(g.gain, t, o.gain ?? 0.3, a, o.d ?? 0.2);
    }
    src._t0 = t;
    // random offset inside the noise buffer so bursts differ
    this.voices++;
    src.start(t, this.r() * (src.buffer.duration - 0.05));
    src.stop(end);
    cleanupOnEnd(src, nodes, () => { this.voices--; });
    return end;
  }

  /** Play a pre-rendered buffer. */
  buffer(dest, t, buf, { gain = 0.5, rate = 1, pan = 0, lp } = {}) {
    if (this.busy()) return t;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    rate *= this.pitch;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = gain; // static
    const nodes = [src, g];
    let head = g;
    if (lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lp;
      g.connect(f);
      head = f;
      nodes.push(f);
    }
    const { input, nodes: pn } = this._pan(dest, pan);
    nodes.push(...pn);
    head.connect(input);
    src.connect(g);
    src._t0 = t;
    this._src(src, t + buf.duration / rate + 0.02, nodes);
    return t + buf.duration / rate;
  }

  /** Several sine partials sharing one output. parts: [ratio, amp, decay] */
  partials(dest, t, f0, parts, vel, { pan = 0, attack = 0.002, maxF = 15000 } = {}) {
    if (this.busy(parts.length)) return t;
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.value = vel;
    const { input, nodes: pn } = this._pan(dest, pan);
    out.connect(input);
    const shared = [out, ...pn];
    let last = null, lastEnd = t;
    for (const [ratio, amp, dec, det = 0] of parts) {
      const f = f0 * ratio + det;
      if (f > maxF || f < 20) continue;
      const o = this._osc('sine', f, t);
      const g = this._env();
      o.connect(g).connect(out);
      const end = perc(g.gain, t, amp, attack, dec);
      this.voices++;
      o.start(t); o.stop(end);
      o.onended = () => { this.voices--; o.disconnect(); g.disconnect(); };
      if (end >= lastEnd) { lastEnd = end; last = o; }
    }
    if (last) {
      const prev = last.onended;
      last.onended = () => { prev(); for (const n of shared) n.disconnect(); };
    } else {
      for (const n of shared) n.disconnect();
    }
    return lastEnd;
  }

  // ------------------------------------------------------------- pitched
  musicBox(dest, t, midi, dur, vel = 0.7, o = {}) {
    const f = mtof(midi);
    const dec = clamp(1.7 * Math.sqrt(523 / f), 0.5, 2.6);
    return this.partials(dest, t, f, [
      [1, 0.55, dec],
      [2.0, 0.1, dec * 0.4, 0.6],
      [3.0, 0.035, dec * 0.22],
      [5.43, 0.05, 0.05],
    ], vel, o);
  }

  glock(dest, t, midi, dur, vel = 0.7, o = {}) {
    const f = mtof(midi);
    const k = clamp(Math.sqrt(880 / f), 0.6, 1.6);
    return this.partials(dest, t, f, [
      [1, 0.5, 1.3 * k],
      [2.756, 0.16, 0.3 * k],
      [5.404, 0.05, 0.08 * k],
    ], vel, o);
  }

  bell(dest, t, midi, dur, vel = 0.7, o = {}) {
    const f = mtof(midi);
    const L = o.long ? 4.2 : 2.0;
    return this.partials(dest, t, f, [
      [0.5, 0.22, L * 1.0],
      [1, 0.36, L * 0.8, 0.7],
      [1.19, 0.2, L * 0.55],
      [1.5, 0.1, L * 0.4],
      [2.0, 0.26, L * 0.6, -0.9],
      [2.52, 0.08, L * 0.3],
      [3.01, 0.06, L * 0.2],
    ], vel, { ...o, attack: 0.003 });
  }

  pulse(dest, t, midi, dur, vel = 0.7, o = {}) {
    const f = mtof(midi);
    return this.tone(dest, t, {
      wave: o.wave || 'pulse25', freq: f, gain: 0.22 * vel, sustain: true, dur,
      a: 0.006, dd: 0.12, s: 0.55, r: o.r ?? 0.07, lp: o.lp || 2400 + 1600 * vel, q: 0.5,
      vib: dur > 0.32 ? 0.006 : 0, vibDelay: 0.16, pan: o.pan,
    });
  }

  chipBass(dest, t, midi, dur, vel = 0.8) {
    return this.tone(dest, t, {
      wave: 'tri', freq: mtof(midi), gain: 0.42 * vel, sustain: true, dur,
      a: 0.004, dd: 0.1, s: 0.7, r: 0.05, lp: 1500, q: 0.4,
    });
  }

  warmBass(dest, t, midi, dur, vel = 0.8) {
    return this.tone(dest, t, {
      wave: 'warm', freq: mtof(midi), gain: 0.5 * vel, sustain: true, dur,
      a: 0.012, dd: 0.25, s: 0.65, r: 0.12, lp: 700, q: 0.5,
    });
  }

  /** Short chord stab. midi: array */
  stab(dest, t, midis, dur, vel = 0.6, o = {}) {
    if (this.busy(midis.length)) return t;
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = o.lp || 2200;
    f.Q.value = 0.4;
    const g = this._env();
    f.connect(g).connect(dest);
    const end = perc(g.gain, t, (0.16 * vel) / Math.sqrt(midis.length), 0.004, Math.max(0.08, dur));
    let last;
    for (const m of midis) {
      const osc = this._osc(o.wave || 'pulse12', mtof(m), t);
      osc.connect(f);
      this.voices++;
      osc.start(t); osc.stop(end);
      osc.onended = () => { this.voices--; osc.disconnect(); };
      last = osc;
    }
    const prev = last.onended;
    last.onended = () => { prev(); f.disconnect(); g.disconnect(); };
    return end;
  }

  /** Soft pad chord: detuned warm saws through a lowpass, slow envelope. */
  pad(dest, t, midis, dur, vel = 0.6, o = {}) {
    if (this.busy(midis.length * 2)) return t;
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    const cut = o.lp || 1100;
    f.frequency.setValueAtTime(cut * 0.6, t);
    f.frequency.linearRampToValueAtTime(cut, t + Math.min(dur, 1.5));
    f.Q.value = 0.3;
    const g = this._env();
    f.connect(g).connect(dest);
    const atk = o.a ?? Math.min(0.5, dur * 0.3);
    const end = adsr(g.gain, t, dur, (0.12 * vel) / Math.sqrt(midis.length), atk, 0.3, 0.85, o.r ?? 0.9);
    let last;
    for (const m of midis) {
      for (const det of [-7, 7]) {
        const osc = this._osc(o.wave || 'saw', mtof(m), t);
        osc.detune.value = det + (this.r() - 0.5) * 4;
        osc.connect(f);
        this.voices++;
        osc.start(t); osc.stop(end);
        osc.onended = () => { this.voices--; osc.disconnect(); };
        last = osc;
      }
    }
    const prev = last.onended;
    last.onended = () => { prev(); f.disconnect(); g.disconnect(); };
    return end;
  }

  /** Warm brass-ish voice for fanfares (filter opens on attack). */
  brass(dest, t, midi, dur, vel = 0.7, o = {}) {
    if (this.busy(2)) return t;
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(350, t);
    f.frequency.exponentialRampToValueAtTime(2600 * (0.6 + vel * 0.4), t + 0.05);
    f.frequency.exponentialRampToValueAtTime(1300, t + 0.3);
    const g = this._env();
    const { input, nodes: pn } = this._pan(dest, o.pan);
    f.connect(g).connect(input);
    const end = adsr(g.gain, t, dur, 0.16 * vel, 0.02, 0.15, 0.75, 0.12);
    let last;
    for (const det of [-6, 6]) {
      const osc = this._osc('saw', mtof(midi), t);
      osc.detune.value = det;
      osc.frequency.setValueAtTime(mtof(midi) * 0.985, t);
      osc.frequency.exponentialRampToValueAtTime(mtof(midi), t + 0.04);
      osc.connect(f);
      this.voices++;
      osc.start(t); osc.stop(end);
      osc.onended = () => { this.voices--; osc.disconnect(); };
      last = osc;
    }
    const prev = last.onended;
    last.onended = () => { prev(); f.disconnect(); g.disconnect(); for (const n of pn) n.disconnect(); };
    return end;
  }

  // --------------------------------------------------------- Karplus-Strong
  // Dombra: two gut/nylon strings plucked by the fingernail over a carved
  // pear-shaped bowl. Rendered once per (pitch, variant): KS string + nail
  // click + body resonances, then replayed from a cached buffer.
  _ksBuffer(midi, variant) {
    const key = midi * 8 + variant;
    const hit = this.ks.get(key);
    if (hit) return hit;
    const sr = this.ctx.sampleRate;
    const f = mtof(midi);
    const N = Math.max(2, Math.floor(sr / f - 0.5));
    const fEff = sr / (N + 0.5);
    const T60 = clamp(1.25 * Math.pow(147 / f, 0.35), 0.4, 1.6);
    const seconds = Math.min(1.4, T60 * 1.05 + 0.1);
    const len = Math.floor(sr * seconds);
    const out = new Float32Array(len);
    const line = new Float32Array(N);
    const r = makeRng(midi * 131 + variant * 17 + 3);
    // excitation: nail stroke = bright noise with a pick-position comb
    const bright = 0.55 + variant * 0.12;
    const exc = new Float32Array(N);
    let lp = 0;
    for (let i = 0; i < N; i++) { lp += bright * ((r() * 2 - 1) - lp); exc[i] = lp; }
    const P = Math.max(1, Math.floor(N * (0.1 + variant * 0.035)));
    let mean = 0;
    for (let i = 0; i < N; i++) { line[i] = exc[i] - 0.85 * exc[(i + P) % N]; mean += line[i]; }
    mean /= N;
    for (let i = 0; i < N; i++) line[i] -= mean;
    const R = Math.pow(0.001, 1 / (f * T60));
    // loss filter: a touch brighter than plain averaging (gut strings ring bright, then mellow)
    const w0 = 0.58, w1 = 0.42;
    let prevA = 0;
    for (let n = 0; n < len; n++) {
      const i = n % N;
      const a = line[i];
      const y = R * (w0 * a + w1 * prevA);
      prevA = a;
      line[i] = y;
      out[n] = y;
    }
    // nail click: 4 ms of high-passed noise at the onset
    const click = Math.floor(sr * 0.004);
    let hpPrev = 0, hp = 0;
    for (let n = 0; n < click && n < len; n++) {
      const w = r() * 2 - 1;
      hp = 0.6 * (hp + w - hpPrev);
      hpPrev = w;
      out[n] += hp * 0.35 * (1 - n / click);
    }
    // body: dry string + four resonances of the bowl and the top
    const body = [[175, 5, 0.9], [410, 4, 0.55], [1150, 3, 0.3], [2500, 3, 0.14]];
    const wet = new Float32Array(len);
    for (const [fc, q, g] of body) bandpassInto(out, wet, fc, q, g, sr);
    let peak = 0;
    for (let n = 0; n < len; n++) {
      const v = out[n] * 0.7 + wet[n];
      out[n] = v;
      const av = Math.abs(v);
      if (av > peak) peak = av;
    }
    const norm = peak > 0 ? 0.8 / peak : 1;
    const fadeIn = Math.floor(sr * 0.0006);
    for (let n = 0; n < len; n++) out[n] *= norm * (n < fadeIn ? n / fadeIn : 1);
    for (let n = 0; n < 512; n++) out[len - 1 - n] *= n / 512;
    const buf = this.ctx.createBuffer(1, len, sr);
    buf.copyToChannel(out, 0);
    const entry = { buf, rate: f / fEff };
    this.ks.set(key, entry);
    return entry;
  }

  /**
   * One dombra string. Uses recorded dombra notes when the bank has them
   * (assets.js DOMBRA), otherwise the Karplus-Strong string above.
   */
  dombra(dest, t, midi, dur, vel = 0.7, o = {}) {
    if (this.busy()) return t;
    const ctx = this.ctx;
    const sample = this.bank && this.bank.dombra(midi);
    const { buf, rate } = sample || this._ksBuffer(midi, o.variant ?? 0);
    const r = rate * this.pitch;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    // a hard stroke stretches the string: a few cents sharp, settling in 70 ms
    src.playbackRate.setValueAtTime(r * (1 + 0.004 * vel), t);
    src.playbackRate.exponentialRampToValueAtTime(r, t + 0.07);
    const g = this._env();
    const ring = Math.max(0.05, Math.min(dur + 0.05, buf.duration / r - 0.1));
    g.gain.setValueAtTime(0.5 * vel * (sample ? DOMBRA_SAMPLE_GAIN : 1), t);
    g.gain.setTargetAtTime(0, t + ring, 0.035);
    g.gain.linearRampToValueAtTime(0, t + ring + 0.2);
    const { input, nodes: pn } = this._pan(dest, o.pan);
    src.connect(g).connect(input);
    src._t0 = t;
    this._src(src, t + ring + 0.22, [src, g, ...pn]);
    return t + ring + 0.2;
  }

  /**
   * Both strings in one stroke (қағыс). midis: [lower, upper].
   * o.dir 'down' (low string first, full) | 'up' (high first, lighter, brighter).
   */
  strum(dest, t, midis, dur, vel = 0.7, o = {}) {
    const up = o.dir === 'up';
    const list = up ? [...midis].reverse() : midis;
    const gap = o.spread ?? (up ? 0.011 : 0.016);
    let end = t;
    list.forEach((m, i) => {
      const v = vel * (up ? 0.72 : 1) * (i ? 0.86 : 1);
      end = Math.max(end, this.dombra(dest, t + i * gap, m, dur, v, { variant: up ? 2 : i, pan: o.pan }));
    });
    return end;
  }

  // ---------------------------------------------------------- Kazakh voices
  /** Sybyzgy (end-blown flute): breathy, scoops up into the note, late vibrato. */
  sybyzgy(dest, t, midi, dur, vel = 0.7, o = {}) {
    if (this.busy(3)) return t;
    const ctx = this.ctx;
    const f = mtof(midi);
    const osc = this._osc('flute', f * 0.978, t);
    osc.frequency.exponentialRampToValueAtTime(f * this.pitch, t + 0.07);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.1;
    const lg = ctx.createGain();
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(f * 0.007, t + Math.min(0.35, dur * 0.6));
    lfo.connect(lg).connect(osc.frequency);
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 2600 + 1500 * vel;
    const g = this._env();
    const { input, nodes: pn } = this._pan(dest, o.pan);
    osc.connect(lpf).connect(g).connect(input);
    const end = adsr(g.gain, t, dur, 0.24 * vel, 0.045, 0.12, 0.8, 0.12);
    // breath: noise tuned around the note, plus a chiff on the attack
    const br = ctx.createBufferSource();
    br.buffer = this.pink;
    br.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f * 2;
    bp.Q.value = 1.4;
    const bg = this._env();
    br.connect(bp).connect(bg).connect(input);
    bg.gain.setValueAtTime(0, t);
    bg.gain.linearRampToValueAtTime(0.11 * vel, t + 0.025);
    bg.gain.setTargetAtTime(0.035 * vel, t + 0.03, 0.05);
    bg.gain.setTargetAtTime(0, t + dur, 0.04);
    bg.gain.linearRampToValueAtTime(0, end);
    this.voices += 2;
    lfo.start(t); lfo.stop(end);
    br.start(t, this.r() * 2); br.stop(end);
    lfo.onended = () => { this.voices--; lfo.disconnect(); lg.disconnect(); };
    br.onended = () => { this.voices--; br.disconnect(); bp.disconnect(); bg.disconnect(); };
    this._src(osc, end, [osc, lpf, g, ...pn]);
    return end;
  }

  /** Kobyz-like bowed drone: two rough saws, nasal formant, slow bow. */
  kobyz(dest, t, midi, dur, vel = 0.6, o = {}) {
    if (this.busy(3)) return t;
    const ctx = this.ctx;
    const f = mtof(midi);
    const pk = ctx.createBiquadFilter();
    pk.type = 'peaking'; pk.frequency.value = 950; pk.Q.value = 1.6; pk.gain.value = 7;
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass'; lpf.frequency.value = 2200; lpf.Q.value = 0.5;
    const g = this._env();
    const { input, nodes: pn } = this._pan(dest, o.pan);
    pk.connect(lpf).connect(g).connect(input);
    const end = adsr(g.gain, t, dur, 0.09 * vel, Math.min(0.35, dur * 0.3), 0.3, 0.85, 0.5);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 4.6;
    const lg = ctx.createGain();
    lg.gain.value = f * 0.005;
    lfo.connect(lg);
    let last;
    for (const det of [-5, 6]) {
      const osc = this._osc('saw', f, t);
      osc.detune.value = det;
      lg.connect(osc.frequency);
      osc.connect(pk);
      this.voices++;
      osc.start(t); osc.stop(end);
      osc.onended = () => { this.voices--; osc.disconnect(); };
      last = osc;
    }
    this.voices++;
    lfo.start(t); lfo.stop(end);
    lfo.onended = () => { this.voices--; lfo.disconnect(); lg.disconnect(); };
    const prev = last.onended;
    last.onended = () => { prev(); pk.disconnect(); lpf.disconnect(); g.disconnect(); for (const n of pn) n.disconnect(); };
    return end;
  }

  /** Asatayak: a staff with jingling rings, knocked on the floor. */
  asatayak(dest, t, vel = 0.6, o = {}) {
    const i = Math.floor(this.r() * this.sleighBufs.length);
    this.tone(dest, t, { wave: 'tri', freq: 240, to: 150, glide: 0.04, gain: 0.1 * vel, a: 0.002, d: 0.06, bp: 700, q: 1.4, pan: o.pan });
    return this.buffer(dest, t + 0.004, this.sleighBufs[i], { gain: 0.3 * vel, rate: 0.72 + this.r() * 0.08, pan: o.pan || 0, lp: 7000 });
  }

  /** Dauylpaz: small kettle drum. o.slap: a brighter edge stroke. */
  dauylpaz(dest, t, vel = 0.7, o = {}) {
    const end = this.tone(dest, t, { freq: o.slap ? 190 : 150, to: o.slap ? 140 : 96, glide: 0.09, gain: 0.5 * vel, a: 0.002, d: o.slap ? 0.12 : 0.24 });
    this.noise(dest, t, { ft: 'bandpass', f: o.slap ? 1700 : 380, q: 1, gain: (o.slap ? 0.16 : 0.12) * vel, a: 0.001, d: o.slap ? 0.05 : 0.07 });
    return end;
  }

  // ------------------------------------------------------------------ drums
  kick(dest, t, vel = 0.8, o = {}) {
    const end = this.tone(dest, t, { wave: 'sine', freq: o.f0 || 130, to: o.f1 || 46, glide: 0.11, gain: 0.85 * vel, a: 0.002, d: o.d || 0.3 });
    this.noise(dest, t, { ft: 'lowpass', f: 2200, q: 0.5, gain: 0.08 * vel, a: 0.001, d: 0.012 });
    return end;
  }

  snare(dest, t, vel = 0.7, o = {}) {
    this.tone(dest, t, { wave: 'tri', freq: 200, to: 160, glide: 0.06, gain: 0.18 * vel, a: 0.001, d: 0.07 });
    return this.noise(dest, t, { ft: 'bandpass', f: o.f || 1900, q: 0.6, gain: 0.32 * vel, a: 0.001, d: o.d || 0.15 });
  }

  hat(dest, t, vel = 0.5, o = {}) {
    return this.noise(dest, t, { ft: 'highpass', f: o.f || 7500, q: 0.4, gain: 0.16 * vel, a: 0.001, d: o.open ? 0.16 : 0.035 });
  }

  sleigh(dest, t, vel = 0.6, o = {}) {
    const i = Math.floor(this.r() * this.sleighBufs.length);
    return this.buffer(dest, t, this.sleighBufs[i], { gain: 0.34 * vel, rate: 0.94 + this.r() * 0.12, pan: o.pan || 0, lp: 9000 });
  }

  /** Tambourine-free "shaker": short high noise, for intensity layers. */
  shaker(dest, t, vel = 0.4) {
    return this.noise(dest, t, { ft: 'bandpass', f: 6500, q: 0.9, gain: 0.12 * vel, a: 0.008, d: 0.05 });
  }
}
