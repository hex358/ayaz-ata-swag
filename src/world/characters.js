// People of the game. Default: soft toy figures (Toys.js), built in code, no download.
// Option «real»: realistic Rocketbox avatars (Humans.js), chosen by ?people=real or
// localStorage.aa_people = 'real'; if they do not load in time the toys are used.
// Option «proc» (?people=proc): the old low-poly procedural figures (models.js),
// which are also the last fallback if a toy fails to build.
// The choice is made once at start so a session never mixes the styles.
import * as Procedural from './models.js';
import * as Humans from './Humans.js';
import * as Toys from './Toys.js';

const KINDS = ['apa', 'boy', 'miner', 'akshakar', 'girl', 'skier'];

function wanted() {
  let v = null;
  try { v = new URLSearchParams(location.search).get('people') || localStorage.getItem('aa_people'); } catch {}
  return v === 'real' || v === 'proc' ? v : 'toy';
}
/** 'toy' | 'real' | 'proc' — what was asked for */
export const peopleWanted = wanted();
let people = peopleWanted === 'real' ? 'toy' : peopleWanted; // until the avatars arrive
Toys.setToyPuppy(people === 'toy');

/** Load the realistic avatars only if asked for; give up after `timeoutMs` and keep the toys. */
export async function preloadCharacters(timeoutMs = 8000) {
  if (peopleWanted !== 'real') return false;
  let timer = 0;
  const late = new Promise((resolve) => { timer = setTimeout(() => resolve(false), timeoutMs); });
  const ok = await Promise.race([Humans.preload().catch(() => false), late]);
  clearTimeout(timer);
  people = ok ? 'real' : 'toy';
  Toys.setToyPuppy(people === 'toy');
  return !!ok;
}

/** which people are in use now: 'toy' | 'real' | 'proc' */
export function peopleStyle() { return people; }

/** Ayaz Ata on skis: { group, parts: { puppyInBag, ... }, update(dt, s) } */
export function createAyazAta() {
  if (people === 'real' && Humans.has('ayaz')) {
    try { return Humans.createAyazAta(); } catch (err) { console.warn('Humans: Ayaz Ata', err); }
  }
  if (people !== 'proc') {
    try { return Toys.createAyazAta(); } catch (err) { console.warn('Toys: Ayaz Ata', err); }
  }
  return Procedural.createAyazAta();
}

/** NPC of a kind (apa | boy | miner | akshakar | girl | skier): { group, update(dt, s) } */
export function createNPC(kind = 'skier') {
  const k = KINDS.includes(kind) ? kind : 'skier';
  if (people === 'real' && Humans.has(k)) {
    try { return Humans.createNPC(k); } catch (err) { console.warn('Humans: ' + k, err); }
  }
  if (people !== 'proc') {
    try { return Toys.createNPC(k); } catch (err) { console.warn('Toys: ' + k, err); }
  }
  return Procedural.createNPC(kind);
}

/** Bublik the puppy (models.createPuppy follows the same choice) */
export function createPuppy() { return Procedural.createPuppy(); }
