// Level = what stands on the mountain. Deterministic from the seed.
// Story mode has a hand-written spine (tutorial, five houses, quests, Medeu finish);
// everything between is generated in 100 m segments with rising difficulty.
import { mulberry32, clamp } from './Track.js';
import { MAPS, zoneAt, inRanges } from './maps.js';
import { t as tr8 } from '../ui/i18n.js';
import { planArches } from './Arches.js';

export const SEG = 100;

export const STORY = {
  finishS: 5000,
  houses: [
    { id: 'apa', s: 640, side: 1, kind: 'chalet', roof: 'red', npc: 'apa', voice: 0.8 },
    { id: 'erzhan', s: 1380, side: -1, kind: 'yurt', npc: 'boy', voice: 1.5, gives: 'puppyQuest' },
    { id: 'miner', s: 2480, side: 1, kind: 'miner', npc: 'miner', voice: 0.75 },
    { id: 'aigerim', s: 3420, side: -1, kind: 'chalet', roof: 'green', npc: 'girl', voice: 1.35, snowman: true },
    { id: 'nurlan', s: 4250, side: 1, kind: 'yurt', npc: 'skier', voice: 0.95 },
  ],
};

// set pieces: distance beyond the piste edge, flat pad radius, how far the facade turns uphill
const SET_PLACE = {
  midstation: { off: 24, pad: 21, tilt: 0.42 },
  hotel: { off: 34, pad: 27, tilt: 0.32 },
  gondolastation: { off: 14, pad: 17, tilt: 0.2 },
  liftstation: { off: 18, pad: 10, tilt: 0.3 },
  restaurant: { off: 12, pad: 8, tilt: 0.75 },
  lifttower: { off: 26, pad: 0, tilt: 0 },
};

const ENDLESS_HOUSES = [
  { kind: 'chalet', roof: 'red', npc: 'apa', voice: 0.8, id: 'apa' },
  { kind: 'yurt', npc: 'boy', voice: 1.5, id: 'erzhan' },
  { kind: 'miner', npc: 'miner', voice: 0.75, id: 'miner' },
  { kind: 'chalet', roof: 'green', npc: 'girl', voice: 1.35, id: 'aigerim' },
  { kind: 'yurt', npc: 'skier', voice: 0.95, id: 'nurlan' },
];

export class Level {
  constructor(track, mode, map = MAPS.shymbulak) {
    this.track = track;
    this.map = map;
    this.mode = mode; // 'story' | 'free' | 'three' | 'arches' (the story run without houses: 60 levels)
    this.spine = mode === 'story' || mode === 'arches';
    this.seed = track.seed;
    this.segments = new Map();
    this.houses = [];
    this.radio = []; // {s, key}
    this.genUpTo = -1;
    this.finishS = this.spine ? map.length : undefined;
    this.fixed = [];
    if (this.spine) this._story();
    if (mode === 'arches') this._dropHouses();
    this._mapItems();
    this.archPlan = planArches(this); // arches (levels) over the run; obstacles near them follow src/game/Levels.js
  }

  _text(key) { return tr8(key); }

  /** forest density at s on one side (0 above the tree line) */
  treesAt(s, side = 0) {
    const z = this.map.trees && this.map.trees.zones;
    if (!z) return this.map.trees ? this.map.trees.density ?? 1 : 1;
    return side < 0 ? zoneAt(z, s, 1) : side > 0 ? zoneAt(z, s, 2) : Math.max(zoneAt(z, s, 1), zoneAt(z, s, 2));
  }

  /** what stands on this map in every mode: set pieces, fork signs, the natural jump line */
  _mapItems() {
    const F = (o) => this.fixed.push(o);
    const t = this.track;
    for (const it of this.map.sets || []) F(this._placeSet({ type: 'set', ...it }));
    // direction signs on the nose of each fork island: the rider picks a lane
    for (const f of t.forks) {
      const s = f.s0 + 10;
      const u = t.islandU(f, f.s0 + 40);
      const kL = f.side < 0 ? f.key : 'sign_fork_aziada', kR = f.side < 0 ? 'sign_fork_aziada' : f.key;
      // board width as models.createSign sizes it (x2.3 for the big signs), so the pair never overlaps
      const bw = (k) => 2.3 * Math.min(3.4, Math.max(1.4, 0.95 + Math.max(...this._text(k).split('\n').map((l) => [...l].length)) * 0.13));
      F({ type: 'sign', s, u: u - bw(kL) / 2 - 0.5, key: kL, arrow: 'left', big: true, face: 0 });
      F({ type: 'sign', s, u: u + bw(kR) / 2 + 0.5, key: kR, arrow: 'right', big: true, face: 0 });
    }
    // tangerines along the flight over the gully: shows where the cornice sends you
    const J = this.map.jumpArc;
    if (J) {
      const y0 = t.baseY(J.s - 0.5);
      for (let i = 0; i < J.n; i++) {
        const ds = 5 + i * 2.6, tt = ds / J.v;
        const yPath = y0 + 0.06 * ds - 7.75 * tt * tt + 0.9;
        const lift = Math.max(0.6, yPath - t.baseY(J.s + ds) - 0.9);
        F({ type: 'tangerine', s: J.s + ds, u: 0, lift, air: true });
      }
    }
  }

  _story() {
    const t = this.track;
    const L = this.map.length, k = L / STORY.finishS; // the spine is authored for 5 km and scaled per map
    const SP = this.map.story; // a map can place its own spine (real-place layouts)
    STORY.houses.forEach((h, i) => {
      const own = SP && SP.houses[i];
      this._addHouse({ ...h, s: own ? own[0] : Math.round(h.s * k), side: own ? own[1] : h.side });
    });
    const R = (SP && SP.radio) || {};
    this.radio.push({ s: 2, key: 'radio_start' });
    this.radio.push({ s: R.puppy ?? Math.round(1500 * k), key: 'radio_puppy' });
    this.radio.push({ s: R.carrot ?? Math.round(2950 * k), key: 'radio_carrot' });
    this.radio.push({ s: R.finish ?? Math.round(4600 * k), key: 'radio_finish_' + this.map.id });
    const F = (o) => this.fixed.push(o);
    // start
    F({ type: 'gate', s: 24, key: 'gate_start' });
    F({ type: 'npc', s: 30, u: 8, npc: 'akshakar', face: -1 });
    // tutorial
    F({ type: 'sign', s: 34, u: -9, key: 'tut_steer' });
    F({ type: 'sign', s: 96, u: 9, key: 'tut_tangerine' });
    for (let i = 0; i < 16; i++) F({ type: 'tangerine', s: 120 + i * 7, u: Math.sin(i * 0.45) * 7 });
    F({ type: 'sign', s: 238, u: -9, key: 'tut_jump' });
    F({ type: 'kicker', s: 282, u: 0, w: 7, L: 6.5, H: 1.5 });
    this._arc(F, 282 + 6.5, 0, 9);
    F({ type: 'sign', s: 372, u: 10, key: 'tut_tricks' });
    F({ type: 'kicker', s: 430, u: -2, w: 8, L: 8, H: 2.6 });
    this._arc(F, 438, -2, 12);
    F({ type: 'sign', s: 540, u: 11, key: 'tut_house', arrow: 'right' });
    F({ type: 'ring', s: 760, u: 0 });
    // checkpoint arches named after the real runs of this place
    for (const [cs, key] of this.map.checkpoints) F({ type: 'gate', s: cs, key, cp: true });
    for (const [ss, u, key] of this.map.signs || []) F({ type: 'sign', s: ss, u, key });
    // quest items
    F({ type: 'quest', item: 'puppy', s: SP ? SP.puppy[0] : Math.round(2120 * k), u: SP ? SP.puppy[1] : 7 });
    F({ type: 'quest', item: 'carrot', s: SP ? SP.carrot[0] : Math.round(3010 * k), u: SP ? SP.carrot[1] : -5 });
    // finish
    F({ type: 'gate', s: L - 20, key: 'gate_finish_' + this.map.id });
    F({ type: 'medeu', s: L + 45, kind: this.map.finish });
  }

  /** where a set piece stands: beyond the piste edge, facing the piste and the oncoming rider, on a flat pad */
  _placeSet(it) {
    const t = this.track;
    const P = SET_PLACE[it.kind] || { off: 12, pad: 8, tilt: 0.5 };
    const w = t.halfWidthBase(it.s);
    it.u = it.side * (w + P.off);
    it.x = t.cx(it.s) + it.u;
    const edgeX = t.cx(it.s) + it.side * (w + 2);
    it.y = P.pad ? t.terrainY(edgeX, it.s) + 0.15 : t.terrainY(it.x, it.s);
    it.rot = it.side < 0 ? Math.PI / 2 - P.tilt : -(Math.PI / 2 - P.tilt);
    if (P.pad) t.addPad({ x: it.x, s: it.s, r: P.pad, y: it.y });
    return it;
  }

  _arc(F, sLip, u, n) {
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      F({ type: 'tangerine', s: sLip + 3 + i * 2.6, u, lift: 1.2 + Math.sin(k * Math.PI) * 4.2, air: true });
    }
  }

  _addHouse(h) {
    const t = this.track;
    h.extra = 26; h.sigma = 24;
    t.addPocket({ s: h.s, side: h.side, extra: h.extra, sigma: h.sigma });
    this.houses.push(h);
    h.resolved = false;
    this.resolveHouse(h);
    t.addPad({ x: h.x, s: h.s, r: 7.5, y: h.y });
    h.y = t.terrainY(h.x, h.s);
    h.door.y = t.terrainY(h.door.x, -h.door.z);
  }

  /** world position of a house + its door, resolved after pockets are registered */
  resolveHouse(h) {
    if (h.resolved) return h;
    const t = this.track;
    const [wl, wr, w0] = t.halfWidths(h.s);
    const edge = h.side > 0 ? wr : wl;
    const u = h.side * (w0 + (edge - w0) * 0.72);
    h.u = u;
    h.x = t.cx(h.s) + u;
    h.y = t.terrainY(h.x, h.s);
    // house faces the trail: front (+Z local) points back up the slope & toward centre
    h.rot = Math.atan2(-h.side * 1.0, 0.55); // door looks up-slope and inward
    const fx = Math.sin(h.rot), fz = Math.cos(h.rot);
    h.door = { x: h.x + fx * 4.2, z: -h.s + fz * 4.2 };
    h.door.y = t.terrainY(h.door.x, -h.door.z);
    h.resolved = true;
    return h;
  }

  /** endless: houses every ~650-800 m */
  _ensureHouses(s) {
    if (this.spine) return;
    if (!this._nextHouseS) { this._nextHouseS = 520; this._hi = 0; }
    while (this._nextHouseS < s + 900) {
      for (const [a, b] of this.map.noHouse || []) if (this._nextHouseS > a - 40 && this._nextHouseS < b + 40) this._nextHouseS = b + 40;
      const rnd = mulberry32(this.seed * 977 + this._hi * 31);
      const base = ENDLESS_HOUSES[this._hi % ENDLESS_HOUSES.length];
      const side = rnd() < 0.5 ? -1 : 1;
      this._addHouse({ ...base, id: base.id + '_' + this._hi, npcId: base.id, s: this._nextHouseS, side, roof: base.roof || (rnd() < 0.5 ? 'red' : 'green') });
      this._hi++;
      this._nextHouseS += 650 + Math.floor(rnd() * 180);
    }
  }

  nearHouse(s, pad = 55) {
    for (const h of this.houses) if (Math.abs(h.s - s) < pad) return h;
    return null;
  }

  /** Items of segment i (cached). Called ahead of the terrain. */
  segment(i) {
    if (this.segments.has(i)) return this.segments.get(i);
    const s0 = i * SEG, s1 = s0 + SEG;
    this._ensureHouses(s1 + 400);
    const items = [];
    const t = this.track;
    // fixed story items
    if (this.fixed) for (const f of this.fixed) if (f.s >= s0 && f.s < s1) items.push({ ...f });
    // house signs + lantern paths
    for (const h of this.houses) {
      if (h.s - 70 >= s0 && h.s - 70 < s1) items.push({ type: 'sign', s: h.s - 70, u: h.side * (t.halfWidthBase(h.s - 70) - 1), key: 'house_' + (h.npcId || h.id), arrow: h.side > 0 ? 'right' : 'left', house: h });
      if (h.s >= s0 && h.s < s1) items.push({ type: 'house', s: h.s, house: h });
    }
    const story = this.spine;
    const tutorialEnd = story ? 620 : 140;
    const finishS = story ? this.map.length : Infinity;
    if (s0 >= tutorialEnd && s1 < finishS - 60) this._procedural(i, s0, items);
    this.segments.set(i, items);
    return items;
  }

  difficulty(s) {
    const A = this.archAt(s);
    if (A) return A.p.d;
    if (this.mode === 'story') return clamp((s - 600) / 4000, 0, 1);
    return clamp(s / 6000, 0, 1);
  }

  _procedural(i, s0, items) {
    const rnd = mulberry32(this.seed * 7919 + i * 104729);
    const t = this.track;
    const d = this.difficulty(s0);
    const R = (a, b) => a + (b - a) * rnd();
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    const W = (s) => t.halfWidthBase(s) - 3;
    const houseNear = (s) => this.nearHouse(s, 48);
    const forked = (s) => t.forks.some((f) => t.islandHW(f, s) > 0.3);
    // nothing lands on a fork island, and the set pieces / the gully keep their space
    const add = (o) => {
      if (o.solid && houseNear(o.s)) return false;
      if (o.u !== undefined && t.forks.length && t.onIsland(o.u, o.s, o.type === 'tangerine' ? 1.5 : 3)) return false;
      if (o.type !== 'tangerine' && inRanges(this.map.noFeature, o.s, 6)) return false;
      if (o.type !== 'tangerine' && this.archBlocks(o)) return false;
      items.push(o);
      return true;
    };
    const treeOK = (s) => this.treesAt(s) > 0.05;

    // 1) always a tangerine line somewhere in the segment
    {
      const sA = s0 + R(5, 40), n = Math.round((8 + Math.floor(R(0, 7))) * (this.archAt(s0 + 50)?.p.tang ?? 1));
      const amp = R(2, 8), ph = R(0, 6), off = R(-5, 5);
      for (let k = 0; k < n; k++) add({ type: 'tangerine', s: sA + k * 6, u: off + Math.sin(ph + k * 0.5) * amp });
    }
    // 2) a feature, weighted by difficulty
    const features = ['kicker', 'kicker', 'island', 'ring', 'slalom', 'snowmen', 'rocks', 'piles'];
    if (d > 0.15) features.push('ratrak', 'skiers', 'island');
    if (d > 0.45 && !forked(s0) && !forked(s0 + SEG)) features.push('ratrak', 'rocks', 'kicker', 'fenceGap');
    const nFeat = 1 + (rnd() < 0.35 + d * 0.5 ? 1 : 0);
    const used = new Set();
    for (let f = 0; f < nFeat; f++) {
      let kind = pick(features);
      if (used.has(kind)) kind = pick(features);
      used.add(kind);
      const s = s0 + (f === 0 ? R(45, 70) : R(75, 95));
      if (houseNear(s) && kind !== 'kicker') continue;
      const w = W(s);
      switch (kind) {
        case 'kicker': {
          const u = R(-w * 0.45, w * 0.45), H = R(1.7, 2.4 + d * 0.9), L = R(6, 8.5);
          if (houseNear(s)) break;
          // the airborne arc only exists over a kicker that was actually placed
          if (add({ type: 'kicker', s, u, w: R(5.5, 8), L, H })) {
            for (let k = 0; k < 9; k++) add({ type: 'tangerine', s: s + L + 3 + k * 2.7, u, lift: 1.2 + Math.sin(k / 8 * Math.PI) * (2.2 + H * 1.1), air: true });
          }
          break;
        }
        case 'island': {
          const u = R(-w * 0.3, w * 0.3), n = 2 + Math.floor(R(0, 2 + d * 2));
          // above the tree line the islands are rock outcrops
          for (let k = 0; k < n; k++) add(treeOK(s) ? { type: 'tree', s: s + R(-5, 5), u: u + R(-3, 3), h: R(6, 10), solid: true } : { type: 'rock', s: s + R(-5, 5), u: u + R(-3, 3), size: R(1.1, 1.9), solid: true });
          for (let k = 0; k < 6; k++) add({ type: 'tangerine', s: s - 8 + k * 3.5, u: u + (u > 0 ? -6 : 6) });
          break;
        }
        case 'ring': {
          const u = R(-w * 0.5, w * 0.5);
          add({ type: 'ring', s, u });
          for (let k = 0; k < 5; k++) add({ type: 'tangerine', s: s - 12 + k * 3, u, lift: 1.4 });
          break;
        }
        case 'slalom': {
          let side = rnd() < 0.5 ? -1 : 1;
          for (let k = 0; k < 4; k++) { add({ type: 'gatepair', s: s - 20 + k * 13, u: side * R(3, 7), color: k % 2 ? 'blue' : 'red' }); side *= -1; }
          break;
        }
        case 'snowmen':
          for (let k = 0; k < 2 + Math.floor(d * 2); k++) add({ type: 'snowman', s: s + R(-12, 12), u: R(-w * 0.8, w * 0.8), soft: true });
          break;
        case 'piles':
          for (let k = 0; k < 4; k++) add({ type: 'pile', s: s + R(-15, 15), u: R(-w * 0.8, w * 0.8), soft: true });
          break;
        case 'rocks':
          for (let k = 0; k < 2 + Math.floor(d * 2); k++) add({ type: 'rock', s: s + R(-10, 10), u: (rnd() < 0.5 ? -1 : 1) * R(w * 0.3, w * 0.95), size: R(0.8, 1.6), solid: true });
          break;
        case 'ratrak':
          add({ type: 'ratrak', s, u: R(-w * 0.5, w * 0.5), speed: R(2.5, 4.5), solid: true });
          break;
        case 'skiers':
          for (let k = 0; k < 1 + Math.floor(R(0, 2)); k++) add({ type: 'skier', s: s + k * 9, u: R(-w * 0.6, w * 0.6), speed: R(7, 11), soft: true });
          break;
        case 'fenceGap': {
          const gap = R(-w * 0.4, w * 0.4);
          add({ type: 'fence', s, u0: -w - 2, u1: gap - 3.5, solid: true });
          add({ type: 'fence', s, u0: gap + 3.5, u1: w + 2, solid: true });
          for (let k = 0; k < 4; k++) add({ type: 'tangerine', s: s - 6 + k * 3, u: gap });
          break;
        }
      }
    }
    // 3) lone trees near the edges for flow
    const nt = Math.floor(R(1, 3 + d * 3));
    for (let k = 0; k < nt; k++) {
      const s = s0 + R(0, 100);
      const w = W(s);
      const u = (rnd() < 0.5 ? -1 : 1) * R(w * 0.75, w + 2);
      if (treeOK(s)) add({ type: 'tree', s, u, h: R(7, 12), solid: true });
      else add({ type: 'rock', s, u, size: R(0.9, 1.7), solid: true });
    }
    this._archItems(s0, add, R, treeOK);
  }

  // ---------------------------------------------------------------- arches (levels)
  /** the story run without houses: «60 арок» keeps the spine, the jumps and the finish */
  _dropHouses() {
    this.houses.length = 0;
    this.track.pockets.length = 0;
    this.radio.length = 0;
    this.fixed = this.fixed.filter((f) => f.type !== 'quest' && f.key !== 'tut_house');
  }

  /** the arch level whose stretch holds s (from the previous arch up to this one) */
  archAt(s) {
    const P = this.archPlan;
    if (!P) return null;
    for (const L of P.levels) if (s <= L.s + 4) return L;
    return null;
  }

  /** keep every arch line clear: nothing solid in the corridor, no kicker flight into an arch, levels 1–10 can't be failed */
  archBlocks(o) {
    const P = this.archPlan;
    if (!P || !(o.solid || o.type === 'kicker' || o.type === 'fence')) return false;
    const A = this.archAt(o.s);
    if (A && A.p.safe && o.solid && Math.abs(o.u ?? 0) < this.track.halfWidthBase(o.s) * 0.8) return true;
    for (const L of P.levels) {
      const ds = o.s - L.s;
      if (ds < -130 || ds > 60) continue;
      if (o.type === 'kicker' && ds > -75 && ds < 4) return true; // land before the arch, not in it
      if (o.type === 'fence' && ds > -40 && ds < 60) return true; // a fence gap right after an arch would force a choice
      for (const g of L.gates) {
        const du = Math.abs((o.u ?? 0) - g.u);
        if (o.type === 'ratrak' && ds > -130 && ds < 20 && du < g.w / 2 + 4) return true;
        if (ds > -42 && ds < 8 && du < g.w / 2 + 2.4) return true;
      }
    }
    return false;
  }

  /** what stands around the arches of this segment: flanking obstacles by the table, a tangerine guide on the first levels */
  _archItems(s0, add, R, treeOK) {
    const P = this.archPlan;
    if (!P) return;
    for (const L of P.levels) {
      if (L.s < s0 || L.s >= s0 + SEG) continue;
      const g = L.gates[0], p = L.p;
      for (let k = 0; k < p.trail; k++) add({ type: 'tangerine', s: L.s - 6 * (p.trail - 1 - k) + 4, u: g.u });
      const n = Math.round(p.d * 5);
      for (let k = 0; k < n; k++) {
        const side = k % 2 ? 1 : -1, s = L.s - R(12, 40), u = g.u + side * (g.w / 2 + 2.6 + R(0, 4 + p.d * 3));
        if (p.safe || R(0, 1) > p.d) add({ type: R(0, 1) < 0.5 ? 'snowman' : 'pile', s, u, soft: true });
        else if (treeOK(s)) add({ type: 'tree', s, u, h: R(6, 9), solid: true });
        else add({ type: 'rock', s, u, size: R(0.8, 1.3), solid: true });
      }
    }
  }
}
