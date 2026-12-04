// Two thin grooves left in the snow behind the skis.
import * as THREE from 'three';
import { PAL } from './palette.js';

const N = 120;       // samples kept
const STEP = 0.7;    // metres between samples
const HALF = 0.05;   // groove half width
const GAP = 0.36;    // distance between the skis / 2

export class SkiTracks {
  constructor(scene) {
    this.pos = new Float32Array(N * 2 * 2 * 3); // N samples x 2 skis x 2 verts x xyz
    const idx = [];
    for (let ski = 0; ski < 2; ski++) {
      for (let i = 0; i < N - 1; i++) {
        const a = (ski * N + i) * 2, b = a + 2;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    this.attr = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.attr);
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 0.85, 0.95), transparent: true, blending: THREE.MultiplyBlending, premultipliedAlpha: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, side: THREE.DoubleSide, toneMapped: false }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
    this.samples = []; // {x,y,z,rx,rz,gap}
    this.last = null;
    this.broken = true;
  }

  update(player) {
    const p = player.pos;
    const grounded = player.onGround && player.state === 'ride';
    if (!grounded) { this.broken = true; return; }
    if (this.last && Math.hypot(p.x - this.last.x, p.z - this.last.z) < STEP) return;
    const yaw = player.yaw;
    const rx = Math.cos(yaw), rz = Math.sin(yaw); // right vector for facing (sin, 0, -cos)
    this.samples.push({ x: p.x, y: p.y + 0.03, z: p.z, rx, rz, gap: this.broken });
    this.broken = false;
    if (this.samples.length > N) this.samples.shift();
    this.last = { x: p.x, z: p.z };
    this._write();
  }

  _write() {
    const P = this.pos;
    const S = this.samples;
    for (let ski = 0; ski < 2; ski++) {
      const off = ski ? GAP : -GAP;
      for (let i = 0; i < N; i++) {
        const s = S[Math.min(i, S.length - 1)] || { x: 0, y: -9999, z: 0, rx: 1, rz: 0 };
        const k = ((ski * N + i) * 2) * 3;
        // collapse the quad that starts a new strip after a jump
        const w = s.gap || i >= S.length ? 0 : HALF;
        const cx = s.x + s.rx * off, cz = s.z + s.rz * off;
        P[k] = cx - s.rx * w; P[k + 1] = s.y; P[k + 2] = cz - s.rz * w;
        P[k + 3] = cx + s.rx * w; P[k + 4] = s.y; P[k + 5] = cz + s.rz * w;
      }
    }
    this.attr.needsUpdate = true;
  }

  reset() { this.samples.length = 0; this.last = null; this.broken = true; this._write(); }
}
