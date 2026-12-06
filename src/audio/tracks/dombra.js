// «Jingle Bells» as a dombra küi (melody: James Lord Pierpont, 1857, public domain).
// D major, 138 bpm, 64 bars (~111 s), loops.
//
// The dombra is tuned in fifths, D3–A3: the lower string drones D3 the whole
// time, the upper string is fretted to the tune, and both are strummed with the
// қағыс stroke (DOWN . down up — the Adai gallop), so the melody rides on top
// of a ringing drone fifth. When recorded dombra notes are shipped
// (assets.js DOMBRA) the same score plays them; until then the Karplus-Strong
// dombra (body resonance, nail click, two strings) plays.
//
//  bars  0–7   hook: chorus first half, dombra alone, asatayak joins (recognisable at once)
//  bars  8–23  verse «Dashing through the snow»: dombra tune, dauylpaz gallop, kobyz drone
//  bars 24–39  chorus: sybyzgy sings the tune, dombra gallops under it, sleigh bells
//  bars 40–43  küi break: dombra tremolo lick in D mixolydian
//  bars 44–59  chorus: dombra takes the tune back, sybyzgy holds a counter-line
//  bars 60–63  tag: «jingle all the way», slow, final strum rings out

const LOW = 50; // D3, the drone string

// The tune in G (same text as tracks/jingle.js), played a fourth lower (tr -5) in D.
const VERSE = `
  D4:1 B4 A4 G4 | D4:3 D4:0.5 D4 | D4:1 B4 A4 G4 | E4:4 |
  E4:1 C5 B4 A4 | F#4:4 | D5:1 D5 C5 A4 | B4:4 |
  D4:1 B4 A4 G4 | D4:4 | D4:1 B4 A4 G4 | E4:3 E4:1 |
  E4 C5 B4 A4 | D5 D5 D5 D5 | E5 D5 C5 A4 | G4:2 r:2`;
const CHORUS_A = `
  B4:1 B4 B4:2 | B4:1 B4 B4:2 | B4:1 D5 G4:1.5 A4:0.5 | B4:4 |
  C5:1 C5 C5:1.5 C5:0.5 | C5:1 B4 B4 B4:0.5 B4 | B4:1 A4 A4 B4 | A4:2 D5:2`;
const CHORUS_B = `
  B4:1 B4 B4:2 | B4:1 B4 B4:2 | B4:1 D5 G4:1.5 A4:0.5 | B4:4 |
  C5:1 C5 C5:1.5 C5:0.5 | C5:1 B4 B4 B4:0.5 B4 | D5:1 D5 C5 A4 | G4:4`;
// küi break, already in D (mixolydian: C natural)
const LICK = `
  D4:0.5 E4 F#4 G4 A4 G4 F#4 E4 | F#4 E4 D4 C4 D4:2 |
  A4:0.5 B4 A4 G4 F#4 G4 A4:1 | A4:0.5 G4 F#4 E4 D4:1 r:1`;
// tag, in D: «jingle all the way», slowed
const TAG = 'A4:2 A4:2 | G4:2 E4:2 | D4:8';
// sybyzgy counter-line for the second chorus (in D), long breaths
const COUNTER = `
  A4:4 | A4:4 | A4:2 B4:2 | A4:4 | B4:4 | B4:2 A4:2 | G4:2 A4:2 | E4:4 |
  A4:4 | A4:4 | A4:2 B4:2 | A4:4 | B4:4 | B4:2 A4:2 | E4:2 G4:2 | F#4:4`;

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = (n) => NOTE[n[0]] + (Number(n[n.length - 1]) + 1) * 12 + (n[1] === 'b' ? -1 : n[1] === '#' ? 1 : 0);

/** Parse a melody string into absolute notes [{ beat, end, midi|null }]. */
function parse(str, start, tr = 0) {
  const out = [];
  let dur = 1;
  let b = start;
  for (const tok of str.trim().split(/\s+/)) {
    if (tok === '|' || !tok) continue;
    const [name, d] = tok.split(':');
    if (d) dur = Number(d);
    out.push({ beat: b, end: b + dur, midi: name === 'r' ? null : midi(name) + tr });
    b += dur;
  }
  return out;
}

// stroke patterns, one char per 16th: D = down accent, d = down, u = up, . = none
const GALLOP = 'D.duD.duD.duD.du';
const LIGHT = 'D.u.d.u.D.u.d.u.';
const TREM = 'DuduDuduDuduDudu';
const STROKE = { D: ['down', 0.95], d: ['down', 0.55], u: ['up', 0.5] };

/**
 * қағыс: strum both strings on the pattern; the upper string holds the latest
 * melody note (open A3 in rests), every melody onset gets a full down-stroke.
 */
function kagys(b, inst, notes, from, to, pattern, { vel = 1, ring = 0.45 } = {}) {
  let k = 0;
  for (let pos = from; pos < to - 1e-6; pos += 0.25) {
    while (k + 1 < notes.length && notes[k + 1].beat <= pos + 1e-6) k++;
    const n = notes[k];
    const onset = n && Math.abs(n.beat - pos) < 1e-6 && n.midi !== null;
    let c = pattern[Math.round(pos * 4) % 16];
    if (onset) c = 'D';
    if (c === '.' || !c) continue;
    const top = n && n.midi !== null && pos < n.end ? n.midi : 57;
    const [dir, v] = STROKE[c];
    b.add(inst, pos, [LOW, top], onset ? Math.max(ring, Math.min(1.5, n.end - pos)) : ring * 0.6, v * vel * (onset ? 1.08 : 1), { dir });
  }
}

export default {
  id: 'dombra',
  title: { ru: 'Jingle Bells на домбре', kk: 'Домбырада Jingle Bells', en: 'Jingle Bells on dombra' },
  bpm: 138,
  beatsPerBar: 4,
  bars: 64,
  swing: 0.08,
  seed: 1857,
  level: 1.0,
  instruments: {
    dombra: {
      type: 'strum', gain: 1.3, pan: -0.05, room: 0.26, human: 0.006,
      filters: [{ type: 'highpass', f: 85, q: 0.5 }, { type: 'peaking', f: 2600, q: 1, g: 2 }, { type: 'lowpass', f: 7000, q: 0.5 }],
    },
    sybyzgy: { type: 'sybyzgy', gain: 0.9, pan: 0.14, room: 0.3, hall: 0.12, human: 0.004 },
    kobyz: { type: 'kobyz', gain: 0.8, pan: -0.2, room: 0.25, filters: [{ type: 'highpass', f: 60 }] },
    dauyl: { type: 'dauylpaz', gain: 0.85, room: 0.12, human: 0.006 },
    slap: { type: 'dauylpaz', gain: 0.55, pan: 0.15, room: 0.12, human: 0.006, opts: { slap: true } },
    asa: { type: 'asatayak', gain: 0.75, pan: 0.28, room: 0.12, human: 0.008 },
    sleigh: { type: 'sleigh', layer: 'arp', gain: 0.6, pan: -0.3, room: 0.1, human: 0.008 },
    bell: { type: 'bell', gain: 0.4, pan: 0.2, hall: 0.4 },
  },
  build(b) {
    const B = (n) => n * 4;
    // 0–7 hook: chorus first half, dombra alone with asatayak from bar 2
    kagys(b, 'dombra', parse(CHORUS_A, 0, -5), 0, B(8), LIGHT, { vel: 0.95 });
    b.pattern('asa', B(2), 6, '....x.......x...', { vel: 0.7 });
    b.add('bell', 0, 'A5', 2, 0.5);

    // 8–23 verse: tune in strums, dauylpaz gallop, kobyz drone
    kagys(b, 'dombra', parse(VERSE, B(8), -5), B(8), B(24), GALLOP);
    b.pattern('dauyl', B(8), 16, 'X.....o.x.....o.', { vel: 0.8 });
    b.pattern('slap', B(8), 16, '....x.......x..o', { vel: 0.7 });
    b.pattern('asa', B(8), 16, '....x.......x...', { vel: 0.6 });
    for (let k = 0; k < 4; k++) b.add('kobyz', B(8 + k * 4), k === 3 ? 'A2' : 'D2', 15.5, 0.65);

    // 24–39 chorus: sybyzgy sings, dombra gallops on the chord tones, sleigh bells
    const chA = parse(CHORUS_A, B(24), -5);
    const chB = parse(CHORUS_B, B(32), -5);
    for (const n of [...chA, ...chB]) if (n.midi !== null) b.add('sybyzgy', n.beat, n.midi + 12, (n.end - n.beat) * 0.9, 0.8);
    const HARM = 'F#4 F#4 F#4 F#4 G4 F#4 E4 E4 F#4 F#4 F#4 F#4 G4 F#4 E4 D4'.split(' ').map(midi);
    kagys(b, 'dombra', HARM.map((m, i) => ({ beat: B(24 + i), end: B(25 + i), midi: m })), B(24), B(40), GALLOP, { vel: 0.8 });
    b.pattern('dauyl', B(24), 16, 'X.....o.x.....o.', { vel: 0.85 });
    b.pattern('slap', B(24), 16, '....x.......x.oo', { vel: 0.75 });
    b.pattern('sleigh', B(24), 16, 'o.o.X.o.o.o.X.o.', { vel: 0.75, soft: 0.42 });
    b.add('kobyz', B(24), 'D2', 15.5, 0.6);
    b.add('kobyz', B(28), 'G2', 7.5, 0.55);
    b.add('kobyz', B(30), 'A2', 7.5, 0.55);
    b.add('kobyz', B(32), 'D2', 15.5, 0.6);
    b.add('kobyz', B(36), 'A2', 15.5, 0.55);
    b.add('bell', B(24), 'D6', 2, 0.45);

    // 40–43 küi break: tremolo lick over the drone
    kagys(b, 'dombra', parse(LICK, B(40)), B(40), B(44), TREM, { vel: 0.75, ring: 0.3 });
    b.pattern('asa', B(40), 4, 'x.......x.......', { vel: 0.55 });
    b.add('kobyz', B(40), 'D2', 15.5, 0.7);

    // 44–59 chorus: dombra has the tune again, sybyzgy counter-line
    kagys(b, 'dombra', [...parse(CHORUS_A, B(44), -5), ...parse(CHORUS_B, B(52), -5)], B(44), B(60), GALLOP, { vel: 1 });
    for (const n of parse(COUNTER, B(44))) if (n.midi !== null) b.add('sybyzgy', n.beat, n.midi + 12, (n.end - n.beat) * 0.92, 0.55);
    b.pattern('dauyl', B(44), 16, 'X.....o.x.o...o.', { vel: 0.9 });
    b.pattern('slap', B(44), 16, '....x.......x.oo', { vel: 0.8 });
    b.pattern('asa', B(44), 16, '..o.x...o.o.x...', { vel: 0.65 });
    b.pattern('sleigh', B(44), 16, 'o.o.X.o.o.o.X.o.', { vel: 0.8, soft: 0.42 });
    b.add('kobyz', B(44), 'D2', 15.5, 0.6);
    b.add('kobyz', B(48), 'A2', 15.5, 0.55);
    b.add('kobyz', B(52), 'D2', 15.5, 0.6);
    b.add('kobyz', B(56), 'A2', 15.5, 0.55);

    // 60–63 tag: slow «jingle all the way», last strum rings into the loop
    kagys(b, 'dombra', parse(TAG, B(60)), B(60), B(62), LIGHT, { vel: 0.85, ring: 0.6 });
    b.add('dombra', B(62), [LOW, midi('D4')], 3.5, 1, { dir: 'down' });
    b.add('dombra', B(62) + 2, [LOW, midi('A4')], 2.5, 0.5, { dir: 'up' });
    b.add('sybyzgy', B(60), midi('F#5'), 7.5, 0.5);
    b.add('sybyzgy', B(62), midi('D5'), 6.5, 0.5);
    b.add('kobyz', B(60), 'D2', 14, 0.55);
    b.add('asa', B(62), null, 1, 0.8);
    b.add('bell', B(62), 'D5', 4, 0.4);
  },
};
