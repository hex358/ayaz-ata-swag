// Ambience beds: 'mountain' | 'interior' | 'finish' | 'off'.
// Each scene = a few looping noise layers + sparse random events scheduled
// from the engine's lookahead tick. Scenes crossfade over ~1.5 s.
import { renderCrackle } from './core.js';

const FADE = 1.5;

export class Ambience {
  constructor(eng) {
    this.eng = eng;
    this.kind = 'off';
    this.scene = null;
    this.fireBufs = null;
  }

  set(kind) {
    if (!['mountain', 'interior', 'finish', 'off'].includes(kind)) kind = 'off';
    if (kind === this.kind) return;
    this.kind = kind;
    const t = this.eng.ctx.currentTime;
    if (this.scene) this._dispose(this.scene, t);
    this.scene = kind === 'off' ? null : this._build(kind, t);
  }

  _dispose(scene, t) {
    scene.out.gain.cancelScheduledValues(t);
    scene.out.gain.setValueAtTime(scene.out.gain.value, t);
    scene.out.gain.linearRampToValueAtTime(0, t + FADE);
    for (const s of scene.sources) s.stop(t + FADE + 0.05);
    const last = scene.sources[0];
    last.onended = () => { for (const n of scene.nodes) { try { n.disconnect(); } catch (_) { /* */ } } };
    scene.dead = true;
  }

  _build(kind, t) {
    const { ctx, kit } = this.eng;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(1, t + FADE);
    out.connect(this.eng.ambIn);
    const scene = { kind, out, sources: [], nodes: [out], next: t + 2 };

    const loop = (buf, { type = 'lowpass', f = 800, q = 0.5, gain = 0.1, pan = 0, rate = 1, lfo = 0, lfoDepth = 0 } = {}) => {
      const s = ctx.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      s.playbackRate.value = rate;
      const flt = ctx.createBiquadFilter();
      flt.type = type;
      flt.frequency.value = f;
      flt.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = gain;
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      s.connect(flt).connect(g).connect(p).connect(out);
      s.start(t, Math.random() * buf.duration);
      scene.sources.push(s);
      scene.nodes.push(s, flt, g, p);
      if (lfo) {
        const o = ctx.createOscillator();
        o.frequency.value = lfo;
        const d = ctx.createGain();
        d.gain.value = lfoDepth;
        o.connect(d).connect(g.gain);
        o.start(t);
        scene.sources.push(o);
        scene.nodes.push(o, d);
      }
      return { s, flt, g };
    };

    if (kind === 'mountain') {
      loop(kit.brown, { f: 420, gain: 0.12, pan: -0.3, lfo: 0.06, lfoDepth: 0.07 });
      loop(kit.brown, { f: 520, gain: 0.1, pan: 0.35, rate: 0.93, lfo: 0.083, lfoDepth: 0.06 });
      loop(kit.pink, { type: 'bandpass', f: 1300, q: 0.6, gain: 0.018, lfo: 0.11, lfoDepth: 0.014 });
    } else if (kind === 'interior') {
      if (!this.fireBufs) {
        this.fireBufs = [
          renderCrackle(ctx, { seconds: 5.3, seed: 21, density: 16, shape: 'even', loop: true }),
          renderCrackle(ctx, { seconds: 7.1, seed: 22, density: 9, shape: 'even', loop: true }),
        ];
      }
      loop(kit.brown, { f: 190, gain: 0.16 });                                   // warm room tone
      loop(kit.brown, { f: 320, gain: 0.12, pan: 0.25, lfo: 0.4, lfoDepth: 0.05 }); // fire roar
      loop(this.fireBufs[0], { type: 'bandpass', f: 2400, q: 0.5, gain: 0.07, pan: 0.3 });
      loop(this.fireBufs[1], { type: 'lowpass', f: 1600, q: 0.5, gain: 0.1, pan: 0.2 });
      scene.tickAt = t + 0.5;
    } else if (kind === 'finish') {
      loop(kit.brown, { f: 380, gain: 0.18, pan: -0.2, lfo: 0.07, lfoDepth: 0.06 });
      const crowd = this.eng.samples && this.eng.samples.loop('crowd');
      if (crowd) loop(crowd, { type: 'highpass', f: 80, gain: 0.5 });
      else {
        // crowd murmur: pink noise through vowel-like bands with jittery AM
        [[480, -0.5, 3.1], [1150, 0.1, 4.3], [2300, 0.55, 5.7]].forEach(([f, pan, rate], i) => {
          loop(kit.pink, { type: 'bandpass', f, q: 1.6, gain: 0.07 - i * 0.015, pan, lfo: rate, lfoDepth: 0.035 - i * 0.008 });
        });
      }
      // the people at the rink cheer as Ayaz Ata glides in
      if (this.eng.fx) this.eng.sfx('cheer', { size: 0.8 });
    }
    return scene;
  }

  /** Called from the engine tick: schedule sparse random events ahead. */
  tick(lookahead) {
    const sc = this.scene;
    if (!sc || sc.dead || this.eng.paused) return;
    const { ctx, kit } = this.eng;
    const horizon = ctx.currentTime + lookahead;
    const dest = sc.out;
    if (sc.kind === 'interior') {
      // soft clock: tick-tock
      while (sc.tickAt < horizon) {
        const tock = Math.round(sc.tickAt) % 2;
        kit.tone(dest, sc.tickAt, { freq: tock ? 2100 : 2500, gain: 0.012, a: 0.001, d: 0.02, pan: -0.4 });
        sc.tickAt += 1;
      }
    }
    if (sc.next > horizon) return;
    const t = Math.max(sc.next, ctx.currentTime + 0.01);
    const r = kit.r();
    if (sc.kind === 'mountain') {
      // a gust swell, or far-away twinkles from the valley
      if (r < 0.6) kit.noise(dest, t, { buf: kit.pink, ft: 'bandpass', f: 600 + r * 600, fTo: 1200, fDur: 2.5, q: 0.7, gain: 0.05, a: 1.4, hold: 0.4, d: 1.6, pan: (kit.r() - 0.5) * 1.4, panTo: (kit.r() - 0.5) * 1.4 });
      else [0, 1, 2].forEach((i) => kit.glock(this.eng.sfxHall, t + i * 0.18, 91 + [0, 4, 7][i], 0.2, 0.05, { pan: 0.6 }));
      sc.next = t + 5 + kit.r() * 9;
    } else if (sc.kind === 'interior') {
      // log pop
      kit.noise(dest, t, { ft: 'bandpass', f: 1800 + r * 1500, q: 0.8, gain: 0.08 + r * 0.06, a: 0.001, d: 0.04, pan: 0.3 });
      sc.next = t + 1.5 + kit.r() * 4;
    } else if (sc.kind === 'finish') {
      // distant cheer swell
      kit.noise(dest, t, { buf: kit.pink, ft: 'bandpass', f: 1100 + r * 500, q: 1.1, gain: 0.07, a: 0.5, hold: 0.6, d: 1.2, pan: (kit.r() - 0.5) });
      sc.next = t + 5 + kit.r() * 8;
    }
  }
}
