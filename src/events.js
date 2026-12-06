import { SCORE, ZONES } from './config.js';
import { fmt } from './util.js';
import * as THREE from 'three';
import { centerX, halfWidth, laneNear, laneU, nextRamp, terrainY } from './course.js';
import { EVENTS } from './spawner.js';
import { RING, beam } from './gates.js';
import { t, lang } from './i18n.js';
import { KIDS, QUESTS, active, progress } from './quests.js';

// what a trick letter points at: the next kicker
const KICKER = ['tricks', 'line', 'perfect', 'grab', 'combo'];
// the warm beam over what the letter on the road asks for, and where it stands (reused every frame)
let marker = null;
const tgt = { on: false, x: 0, d: 0 };
const kidName = (who) => (lang() === 'en' ? KIDS[who].en : KIDS[who].ru);
const kidFrom = (who) => kidName(who) + ' · ' + t('c_' + KIDS[who].town);

// Mixed into Game.prototype: the arches, the lost thing a letter asks for,
// and the mini-games that wait in the side lanes.
export const events = {
  // what the letters in hand ask of the course: a mini-game, a thing to find
  // (the letter on the road comes first: its mini-game is the one at the fork)
  asks() {
    const D = this.save.data;
    const a = active(D);
    const open = D.letters.filter((l) => l.open && l.p < l.n).map((l) => l.q);
    if (a) open.unshift(a.q);
    const find = open.find((q) => q.startsWith('find_'));
    return { want: open.find((q) => EVENTS.includes(q)), find: find && find.slice(5) };
  },

  // called for every physics step: what the rider has just crossed or touched
  cross(prev) {
    const p = this.player;
    const R = this.run;
    for (const c of this.world.near(p.d, 6, 6)) {
      // flying over an arch counts as well: off a kicker there is no steering
      for (const a of c.arches) if (!a.done && prev < a.d && p.d >= a.d) this.archDone(a, Math.abs(p.x - a.x) < a.w / 2 || p.y > a.top);
      for (const g of c.rings) {
        if (g.done || prev >= g.d || p.d < g.d) continue;
        g.done = true;
        if (Math.hypot(p.x - g.x, p.y + 0.9 - g.y) > RING) continue;
        g.mesh.visible = false;
        R.rings++;
        if (R.ev) R.ev.hits++;
        this.comboAdd(SCORE.ring);
        this.gainSwag(0.12);
        this.hud.pop(t('ev_ring_hit'), 'gold', '+' + fmt(SCORE.ring));
        this.audio.sfx('ring', R.ev ? R.ev.hits : 1);
        for (const k of [-1, 1]) this.fx.sparkle(g.x + k * RING, g.y, -g.d, 1, 0.8, 0.3, 10, 0.8); // on the rim: the camera flies through the middle
      }
      for (const g of c.targets) {
        if (g.dead || Math.abs(p.x - g.x) > 2 || Math.abs(p.d - g.d) > 1.5 || p.y - g.y > 2.6) continue;
        g.dead = true;
        g.mesh.visible = false;
        R.asyks++;
        if (R.ev) R.ev.hits++;
        this.comboAdd(SCORE.asyk);
        this.gainSwag(0.05);
        this.hud.pop(t('ev_asyk_hit'), '', '+' + fmt(SCORE.asyk));
        this.audio.sfx('knock', R.ev ? R.ev.hits : 1);
        this.fx.puff(g.x, g.y + 1, -g.d, 14, 0.9);
        this.fx.sparkle(g.x, g.y + 2.4, -g.d, 1, 0.85, 0.5, 6, 0.6);
        this.shake = Math.max(this.shake, 0.35);
      }
      const f = c.find;
      if (!f || f.taken || f.gone) continue;
      if (Math.hypot(p.x - f.x, p.d - f.d) < 2.8 && p.y - f.y < 3) {
        f.taken = true;
        f.mesh.visible = f.beam.visible = false;
        R.found = f.item;
        this.comboAdd(SCORE.found);
        this.hud.pop(t('find_got_' + f.item), 'big gold', '+' + fmt(SCORE.found));
        this.audio.sfx('found');
        this.fx.confetti(f.x, f.y + 1, -f.d, 40);
      } else if (p.d > f.d + 4) {
        f.gone = true;
        this.hud.pop(t('find_gone_' + f.item), 'red');
        this.audio.sfx('miss');
      }
    }
  },

  // Every arch in a row is worth more. The points go into the combo pot, so
  // a line of arches also carries a combo from one kicker to the next.
  archDone(a, ok) {
    const R = this.run;
    a.done = true;
    if (!ok) {
      if (R.archRow >= 3) this.hud.pop(t('arch_miss'), 'red');
      R.archRow = 0;
      return this.audio.sfx('miss');
    }
    a.mark.visible = false;
    R.arches++;
    R.archRow++;
    const pts = SCORE.arch + SCORE.archRow * Math.min(R.archRow - 1, 20);
    this.comboAdd(pts, false);
    this.gainSwag(0.03);
    this.audio.sfx('arch', R.archRow);
    for (const k of [-1, 1]) this.fx.sparkle(a.x + (k * a.w) / 2, a.top - 2, -a.d, 1, 0.8, 0.3, 7, 0.6); // at the posts, clear of the camera
    if (R.archAll && R.arches === R.archAll) this.hud.pop(t('arch_all', { n: R.archAll }), 'big gold');
    else if (R.archRow % 10 === 0) this.hud.pop(t('arch_row', { n: R.archRow }), 'gold', '+' + fmt(pts));
  },

  // once a frame: forks come into view, the race runs, a mini-game is summed up
  eventTick(dt) {
    const p = this.player;
    const R = this.run;
    const L = laneNear(p.d - 10, p.d + 110);
    if (L && R.evId !== L.d) {
      R.evId = L.d;
      R.ev = L;
      L.hits = 0;
      L.st = 0;
      L.seen = false;
      this.hud.zone(t(L.side > 0 ? 'ev_right' : 'ev_left'), t('ev_' + L.type));
      this.audio.sfx('event');
    }
    const E = R.ev;
    if (!E) return;
    const inLane = p.d > E.d && p.d < E.d + E.len && (p.x - centerX(p.d)) * E.side > halfWidth(p.d) + 0.7;
    if (inLane) E.seen = true;
    if (E.type === 'mergen') this.rangeTick(E, this.rdt || dt);
    if (E.type === 'baige') {
      const r = this.world.rival.userData;
      if (E.st === 0 && inLane && p.d >= E.start) {
        E.st = 1;
        // a little over the pace of the zone: with its head start the sleigh wins unless the rider tucks all the way
        r.v = ZONES[Math.max(0, R.zone)].base * 1.03;
        this.hud.pop(t('ev_baige_go'), 'big gold');
        this.audio.sfx('race');
      } else if (E.st === 1 && (p.d >= E.fin || r.d >= E.fin)) {
        const won = inLane && p.d >= E.fin && r.d < p.d;
        E.st = 2;
        if (won) {
          E.hits = 1;
          R.baige++;
          R.cookies += SCORE.evCookies;
          this.comboAdd(SCORE.baige);
          this.gainSwag(0.3);
          this.hud.pop(t('ev_baige_win'), 'big gold', '+' + fmt(SCORE.baige));
          this.audio.sfx('quest');
          this.fx.confetti(p.x, p.y + 3, -p.d - 6, 50);
        } else {
          this.hud.pop(t('ev_baige_lose'), 'red');
          this.audio.sfx('miss');
        }
      } else if (E.st === 2 && r.d > E.fin + 16) r.v = 0;
    }
    if (p.d < E.d + E.len - 30) return;
    // the lanes meet again: sum the mini-game up
    if (E.seen && E.type !== 'baige') {
      const all = E.hits >= E.total;
      this.hud.pop(t('ev_' + E.type + '_end', { n: E.hits, m: E.total }), all ? 'big gold' : '', all ? '+' + fmt(SCORE.evAll) : '');
      if (all) {
        R.cookies += SCORE.evCookies;
        this.comboAdd(SCORE.evAll, false);
        this.audio.sfx('quest');
      }
    }
    R.ev = null;
  },

  // the line under the screen while a fork or a lost thing is near
  eventHint() {
    const p = this.player;
    const R = this.run;
    const E = R.ev;
    if (E && E.type === 'mergen' && E.st === 1) return t('evh_shoot' + (this.input.usesKeys ? '_k' : ''), { n: E.hits, m: E.total, s: Math.ceil(E.clock) });
    if (E && p.d < E.d + 60) return t('evh_' + E.type, { s: t(E.side > 0 ? 'to_right' : 'to_left') });
    if (E && E.type === 'baige' && E.st === 1) return t('evh_race' + (this.input.usesKeys ? '_k' : ''));
    const f = this.findInfo();
    if (f && f.dist > 0 && f.dist < 220 && f.side) return t('find_near_' + R.find, { s: t(f.side > 0 ? 'on_right' : 'on_left') });
    return null;
  },

  // where the lost thing of this run lies: metres ahead and the side, once in view
  findInfo() {
    const R = this.run;
    if (!R.find || R.found) return null;
    const f = (this.world.chunks.get(R.findI) || {}).find;
    if (f) return f.gone ? null : { dist: f.d - this.player.d, side: Math.sign(f.x - this.player.x) || 1 };
    return { dist: R.findI * 80 + 55 - this.player.d, side: 0 };
  },

  // the yard has no letter on the road
  questOff() {
    if (marker) marker.visible = false;
  },

  // Where the letter on the road points: the lost thing, the fork with its
  // mini-game, or the next kicker for a trick letter. Fills tgt; no allocations.
  questTarget(q) {
    const p = this.player;
    tgt.on = false;
    if (q.startsWith('find_')) {
      const f = (this.world.chunks.get(this.run.findI) || {}).find;
      if (f && !f.taken && !f.gone) ((tgt.on = true), (tgt.x = f.x), (tgt.d = f.d));
      else if (this.run.findI >= 0 && !this.run.found) ((tgt.on = true), (tgt.x = centerX(this.run.findI * 80 + 55)), (tgt.d = this.run.findI * 80 + 55));
    } else if (EVENTS.includes(q)) {
      const L = laneNear(p.d + 2, p.d + 520);
      if (L && L.type === q && p.d < L.d + 24) {
        tgt.on = true;
        tgt.d = L.d + 26;
        tgt.x = centerX(tgt.d) + laneU(L, tgt.d);
      }
    } else if (KICKER.includes(q)) {
      const r = nextRamp(p.d + 3, 200);
      if (r) ((tgt.on = true), (tgt.x = r.x), (tgt.d = r.d));
    }
    return tgt;
  },

  // Once a frame: the one letter on the road. Its line on the screen with the
  // way to the target, a beam over the target, a soft bell on each step, and
  // a cheer from the child when it is done. Text is rebuilt only on change.
  questTick() {
    const R = this.run;
    const D = this.save.data;
    const h = this.hud;
    const play = this.state === 'play';
    if (!marker) {
      marker = new THREE.Mesh(beam(), this.world.matGlow);
      marker.visible = false;
      this.scene.add(marker);
    }
    // the letter on the road; four seconds after it is done the next open one takes its place
    if (R.qa === undefined || !D.letters.includes(R.qa)) ((R.qa = active(D)), (R.qaT = 0));
    if (R.qa && R.qaT > 0 && R.t - R.qaT > 4) {
      R.qa = D.letters.find((l) => l.open && QUESTS[l.q] && progress(l, R, this.modeId) < l.n) || R.qa;
      R.qaT = 0;
    }
    const a = R.qa;
    // any letter finished on this run gets its cheer, the one on the road the biggest
    for (let i = 0; i < D.letters.length; i++) {
      const l = D.letters[i];
      if (!l.open || l.p >= l.n || R.told[i] || !QUESTS[l.q]) continue;
      if (progress(l, R, this.modeId) < l.n || !play) continue;
      R.told[i] = true;
      if (l === a) {
        R.qaT = R.t;
        h.pop(t('q_thanks'), 'big gold', kidFrom(l.who));
        this.audio.sfx('quest');
        this.fx.confetti(this.player.x, this.player.y + 3, -this.player.d - 6, 60);
      } else {
        h.pop(t('l_stamp') + ' ' + kidName(l.who), 'gold');
        this.audio.sfx('clean', 3);
      }
    }
    if (!a || !QUESTS[a.q]) {
      marker.visible = false;
      if (R.qk !== null) ((R.qk = null), h.quest(null));
      return;
    }
    const v = progress(a, R, this.modeId);
    const done = v >= a.n;
    const T = done ? null : this.questTarget(a.q);
    const p = this.player;
    let dist = 0;
    let side = 0;
    if (T && T.on && T.d > p.d) {
      dist = Math.max(10, Math.round((T.d - p.d) / 10) * 10);
      side = dist > 300 || Math.abs(T.x - p.x) < 4 ? 0 : Math.sign(T.x - p.x);
      // the lost thing has its own beam
      marker.visible = !a.q.startsWith('find_');
      marker.position.set(T.x, terrainY(T.x, T.d), -T.d);
      const k = 1 + Math.sin(R.t * 5) * 0.18;
      marker.scale.set(k, 1, k);
    } else marker.visible = false;
    // a soft bell on each step of the way (a big goal counts in sixths)
    if (R.qL !== a) ((R.qL = a), (R.qv = v));
    if (play && v > R.qv && !done) {
      const step = a.n <= 12 ? 1 : Math.ceil(a.n / 6);
      if (Math.floor(v / step) > Math.floor(R.qv / step)) {
        h.pop(fmt(v) + ' / ' + fmt(a.n), 'quest');
        this.audio.sfx('clean', Math.min(3, Math.floor((v / a.n) * 4)));
      }
    }
    R.qv = v;
    if (R.qk === a && R.qkv === v && R.qkd === dist && R.qks === side) return;
    R.qk = a;
    R.qkv = v;
    R.qkd = dist;
    R.qks = side;
    const way = dist ? t(side > 0 ? 'w_right' : side < 0 ? 'w_left' : 'w_ahead', { m: dist }) : '';
    h.quest([kidFrom(a.who), t('q_' + a.q, { n: fmt(a.n) }), way || fmt(v) + ' / ' + fmt(a.n), done]);
  },

  // The autopilot's line: into a side lane and at what stands there, else
  // through the next arch or onto the next kicker, whichever comes first.
  aim() {
    const p = this.player;
    const E = this.run.ev;
    const ramp0 = nextRamp(p.d, 70);
    if (E && !this.noLane && ramp0 && ramp0.hop) return ramp0.x;
    if (E && !this.noLane && p.lane === E && p.d < E.d + E.len - 44) {
      if (E.type === 'asyk') for (const c of this.world.near(p.d, 0, 30)) for (const g of c.targets) if (!g.dead && g.d > p.d + 1 && g.d - p.d < 24) return g.x;
      const k = E.type === 'ring' && nextRamp(p.d - 16, 76, true);
      return k ? k.x : centerX(p.d + 12) + laneU(E, p.d + 12);
    }
    const f = (this.world.chunks.get(this.run.findI) || {}).find;
    if (f && !f.taken && f.d > p.d && f.d - p.d < 45) return f.x;
    const ramp = ramp0 && !ramp0.hop ? ramp0 : null;
    for (const c of this.world.near(p.d, 0, 60)) for (const a of c.arches) if (!a.done && a.d > p.d && a.d - p.d < 50) return ramp && ramp.d < a.d ? ramp.x : a.x;
    return ramp ? ramp.x : null;
  },
};
