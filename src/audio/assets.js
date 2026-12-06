// Recorded audio: files in public/audio/, decoded lazily after the first input.
// Rules: licence CC0, public domain or CC-BY only (no SA / NC / ND), every
// shipped file credited in README (title, author, URL, licence).
//
// An entry with `file: null` is a slot that is not shipped yet: the engine
// skips it (no request, no console noise) and keeps the synth voice. To ship a
// file: encode it into public/audio/ (scripts/audio-encode.mjs), set `file`,
// add the README credit, run `node scripts/audio-check.mjs`.

/**
 * Recorded music. Each id needs an i18n key `track_<id>`.
 * loopStart/loopEnd in seconds (loopEnd null = end of file); gain = playback level
 * so the track sits under the effects (aim: offline rms 0.06–0.12 like the synth tracks).
 */
export const MUSIC = {
  jbcalm: { file: null, gain: 0.8, src: 'Kevin MacLeod — Jingle Bells (Calm), incompetech.com, CC-BY 4.0' },
  sugarplum: { file: null, gain: 0.8, src: 'Kevin MacLeod — Dance of the Sugar Plum Fairies (Tchaikovsky), incompetech.com, CC-BY 4.0' },
  wewish: { file: null, gain: 0.8, src: 'Kevin MacLeod — We Wish you a Merry Christmas, incompetech.com, CC-BY 4.0' },
  deck: { file: null, gain: 0.8, src: 'Kevin MacLeod — Deck the Halls A, incompetech.com, CC-BY 4.0' },
  silent: { file: null, gain: 0.8, src: 'Kevin MacLeod — Silent Night, incompetech.com, CC-BY 4.0' },
  flowers: { file: null, gain: 0.8, src: 'U.S. Army Band — Tchaikovsky, Waltz of the Flowers (c. 2019), Wikimedia Commons, public domain (US federal work)' },
};

/** Order of the music selector: recorded tracks slot in after the dombra piece. */
export const MUSIC_ORDER = ['dombra', 'jbcalm', 'sugarplum', 'wewish', 'deck', 'silent', 'flowers', 'jingle', 'shchedryk', 'lofi', 'tau', 'calm'];

/**
 * Sampled dombra: single plucked notes, midi -> file. The sampler picks the
 * nearest note and repitches it. Empty = Karplus-Strong dombra (instruments.js).
 * No CC0/CC-BY dombra recording was found (AU2 research); a team recording fits here.
 */
export const DOMBRA = {
  notes: {},
  gain: 0.9,
};

/**
 * One-shot effects: name -> { files: [variants], gain, bus: 'dry'|'room'|'hall'|'big', layer }.
 * layer: true also plays the synth version on top (e.g. a recorded bell + our sparkle).
 */
export const SFX = {
  // puppyBark: { files: ['sfx/puppy-bark.mp3'], gain: 0.7, bus: 'room' },
  // cheer: { files: ['sfx/crowd-cheer.mp3'], gain: 0.6, bus: 'hall' },
};

/** Continuous loops under the ride / ambience layers (synth noise when empty). */
export const LOOPS = {
  ski: null,   // e.g. 'loops/ski-snow.mp3' — replaces the white-noise hiss and carve source
  wind: null,  // e.g. 'loops/wind.mp3' — replaces the pink-noise wind source
  crowd: null, // e.g. 'loops/crowd.mp3' — finish crowd bed
};

/** Every shipped file (used by the preloader and the checks). */
export function shippedFiles() {
  const out = [];
  for (const m of Object.values(MUSIC)) if (m.file) out.push(m.file);
  for (const f of Object.values(DOMBRA.notes)) if (f) out.push(f);
  for (const s of Object.values(SFX)) for (const f of s.files || []) if (f) out.push(f);
  for (const f of Object.values(LOOPS)) if (f) out.push(f);
  return out;
}
