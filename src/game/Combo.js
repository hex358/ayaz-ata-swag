// Trick scoring with THPS-style chains: tricks stack while you keep landing,
// the chain banks when its timer runs out, a crash burns it.
const SPIN_PTS = { 180: 100, 360: 250, 540: 450, 720: 700, 900: 1000, 1080: 1400 };
const CHAIN_TIME = 2.6;

export class Combo {
  constructor(t) {
    this.t = t;
    this.reset();
    this.best = { points: 0, label: '' };
  }

  reset() {
    this.names = [];
    this.base = 0;
    this.mult = 0;
    this.timer = 0;
    this.active = false;
    this.live = '';
  }

  /** text shown while still in the air */
  liveLabel(trick) {
    if (!trick) return '';
    const parts = [];
    const deg = Math.round(Math.abs(trick.spin) / Math.PI) * 180;
    if (deg >= 180) parts.push(this._spinName(deg));
    const flips = Math.floor(Math.abs(trick.pitch) / (Math.PI * 2) + 0.12);
    if (flips >= 1) parts.push(this._flipName(flips, Math.sign(trick.pitch)));
    if (trick.grabT > 0.2) parts.push(this.t('trick_grab'));
    return parts.join(' + ');
  }

  _spinName(deg) {
    const key = 'trick_spin' + deg;
    const s = this.t(key);
    return s === key ? this.t('trick_spinN').replace('{n}', deg) : s;
  }
  _flipName(n, dir) {
    const base = this.t(dir >= 0 ? 'trick_front' : 'trick_back');
    return n > 1 ? this.t('trick_double').replace('{n}', n).replace('{x}', base) : base;
  }

  /** returns a display event or null */
  land(res) {
    const names = [];
    let pts = 0, comps = 0;
    if (res.spinDeg >= 180) { names.push(this._spinName(res.spinDeg)); pts += SPIN_PTS[res.spinDeg] ?? 1400 + (res.spinDeg - 1080) / 180 * 450; comps++; }
    if (res.flips >= 1) { names.push(this._flipName(res.flips, res.flipDir)); pts += (res.flipDir >= 0 ? 500 : 600) * res.flips * (res.flips > 1 ? 1.25 : 1); comps++; }
    if (res.grabT > 0.2) { names.push(this.t('trick_grab')); pts += 200 + Math.round(res.grabT * 400); comps++; }
    if (res.airT > 1.15) { names.push(this.t('trick_air')); pts += Math.round(res.airT * 120); if (comps === 0) comps = 1; }
    if (!names.length) return null;
    if (res.clean && comps > 0) pts *= 1.5;
    pts = Math.round(pts / 10) * 10;
    this.names.push(...names);
    this.base += pts;
    this.mult += comps;
    this.timer = CHAIN_TIME;
    this.active = true;
    return { names, pts, clean: res.clean, label: this.label(), mult: this.mult, total: this.base * this.mult };
  }

  bonus(key, pts) {
    this.names.push(this.t(key));
    this.base += pts;
    if (this.mult < 1) this.mult = 1;
    this.timer = Math.max(this.timer, CHAIN_TIME * 0.8);
    this.active = true;
    return { names: [this.t(key)], pts, label: this.label(), mult: this.mult };
  }

  label() {
    const n = this.names;
    if (n.length <= 3) return n.join(' + ');
    return '… + ' + n.slice(-3).join(' + ');
  }

  fail() {
    const lost = this.active ? this.base * this.mult : 0;
    this.reset();
    return lost;
  }

  /** end the chain now: remember the best, reset, return the points */
  bank() {
    if (!this.active) return 0;
    const total = this.base * this.mult;
    if (total > this.best.points) this.best = { points: total, label: this.names.slice(0, 4).join(' + ') };
    this.reset();
    return total;
  }

  /** returns banked points when a chain ends */
  update(dt) {
    if (!this.active) return 0;
    this.timer -= dt;
    return this.timer <= 0 ? this.bank() : 0;
  }
}
