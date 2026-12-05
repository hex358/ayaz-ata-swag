// Chase camera: low and close behind the rider, looks into the turn and banks with the carve,
// widens FOV with speed, shakes on landings, pulls back in the air,
// can be handed a cinematic target (houses, Medeu).
// The offset to the rider rides on a spring-damper: a small overshoot after landings and kicks,
// a touch of lag in fast turns, the distance itself never stretches with speed.
import * as THREE from 'three';
import { clamp, smooth } from '../world/Track.js';

const _p = new THREE.Vector3();
const _l = new THREE.Vector3();
const _f = new THREE.Vector3();
const _s = new THREE.Vector3();

const BACK = 4.8, BACK_SPEED = 1.6, BACK_AIR = 1.4;
const UP = 1.9, UP_AIR = 0.5;
const CLEAR = 0.9; // never closer to the snow than this
const SPRING_W = 10;   // rad/s: how fast the offset follows
const SPRING_Z = 0.6;  // damping ratio: < 1 overshoots a little (~10 %)

export class CameraRig {
  constructor(camera, track) {
    this.cam = camera;
    this.track = track;
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.shakeT = 0; this.shakeA = 0;
    this.fov = 64;
    this.cine = null; // {pos, look, t}
    this.dir = new THREE.Vector3(0, 0, -1);
    this.roll = 0;
    this.side = 0;
    this.airK = 0;
    this.off = new THREE.Vector3(0, UP, BACK); // camera relative to the rider (spring)
    this.offVel = new THREE.Vector3();
    this.lookOff = new THREE.Vector3(0, 0.85, -6);
  }

  snap(player) {
    this.update(1, player, true);
  }

  shake(a = 0.4, t = 0.35) { this.shakeA = Math.max(this.shakeA, a); this.shakeT = Math.max(this.shakeT, t); }

  /** a punch into the spring: down (m/s) dips the camera, push (m/s) shoves it along the travel direction */
  kick(down = 1, push = 0) {
    if (this.cine) return;
    this.offVel.y -= down;
    if (push) this.offVel.addScaledVector(this.dir, push);
  }

  setCinematic(pos, look) { this.cine = { pos: pos.clone(), look: look.clone() }; }
  clearCinematic() { this.cine = null; }

  _clear(v, h) {
    const g = this.track.ground(v.x, -v.z) + h;
    if (v.y < g) v.y = g;
  }

  update(dt, player, instant = false) {
    const tr = this.track;
    const sp = player.speed;
    const s01 = smooth(8, 32, sp);
    // travel direction: velocity, steadied by the trail direction
    if (sp > 1) _f.copy(player.vel).setY(0).normalize(); else _f.set(Math.sin(player.yaw), 0, -Math.cos(player.yaw));
    const trailYaw = Math.atan(tr.dcx(player.s + 10));
    _l.set(Math.sin(trailYaw), 0, -Math.cos(trailYaw));
    _f.lerp(_l, 0.25).normalize();
    this.dir.lerp(_f, instant ? 1 : Math.min(1, dt * 5)).normalize();

    const air = player.state === 'air';
    this.airK += ((air ? 1 : 0) - this.airK) * (instant ? 1 : Math.min(1, dt * 4));
    const back = BACK + s01 * BACK_SPEED + this.airK * BACK_AIR;
    const up = UP + this.airK * UP_AIR;
    _p.copy(player.pos).addScaledVector(this.dir, -back);
    _p.y += up;
    this._clear(_p, CLEAR + 0.3);
    // look ahead, shifted toward the turn
    const edge = player.state === 'ride' && player.onGround ? (player.edge || 0) : 0;
    this.side += (edge - this.side) * (instant ? 1 : Math.min(1, dt * 5));
    _l.copy(player.pos).addScaledVector(this.dir, 6 + s01 * 3);
    _l.x += -this.dir.z * this.side * 3;
    _l.z += this.dir.x * this.side * 3;
    _l.y += 0.85 - s01 * 0.25;

    if (this.cine) {
      const kp = instant ? 1 : 1 - Math.exp(-dt * 2.2);
      const kl = instant ? 1 : 1 - Math.exp(-dt * 2.5);
      this.pos.lerp(this.cine.pos, kp);
      this.look.lerp(this.cine.look, kl);
      this.off.copy(this.pos).sub(player.pos);
      this.offVel.set(0, 0, 0);
      this.lookOff.copy(this.look).sub(player.pos);
    } else {
      // spring the offset, not the position: the distance stays put at any speed
      const kl = instant ? 1 : 1 - Math.exp(-dt * 12);
      _p.sub(player.pos);
      if (instant) { this.off.copy(_p); this.offVel.set(0, 0, 0); }
      else {
        const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
        for (let i = 0; i < n; i++) {
          _s.copy(_p).sub(this.off).multiplyScalar(SPRING_W * SPRING_W).addScaledVector(this.offVel, -2 * SPRING_Z * SPRING_W);
          this.offVel.addScaledVector(_s, h);
          this.off.addScaledVector(this.offVel, h);
        }
      }
      this.lookOff.lerp(_l.sub(player.pos), kl);
      this.pos.copy(player.pos).add(this.off);
      this.look.copy(player.pos).add(this.lookOff);
      // never inside the snow: at the lens and on the way to the rider
      this._clear(this.pos, CLEAR);
      const mx = (this.pos.x + player.pos.x) * 0.5, mz = (this.pos.z + player.pos.z) * 0.5;
      const my = (this.pos.y + player.pos.y + 1) * 0.5;
      const gm = tr.ground(mx, -mz) + 0.5;
      if (my < gm) this.pos.y += (gm - my) * 2;
    }

    this.cam.position.copy(this.pos);
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = this.shakeA * Math.max(0, this.shakeT) * 2.5;
      this.cam.position.x += (Math.random() - 0.5) * a;
      this.cam.position.y += (Math.random() - 0.5) * a;
    } else this.shakeA = 0;
    this.cam.lookAt(this.look);
    // bank with the carve
    const rollT = this.cine ? 0 : -this.side * 0.1;
    this.roll += (rollT - this.roll) * (instant ? 1 : Math.min(1, dt * 6));
    this.cam.rotateZ(this.roll);

    const fovT = this.cine ? 55 : 64 + s01 * 16 + (player.boostT > 0 ? 4 : 0);
    this.fov += (fovT - this.fov) * (instant ? 1 : Math.min(1, dt * 3));
    if (Math.abs(this.cam.fov - this.fov) > 0.05) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); }
  }
}
