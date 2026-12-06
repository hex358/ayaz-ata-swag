// 60 levels = 60 arches (қақпа) over the Shymbulak run. One table drives the difficulty,
// Level.js reads it when it places things around each arch; the «60 арок» mode keeps its
// run state (level timer, checkpoints, soft retries) here.
// Tone (owner, 2026-12-06): calm and cute, never harsh. Levels 1–10 cannot be failed,
// later levels get more interesting lines and friendly movers, the arches get narrower.
import { t } from '../ui/i18n.js';

export const LEVEL_COUNT = 60;

const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

/** difficulty 0..1 of level n (1..60): a flat, easy start, then a smooth climb */
function ease(n) {
  if (n <= 10) return 0.08 * (n - 1) / 9;
  return 0.08 + 0.92 * smooth(Math.pow((n - 10) / 50, 0.9));
}

/**
 * The table. Per level:
 *  d        obstacle density near the arch, 0..1 (static: trees, rocks, snowmen, piles)
 *  movers   friendly moving things before the arch (rolling snowball, skier crossing, swaying sign)
 *  kinds    which movers this level may use
 *  moverK   how lively they are (speed factor)
 *  opening  clear width between the posts, m
 *  tang     share of the free tangerine lines that stay (1 = all)
 *  trail    tangerines that lead through the arch (a guide line on the first levels)
 *  speed    target speed, m/s: the par time of a level is its length / speed
 *  assist   gentle pull toward the opening (only the first, can't-fail levels)
 *  safe     no solid obstacle anywhere near the line
 */
export const LEVELS = Array.from({ length: LEVEL_COUNT }, (_, i) => {
  const n = i + 1, x = ease(n);
  const kinds = n <= 10 ? [] : n < 18 ? ['snowball'] : n < 28 ? ['snowball', 'skier'] : ['snowball', 'skier', 'sign'];
  return {
    n,
    d: +x.toFixed(3),
    movers: n <= 10 ? 0 : n < 30 ? 1 : n < 50 ? 2 : 3,
    kinds,
    moverK: +lerp(0.75, 1.15, x).toFixed(2),
    opening: +lerp(16, 7.5, x).toFixed(1),
    tang: +lerp(1, 0.35, x).toFixed(2),
    trail: n <= 10 ? 7 : n <= 20 ? 4 : 0,
    speed: +lerp(14, 24, x).toFixed(1),
    assist: n <= 10 ? 1 - (n - 1) * 0.06 : 0,
    safe: n <= 10,
  };
});

/** parameters of arch n of a map with N arches (shorter maps sample the same curve) */
export function levelParams(n, N = LEVEL_COUNT) {
  const k = N === LEVEL_COUNT ? n : Math.round(1 + ((n - 1) * (LEVEL_COUNT - 1)) / Math.max(1, N - 1));
  return LEVELS[Math.min(LEVEL_COUNT, Math.max(1, k)) - 1];
}

// ------------------------------------------------------------------ checkpoints
const CP_KEY = 'aa_arch_cp';
/** levels the «60 арок» mode may start from: 1, then 11, 21, … once reached */
export function unlockedStarts() {
  const top = +(localStorage.getItem(CP_KEY) || 1);
  const out = [];
  for (let n = 1; n <= Math.min(top, 51); n += 10) out.push(n);
  return out;
}
export function chosenStart() {
  const list = unlockedStarts();
  const c = +(localStorage.getItem(CP_KEY + '_start') || 1);
  return list.includes(c) ? c : 1;
}
export function chooseStart(n) { localStorage.setItem(CP_KEY + '_start', String(n)); }
function saveCheckpoint(next) {
  if (next > +(localStorage.getItem(CP_KEY) || 1)) localStorage.setItem(CP_KEY, String(next));
}

/**
 * State of one «60 арок» run: the level being ridden, its timer, retries.
 * A miss or a crash brings the rider back to the last arch passed with a short, soft fade.
 */
export class LevelRun {
  constructor(game, start = 1) {
    this.game = game;
    this.start = start;
    this.level = start;        // the arch to ride through next
    this.levelT = 0;           // seconds on this level
    this.totalT = 0;
    this.retries = 0;
    this.tries = 0;            // retries on the current level (the run gets kinder)
    this.fast = 0;             // levels under the target time
    this.retryT = -1;          // >0: counting down to the fade
    this.busy = false;
  }

  /** where to put the rider for level n: just past arch n-1 (or the start gate) */
  respawn(n) {
    const A = this.game.arches;
    const prev = n > 1 ? A.levels[n - 2] : null;
    if (!prev) return { s: 36, x: null };
    const g = prev.passedGate || prev.gates[0];
    return { s: g.s + 3, x: g.x };
  }

  /** at «Play»: a checkpoint start puts the rider just past arch start-1, the earlier ones already lit */
  begin() {
    const g = this.game;
    g.arches.skipTo(this.start, true);
    if (this.start > 1) {
      const { s, x } = this.respawn(this.start);
      const P = g.player;
      P.reset(s, 14);
      if (x !== null) { P.pos.x = x; P.pos.y = g.track.ground(x, s); }
      g.prevS = P.s;
      g.camRig.snap(P);
    }
  }

  /** the result card of a finished run (only reached through all the arches) */
  result() {
    const g = this.game, N = g.arches.N;
    const fmt = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
    const stars = this.retries <= 2 ? 3 : this.retries <= 8 ? 2 : 1;
    const stats = [
      [t('stat_level'), `${N}/${N}` + (this.start > 1 ? ` (${this.start}→)` : '')],
      [t('stat_time'), fmt(this.totalT)],
      [t('stat_retries'), String(this.retries)],
      [t('stat_quick'), `${this.fast}`],
      [t('stat_tangerines'), String(g.tangerines)],
    ];
    // records sort by score: more levels first, then the faster run
    const score = N * 100000 - Math.round(this.totalT * 10) - (this.start - 1) * 1000;
    return { mode: 'arches', score, level: N, time: Math.round(this.totalT), from: this.start, title: t('result_arches'), sub: t('result_arches_d'), stars, stats };
  }

  update(dt) {
    if (this.busy) return;
    this.levelT += dt;
    this.totalT += dt;
    if (this.retryT > 0 && (this.retryT -= dt) <= 0) this._retry();
  }

  pass(n) {
    const L = this.game.arches.levels[n - 1];
    const par = L.len / L.p.speed + 1.5;
    const quick = this.levelT <= par;
    if (quick) this.fast++;
    const t = this.levelT;
    this.level = n + 1;
    this.levelT = 0;
    this.tries = 0;
    if (n % 10 === 0 && n < LEVEL_COUNT) saveCheckpoint(n + 1);
    return { t, quick };
  }

  /** a missed arch or a crash: back to the last arch, softly */
  miss(delay = 0.45) {
    if (this.busy || this.retryT > 0) return;
    this.retryT = delay;
  }

  async _retry() {
    const g = this.game;
    if (g.phase !== 'ride') return;
    this.busy = true;
    this.retries++; this.tries++;
    const P = g.player;
    P.frozen = true;
    await g.ui.fade(1, 160);
    if (g.phase !== 'ride') { this.busy = false; return; }
    const { s, x } = this.respawn(this.level);
    P.reset(s, Math.max(10, g.arches.levels[this.level - 1]?.p.speed * 0.7 || 12));
    if (x !== null) { P.pos.x = x; P.pos.y = g.track.ground(x, s); }
    P.invuln = 1.2;
    g.prevS = P.s;
    g.combo.fail();
    g.ui.trickLive('');
    g.arches.rearm(this.level, this.tries);
    g.camRig.snap(P);
    // let the world stream the ground back in under the fade
    for (let i = 0; i < 6; i++) g.world.update(0, P.s, P.pos);
    this.levelT = 0;
    P.frozen = false;
    this.busy = false;
    await g.ui.fade(0, 220);
  }
}
