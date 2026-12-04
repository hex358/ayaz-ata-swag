// "Тау" — original upbeat chiptune for speed runs. D major, 160 bpm.
// Octave-bouncing bass, 8th-note arps, syncopated soft-filtered pulse lead.

const CH = {
  D: [62, 66, 69], 'A/C#': [61, 64, 69], Bm: [59, 62, 66], G: [59, 62, 67],
  A: [61, 64, 69], 'F#m': [61, 66, 69],
};
const ROOT = { D: 38, 'A/C#': 37, Bm: 35, G: 43, A: 45, 'F#m': 42 };
const PROG = ['D', 'A/C#', 'Bm', 'G', 'D', 'A', 'G', 'A', 'G', 'A', 'F#m', 'Bm', 'G', 'A', 'D', 'D'];

const LEAD_A = `
  A4:0.5 D5 F#5:0.75 E5:0.25 D5:0.5 E5 F#5:1 |
  E5:0.5 C#5 A4:1 r:0.5 E5 A5:1 |
  F#5:0.75 E5:0.25 D5:0.5 B4 r D5 F#5 B5 |
  A5:1.5 G5:0.5 F#5 E5 D5:1 |
  A4:0.5 D5 F#5:0.75 E5:0.25 D5:0.5 F#5 A5:1 |
  B5:0.5 A5 E5:1 r:0.5 C#5 E5:1 |
  D5:0.5 E5 F#5 G5 A5:0.75 B5:0.25 A5:0.5 G5 |
  F#5:0.5 E5 C#5 E5 A5:2`;

const LEAD_B = `
  B5:0.75 A5:0.25 G5:0.5 D5 r G5 B5:1 |
  C#6:0.75 B5:0.25 A5:0.5 E5 r A5 C#6:1 |
  A5:0.5 C#6 F#5 A5 C#6 F#5 E5:1 |
  D6:1.5 C#6:0.5 B5:1 F#5:1 |
  G5:0.5 A5 B5 D6 B5 A5 G5:1 |
  A5:0.5 B5 C#6 E6 C#6 B5 A5:1 |
  F#5:0.5 A5 D6:1.5 C#6:0.25 B5 A5:1 |
  D6:1 r:0.5 A5 F#5 E5 D5 C#5`;

export default {
  id: 'tau',
  title: { ru: 'Тау', kk: 'Тау', en: 'Tau' },
  bpm: 160,
  beatsPerBar: 4,
  bars: 16,
  seed: 160,
  level: 1.35,
  instruments: {
    lead: { type: 'pulse', gain: 0.9, pan: 0.06, room: 0.15, opts: { wave: 'pulse25', lp: 2900 } },
    echo: { type: 'pulse', gain: 0.32, pan: -0.45, room: 0.2, opts: { wave: 'pulse12', lp: 2200 } },
    bass: { type: 'chipBass', gain: 1.0 },
    arpLo: { type: 'pulse', gain: 0.45, pan: -0.2, opts: { wave: 'pulse12', lp: 2000, r: 0.03 } },
    arpHi: { type: 'glock', layer: 'arp', gain: 0.45, pan: 0.35, room: 0.22 },
    kick: { type: 'kick', layer: 'drums', gain: 0.9 },
    snare: { type: 'snare', layer: 'drums', gain: 0.55, room: 0.1, opts: { f: 2100, d: 0.13 } },
    hat: { type: 'hat', layer: 'drums', gain: 0.6, pan: 0.2 },
    hat16: { type: 'hat', layer: 'lift', gain: 0.45, pan: -0.2 },
    sleigh: { type: 'sleigh', gain: 0.4, pan: 0.3 },
  },
  build(b) {
    b.seq('lead', 0, LEAD_A, { vel: 0.8, legato: 0.85 });
    b.seq('lead', 32, LEAD_B, { vel: 0.72, legato: 0.85 });
    // dotted-8th echo of the lead (classic chip delay trick)
    b.seq('echo', 0.75, LEAD_A, { vel: 0.6, legato: 0.6 });
    b.seq('echo', 32.75, LEAD_B, { vel: 0.6, legato: 0.6 });

    PROG.forEach((c, bar) => {
      const t = bar * 4;
      const r = ROOT[c];
      for (let i = 0; i < 8; i++) {
        const syncop = i === 3 || i === 6;
        b.add('bass', t + i * 0.5, i % 2 ? r + 12 : r, 0.42, syncop ? 0.95 : 0.8);
      }
      const ch = CH[c];
      const order = [0, 1, 2, 1, 0, 1, 2, 1];
      order.forEach((k, i) => b.add('arpLo', t + i * 0.5, ch[k], 0.3, i % 2 ? 0.5 : 0.7));
      for (let i = 0; i < 16; i++) b.add('arpHi', t + i * 0.25, ch[[0, 1, 2, 1][i % 4]] + (i % 8 < 4 ? 12 : 24), 0.2, i % 4 ? 0.3 : 0.5);
    });
    b.pattern('kick', 0, 16, 'x.....x.x.......', { vel: 0.95 });
    b.pattern('snare', 0, 16, '....x.......x..o', { vel: 0.85 });
    b.pattern('hat', 0, 16, '..x...x...x...x.', { vel: 0.7 });
    b.pattern('hat16', 0, 16, 'oxoxoxoxoxoxoxox', { vel: 0.6, soft: 0.5 });
    b.pattern('sleigh', 0, 16, '....x.......x...', { vel: 0.6 });
  },
};
