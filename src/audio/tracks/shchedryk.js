// Shchedryk (Mykola Leontovych, 1916, public domain) — "Carol of the Bells".
// G minor, 3/4, quarter = 168. The four-note ostinato Bb-A-Bb-G
// (quarter, eighth, eighth, quarter) runs the whole loop; layers build
// around it: descending bass G-F-Eb-D, harmony a third above, "ding-dong"
// bells, a counter-line, then the ostinato drops into the bass and the
// loop thins back out.

const OST = 'Bb4:1 A4:0.5 Bb4:0.5 G4:1';
const OST_HI3 = 'D5:1 C5:0.5 D5:0.5 Bb4:1';
const BASS = [43, 41, 39, 38]; // G2 F2 Eb2 D2
const PAD = [[55, 58, 62], [53, 57, 62], [51, 55, 58, 62], [50, 57, 60]];
const ARP = [[67, 70, 74, 79], [65, 69, 72, 77], [63, 67, 70, 74], [62, 66, 69, 72]];

export default {
  id: 'shchedryk',
  title: { ru: 'Щедрик', kk: 'Щедрик', en: 'Carol of the Bells' },
  bpm: 168,
  beatsPerBar: 3,
  bars: 32,
  seed: 1916,
  level: 1.05,
  instruments: {
    box: { type: 'musicBox', gain: 1.1, pan: -0.1, room: 0.32, human: 0.004 },
    pluck: { type: 'pulse', gain: 0.75, pan: 0.28, room: 0.18, opts: { wave: 'pulse12', lp: 2600, r: 0.05 } },
    lead: { type: 'pulse', gain: 0.85, pan: 0.05, room: 0.2, opts: { wave: 'pulse25', lp: 2800 } },
    bass: { type: 'warmBass', gain: 1.1 },
    pad: { type: 'pad', gain: 0.85, room: 0.3, opts: { lp: 1300 } },
    bells: { type: 'bell', gain: 0.6, pan: 0.2, hall: 0.4 },
    sleigh: { type: 'sleigh', gain: 0.6, pan: -0.3, room: 0.1 },
    kick: { type: 'kick', layer: 'drums', gain: 0.85 },
    snare: { type: 'snare', layer: 'drums', gain: 0.5, room: 0.15 },
    hat: { type: 'hat', layer: 'drums', gain: 0.65, pan: 0.2 },
    arp: { type: 'glock', layer: 'arp', gain: 0.5, pan: -0.35, room: 0.3 },
    lift: { type: 'sleigh', layer: 'lift', gain: 0.5, pan: 0.35 },
  },
  build(b) {
    const bar = (n) => n * 3;
    for (let n = 0; n < 32; n++) {
      const k = n % 4;
      const t = bar(n);
      // ostinato everywhere; octave up in the climax and while the bass carries it
      const hi = n >= 16 && n < 28;
      b.seq('box', t, OST, { tr: hi ? 12 : 0, vel: n < 4 ? 0.7 : 0.8, accent: (i) => (i === 0 ? 1.1 : 0.9) });
      if (n >= 4 && n < 24) b.add('bass', t, BASS[k], 2.9, 0.9);
      if (n >= 4 && n < 29) b.add('pad', t, PAD[k], 3, n < 8 ? 0.6 : 0.8);
      if (n >= 8 && n < 24) b.seq('pluck', t, OST_HI3, { vel: n < 16 ? 0.55 : 0.7, legato: 0.6 });
      if (n >= 24 && n < 28) b.seq('bass', t, OST, { tr: -24, vel: 0.95, legato: 0.8 });
      // arps and drums (intensity layers)
      ARP[k].concat([ARP[k][2], ARP[k][1]]).forEach((m, i) => b.add('arp', t + i * 0.5, m + 12, 0.4, i === 0 ? 0.5 : 0.35));
      if (n >= 16 && n < 28) b.pattern('sleigh', t, 1, 'x.o.o.x.o.o.', { vel: 0.7, soft: 0.45, beatsPerBar: 3 });
    }
    b.pattern('kick', 0, 32, 'x.....x.....', { vel: 0.9, beatsPerBar: 3 });
    b.pattern('snare', 0, 32, '........x...', { vel: 0.75, beatsPerBar: 3 });
    b.pattern('hat', 0, 32, 'x.o.x.o.x.o.', { vel: 0.6, soft: 0.6, beatsPerBar: 3 });
    b.pattern('lift', 0, 32, 'o.o.x.o.x.o.', { vel: 0.6, soft: 0.5, beatsPerBar: 3 });

    // bells: tolling on section starts, then the "ding-dong" descending line
    for (const n of [0, 8, 12, 28]) b.add('bells', bar(n), 'G4', 3, 0.6);
    ['G5', 'F5', 'Eb5', 'D5'].forEach((m, i) => b.add('bells', bar(16 + i), m, 3, 0.7));
    ['G5', 'F5', 'Eb5', 'D5'].forEach((m, i) => b.add('bells', bar(24 + i), m, 3, 0.55));

    // counter-line over the descending harmony (bars 20-23)
    b.seq('lead', bar(20), 'D5:1.5 C5:0.5 Bb4:1 | C5:1.5 Bb4:0.5 A4:1 | Bb4:1.5 A4:0.5 G4:1 | A4:3', { vel: 0.75 });
  },
};
