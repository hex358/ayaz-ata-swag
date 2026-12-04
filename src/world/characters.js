// People of the game: realistic avatars (Humans.js) when they loaded in time,
// otherwise the built-in procedural ones from models.js (offline, slow network,
// load error). The choice is made once at start so a session never mixes the two.
import * as Procedural from './models.js';
import * as Humans from './Humans.js';

let useHumans = false;

/** Load the realistic avatars; give up after `timeoutMs` and keep the procedural ones. */
export async function preloadCharacters(timeoutMs = 8000) {
  let timer = 0;
  const late = new Promise((resolve) => { timer = setTimeout(() => resolve(false), timeoutMs); });
  const ok = await Promise.race([Humans.preload().catch(() => false), late]);
  clearTimeout(timer);
  useHumans = !!ok;
  return useHumans;
}

/** Ayaz Ata on skis: { group, parts: { puppyInBag, ... }, update(dt, s) } */
export function createAyazAta() {
  if (useHumans && Humans.has('ayaz')) {
    try { return Humans.createAyazAta(); } catch (err) { console.warn('Humans: Ayaz Ata', err); }
  }
  return Procedural.createAyazAta();
}

/** NPC of a kind (apa | boy | miner | akshakar | girl | skier): { group, update(dt, s) } */
export function createNPC(kind = 'skier') {
  const k = ['apa', 'boy', 'miner', 'akshakar', 'girl', 'skier'].includes(kind) ? kind : 'skier';
  if (useHumans && Humans.has(k)) {
    try { return Humans.createNPC(k); } catch (err) { console.warn('Humans: ' + k, err); }
  }
  return Procedural.createNPC(kind);
}
