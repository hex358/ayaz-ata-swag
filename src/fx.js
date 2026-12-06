import * as THREE from 'three';
import { lerp } from './util.js';

const VERT = `
attribute float size;
attribute vec4 pcolor;
uniform float uScale;
uniform vec2 uFade;
varying vec4 vC;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = size * uScale / max(0.5, -mv.z);
  vC = pcolor;
  vC.a *= 1.0 - smoothstep(uFade.x, uFade.y, -mv.z);
}`;
const FRAG = `
uniform float uShape;
varying vec4 vC;
float bayer2(vec2 a){ a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a){ return bayer2(0.5 * a) * 0.25 + bayer2(a); }
void main() {
  // Hard shapes only: a disc for snow and smoke, a diamond for lights.
  vec2 q = abs(gl_PointCoord - 0.5) * 2.0;
  if ((uShape > 0.5 ? q.x + q.y : length(q)) > 1.0) discard;
  // Fading is a screen-door dither, the way old consoles did transparency.
  if (uShape < 0.5 && vC.a < bayer4(gl_FragCoord.xy) + 0.04) discard;
  gl_FragColor = vec4(vC.rgb, uShape > 0.5 ? vC.a : 1.0);
}`;

class Pool {
  constructor(n, mat) {
    this.n = n;
    this.cur = 0;
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 4);
    this.size = new Float32Array(n);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n);
    this.par = new Float32Array(n * 5); // s0, s1, alpha, gravity, drag
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('pcolor', new THREE.BufferAttribute(this.col, 4));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
  }
  emit(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a = 1, grav = 0, drag = 0) {
    const i = this.cur;
    this.cur = (i + 1) % this.n;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.col.set([r, g, b, a], i * 4);
    this.par.set([s0, s1, a, grav, drag], i * 5);
    this.life[i] = this.max[i] = life;
    this.size[i] = s0;
  }
  update(dt) {
    const { pos, vel, col, size, life, max, par } = this;
    for (let i = 0; i < this.n; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      if (life[i] <= 0) {
        size[i] = 0;
        continue;
      }
      const t = 1 - life[i] / max[i];
      const k = Math.max(0, 1 - par[i * 5 + 4] * dt);
      vel[i * 3] *= k;
      vel[i * 3 + 1] = vel[i * 3 + 1] * k - par[i * 5 + 3] * dt;
      vel[i * 3 + 2] *= k;
      pos[i * 3] += vel[i * 3] * dt;
      pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
      pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      size[i] = lerp(par[i * 5], par[i * 5 + 1], t);
      col[i * 4 + 3] = par[i * 5 + 2] * (1 - t * t);
    }
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = a.pcolor.needsUpdate = a.size.needsUpdate = true;
  }
}

export class FX {
  constructor(scene) {
    this.scene = scene;
    this.shared = { uScale: { value: 600 }, uFade: { value: new THREE.Vector2(380, 470) } };
    const mat = (additive) =>
      new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: { ...this.shared, uShape: { value: additive ? 1 : 0 } },
        transparent: true,
        depthWrite: false,
        // colour only: alpha in the frame is the outline mask and stays as it was
        blending: THREE.CustomBlending,
        blendSrc: additive ? THREE.SrcAlphaFactor : THREE.OneFactor,
        blendDst: additive ? THREE.OneFactor : THREE.ZeroFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
      });
    this.matGlow = mat(true);
    this.soft = new Pool(1200, mat(false));
    this.add = new Pool(900, this.matGlow);
    this.hard = new Pool(400, mat(false));
    scene.add(this.soft.points, this.add.points, this.hard.points);

    // falling snow lives in a box that wraps around the camera
    this.flakeN = 520;
    this.flake = new Pool(this.flakeN, mat(false));
    for (let i = 0; i < this.flakeN; i++) {
      this.flake.pos.set([Math.random() * 70, Math.random() * 34, Math.random() * 90], i * 3);
      this.flake.col.set([1, 1, 1, 0.85], i * 4);
      this.flake.size[i] = 0.1 + Math.random() * 0.16;
      this.flake.vel.set([Math.random() - 0.5, -2 - Math.random() * 2, Math.random() - 0.5], i * 3);
    }
    this.flakeBase = this.flake.pos.slice();
    this.wind = 0; // sideways drift of the snow, from the weather of the run
    scene.add(this.flake.points);
    this.t = 0;
  }

  // static halos for lamps, windows and garlands: [x, y, z, size, r, g, b]
  glowPoints(lights) {
    const n = lights.length;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 4);
    const size = new Float32Array(n);
    lights.forEach((l, i) => {
      pos.set([l[0], l[1], l[2]], i * 3);
      col.set([l[4], l[5], l[6], 0.7], i * 4);
      size[i] = l[3] * 0.22;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('pcolor', new THREE.BufferAttribute(col, 4));
    g.setAttribute('size', new THREE.BufferAttribute(size, 1));
    const p = new THREE.Points(g, this.matGlow);
    p.frustumCulled = false;
    return p;
  }

  spray(x, y, z, dir, power) {
    const n = Math.ceil(power * 3);
    for (let i = 0; i < n; i++) {
      this.soft.emit(x + (Math.random() - 0.5) * 0.5, y + 0.1, z + Math.random() * 0.6, dir * (2 + Math.random() * 5) * power, 1.5 + Math.random() * 3.5 * power, 2 + Math.random() * 3, 0.45 + Math.random() * 0.3, 0.35, 1.3, 1, 1, 1, 0.75, 9, 1.5);
    }
  }
  puff(x, y, z, n = 18, s = 1) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28;
      const v = (1 + Math.random() * 4) * s;
      this.soft.emit(x, y + 0.3, z, Math.cos(a) * v, 1 + Math.random() * 4 * s, Math.sin(a) * v, 0.6 + Math.random() * 0.4, 0.5 * s, 2.2 * s, 1, 1, 1, 0.8, 6, 2);
    }
  }
  smoke(x, y, z) {
    this.soft.emit(x, y, z, 0.5 + Math.random() * 0.4, 1.3, 0.1, 3.2, 0.5, 2.6, 0.93, 0.9, 0.96, 0.4, -0.1, 0.2);
  }
  sparkle(x, y, z, r, g, b, n = 10, s = 1) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28;
      const e = Math.random() * 3.14 - 1.57;
      const v = (2 + Math.random() * 5) * s;
      this.add.emit(x, y, z, Math.cos(a) * Math.cos(e) * v, Math.sin(e) * v + 2, Math.sin(a) * Math.cos(e) * v, 0.4 + Math.random() * 0.4, 0.7 * s, 0.1, r, g, b, 1, 6, 2);
    }
  }
  confetti(x, y, z, n = 40) {
    const cols = [[0.89, 0.23, 0.18], [1, 0.77, 0.19], [1, 0.95, 0.86], [0.25, 0.82, 0.48], [0.29, 0.66, 1]];
    for (let i = 0; i < n; i++) {
      const c = cols[i % 5];
      const a = Math.random() * 6.28;
      const v = 2 + Math.random() * 5;
      this.hard.emit(x, y, z, Math.cos(a) * v, 4 + Math.random() * 6, Math.sin(a) * v, 1 + Math.random() * 0.8, 0.28, 0.2, c[0], c[1], c[2], 1, 9, 1.8);
    }
  }
  firework(x, y, z, r, g, b) {
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * 6.28;
      const e = Math.acos(2 * Math.random() - 1) - 1.57;
      const v = 16 + Math.random() * 6;
      this.add.emit(x, y, z, Math.cos(a) * Math.cos(e) * v, Math.sin(e) * v, Math.sin(a) * Math.cos(e) * v, 1.3 + Math.random() * 0.6, 3.2, 0.6, r, g, b, 1, 5, 1.6);
    }
  }

  update(dt, camera, viewH) {
    this.t += dt;
    this.shared.uScale.value = viewH / (2 * Math.tan((camera.fov * Math.PI) / 360));
    this.soft.update(dt);
    this.add.update(dt);
    this.hard.update(dt);
    const f = this.flake;
    const cx = camera.position.x - 35;
    const cy = camera.position.y - 12;
    const cz = camera.position.z - 75;
    const wrap = (v, m) => ((v % m) + m) % m;
    for (let i = 0; i < this.flakeN; i++) {
      const b = this.flakeBase;
      const j = i * 3;
      f.pos[j] = cx + wrap(b[j] + (f.vel[j] + this.wind) * this.t + Math.sin(this.t + i) * 0.6 - cx, 70);
      f.pos[j + 1] = cy + wrap(b[j + 1] + f.vel[j + 1] * this.t - cy, 34);
      f.pos[j + 2] = cz + wrap(b[j + 2] - cz, 90);
    }
    f.points.geometry.attributes.position.needsUpdate = true;
  }
}

// The line the board cuts into the snow.
export class Trail {
  constructor(scene, n = 56) {
    this.n = n;
    this.pts = [];
    this.pos = new Float32Array(n * 6);
    this.col = new Float32Array(n * 8);
    const idx = [];
    for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true }));
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.color = [0.55, 0.62, 0.9];
  }
  clear() {
    this.pts.length = 0;
  }
  push(x, y, z, px, pz, w, on) {
    this.pts.unshift([x - px * w, y, z - pz * w, x + px * w, y, z + pz * w, on ? 1 : 0]);
    if (this.pts.length > this.n) this.pts.pop();
  }
  update() {
    const [r, g, b] = this.color;
    for (let i = 0; i < this.n; i++) {
      const p = this.pts[i] || this.pts[this.pts.length - 1];
      if (!p) return;
      this.pos.set(p.slice(0, 6), i * 6);
      const a = i < this.pts.length ? p[6] * 0.5 * (1 - i / this.n) : 0;
      this.col.set([r, g, b, a, r, g, b, a], i * 8);
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.color.needsUpdate = true;
  }
}
