// Chase camera: sits behind the rider, widens FOV with speed, shakes on landings,
// pulls back in the air, can be handed a cinematic target (houses, Medeu).
import * as THREE from 'three';
import { clamp } from '../world/Track.js';

const _p = new THREE.Vector3();
const _l = new THREE.Vector3();
const _f = new THREE.Vector3();

export class CameraRig {
  constructor(camera, track) {
    this.cam = camera;
    this.track = track;
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.shakeT = 0; this.shakeA = 0;
    this.fov = 62;
    this.cine = null; // {pos, look, t}
    this.dir = new THREE.Vector3(0, 0, -1);
    this.roll = 0;
  }

  snap(player) {
    this.update(1, player, true);
  }

  shake(a = 0.4, t = 0.35) { this.shakeA = Math.max(this.shakeA, a); this.shakeT = Math.max(this.shakeT, t); }

  setCinematic(pos, look) { this.cine = { pos: pos.clone(), look: look.clone() }; }
  clearCinematic() { this.cine = null; }

  update(dt, player, instant = false) {
    const tr = this.track;
    const sp = player.speed;
    const s01 = clamp(sp / 32, 0, 1);
    // travel direction: blend velocity with the trail direction for stability
    if (sp > 1) _f.copy(player.vel).setY(0).normalize(); else _f.set(Math.sin(player.yaw), 0, -Math.cos(player.yaw));
    const trailYaw = Math.atan(tr.dcx(player.s + 10));
    _l.set(Math.sin(trailYaw), 0, -Math.cos(trailYaw));
    _f.lerp(_l, 0.35).normalize();
    this.dir.lerp(_f, instant ? 1 : Math.min(1, dt * 3.2)).normalize();

    const air = player.state === 'air';
    const back = 6.6 + s01 * 2.4 + (air ? 2.2 : 0);
    const up = 2.9 + s01 * 0.6 + (air ? 1.4 : 0);
    _p.copy(player.pos).addScaledVector(this.dir, -back);
    _p.y += up;
    // keep above the snow
    const g = tr.ground(_p.x, -_p.z) + 1.3;
    if (_p.y < g) _p.y = g;
    _l.copy(player.pos).addScaledVector(this.dir, 7 + s01 * 3);
    _l.y += 0.9 - s01 * 0.4;

    if (this.cine) { _p.copy(this.cine.pos); _l.copy(this.cine.look); }

    const kp = instant ? 1 : 1 - Math.exp(-dt * (this.cine ? 2.2 : 7.5));
    const kl = instant ? 1 : 1 - Math.exp(-dt * (this.cine ? 2.5 : 10));
    this.pos.lerp(_p, kp);
    this.look.lerp(_l, kl);

    this.cam.position.copy(this.pos);
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = this.shakeA * Math.max(0, this.shakeT) * 2.5;
      this.cam.position.x += (Math.random() - 0.5) * a;
      this.cam.position.y += (Math.random() - 0.5) * a;
    } else this.shakeA = 0;
    this.cam.lookAt(this.look);
    // lean the horizon a little into carves
    const rollT = this.cine ? 0 : -(player.lean || 0) * 0.06;
    this.roll += (rollT - this.roll) * Math.min(1, dt * 4);
    this.cam.rotateZ(this.roll);

    const fovT = this.cine ? 55 : 60 + s01 * 18 + (player.boostT > 0 ? 6 : 0);
    this.fov += (fovT - this.fov) * Math.min(1, dt * 3);
    if (Math.abs(this.cam.fov - this.fov) > 0.05) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); }
  }
}
