// One-shot sound effects. Every effect is built from short enveloped voices
// (see instruments.js) so nothing clicks and everything cleans itself up.
// Destinations: D = dry, DR = dry + small room, DH = dry + hall, DB = big hall.
import { clamp, mtof } from './core.js';

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31];
/** Finite number or fallback (game code may pass undefined / NaN / strings). */
const num = (x, d) => (Number.isFinite(+x) ? +x : d);
const idx = (x, len) => Math.min(len - 1, Math.max(0, Math.floor(num(x, 0))));

/** Minimum seconds between two plays of the same effect (spam guard). */
export const MIN_GAP = {
  uiHover: 0.05, uiClick: 0.03, uiBack: 0.05, trickTick: 0.035, snowPoof: 0.05,
  land: 0.08, landPerfect: 0.08, jump: 0.08, nearMiss: 0.12, countdown: 0.2, puppyBark: 0.3,
  woodKnock: 0.06, snowThud: 0.05,
};

/** Effects heard again and again get a random pitch of ±this share each time (never the same twice). */
export const JITTER = {
  pickup: 0.05, land: 0.05, trickTick: 0.05, snowPoof: 0.05, nearMiss: 0.05, woodKnock: 0.05, snowThud: 0.05,
};

export function makeSfx(eng) {
  const K = eng.kit;
  const { sfxDry: D, sfxRoom: DR, sfxHall: DH, sfxBig: DB } = eng;
  const r = () => K.r();

  function sparkle(dest, t, n = 5, { base = 84, spread = 0.05, vel = 0.22, pan = 0 } = {}) {
    for (let i = 0; i < n; i++) {
      const m = base + PENTA[Math.floor(r() * 9)];
      K.glock(dest, t + i * spread + r() * 0.02, m, 0.2, vel * (1 - i / (n * 1.6)), { pan: clamp(pan + (r() - 0.5) * 0.7, -1, 1) });
    }
  }

  function chime(dest, t, midi, vel = 0.5, pan = 0) {
    return K.partials(dest, t, mtof(midi), [[1, 0.5, 1.6], [2.0, 0.18, 0.9, 0.5], [3.0, 0.07, 0.5], [4.16, 0.04, 0.25]], vel, { pan });
  }

  const fx = {
    jump(t) {
      K.noise(D, t, { ft: 'bandpass', f: 450, fTo: 1800, q: 1.1, gain: 0.3, a: 0.03, d: 0.16 });
      K.tone(DR, t, { wave: 'tri', freq: 330, to: 640, glide: 0.11, gain: 0.23, a: 0.004, d: 0.15, lp: 3000 });
    },

    land(t, { hard = 0.3 } = {}) {
      const h = clamp(num(hard, 0.3));
      K.tone(D, t, { freq: 115 - 35 * h, to: 44, glide: 0.12, gain: 0.22 + 0.34 * h, a: 0.003, d: 0.16 + 0.14 * h });
      K.noise(D, t, { ft: 'lowpass', f: 2600 + 1800 * h, fTo: 500, q: 0.6, gain: 0.14 + 0.2 * h, a: 0.002, d: 0.1 + 0.14 * h });
      if (h > 0.5) K.noise(D, t + 0.035, { ft: 'bandpass', f: 1100, q: 0.8, gain: 0.14 * h, a: 0.002, d: 0.09 });
    },

    landPerfect(t) {
      fx.land(t, { hard: 0.15 });
      K.musicBox(DR, t + 0.02, 88, 0.3, 0.75);
      K.musicBox(DR, t + 0.09, 95, 0.3, 0.6);
      sparkle(DH, t + 0.06, 5, { base: 88 });
    },

    crash(t) {
      K.noise(D, t, { ft: 'lowpass', f: 3200, fTo: 280, q: 0.5, gain: 0.38, a: 0.006, d: 0.5 });
      for (let i = 0; i < 3; i++) K.tone(D, t + i * 0.11, { freq: 150 - i * 25, to: 50, glide: 0.08, gain: 0.32 - i * 0.07, a: 0.003, d: 0.14 });
      K.tone(DR, t + 0.06, { wave: 'tri', freq: 720, to: 190, glide: 0.55, gain: 0.12, a: 0.01, d: 0.55, vib: 0.035, vibRate: 9, vibDelay: 0.05, lp: 2200 });
      sparkle(DR, t + 0.45, 3, { base: 91, spread: 0.12, vel: 0.15 });
    },

    pickup(t, { chain = 0 } = {}) {
      const step = Math.max(0, Math.floor(num(chain, 0)));
      const m = 76 + PENTA[Math.min(step, PENTA.length - 1)] + (step >= PENTA.length ? (step % 3) * 2 : 0);
      K.tone(D, t, { freq: 850, to: 1500, glide: 0.03, gain: 0.06, a: 0.002, d: 0.04 });
      K.tone(DR, t, { wave: 'pulse25', freq: mtof(m), gain: 0.13, a: 0.003, d: 0.07, lp: 4200 });
      K.tone(DR, t + 0.05, { wave: 'pulse25', freq: mtof(m + 12), gain: 0.1, a: 0.003, d: 0.12, lp: 4500 });
      K.glock(DR, t + 0.05, m + 12, 0.2, 0.32, { pan: 0.15 });
    },

    gift(t) {
      for (let i = 0; i < 3; i++) K.sleigh(DR, t + i * 0.075, 0.75 - i * 0.12, { pan: (i - 1) * 0.3 });
      [72, 76, 79, 84, 88].forEach((m, i) => K.glock(DH, t + 0.05 + i * 0.05, m, 0.2, 0.42, { pan: -0.3 + i * 0.15 }));
      sparkle(DH, t + 0.3, 4, { base: 91 });
    },

    trickTick(t, { step = 0 } = {}) {
      const m = 79 + PENTA[idx(step, PENTA.length)];
      K.tone(D, t, { wave: 'tri', freq: mtof(m), gain: 0.15, a: 0.002, d: 0.06, lp: 6000 });
      K.noise(D, t, { ft: 'highpass', f: 6000, gain: 0.04, a: 0.001, d: 0.012 });
    },

    comboUp(t, { mult = 2 } = {}) {
      const m = 72 + Math.round(clamp(num(mult, 2), 1, 12)) * 2;
      K.tone(DR, t, { wave: 'pulse12', freq: mtof(m), gain: 0.2, a: 0.003, d: 0.07, lp: 3600 });
      K.tone(DR, t + 0.055, { wave: 'pulse12', freq: mtof(m + 4), gain: 0.2, a: 0.003, d: 0.07, lp: 3600 });
      K.tone(DR, t + 0.11, { wave: 'pulse25', freq: mtof(m + 7), gain: 0.2, a: 0.003, d: 0.18, lp: 3800 });
      K.noise(D, t, { ft: 'bandpass', f: 900, fTo: 3500, q: 1.2, gain: 0.12, a: 0.05, d: 0.1 });
    },

    trickLanded(t, { points = 100, mult = 1 } = {}) {
      const score = Math.max(0, num(points, 100)) * Math.max(1, num(mult, 1));
      const size = clamp(Math.log2(score / 100 + 1) / 5);
      const n = 3 + Math.round(size * 5);
      const notes = [67, 72, 76, 79, 84, 88, 91, 96];
      const sp = 0.05;
      for (let i = 0; i < n; i++) {
        K.glock(DR, t + i * sp, notes[i], 0.2, 0.3 + 0.03 * i, { pan: -0.4 + (0.8 * i) / n });
        if (i % 2 === 0) K.musicBox(DR, t + i * sp, notes[i] - 12, 0.2, 0.22 + 0.1 * size);
      }
      const tc = t + n * sp;
      const cv = 0.16 + 0.22 * size;
      [72, 76, 79, 84].forEach((m, i) => K.musicBox(DH, tc + i * 0.006, m + (size > 0.5 ? 12 : 0), 0.4, cv));
      if (size > 0.45) K.bell(DH, tc, 84, 1, 0.28 + 0.2 * size);
      if (size > 0.6) [60, 64, 67].forEach((m) => K.brass(DR, tc, m, 0.35, 0.55));
      sparkle(DH, tc + 0.05, 2 + Math.round(size * 6), { base: 88 });
      K.noise(D, t, { ft: 'lowpass', f: 2200, fTo: 500, q: 0.5, gain: 0.12, a: 0.002, d: 0.12 });
    },

    trickFail(t) {
      K.tone(DR, t, { wave: 'tri', freq: mtof(67), to: mtof(64), glide: 0.16, gain: 0.22, a: 0.008, d: 0.2, lp: 2000 });
      K.tone(DR, t + 0.21, { wave: 'tri', freq: mtof(63), to: mtof(58), glide: 0.4, gain: 0.22, a: 0.01, d: 0.45, lp: 1800, vib: 0.02, vibRate: 6, vibDelay: 0.1 });
      K.noise(D, t, { ft: 'lowpass', f: 1400, fTo: 300, q: 0.5, gain: 0.16, a: 0.004, d: 0.2 });
    },

    nearMiss(t, { pan = 1 } = {}) {
      const dir = num(pan, 1) < 0 ? -1 : 1;
      K.noise(D, t, { ft: 'bandpass', f: 450, fTo: 3200, fDur: 0.2, q: 1.6, gain: 0.62, a: 0.12, d: 0.22, pan: -0.8 * dir, panTo: 0.8 * dir });
      K.noise(D, t + 0.03, { ft: 'highpass', f: 2500, q: 0.5, gain: 0.1, a: 0.1, d: 0.15, pan: -0.6 * dir, panTo: 0.6 * dir });
      K.tone(D, t + 0.02, { freq: 1300, to: 800, glide: 0.25, gain: 0.06, a: 0.06, d: 0.22 });
    },

    boost(t) {
      K.noise(D, t, { ft: 'lowpass', f: 300, fTo: 5200, fDur: 0.45, q: 2.2, gain: 0.4, a: 0.22, d: 0.45 });
      for (let i = 0; i < 4; i++) {
        K.tone(DR, t + i * 0.06, { freq: mtof(72 + i * 4), to: mtof(84 + i * 4), glide: 0.55, gain: 0.07, a: 0.05, d: 0.6, vib: 0.012, vibRate: 11, vibDelay: 0.05 });
      }
      sparkle(DH, t + 0.35, 4, { base: 91, spread: 0.04 });
    },

    ring(t) {
      chime(DH, t, 88, 0.45, -0.2);
      chime(DH, t + 0.07, 95, 0.38, 0.2);
      K.noise(D, t, { ft: 'bandpass', f: 1500, fTo: 4000, q: 1, gain: 0.07, a: 0.04, d: 0.15 });
      sparkle(DH, t + 0.1, 3, { base: 96, vel: 0.15 });
    },

    doorBell(t) {
      chime(DR, t, 76, 0.55, 0.1);
      chime(DR, t + 0.55, 72, 0.5, -0.1);
    },

    doorOpen(t) {
      K.tone(DR, t, { wave: 'saw', freq: 150, to: 215, glide: 0.38, gain: 0.07, a: 0.06, d: 0.34, bp: 950, q: 3, vib: 0.06, vibRate: 22, vibDelay: 0.02 });
      K.noise(D, t + 0.08, { ft: 'lowpass', f: 650, fTo: 220, q: 0.5, gain: 0.3, a: 0.1, d: 0.45 });
      K.sleigh(DR, t + 0.14, 0.6);
    },

    deliver(t) {
      [72, 76, 79, 84, 88].forEach((m, i) => K.musicBox(DR, t + i * 0.085, m, 0.2, 0.5));
      for (let i = 0; i < 4; i++) K.sleigh(DR, t + i * 0.085, 0.5 + i * 0.08, { pan: i % 2 ? 0.3 : -0.3 });
      [76, 79, 84].forEach((m) => K.glock(DH, t + 0.45, m + 12, 0.4, 0.3));
      K.bell(DH, t + 0.45, 84, 1, 0.3);
    },

    questDone(t) {
      [67, 72, 76].forEach((m, i) => K.brass(DR, t + i * 0.1, m, 0.08, 0.6));
      K.brass(DR, t + 0.3, 79, 0.5, 0.75);
      [60, 64, 67].forEach((m) => K.brass(DR, t + 0.3, m, 0.5, 0.5));
      sparkle(DH, t + 0.32, 5, { base: 88 });
      K.sleigh(DR, t + 0.3, 0.6);
    },

    questItem(t) {
      K.glock(DR, t, 79, 0.2, 0.5);
      K.glock(DR, t + 0.08, 86, 0.2, 0.5);
      sparkle(DH, t + 0.12, 2, { base: 91, vel: 0.18 });
    },

    checkpoint(t) {
      [84, 91, 96].forEach((m, i) => K.glock(DR, t + i * 0.07, m, 0.3, 0.42));
      K.bell(DH, t, 84, 1, 0.22);
      K.noise(D, t, { ft: 'bandpass', f: 700, fTo: 2600, q: 1, gain: 0.08, a: 0.06, d: 0.18 });
    },

    countdown(t) {
      K.tone(DR, t, { wave: 'pulse25', freq: mtof(69), gain: 0.2, sustain: true, dur: 0.12, a: 0.004, r: 0.05, lp: 3000 });
      K.glock(DR, t, 81, 0.2, 0.35);
    },

    go(t) {
      K.tone(DR, t, { wave: 'pulse25', freq: mtof(81), gain: 0.14, sustain: true, dur: 0.38, a: 0.004, r: 0.12, lp: 3600 });
      [81, 85, 88].forEach((m) => K.musicBox(DR, t, m, 0.4, 0.32));
      K.sleigh(DR, t, 0.7);
      sparkle(DH, t + 0.05, 4, { base: 93 });
    },

    uiClick(t) {
      K.tone(D, t, { freq: 1900, to: 1250, glide: 0.02, gain: 0.12, a: 0.001, d: 0.035 });
      K.noise(D, t, { ft: 'highpass', f: 4500, gain: 0.04, a: 0.001, d: 0.008 });
    },

    uiHover(t) {
      K.tone(D, t, { freq: 2600, gain: 0.045, a: 0.002, d: 0.025 });
    },

    uiBack(t) {
      K.tone(D, t, { wave: 'tri', freq: 900, to: 620, glide: 0.05, gain: 0.135, a: 0.002, d: 0.06, lp: 4000 });
      K.tone(D, t + 0.055, { wave: 'tri', freq: 620, to: 430, glide: 0.06, gain: 0.12, a: 0.002, d: 0.08, lp: 4000 });
    },

    firework(t, { pan = 0 } = {}) {
      const p = clamp(num(pan, 0), -1, 1);
      K.tone(DB, t, { freq: 520, to: 1900 + r() * 400, glide: 0.75, gain: 0.03, a: 0.06, d: 0.75, pan: p * 0.8 });
      K.noise(DB, t, { ft: 'bandpass', f: 2400, fTo: 5200, fDur: 0.7, q: 2, gain: 0.05, a: 0.05, hold: 0.5, d: 0.2, pan: p * 0.8 });
      const tb = t + 0.85 + r() * 0.1;
      K.tone(DB, tb, { freq: 80 + r() * 15, to: 36, glide: 0.3, gain: 0.42, a: 0.004, d: 0.9, pan: p });
      K.noise(DB, tb, { ft: 'lowpass', f: 1100, fTo: 180, q: 0.5, gain: 0.32, a: 0.005, d: 1.1, pan: p });
      const buf = K.crackleBufs[Math.floor(r() * K.crackleBufs.length)];
      K.buffer(DB, tb + 0.12, buf, { gain: 0.22, rate: 0.9 + r() * 0.2, pan: clamp(p * 1.1, -1, 1), lp: 6500 });
      sparkle(DB, tb + 0.08, 4, { base: 89, spread: 0.09, vel: 0.14, pan: p });
    },

    win(t) {
      [67, 72, 76].forEach((m, i) => K.brass(DR, t + i * 0.12, m, 0.1, 0.65));
      K.brass(DR, t + 0.36, 79, 0.7, 0.8);
      [48, 55, 60, 64].forEach((m) => K.brass(DR, t + 0.36, m, 0.9, 0.4));
      [96, 91, 88, 84, 79, 76, 72].forEach((m, i) => K.bell(DH, t + 0.5 + i * 0.14, m - 12, 1, 0.32));
      for (let i = 0; i < 6; i++) K.sleigh(DR, t + 0.36 + i * 0.12, 0.6, { pan: i % 2 ? 0.35 : -0.35 });
      sparkle(DH, t + 0.4, 8, { base: 88, spread: 0.08 });
    },

    lose(t) {
      [[76, 0], [75, 0.3], [74, 0.6]].forEach(([m, dt]) => {
        K.tone(DR, t + dt, { wave: 'tri', freq: mtof(m), gain: 0.12, sustain: true, dur: 0.24, a: 0.01, r: 0.06, lp: 2200 });
        K.musicBox(DR, t + dt, m, 0.2, 0.4);
      });
      K.tone(DR, t + 0.9, { wave: 'tri', freq: mtof(73), to: mtof(72), glide: 0.8, gain: 0.12, sustain: true, dur: 0.75, a: 0.01, r: 0.2, lp: 2000, vib: 0.02, vibRate: 5, vibDelay: 0.15 });
      K.musicBox(DR, t + 0.9, 73, 0.2, 0.4);
    },

    midnightBells(t) {
      for (let i = 0; i < 12; i++) {
        const ts = t + i * 0.5;
        const v = i === 11 ? 0.62 : 0.5;
        K.bell(DB, ts, 57, 3, v, { long: true, pan: (i % 2 ? 0.12 : -0.12) });
        K.noise(DB, ts, { ft: 'bandpass', f: 2200, q: 1.5, gain: 0.05, a: 0.001, d: 0.05 });
      }
    },

    puppyBark(t) {
      [[0, 1], [0.21, 1.08]].forEach(([dt, k]) => {
        const ts = t + dt;
        K.tone(DR, ts, { wave: 'voice', freq: 780 * k, to: 540 * k, glide: 0.09, gain: 0.36, a: 0.008, d: 0.1, bp: 1350, q: 2.2 });
        K.tone(DR, ts, { wave: 'voice', freq: 780 * k, to: 540 * k, glide: 0.09, gain: 0.16, a: 0.008, d: 0.08, bp: 2700, q: 3 });
        K.noise(D, ts, { ft: 'bandpass', f: 1600, q: 1, gain: 0.07, a: 0.004, d: 0.06 });
      });
    },

    snowPoof(t) {
      K.noise(D, t, { ft: 'lowpass', f: 1900, fTo: 380, q: 0.6, gain: 0.34, a: 0.012, d: 0.32 });
      K.tone(D, t, { freq: 125, to: 60, glide: 0.1, gain: 0.17, a: 0.004, d: 0.12 });
    },

    // a toy knock on wood: lantern posts, sign posts, fence rails, slalom poles
    woodKnock(t, { v = 0.6 } = {}) {
      const k = clamp(num(v, 0.6), 0.1, 1);
      K.tone(DR, t, { wave: 'tri', freq: 560, to: 410, glide: 0.05, gain: 0.16 * k + 0.05, a: 0.002, d: 0.07, bp: 950, q: 2.4 });
      K.tone(D, t, { freq: 190, to: 120, glide: 0.06, gain: 0.12 * k, a: 0.002, d: 0.08 });
      K.noise(D, t, { ft: 'bandpass', f: 2100, q: 2, gain: 0.07 * k, a: 0.001, d: 0.025 });
      if (k > 0.5) K.tone(DR, t + 0.075, { wave: 'tri', freq: 470, to: 360, glide: 0.05, gain: 0.08 * k, a: 0.002, d: 0.06, bp: 900, q: 2.4 });
    },

    // a soft snowball landing in snow: low, round, no click
    snowThud(t, { v = 0.6 } = {}) {
      const k = clamp(num(v, 0.6), 0.1, 1);
      K.tone(D, t, { freq: 105, to: 48, glide: 0.1, gain: 0.1 + 0.18 * k, a: 0.005, d: 0.13 + 0.06 * k });
      K.noise(D, t, { ft: 'lowpass', f: 900 + 700 * k, fTo: 220, q: 0.5, gain: 0.1 + 0.14 * k, a: 0.006, d: 0.16 + 0.08 * k });
    },
  };

  return fx;
}

export const SFX_NAMES = [
  'jump', 'land', 'landPerfect', 'crash', 'pickup', 'gift', 'trickTick', 'comboUp', 'trickLanded',
  'trickFail', 'nearMiss', 'boost', 'ring', 'doorBell', 'doorOpen', 'deliver', 'questDone', 'questItem',
  'checkpoint', 'countdown', 'go', 'uiClick', 'uiHover', 'uiBack', 'firework', 'win', 'lose',
  'midnightBells', 'puppyBark', 'snowPoof', 'woodKnock', 'snowThud',
];
