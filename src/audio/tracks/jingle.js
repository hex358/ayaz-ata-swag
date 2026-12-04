// Jingle Bells (James Lord Pierpont, 1857, public domain).
// Festive chiptune / music-box arrangement in G major, 150 bpm.
// Verse ("Dashing through the snow") + chorus, 32 bars, loops.

const CH = {
  G: [55, 59, 62], C: [55, 60, 64], D: [54, 57, 62], D7: [54, 57, 60], A7: [55, 61, 64],
};
const BASS = { G: [43, 50], C: [48, 43], D: [38, 45], D7: [38, 45], A7: [45, 40] };
const ARP = { G: [67, 71, 74, 79], C: [67, 72, 76, 79], D: [66, 69, 74, 78], D7: [66, 69, 72, 74], A7: [67, 69, 73, 76] };

const CHORDS = (
  'G G G C C D D7 G G G G C C D D7 G ' + // verse
  'G G G G C G A7 D7 G G G G C G D7 G' // chorus
).split(' ');

const VERSE = `
  D4:1 B4 A4 G4 | D4:3 D4:0.5 D4 | D4:1 B4 A4 G4 | E4:4 |
  E4:1 C5 B4 A4 | F#4:4 | D5:1 D5 C5 A4 | B4:4 |
  D4:1 B4 A4 G4 | D4:4 | D4:1 B4 A4 G4 | E4:3 E4:1 |
  E4 C5 B4 A4 | D5 D5 D5 D5 | E5 D5 C5 A4 | G4:2 r:2`;

const CHORUS = `
  B4:1 B4 B4:2 | B4:1 B4 B4:2 | B4:1 D5 G4:1.5 A4:0.5 | B4:4 |
  C5:1 C5 C5:1.5 C5:0.5 | C5:1 B4 B4 B4:0.5 B4 | B4:1 A4 A4 B4 | A4:2 D5:2 |
  B4:1 B4 B4:2 | B4:1 B4 B4:2 | B4:1 D5 G4:1.5 A4:0.5 | B4:4 |
  C5:1 C5 C5:1.5 C5:0.5 | C5:1 B4 B4 B4:0.5 B4 | D5:1 D5 C5 A4 | G4:4`;

const downbeat = (i, beat) => (beat % 4 === 0 ? 1.1 : beat % 1 === 0 ? 0.95 : 0.85);

export default {
  id: 'jingle',
  title: { ru: 'Бубенцы', kk: 'Қоңыраулар', en: 'Jingle Bells' },
  bpm: 150,
  beatsPerBar: 4,
  bars: 32,
  seed: 1857,
  level: 1.1,
  instruments: {
    box: { type: 'musicBox', gain: 1.05, pan: -0.12, room: 0.35, human: 0.006 },
    lead: { type: 'pulse', gain: 0.95, pan: 0.08, room: 0.16, opts: { wave: 'pulse25', lp: 3000 } },
    bass: { type: 'chipBass', gain: 1.0, pan: 0 },
    stab: { type: 'stab', gain: 0.85, pan: 0.22, room: 0.1, opts: { wave: 'pulse12', lp: 2000 } },
    sleigh: { type: 'sleigh', gain: 0.85, pan: 0.3, room: 0.12, human: 0.008 },
    bells: { type: 'bell', gain: 0.55, pan: -0.25, hall: 0.35 },
    kick: { type: 'kick', layer: 'drums', gain: 0.85 },
    snare: { type: 'snare', layer: 'drums', gain: 0.55, room: 0.12, opts: { f: 2200, d: 0.12 } },
    hat: { type: 'hat', layer: 'drums', gain: 0.7, pan: 0.15 },
    arp: { type: 'glock', layer: 'arp', gain: 0.55, pan: -0.3, room: 0.3 },
    sparkle: { type: 'musicBox', layer: 'lift', gain: 0.5, pan: 0.35, room: 0.4 },
  },
  build(b) {
    // melody
    b.seq('box', 0, VERSE, { tr: 12, vel: 0.85, accent: downbeat });
    b.seq('lead', 0, VERSE, { vel: 0.42, legato: 0.85 });
    b.seq('lead', 64, CHORUS, { vel: 0.8, legato: 0.85, accent: downbeat });
    b.seq('box', 64, CHORUS, { tr: 12, vel: 0.6 });
    b.seq('sparkle', 64, CHORUS, { tr: 24, vel: 0.45 });

    CHORDS.forEach((c, bar) => {
      const t = bar * 4;
      const [root, fifth] = BASS[c];
      // oom-pah: bass on 1 & 3, chord on 2 & 4
      b.add('bass', t, root, 0.8, 0.95);
      b.add('bass', t + 2, fifth, 0.8, 0.8);
      b.add('bass', t + 3.5, root + (bar % 2 ? 2 : 0), 0.4, 0.45);
      b.add('stab', t + 1, CH[c], 0.3, 0.7);
      b.add('stab', t + 3, CH[c], 0.3, 0.65);
      const a = ARP[c];
      [0, 1, 2, 3, 2, 1, 0, 2].forEach((k, i) => b.add('arp', t + i * 0.5, a[k] + 12, 0.4, i % 2 ? 0.32 : 0.45));
    });

    // sleigh bells: steady 8ths, accent on 2 and 4 (the classic shake)
    b.pattern('sleigh', 0, 31, 'o.o.X.o.o.o.X.o.', { vel: 0.8, soft: 0.42 });
    b.pattern('kick', 0, 32, 'x.......x.......', { vel: 0.9 });
    b.pattern('snare', 0, 32, '....x.......x...', { vel: 0.8 });
    b.pattern('hat', 0, 32, '..x...x...x...x.', { vel: 0.7 });

    // turnaround roll into the chorus (bar 16) and into the loop (bar 32)
    for (const end of [62, 126]) {
      for (let i = 0; i < 8; i++) b.add('sleigh', end + i * 0.25, null, 0.25, 0.35 + i * 0.07);
      ['G5', 'A5', 'B5', 'D6', 'E6', 'G6'].forEach((n, i) => b.add('box', end + 0.5 + i * 0.25, n, 0.25, 0.4 + i * 0.05));
    }
    // bells at the start of each chorus half + the "hey!"
    b.add('bells', 64, 'G5', 2, 0.75);
    b.add('bells', 96, 'G5', 2, 0.7);
    b.add('bells', 94, 'D6', 2, 0.5);
    b.add('bells', 0, 'D5', 2, 0.45);
  },
};
