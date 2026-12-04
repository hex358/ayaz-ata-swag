// "Тыныштық" — original ambient for free ride. F major, 80 bpm.
// Music box melody over soft pads, gentle bells, warm sub bass.

const PROG = ['Fmaj7', 'Dm7', 'Bbmaj7', 'Csus', 'Fmaj7', 'Am7', 'Bbmaj7', 'C11'];
const PAD = {
  Fmaj7: [53, 57, 60, 64], Dm7: [50, 53, 57, 60], Bbmaj7: [53, 57, 58, 62],
  Csus: [53, 55, 60], Am7: [52, 55, 57, 60], C11: [58, 62, 65],
};
const BASS = { Fmaj7: 41, Dm7: 38, Bbmaj7: 34, Csus: 36, Am7: 33, C11: 36 };
const ARP = {
  Fmaj7: [65, 69, 72, 76], Dm7: [62, 65, 69, 72], Bbmaj7: [62, 65, 69, 70],
  Csus: [60, 65, 67, 72], Am7: [64, 67, 69, 72], C11: [60, 65, 70, 72],
};

const MELODY = `
  A5:1.5 G5:0.5 F5:1 C5:1 | D5:1.5 E5:0.5 F5:1 A5:1 | G5:1.5 F5:0.5 D5:2 | E5:1 F5:0.5 E5 C5:2 |
  A5:1.5 Bb5:0.5 C6:1 A5:1 | G5:1.5 A5:0.5 E5:2 | F5:1 G5:0.5 A5 D5:1 F5:1 | E5:3 r:1 |
  C6:2 A5:1 G5:1 | F5:2 r:1 A5:0.5 C6 | D6:1.5 C6:0.5 Bb5:1 A5:1 | G5:4 |
  A5:1.5 G5:0.5 F5:1 C5:1 | E5:1.5 G5:0.5 A5:2 | F5:1 D5 C5 D5 | C5:4`;

export default {
  id: 'calm',
  title: { ru: 'Тишина', kk: 'Тыныштық', en: 'Calm' },
  bpm: 80,
  beatsPerBar: 4,
  bars: 16,
  seed: 80,
  level: 0.8,
  instruments: {
    box: { type: 'musicBox', gain: 1.15, pan: -0.1, room: 0.45, hall: 0.12, human: 0.012 },
    pad: { type: 'pad', gain: 0.7, room: 0.4, hall: 0.15, opts: { lp: 1000, a: 1.2, r: 1.6 } },
    bass: { type: 'warmBass', gain: 0.5 },
    bells: { type: 'bell', gain: 0.45, pan: 0.3, hall: 0.5 },
    answer: { type: 'glock', layer: 'calm', gain: 0.5, pan: 0.4, room: 0.4, hall: 0.2 },
    arp: { type: 'musicBox', layer: 'arp', gain: 0.6, pan: -0.35, room: 0.4 },
    kick: { type: 'kick', layer: 'drums', gain: 0.6, opts: { f0: 90, f1: 42, d: 0.4 }, filters: [{ type: 'lowpass', f: 1200 }] },
    shaker: { type: 'shaker', layer: 'drums', gain: 0.7, pan: 0.25, human: 0.01 },
  },
  build(b) {
    b.seq('box', 0, MELODY, { vel: 0.8, accent: (i, beat) => (beat % 4 === 0 ? 1.05 : 0.88) });
    for (let bar = 0; bar < 16; bar++) {
      const c = PROG[bar % 8];
      const t = bar * 4;
      b.add('pad', t, PAD[c], 4.2, 0.8);
      b.add('bass', t, BASS[c], 3.6, 0.8);
      if (c === 'Csus') b.add('pad', t + 2, [52, 55, 60], 2, 0.5);
      ARP[c].concat([ARP[c][2], ARP[c][1]]).concat(ARP[c].slice(0, 2)).forEach((m, i) => b.add('arp', t + i * 0.5, m - 12, 0.5, i % 2 ? 0.4 : 0.55));
      if (bar % 2 === 1) {
        b.add('answer', t + 2.5, ARP[c][3] + 12, 1, 0.45);
        b.add('answer', t + 3, ARP[c][2] + 12, 1, 0.35);
      }
    }
    b.add('bells', 0, 'F5', 4, 0.6);
    b.add('bells', 32, 'C6', 4, 0.5);
    b.add('bells', 48, 'A5', 4, 0.45);
    b.pattern('kick', 0, 16, 'x.......x.......', { vel: 0.7 });
    b.pattern('shaker', 0, 16, 'o.x.o.x.o.x.o.x.', { vel: 0.6 });
  },
};
