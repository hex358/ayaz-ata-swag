// Lookahead music sequencer. The engine calls tick() from one setInterval
// (~25 ms); notes are scheduled ~0.15 s ahead on the audio clock. No per-note
// timers. Tracks are data (see tracks/*.js) compiled to a 16th-note grid.
import { clamp, noteToMidi, smoothstep, makeRng } from './core.js';

const DRUMS = new Set(['kick', 'snare', 'hat', 'sleigh', 'shaker', 'asatayak', 'dauylpaz']);
const CHORDS = new Set(['pad', 'stab', 'strum']);

/** Layer gain as a function of music intensity 0..1. */
export function layerAmount(layer, x) {
  switch (layer) {
    case 'drums': return smoothstep(0.18, 0.5, x);
    case 'arp': return smoothstep(0.45, 0.8, x);
    case 'lift': return smoothstep(0.7, 1.0, x);
    case 'calm': return 1 - 0.75 * smoothstep(0.4, 0.9, x);
    default: return 1;
  }
}

function parseDur(s) {
  if (s.includes('/')) {
    const [a, b] = s.split('/').map(Number);
    return a / b;
  }
  return Number(s);
}

/** Builder handed to track.build(b). Beats are quarter notes from loop start. */
export class TrackBuilder {
  constructor() { this.events = []; }

  /** Add a single event. midi: number | note name | array (chord). */
  add(inst, beat, midi, dur = 1, vel = 0.7, opts) {
    const m = midi === null || midi === undefined ? null
      : Array.isArray(midi) ? midi.map(noteToMidi) : noteToMidi(midi);
    this.events.push({ inst, beat, midi: m, dur, vel, opts });
  }

  /**
   * Melody string: "B4 B4 B4:2 | D5:1.5 A4:0.5 r:1 G3+B3+D4:2"
   * Durations persist until changed. Returns the beat after the last token.
   */
  seq(inst, beat, str, { vel = 0.7, tr = 0, legato = 0.92, accent = null, opts } = {}) {
    let dur = 1;
    let b = beat;
    let idx = 0;
    for (const tok of str.trim().split(/\s+/)) {
      if (tok === '|' || tok === '') continue;
      const [name, d] = tok.split(':');
      if (d) dur = parseDur(d);
      if (name !== 'r' && name !== '-') {
        const notes = name.split('+').map((n) => noteToMidi(n) + tr);
        const v = accent ? vel * accent(idx, b) : vel;
        this.add(inst, b, notes.length === 1 ? notes[0] : notes, dur * legato, v, opts);
      }
      b += dur;
      idx++;
    }
    return b;
  }

  /** Repeating drum/percussion hits: pattern string of 16ths, 'x' = hit, 'o' = soft, '.' = rest. */
  pattern(inst, beat, bars, pat, { vel = 0.7, soft = 0.45, beatsPerBar = 4, opts } = {}) {
    const steps = pat.replace(/\s|\|/g, '');
    const per = steps.length;
    const stepBeats = beatsPerBar / per;
    for (let bar = 0; bar < bars; bar++) {
      for (let i = 0; i < per; i++) {
        const c = steps[i];
        if (c === '.') continue;
        const v = c === 'x' ? vel : c === 'X' ? Math.min(1, vel * 1.25) : vel * soft;
        this.add(inst, beat + bar * beatsPerBar + i * stepBeats, null, stepBeats, v, opts);
      }
    }
  }
}

export class TrackInstance {
  constructor(engine, def, startTime, intensity, fadeIn = 1.2) {
    this.engine = engine;
    this.ctx = engine.ctx;
    this.kit = engine.kit;
    this.def = def;
    this.id = def.id;
    this.rng = makeRng(def.seed || 77);
    const ctx = this.ctx;

    this.out = ctx.createGain();
    this.roomOut = ctx.createGain();
    this.hallOut = ctx.createGain();
    this.out.connect(engine.musicIn);
    this.roomOut.connect(engine.roomIn);
    this.hallOut.connect(engine.hallIn);
    for (const g of [this.out, this.roomOut, this.hallOut]) {
      g.gain.setValueAtTime(0, startTime);
      g.gain.linearRampToValueAtTime(def.level ?? 1, startTime + Math.max(0.02, fadeIn));
    }

    this.intensity = intensity;
    this.buses = {};
    for (const [name, inst] of Object.entries(def.instruments)) this.buses[name] = this._makeBus(name, inst, startTime);

    const b = new TrackBuilder();
    def.build(b, def);
    this.beatsPerBar = def.beatsPerBar || 4;
    this.totalSteps = def.bars * this.beatsPerBar * 4;
    this.grid = Array.from({ length: this.totalSteps }, () => []);
    for (const e of b.events) {
      const pos = e.beat * 4;
      const step = Math.floor(pos + 1e-6);
      if (step < 0 || step >= this.totalSteps) continue;
      e.off = pos - step;
      this.grid[step].push(e);
    }
    this.stepDur = 60 / def.bpm / 4;
    this.step = 0;
    this.next = startTime;
    this.t0 = startTime;
    this.cutAt = Infinity;
    this.stopped = false;
    this.loops = [];
    if (def.onStart) def.onStart(this, startTime);
  }

  _makeBus(name, inst, t) {
    const ctx = this.ctx;
    const input = ctx.createGain();
    let head = input;
    const nodes = [input];
    for (const f of inst.filters || []) {
      const bq = ctx.createBiquadFilter();
      bq.type = f.type;
      bq.frequency.value = f.f;
      if (f.q !== undefined) bq.Q.value = f.q;
      if (f.g !== undefined) bq.gain.value = f.g;
      head.connect(bq);
      head = bq;
      nodes.push(bq);
    }
    const pan = ctx.createStereoPanner();
    pan.pan.value = inst.pan || 0;
    const level = ctx.createGain();
    const amt = (inst.gain ?? 1) * layerAmount(inst.layer, this.intensity);
    level.gain.setValueAtTime(amt, t);
    head.connect(pan).connect(level).connect(this.out);
    nodes.push(pan, level);
    if (inst.room) {
      const s = ctx.createGain();
      s.gain.value = inst.room;
      level.connect(s).connect(this.roomOut);
      nodes.push(s);
    }
    if (inst.hall) {
      const s = ctx.createGain();
      s.gain.value = inst.hall;
      level.connect(s).connect(this.hallOut);
      nodes.push(s);
    }
    return { name, inst, input, level, nodes, target: amt };
  }

  setIntensity(x, t) {
    this.intensity = x;
    for (const bus of Object.values(this.buses)) {
      const amt = (bus.inst.gain ?? 1) * layerAmount(bus.inst.layer, x);
      if (Math.abs(amt - bus.target) < 1e-3) continue;
      bus.target = amt;
      bus.level.gain.setTargetAtTime(amt, t, 0.5);
    }
  }

  _audible(bus) {
    return bus.target > 0.002 || bus.level.gain.value > 0.002;
  }

  /** Play one note on an instrument bus at absolute time. durBeats in beats. */
  play(instName, time, midi, durBeats, vel, opts) {
    const bus = this.buses[instName];
    if (!bus || !this._audible(bus)) return;
    // priority: music yields to SFX once the shared voice pool gets busy
    if (this.kit.voices > this.kit.musicVoiceCap) return;
    const type = bus.inst.type;
    const fn = this.kit[type];
    if (!fn) return;
    const dur = durBeats * this.stepDur * 4;
    const o = bus.inst.opts ? { ...bus.inst.opts, ...(opts || {}) } : opts || {};
    const v = clamp(vel * (1 + (this.rng() - 0.5) * (bus.inst.velJitter ?? 0.1)), 0, 1.2);
    if (DRUMS.has(type)) fn.call(this.kit, bus.input, time, v, o);
    else if (CHORDS.has(type)) fn.call(this.kit, bus.input, time, Array.isArray(midi) ? midi : [midi], dur, v, o);
    else if (Array.isArray(midi)) for (const m of midi) fn.call(this.kit, bus.input, time, m, dur, v, o);
    else fn.call(this.kit, bus.input, time, midi, dur, v, o);
  }

  /** Time the loop comes back to its first step. */
  boundary() {
    return this.next + ((this.totalSteps - this.step) % this.totalSteps) * this.stepDur;
  }

  scheduleUntil(tEnd) {
    if (this.stopped && this.next > this.stopAt) return;
    tEnd = Math.min(tEnd, this.cutAt);
    const now = this.ctx.currentTime;
    // fell behind (tab throttled / resumed): jump forward instead of bursting
    if (this.next < now - 0.05) this.next = now + 0.03;
    const def = this.def;
    while (this.next < tEnd) {
      const s = this.step;
      const t = this.next;
      const sw = def.swing && s % 2 === 1 ? def.swing * this.stepDur : 0;
      for (const e of this.grid[s]) {
        const inst = def.instruments[e.inst];
        const hum = inst && inst.human ? (this.rng() - 0.5) * inst.human : 0;
        const at = Math.max(now, t + e.off * this.stepDur + (e.off === 0 ? sw : 0) + hum);
        this.play(e.inst, at, e.midi, e.dur, e.vel, e.opts);
      }
      if (def.onStep) {
        const bar = Math.floor(s / (this.beatsPerBar * 4));
        def.onStep(this, s, t + sw, s % (this.beatsPerBar * 4), bar);
      }
      this.step = (s + 1) % this.totalSteps;
      this.next += this.stepDur;
    }
  }

  /** Continuous looping buffer on an instrument bus (vinyl hiss, drones). */
  startLoop(instName, buffer, gain, t, { rate = 1, lp } = {}) {
    const bus = this.buses[instName];
    if (!bus) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    let head = g;
    const nodes = [src, g];
    if (lp) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lp;
      g.connect(f);
      head = f;
      nodes.push(f);
    }
    head.connect(bus.input);
    src.connect(g);
    src.start(t, Math.random() * buffer.duration * 0.5);
    this.loops.push({ src, nodes });
  }

  stop(t, fade = 1.2, cutAt = Infinity) {
    if (this.stopped) return;
    this.stopped = true;
    this.stopAt = t + fade;
    this.cutAt = cutAt; // shuffle: never start the loop again under the fade
    for (const g of [this.out, this.roomOut, this.hallOut]) {
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0, t + fade);
    }
    for (const l of this.loops) l.src.stop(t + fade + 0.05);
    // audio-clock timer for cleanup (works in Offline contexts too)
    const timer = this.ctx.createConstantSource();
    const z = this.ctx.createGain();
    z.gain.value = 0;
    timer.connect(z).connect(this.out);
    timer.start(t);
    timer.stop(t + fade + 3.5); // let reverb tails & released notes finish
    timer.onended = () => {
      timer.disconnect(); z.disconnect();
      for (const l of this.loops) for (const n of l.nodes) n.disconnect();
      for (const bus of Object.values(this.buses)) for (const n of bus.nodes) n.disconnect();
      this.out.disconnect(); this.roomOut.disconnect(); this.hallOut.disconnect();
      this.done = true;
    };
  }
}

/**
 * A recorded track (assets.js MUSIC): one looping BufferSource with a fade.
 * Same surface as TrackInstance, so the player treats both alike.
 */
export class FileTrack {
  constructor(engine, id, rec, buffer, startTime, fadeIn = 1.2) {
    const ctx = engine.ctx;
    this.engine = engine;
    this.ctx = ctx;
    this.id = id;
    this.file = rec.file;
    this.isFile = true;
    this.out = ctx.createGain();
    this.out.connect(engine.musicIn);
    this.out.gain.setValueAtTime(0, startTime);
    this.out.gain.linearRampToValueAtTime(rec.gain ?? 0.8, startTime + Math.max(0.02, fadeIn));
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const loopEnd = rec.loopEnd || buffer.duration;
    const loopStart = Math.min(rec.loopStart || 0, loopEnd - 0.5);
    src.loopStart = loopStart;
    src.loopEnd = loopEnd;
    src.connect(this.out);
    src.start(startTime);
    this.src = src;
    this.t0 = startTime;
    this.first = loopEnd;
    this.lapDur = loopEnd - loopStart;
    this.stopped = false;
  }

  /** Next loop boundary (end of the current pass through the file). */
  boundary() {
    const el = this.ctx.currentTime - this.t0;
    if (el < this.first) return this.t0 + this.first;
    return this.t0 + this.first + Math.ceil((el - this.first + 1e-3) / this.lapDur) * this.lapDur;
  }

  scheduleUntil() {}
  setIntensity() {}

  stop(t, fade = 1.2, cutAt = Infinity) {
    if (this.stopped) return;
    this.stopped = true;
    this.stopAt = t + fade;
    const g = this.out.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0, t + fade);
    this.src.stop(Math.min(t + fade + 0.05, cutAt));
    this.src.onended = () => {
      this.src.disconnect();
      this.out.disconnect();
      this.done = true;
      // decoded music is big: free it unless the same file plays again
      if (this.engine.music.current?.file !== this.file) this.engine.samples.release(this.file);
    };
  }
}

/** Minimum seconds a track plays in shuffle before the next one comes in. */
const SHUFFLE_MIN = 45;

export class MusicPlayer {
  constructor(engine, tracks, recorded = {}) {
    this.engine = engine;
    this.tracks = tracks;
    this.recorded = recorded;
    this.current = null;
    this.fading = [];
    this.intensity = 0.3;
    this.paused = false;
    this.shuffle = false;
    this.shuffleMin = SHUFFLE_MIN;
    this.id = 'off';
    this._rng = Math.random;
  }

  has(id) { return !!(this.tracks[id] || (this.recorded[id] && this.recorded[id].file)); }

  /** Every playable track id (recorded ones only once their file is shipped). */
  ids() {
    const out = Object.keys(this.tracks);
    for (const [id, r] of Object.entries(this.recorded)) if (r.file && !out.includes(id)) out.push(id);
    return out;
  }

  play(id, fade = 1.2) {
    if (id === 'shuffle') {
      if (this.shuffle && this.current) return;
      this.shuffle = true;
      this._start(this._pick(), fade);
      return;
    }
    if (!this.shuffle && id === this.id && this.current) return;
    this.shuffle = false;
    this._start(this.has(id) ? id : 'off', fade);
  }

  /** Next shuffle pick: recorded tracks first when there are any, never the same twice. */
  _pick() {
    const all = this.ids().filter((x) => x !== this.id);
    const rec = all.filter((x) => this.recorded[x] && this.recorded[x].file && !this.engine.samples.failed.has(this.recorded[x].file));
    const pool = rec.length >= 2 ? rec : all;
    return pool.length ? pool[Math.floor(this._rng() * pool.length) % pool.length] : this.id;
  }

  _start(id, fade = 1.2, at, cutAt) {
    const ctx = this.engine.ctx;
    const now = ctx.currentTime;
    const t = Math.max(now, at ?? now);
    if (this.current) {
      this.current.stop(t, fade, cutAt);
      this.fading.push(this.current);
      this.current = null;
    }
    this.id = id;
    if (id === 'off') return;
    const rec = this.recorded[id];
    if (rec && rec.file) {
      const buf = this.engine.samples.get(rec.file);
      if (buf) {
        this.current = new FileTrack(this.engine, id, rec, buf, t + 0.05, fade);
        return;
      }
      // not decoded yet: play the synth twin meanwhile (if any), switch when ready
      if (this.tracks[id]) this.current = new TrackInstance(this.engine, this.tracks[id], t + 0.05, this.intensity, fade);
      this.engine.samples.load(rec.file).then((b) => {
        if (b && this.id === id && (!this.current || !this.current.isFile)) this._start(id, 1.5);
      });
      return;
    }
    if (this.tracks[id]) this.current = new TrackInstance(this.engine, this.tracks[id], t + 0.05, this.intensity, fade);
  }

  /** Decode a recorded track ahead of time (offline checks). */
  preload(id) {
    const rec = this.recorded[id];
    return rec && rec.file ? this.engine.samples.load(rec.file) : Promise.resolve(null);
  }

  setIntensity(x) {
    this.intensity = clamp(x, 0, 1);
    const t = this.engine.ctx.currentTime;
    if (this.current) this.current.setIntensity(this.intensity, t);
  }

  tick(lookahead) {
    if (this.paused) return;
    const now = this.engine.ctx.currentTime;
    const tEnd = now + lookahead;
    if (this.current) this.current.scheduleUntil(tEnd);
    for (const f of this.fading) f.scheduleUntil(Math.min(tEnd, f.stopAt));
    this.fading = this.fading.filter((f) => !f.done && now < f.stopAt + 4);
    // shuffle: change track on a loop boundary once it has played long enough
    const c = this.current;
    if (this.shuffle && c) {
      const b = c.boundary();
      if (b - c.t0 >= this.shuffleMin && b <= tEnd + 0.6) this._start(this._pick(), 1.2, b - 0.5, b);
    }
  }

  setPaused(on) {
    this.paused = on;
  }
}
