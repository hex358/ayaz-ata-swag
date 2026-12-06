// Maps = real places. Each config drives the terrain shape, forest, backdrop,
// props along the run, the finish scene and the default music.
// Facts and references: docs/RESEARCH.md, docs/MAPS.md.

export const MAPS = {
  shymbulak: {
    id: 'shymbulak',
    seed: 7,
    length: 5800,          // story run, metres (the gondola section is compressed ~0.5x)
    time: 360,             // seconds to midnight (23:54); bot finishes with ~160 s spare on the new physics
    music: 'jingle',
    // Real layout from docs/MAPS.md §A (OSM + SRTM): Talgar bowl -> mid-station N2 -> Asiada with
    // the «Поле чудес» / «Труба» forks -> Professor -> base N8 -> under the Medeu gondola -> Medeu.
    terrain: {
      grade: 0.25, gradeVar: 0.02, width: 15, widthVar: 2, bankH: 11, bankK: 320, bankLin: 0.17, curve: 1, rough: 0.9,
      // [s, grade (drop per metre), piste half-width, bank scale]; smoothstep between knots
      profile: [
        [0, 0.105, 70, 1.3],      // pass plateau, wind-packed, the tutorial
        [230, 0.13, 72, 1.3],     // upper Talgar, ~140 m wide
        [470, 0.2, 66, 1.4],
        [600, 0.29, 60, 1.6],     // Talgar steeps 15-17°, scree squeezes in from both sides
        [900, 0.31, 52, 1.7],
        [1170, 0.28, 45, 1.6],
        [1300, 0.25, 41, 1.4],    // lower Talgar 12-15°
        [1470, 0.22, 38, 1.1],
        [1525, 0.11, 40, 0.6],    // mid-station N2 (2850 m): a flat bench
        [1585, 0.11, 40, 0.6],
        [1650, 0.3, 40, 1],       // Asiada 15-19°
        [1790, 0.32, 50, 1],      // widening for the forks
        [2040, 0.3, 56, 1],
        [2500, 0.3, 56, 1],
        [2640, 0.23, 54, 1],      // then ~12°
        [2790, 0.23, 46, 1],
        [2860, 0.27, 34, 1],      // N6 merge -> Professor 15° -> 10°
        [3150, 0.22, 30, 1],
        [3320, 0.17, 34, 0.7],
        [3395, 0.075, 46, 0.25],  // base N8 (2260 m): front de neige, flat run-out
        [3505, 0.075, 46, 0.25],
        [3570, 0.2, 22, 0.8],     // under the gondola, 10-17° through spruce
        [3800, 0.28, 19, 1],
        [4020, 0.3, 18, 1],
        [4200, 0.25, 20, 1],
        [4275, 0.095, 22, 0.8],   // the glide bench: tuck!
        [4630, 0.09, 22, 0.8],
        [4685, 0.17, 22, 0.8],    // run-in
        [4770, 0.17, 22, 0.8],
        [4784, -0.06, 22, 0.8],   // a snow roller crest...
        [4793, -0.06, 22, 0.8],   // ...ending in a cornice (lip below)
        [4800, 0.58, 26, 1.2],    // the gully under the 629 m span, ~30°
        [4872, 0.58, 28, 1.2],
        [4918, -0.17, 24, 1],     // short climb out
        [4968, -0.17, 22, 1],
        [5005, 0.12, 22, 0.9],    // gentle undulations
        [5110, 0.07, 22, 0.9],
        [5210, 0.15, 21, 0.9],
        [5310, 0.08, 21, 0.9],
        [5400, 0.15, 20, 0.9],
        [5470, 0.27, 20, 1],      // final pitch 12-19° to Medeu
        [5640, 0.33, 20, 1],
        [5800, 0.3, 22, 0.8],
      ],
      lips: [[4793, 3]],          // a 3 m cornice edge: the rider takes off over the gully
      forks: [
        { s0: 1813, s1: 2830, side: -1, key: 'sign_fork_pole', ridge: 3.4 },  // «Поле чудес» splits left
        { s0: 2044, s1: 2830, side: 1, key: 'sign_fork_truba', ridge: 3.4 },  // «Труба» splits right
      ],
    },
    // forest by distance: [s, left density, right density] (linear between)
    trees: {
      kind: 'spruce', density: 1, startS: 0,
      zones: [[0, 0, 0], [1795, 0, 0], [1830, 0.25, 0.3], [2400, 0.75, 0.7], [2830, 1.1, 0.8], [2870, 1.5, 0.45], [3300, 1.4, 0.45], [3350, 0.12, 0.1], [3535, 0.12, 0.1], [3610, 1.5, 1.5], [5800, 1.5, 1.4]],
      islands: 3,          // trees per 10 m of fork island
    },
    scrub: [[1480, 0], [1560, 1], [2450, 1], [2700, 0.25], [2900, 0]],   // low juniper bushes on the Asiada edges
    scree: [[0, 0.7, 0.2], [380, 1, 0.6], [450, 1, 1], [1100, 1, 1], [1300, 0.4, 0.3], [1500, 0, 0]], // [s, left, right]
    thinSnow: [[3900, 0], [4600, 0.7], [5800, 1]],   // brown patches below ~2000 m
    backdrop: 'alatau',
    // Medeu gondola: real pylon spacing from the base (OSM), mapped onto the compressed run
    gondola: {
      station: 3462,
      pylons: [3462, 3511, 3561, 3755, 3884, 4025, 4215, 4281, 4425, 4497, 4687, 4753, 5007, 5233, 5386, 5425, 5525, 5638, 5698],
      tall: [4753, 5007],  // the long span over the gully
    },
    finish: 'medeu',
    interior: 'chalet',    // house visits: an alpine chalet room
    checkpoints: [[400, 'gate_talgar'], [1600, 'gate_aziada'], [2900, 'gate_professor'], [3450, 'gate_base'], [4300, 'gate_gondola']],
    signs: [[4700, -12, 'sign_gully'], [4290, 13, 'sign_bench']],
    // story spine: houses [s, side], quest items [s, u], radio cues
    story: {
      houses: [[650, 1], [1400, -1], [3150, 1], [4150, -1], [5050, 1]],
      puppy: [2500, 3], carrot: [3650, -4],
      radio: { puppy: 1470, carrot: 3520, finish: 5440 },
    },
    // set pieces that stand on this map in every mode
    sets: [
      { s: 1548, kind: 'midstation', side: -1 },
      { s: 2880, kind: 'lifttower', side: -1 }, { s: 2990, kind: 'lifttower', side: -1 }, { s: 3100, kind: 'lifttower', side: -1 },
      { s: 3210, kind: 'lifttower', side: -1 }, { s: 3320, kind: 'lifttower', side: -1 },
      { s: 3405, kind: 'liftstation', side: -1 },
      { s: 3462, kind: 'gondolastation', side: -1 },
      { s: 3470, kind: 'hotel', side: 1 },
      { s: 3395, kind: 'restaurant', side: 1, roof: 'red' }, { s: 3420, kind: 'restaurant', side: 1, roof: 'green' },
      { s: 3520, kind: 'restaurant', side: 1, roof: 'red' }, { s: 3500, kind: 'restaurant', side: -1, roof: 'green' },
    ],
    noHouse: [[1480, 1640], [3280, 3590], [4720, 5000]],
    noFeature: [[1495, 1600], [3360, 3540], [4260, 4640], [4640, 4985]], // mid-station, village, glide bench, gully
    jumpArc: { s: 4793, v: 16, n: 9 },
  },
  burabay: {
    id: 'burabay',
    seed: 41,
    length: 4200,
    time: 300,   // bot used 169 s on the new physics
    music: 'calm',
    terrain: { grade: 0.17, gradeVar: 0.05, width: 18, widthVar: 4, bankH: 6, bankK: 260, bankLin: 0.1, curve: 1.25, rough: 0.6 },
    // Scots pine with white birches mixed in, more of them at the forest edge (MAPS.md B.3/B.5)
    trees: { kind: 'pine', density: 1.1, startS: 0, mix: 'birch', mixK: 0.3 },
    backdrop: 'kokshetau',
    gondola: false,
    finish: 'lake',
    houseStyle: 'log',     // dark round-log cabins with snowy roofs instead of alpine chalets
    interior: 'log',       // log cabin room: stove, pine branches, a window onto the pines and the lake
    checkpoints: [[1100, 'gate_bur1'], [2300, 'gate_bur2'], [3300, 'gate_bur3']],
    signs: [[700, -13, 'sign_burabay'], [3450, 12, 'sign_okzhetpes']],
  },
  karaganda: {
    id: 'karaganda',
    seed: 1934,
    length: 3600,
    time: 240,   // bot used 110 s on the new physics
    music: 'tau',
    terrain: { grade: 0.22, gradeVar: 0.08, width: 17, widthVar: 3, bankH: 5, bankK: 200, bankLin: 0.06, curve: 0.8, rough: 0.7 },
    trees: { kind: 'birch', density: 0.35, startS: 0 },
    backdrop: 'steppe',
    gondola: false,
    headframes: true,
    finish: 'park',
    interior: 'flat',      // a Soviet-era flat at New Year (yurts keep their own room)
    city: { from: 900 },   // panel blocks with lit windows along the last 900 m and behind the park
    checkpoints: [[900, 'gate_kar1'], [1900, 'gate_kar2'], [2800, 'gate_kar3']],
    signs: [[650, 12, 'sign_karaganda'], [1500, -13, 'sign_shakhter'], [2450, 12, 'sign_coal']],
  },
};

export const MAP_ORDER = ['shymbulak', 'burabay', 'karaganda'];

export function getMap(id) { return MAPS[id] || MAPS.shymbulak; }

/** Piecewise-linear lookup in [[s, a, b, ...], ...]; returns column col (clamped at the ends). */
export function zoneAt(zones, s, col = 1) {
  if (!zones || !zones.length) return 0;
  if (s <= zones[0][0]) return zones[0][col];
  for (let i = 1; i < zones.length; i++) {
    const b = zones[i];
    if (s <= b[0]) { const a = zones[i - 1]; const f = (s - a[0]) / (b[0] - a[0] || 1); return a[col] + (b[col] - a[col]) * f; }
  }
  return zones[zones.length - 1][col];
}

/** inside any [s0, s1] range of the list? */
export function inRanges(list, s, pad = 0) {
  if (list) for (const [a, b] of list) if (s > a - pad && s < b + pad) return true;
  return false;
}
