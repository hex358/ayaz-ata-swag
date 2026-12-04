// Particles: falling snow, ski spray, poofs, sparkles, confetti, fireworks.
import * as THREE from 'three';
import { PAL } from './palette.js';

const VERT = /* glsl */`
  attribute float size; attribute vec3 color; attribute float alpha;
  varying vec3 vColor; varying float vAlpha;
  uniform float uScale;
  void main(){
    vColor = color; vAlpha = alpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(size * uScale / -mv.z, 1.0, 14.0);
    gl_Position = projectionMatrix * mv;
  }`;
const FRAG = /* glsl */`
  varying vec3 vColor; varying float vAlpha;
  void main(){
    vec2 d = gl_PointCoord - 0.5;
    if (dot(d,d) > 0.25) discard;
    gl_FragColor = vec4(vColor, vAlpha);
  }`;

export class Particles {
  constructor(scene, cap, { additive = false } = {}) {
    this.cap = cap;
    this.n = 0;
    this.p = new Float32Array(cap * 3);
    this.v = new Float32Array(cap * 3);
    this.c = new Float32Array(cap * 3);
    this.sz = new Float32Array(cap);
    this.a = new Float32Array(cap);
    this.life = new Float32Array(cap);
    this.max = new Float32Array(cap);
    this.g = new Float32Array(cap);
    this.drag = new Float32Array(cap);
    const geo = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(this.c, 3).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.BufferAttribute(this.sz, 1).setUsage(THREE.DynamicDrawUsage);
    this.aAlpha = new THREE.BufferAttribute(this.a, 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.aPos);
    geo.setAttribute('color', this.aCol);
    geo.setAttribute('size', this.aSize);
    geo.setAttribute('alpha', this.aAlpha);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 300 } }, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mat.toneMapped = false;
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
    this._col = new THREE.Color();
  }

  emit(x, y, z, vx, vy, vz, { color = PAL.snow, size = 0.3, life = 0.8, g = 6, drag = 1.5, alpha = 1, bright = 1 } = {}) {
    let i = this.n;
    if (i >= this.cap) {
      // overwrite the oldest-ish particle
      i = Math.floor(Math.random() * this.cap);
    } else this.n++;
    const k = i * 3;
    this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z;
    this.v[k] = vx; this.v[k + 1] = vy; this.v[k + 2] = vz;
    this._col.set(color).multiplyScalar(bright);
    this.c[k] = this._col.r; this.c[k + 1] = this._col.g; this.c[k + 2] = this._col.b;
    this.sz[i] = size; this.a[i] = alpha; this.life[i] = life; this.max[i] = life; this.g[i] = g; this.drag[i] = drag;
  }

  update(dt, pxScale) {
    this.mat.uniforms.uScale.value = pxScale;
    let n = this.n;
    for (let i = 0; i < n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        // swap with last
        n--;
        const k = i * 3, l = n * 3;
        for (let j = 0; j < 3; j++) { this.p[k + j] = this.p[l + j]; this.v[k + j] = this.v[l + j]; this.c[k + j] = this.c[l + j]; }
        this.sz[i] = this.sz[n]; this.a[i] = this.a[n]; this.life[i] = this.life[n]; this.max[i] = this.max[n]; this.g[i] = this.g[n]; this.drag[i] = this.drag[n];
        i--;
        continue;
      }
      const k = i * 3;
      const dr = Math.max(0, 1 - this.drag[i] * dt);
      this.v[k] *= dr; this.v[k + 1] = this.v[k + 1] * dr - this.g[i] * dt; this.v[k + 2] *= dr;
      this.p[k] += this.v[k] * dt; this.p[k + 1] += this.v[k + 1] * dt; this.p[k + 2] += this.v[k + 2] * dt;
      const f = this.life[i] / this.max[i];
      this.a[i] = Math.min(1, f * 2.2);
    }
    this.n = n;
    this.points.geometry.setDrawRange(0, n);
    this.aPos.needsUpdate = true; this.aCol.needsUpdate = true; this.aSize.needsUpdate = true; this.aAlpha.needsUpdate = true;
  }

  clear() { this.n = 0; }
}

/** Falling snow in a box that wraps around the camera. */
export class Snowfall {
  constructor(scene, count = 1600) {
    const pos = new Float32Array(count * 3);
    const rnd = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 70;
      pos[i * 3 + 1] = Math.random() * 40;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 70;
      rnd[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('rnd', new THREE.BufferAttribute(rnd, 1));
    this.uniforms = { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uScale: { value: 300 }, uWind: { value: new THREE.Vector2(0.8, 0) }, uDensity: { value: 1 } };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`
        attribute float rnd; uniform float uTime, uScale, uDensity; uniform vec3 uCam; uniform vec2 uWind;
        varying float vA;
        void main(){
          vec3 p = position;
          float fall = 1.2 + rnd * 1.4;
          p.y -= uTime * fall;
          p.x += uTime * uWind.x + sin(uTime * (0.6 + rnd) + rnd * 30.0) * 0.8;
          p.z += uTime * uWind.y + cos(uTime * (0.5 + rnd) + rnd * 20.0) * 0.6;
          vec3 box = vec3(70.0, 40.0, 70.0);
          vec3 rel = p - uCam;
          rel = mod(rel + box * 0.5, box) - box * 0.5;
          vec3 wp = uCam + rel;
          vec4 mv = viewMatrix * vec4(wp, 1.0);
          gl_PointSize = clamp((0.07 + rnd * 0.05) * uScale / -mv.z, 1.0, 4.0);
          vA = step(rnd, uDensity) * smoothstep(34.0, 8.0, length(rel.xz)) * smoothstep(2.5, 6.0, -mv.z) * 0.9;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        varying float vA;
        void main(){ vec2 d = gl_PointCoord - 0.5; if (dot(d,d) > 0.25 || vA < 0.01) discard; gl_FragColor = vec4(1.0, 0.98, 0.95, vA); }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
    scene.add(this.points);
  }
  update(dt, camera, pxScale) {
    this.uniforms.uTime.value += dt;
    this.uniforms.uCam.value.copy(camera.position);
    this.uniforms.uScale.value = pxScale;
  }
}

/** One-call effects on top of two particle pools. */
export class FX {
  constructor(scene) {
    this.snow = new Particles(scene, 1400);
    this.glow = new Particles(scene, 1600, { additive: true });
    this.snowfall = new Snowfall(scene);
    this.fireworks = [];
  }

  spray(pos, vel, speed01, carve, powder) {
    const n = Math.round((speed01 * 1.5 + Math.abs(carve) * 3 + (powder ? 3 : 0)) * 0.8);
    for (let i = 0; i < n; i++) {
      const side = (Math.random() - 0.5) * 0.6;
      this.snow.emit(
        pos.x + side, pos.y + 0.1, pos.z + 0.6,
        -vel.x * 0.15 + (Math.random() - 0.5) * 3 - carve * 3, 1.5 + Math.random() * 2.5, -vel.z * 0.1 + Math.random() * 1.5,
        { size: 0.05 + Math.random() * 0.08, life: 0.3 + Math.random() * 0.25, g: 9, drag: 2.2, color: PAL.snow, alpha: 0.85 },
      );
    }
  }

  poof(p, n = 40, size = 0.45) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 5;
      this.snow.emit(p.x, p.y + 0.6, p.z, Math.cos(a) * r, 2 + Math.random() * 5, Math.sin(a) * r, { size: size * (0.6 + Math.random()), life: 0.7 + Math.random() * 0.6, g: 7, drag: 2.5 });
    }
  }

  land(p, hard) {
    const n = 14 + Math.round(hard * 26);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 4 * (0.5 + hard);
      this.snow.emit(p.x, p.y + 0.1, p.z, Math.cos(a) * r, 1 + Math.random() * 3, Math.sin(a) * r, { size: 0.25 + Math.random() * 0.3, life: 0.6, g: 8, drag: 2.5 });
    }
  }

  sparkle(p, color = PAL.tangerine, n = 10) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = 1.5 + Math.random() * 3;
      this.glow.emit(p.x, p.y, p.z, Math.cos(a) * r, 1 + Math.random() * 3, Math.sin(a) * r, { color, size: 0.07 + Math.random() * 0.07, life: 0.45 + Math.random() * 0.3, g: 3, drag: 2, bright: 2.0 });
    }
  }

  ring(p, n = 36) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.glow.emit(p.x + Math.cos(a) * 2.3, p.y + Math.sin(a) * 2.3, p.z, Math.cos(a) * 4, Math.sin(a) * 4, 2, { color: PAL.akshakar, size: 0.3, life: 0.6, g: 0, drag: 2.5, bright: 2.5 });
    }
  }

  confetti(p, n = 70) {
    const cols = [PAL.garlandA, PAL.garlandB, PAL.garlandC, PAL.garlandD, PAL.giftGold];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 3.5;
      this.glow.emit(p.x, p.y, p.z, Math.cos(a) * r, 4 + Math.random() * 5, Math.sin(a) * r, { color: cols[i % cols.length], size: 0.14 + Math.random() * 0.12, life: 1.4 + Math.random(), g: 6, drag: 1.4, bright: 1.6 });
    }
  }

  speedLines(camPos, fwd, speed01) {
    if (speed01 < 0.55) return;
    const n = Math.round((speed01 - 0.55) * 10);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 4;
      this.glow.emit(camPos.x + fwd.x * 14 + Math.cos(a) * r, camPos.y + fwd.y * 14 + Math.sin(a) * r * 0.6, camPos.z + fwd.z * 14, -fwd.x * 60, -fwd.y * 60, -fwd.z * 60, { color: 0xffffff, size: 0.05, life: 0.25, g: 0, drag: 0, bright: 0.6 });
    }
  }

  firework(p, color) {
    // shell goes up then bursts
    this.fireworks.push({ x: p.x, y: p.y, z: p.z, vy: 26 + Math.random() * 8, vx: (Math.random() - 0.5) * 4, vz: (Math.random() - 0.5) * 4, t: 1.1 + Math.random() * 0.4, color });
  }

  update(dt, camera, pxScale, onBurst) {
    for (let i = this.fireworks.length - 1; i >= 0; i--) {
      const f = this.fireworks[i];
      f.t -= dt; f.vy -= 14 * dt;
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      this.glow.emit(f.x, f.y, f.z, 0, -1, 0, { color: 0xffe0a0, size: 0.35, life: 0.35, g: 0, drag: 0, bright: 1.6 });
      if (f.t <= 0) {
        const n = 110;
        for (let k = 0; k < n; k++) {
          const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
          const sp = 13 + Math.random() * 4;
          this.glow.emit(f.x, f.y, f.z, r * Math.cos(a) * sp, u * sp, r * Math.sin(a) * sp, { color: f.color, size: 0.5, life: 1.4 + Math.random() * 0.6, g: 5, drag: 1.6, bright: 2.2 });
        }
        if (onBurst) onBurst(f);
        this.fireworks.splice(i, 1);
      }
    }
    this.snow.update(dt, pxScale);
    this.glow.update(dt, pxScale);
    this.snowfall.update(dt, camera, pxScale);
  }

  /** Power slide / hockey stop: a fan of snow thrown ahead and out to the outside of the slide. */
  skid(pos, vel, amount = 1, side = 1) {
    const sp = Math.hypot(vel.x, vel.z) || 1;
    const fx = vel.x / sp, fz = vel.z / sp;
    // outward: left of travel when sliding right (side > 0), right of travel when sliding left
    const ox = fz * side, oz = -fx * side;
    const n = Math.round(3 + amount * 7);
    for (let i = 0; i < n; i++) {
      const out = 3 + Math.random() * 5 * amount, fwd = sp * (0.35 + Math.random() * 0.3);
      this.snow.emit(
        pos.x + ox * 0.5 + (Math.random() - 0.5) * 0.6, pos.y + 0.15, pos.z + oz * 0.5 + (Math.random() - 0.5) * 0.6,
        fx * fwd + ox * out + (Math.random() - 0.5) * 2, 2 + Math.random() * 3.5 * amount, fz * fwd + oz * out + (Math.random() - 0.5) * 2,
        { size: 0.08 + Math.random() * 0.16, life: 0.45 + Math.random() * 0.4, g: 8, drag: 2.4, color: PAL.snow, alpha: 0.9 },
      );
    }
  }

  clear() { this.snow.clear(); this.glow.clear(); this.fireworks.length = 0; }

  dispose() {
    for (const pts of [this.snow.points, this.glow.points, this.snowfall.points]) {
      if (pts.parent) pts.parent.remove(pts);
      pts.geometry.dispose(); pts.material.dispose();
    }
  }
}
