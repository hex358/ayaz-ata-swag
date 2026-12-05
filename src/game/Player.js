// Ayaz Ata on skis: edge-angle carving, power slides, charged pops, snappy air tricks.
// Heading yaw: 0 faces -Z (downhill); + turns toward +X. Facing f = (sin yaw, 0, -cos yaw).
import * as THREE from 'three';
import { clamp, smooth } from '../world/Track.js';

const G_GROUND = 9.8;
const G_AIR = 22;
const MAX_SPEED = 42;
const TAU = Math.PI * 2;

// --- carving: the edge angle sets the turn radius
const EDGE_IN = 1 / 0.25;  // full edge in 0.25 s while steering
const EDGE_OUT = 1 / 0.15; // flat again 0.15 s after letting go
const R_MIN = 11;          // turn radius at full edge, m
const YAW_MAX = 2.6;       // rad/s
const PIVOT = 1.8;         // rad/s pivot turn when slow
const YAW_LIM = 1.35;      // heading never more than this off the trail direction
const RELAX_FROM = 0.9;    // hands off: ease back only from this far off the trail
const RELAX_RATE = 0.25;   // rad/s
const EDGE_WALL = 0.8;     // s: hands off and this close (in time) to the piste edge, run along it
const WALL_RATE = 2.0;     // rad/s at the edge
const EDGE_WALL_STEER = 0.7; // s: still steering for the edge, the wall eases in later and stronger
const WALL_RATE_STEER = 3.2; // ... and beats a full carve right at the edge
const GRIP = 12;           // how fast sideslip dies while carving, 1/s
const SLIP_DECEL = 9;      // m/s² at fully sideways skis
// --- power slide (brake + steer) and hockey stop (brake)
const SLIDE_SWING = 3.5;   // rad/s
const SLIDE_GRIP = 1.6;
const SLIDE_COUPLE = 0.12; // share of the ski swing the velocity follows at once
const SLIDE_MAX = 1.3;     // skis at most this far across the travel direction
const SLIDE_DECEL = 3;
const BRAKE_DECEL = 8;
// --- speed: gravity stays real, drag sets the cruise
const MU = 0.035;
const DRAG = 0.0034;
const DRAG_TUCK = 0.0016;
// --- jump
const CHARGE_T = 0.45;     // s to a full load
const LIP_POP = 0.4;       // m/s straight up at a kicker lip, plus LIP_POP_C * charge
const LIP_POP_C = 1.5;
const RAMP_LAUNCH = 0.2;   // extra m/s up per metre of kicker height on take-off
// --- air
const SPIN_V = 12;
const FLIP_V = 9.5;
// --- landing
const CLEAN_BONUS = 3;
const CLEAN_CAP = 38;      // the clean-landing push never takes you past this

const _n = new THREE.Vector3();
const _f = new THREE.Vector3();
const _a = new THREE.Vector3();
const _d = new THREE.Vector3();
const _c = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();
const _qt = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);
const _x = new THREE.Vector3(1, 0, 0);

/** 0 -> 1 with a little overshoot past 1 before settling (squash -> stretch -> rest) */
const easeOutBack = (x) => { const c1 = 1.70158, c3 = c1 + 1, u = x - 1; return 1 + c3 * u * u * u + c1 * u * u; };
const wrapPi = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const distToMult = (a, m) => { const k = Math.round(a / m); return Math.abs(a - k * m); };

export const SPIN_NAMES = { 180: 'spin180', 360: 'spin360', 540: 'spin540', 720: 'spin720', 900: 'spin900', 1080: 'spin1080' };

export class Player {
  constructor(track, rig) {
    this.track = track;
    this.rig = rig; // { group, update }
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.normal = new THREE.Vector3(0, 1, 0);
    this.visNormal = new THREE.Vector3(0, 1, 0);
    this.deflects = 0;
    this.reset(4);
  }

  reset(s = 4, speed = 7) {
    const tr = this.track;
    const x = tr.cx(s);
    this.pos.set(x, tr.ground(x, s), -s);
    this.yaw = Math.atan(tr.dcx(s));
    this.vel.set(Math.sin(this.yaw) * speed, 0, -Math.cos(this.yaw) * speed);
    this.onGround = true;
    this.state = 'ride'; // ride | air | crash | stop
    this.crashT = 0;
    this.invuln = 0;
    this.coyote = 0;
    this.airT = 0;
    this.boostT = 0;
    this.trick = null;
    this.lastLanding = null;
    this.lean = 0; this.crouch = 0;
    this.visSpin = 0; // visual spin left over after landing fakie
    this.frozen = false;
    this.events = [];
    this.edge = 0;       // -1..1, sign = turn side
    this.yawRate = 0;
    this.slip = 0;       // |angle| between skis and travel, rad
    this.sliding = false; this.braking = false;
    this.charge = 0; this.charging = false;
    this.rampY = 0;      // kicker height under the skis (0 off ramps)
    this.trailYaw = null; this.trailS = 0;
    this.compress = 0;   // landing squash 1 -> 0
    this.wobbleT = 0;
    this.skidVis = 0;    // hockey-stop: skis turned across (visual only)
    this.skidSide = 1;
    this.deflectT = 0;
    this.carve = 0;
    // squash & stretch (visual only): amplitude, time, duration; pop-up hop after a crash
    this.ssA = 0; this.ssT = 1; this.ssDur = 0.2;
    this.hopT = -1;
  }

  /** squash (a < 0) or stretch (a > 0) of the rider's root that springs back over dur s */
  _squash(a, dur) { this.ssA = a; this.ssT = 0; this.ssDur = dur; }

  get s() { return -this.pos.z; }
  get speed() { return this.vel.length(); }

  boost(power = 1) {
    this.boostT = Math.max(this.boostT, 1.1 * power);
    const sp = this.speed;
    const add = 7 * power;
    if (sp > 0.1) this.vel.multiplyScalar(Math.min(MAX_SPEED, sp + add) / sp);
  }

  crash(reason = 'hit') {
    if (this.state === 'crash' || this.invuln > 0) return false;
    this.state = 'crash';
    this.crashT = 1.25;
    this.trick = null;
    this.charge = 0; this.charging = false;
    this.events.push({ type: 'crash', reason });
    this.lastCrashReason = reason;
    this._squash(-0.42, 0.42); // splat
    this.hopT = -1;
    return true;
  }

  bump(factor = 0.7) { this.vel.multiplyScalar(factor); }

  /**
   * A glancing hit on a tree / rock / lamp: the rider is already pushed out by the caller;
   * here the inward velocity goes, 85 % of the speed stays and the skis follow the new line.
   * (nx, nz) = unit normal from the obstacle to the rider, evz = obstacle speed along +Z.
   * Returns true for a new contact (false while still sliding along the same one).
   */
  glance(nx, nz, evz = 0) {
    const fresh = this.deflectT <= 0;
    const sp0 = this.speed;
    const vin = this.vel.x * nx + (this.vel.z - evz) * nz;
    if (vin < 0) { this.vel.x -= vin * nx; this.vel.z -= vin * nz; }
    if (fresh) {
      const sp1 = this.speed;
      if (sp1 > 0.01) this.vel.multiplyScalar((sp0 * 0.85) / sp1);
      this.deflects++;
      this.wobbleT = Math.max(this.wobbleT, 0.35);
    }
    this.deflectT = 0.25;
    if (this.onGround && this.vel.x * this.vel.x + this.vel.z * this.vel.z > 1) {
      const ty = Math.atan(this.track.dcx(this.s));
      this.yaw = ty + clamp(wrapPi(Math.atan2(this.vel.x, -this.vel.z) - ty), -YAW_LIM, YAW_LIM);
      this.edge *= 0.3;
    }
    return fresh;
  }

  /** input: { steer -1..1, tuck, brake, jump (press edge), jumpHeld, jumpRelease (edge), jumpNow (swipe), grab, flip -1..1 } */
  update(dt, input) {
    // one-frame edges are spent once, not once per sub-step
    this._eJump = !!input.jump;
    this._eRel = !!input.jumpRelease;
    this._eNow = !!input.jumpNow;
    this._legacy = input.jumpHeld === undefined; // old drivers only send the press edge
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) this._step(h, input);
    if (!input.jumpHeld && !this._legacy) { this.charge = 0; this.charging = false; }
    if (this.onGround && this.state === 'ride' && !this.frozen && (this.sliding || this.braking) && this.speed > 4) {
      this.events.push({ type: 'skid', amount: clamp(this.speed / 24, 0.3, 1) * (this.sliding ? 1 : 0.7), side: this.sliding ? Math.sign(this.edge || this.skidSide) : this.skidSide });
    }
    this._pose(dt, input);
  }

  _step(dt, input) {
    const tr = this.track;
    this.invuln = Math.max(0, this.invuln - dt);
    this.boostT = Math.max(0, this.boostT - dt);
    this.deflectT = Math.max(0, this.deflectT - dt);
    this.compress = Math.max(0, this.compress - dt / 0.22);
    this.wobbleT = Math.max(0, this.wobbleT - dt);
    if (this.frozen) {
      // finish / cutscene: glide to a stop
      const sp = this.speed;
      if (sp > 0.01) this.vel.multiplyScalar(Math.max(0, sp - (this.frozenDecel || 6) * dt) / sp);
      this.pos.addScaledVector(this.vel, dt);
      this.pos.y = tr.ground(this.pos.x, this.s);
      this.sliding = this.braking = false;
      this.edge = 0; this.carve = 0;
      return;
    }
    if (this.state === 'crash') {
      this.crashT -= dt;
      const sp = this.speed;
      if (sp > 0.01) this.vel.multiplyScalar(Math.max(0, sp - 18 * dt) / sp);
      this.pos.addScaledVector(this.vel, dt);
      const g = tr.ground(this.pos.x, this.s);
      if (this.pos.y > g + 0.05) { this.vel.y -= G_AIR * dt; } else { this.pos.y = g; if (this.vel.y < 0) this.vel.y = 0; }
      this.sliding = this.braking = false;
      this.edge = 0; this.carve = 0;
      if (this.crashT <= 0) {
        this.state = 'ride'; this.onGround = true; this.invuln = 1.6;
        this.yaw = Math.atan(tr.dcx(this.s));
        this.pos.y = tr.ground(this.pos.x, this.s);
        const sp2 = Math.max(6, this.speed);
        this.vel.set(Math.sin(this.yaw) * sp2, 0, -Math.cos(this.yaw) * sp2);
        this.events.push({ type: 'recover' });
        this._squash(0.3, 0.3); // ...and he pops back up
        this.hopT = 0;
      }
      return;
    }
    if (this.onGround) this._ground(dt, input);
    else this._air(dt, input);
  }

  /** Surface normal under the skis; a kicker lip counts as the end of the ramp, not a slope. */
  _surface(x, s, out) {
    const tr = this.track;
    const e = 0.6;
    const y0 = tr.ground(x, s);
    const yf = tr.ground(x, s + e), yb = tr.ground(x, s - e);
    const dyds = tr.rampY(x, s) > 0.05 && yf < y0 - 0.25 ? (y0 - yb) / e : (yf - yb) / (2 * e);
    const dydx = (tr.ground(x + e, s) - tr.ground(x - e, s)) / (2 * e);
    return out.set(-dydx, 1, dyds).normalize();
  }

  _ground(dt, input) {
    const tr = this.track;
    const s = this.s;
    this._surface(this.pos.x, s, _n);
    this.normal.copy(_n);
    let sp = this.speed;
    const steer = clamp(input.steer || 0, -1, 1);
    const brake = !!input.brake;
    const sliding = brake && Math.abs(steer) > 0.2 && sp > 3;
    this.sliding = sliding;
    this.braking = brake && !sliding;
    const yaw0 = this.yaw;

    // --- the piste bends: carry the heading with it (an aid you never feel)
    const trailYaw = Math.atan(tr.dcx(s));
    if (this.trailYaw !== null && Math.abs(s - this.trailS) < 3) this.yaw += wrapPi(trailYaw - this.trailYaw);
    this.trailYaw = trailYaw; this.trailS = s;

    // --- edge angle follows the stick: in over 0.25 s, flat in 0.15 s
    let e = this.edge;
    if (steer * e < 0) e = e > 0 ? Math.max(0, e - EDGE_OUT * dt) : Math.min(0, e + EDGE_OUT * dt);
    else if (Math.abs(steer) > Math.abs(e)) { e += Math.sign(steer) * EDGE_IN * dt; if (Math.abs(e) > Math.abs(steer)) e = steer; }
    else { const m = EDGE_OUT * dt; e += clamp(steer - e, -m, m); }
    this.edge = e;
    if (Math.abs(e) > 0.2) this.skidSide = Math.sign(e);

    // --- yaw: carve radius R = R_MIN / |edge|, pivot when slow, swing in a power slide
    const velYaw = Math.atan2(this.vel.x, -this.vel.z);
    const slipSigned = sp > 0.5 ? wrapPi(this.yaw - velYaw) : 0;
    let rate = Math.min(YAW_MAX, sp / R_MIN);
    rate = Math.max(rate, PIVOT * (1 - smooth(2.5, 5.5, sp)));
    let omega = e * rate;
    if (sliding) {
      omega = steer * SLIDE_SWING;
      if (slipSigned * Math.sign(steer) > SLIDE_MAX) omega = 0;
    }
    this.yawRate = omega;
    this.yaw += omega * dt;
    let rel = wrapPi(this.yaw - trailYaw);
    const handsOff = Math.abs(steer) < 0.05;
    // a soft wall: heading for the edge of the piste, the skis come round to run along it
    // (wider and from further out when hands off; a first run should not end in the forest)
    const u = this.pos.x - tr.cx(s);
    const [wl, wr] = tr.halfWidths(s);
    const toEdge = rel > 0 ? wr - u : wl + u;
    const tEdge = toEdge / Math.max(2, sp * Math.abs(Math.sin(rel))); // s until the edge at this heading
    const zone = handsOff ? EDGE_WALL : EDGE_WALL_STEER;
    if (Math.abs(rel) > 0.02 && tEdge < zone && !sliding) {
      const k = 1 - clamp(tEdge / zone, 0, 1);
      const m = (handsOff ? WALL_RATE : WALL_RATE_STEER) * k * dt;
      rel -= Math.sign(rel) * Math.min(Math.abs(rel), m);
    }
    if (handsOff) {
      // hands off: keep the line; only a heading far across the slope eases back
      if (Math.abs(rel) > RELAX_FROM) rel -= Math.sign(rel) * Math.min(Math.abs(rel) - RELAX_FROM, RELAX_RATE * dt);
      // up on the bank the skis turn back in
      const off = tr.offPiste(this.pos.x, s);
      if (off > 0.3) {
        const target = -Math.sign(u) * 0.3;
        const m = WALL_RATE * clamp(off / 3, 0.3, 1) * dt;
        rel += clamp(target - rel, -m, m);
      }
    }
    rel = clamp(rel, -YAW_LIM, YAW_LIM);
    this.yaw = trailYaw + rel;
    const dYaw = this.yaw - yaw0;

    // --- gravity along the surface
    _a.set(0, -G_GROUND, 0);
    _a.addScaledVector(_n, -_a.dot(_n));
    this.vel.addScaledVector(_a, dt);
    this.vel.addScaledVector(_n, -this.vel.dot(_n));
    sp = this.speed;

    // --- the edges hold: the velocity turns with the skis, sideslip dies off
    _f.set(Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _f.addScaledVector(_n, -_f.dot(_n)).normalize();
    if (sp > 0.3) {
      this.vel.applyAxisAngle(_n, -dYaw * (sliding ? SLIDE_COUPLE : brake ? 0.5 : 1));
      _d.copy(this.vel).divideScalar(sp);
      const cosB = clamp(_d.dot(_f), -1, 1);
      const sinB = _c.crossVectors(_d, _f).dot(_n);
      const beta = Math.atan2(sinB, cosB);
      const grip = sliding ? SLIDE_GRIP : brake ? 4 : GRIP;
      this.vel.applyAxisAngle(_n, beta * (1 - Math.exp(-grip * dt)));
      this.slip = Math.abs(beta);
    } else this.slip = 0;
    const slideAmt = sliding ? 1 : smooth(0.25, 0.8, this.slip);
    this.carve = clamp(e * clamp(sp / 12, 0, 1) + slideAmt * Math.sign(e || steer || 1), -1, 1);

    // --- friction, drag, sideslip, brakes
    const off = tr.offPiste(this.pos.x, s);
    this.powder = off > 0.5;
    let drag = input.tuck && !brake ? DRAG_TUCK : DRAG;
    let mu = MU;
    if (this.powder) { drag += 0.006; mu += 0.12; }
    let decel = mu * G_GROUND * _n.y + drag * sp * sp + SLIP_DECEL * Math.sin(Math.min(this.slip, 1.5));
    if (sliding) decel += SLIDE_DECEL;
    else if (brake) decel += BRAKE_DECEL;
    if (this.boostT > 0) decel -= 13;
    sp = clamp(sp - decel * dt, 0, MAX_SPEED);
    // skating push when slow (flats, after a stop)
    if (sp < 5.5 && !brake) sp += 3.2 * dt;
    if (sp > 0.001) {
      if (this.speed < 1.0) this.vel.copy(_f).multiplyScalar(sp); // nearly stopped: push off along the skis
      else if (this.speed > 0.001) this.vel.multiplyScalar(sp / this.speed);
      else this.vel.copy(_f).multiplyScalar(sp);
    }

    // --- jump: hold to load, let go to pop
    this.coyote = 0.12;
    this.rampY = tr.rampY(this.pos.x, s);
    if (!input.jumpHeld) this.jumpLock = false;
    if (!this._legacy && input.jumpHeld && !this.jumpLock) { this.charging = true; this.charge = Math.min(1, this.charge + dt / CHARGE_T); }
    let pop = -1;
    if (this._legacy) { if (this._eJump) pop = 0.35; }
    else if (this._eNow) pop = 0.5;                                   // swipe up: instant mid pop
    else if (this._eRel && (this.charging || this._eJump) && !this.jumpLock) pop = this.charge; // release (or a tap inside one frame)
    if (pop >= 0) { this._eJump = this._eRel = this._eNow = false; this._jump(_n, pop); return; }

    // --- move + stick to ground or take off
    this.pos.addScaledVector(this.vel, dt);
    const g = tr.ground(this.pos.x, this.s);
    const gap = this.pos.y - g;
    const snap = 0.22 + sp * 0.012;
    if (gap > snap) {
      // off a kicker lip while loaded: pop right there
      if (this.rampY > 0.3 && !this._legacy && input.jumpHeld) this._jump(_n, this.charge);
      else this._takeoff(false, false, this.rampY);
    } else {
      this.pos.y = g;
    }
  }

  _jump(n, charge) {
    const c = clamp(charge, 0.12, 1);
    const onRamp = this.rampY > 0.3;
    if (onRamp) {
      // the kicker already throws you; the pop adds a measured kick on top
      this.vel.y += LIP_POP + LIP_POP_C * c;
    } else {
      const pop = 5 + 4 * c; // 5.5 tap .. 9 full load
      this.vel.addScaledVector(n, pop * 0.8);
      this.vel.y += pop * 0.2;
    }
    this.pos.addScaledVector(n, 0.12);
    this.charge = 0; this.charging = false;
    this.jumpLock = true; // no second pop until the button is let go
    this.events.push({ type: 'jump', pop: onRamp, charge: c });
    this._takeoff(true, onRamp, this.rampY);
    this._squash(0.16 + 0.14 * c, 0.4); // stretch out of the pop
  }

  _takeoff(jumped, pop = false, rampY = 0) {
    this.onGround = false;
    this.state = 'air';
    this.airT = 0;
    this.sliding = this.braking = false;
    if (rampY > 0.3) this.vel.y += RAMP_LAUNCH * rampY;
    // ↑ held for a tuck (or the swipe that popped you) is not a flip: let go and press again
    this.flipLock = true;
    this.trick = {
      spin: 0, spinVel: 0, pitch: 0, pitchVel: 0, grabT: 0,
      halfSpins: 0, flips: 0, flipDir: 0, jumped, pop, ramp: rampY, peak: this.pos.y, ticks: 0,
    };
    if (!jumped) this.events.push({ type: 'takeoff' });
    if (rampY > 0.3) this._squash(0.12, 0.36); // rolled off a kicker lip (terrain bumps stay calm)
  }

  _air(dt, input) {
    const tr = this.track;
    const T = this.trick;
    this.airT += dt;
    this.coyote = Math.max(0, this.coyote - dt);
    // late pop just after rolling off a lip (coyote time)
    if (this.coyote > 0 && !T.jumped) {
      let c = -1;
      if (this._legacy) { if (this._eJump) c = 0.35; }
      else if (this._eNow) c = 0.5;
      else if (this._eRel && (this.charging || this._eJump)) c = this.charge;
      if (c >= 0) {
        c = clamp(c, 0.12, 1);
        this.vel.y += T.ramp > 0.3 ? LIP_POP + LIP_POP_C * c : 3 + 2.5 * c;
        T.jumped = true; T.pop = true; this.coyote = 0;
        this.charge = 0; this.charging = false; this.jumpLock = true;
        this._eJump = this._eRel = this._eNow = false;
        this.events.push({ type: 'jump', pop: true, charge: c });
        this._squash(0.2 + 0.1 * c, 0.38);
      }
    }
    this.vel.y -= G_AIR * dt;
    const sp = this.speed;
    this.vel.multiplyScalar(1 - 0.0011 * sp * dt);
    this.pos.addScaledVector(this.vel, dt);
    T.peak = Math.max(T.peak, this.pos.y);

    // --- spin (Y) — hold to spin, release to let it finish to the next half turn
    const steer = input.steer || 0;
    if (Math.abs(steer) > 0.1) {
      T.spinVel += (steer * SPIN_V - T.spinVel) * Math.min(1, dt * 12);
    } else if (Math.abs(T.spinVel) > 0.2) {
      const next = Math.sign(T.spinVel) * Math.PI * Math.ceil(Math.abs(T.spin) / Math.PI - 0.08);
      const rem = next - T.spin;
      if (Math.sign(rem) !== Math.sign(T.spinVel) || Math.abs(rem) < 0.04) { T.spin = next; T.spinVel = 0; }
      else T.spinVel = Math.sign(T.spinVel) * Math.max(6, Math.abs(T.spinVel) * 0.985);
    }
    const prevHalf = Math.floor(Math.abs(T.spin) / Math.PI + 0.001);
    T.spin += T.spinVel * dt;
    const half = Math.floor(Math.abs(T.spin) / Math.PI + 0.001);
    if (half > prevHalf) { T.halfSpins = half; this.events.push({ type: 'trickTick', step: half }); }

    // --- flip (X) — up = front flip, down = back flip
    let fl = input.flip || 0;
    if (Math.abs(fl) < 0.1) this.flipLock = false;
    else if (this.flipLock) fl = 0;
    if (Math.abs(fl) > 0.1) {
      T.pitchVel += (clamp(fl, -1, 1) * FLIP_V - T.pitchVel) * Math.min(1, dt * 11);
    } else if (Math.abs(T.pitchVel) > 0.2) {
      const next = Math.sign(T.pitchVel) * TAU * Math.ceil(Math.abs(T.pitch) / TAU - 0.06);
      const rem = next - T.pitch;
      if (Math.sign(rem) !== Math.sign(T.pitchVel) || Math.abs(rem) < 0.05) { T.pitch = next; T.pitchVel = 0; }
      else T.pitchVel = Math.sign(T.pitchVel) * Math.max(5.2, Math.abs(T.pitchVel) * 0.985);
    }
    const prevFlip = Math.floor(Math.abs(T.pitch) / TAU + 0.12);
    T.pitch += T.pitchVel * dt;
    const flips = Math.floor(Math.abs(T.pitch) / TAU + 0.12);
    if (flips > prevFlip) { T.flips = flips; T.flipDir = Math.sign(T.pitch); this.events.push({ type: 'trickTick', step: 2 + flips }); }

    // --- grab
    if (input.grab) T.grabT += dt;
    this.grabbing = !!input.grab;

    // --- landing
    const g = tr.ground(this.pos.x, this.s);
    if (this.pos.y <= g) {
      this.pos.y = g;
      this._land();
    }
  }

  _land() {
    const tr = this.track;
    const T = this.trick;
    this._surface(this.pos.x, this.s, _n);
    const vn = this.vel.dot(_n);
    const impact = Math.max(0, -vn);
    this.vel.addScaledVector(_n, -vn);
    this.onGround = true;
    this.state = 'ride';
    const spinMis = distToMult(T.spin, Math.PI);
    const flipMis = distToMult(T.pitch, TAU);
    const ok = spinMis < 0.95 && flipMis < 0.85;
    const clean = spinMis < 0.22 && flipMis < 0.25;
    const spinDeg = Math.round(Math.abs(T.spin) / Math.PI) * 180;
    const flips = Math.round(Math.abs(T.pitch) / TAU);
    const res = {
      type: 'land', ok, clean, impact, airT: this.airT,
      spinDeg, flips, flipDir: Math.sign(T.pitch) || 1, grabT: T.grabT, pop: T.pop,
      height: T.peak - this.pos.y,
    };
    this.lastLanding = res;
    if (!ok) {
      this.events.push(res);
      this.crash('landing');
      this.vel.multiplyScalar(0.55);
      return;
    }
    // landing fakie: keep moving forward, the model spins round
    this.visSpin = wrapPi(T.spin);
    this.visPitch = 0;
    const hard = clamp(impact / 14, 0, 1), air = clamp(this.airT / 0.3, 0, 1);
    if (air > 0.2) this._squash(-(0.16 + 0.3 * hard) * air, 0.17 + 0.08 * hard); // squash by the impact, spring back
    const sp = this.speed;
    if (clean) {
      // stomped it: a push out of the landing and a quick squash
      if (this.airT > 0.35 && sp > 0.5) this.vel.multiplyScalar(Math.max(sp, Math.min(sp + CLEAN_BONUS, CLEAN_CAP)) / sp);
      if (this.airT > 0.25) this.compress = clamp(impact / 8, 0.5, 1);
    } else {
      // sketchy: scrub speed, wobble back to balance
      this.vel.multiplyScalar(0.85);
      this.wobbleT = 0.6;
      this.compress = 0.8;
    }
    res.boost = clean && this.airT > 0.35;
    this.trick = null;
    this.grabbing = false;
    this.edge *= 0.5;
    this.events.push(res);
  }

  /** visual pose: tilt to ground, heading, trick rotations, model anim */
  _pose(dt, input) {
    const g = this.rig.group;
    g.position.copy(this.pos);
    // smooth ground normal for the visual
    const target = this.onGround ? this.normal : _up;
    this.visNormal.lerp(target, Math.min(1, dt * (this.onGround ? 14 : 3))).normalize();
    _q1.setFromUnitVectors(_up, this.visNormal);
    // hockey stop: the skis swing across for show (the physics heading stays)
    const skidT = this.braking && this.onGround && this.speed > 3 ? this.skidSide * 1.1 : 0;
    this.skidVis += (skidT - this.skidVis) * Math.min(1, dt * (skidT ? 10 : 6));
    _q2.setFromAxisAngle(_up, -(this.yaw + this.skidVis));
    let spin = 0, pitch = 0;
    if (this.trick) { spin = this.trick.spin; pitch = this.trick.pitch; }
    else {
      this.visSpin += (0 - this.visSpin) * Math.min(1, dt * 9);
      spin = this.visSpin;
    }
    if (this.state === 'crash') {
      const k = 1 - Math.max(0, this.crashT) / 1.25;
      spin = Math.sin(k * 9) * 0.5; pitch = 0;
    }
    _q3.setFromAxisAngle(_up, -spin);
    _qt.setFromAxisAngle(_x, -pitch);
    g.quaternion.copy(_q1).multiply(_q2).multiply(_q3).multiply(_qt);

    const sp = this.speed;
    const ground = this.onGround && this.state === 'ride';
    let leanT = ground ? -this.edge * clamp(sp / 18, 0.3, 1) : 0;
    if (ground && this.sliding) leanT -= Math.sign(this.edge || this.skidSide) * 0.35;
    if (ground && this.braking) leanT -= this.skidSide * 0.3 * Math.abs(this.skidVis);
    if (this.wobbleT > 0) leanT += Math.sin(this.wobbleT * 28) * this.wobbleT * 1.2;
    this.lean += (leanT - this.lean) * Math.min(1, dt * 10);
    let crouchT = this.state === 'air' ? 0.55 : input.tuck ? 0.9 : input.brake ? 0.45 : clamp(sp / 35, 0.15, 0.5);
    if (ground && this.charging) crouchT = Math.max(crouchT, 0.45 + this.charge * 0.55);
    crouchT = Math.max(crouchT, this.compress);
    this.crouch += (crouchT - this.crouch) * Math.min(1, dt * (this.compress > 0 ? 18 : 8));
    this.rig.update(dt, {
      t: performance.now() / 1000,
      speed01: clamp(sp / 30, 0, 1),
      lean: this.lean,
      crouch: this.crouch,
      airborne: this.state === 'air',
      grab: !!(this.trick && this.grabbing),
      wave: !!this.waving,
      crashed: this.state === 'crash',
    });
    // squash & stretch on the root group (the bones keep their pose): volume kept, easeOutBack back to rest
    this.ssT += dt;
    // (a stretch holds through the launch: time runs squared, so it lets go late and snaps back)
    const x = this.ssT / this.ssDur;
    let a = x < 1 ? this.ssA * (1 - easeOutBack(this.ssA > 0 ? x * x : x)) : 0;
    if (ground && this.charging) a -= 0.1 * this.charge; // wind-up before the pop
    const wob = this.wobbleT > 0 ? Math.sin(this.wobbleT * 34) * this.wobbleT * 0.22 : 0; // sloppy landing, knocks
    const sy = 1 + a, sxz = 1 / Math.sqrt(Math.max(0.4, sy));
    g.scale.set(sxz * (1 + wob), sy, sxz * (1 - wob));
    // comic crash: he bounces where he fell, then hops back onto his skis
    if (this.state === 'crash') {
      const k = 1 - Math.max(0, this.crashT) / 1.25;
      g.position.y += Math.abs(Math.sin(k * Math.PI * 2.5)) * 0.7 * (1 - k) * (1 - k);
    } else if (this.hopT >= 0) {
      this.hopT += dt;
      const k = this.hopT / 0.34;
      if (k >= 1) this.hopT = -1; else g.position.y += Math.sin(k * Math.PI) * 0.4;
    }
    // blink while invulnerable
    g.visible = !(this.invuln > 0 && Math.floor(this.invuln * 12) % 2 === 1);
  }
}
