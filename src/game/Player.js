// Ayaz Ata on skis: arcade-real slope physics + air tricks.
// Heading yaw: 0 faces -Z (downhill); + turns toward +X. Facing f = (sin yaw, 0, -cos yaw).
import * as THREE from 'three';
import { clamp } from '../world/Track.js';

const G_GROUND = 9.8;
const G_AIR = 15.5;
const MAX_SPEED = 42;
const TAU = Math.PI * 2;

const _n = new THREE.Vector3();
const _f = new THREE.Vector3();
const _a = new THREE.Vector3();
const _d = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();
const _qt = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);
const _x = new THREE.Vector3(1, 0, 0);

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
    this.steerSm = 0;
    this.speedHold = 0;
  }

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
    this.events.push({ type: 'crash', reason });
    this.lastCrashReason = reason;
    return true;
  }

  bump(factor = 0.7) { this.vel.multiplyScalar(factor); }

  /** input: { steer -1..1, tuck, brake, jump (edge), jumpHeld, grab, flip -1..1 } */
  update(dt, input) {
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) this._step(h, input, i === 0);
    this._pose(dt, input);
  }

  _step(dt, input, first) {
    const tr = this.track;
    this.invuln = Math.max(0, this.invuln - dt);
    this.boostT = Math.max(0, this.boostT - dt);
    if (this.frozen) {
      // finish / cutscene: glide to a stop
      const sp = this.speed;
      if (sp > 0.01) this.vel.multiplyScalar(Math.max(0, sp - (this.frozenDecel || 6) * dt) / sp);
      this.pos.addScaledVector(this.vel, dt);
      this.pos.y = tr.ground(this.pos.x, this.s);
      return;
    }
    if (this.state === 'crash') {
      this.crashT -= dt;
      const sp = this.speed;
      if (sp > 0.01) this.vel.multiplyScalar(Math.max(0, sp - 18 * dt) / sp);
      this.pos.addScaledVector(this.vel, dt);
      const g = tr.ground(this.pos.x, this.s);
      if (this.pos.y > g + 0.05) { this.vel.y -= G_AIR * dt; } else { this.pos.y = g; if (this.vel.y < 0) this.vel.y = 0; }
      if (this.crashT <= 0) {
        this.state = 'ride'; this.onGround = true; this.invuln = 1.6;
        this.yaw = Math.atan(tr.dcx(this.s));
        this.pos.y = tr.ground(this.pos.x, this.s);
        const sp2 = Math.max(6, this.speed);
        this.vel.set(Math.sin(this.yaw) * sp2, 0, -Math.cos(this.yaw) * sp2);
        this.events.push({ type: 'recover' });
      }
      return;
    }
    if (this.onGround) this._ground(dt, input, first);
    else this._air(dt, input, first);
  }

  _ground(dt, input, first) {
    const tr = this.track;
    const s = this.s;
    tr.normal(this.pos.x, s, _n);
    this.normal.copy(_n);
    let sp = this.speed;

    // --- steering
    const trailYaw = Math.atan(tr.dcx(s));
    const turnRate = 2.5 - clamp(sp / 30, 0, 1) * 0.9;
    this.steerSm += (input.steer - this.steerSm) * Math.min(1, dt * 12);
    this.yaw += this.steerSm * turnRate * dt;
    if (Math.abs(input.steer) < 0.05) {
      // relax toward the fall line so hands-off riding stays on the piste
      const dy = wrapPi(trailYaw - this.yaw);
      this.yaw += dy * Math.min(1, dt * 0.55);
    }
    const lim = 1.3;
    this.yaw = trailYaw + clamp(wrapPi(this.yaw - trailYaw), -lim, lim);

    // --- gravity along the surface
    _a.set(0, -G_GROUND, 0);
    _a.addScaledVector(_n, -_a.dot(_n));
    this.vel.addScaledVector(_a, dt);
    this.vel.addScaledVector(_n, -this.vel.dot(_n));
    sp = this.speed;

    // --- carving: velocity turns toward the skis
    _f.set(Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _f.addScaledVector(_n, -_f.dot(_n)).normalize();
    if (sp > 0.3) {
      _d.copy(this.vel).divideScalar(sp);
      const grip = input.brake ? 2.5 : 6.5;
      const k = 1 - Math.exp(-grip * dt);
      const cosA = clamp(_d.dot(_f), -1, 1);
      const sinA = Math.sqrt(1 - cosA * cosA);
      _d.lerp(_f, k).normalize();
      sp = Math.max(0, sp - sp * sinA * k * 0.28);
      this.vel.copy(_d).multiplyScalar(sp);
      this.carve = clamp(sinA * 2.2, 0, 1) * Math.sign(this.steerSm || 0.0001);
    } else this.carve = 0;

    // --- friction & air drag
    const off = tr.offPiste(this.pos.x, s);
    this.powder = off > 0.5;
    let drag = input.tuck ? 0.0026 : 0.0039;
    let mu = 0.035;
    if (this.powder) { drag += 0.006; mu += 0.12; }
    let decel = mu * G_GROUND + drag * sp * sp + (input.brake ? 8.5 : 0);
    if (this.boostT > 0) decel -= 13;
    sp = clamp(sp - decel * dt, 0, MAX_SPEED);
    // skating push when slow (flats, after a stop)
    if (sp < 5.5 && !input.brake) sp += 3.2 * dt;
    if (sp > 0.001) {
      if (this.speed > 0.001) this.vel.multiplyScalar(sp / this.speed);
      else this.vel.copy(_f).multiplyScalar(sp);
    }

    // --- jump
    this.coyote = 0.12;
    if (input.jump) { this._jump(_n, input); return; }

    // --- move + stick to ground or take off
    this.pos.addScaledVector(this.vel, dt);
    const g = tr.ground(this.pos.x, this.s);
    const gap = this.pos.y - g;
    const snap = 0.22 + sp * 0.012;
    if (gap > snap) {
      this._takeoff(false);
    } else {
      this.pos.y = g;
    }
  }

  _jump(n, input) {
    const tr = this.track;
    // pop: stronger when on the lip of a ramp
    const onRamp = tr.rampY(this.pos.x, this.s) > 0.3;
    const pop = 5.6 + (onRamp ? 3.2 : 0);
    this.vel.addScaledVector(n, pop * 0.75);
    this.vel.y += pop * 0.35;
    this.pos.addScaledVector(n, 0.12);
    this.events.push({ type: 'jump', pop: onRamp });
    this._takeoff(true, onRamp);
  }

  _takeoff(jumped, pop = false) {
    this.onGround = false;
    this.state = 'air';
    this.airT = 0;
    this.trick = {
      spin: 0, spinVel: 0, pitch: 0, pitchVel: 0, grabT: 0,
      halfSpins: 0, flips: 0, flipDir: 0, jumped, pop, peak: this.pos.y, ticks: 0,
    };
    if (!jumped) this.events.push({ type: 'takeoff' });
  }

  _air(dt, input, first) {
    const tr = this.track;
    const T = this.trick;
    this.airT += dt;
    this.coyote = Math.max(0, this.coyote - dt);
    // late jump (coyote time) off a lip
    if (input.jump && this.coyote > 0 && !T.jumped) {
      this.vel.y += 5.2; T.jumped = true; T.pop = true; this.events.push({ type: 'jump', pop: true }); this.coyote = 0;
    }
    this.vel.y -= G_AIR * dt;
    const sp = this.speed;
    this.vel.multiplyScalar(1 - 0.0011 * sp * dt);
    // a touch of air control
    const lat = input.steer * 0 ;
    this.pos.addScaledVector(this.vel, dt);
    T.peak = Math.max(T.peak, this.pos.y);

    // --- spin (Y) — hold to spin, release to let it finish to the next half turn
    const spinTarget = input.steer * 10.0;
    if (Math.abs(input.steer) > 0.1) {
      T.spinVel += (spinTarget - T.spinVel) * Math.min(1, dt * 10);
    } else if (Math.abs(T.spinVel) > 0.2) {
      const next = Math.sign(T.spinVel) * Math.PI * Math.ceil(Math.abs(T.spin) / Math.PI - 0.08);
      const rem = next - T.spin;
      if (Math.sign(rem) !== Math.sign(T.spinVel) || Math.abs(rem) < 0.04) { T.spin = next; T.spinVel = 0; }
      else T.spinVel = Math.sign(T.spinVel) * Math.max(4.5, Math.abs(T.spinVel) * 0.98);
    }
    const prevHalf = Math.floor(Math.abs(T.spin) / Math.PI + 0.001);
    T.spin += T.spinVel * dt;
    const half = Math.floor(Math.abs(T.spin) / Math.PI + 0.001);
    if (half > prevHalf) { T.halfSpins = half; this.events.push({ type: 'trickTick', step: half }); }

    // --- flip (X) — up = front flip, down = back flip
    const fl = input.flip;
    if (Math.abs(fl) > 0.1) {
      T.pitchVel += (fl * 7.8 - T.pitchVel) * Math.min(1, dt * 9);
    } else if (Math.abs(T.pitchVel) > 0.2) {
      const next = Math.sign(T.pitchVel) * TAU * Math.ceil(Math.abs(T.pitch) / TAU - 0.06);
      const rem = next - T.pitch;
      if (Math.sign(rem) !== Math.sign(T.pitchVel) || Math.abs(rem) < 0.05) { T.pitch = next; T.pitchVel = 0; }
      else T.pitchVel = Math.sign(T.pitchVel) * Math.max(4.2, Math.abs(T.pitchVel) * 0.98);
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
    tr.normal(this.pos.x, this.s, _n);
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
    // soften speed a bit on hard impact
    if (impact > 9) this.vel.multiplyScalar(0.93);
    this.trick = null;
    this.grabbing = false;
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
    _q2.setFromAxisAngle(_up, -this.yaw);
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
    const leanT = this.onGround ? -this.steerSm * clamp(sp / 18, 0.3, 1) : 0;
    this.lean += (leanT - this.lean) * Math.min(1, dt * 8);
    const crouchT = this.state === 'air' ? 0.55 : input.tuck ? 0.9 : input.brake ? 0.35 : clamp(sp / 35, 0.15, 0.5);
    this.crouch += (crouchT - this.crouch) * Math.min(1, dt * 6);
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
    // blink while invulnerable
    g.visible = !(this.invuln > 0 && Math.floor(this.invuln * 12) % 2 === 1);
  }
}
