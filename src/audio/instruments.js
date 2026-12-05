// Instrument voices. Every voice: own envelope, starts/stops on the audio
// clock, disconnects itself on end. Signature for pitched voices:
//   kit.<name>(dest, time, midi, durSeconds, velocity, opts)
import {
  clamp, mtof, makeRng, makeWaves, makeNoiseBuffer, renderSleigh, renderCrackle,
  renderVinyl, cleanupOnEnd, perc, adsr,
} from './core.js';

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
  _ksBuffer(midi, variant) {
    const key = midi * 8 + variant;
    const hit = this.ks.get(key);
    if (hit) return hit;
    const sr = this.ctx.sampleRate;
    const f = mtof(midi);
    const N = Math.max(2, Math.floor(sr / f - 0.5));
    const fEff = sr / (N + 0.5);
    const T60 = clamp(1.35 * Math.pow(147 / f, 0.35), 0.45, 1.8);
    const seconds = Math.min(1.5, T60 * 1.1 + 0.1);
    const len = Math.floor(sr * seconds);
    const out = new Float32Array(len);
    const line = new Float32Array(N);
    const r = makeRng(midi * 131 + variant * 17 + 3);
    // excitation: soft-picked noise with a pick-position comb
    const bright = 0.45 + variant * 0.12;
    const exc = new Float32Array(N);
    let lp = 0;
    for (let i = 0; i < N; i++) { lp += bright * ((r() * 2 - 1) - lp); exc[i] = lp; }
    const P = Math.max(1, Math.floor(N * (0.11 + variant * 0.03)));
    let mean = 0;
    for (let i = 0; i < N; i++) { line[i] = exc[i] - 0.85 * exc[(i + P) % N]; mean += line[i]; }
    mean /= N;
    for (let i = 0; i < N; i++) line[i] -= mean;
    const R = Math.pow(0.001, 1 / (f * T60));
    let prevA = 0, peak = 0;
    for (let n = 0; n < len; n++) {
      const i = n % N;
      const a = line[i];
      const y = R * (0.5 * a + 0.5 * prevA);
      prevA = a;
      line[i] = y;
      out[n] = y;
      const ay = Math.abs(y);
      if (ay > peak) peak = ay;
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

  /** Dombra string pluck (Karplus-Strong, rendered once per pitch). */
  dombra(dest, t, midi, dur, vel = 0.7, o = {}) {
    if (this.busy()) return t;
    const ctx = this.ctx;
    const { buf, rate } = this._ksBuffer(midi, o.variant ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = this._env();
    const ring = Math.min(dur + 0.05, buf.duration / rate - 0.1);
    g.gain.setValueAtTime(0.5 * vel, t);
    g.gain.setTargetAtTime(0, t + ring, 0.035);
    g.gain.linearRampToValueAtTime(0, t + ring + 0.2);
    src.connect(g).connect(dest);
    src._t0 = t;
    this._src(src, t + ring + 0.22, [src, g]);
    return t + ring + 0.2;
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
