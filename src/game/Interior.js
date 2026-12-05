// Inside a house: a warm dollhouse room, the host, a gift hand-over, two lines of talk.
import * as THREE from 'three';
import * as M from '../world/models.js';
import { createAyazAta, createNPC } from '../world/characters.js';
import { Particles } from '../world/FX.js';
import { PAL } from '../world/palette.js';
import { Halos } from '../world/Halos.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export class Interior {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(PAL.uiBrown).multiplyScalar(0.3);
    // a close-up dollhouse: gentle tilt-shift, sharp band on the faces
    this.scene.userData.look = { tilt: 0.2, focus: 0.55, vignette: 0.42 };
    this.camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 200);
    // lamp-warm key, plum shade: the toon ramp in palette.js bands them
    this.scene.add(new THREE.HemisphereLight(PAL.shadeGround, PAL.shadeSkyNight, 0.55));
    const key = new THREE.DirectionalLight(PAL.keyGold, 1.0); key.position.set(3, 6, 5); this.scene.add(key);
    this.scene.environmentIntensity = 0.2;
    this.rooms = {};
    this.guest = createAyazAta();
    this.scene.add(this.guest.group);
    this.gift = M.createGift('red');
    this.scene.add(this.gift);
    this.fx = new Particles(this.scene, 500, { additive: true });
    this.npc = null;
    this.active = false;
    this.t = 0;
  }

  _room(kind) {
    if (!this.rooms[kind]) {
      const r = M.createInteriorRoom(kind);
      // the ceiling lamp hangs right over the white dastarkhan: tame it so the table does not burn out
      r.group.traverse((o) => { if (o.isPointLight && o.position.y > 1.8) { o.intensity *= 0.3; o.decay = 2; } });
      this.rooms[kind] = r;
      this.scene.add(r.group);
      // soft halos round the lamp, candles, garland and window
      r.halos = new Halos(r.group, { strength: 0.22, fade: 0, scale: 0.35 });
      r.halos.add('room', [r.group]);
      r.halos.sync();
    }
    for (const k in this.rooms) this.rooms[k].group.visible = k === kind;
    return this.rooms[kind];
  }

  /** set up the scene for a house; the caller drives dialogue */
  /** warm image-based light for the PBR materials (built once) */
  ensureEnv(renderer) {
    if (this.scene.environment) return;
    const pm = new THREE.PMREMGenerator(renderer);
    const env = new RoomEnvironment();
    this.scene.environment = pm.fromScene(env, 0.04).texture;
    env.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    pm.dispose();
  }

  begin(house, { extraNPC = null } = {}) {
    const kind = house.kind === 'yurt' ? 'yurt' : 'chalet';
    const room = this._room(kind);
    this.room = room;
    const A = room.anchors;
    if (this.npc) this.scene.remove(this.npc.group);
    this.npc = createNPC(house.npc);
    this.npc.group.position.copy(A.npc);
    this.npc.group.lookAt(A.guest.x, A.npc.y, A.guest.z);
    this.npc.group.rotateY(Math.PI); // models face -Z
    this.scene.add(this.npc.group);
    this.guest.group.position.copy(A.guest);
    this.guest.group.lookAt(A.npc.x, A.guest.y, A.npc.z);
    this.guest.group.rotateY(Math.PI);
    this.guest.group.scale.setScalar(1);
    // a gift in Ayaz Ata's hands
    this.giftFrom = new THREE.Vector3().copy(A.guest).lerp(A.npc, 0.18).setY(A.guest.y + 1.0);
    this.giftTo = new THREE.Vector3().copy(A.npc).lerp(A.guest, 0.22).setY(A.npc.y + 0.75);
    this.gift.position.copy(this.giftFrom);
    this.gift.visible = true;
    this.giftT = -1;
    // frame the two people, not the whole room: halfway in from the room camera, at chest height
    const mid = new THREE.Vector3().addVectors(A.npc, A.guest).multiplyScalar(0.5);
    this.look = mid.clone().setY(mid.y + 1.25);
    this.camTo = A.camera.clone().lerp(this.look, 0.42).setY(this.look.y + 0.35);
    this.camFrom = this.camTo.clone().add(new THREE.Vector3(0.6, 0.3, 1.2));
    this.t = 0;
    this.happy = false;
    this.talking = false;
    this.active = true;
    this.fx.clear();
    this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
  }

  handOver() { this.giftT = 0; }

  update(dt, pxScale = 300) {
    if (!this.active) return;
    this.t += dt;
    const k = 1 - Math.exp(-this.t * 1.6);
    this.camera.position.lerpVectors(this.camFrom, this.camTo, k);
    this.camera.lookAt(this.look);
    if (this.giftT >= 0 && this.giftT < 1) {
      this.giftT = Math.min(1, this.giftT + dt / 0.7);
      const f = this.giftT;
      this.gift.position.lerpVectors(this.giftFrom, this.giftTo, f);
      this.gift.position.y += Math.sin(f * Math.PI) * 0.7;
      this.gift.rotation.y = f * 4;
      if (this.giftT >= 1) {
        this.happy = true;
        const p = this.giftTo;
        const cols = [PAL.garlandA, PAL.garlandB, PAL.garlandC, PAL.garlandD, PAL.giftGold];
        for (let i = 0; i < 80; i++) {
          const a = Math.random() * Math.PI * 2, r = 0.6 + Math.random() * 1.6;
          this.fx.emit(p.x, p.y + 0.4, p.z, Math.cos(a) * r, 2.5 + Math.random() * 3, Math.sin(a) * r, { color: cols[i % 5], size: 0.06 + Math.random() * 0.05, life: 1.4 + Math.random(), g: 4, drag: 1.2, bright: 1.6 });
        }
      }
    }
    this.room.update(dt, { t: this.t });
    this.npc.update(dt, { t: this.t, happy: this.happy, talking: this.talking });
    this.guest.update(dt, { t: this.t, speed01: 0, lean: 0, crouch: 0.05, airborne: false, grab: false, wave: this.t < 1.2, crashed: false });
    this.fx.update(dt, pxScale);
  }

  end() { this.active = false; }
}
