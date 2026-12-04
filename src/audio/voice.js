// NPC "babble" voice, Animal Crossing style: one formant blip per syllable.
// Vowels (Latin, Russian and Kazakh Cyrillic) pick the formants, so the
// babble follows the text's vowel colour. Max ~2.2 s per line.
import { clamp } from './core.js';

// [F1, F2] in Hz for an adult-ish vocal tract; scaled by voice pitch factor
const F = {
  a: [800, 1250], e: [520, 1850], i: [320, 2300], o: [520, 920], u: [360, 820],
  y: [360, 1550], ae: [680, 1700], oe: [460, 1500], ue: [320, 1750], uu: [420, 1050],
};
const VOWEL = {
  a: 'a', e: 'e', i: 'i', o: 'o', u: 'u', y: 'i',
  'а': 'a', 'я': 'a', 'е': 'e', 'э': 'e', 'ё': 'o', 'о': 'o', 'у': 'u', 'ю': 'u', 'и': 'i',
  'ы': 'y', 'ә': 'ae', 'і': 'i', 'ө': 'oe', 'ү': 'ue', 'ұ': 'uu',
};

export function parseSyllables(text) {
  const out = [];
  const s = String(text || '').toLowerCase();
  let pause = 0;
  for (const ch of s) {
    if (VOWEL[ch]) {
      out.push({ v: VOWEL[ch], pause, code: ch.codePointAt(0) });
      pause = 0;
    } else if (ch === ' ') {
      pause = Math.max(pause, 0.35);
    } else if (',;:—-'.includes(ch)) {
      pause = Math.max(pause, 1.2);
    } else if ('.!?…'.includes(ch)) {
      pause = Math.max(pause, 1.8);
    }
  }
  return out;
}

/**
 * Speak `text` as babble into `dest`. Returns duration in seconds.
 * voice: pitch factor (0.7 grandpa .. 1.6 child).
 */
export function babble(eng, dest, text, voice = 1) {
  const { ctx, kit } = eng;
  const v = clamp(Number(voice) || 1, 0.5, 2);
  let syl = parseSyllables(text);
  if (!syl.length) syl = [{ v: 'a', pause: 0, code: 97 }];
  const MAX = 2.2;
  const base = 0.082;
  // fit into MAX seconds: shrink step, then truncate
  const weight = syl.reduce((a, s) => a + 1 + s.pause * 0.5, 0);
  let step = clamp(MAX / weight, 0.05, base);
  const maxCount = Math.floor(MAX / step);
  if (syl.length > maxCount) syl = syl.slice(0, maxCount);
  const str = String(text || '').trim();
  const question = str.endsWith('?');
  const exclaim = str.endsWith('!');

  const f0 = 235 * v;
  const fScale = Math.pow(v, 0.35);
  const out = ctx.createGain();
  out.gain.value = (exclaim ? 1.15 : 1) / Math.sqrt(v); // child voices pass more formant energy
  out.connect(dest);

  let t = ctx.currentTime + 0.02;
  const n = syl.length;
  let lastOsc = null;
  syl.forEach((s, i) => {
    t += s.pause * step * 0.5;
    if (t - ctx.currentTime > MAX) return;
    // pitch: gentle phrase contour + vowel/char variation
    const contour = -2.5 * (i / Math.max(1, n - 1));
    const wobble = ((s.code * 7 + i * 3) % 5) - 2;
    const rise = question && i >= n - 2 ? 4 + (i - (n - 2)) * 3 : 0;
    const st = contour + wobble * 0.9 + rise + (exclaim && i === 0 ? 2 : 0);
    const freq = f0 * Math.pow(2, st / 12);
    const dur = step * 0.78;
    const [F1, F2] = F[s.v];

    const osc = ctx.createOscillator();
    osc.setPeriodicWave(kit.waves.voice);
    osc.frequency.setValueAtTime(freq * 1.03, t);
    osc.frequency.exponentialRampToValueAtTime(freq * (question && i === n - 1 ? 1.12 : 0.96), t + dur);
    const b1 = ctx.createBiquadFilter();
    b1.type = 'bandpass';
    b1.frequency.value = F1 * fScale;
    b1.Q.value = 4;
    const b2 = ctx.createBiquadFilter();
    b2.type = 'bandpass';
    b2.frequency.value = F2 * fScale;
    b2.Q.value = 6;
    const g2 = ctx.createGain();
    g2.gain.value = 0.55;
    const env = ctx.createGain();
    env.gain.value = 0;
    osc.connect(b1).connect(env);
    osc.connect(b2).connect(g2).connect(env);
    env.connect(out);
    const peak = 0.55 * (i === 0 ? 1.1 : 1);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(peak, t + 0.008);
    env.gain.setTargetAtTime(peak * 0.6, t + 0.01, dur * 0.4);
    env.gain.linearRampToValueAtTime(0, t + dur);
    kit.voices++;
    osc.start(t);
    osc.stop(t + dur + 0.01);
    osc.onended = () => { kit.voices--; for (const nd of [osc, b1, b2, g2, env]) nd.disconnect(); };
    lastOsc = osc;
    t += step;
  });
  const total = t - ctx.currentTime;
  if (lastOsc) {
    const prev = lastOsc.onended;
    lastOsc.onended = () => { prev(); out.disconnect(); };
  } else {
    out.disconnect();
  }
  return { out, duration: Math.min(total, MAX + 0.1) };
}
