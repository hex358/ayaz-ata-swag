// Synth track registry. Menu order lives in assets.js MUSIC_ORDER
// (recorded tracks slot in there once their files ship).
import dombra from './dombra.js';
import jingle from './jingle.js';
import shchedryk from './shchedryk.js';
import lofi from './lofi.js';
import tau from './tau.js';
import calm from './calm.js';

export const TRACKS = { dombra, jingle, shchedryk, lofi, tau, calm };

/** Pseudo-tracks at the end of the selector. Visible names: i18n `track_<id>`. */
export const EXTRA = [
  { id: 'shuffle', title: { ru: 'Вперемешку', kk: 'Аралас', en: 'Shuffle' } },
  { id: 'off', title: { ru: 'Без музыки', kk: 'Музыкасыз', en: 'Off' } },
];
