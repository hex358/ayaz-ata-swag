// Side quests: small stories along the run. A quest giver (or Ақшақар on the radio)
// sets it up, a glowing circle on the snow starts it, the world shows the goal,
// a twist adds pressure, a payoff plays on screen and a reward is paid: points,
// a boost, an unlock flag, an opened express line. One errand runs at a time
// besides the gifts; the treasure hunt (golden tangerines / coal / legend stones)
// runs all the way down and lights an arch before the finish.
import * as THREE from 'three';
import { PAL, mat, glow } from '../world/palette.js';
import * as M from '../world/models.js';
import { createNPC } from '../world/characters.js';
import { inRanges } from '../world/maps.js';
import { t } from '../ui/i18n.js';
import { Props } from './questProps.js';

const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _w = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const fmtT = (s) => `${Math.floor(s / 60)}:${String(Math.max(0, Math.floor(s % 60))).padStart(2, '0')}`;
const fill = (str, o) => str.replace(/\{(\w+)\}/g, (m, k) => (o[k] !== undefined ? o[k] : m));

export const UNLOCKS_KEY = 'aa_unlocks';
/** cosmetic unlock flags for a later item (skins, trails, album) */
export function unlock(flag) {
  try {
    const u = JSON.parse(localStorage.getItem(UNLOCKS_KEY) || '{}');
    if (!u[flag]) { u[flag] = true; localStorage.setItem(UNLOCKS_KEY, JSON.stringify(u)); }
  } catch { /* storage off: no unlocks */ }
}

// ---------------------------------------------------------------- story plans
// Quest data per map, hand-placed along the story spine (docs/FEATURES.md §B). Every quest
// belongs to a resident of the map: Apa (house 1), Erzhan (yurt 2), Serik the miner (house 3),
// Aigerim and her sister Zhanar (house 4), coach Nurlan (yurt 5). The run length is not in here:
// a run profile (QUEST_RUNS below) picks what fits the run.
const STORY = {
  shymbulak(m) {
    const K = { s: 5180, u: 0, w: 8, L: 8, H: 2.8 }; // coach Nurlan's kicker below his yurt (5050)
    return [
      { kind: 'hunt', variant: 'golden', hookS: 170, gateS: 5620, items: [
        { s: 455, u: -2, lift: 6.4 },              // high over the big tutorial kicker
        { s: 1180, u: m.edge(1180, 1, 5) },        // far rim of the Talgar bowl
        m.besideIsland(2180, 1, 2.2),               // tucked against the «Труба» island
        { s: 3900, u: m.edge(3900, -1, 2.5) },     // edge of the gondola road
        m.overKicker(K, 0.5),                       // high over the kids' kicker
      ] },
      // Apa (house 1) wants pictures of the mountains for her grandchildren
      { kind: 'photo', giver: { s: 705, u: 16 }, views: [[850, -24], [1060, 22], [1275, -20]] },
      // Erzhan (yurt 2): the wind blew out his grandfather's lanterns along the Aziada
      { kind: 'lanterns', hookS: 1700, who: 'npc_erzhan', npc: 'boy', hook: 'q_lanterns_hook', items: m.zigzag(1850, 130, 8) },
      // Serik the miner (house 3) brewed tea for Bolat at the gondola; the express arrows lead into the race
      { kind: 'tea', giver: { s: 3188, side: 1 }, taker: { s: 3448, side: -1 }, chain: 'race' },
      // Zhanar, Aigerim's sister: «race me home» (house 4)
      { kind: 'race', s0: 3512, u: m.expressU(3512, -1), side: -1, s1: 4128, ownGate: true, hook: 'home', cut: [3820, 3960, 1] },
      // coach Nurlan's students at his kicker (yurt 5)
      { kind: 'kids', marker: 5120, kicker: K, kidsS: 5228, kidsSide: -1, trick: 'back' },
    ];
  },
  burabay(m) {
    const K = { s: 3420, u: 0, w: 7, L: 7.5, H: 2.4 };
    return [
      { kind: 'hunt', variant: 'stones', hookS: 2960, gateS: 4060, kickers: [K], items: [
        { s: 3010, u: m.edge(3010, -1, 2.5) },
        m.overKicker(K, 0.3),
        { s: 3900, u: m.edge(3900, 1, 2.5) },
      ] },
      { kind: 'photo', giver: { s: 590, u: m.edge(590, 1, 5) }, views: [[705, m.edge(705, -1, 4)], [860, m.edge(860, 1, 4)], [1025, m.edge(1025, -1, 4)]] },
      { kind: 'lanterns', hookS: 1180, who: 'npc_erzhan', npc: 'boy', hook: 'q_lanterns_hook', items: m.zigzag(1240, 68, 8) },
      { kind: 'tea', giver: { s: 2118, side: 1 }, taker: { s: 2828, side: -1 } },
      // from Aigerim's house (2873) to coach Nurlan's yurt (3570)
      { kind: 'race', s0: 2908, u: 0, side: -1, s1: 3535, ownGate: true, hook: 'coach', cut: [3150, 3250, 1] },
      { kind: 'slalom', s0: 3612, side: 1, first: 3647 },
    ];
  },
  karaganda(m) {
    const K = { s: 1135, u: 0, w: 8, L: 8, H: 2.6 }; // the kicker below Erzhan's yurt (994)
    return [
      { kind: 'hunt', variant: 'coal', hookS: 180, gateS: 3460, items: [
        { s: 700, u: m.edge(700, -1, 2.2) }, { s: 1620, u: m.edge(1620, 1, 2.2) }, { s: 2960, u: m.edge(2960, -1, 2.2) },
      ] },
      { kind: 'photo', giver: { s: 505, u: m.edge(505, 1, 5) }, views: [[575, m.edge(575, -1, 4)], [735, m.edge(735, 1, 4)], [880, m.edge(880, -1, 4)]] },
      // Erzhan and Aigerim bet at the kicker below his yurt
      { kind: 'kids', marker: 1085, kicker: K, kidsS: 1196, kidsSide: 1, trick: 'spin360' },
      // Serik the miner: light the miners' lamps on the road to his house (1786), then take his tea to Erlan
      { kind: 'lanterns', hookS: 1215, who: 'npc_miner', npc: 'miner', hook: 'q_lanterns_hook_miner', items: m.zigzag(1275, 60, 8) },
      { kind: 'tea', giver: { s: 1818, side: 1 }, taker: { s: 2420, side: -1 } },
      { kind: 'slalom', s0: 3095, side: 1, first: 3130 },  // coach Nurlan's yurt (3060)
    ];
  },
};
const HUNT_OF = { shymbulak: 'golden', burabay: 'stones', karaganda: 'coal' };
const FREE_KINDS = ['photo', 'lanterns', 'race', 'kids', 'slalom', 'tea'];

/**
 * Run profiles: which part of a map's quest data a run gets. The long night has all of it;
 * a run of three minutes or less gets at most two quick quests that lie on its line, no hunt.
 */
export const QUEST_RUNS = {
  long: { max: Infinity, hunt: true },
  short: { max: 2, hunt: false, kinds: ['photo', 'lanterns', 'kids', 'slalom'] },
};
/** this run's profile: ?quests=short|long, else by the time budget (180 s or less = short) */
export function questRunOf(game) {
  const q = new URLSearchParams(location.search).get('quests');
  if (QUEST_RUNS[q]) return q;
  if (game.mode === 'three') return 'short';
  if (game.mode === 'story' && game.storyTime <= 180) return 'short';
  return 'long';
}
/** where a quest's stretch ends (to see whether it fits on a run's line) */
function planEnd(d) {
  switch (d.kind) {
    case 'photo': return d.views[d.views.length - 1][0];
    case 'lanterns': return d.items[d.items.length - 1].s;
    case 'kids': return d.kidsS;
    case 'slalom': return d.first + 7 * 28;
    case 'tea': return d.taker.s;
    case 'race': return d.s1;
    default: return Math.max(...(d.items || []).map((i) => i.s), d.gateS || 0);
  }
}

// ---------------------------------------------------------------- base
class Quest {
  constructor(m, d) {
    this.m = m; this.d = d;
    this.kind = d.kind; this.key = d.kind; this.icon = d.kind;
    this.state = 'idle'; // idle | offered | active | done | failed | missed
    this.errand = true;
    this.root = null; this.npcs = [];
    this.marker = null; this.beacon = null;
    this.sMin = 0; this.sMax = 0;
    this.markerS = 0; this.markerU = 0;
  }
  get markerX() { return this.m.tr.cx(this.markerS) + this.markerU; }
  prepare() {}
  build() {}
  onTeardown() {}
  _ensure(s) {
    const near = s > this.sMin - 520 && s < this.sMax + 160;
    if (near && !this.root) { this.root = new THREE.Group(); this.m.root.add(this.root); this.build(); }
    else if (!near && this.root) this.teardown();
  }
  teardown() {
    this.onTeardown();
    this.m.root.remove(this.root);
    this.root = null; this.npcs.length = 0; this.marker = null; this.beacon = null;
  }
  /** put an object on the slope at (s, u); align = lie on the snow */
  put(o, s, u, lift = 0, { align = false, yaw = null, parent = null } = {}) {
    const tr = this.m.tr;
    const x = tr.cx(s) + u;
    o.position.set(x, tr.terrainY(x, s) + lift, -s);
    if (align) { tr.normal(x, s, _n); o.quaternion.setFromUnitVectors(_up, _n); if (yaw !== null) o.rotateY(yaw); }
    else if (yaw !== null) o.rotation.y = yaw;
    o.traverse((c) => { if (c.isMesh) c.castShadow = false; });
    (parent || this.root).add(o);
    return o;
  }
  /** a character standing at the edge, looking uphill and a little inward */
  npc(kind, s, u, extraYaw = 0) {
    const n = createNPC(kind);
    const side = Math.sign(u) || 1;
    this.put(n.group, s, u, 0, { yaw: Math.PI - this.m.yaw(s) - side * 0.5 + extraYaw });
    const e = { n, s, group: n.group, happy: false, talk: false, happyT: 0 };
    this.npcs.push(e);
    return e;
  }
  addMarker(s = this.markerS, u = this.markerU) { this.marker = this.put(this.m.P.marker(), s, u, 0.05, { align: true }); return this.marker; }
  addBeacon(parent, h = 2.6) { const b = this.m.P.beacon(); b.position.y = h; b.userData.h = h; parent.add(b); this.beacon = b; return b; }
  tag(parent, text, h = 2.25) { const s = this.m.P.nameTag(text); s.position.y = h; parent.add(s); return s; }
  /** offer when close, accept by riding into the circle, missed when ridden past */
  flow(P, hookS = this.markerS - 115) {
    const m = this.m;
    if (this.state === 'idle' && P.s > hookS && P.s < this.markerS + 4 && !m.active) { this.state = 'offered'; this.hook(); }
    if (this.state !== 'idle' && this.state !== 'offered') return;
    if (!m.active && P.state !== 'crash') {
      const dx = P.pos.x - this.markerX, ds = P.s - this.markerS;
      if (dx * dx + ds * ds < 4.6 * 4.6) { this.accept(P); return; }
    }
    if (P.s > this.markerS + 28) this.state = 'missed';
  }
  hook() {}
  accept() {
    this.state = 'active'; this.m.active = this;
    if (this.marker) this.marker.visible = false;
    if (this.beacon) this.beacon.visible = false;
    this.m.sfx('questItem');
  }
  _end(ok) { this.state = ok ? 'done' : 'failed'; this.m.finish(this); }
  animate(dt, P) {
    const tm = this.m.time;
    if (this.marker && this.marker.visible) this.marker.userData.ring.scale.setScalar(1 + Math.sin(tm * 4) * 0.07);
    if (this.beacon && this.beacon.visible) { this.beacon.position.y = this.beacon.userData.h + Math.sin(tm * 2.6) * 0.14; this.beacon.rotation.y = tm * 1.6; }
    for (const e of this.npcs) {
      if (e.happyT > 0 && (e.happyT -= dt) <= 0) { e.happy = false; e.talk = false; }
      if (Math.abs(e.s - P.s) < 170) e.n.update(dt, { t: tm, happy: e.happy, talking: e.talk, running: false });
    }
  }
  chip() { return null; }
  line() { return this.state === 'missed' || this.state === 'idle' || this.state === 'offered' ? t('q_missed') : t(`q_${this.key}_line_${this.state === 'done' ? 'done' : 'fail'}`); }
}

// ---------------------------------------------------------------- treasure hunt
class Hunt extends Quest {
  constructor(m, d) {
    super(m, d);
    this.errand = false; this.key = d.variant; this.icon = d.variant;
    this.items = d.items.map((it) => ({ s: it.s, u: it.u, lift: it.lift || 0, got: false, obj: null, pick: null, x: 0, y: 0, ph: Math.random() * 6 }));
    this.N = this.items.length; this.n = 0;
    this.color = { golden: PAL.giftGold, coal: PAL.fire, stones: PAL.akshakar }[d.variant];
    this.gate = d.gateS ? { s: d.gateS, lit: false, passed: false, obj: null, bulbs: [], halo: null, warned: false } : null;
    this.sMin = d.hookS;
    this.sMax = Math.max(...this.items.map((i) => i.s), this.gate ? this.gate.s : 0);
  }
  prepare() {
    for (const K of this.d.kickers || []) this.m.addKicker(K);
    // finds at the edge get a clear approach: no random tree or rock right beside them
    for (const it of this.items) if (it.lift < 2) this.m.level.reserve(it.s - 10, it.s + 10);
  }
  _ensure(s) {
    for (const it of this.items) {
      const near = !it.got && s > it.s - 480 && s < it.s + 50;
      if (near && !it.obj) this._buildItem(it);
      else if (!near && it.obj && !(this.key === 'coal' && it.got && s < it.s + 50)) { this.m.root.remove(it.obj); it.obj = null; }
    }
    const g = this.gate;
    if (g) {
      const near = s > g.s - 620 && s < g.s + 60;
      if (near && !g.obj) this._buildGate();
      else if (!near && g.obj) { this.m.root.remove(g.obj); g.obj = null; g.bulbs.length = 0; g.halo = null; }
    }
  }
  _buildItem(it) {
    const P = this.m.P, tr = this.m.tr;
    it.x = tr.cx(it.s) + it.u;
    const gy = tr.terrainY(it.x, it.s);
    if (this.key === 'coal') {
      const o = P.coalMound();
      o.rotation.y = Math.PI - this.m.yaw(it.s) + (it.u > 0 ? -0.8 : 0.8);
      const coal = o.userData.item; coal.position.set(0, 1.05, 0); o.add(coal);
      o.position.set(it.x, gy - 0.1, -it.s); this.m.root.add(o);
      it.obj = o; it.pick = coal; it.y = gy + 0.95;
    } else {
      const o = this.key === 'golden' ? P.goldenTangerine() : P.legendStone();
      it.y = gy + (this.key === 'golden' ? 1.0 : 1.15) + it.lift;
      o.position.set(it.x, it.y, -it.s); this.m.root.add(o);
      it.obj = o; it.pick = o;
    }
    it.obj.traverse((c) => { if (c.isMesh) c.castShadow = false; });
  }
  _buildGate() {
    const g = this.gate, tr = this.m.tr, P = this.m.P;
    const o = M.createGate(t('gate_' + this.key));
    const x = tr.cx(g.s);
    o.position.set(x, tr.terrainY(x, g.s), -g.s);
    o.rotation.y = -this.m.yaw(g.s);
    for (let i = 0; i < 9; i++) g.bulbs.push(P.bulb(o, -5.6 + i * 1.4, 6.52, 0.12));
    for (const sx of [-1, 1]) for (let k = 0; k < 5; k++) g.bulbs.push(P.bulb(o, sx * 6, 1.3 + k * 0.95, 0.42));
    g.halo = P.haloSprite(this.color, 7); g.halo.position.set(0, 6.6, 0.2); o.add(g.halo);
    o.traverse((c) => { if (c.isMesh) c.castShadow = false; });
    this.m.root.add(o);
    g.obj = o;
    this._light(g.lit);
  }
  _light(on) {
    const g = this.gate;
    g.lit = on;
    for (const b of g.bulbs) b.material = on ? glow(this.color, 2.8) : mat(PAL.pole);
    if (g.halo) g.halo.visible = on;
  }
  update(dt, P) {
    const m = this.m, tm = m.time;
    if (this.state === 'idle' && P.s >= this.d.hookS) { this.state = 'active'; m.say(null, t(`q_${this.key}_hook`), 1.3); }
    for (const it of this.items) {
      if (it.got || !it.obj) continue;
      const pick = it.pick;
      // idle motion
      if (this.key === 'coal') {
        const mar = it.obj.userData.marmot;
        const dPl = Math.hypot(P.pos.x - it.x, P.s - it.s);
        mar.position.y = dPl < 9 ? Math.max(-0.55, mar.position.y - dt * 3) : 0.05 + Math.max(0, Math.sin(tm * 1.4 + it.ph)) * 0.25;
        pick.rotation.y = tm * 1.5;
      } else {
        pick.rotation.y = tm * (this.key === 'golden' ? 2.4 : 0.8) + it.ph;
        if (!it.pulled) pick.position.y = it.y + Math.sin(tm * 2.6 + it.ph) * 0.18;
      }
      // magnet + pick-up (sphere around the rider's chest)
      pick.getWorldPosition(_v);
      const dx = _v.x - P.pos.x, dy = _v.y - (P.pos.y + 1), dz = _v.z - P.pos.z;
      const d = Math.hypot(dx, dy, dz);
      if (P.state === 'crash') continue;
      if (d < (it.lift > 2 ? 4.2 : 3.2)) {
        it.pulled = true;
        // pull toward the rider's chest in world space (the coal sits inside its rotated mound)
        const k = Math.min(1, dt * 10);
        _w.set(P.pos.x, P.pos.y + 1, P.pos.z);
        if (pick !== it.obj) pick.parent.worldToLocal(_w);
        pick.position.lerp(_w, k);
      }
      if (d < 1.7) this._collect(it, _v);
    }
    // the arch before the finish
    const g = this.gate;
    if (g && !g.passed && m.prevS < g.s && P.s >= g.s) {
      const gx = m.tr.cx(g.s);
      if (g.lit && Math.abs(P.pos.x - gx) < 6.4) {
        g.passed = true;
        P.boost(1.5);
        m.reward(1500, 0, null);
        m.fx.confetti(_v.set(gx, P.pos.y + 5, -g.s), 90);
        m.sfx('questDone'); m.sfx('boost');
        m.toast(t('q_gate_pass'), 'gold');
      } else if (!g.lit && !g.warned) { g.warned = true; m.toast(fill(t('q_gate_dark'), { n: this.n, N: this.N }), ''); }
    }
    if (g && g.halo && g.lit) g.halo.scale.setScalar(7 + Math.sin(tm * 3) * 0.8);
  }
  _collect(it, pos) {
    const m = this.m;
    it.got = true;
    this.n++;
    if (this.state === 'idle') this.state = 'active';
    m.fx.sparkle(pos, this.color, 28);
    m.sfx('questItem'); m.sfx('pickup', { chain: 3 + this.n });
    m.toast(fill(t(`q_${this.key}_got`), { n: this.n, N: this.N }), 'gold');
    m.reward(250, 0, null);
    if (this.key === 'coal') { it.pick.parent.remove(it.pick); const mar = it.obj.userData.marmot; mar.position.y = 0.4; }
    else { m.root.remove(it.obj); it.obj = null; }
    if (this.n >= this.N) {
      this.state = 'done';
      m.reward(1000, this.gate ? 0 : 1.2, { golden: 'skis_gold', coal: 'lamp_coal', stones: 'trail_legend' }[this.key]);
      m.say(this.key === 'coal' ? 'npc_miner' : null, t(`q_${this.key}_done`), this.key === 'coal' ? 0.75 : 1.3, this.key === 'coal' ? 'worker' : null);
      m.sfx('questDone');
      if (this.gate) { this.gate.lit = true; if (this.gate.obj) this._light(true); }
    }
  }
  chip() { return { icon: this.icon, text: `${this.n}/${this.N}`, st: this.state === 'done' ? 'done' : 'active' }; }
  line() {
    if (this.state === 'done') return t('q_hunt_line_done') + (this.gate && this.gate.passed ? ' ✓' : '');
    return fill(t('q_hunt_line_part'), { n: this.n, N: this.N });
  }
}

// ---------------------------------------------------------------- path of light
class Lanterns extends Quest {
  constructor(m, d) {
    super(m, d);
    this.icon = 'lanterns';
    this.items = d.items.map((it) => ({ s: it.s, u: it.u, x: m.tr.cx(it.s) + it.u, lit: false, obj: null, pool: null }));
    this.N = this.items.length; this.n = 0;
    this.markerS = this.items[0].s; this.markerU = this.items[0].u;
    this.sMin = d.hookS; this.sMax = this.items[this.N - 1].s + 20;
    this.blazeT = 0;
  }
  build() {
    const tr = this.m.tr;
    for (const it of this.items) {
      const right = it.u > this.m.laneMid(it.s);
      const o = this.put(this.m.P.lantern(), it.s, it.u, 0, { yaw: (right ? Math.PI : 0) - this.m.yaw(it.s) });
      o.userData.set(it.lit, this.state === 'done' ? 1.8 : 1);
      it.obj = o;
      const pool = this.m.world._lightPool(it.x, tr.terrainY(it.x, it.s), -it.s, 7, it.s);
      pool.visible = it.lit;
      this.root.add(pool);
      it.pool = pool;
    }
  }
  onTeardown() { for (const it of this.items) { it.obj = null; it.pool = null; } }
  update(dt, P) {
    const m = this.m;
    const open = this.state === 'idle' || this.state === 'offered';
    if (this.state === 'idle' && P.s > this.d.hookS && P.s < this.markerS && !m.active) { this.state = 'offered'; m.say(null, t('q_lanterns_hook'), 1.3); }
    if (open || this.state === 'active') {
      for (const it of this.items) {
        if (it.lit) continue;
        const dx = P.pos.x - it.x, ds = P.s - it.s;
        if (dx * dx + ds * ds < 7.5 * 7.5 && P.state !== 'crash') {
          if (this.state !== 'active') { if (m.active) continue; this.accept(P); }
          this._light(it);
        } else if (this.state === 'active' && ds > 14) { this._fail(); break; }
      }
      if ((this.state === 'idle' || this.state === 'offered') && P.s > this.markerS + 16) this.state = 'missed';
    }
    if (this.blazeT > 0) {
      this.blazeT = Math.max(0, this.blazeT - dt);
      // all at once: the lamps flare up, then settle bright; the light pools grow
      const k = 1.8 + Math.abs(Math.sin(this.blazeT * 7)) * 1.2 * (this.blazeT / 1.8);
      for (const it of this.items) { if (it.obj) it.obj.userData.set(true, k); if (it.pool) it.pool.scale.setScalar(7 + 6 * Math.min(1, (1.8 - this.blazeT) * 2)); }
    }
  }
  _lamp(it, out) { return it.obj ? it.obj.localToWorld(out.set(0.44, 1.86, 0)) : out.set(it.x, this.m.tr.terrainY(it.x, it.s) + 1.9, -it.s); }
  _light(it) {
    const m = this.m;
    it.lit = true; this.n++;
    if (it.obj) it.obj.userData.set(true, 1);
    if (it.pool) it.pool.visible = true;
    this._lamp(it, _v);
    m.fx.sparkle(_v, PAL.lantern, 18); m.fx.sparkle(_v, PAL.fire, 8);
    m.sfx('trickTick', { step: this.n });
    if (this.n >= this.N) this._done();
  }
  _done() {
    const m = this.m;
    this._end(true);
    this.blazeT = 1.8;
    for (const it of this.items) { this._lamp(it, _v); m.fx.sparkle(_v, PAL.windowGlow, 14); }
    m.sfx('questDone');
    m.toast(t('q_lanterns_done'), 'gold');
    m.say(null, t('q_lanterns_done_say'), 1.3);
    m.reward(800, 1, 'trail_lights');
  }
  _fail() {
    this._end(false);
    this.m.toast(t('q_lanterns_fail'), 'red');
    this.m.sfx('uiBack');
  }
  chip() { return { icon: this.icon, text: `${this.n}/${this.N}`, st: this.state }; }
}

// ---------------------------------------------------------------- photographer
class Photo extends Quest {
  constructor(m, d) {
    super(m, d);
    this.icon = 'photo';
    const tr = m.tr;
    this.views = d.views.map(([s, u], i) => ({ s, u, x: tr.cx(s) + u, cap: d.caps ? d.caps[i] : `view_${m.mapId}_${i + 1}`, shot: false, missed: false, obj: null }));
    this.N = this.views.length; this.n = 0;
    this.markerS = d.giver.s; this.markerU = d.giver.u - Math.sign(d.giver.u || 1) * 5;
    this.sMin = d.giver.s - 20; this.sMax = this.views[this.N - 1].s + 20;
  }
  build() {
    const a = this.npc('apa', this.d.giver.s, this.d.giver.u);
    this.apa = a;
    if (this.state === 'idle' || this.state === 'offered') { this.addBeacon(a.group, 2.25); this.addMarker(); }
    for (const v of this.views) {
      v.obj = this.put(this.m.P.tripod(), v.s, v.u, 0, { yaw: -this.m.yaw(v.s) + (v.u > 0 ? 0.35 : -0.35) });
      v.obj.userData.icon.visible = !v.shot && !v.missed;
    }
  }
  onTeardown() { for (const v of this.views) v.obj = null; }
  hook() { this.m.say('npc_apa', t('q_photo_hook'), 0.8, 'apa'); this.apa && (this.apa.talk = true, this.apa.happyT = 3); }
  accept(P) { super.accept(P); this.m.toast(t('q_photo_start'), 'ice'); }
  update(dt, P) {
    this.flow(P);
    const tm = this.m.time;
    if (this.state === 'active') {
      let zone = null;
      for (const v of this.views) {
        if (v.shot || v.missed) continue;
        const ds = P.s - v.s, dx = P.pos.x - v.x;
        if (Math.abs(ds) < 14 && Math.abs(dx) < 10) zone = v;
        else if (ds > 14) { v.missed = true; if (v.obj) v.obj.userData.icon.visible = false; }
      }
      if (zone) this.m.photoZone = zone;
      if (this.views.every((v) => v.shot || v.missed)) {
        if (this.n >= this.N) this._done(); else { this._end(false); this.m.toast(t('q_photo_fail'), 'red'); }
      }
    }
    for (const v of this.views) if (v.obj && v.obj.userData.icon.visible) {
      const on = this.state === 'active';
      v.obj.userData.icon.scale.setScalar(on ? 1.25 + Math.sin(tm * 5) * 0.15 : 0.9);
      v.obj.userData.icon.material.opacity = on ? 1 : 0.55;
    }
  }
  onShot(v) {
    v.shot = true; this.n++;
    if (v.obj) v.obj.userData.icon.visible = false;
    this.m.toast(fill(t('q_photo_got'), { n: this.n, N: this.N }), 'ice');
    this.m.reward(150, 0, null);
  }
  _done() {
    this._end(true);
    this.m.say('npc_apa', t('q_photo_done_say'), 0.8, 'apa');
    this.m.toast(t('q_photo_done'), 'gold');
    this.m.sfx('questDone');
    this.m.reward(600, 0.6, 'album');
  }
  chip() { return { icon: this.icon, text: `${this.n}/${this.N}`, st: this.state }; }
  line() {
    if (this.state === 'done') return t('q_photo_line_done');
    if (this.state === 'failed') return fill(t('q_photo_line_part'), { n: this.n, N: this.N });
    return super.line();
  }
}

// ---------------------------------------------------------------- the race
class Race extends Quest {
  constructor(m, d) {
    super(m, d);
    this.icon = 'race';
    this.markerS = d.s0; this.markerU = d.u ?? 0;
    this.sMin = d.s0 - 20; this.sMax = d.s1 + 60;
    this.r = { s: d.s0 + 6, u: this.markerU + d.side * 4.5, v: 0, x: 0, z: 0, moved: false };
    this.vRef = 18; this.cutSaid = false; this.hookS = d.s0 - 120;
  }
  build() {
    const z = this.npc('skier', this.r.s, this.r.u);
    this.rival = z;
    this.tag(z.group, t('who_zhanar'), 2.3);
    if (this.state === 'idle' || this.state === 'offered') { this.addBeacon(z.group, 2.95); this.addMarker(); }
    if (this.d.ownGate) {
      const tr = this.m.tr, s1 = this.d.s1;
      const g = M.createGate(t('race_finish'));
      this.put(g, s1, 0, 0, { yaw: -this.m.yaw(s1) });
    }
    if (this.r.moved) this._placeRival(0);
  }
  onTeardown() { this.rival = null; }
  hook() { this.m.say('who_zhanar', t('q_race_hook'), 1.25, 'rival'); if (this.rival) { this.rival.happy = true; this.rival.happyT = 2.5; } }
  accept(P) {
    super.accept(P);
    // she kicks off from a standstill a few metres ahead: visibly in front at the start
    this.r.s = Math.max(this.r.s, P.s + 12);
    this.r.v = Math.max(12, P.speed); this.vRef = Math.max(14, P.speed);
    this.r.moved = true;
    this.m.sfx('go');
    this.m.toast(t('q_race_start'), 'ice');
  }
  _placeRival(dt) {
    const z = this.rival; if (!z) return;
    const tr = this.m.tr, r = this.r;
    const x = tr.cx(r.s) + r.u, zz = -r.s;
    const dx = x - r.x, dz = zz - r.z;
    z.group.position.set(x, tr.ground(x, r.s), zz);
    if (dt > 0 && dx * dx + dz * dz > 1e-4) z.group.rotation.y = Math.atan2(-dx, -dz);
    else if (r.v === 0) z.group.rotation.y = Math.PI - this.m.yaw(r.s) - this.d.side * 0.6;
    r.x = x; r.z = zz; z.s = r.s;
  }
  update(dt, P) {
    this.flow(P, this.hookS);
    const m = this.m, r = this.r, d = this.d;
    if (this.state === 'active') {
      this.vRef += (P.speed - this.vRef) * Math.min(1, dt / 3);
      // a little slower than you on the open piste, quicker on her shortcut; she never drops far behind or runs away
      let target = clamp(this.vRef * 0.88, 12, 29);
      const lead = r.s - P.s;
      if (lead < -30) target *= 1.18; else if (lead > 30) target *= 0.82;
      const cut = d.cut;
      const inCut = cut && r.s > cut[0] && r.s < cut[1];
      if (inCut) {
        target *= 1.25;
        if (!this.cutSaid) { this.cutSaid = true; m.say('who_zhanar', t('q_race_cut_say'), 1.25, 'rival'); }
      }
      r.v += clamp(target - r.v, -6 * dt, 7 * dt);
      const hw = m.hw(r.s);
      const uT = inCut ? cut[2] * (hw + 4) : clamp(this.markerU * 0.5 + Math.sin(r.s * 0.018) * hw * 0.3, -hw + 3, hw - 3);
      r.u += (uT - r.u) * Math.min(1, dt * 1.1);
      r.s += r.v * dt;
      if (P.s >= d.s1) this._win();
      else if (r.s >= d.s1) this._lose();
    } else if (this.state === 'done' || this.state === 'failed') {
      if (r.s < d.s1 + 14 && r.v > 0) {
        r.v = Math.max(3, r.v - 7 * dt); r.s += r.v * dt;
        r.u += (d.side * (m.hw(r.s) - 4) - r.u) * Math.min(1, dt);
      } else if (r.v > 0) { r.v = 0; if (this.rival) { this.rival.happy = true; this.rival.happyT = 99; } }
    }
    if (r.moved) this._placeRival(dt);
  }
  _win() {
    const m = this.m, s1 = this.d.s1;
    this.final = Math.round(m.g.player.s - this.r.s);
    this._end(true);
    m.say('who_zhanar', t('q_race_win_say'), 1.25, 'rival');
    m.toast(t('q_race_win'), 'gold');
    m.sfx('questDone');
    m.fx.confetti(_v.set(m.tr.cx(s1), m.g.player.pos.y + 4.5, -s1), 80);
    m.reward(1200, 1, 'hat_racer');
  }
  _lose() {
    const m = this.m;
    this.final = Math.round(m.g.player.s - this.r.s);
    this._end(false);
    m.say('who_zhanar', t('q_race_lose_say'), 1.25, 'rival');
    m.toast(t('q_race_lose'), 'red');
    m.sfx('trickFail');
  }
  chip() {
    const lead = this.final ?? Math.round(this.m.g.player.s - this.r.s); // frozen at the line
    return { icon: this.icon, text: `${lead >= 0 ? '+' : '−'}${Math.abs(lead)} ${t('q_m')}`, st: this.state, urgent: this.state === 'active' && lead < 0 };
  }
}

// ---------------------------------------------------------------- slalom master
class Slalom extends Quest {
  constructor(m, d) {
    super(m, d);
    this.icon = 'slalom';
    const n = d.n || 8, step = d.step || 28;
    this.gates = [];
    let alt = -d.side;
    for (let i = 0; i < n; i++) {
      const s = d.first + i * step, u = alt * (2.2 + (2.0 * i) / (n - 1)); // the twist: the last gates swing wider
      this.gates.push({ s, u, x: m.tr.cx(s) + u, obj: null, flash: 0 });
      alt = -alt;
    }
    this.N = n; this.next = 0;
    this.markerS = d.s0; this.markerU = this.gates[0].u * 0.5;
    this.coachU = d.side * (m.hw(d.s0) - 3.5);
    this.sMin = d.s0 - 20; this.sMax = this.gates[n - 1].s + 20;
    this.par = (this.gates[n - 1].s - d.s0) / 20;
    this.medal = null; this.time = 0;
  }
  prepare() { this.m.level.reserve(this.d.s0 - 10, this.sMax - 5); }
  build() {
    const c = this.npc('skier', this.d.s0 - 4, this.coachU);
    this.coach = c;
    this.tag(c.group, t('npc_nurlan'), 2.3);
    if (this.state === 'idle' || this.state === 'offered') { this.addBeacon(c.group, 2.95); this.addMarker(); }
    this.gates.forEach((g, i) => { g.obj = this.put(this.m.P.slalomGate(i % 2 ? 'blue' : 'red'), g.s, g.u, 0, { yaw: -this.m.yaw(g.s) }); });
  }
  onTeardown() { for (const g of this.gates) g.obj = null; this.coach = null; }
  hook() { this.m.say('npc_nurlan', t('q_slalom_hook'), 0.95, 'coach'); }
  accept(P) { super.accept(P); this.t0 = this.m.time; this.m.sfx('go'); this.m.toast(t('q_slalom_start'), 'ice'); }
  update(dt, P) {
    this.flow(P);
    const m = this.m;
    if (this.state === 'active') {
      const g = this.gates[this.next];
      if (m.prevS < g.s && P.s >= g.s) {
        if (Math.abs(P.pos.x - g.x) < 2.75) {
          this.next++; g.flash = 0.45;
          m.sfx('trickTick', { step: this.next });
          m.fx.sparkle(_v.set(g.x, P.pos.y + 1.4, -g.s), PAL.garlandB, 14);
          if (this.next >= this.N) this._done();
        } else { this.missAt = `${this.next + 1}/${this.N} by ${(P.pos.x - g.x).toFixed(1)} m`; this._miss(); }
      }
    }
    for (const g of this.gates) if (g.obj && g.flash > 0) { g.flash = Math.max(0, g.flash - dt); g.obj.scale.set(1, 1 + Math.sin(g.flash * 14) * 0.18, 1); }
  }
  _done() {
    const m = this.m;
    this._end(true);
    this.time = m.time - this.t0;
    this.medal = this.time <= this.par ? 'gold' : this.time <= this.par * 1.2 ? 'silver' : 'bronze';
    m.g.ui.medal?.(this.medal, `${t('medal_' + this.medal)} · ${this.time.toFixed(1)} ${t('q_sec')}`);
    if (this.coach) { this.coach.happy = true; this.coach.happyT = 5; }
    m.say('npc_nurlan', t('q_slalom_done_say'), 0.95, 'coach');
    m.sfx('questDone');
    m.reward({ gold: 1200, silver: 900, bronze: 600 }[this.medal], 1, 'medal_slalom');
  }
  _miss() {
    this._end(false);
    this.m.say('npc_nurlan', t('q_slalom_miss_say'), 0.95, 'coach');
    this.m.toast(t('q_slalom_miss'), 'red');
    this.m.sfx('trickFail');
  }
  chip() { return { icon: this.icon, text: `${this.next}/${this.N}`, st: this.state }; }
  line() { return this.state === 'done' ? fill(t('q_slalom_line_done'), { medal: t('medal_' + this.medal), time: this.time.toFixed(1) }) : super.line(); }
}

// ---------------------------------------------------------------- the kids ask
class Kids extends Quest {
  constructor(m, d) {
    super(m, d);
    this.icon = 'kids';
    this.K = d.kicker;
    this.markerS = d.marker; this.markerU = d.kicker.u;
    this.kidsU = d.kidsSide * (m.hw(d.kidsS) - 6.5);
    this.sMin = d.marker - 20; this.sMax = d.kidsS + 40;
    this.hats = [];
  }
  prepare() { this.m.addKicker(this.K); this.m.level.reserve(this.d.marker - 10, this.d.kidsS + 12); }
  build() {
    const side = this.d.kidsSide;
    this.boy = this.npc('boy', this.d.kidsS, this.kidsU);
    this.girl = this.npc('girl', this.d.kidsS + 2.6, this.kidsU - side * 1.3);
    if (this.state === 'idle' || this.state === 'offered') { this.addBeacon(this.boy.group, 1.95); this.addMarker(); }
    this.hats = [];
  }
  onTeardown() { this.boy = this.girl = null; this.hats = []; }
  hook() { this.m.say('who_kids', t('q_kids_hook_' + this.d.trick), 1.6, 'kids'); }
  accept(P) { super.accept(P); this.seen = P.lastLanding; this.m.toast(t('q_kids_req_' + this.d.trick), 'ice'); }
  _match(L) {
    const tr = this.d.trick;
    if (!L || !L.ok) return false;
    if (tr === 'back') return L.flips >= 1 && L.flipDir < 0;
    if (tr === 'spin720') return L.spinDeg >= 720;
    return L.spinDeg >= 360;
  }
  update(dt, P) {
    this.flow(P);
    const K = this.K;
    if (this.state === 'active') {
      const L = P.lastLanding;
      if (L && L !== this.seen) {
        this.seen = L;
        if (P.s > K.s + K.L - 4) { if (this._match(L)) this._win(L); else this._lose(); }
      }
      if (this.state === 'active' && P.s > K.s + K.L + 85) this._lose();
    }
    for (const h of this.hats) {
      if (h.rest) continue;
      h.v.y -= 12 * dt;
      h.o.position.addScaledVector(h.v, dt);
      h.o.rotation.x += h.spin * dt; h.o.rotation.z += h.spin * 0.6 * dt;
      const gy = this.m.tr.terrainY(h.o.position.x, -h.o.position.z) + 0.05;
      if (h.o.position.y < gy && h.v.y < 0) { h.o.position.y = gy; h.rest = true; h.o.rotation.set(0, h.o.rotation.y, 0); }
    }
  }
  _win(L) {
    const m = this.m;
    this._end(true);
    for (const [k, col] of [[this.boy, PAL.giftRed], [this.girl, PAL.chapan]]) {
      if (!k) continue;
      k.happy = true; k.happyT = 7;
      if (!this.root) continue;
      const o = m.P.hat(col);
      o.scale.setScalar(1.8);
      k.group.getWorldPosition(_v);
      o.position.set(_v.x, _v.y + 1.35, _v.z);
      this.root.add(o);
      this.hats.push({ o, v: new THREE.Vector3((Math.random() - 0.5) * 2.4, 8.5 + Math.random() * 1.5, (Math.random() - 0.5) * 2.4), spin: 6 + Math.random() * 6, rest: false });
    }
    if (this.boy) { this.boy.group.getWorldPosition(_v); m.fx.confetti(_v.setY(_v.y + 2), 70); }
    m.say('who_kids', t('q_kids_win_say'), 1.6, 'kids');
    m.toast(t('q_kids_win'), 'gold');
    m.sfx('questDone');
    m.reward(1000 + (L.clean ? 300 : 0), 0.8, 'sticker_kids');
  }
  _lose() {
    this._end(false);
    this.m.say('who_kids', t('q_kids_lose_say'), 1.6, 'kids');
    this.m.toast(t('q_kids_lose'), 'red');
  }
  chip() { return { icon: this.icon, text: t({ back: 'trick_back', spin360: 'trick_spin360', spin720: 'trick_spin720' }[this.d.trick]), st: this.state }; }
}

// ---------------------------------------------------------------- hot tea
class Tea extends Quest {
  constructor(m, d) {
    super(m, d);
    this.icon = 'tea';
    const gs = d.giver.s, ts = d.taker.s;
    this.giverU = d.giver.side * (m.hw(gs) - 3.2);
    this.markerS = gs; this.markerU = this.giverU - d.giver.side * 4.6;
    this.takerU = d.taker.side * (m.hw(ts) - 3.2);
    // the hand-over circle lies just uphill of him: he is in view when he gets his tea
    this.dropS = ts - 16; this.dropU = this.takerU - d.taker.side * 4.4;
    this.limit = d.time || clamp(Math.round((ts - gs) / 14), 30, 60);
    this.left = this.limit;
    this.who = d.who || m.mapId;
    this.sMin = gs - 20; this.sMax = ts + 250;
    this.chev = [];
    for (let i = 0; i < 14; i++) { const s = ts + 24 + i * 16, u = m.expressU(s, d.taker.side); this.chev.push({ s, u, x: m.tr.cx(s) + u, obj: null, used: false, fade: 1 }); }
    this.steamT = 0; this.lastTick = 99; this.expressT = 0;
  }
  prepare() { const L = this.m.level; L.reserve(this.d.giver.s - 12, this.d.giver.s + 12); L.reserve(this.d.taker.s - 12, this.d.taker.s + 12); }
  build() {
    const P = this.m.P, side = this.d.giver.side, gs = this.d.giver.s, ts = this.d.taker.s;
    this.giver = this.npc('akshakar', gs, this.giverU);
    this.table = this.put(P.teaTable(), gs + 2.2, this.giverU + side * 0.4, 0, { yaw: -this.m.yaw(gs) });
    this.table.userData.thermos.visible = this.state === 'idle' || this.state === 'offered';
    if (this.state === 'idle' || this.state === 'offered') { this.addBeacon(this.giver.group, 2.55); this.addMarker(); }
    this.taker = this.npc('miner', ts, this.takerU);
    this.tag(this.taker.group, t('who_tea_short_' + this.who), 2.4);
    this.drop = this.put(P.marker(), this.dropS, this.dropU, 0.05, { align: true });
    this.drop.children[2].scale.set(1.3, 1, 1.3); // a taller light column: seen from far up the slope
    this.drop.visible = this.state === 'active';
    for (const c of this.chev) {
      c.obj = this.put(new THREE.Mesh(P.chevGeo, P.chevMat), c.s, c.u, 0.06, { align: true, yaw: -this.m.yaw(c.s) });
      c.obj.renderOrder = 3;
      c.obj.visible = this.state === 'done' && !c.used;
    }
  }
  onTeardown() { for (const c of this.chev) c.obj = null; this.giver = this.taker = this.table = this.drop = null; }
  hook() { this.m.say(null, fill(t('q_tea_hook'), { who: t('who_tea_hook_' + this.who) }), 1.3); }
  accept(P) {
    super.accept(P);
    if (this.table) this.table.userData.thermos.visible = false;
    if (this.drop) this.drop.visible = true;
    this.carry = this.m.P.thermos();
    this.carry.scale.setScalar(0.9);
    this.carry.position.set(0.32, 0.9, 0.18);
    this.m.g.rig.group.add(this.carry);
    this.m.toast(t('q_tea_start'), 'ice');
  }
  _drop() { if (this.carry) { this.carry.parent?.remove(this.carry); this.carry = null; } }
  update(dt, P) {
    this.flow(P);
    const m = this.m;
    if (this.state === 'active') {
      this.left -= dt;
      // steam from the thermos: thinner as the tea cools
      if ((this.steamT -= dt) <= 0 && this.carry) {
        const warm = clamp(this.left / this.limit, 0, 1);
        this.steamT = 0.1 + (1 - warm) * 0.3;
        this.carry.getWorldPosition(_v);
        m.fx.snow.emit(_v.x, _v.y + 0.5, _v.z, (Math.random() - 0.5) * 0.6, 1.2 + warm, (Math.random() - 0.5) * 0.6, { size: 0.12 + warm * 0.1, life: 0.7, g: -1.2, drag: 1.6, color: PAL.snow, alpha: 0.35 + warm * 0.4 });
      }
      const sec = Math.ceil(this.left);
      if (sec <= 10 && sec < this.lastTick && sec > 0) { this.lastTick = sec; m.sfx('countdown'); }
      const dx = P.pos.x - (m.tr.cx(this.dropS) + this.dropU), ds = P.s - this.dropS;
      if (dx * dx + ds * ds < 5.6 * 5.6) this._deliver();
      else if (this.left <= 0 || ds > 30) this._cold();
    }
    if (this.expressT > 0 && (this.expressT -= dt) <= 0) m.toast(t('q_express'), 'ice');
    // the operator's express line
    if (this.state === 'done') {
      for (const c of this.chev) {
        if (!c.used && m.prevS < c.s && P.s >= c.s && Math.abs(P.pos.x - c.x) < 2.8) {
          c.used = true; P.boost(0.55); m.sfx('boost');
          m.fx.sparkle(_v.set(c.x, P.pos.y + 0.4, -c.s), PAL.akshakar, 10);
        }
        if (c.obj) {
          if (c.used) { c.fade = Math.max(0, c.fade - dt * 3); c.obj.scale.setScalar(1 + (1 - c.fade) * 0.8); c.obj.visible = c.fade > 0.02; }
          else c.obj.scale.setScalar(1 + Math.sin(m.time * 6 - c.s * 0.2) * 0.12);
        }
      }
    }
    if (this.drop && this.drop.visible) this.drop.userData.ring.scale.setScalar(1 + Math.sin(m.time * 5) * 0.09);
  }
  _deliver() {
    const m = this.m;
    this._drop();
    this._end(true);
    if (this.drop) this.drop.visible = false;
    if (this.taker) {
      this.taker.happy = true; this.taker.talk = true; this.taker.happyT = 4.5;
      const cup = m.P.thermos(); cup.position.set(0.55, 0, 0.35); this.taker.group.add(cup);
      this.taker.group.getWorldPosition(_v);
      for (let i = 0; i < 26; i++) m.fx.snow.emit(_v.x + (Math.random() - 0.5) * 0.5, _v.y + 1.7, _v.z + (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 1.2, 1.5 + Math.random() * 1.5, (Math.random() - 0.5) * 1.2, { size: 0.2, life: 1.1, g: -1, drag: 1.4, color: PAL.snow, alpha: 0.6 });
    }
    for (const c of this.chev) if (c.obj) c.obj.visible = true;
    m.say('who_tea_' + this.who, t('q_tea_done_say'), 0.75, 'worker');
    m.toast(t('q_tea_done'), 'gold');
    m.sfx('questDone');
    this.expressT = 1.5;
    m.reward(800, 0.6, 'mug');
  }
  _cold() {
    this._drop();
    this._end(false);
    if (this.drop) this.drop.visible = false;
    this.m.say(null, t('q_tea_cold_say'), 1.3);
    this.m.toast(t('q_tea_cold'), 'red');
    this.m.sfx('trickFail');
  }
  chip() { return { icon: this.icon, text: fmtT(Math.max(0, Math.ceil(this.left))), st: this.state, urgent: this.state === 'active' && this.left < 10 }; }
  line() { return this.state === 'done' ? fill(t('q_tea_line_done'), { who: t('who_tea_short_' + this.who) }) : super.line(); }
  dispose() { this._drop(); }
}

const KINDS = { hunt: Hunt, lanterns: Lanterns, photo: Photo, race: Race, slalom: Slalom, kids: Kids, tea: Tea };

// ---------------------------------------------------------------- manager
export class Quests {
  constructor(game) {
    this.g = game;
    this.tr = game.track; this.level = game.level; this.world = game.world; this.fx = game.fx;
    this.map = game.map; this.mapId = game.map.id; this.mode = game.mode;
    this.root = new THREE.Group(); this.root.name = 'quests';
    game.scene.add(this.root);
    this.P = new Props();
    this.photos = [];
    this.active = null; this.recent = null; this.recentT = 0;
    this.photoZone = null; this._zoneShown = false; this.pendingShot = null;
    this.time = 0; this.prevS = game.player.s;
    this._chipT = 0; this._chipKey = '';
    this._kickers = new Set();
    this.proof = null; this.botAim = null;
    this.freeN = +(localStorage.getItem('aa_free_q') || 0) || 0;
    const plan = this.mode === 'story' && STORY[this.mapId] ? STORY[this.mapId](this) : this._genericPlan();
    this.list = plan.map((d) => new KINDS[d.kind](this, d));
    for (const q of this.list) q.prepare();
    // the operator's express arrows end before the next quest's circle
    for (const q of this.list) if (q.kind === 'tea') {
      const next = this.list.filter((x) => x.errand && x !== q && x.markerS > q.dropS).reduce((a, x) => Math.min(a, x.markerS), Infinity);
      q.chev = q.chev.filter((c) => c.s < next - 25 || q.d.chain);
    }
    this.hunt = this.list.find((q) => q.kind === 'hunt') || null;
  }

  // ---- geometry helpers for the plans
  hw(s) { return this.tr.halfWidthBase(s); }
  yaw(s) { return Math.atan(this.tr.dcx(s)); }
  edge(s, side, inset = 3) { return side * (this.hw(s) - inset); }
  expressU(s, side) { return side * 0.25 * this.hw(s); }
  /** the main lane between fork islands: [left, right] */
  laneBounds(s) {
    let lo = -this.hw(s), hi = this.hw(s);
    for (const f of this.tr.forks) {
      const hw = this.tr.islandHW(f, s);
      if (hw <= 0.3) continue;
      const uc = this.tr.islandU(f, s);
      if (f.side < 0) lo = Math.max(lo, uc + hw); else hi = Math.min(hi, uc - hw);
    }
    return [lo, hi];
  }
  laneMid(s) { const [a, b] = this.laneBounds(s); return (a + b) / 2; }
  zigzag(s0, step, n, inset = 2.6) {
    const out = [];
    for (let i = 0; i < n; i++) { const s = s0 + i * step, [lo, hi] = this.laneBounds(s); out.push({ s, u: i % 2 ? hi - inset : lo + inset }); }
    return out;
  }
  besideIsland(s, side, gap = 2) {
    const f = this.tr.forks.find((k) => k.side === side);
    if (!f || this.tr.islandHW(f, s) < 1) return { s, u: this.edge(s, side, 4) };
    return { s, u: this.tr.islandU(f, s) - side * (this.tr.islandHW(f, s) + gap), lift: 0.3 };
  }
  /** a find hanging just above the top of the flight off kicker K (fitted to the measured flight: ~16 m/s take-off peaks ~4.8 m up, ~6-9 m past the lip) */
  overKicker(K, extra = 0.4) { return { s: K.s + K.L + 8, u: K.u, lift: 1.4 + 1.1 * K.H + extra }; }
  /** a quest's own kicker with the usual tangerine arc over its flight */
  addKicker(K) {
    const key = K.s + ':' + K.u;
    if (this._kickers.has(key)) return;
    this._kickers.add(key);
    const F = this.level.fixed;
    F.push({ type: 'kicker', s: K.s, u: K.u, w: K.w, L: K.L, H: K.H });
    for (let k = 0; k < 9; k++) F.push({ type: 'tangerine', s: K.s + K.L + 1 + k * 2.2, u: K.u, lift: 0.9 + Math.sin((k / 8) * Math.PI) * (0.4 + K.H * 1.1), air: true });
    this.level.reserve(K.s - 15, K.s + K.L + 35);
  }

  /** free ride / three minutes: a few quick errands laid out down the run */
  _genericPlan() {
    const L = this.level, tr = this.tr, out = [];
    L._ensureHouses(7000);
    const three = this.mode === 'three';
    const n = this.freeN;
    const kinds = three ? ['slalom', 'lanterns'] : [0, 1, 3].map((k) => FREE_KINDS[(n + k) % FREE_KINDS.length]);
    const houseNear = (s, pad) => L.houses.some((h) => Math.abs(h.s - s) < pad);
    const forkNear = (s, pad) => tr.forks.some((f) => s > f.s0 - pad && s < f.s1 + pad);
    const clear = (pts, pad = 60, fork = 40) => pts.every((s) => !houseNear(s, pad) && !forkNear(s, fork) && !inRanges(this.map.noFeature, s, 15) && !inRanges(this.map.noHouse, s, 0));
    const spec = {
      photo: (s) => ({ pts: [s, s + 120, s + 260, s + 400], len: 420, d: { kind: 'photo', giver: { s, u: this.edge(s, 1, 5) }, views: [[s + 120, this.edge(s + 120, -1, 4)], [s + 260, this.edge(s + 260, 1, 4)], [s + 400, this.edge(s + 400, -1, 4)]], caps: ['view_free_1', 'view_free_2', 'view_free_3'] } }),
      lanterns: (s) => ({ pts: [s, s + 200, s + 440], len: 460, d: { kind: 'lanterns', hookS: s - 90, items: this.zigzag(s + 20, 60, 8) } }),
      race: (s) => ({ pts: [s, s + 200, s + 400, s + 600, s + 800], len: 820, d: { kind: 'race', s0: s, u: 0, side: 1, s1: s + 800, ownGate: true, cut: [s + 380, s + 480, -1] } }),
      kids: (s) => ({ pts: [s, s + 55, s + 90, s + 115], len: 140, d: { kind: 'kids', marker: s, kicker: { s: s + 55, u: 0, w: 8, L: 8, H: 2.7 }, kidsS: s + 112, kidsSide: 1, trick: ['spin360', 'back', 'spin720'][n % 3] } }),
      slalom: (s) => ({ pts: [s, s + 60, s + 120, s + 180, s + 236], len: 250, d: { kind: 'slalom', s0: s, side: 1, first: s + 36 } }),
      tea: (s) => ({ pts: [s, s + 640], len: 900, d: { kind: 'tea', giver: { s, side: -1 }, taker: { s: s + 640, side: -1 } } }),
    };
    let cur = three ? 420 : 380;
    for (const k of kinds) {
      let s = cur, sp = spec[k](s);
      for (let i = 0; i < 200 && !clear(sp.pts); i++) { s += 20; sp = spec[k](s); }
      out.push(sp.d);
      cur = s + sp.len + 160;
    }
    if (!three) {
      // the hunt: five finds at the edges and one high over its own kicker
      const v = HUNT_OF[this.mapId] || 'golden';
      const busy = (s) => out.some((d) => { const a = d.giver?.s ?? d.s0 ?? d.marker ?? d.items?.[0].s ?? 0; return s > a - 40 && s < a + 60; });
      const items = [];
      const K = { s: 0, u: 0, w: 8, L: 8, H: 2.6 };
      let s = 300;
      while (items.length < (v === 'golden' ? 4 : 2) && s < 6000) {
        if (clear([s], 35, 20) && !busy(s)) { items.push({ s, u: this.edge(s, items.length % 2 ? 1 : -1, 2.5) }); s += 520; } else s += 20;
      }
      for (let k = 900; k < 6000; k += 20) if (clear([k, k + 40], 70, 40) && !busy(k) && !busy(k + 40)) { K.s = k; break; }
      if (K.s) { items.push(this.overKicker(K, 0.8)); items.sort((a, b) => a.s - b.s); }
      out.unshift({ kind: 'hunt', variant: v, hookS: 140, gateS: null, kickers: K.s ? [K] : [], items });
    }
    return out;
  }

  // ---- runtime
  start() {
    if (this.mode === 'free') localStorage.setItem('aa_free_q', String(this.freeN + 1));
    this._chipKey = '';
    this.g.ui.questChips?.([]);
  }

  update(dt) {
    const P = this.g.player;
    this.time += dt;
    if (this.proof) this.proof.step(dt);
    this.photoZone = null;
    const s = P.s;
    for (const q of this.list) {
      q._ensure(s);
      q.update(dt, P);
      if (q.root || q.npcs.length) q.animate(dt, P);
    }
    if (this.recent && (this.recentT -= dt) <= 0) this.recent = null;
    const z = !!this.photoZone;
    if (z !== this._zoneShown) { this._zoneShown = z; this.g.ui.photoZone?.(z); }
    if ((this._chipT -= dt) <= 0) { this._chipT = 0.15; this._chips(); }
    this.prevS = P.s;
  }

  _chips() {
    const list = [];
    if (this.hunt && this.hunt.state !== 'idle') list.push(this.hunt.chip());
    const a = this.active || this.recent;
    if (a) { const c = a.chip(); if (c) list.push(c); }
    let key = '';
    for (const c of list) key += c.icon + c.text + c.st + (c.urgent ? 1 : 0) + '|';
    if (key !== this._chipKey) { this._chipKey = key; this.g.ui.questChips?.(list); }
  }

  finish(q) { if (this.active === q) this.active = null; this.recent = q; this.recentT = 3.2; }

  say(whoKey, text, voice = 1.2, ava = null) {
    const ui = this.g.ui;
    ui.radio(text, 5600, whoKey ? { name: t(whoKey), ava } : null);
    this.g.audio.npcTalk(text, { voice });
  }
  toast(text, kind = '') { this.g.ui.toast(text, kind); }
  sfx(name, opts) { this.g.audio.sfx(name, opts); }
  reward(pts, boost, flag) {
    if (pts) this.g.score += pts;
    if (boost) this.g.player.boost(boost);
    if (flag) unlock(flag);
  }

  // ---- photographer
  requestPhoto() {
    if (!this.photoZone || this.pendingShot || this.g.phase !== 'ride') return false;
    this.pendingShot = this.photoZone;
    this.sfx('uiClick');
    this.g.ui.flash?.();
    return true;
  }
  /** called right after the frame is drawn: copy it into a small polaroid */
  afterRender(renderer) {
    const v = this.pendingShot;
    if (!v) return;
    this.pendingShot = null;
    let src = '';
    try {
      const gl = renderer.domElement, W = 360, H = 240;
      const c = this._shotCanvas || (this._shotCanvas = document.createElement('canvas'));
      c.width = W; c.height = H;
      const sw = gl.width, sh = gl.height;
      const cw = Math.min(sw, sh * 1.5), ch = cw / 1.5;
      c.getContext('2d').drawImage(gl, (sw - cw) / 2, (sh - ch) * 0.35, cw, ch, 0, 0, W, H);
      src = c.toDataURL('image/jpeg', 0.82);
    } catch { /* tainted or lost context: keep an empty frame */ }
    const cap = t(v.cap);
    this.photos.push({ src, cap });
    this.g.ui.polaroid?.(src, cap);
    this.sfx('trickTick', { step: 6 });
    const q = this.list.find((x) => x.kind === 'photo');
    if (q) q.onShot(v);
  }

  /** end of the run: whatever is still running is over */
  finishRun() {
    const a = this.active;
    if (a && a.state === 'active') { if (a._drop) a._drop(); a.state = 'failed'; }
    this.active = null;
    this.g.ui.photoZone?.(false);
  }

  /** rows for the result screen: icon, name, ok, line */
  summary() {
    const g = this.g, rows = [];
    if (this.mode === 'story') {
      const N = g.level.houses.length;
      rows.push({ icon: 'gift', name: t('stat_gifts'), ok: g.delivered >= N, line: `${g.delivered} ${t('of')} ${N}` });
      const pup = !!(g.items.puppy && g.finished && !g.late);
      rows.push({ icon: 'paw', name: t('q_puppy'), ok: pup, line: t(pup ? 'stat_puppy' : 'q_puppy_line_no') });
      rows.push({ icon: 'carrot', name: t('q_carrot'), ok: !!g.carrotDone, line: t(g.carrotDone ? 'q_carrot_line_ok' : 'q_carrot_line_no') });
    }
    for (const q of this.list) rows.push({ icon: q.icon, name: t('q_' + q.key), ok: q.state === 'done', line: q.line() });
    return rows;
  }

  /** test driver hook: where the bot should aim (proof mode only) */
  botTarget() { return this.botAim ? this.botAim() : null; }

  /** proof helper: put the rider at (s, u) going downhill */
  teleport(s, u = 0, speed = 16) {
    const P = this.g.player, tr = this.tr;
    P.reset(s, speed);
    const x = tr.cx(s) + u;
    P.pos.x = x; P.pos.y = tr.ground(x, s);
    this.prevS = P.s; this.g.prevS = P.s;
    this.g.camRig.snap(P);
  }

  dispose() {
    for (const q of this.list) { if (q.dispose) q.dispose(); if (q.root) q.teardown(); }
    this.g.scene.remove(this.root);
    this.P.dispose();
  }
}
