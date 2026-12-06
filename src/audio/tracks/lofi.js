// "Домбыра лофи" — original Kazakh-flavoured lo-fi (was the 'dombra' track before AU2).
// Two Karplus-Strong dombra strings tuned a fourth apart (D3 / G3), played in
// parallel fourths with a kui-like gallop strum (dum-da-da), a plucked hook,
// soft lo-fi kick/snare, vinyl hiss and a warm pad. D dorian, 88 bpm.

const CHORDS = ['Dm9', 'G9', 'Fmaj7', 'C/E'];
const PAD = { Dm9: [53, 57, 60, 64], G9: [53, 57, 59, 62], Fmaj7: [52, 57, 60, 65], 'C/E': [52, 55, 60, 62] };
const ROOT = { Dm9: 38, G9: 43, Fmaj7: 41, 'C/E': 40 };

// lower-string note per beat (upper string = +5 semitones, a fourth)
const RIFF = [
  ['D3', 'D3', 'F3', 'E3'], ['D3', 'D3', 'A3', 'G3'], ['F3', 'F3', 'E3', 'D3'], ['E3', 'E3', 'G3', 'E3'],
  ['D3', 'F3', 'G3', 'A3'], ['A3', 'G3', 'E3', 'D3'], ['F3', 'A3', 'G3', 'F3'], ['E3', 'D3', 'E3', 'D3'],
];

const HOOK = `
  D4:0.75 C4:0.25 A3:0.5 G3:0.5 A3:1 r:1 |
  B3:0.5 A3 G3 E3 G3:1 r:1 |
  A3:0.75 G3:0.25 F3:0.5 E3 F3 A3 C4:1 |
  B3:0.5 A3 G3 E3 D3:2 |
  D4:0.75 C4:0.25 A3:0.5 G3 A3 C4 D4:1 |
  E4:0.5 D4 B3 G3 A3:1 G3:0.5 E3 |
  F3:0.5 G3 A3 C4 A3 G3 F3 E3 |
  D3:3 r:1`;

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = (n) => NOTE[n[0]] + (Number(n[n.length - 1]) + 1) * 12 + (n[1] === 'b' ? -1 : n[1] === '#' ? 1 : 0);

function strum(b, inst, beat, low, vel, dir, len) {
  const pair = dir === 'down' ? [low, low + 5] : [low + 5, low];
  pair.forEach((m, i) => b.add(inst, beat + i * 0.03, m, len, vel * (i ? 0.85 : 1), { variant: i ? 1 : 0 }));
}

export default {
  id: 'lofi',
  title: { ru: 'Домбра-лофи', kk: 'Домбыра лофи', en: 'Dombra lo-fi' },
  bpm: 88,
  beatsPerBar: 4,
  bars: 16,
  swing: 0.14,
  seed: 1991,
  level: 0.85,
  instruments: {
    dombra: {
      type: 'dombra', gain: 1.25, pan: -0.08, room: 0.22, human: 0.008,
      filters: [
        { type: 'highpass', f: 90, q: 0.5 },
        { type: 'peaking', f: 230, q: 1.1, g: 3.5 },
        { type: 'peaking', f: 1250, q: 1.3, g: 2.5 },
        { type: 'lowpass', f: 5200, q: 0.5 },
      ],
    },
    hook: {
      type: 'dombra', gain: 1.2, pan: 0.18, room: 0.25, human: 0.006, opts: { variant: 2 },
      filters: [{ type: 'peaking', f: 1400, q: 1, g: 3 }, { type: 'lowpass', f: 6000, q: 0.5 }],
    },
    tremolo: {
      type: 'dombra', layer: 'arp', gain: 0.75, pan: 0.35, room: 0.2, human: 0.005,
      filters: [{ type: 'highpass', f: 200, q: 0.5 }, { type: 'lowpass', f: 5000, q: 0.5 }],
    },
    pad: { type: 'pad', gain: 0.75, room: 0.35, opts: { lp: 850, wave: 'warm' } },
    bass: { type: 'warmBass', gain: 1.05 },
    kick: { type: 'kick', gain: 0.9, filters: [{ type: 'lowpass', f: 3000, q: 0.5 }], opts: { f0: 110, f1: 44, d: 0.35 } },
    snare: {
      type: 'snare', gain: 0.55, room: 0.18, human: 0.01, opts: { f: 1500, d: 0.18 },
      filters: [{ type: 'lowpass', f: 3600, q: 0.5 }],
    },
    hat: { type: 'hat', layer: 'drums', gain: 0.55, pan: 0.25, human: 0.006, filters: [{ type: 'lowpass', f: 9000 }] },
    ghost: { type: 'snare', layer: 'drums', gain: 0.25, opts: { f: 1800, d: 0.08 }, filters: [{ type: 'lowpass', f: 3200 }] },
    shaker: { type: 'shaker', layer: 'lift', gain: 0.8, pan: -0.3 },
    vinyl: { type: 'none', gain: 0.32, filters: [{ type: 'lowpass', f: 6500 }] },
  },
  onStart(inst, t) {
    inst.startLoop('vinyl', inst.kit.vinylBuf, 1, t);
  },
  build(b) {
    for (let bar = 0; bar < 16; bar++) {
      const t = bar * 4;
      const c = CHORDS[bar % 4];
      b.add('pad', t, PAD[c], 4, 0.75);
      b.add('bass', t, ROOT[c], 1.4, 0.95);
      b.add('bass', t + 1.75, ROOT[c], 0.25, 0.5);
      b.add('bass', t + 2.5, ROOT[c] + (bar % 2 ? 7 : 12), 1, 0.7);
      const riff = RIFF[bar % 8];
      for (let beat = 0; beat < 4; beat++) {
        const low = midi(riff[beat]);
        const at = t + beat;
        if (bar < 8) {
          // gallop: DOWN . down up
          strum(b, 'dombra', at, low, 0.95, 'down', 0.45);
          strum(b, 'dombra', at + 0.5, low, 0.5, 'down', 0.22);
          strum(b, 'dombra', at + 0.75, low, 0.42, 'up', 0.22);
        } else {
          strum(b, 'dombra', at, low, 0.6, 'down', 0.6);
          strum(b, 'dombra', at + 0.75, low, 0.3, 'up', 0.22);
        }
        // tremolo double (intensity): 16th strums an octave up
        for (let s = 0; s < 4; s++) strum(b, 'tremolo', at + s * 0.25, low + 12, s === 0 ? 0.7 : 0.4, s % 2 ? 'up' : 'down', 0.2);
      }
    }
    b.seq('hook', 32, HOOK, { vel: 0.85, legato: 1 });
    b.pattern('kick', 0, 16, 'x......x..x.....', { vel: 0.9 });
    b.pattern('snare', 0, 16, '....x.......x...', { vel: 0.8 });
    b.pattern('hat', 0, 16, 'x.o.x.o.x.o.x.oo', { vel: 0.7, soft: 0.5 });
    b.pattern('ghost', 0, 16, '.......o.o....o.', { vel: 0.8 });
    b.pattern('shaker', 0, 16, 'o.x.o.x.o.x.o.x.', { vel: 0.7 });
  },
};
