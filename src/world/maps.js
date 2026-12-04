// Maps = real places. Each config drives the terrain shape, forest, backdrop,
// props along the run, the finish scene and the default music.
// Facts and references: docs/RESEARCH.md, docs/MAPS.md.

export const MAPS = {
  shymbulak: {
    id: 'shymbulak',
    seed: 7,
    length: 5000,          // story run, metres
    time: 420,             // seconds to midnight (23:53)
    music: 'jingle',
    terrain: { grade: 0.25, gradeVar: 0.06, width: 15, widthVar: 3, bankH: 11, bankK: 320, bankLin: 0.17, curve: 1, rough: 0.9 },
    trees: { kind: 'spruce', density: 1, startS: 0 },
    backdrop: 'alatau',
    gondola: true,
    finish: 'medeu',
    checkpoints: [[1000, 'gate_talgar'], [2050, 'gate_aziada'], [3150, 'gate_pole'], [3950, 'gate_elki']],
  },
  burabay: {
    id: 'burabay',
    seed: 41,
    length: 4200,
    time: 400,
    music: 'calm',
    terrain: { grade: 0.17, gradeVar: 0.05, width: 18, widthVar: 4, bankH: 6, bankK: 260, bankLin: 0.1, curve: 1.25, rough: 0.6 },
    trees: { kind: 'pine', density: 1.1, startS: 0 },
    backdrop: 'kokshetau',
    gondola: false,
    finish: 'lake',
    checkpoints: [[1100, 'gate_bur1'], [2300, 'gate_bur2'], [3300, 'gate_bur3']],
    signs: [[700, -13, 'sign_burabay'], [3450, 12, 'sign_okzhetpes']],
  },
  karaganda: {
    id: 'karaganda',
    seed: 1934,
    length: 3600,
    time: 330,
    music: 'tau',
    terrain: { grade: 0.22, gradeVar: 0.08, width: 17, widthVar: 3, bankH: 5, bankK: 200, bankLin: 0.06, curve: 0.8, rough: 0.7 },
    trees: { kind: 'birch', density: 0.35, startS: 0 },
    backdrop: 'steppe',
    gondola: false,
    headframes: true,
    finish: 'park',
    checkpoints: [[900, 'gate_kar1'], [1900, 'gate_kar2'], [2800, 'gate_kar3']],
    signs: [[650, 12, 'sign_karaganda'], [1500, -13, 'sign_shakhter'], [2450, 12, 'sign_coal']],
  },
};

export const MAP_ORDER = ['shymbulak', 'burabay', 'karaganda'];

export function getMap(id) { return MAPS[id] || MAPS.shymbulak; }
