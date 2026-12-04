// Track registry. Order here = order in menus.
import jingle from './jingle.js';
import shchedryk from './shchedryk.js';
import dombra from './dombra.js';
import tau from './tau.js';
import calm from './calm.js';

export const TRACKS = { jingle, shchedryk, dombra, tau, calm };

export const TRACK_LIST = [
  ...Object.values(TRACKS).map((t) => ({ id: t.id, title: { ...t.title } })),
  { id: 'off', title: { ru: 'Без музыки', kk: 'Музыкасыз', en: 'Off' } },
];
