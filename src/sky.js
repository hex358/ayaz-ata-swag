import * as THREE from 'three';
import { PALETTES } from './config.js';
import { flat } from './geo.js';
import { toon, noInk, LOOK } from './post.js';
import { rng, TAU } from './util.js';

const raw = (hex, v = new THREE.Vector3()) => v.set(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
const ca = new THREE.Color();
const cb = new THREE.Color();
const va = new THREE.Vector3();
const vb = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

const SHADOW_R = 48; // half-side of the square the sun shadow covers, metres
const SHADOW_MAP = 1024;

// The far ranges of Ile Alatau: a ring of faceted ridges that travels with
// the camera. Foothills stand in front of the main crest; snow lies above a
// line wherever a face is not too steep to hold it.
function ranges(r) {
  const NA = 168;
  const ROWS = [0, 0.1, 0.24, 0.4, 0.56, 0.7, 0.84, 1]; // across the range, from its foot to its back
  // sharp tops and round saddles; whole numbers of waves close the ring
  const ridged = (waves) => {
    const ph = waves.map(() => r.range(0, TAU));
    return (a) => waves.reduce((s, f, k) => s + (1 - Math.abs(Math.sin((a * f) / 2 + ph[k]))) / (k + 1), 0) / 2.08;
  };
  const crest = ridged([3, 8, 17, 31]);
  const hills = ridged([5, 11, 23, 41]);
  const grid = [];
  for (let i = 0; i < NA; i++) {
    grid.push(
      ROWS.map((t, j) => {
        const a = ((i + (j ? r.range(-0.3, 0.3) : 0)) / NA) * TAU;
        const dist = 430 + 470 * t + r.range(-14, 14);
        const tent = (c, w) => Math.max(0, 1 - Math.abs(t - c) / w);
        // the range the piste looks at stands taller than the one behind
        const top = (165 + 200 * crest(a)) * (1 + 0.25 * Math.max(0, -Math.cos(a)));
        let h = (30 + 90 * hills(a)) * tent(0.24, 0.24) + top * tent(0.7, 0.5) ** 1.2;
        if (j && j !== 5 && j < ROWS.length - 1) h *= r.range(0.78, 1.12);
        return [Math.sin(a) * dist, h, Math.cos(a) * dist];
      })
    );
  }
  const pos = [];
  const col = [];
  const tri = (p, q, s) => {
    va.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    vb.set(s[0] - p[0], s[1] - p[1], s[2] - p[2]);
    const steep = va.cross(vb).normalize().y < 0.33;
    const h = (p[1] + q[1] + s[1]) / 3;
    ca.set(h > 125 + r.range(0, 45) && !steep ? 0xf3f7ff : h > 95 ? r.pick([0x5a78b0, 0x4d6aa2]) : r.pick([0x3d5690, 0x33497c]));
    for (const v of [p, q, s]) {
      pos.push(v[0], v[1] - 150, v[2]);
      col.push(ca.r, ca.g, ca.b);
    }
  };
  for (let i = 0; i < NA; i++) {
    for (let j = 0; j < ROWS.length - 1; j++) {
      const A = grid[i][j];
      const B = grid[(i + 1) % NA][j];
      const C = grid[(i + 1) % NA][j + 1];
      const D = grid[i][j + 1];
      if ((i + j) % 2) tri(A, D, B), tri(B, D, C);
      else tri(A, D, C), tri(A, C, B);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  // Lit as if the slopes lay flatter: a wall this steep would take almost no
  // light from the sky, and far snow has to read as bright as the piste.
  const n = flat(g).attributes.normal;
  for (let i = 0; i < n.count; i++) {
    va.set(n.getX(i) * 0.4, n.getY(i), n.getZ(i) * 0.4).normalize();
    n.setXYZ(i, va.x, va.y, va.z);
  }
  return g;
}

export class Sky {
  constructor(scene) {
    this.scene = scene;
    scene.fog = new THREE.Fog(0xffffff, 150, 450);

    // The dome is painted in flat bands with a dithered seam, and the sun is
    // a hard disc: no soft gradients anywhere.
    this.uni = {
      uTop: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() }, uHor: { value: new THREE.Vector3() },
      uSun: { value: new THREE.Vector3() }, uSunDir: { value: new THREE.Vector3() },
      uTime: LOOK.uTime, uAur: { value: 0 }, uAurA: { value: new THREE.Vector3(0.25, 1.0, 0.62) }, uAurB: { value: new THREE.Vector3(0.75, 0.35, 1.0) },
    };
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(900, 24, 12),
      new THREE.ShaderMaterial({
        uniforms: this.uni,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHor; uniform vec3 uSun; uniform vec3 uSunDir; uniform float uTime; uniform float uAur; uniform vec3 uAurA; uniform vec3 uAurB; varying vec3 vP;
          float bayer2(vec2 a){ a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
          float bayer4(vec2 a){ return bayer2(0.5 * a) * 0.25 + bayer2(a); }
          void main(){ vec3 n = normalize(vP);
            float h = clamp(n.y * 1.25 + 0.06, 0.0, 0.999);
            float b = floor(h * 7.0 + bayer4(gl_FragCoord.xy) * 0.9) / 7.0;
            vec3 c = b < 0.34 ? mix(uHor, uMid, b / 0.34) : mix(uMid, uTop, (b - 0.34) / 0.66);
            float s = dot(n, uSunDir);
            c = mix(c, uSun, step(0.9975, s) + 0.35 * step(0.994, s) * (1.0 - step(0.9975, s)));
            // Northern lights over the range ahead: curtains that sway and
            // shimmer, cut into the same flat dithered bands as the sky.
            if (uAur > 0.0) {
              float az = atan(n.x, -n.z);
              float w = sin(az * 3.0 + uTime * 0.11 + sin(az * 7.0 - uTime * 0.17) * 0.9);
              float hgt = n.y - (0.13 + 0.06 * w);
              float cur = step(0.0, hgt) * (1.0 - smoothstep(0.0, 0.2 + 0.08 * w, hgt));
              float rays = 0.55 + 0.45 * sin(az * 55.0 + w * 5.0 + uTime * 0.6);
              float a = cur * rays * smoothstep(-0.5, 0.4, -n.z) * uAur;
              a = floor(a * 4.0 + bayer4(gl_FragCoord.xy) * 0.95) / 4.0;
              c = mix(c, mix(uAurA, uAurB, smoothstep(0.03, 0.22, hgt)), min(1.0, a * 0.6));
            }
            gl_FragColor = vec4(c, 0.0); }`,
      })
    );
    this.dome.renderOrder = -10;

    const r = rng(2027);
    this.peaks = new THREE.Mesh(ranges(r), noInk(toon({ vertexColors: true, fog: false })));
    this.peaks.renderOrder = -9;

    const sp = [];
    for (let i = 0; i < 260; i++) {
      const a = r.range(0, Math.PI * 2);
      const e = r.range(0.12, 1.4);
      sp.push(Math.cos(a) * Math.cos(e) * 860, Math.sin(e) * 860, Math.sin(a) * Math.cos(e) * 860);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 1, sizeAttenuation: false, color: 0xffffff, transparent: true, fog: false, depthWrite: false }));
    this.stars.renderOrder = -9;

    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.castShadow = true;
    const sh = this.sun.shadow;
    sh.mapSize.set(SHADOW_MAP, SHADOW_MAP);
    sh.camera.left = sh.camera.bottom = -SHADOW_R;
    sh.camera.right = sh.camera.top = SHADOW_R;
    sh.camera.near = 1;
    sh.camera.far = 300;
    sh.bias = -0.001;
    sh.normalBias = 0.06;
    this.root = new THREE.Group();
    this.root.add(this.dome, this.peaks, this.stars);
    scene.add(this.root, this.hemi, this.sun, this.sun.target);
    this.dir = new THREE.Vector3();
    this.aur = 1;
    this.blend('dusk', 'dusk', 0);
  }

  // the weather of a run (spawner.js weather): how bright the northern lights are and their colours
  setWeather(w, colors) {
    this.aur = w.aurora;
    this.uni.uAurA.value.set(...colors[0]);
    this.uni.uAurB.value.set(...colors[1]);
    this.uni.uAur.value = this.stars.material.opacity * this.aur;
  }

  // mix two palettes: the delivery run slides from golden hour into night
  blend(aName, bName, t) {
    const A = PALETTES[aName];
    const B = PALETTES[bName];
    const mixRaw = (k, out) => out.copy(raw(A[k], va)).lerp(raw(B[k], vb), t);
    const mixCol = (k, out) => out.copy(ca.set(A[k])).lerp(cb.set(B[k]), t);
    mixRaw('top', this.uni.uTop.value);
    mixRaw('mid', this.uni.uMid.value);
    mixRaw('horizon', this.uni.uHor.value);
    mixRaw('disc', this.uni.uSun.value);
    mixCol('fog', this.scene.fog.color);
    mixCol('hemiSky', this.hemi.color);
    mixCol('hemiGround', this.hemi.groundColor);
    mixCol('sun', this.sun.color);
    this.hemi.intensity = A.hemiI + (B.hemiI - A.hemiI) * t;
    this.sun.intensity = A.sunI + (B.sunI - A.sunI) * t;
    this.dir.set(...A.sunDir).lerp(va.set(...B.sunDir), t).normalize();
    this.uni.uSunDir.value.copy(this.dir);
    this.stars.material.opacity = A.stars + (B.stars - A.stars) * t;
    this.uni.uAur.value = this.stars.material.opacity * this.aur;
    mixCol('rim', LOOK.uRim.value);
    LOOK.uPoolI.value = A.pool + (B.pool - A.pool) * t;
  }

  // focus is the point the shadows are centred on (a little ahead of the rider)
  update(camera, focus) {
    this.root.position.copy(camera.position);
    // Move the light in whole shadow texels, or hard shadow edges crawl.
    const texel = (2 * SHADOW_R) / SHADOW_MAP;
    const right = va.crossVectors(UP, this.dir).normalize();
    const up = vb.crossVectors(this.dir, right);
    const a = Math.round(focus.dot(right) / texel) * texel;
    const b = Math.round(focus.dot(up) / texel) * texel;
    const c = focus.dot(this.dir);
    const t = this.sun.target.position;
    t.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(this.dir, c);
    this.sun.position.copy(t).addScaledVector(this.dir, 140);
  }
}
