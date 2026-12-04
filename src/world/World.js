// World = terrain chunks + forest + everything standing on the slope.
// Streams around the rider: builds ahead, drops behind.
import * as THREE from 'three';
import { PAL, mat, glow } from './palette.js';
import * as M from './models.js';
import { createNPC } from './characters.js';
import { SEG } from './Level.js';
import { mulberry32, clamp, smooth, vnoise } from './Track.js';
import { spruceParts, createRealSpruce, SPRUCE_H, treeParts, createTree } from './Trees.js';
import { MAPS } from './maps.js';

const CHUNK = 60;
const AHEAD = 460;
const BEHIND = 70;
const TREE_CAP = 1400;

const _n = new THREE.Vector3();
const _v = new THREE.Vector3();
const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

function radialTexture(inner = 'rgba(255,200,130,0.55)', outer = 'rgba(255,170,80,0)') {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, inner); gr.addColorStop(0.5, 'rgba(255,180,100,0.18)'); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function beamTexture() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 128, 0, 0);
  gr.addColorStop(0, 'rgba(255,205,120,0.55)'); gr.addColorStop(0.4, 'rgba(255,190,100,0.18)'); gr.addColorStop(1, 'rgba(255,180,90,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** A mine headframe (копёр): two slanted steel legs, a sheave wheel, a red star, the shaft house. */
function makeHeadframe() {
  const g = new THREE.Group();
  const steel = mat(PAL.rockDark), brick = mat(PAL.roofRed), red = glow(PAL.garlandA, 3);
  const leg = new THREE.CylinderGeometry(0.35, 0.5, 26, 6); leg.translate(0, 13, 0);
  for (const sx of [-1, 1]) {
    const l = new THREE.Mesh(leg, steel); l.position.set(sx * 3.5, 0, 0); l.rotation.z = sx * 0.12; g.add(l);
    const b = new THREE.Mesh(leg, steel); b.position.set(sx * 2.2, 0, 7); b.rotation.x = -0.45; b.rotation.z = sx * 0.08; b.scale.y = 0.9; g.add(b);
  }
  for (let y = 5; y < 25; y += 5) { const r = new THREE.Mesh(new THREE.BoxGeometry(7.5 - y * 0.12, 0.3, 0.3), steel); r.position.y = y; g.add(r); }
  const top = new THREE.Mesh(new THREE.BoxGeometry(5, 1.4, 3), steel); top.position.y = 25.5; g.add(top);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.18, 6, 18), steel); wheel.position.set(0, 27.5, 0.6); g.add(wheel);
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), red); star.scale.set(1, 1, 0.3); star.position.set(0, 31, 0.6); g.add(star);
  const house = new THREE.Mesh(new THREE.BoxGeometry(12, 8, 10), brick); house.position.set(0, 4, -4); g.add(house);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.6, 10.6), mat(PAL.snow)); roof.position.set(0, 8.3, -4); g.add(roof);
  for (let i = -1; i <= 1; i++) { const w = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.8, 0.1), glow(PAL.windowGlow, 2)); w.position.set(i * 3.4, 4.5, 1.05); g.add(w); }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

/** Okzhetpes-like granite stack: rounded boulders piled high (Burabay). */
function makeRockStack(h = 40, seed = 3) {
  const rnd = mulberry32(seed);
  const g = new THREE.Group();
  const rock = mat(0x8c8277), snow = mat(PAL.snow);
  let y = 0;
  for (let i = 0; i < 6; i++) {
    const r = (h / 5) * (1.1 - i * 0.12) * (0.8 + rnd() * 0.3);
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), rock);
    b.scale.set(1.2, 0.75, 1.0); b.position.set((rnd() - 0.5) * r * 0.5, y + r * 0.6, (rnd() - 0.5) * r * 0.5); b.rotation.y = rnd() * 6;
    g.add(b);
    const cap = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.75, 1), snow); cap.scale.set(1.25, 0.22, 1.05); cap.position.copy(b.position).add(new THREE.Vector3(0, r * 0.55, 0)); g.add(cap);
    y += r * 1.05;
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

function makeMarmot() {
  // a chubby steppe marmot (суыр) standing up — Karaganda's mascot
  const g = new THREE.Group();
  const fur = mat(PAL.woodLight), belly = mat(PAL.felt), dark = mat(PAL.woodDark);
  const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 0), fur); body.scale.set(1, 1.35, 0.9); body.position.y = 0.42; g.add(body);
  const tum = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), belly); tum.scale.set(1, 1.3, 0.6); tum.position.set(0, 0.4, 0.2); g.add(tum);
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), fur); head.position.set(0, 0.92, 0.04); g.add(head);
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 0), dark); ear.position.set(sx * 0.15, 1.08, 0); g.add(ear);
    const eye = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035, 0), mat(0x1a1a22)); eye.position.set(sx * 0.08, 0.96, 0.2); g.add(eye);
    const paw = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 0), dark); paw.position.set(sx * 0.12, 0.66, 0.27); g.add(paw);
  }
  const nose = new THREE.Mesh(new THREE.IcosahedronGeometry(0.04, 0), mat(0x3a2418)); nose.position.set(0, 0.9, 0.24); g.add(nose);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.scale.setScalar(1.3);
  return g;
}

/** Snow: PBR with procedural micro-relief, groomed corduroy on the piste and glints that catch the light. */
function makeSnowMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSnowW; varying vec2 vSnowUV;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvSnowW = (modelMatrix * vec4(transformed, 1.0)).xyz; vSnowUV = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vSnowW; varying vec2 vSnowUV;
        float sh2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float sn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(sh2(i), sh2(i + vec2(1, 0)), f.x), mix(sh2(i + vec2(0, 1)), sh2(i + vec2(1, 1)), f.x), f.y); }
        vec2 sgrad(vec2 p){ float e = 0.12; return vec2(sn(p + vec2(e, 0.0)) - sn(p - vec2(e, 0.0)), sn(p + vec2(0.0, e)) - sn(p - vec2(0.0, e))) / (2.0 * e); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec2 wp = vSnowW.xz;
          vec2 g = sgrad(wp * 0.55) * 0.22 + sgrad(wp * 2.3) * 0.07 + sgrad(wp * 9.0) * 0.025;
          // groomed corduroy on the piste: fine ridges along the run
          float cord = sin(vSnowUV.x * 10.5) * 0.06 * vSnowUV.y;
          vec3 pw = vec3(g.x + cord, 0.0, g.y);
          normal = normalize(normal + (viewMatrix * vec4(pw, 0.0)).xyz);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          // glitter: tiny ice crystals light up when they face the light and the camera
          vec2 cell = floor(vSnowW.xz * 38.0);
          float r = sh2(cell + floor(cameraPosition.xz * 0.8));
          float dcam = length(cameraPosition - vSnowW);
          float gl = step(0.9972, r) * smoothstep(34.0, 6.0, dcam) * smoothstep(2.0, 5.0, dcam);
          totalEmissiveRadiance += vec3(1.0, 0.97, 0.9) * gl * 1.4;
        }`);
  };
  return m;
}

export class World {
  constructor(scene, track, level, { t = (k) => k, quality = 1, map = MAPS.shymbulak } = {}) {
    this.scene = scene; this.track = track; this.level = level; this.t = t;
    this.map = map;
    this.treeKind = map.trees.kind;
    this.quality = quality;
    this.root = new THREE.Group(); scene.add(this.root);
    this.chunks = new Map();
    this.segs = new Map(); // seg index -> entities[]
    this.entities = [];
    this.time = 0;
    this.terrainMat = makeSnowMaterial();
    this.poolGeo = new THREE.PlaneGeometry(1, 1);
    this.poolMat = new THREE.MeshBasicMaterial({ map: radialTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 });
    this.beamGeo = new THREE.CylinderGeometry(1.4, 2.6, 70, 10, 1, true); this.beamGeo.translate(0, 35, 0);
    this.beamMat = new THREE.MeshBasicMaterial({ map: beamTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
    this.questBeamMat = this.beamMat.clone(); this.questBeamMat.color = new THREE.Color(0x9fe3ff);

    // forest instancing: detailed spruces near the rider (with shadows), simple ones far away
    this.treeSets = [];   // near LOD, 3 variants
    this.farSets = [];    // far LOD, 3 variants
    for (let v = 0; v < 3; v++) {
      this.treeSets.push(treeParts(this.treeKind, v).map(({ geometry, material }) => {
        const im = new THREE.InstancedMesh(geometry, material, 700);
        im.count = 0; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
        this.root.add(im);
        return im;
      }));
      this.farSets.push((this.treeKind === 'spruce' ? M.spruceInstanceParts(v) : treeParts(this.treeKind, v)).map(({ geometry, material }) => {
        const im = new THREE.InstancedMesh(geometry, material, TREE_CAP);
        im.count = 0; im.castShadow = false; im.frustumCulled = false;
        this.root.add(im);
        return im;
      }));
    }
    this.lastS = 0;
    const rockParts = M.rockInstanceParts();
    this.rockSet = rockParts.map(({ geometry, material }) => { const im = new THREE.InstancedMesh(geometry, material, 600); im.count = 0; im.frustumCulled = false; im.castShadow = true; this.root.add(im); return im; });

    // two warm point lights that hop to the nearest houses/lanterns
    this.lights = [0, 1].map(() => { const l = new THREE.PointLight(PAL.windowGlow, 0, 26, 1.6); this.root.add(l); return l; });

    // gondola: cabins pool
    this.cabins = [];
    for (let i = 0; i < 9; i++) { const c = M.createGondolaCabin(); this.root.add(c); this.cabins.push(c); }
    this.cableMat = new THREE.LineBasicMaterial({ color: 0x23262e });
    this.forestDirty = true;
    this.postGeo = new THREE.CylinderGeometry(0.12, 0.16, 5.8, 6); this.postGeo.translate(0, 2.9, 0);
  }

  // ---------------------------------------------------------------- terrain
  _buildTerrain(ci) {
    const tr = this.track;
    const s0 = ci * CHUNK;
    const us = [];
    for (let u = -140; u < -50; u += 6) us.push(u);
    for (let u = -50; u < 50; u += 1.6) us.push(u);
    for (let u = 50; u <= 140; u += 6) us.push(u);
    const rows = [];
    for (let s = s0; s <= s0 + CHUNK + 0.01; s += 2) rows.push(s);
    const nu = us.length, nr = rows.length;
    const pos = new Float32Array(nu * nr * 3);
    const nor = new Float32Array(nu * nr * 3);
    const col = new Float32Array(nu * nr * 3);
    const uv = new Float32Array(nu * nr * 2);
    const cSnow = new THREE.Color(PAL.snow), cPiste = new THREE.Color(PAL.snow).lerp(new THREE.Color(PAL.snowShade), 0.1);
    const cRock = new THREE.Color(PAL.rock), cRockD = new THREE.Color(PAL.rockDark);
    const tmp = new THREE.Color();
    const n = new THREE.Vector3();
    let k = 0;
    for (let r = 0; r < nr; r++) {
      const s = rows[r];
      const c = tr.cx(s);
      for (let q = 0; q < nu; q++) {
        const u = us[q];
        const x = c + u;
        const y = tr.terrainY(x, s);
        pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = -s;
        tr.normal(x, s, n);
        nor[k * 3] = n.x; nor[k * 3 + 1] = n.y; nor[k * 3 + 2] = n.z;
        const off = tr.offPiste(x, s);
        const pisteK = 1 - smooth(0, 2.5, off);
        const n1 = vnoise(x * 0.09, s * 0.09);
        tmp.copy(cSnow).lerp(cPiste, pisteK).multiplyScalar(0.97 + n1 * 0.05);
        if (off > 8 && n.y < 0.82) {
          const rk = smooth(0.82, 0.62, n.y) * smooth(0.45, 0.62, vnoise(x * 0.05 + 7, s * 0.05));
          tmp.lerp(n1 > 0.5 ? cRock : cRockD, rk);
        }
        col[k * 3] = tmp.r; col[k * 3 + 1] = tmp.g; col[k * 3 + 2] = tmp.b;
        uv[k * 2] = u; uv[k * 2 + 1] = pisteK; // lateral offset + how much it is groomed piste
        k++;
      }
    }
    const idx = [];
    for (let r = 0; r < nr - 1; r++) for (let q = 0; q < nu - 1; q++) {
      const a = r * nu + q, b = a + 1, c2 = a + nu, d = c2 + 1;
      idx.push(a, b, c2, b, d, c2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, this.terrainMat);
    mesh.receiveShadow = true;
    return mesh;
  }

  _buildForest(ci) {
    const tr = this.track;
    const rnd = mulberry32(tr.seed * 131 + ci * 7907);
    const s0 = ci * CHUNK;
    const trees = [], rocks = [], colliders = [];
    const N = Math.round(78 * this.quality * (this.map.trees.density ?? 1));
    for (let i = 0; i < N; i++) {
      const s = s0 + rnd() * CHUNK;
      const side = rnd() < 0.5 ? -1 : 1;
      const dist = 2.5 + Math.pow(rnd(), 1.5) * 95;
      const [wl, wr] = tr.halfWidths(s);
      const u = side > 0 ? wr + dist : -(wl + dist);
      const x = tr.cx(s) + u;
      if (this.level.finishS !== undefined && s > this.level.finishS - 40) continue;
      let blocked = false;
      for (const h of this.level.houses) {
        if (Math.abs(h.s - s) < 40 && Math.hypot(h.x - x, h.s - s) < 16) { blocked = true; break; }
      }
      if (blocked) continue;
      const y = tr.terrainY(x, s) - 0.3;
      const sc = (5.5 + rnd() * 8) / 8;
      const t = { x, y, z: -s, sc, rot: rnd() * 6.28, v: Math.floor(rnd() * 3) };
      trees.push(t);
      if (dist < 16) colliders.push({ x, z: -s, s, r: 0.75 * sc + 0.25, solid: true, kind: 'tree', top: y + sc * 8 });
      if (rnd() < 0.12) {
        const rs = 0.6 + rnd() * 1.6;
        const rx = x + (rnd() - 0.5) * 6, rsS = s + (rnd() - 0.5) * 6;
        rocks.push({ x: rx, y: tr.terrainY(rx, rsS) - 0.2, z: -rsS, sc: rs, rot: rnd() * 6.28 });
      }
    }
    return { trees, rocks, colliders };
  }

  _rebuildForestInstances() {
    const counts = [0, 0, 0], far = [0, 0, 0];
    let rc = 0;
    const sP = this.lastS;
    for (const ch of this.chunks.values()) {
      for (const t of ch.trees) {
        const ds = -t.z - sP;
        const near = ds > -80 && ds < 150;
        _q.setFromAxisAngle(_up, t.rot);
        if (near) {
          const idx = counts[t.v]++;
          if (idx >= 700) continue;
          _s.setScalar((t.sc * 8) / SPRUCE_H);
          _m4.compose(_v.set(t.x, t.y, t.z), _q, _s);
          for (const im of this.treeSets[t.v]) im.setMatrixAt(idx, _m4);
        } else {
          const idx = far[t.v]++;
          if (idx >= TREE_CAP) continue;
          _s.setScalar(this.treeKind === 'spruce' ? t.sc : (t.sc * 8) / SPRUCE_H);
          _m4.compose(_v.set(t.x, t.y, t.z), _q, _s);
          for (const im of this.farSets[t.v]) im.setMatrixAt(idx, _m4);
        }
      }
      for (const r of ch.rocks) {
        if (rc >= 600) break;
        _q.setFromAxisAngle(_up, r.rot); _s.set(r.sc, r.sc * 0.8, r.sc);
        _m4.compose(_v.set(r.x, r.y, r.z), _q, _s);
        for (const im of this.rockSet) im.setMatrixAt(rc, _m4);
        rc++;
      }
    }
    for (let v = 0; v < 3; v++) {
      for (const im of this.treeSets[v]) { im.count = Math.min(counts[v], 700); im.instanceMatrix.needsUpdate = true; }
      for (const im of this.farSets[v]) { im.count = Math.min(far[v], TREE_CAP); im.instanceMatrix.needsUpdate = true; }
    }
    for (const im of this.rockSet) { im.count = rc; im.instanceMatrix.needsUpdate = true; }
  }

  _buildGondola(ci) {
    // towers every 180 m on the left, cable between them
    const tr = this.track;
    const group = new THREE.Group();
    const s0 = ci * CHUNK, s1 = s0 + CHUNK;
    const towers = [];
    for (let k = Math.floor(s0 / 180) - 1; k <= Math.ceil(s1 / 180) + 1; k++) {
      const ts = k * 180;
      if (ts < 40) continue;
      if (this.level.finishS !== undefined && ts > this.level.finishS - 30) continue;
      towers.push(this.towerPos(ts));
    }
    for (const p of towers) {
      if (p.s >= s0 && p.s < s1) {
        const t = M.createGondolaTower(14);
        t.position.set(p.x, p.ground, -p.s);
        group.add(t);
      }
    }
    // cable segments that start in this chunk
    const pts = [];
    for (let i = 0; i < towers.length - 1; i++) {
      const a = towers[i], b = towers[i + 1];
      if (a.s < s0 || a.s >= s1) continue;
      for (const lane of [-2.25, 2.25]) {
        let prev = null;
        for (let f = 0; f <= 1.0001; f += 0.1) {
          const p = this.cableAt(a.s + (b.s - a.s) * f, lane);
          if (prev) pts.push(prev.x, prev.y, prev.z, p.x, p.y, p.z);
          prev = p;
        }
      }
    }
    if (pts.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      group.add(new THREE.LineSegments(g, this.cableMat));
    }
    return group;
  }

  /** garland between two posts `span` metres apart: built once per width, then cloned */
  _garland(span) {
    const key = Math.max(8, Math.round(span / 2) * 2);
    if (!this.garlands) this.garlands = new Map();
    if (!this.garlands.has(key)) {
      const pts = [];
      for (let k = 0; k <= 14; k++) { const f = k / 14; pts.push(new THREE.Vector3(key * f, -1.5 * 4 * f * (1 - f), 0)); }
      this.garlands.set(key, M.createStringLights(pts));
    }
    const c = this.garlands.get(key).clone();
    c.scale.x = span / key;
    return c;
  }

  towerPos(ts) {
    const tr = this.track;
    const u = -(tr.halfWidthBase(ts) + 13);
    const x = tr.cx(ts) + u;
    const ground = tr.terrainY(x, ts);
    return { s: ts, x, ground, top: ground + 14.2 };
  }

  cableAt(s, lane = 0) {
    const k = Math.floor(s / 180);
    const a = this.towerPos(Math.max(180, k * 180)), b = this.towerPos(Math.max(360, (k + 1) * 180));
    const f = clamp((s - a.s) / (b.s - a.s), 0, 1);
    const sag = 3.2 * 4 * f * (1 - f);
    return { x: a.x + (b.x - a.x) * f + lane, y: a.top + (b.top - a.top) * f - sag, z: -s };
  }

  // ---------------------------------------------------------------- entities
  _lightPool(x, y, z, size = 7, s = null) {
    const m = new THREE.Mesh(this.poolGeo, this.poolMat);
    const sS = s ?? -z;
    this.track.normal(x, sS, _n);
    m.position.set(x, y + 0.08, z);
    m.lookAt(x + _n.x, y + 0.08 + _n.y, z + _n.z);
    m.scale.setScalar(size);
    m.renderOrder = 2;
    return m;
  }

  _spawnSegment(i) {
    if (this.segs.has(i)) return;
    const items = this.level.segment(i);
    const list = [];
    const tr = this.track;
    for (const it of items) {
      const e = this._spawn(it);
      if (e) { list.push(e); this.entities.push(e); }
    }
    // lanterns along the piste edges every 45 m (cosy evening skiing)
    for (let s = i * SEG + 20; s < (i + 1) * SEG; s += 45) {
      if (this.level.finishS !== undefined && s > this.level.finishS + 20) break;
      const side = (Math.floor(s / 45) % 2) ? 1 : -1;
      const [wl, wr] = tr.halfWidths(s);
      if (this.level.nearHouse(s, 30)) continue;
      const u = side > 0 ? wr + 1.8 : -(wl + 1.8);
      const e = this._spawn({ type: 'lantern', s, u });
      if (e) { list.push(e); this.entities.push(e); }
    }
    // Karaganda: mine headframes stand beside the run
    if (this.map.headframes && i % 4 === 2) {
      const sH = i * SEG + 50;
      const side = (i / 4) % 2 ? 1 : -1;
      const [wl, wr] = tr.halfWidths(sH);
      const u = side > 0 ? wr + 22 : -(wl + 22);
      const hx = tr.cx(sH) + u;
      const hf = makeHeadframe();
      hf.position.set(hx, tr.terrainY(hx, sH) - 0.5, -sH); hf.rotation.y = side > 0 ? -0.5 : 0.5;
      this.root.add(hf);
      const e = { type: 'deco', s: sH, x: hx, y: 0, z: -sH, alive: true, r: 0, obj: hf, extra: [], dispose: () => hf.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }) };
      list.push(e); this.entities.push(e);
    }
    // festive garlands strung across the piste every other segment
    if (i % 2 === 1 && i > 0) {
      const sG = i * SEG + 70;
      const fin = this.level.finishS;
      if (!this.level.nearHouse(sG, 45) && !(fin !== undefined && sG > fin - 80)) {
        const [wl, wr] = tr.halfWidths(sG);
        const c = tr.cx(sG);
        const xL = c - wl - 1.2, xR = c + wr + 1.2;
        const yL = tr.terrainY(xL, sG), yR = tr.terrainY(xR, sG);
        const g = new THREE.Group();
        const span = Math.hypot(xR - xL, yR - yL);
        const lights = this._garland(span);
        lights.position.set(xL, yL + 5.6, -sG);
        lights.rotation.z = Math.atan2(yR - yL, xR - xL);
        g.add(lights);
        for (const [px, py] of [[xL, yL], [xR, yR]]) {
          const post = new THREE.Mesh(this.postGeo, mat(PAL.woodDark));
          post.position.set(px, py, -sG); post.castShadow = true;
          g.add(post);
        }
        this.root.add(g);
        const e = { type: 'deco', s: sG, x: c, y: yL, z: -sG, alive: true, r: 0, obj: g, extra: [] };
        list.push(e); this.entities.push(e);
      }
    }
    this.segs.set(i, list);
  }

  _despawnSegment(i) {
    const list = this.segs.get(i);
    if (!list) return;
    for (const e of list) this._removeObj(e);
    this.entities = this.entities.filter((e) => !list.includes(e));
    this.segs.delete(i);
  }

  _removeObj(e) {
    if (e.obj && e.obj.parent) e.obj.parent.remove(e.obj);
    if (e.extra) for (const o of e.extra) if (o.parent) o.parent.remove(o);
    if (e.dispose) e.dispose();
  }

  remove(e) { e.alive = false; this._removeObj(e); }

  _spawn(it) {
    const tr = this.track;
    const s = it.s;
    const x = it.x ?? (tr.cx(s) + (it.u || 0));
    const gy = tr.terrainY(x, s);
    const e = { type: it.type, it, s, x, y: gy, z: -s, alive: true, r: 1, extra: [] };
    let o = null;
    switch (it.type) {
      case 'tangerine': {
        o = M.createTangerine();
        e.baseY = gy + 0.9 + (it.lift || 0);
        e.y = e.baseY; e.r = 1.3; e.pickup = true; e.phase = Math.random() * 6;
        break;
      }
      case 'tree': {
        o = createTree(this.treeKind, it.h || 8, Math.floor(Math.random() * 3));
        o.rotation.y = Math.random() * 6.28;
        e.y = gy - 0.2; e.r = 1.0 + (it.h || 8) * 0.03; e.solid = true; e.top = gy + (it.h || 8);
        break;
      }
      case 'rock': {
        o = M.createRock(it.size || 1); o.rotation.y = Math.random() * 6;
        e.y = gy - 0.15; e.r = (it.size || 1) * 0.95; e.solid = true; e.top = gy + (it.size || 1) * 1.2;
        break;
      }
      case 'snowman': {
        o = M.createSnowman(true);
        e.r = 0.85; e.soft = true; e.top = gy + 2;
        break;
      }
      case 'pile': {
        o = M.createSnowPile(); e.r = 1.0; e.soft = true; e.top = gy + 1;
        break;
      }
      case 'kicker': {
        const r = { s0: s, x0: x, w: it.w, L: it.L, H: it.H };
        tr.addRamp(r);
        o = this._buildKicker(r);
        e.y = 0; e.ramp = r; e.r = 0;
        e.dispose = () => { for (const g of o.userData.own) g.dispose(); };
        break;
      }
      case 'ring': {
        o = M.createBoostRing();
        e.y = gy; e.ringY = gy + 2.75; e.r = 2.3; e.ring = true;
        break;
      }
      case 'gatepair': {
        o = new THREE.Group();
        const a = M.createFlag(it.color), b = M.createFlag(it.color);
        a.position.x = -3; b.position.x = 3;
        o.add(a, b);
        e.r = 3; e.gate = true;
        break;
      }
      case 'ratrak': {
        o = M.createRatrak(); o.rotation.y = Math.PI;
        e.r = 2.3; e.solid = true; e.top = gy + 3; e.speed = it.speed; e.move = 'up';
        break;
      }
      case 'skier': {
        const n = createNPC('skier'); o = n.group; e.npc = n;
        e.r = 0.8; e.soft = true; e.top = gy + 1.8; e.speed = it.speed; e.move = 'down'; e.u0 = it.u; e.phase = Math.random() * 6;
        break;
      }
      case 'fence': {
        const len = Math.abs(it.u1 - it.u0);
        o = M.createFence(len);
        const mid = (it.u0 + it.u1) / 2;
        e.x = tr.cx(s) + mid; e.y = tr.terrainY(e.x, s);
        o.rotation.y = 0;
        e.r = 0; e.fence = { x0: tr.cx(s) + Math.min(it.u0, it.u1), x1: tr.cx(s) + Math.max(it.u0, it.u1) }; e.solid = true; e.top = e.y + 1.4;
        break;
      }
      case 'lantern': {
        o = M.createLantern();
        e.r = 0.35; e.solid = true; e.top = gy + 3; e.lamp = true;
        const pool = this._lightPool(x, gy, -s, 8);
        this.root.add(pool); e.extra.push(pool);
        break;
      }
      case 'sign': {
        const txt = this.t(it.key);
        o = M.createSign(txt.split('\n'), { arrow: it.arrow || null });
        o.scale.setScalar(1.6);
        e.r = 0; // never blocks
        o.rotation.y = it.u > 0 ? -0.35 : 0.35;
        break;
      }
      case 'gate': {
        o = M.createGate(this.t(it.key));
        e.x = tr.cx(s); e.y = tr.terrainY(e.x, s);
        o.rotation.y = Math.atan(tr.dcx(s));
        e.r = 0; e.checkpoint = it.key;
        break;
      }
      case 'npc': {
        const n = createNPC(it.npc); o = n.group; e.npc = n;
        e.r = 0.6; e.soft = false; e.solid = false;
        o.rotation.y = Math.PI; // face up the slope, toward the rider
        break;
      }
      case 'quest': {
        if (it.item === 'puppy') { const p = M.createPuppy(); o = p.group; e.npc = p; }
        else o = M.createCarrot();
        e.r = 2.4; e.quest = it.item; e.baseY = gy + (it.item === 'carrot' ? 0.9 : 0);
        const beam = new THREE.Mesh(this.beamGeo, this.questBeamMat); beam.position.set(x, gy, -s); beam.scale.set(0.5, 0.35, 0.5);
        this.root.add(beam); e.extra.push(beam);
        break;
      }
      case 'house': return this._spawnHouse(it.house);
      case 'medeu': return this._spawnMedeu(it);
      default: return null;
    }
    if (!o) return null;
    o.position.set(e.x, e.y, e.z);
    if (it.type === 'kicker') o.position.set(0, 0, 0);
    this.root.add(o);
    e.obj = o;
    return e;
  }

  _buildKicker(r) {
    const tr = this.track;
    const g = new THREE.Group();
    const nx = 6, ns = 8;
    const pos = [];
    const P = [];
    for (let j = 0; j <= ns; j++) {
      const s = r.s0 + (j / ns) * r.L;
      const row = [];
      for (let i = 0; i <= nx; i++) {
        const x = r.x0 - r.w / 2 + (i / nx) * r.w;
        row.push([x, tr.terrainY(x, s) + tr.rampY(x, s) + 0.02, -s]);
      }
      P.push(row);
    }
    const quad = (a, b, c, d) => { pos.push(...a, ...b, ...c, ...b, ...d, ...c); };
    for (let j = 0; j < ns; j++) for (let i = 0; i < nx; i++) quad(P[j][i], P[j][i + 1], P[j + 1][i], P[j + 1][i + 1]);
    // lip face (front drop)
    const last = P[ns];
    for (let i = 0; i < nx; i++) {
      const a = last[i], b = last[i + 1];
      const a2 = [a[0], tr.terrainY(a[0], -a[2]) - 0.1, a[2]], b2 = [b[0], tr.terrainY(b[0], -b[2]) - 0.1, b[2]];
      pos.push(...a, ...b, ...a2, ...b, ...b2, ...a2);
    }
    // side walls
    for (const side of [0, nx]) {
      for (let j = 0; j < ns; j++) {
        const a = P[j][side], b = P[j + 1][side];
        const a2 = [a[0], tr.terrainY(a[0], -a[2]) - 0.1, a[2]], b2 = [b[0], tr.terrainY(b[0], -b[2]) - 0.1, b[2]];
        if (side === 0) pos.push(...a, ...a2, ...b, ...b, ...a2, ...b2); else pos.push(...a, ...b, ...a2, ...b, ...b2, ...a2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    const top = new THREE.Mesh(geo, mat(PAL.ice, { side: THREE.DoubleSide }));
    g.userData.own = [geo];
    top.receiveShadow = true; top.castShadow = true;
    g.add(top);
    // warm lip line + two little flags so it reads from far away
    const lipY = (x) => tr.terrainY(x, r.s0 + r.L) + tr.rampY(x, r.s0 + r.L - 0.01);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(r.w, 0.12, 0.25), glow(PAL.lantern, 1.4));
    g.userData.own.push(lip.geometry);
    lip.position.set(r.x0, lipY(r.x0) + 0.08, -(r.s0 + r.L) + 0.1);
    g.add(lip);
    for (const sx of [-1, 1]) {
      const f = M.createFlag(sx < 0 ? 'red' : 'blue');
      const fx = r.x0 + sx * (r.w / 2 + 0.4);
      f.position.set(fx, tr.terrainY(fx, r.s0 + r.L), -(r.s0 + r.L));
      g.add(f);
    }
    return g;
  }

  _spawnHouse(h) {
    const tr = this.track;
    let o;
    if (h.kind === 'yurt') o = M.createYurt();
    else if (h.kind === 'miner') o = M.createMinerHouse();
    else o = M.createChalet({ roof: h.roof || 'red', garland: true });
    o.position.set(h.x, h.y - 0.1, -h.s);
    o.rotation.y = h.rot;
    this.root.add(o);
    const e = { type: 'house', house: h, s: h.s, x: h.x, y: h.y, z: -h.s, alive: true, r: 4.2, solid: true, top: h.y + 6, obj: o, extra: [], door: h.door };
    // collider for the house body (smaller than the visual so the door stays reachable)
    e.r = 3.4;
    // light pools at the door and a beacon while the gift is still owed
    const pool = this._lightPool(h.door.x, h.door.y, h.door.z, 11);
    this.root.add(pool); e.extra.push(pool);
    if (!h.done) {
      const beam = new THREE.Mesh(this.beamGeo, this.beamMat);
      beam.position.set(h.x, h.y, -h.s);
      this.root.add(beam); e.extra.push(beam); e.beam = beam;
    }
    // lantern path from the piste edge to the door
    const [, , w0] = tr.halfWidths(h.s);
    const s0p = h.s - 20, x0p = tr.cx(s0p) + h.side * (w0 + 0.5);
    const s1p = -h.door.z, x1p = h.door.x;
    const dl = Math.hypot(x1p - x0p, s1p - s0p) || 1;
    const dx = (x1p - x0p) / dl, ds = (s1p - s0p) / dl;
    for (let k = 1; k <= 3; k++) {
      const f = k / 4;
      const px = x0p + (x1p - x0p) * f, ps = s0p + (s1p - s0p) * f;
      for (const off of [-2.6, 2.6]) {
        const lx = px - ds * off, ls = ps + dx * off;
        const l = M.createLantern();
        const ly = tr.terrainY(lx, ls);
        l.position.set(lx, ly, -ls); l.scale.setScalar(0.8);
        this.root.add(l); e.extra.push(l);
      }
    }
    if (h.kind === 'miner') {
      // «Где-где? В Караганде!» signpost with the marmot, Karaganda's symbol
      const sx = h.door.x - h.side * 3.2, ss = -h.door.z - 3;
      const sy = tr.terrainY(sx, ss);
      const sign = M.createSign(this.t('sign_karaganda').split('\n'), { arrow: null });
      sign.position.set(sx, sy, -ss); sign.rotation.y = h.rot * 0.6;
      this.root.add(sign); e.extra.push(sign);
      const marmot = makeMarmot();
      marmot.position.set(sx + 1.3, sy, -ss + 0.6); marmot.rotation.y = h.rot;
      this.root.add(marmot); e.extra.push(marmot);
    }
    if (h.snowman) {
      const sm = M.createSnowman(!!h.carrotGiven);
      const sx = h.door.x + h.side * -2.5, ss = -h.door.z + 2;
      sm.position.set(sx, tr.terrainY(sx, ss), -ss); sm.rotation.y = h.rot;
      this.root.add(sm); e.extra.push(sm); e.snowman = sm; e.snowmanPos = sm.position.clone();
    }
    e.isHouse = true;
    return e;
  }

  _spawnMedeu(it) {
    const tr = this.track;
    const s = it.s;
    const cx = tr.cx(s);
    const y = tr.terrainY(cx, s);
    const g = new THREE.Group();
    g.position.set(cx, y, -s);
    const ly = (lx, lz) => tr.terrainY(cx + lx, s - lz) - y; // local ground height
    // ice rink
    this.ownGeos = this.ownGeos || [];
    const rink = new THREE.Mesh(new THREE.CircleGeometry(16, 28), new THREE.MeshPhongMaterial({ color: PAL.ice, shininess: 90, specular: 0x8fb8d8, flatShading: true }));
    rink.rotation.x = -Math.PI / 2; rink.scale.set(1.7, 1, 1); rink.position.y = 0.06; rink.receiveShadow = true;
    g.add(rink);
    // glowing rim (dark until Ayaz Ata arrives)
    const lights = [];
    const bulb = new THREE.SphereGeometry(0.22, 5, 4);
    this.ownGeos.push(rink.geometry, bulb);
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const b = new THREE.Mesh(bulb, glow(i % 3 === 0 ? PAL.garlandA : i % 3 === 1 ? PAL.garlandB : PAL.garlandC, 2.2));
      b.position.set(Math.cos(a) * 16 * 1.7, 0.35, Math.sin(a) * 16);
      b.visible = false;
      g.add(b); lights.push(b);
    }
    const kind = it.kind || 'medeu';
    if (kind === 'lake') {
      // Burabay: a wide frozen lake, Okzhetpes and Zhumbaktas rising from the ice, pines around
      rink.scale.set(4.5, 3.2, 1);
      const okz = makeRockStack(44, 7); okz.position.set(-38, ly(-38, -95), -95); g.add(okz);
      const zhb = makeRockStack(16, 11); zhb.position.set(26, 0.1, -48); g.add(zhb);
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2, rr = 78 + (i % 3) * 9;
        const tx = Math.cos(a) * rr * 1.3, tz = Math.sin(a) * rr - 30;
        if (tz > 10) continue;
        const tr2 = createTree('pine', 13 + (i % 4) * 2, i % 3); tr2.position.set(tx, ly(tx, tz), tz); g.add(tr2);
      }
    } else if (kind === 'park') {
      // Karaganda: the park rink, a headframe with its red star, the Miners' Glory stele
      const hf = makeHeadframe(); hf.position.set(34, ly(34, -70), -70); hf.rotation.y = -0.4; g.add(hf);
      const stele = new THREE.Group();
      const ped = new THREE.Mesh(new THREE.BoxGeometry(3, 4, 3), mat(PAL.stone)); ped.position.y = 2; stele.add(ped);
      const fig = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 5, 8), mat(0x6b5a3a, { metalness: 0.6, roughness: 0.4 })); fig.position.y = 6.5; stele.add(fig);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 8), mat(0x6b5a3a, { metalness: 0.6, roughness: 0.4 })); head.position.y = 9.4; stele.add(head);
      const lampArm = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.4, 0.3), mat(0x6b5a3a, { metalness: 0.6, roughness: 0.4 })); lampArm.position.set(0.9, 9.6, 0); lampArm.rotation.z = -0.5; stele.add(lampArm);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), glow(PAL.windowGlow, 4)); lamp.position.set(1.5, 10.7, 0); stele.add(lamp);
      stele.position.set(-30, ly(-30, -40), -40); g.add(stele);
      const sign = M.createSign(this.t('sign_karaganda').split('\n'), { arrow: null }); sign.scale.setScalar(1.6); sign.position.set(16, ly(16, 22), 22); g.add(sign);
    }
    // eight floodlight masts like the real Medeu
    const mastGeo = new THREE.CylinderGeometry(0.25, 0.4, 22, 6); mastGeo.translate(0, 11, 0);
    const headGeo = new THREE.BoxGeometry(2.4, 1.2, 0.6);
    this.ownGeos.push(mastGeo, headGeo);
    for (let i = 0; i < (kind === 'lake' ? 0 : 8); i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const mx = Math.cos(a) * 36, mz = Math.sin(a) * 24;
      const my = ly(mx, mz);
      const mast = new THREE.Mesh(mastGeo, mat(PAL.rockDark)); mast.position.set(mx, my, mz); g.add(mast);
      const head = new THREE.Mesh(headGeo, glow(PAL.moon, 2.4)); head.position.set(mx, my + 22, mz); head.lookAt(0, 0, 0); head.visible = false; g.add(head);
      lights.push(head);
    }
    // repairs: orange fences with a sign (the rink is closed until 2027 — but not tonight)
    if (kind === 'medeu') for (const [fx, fz, ry] of [[-34, 22, 0.3], [34, 22, -0.3]]) {
      const f = M.createFence(10); f.position.set(fx, 0, fz); f.rotation.y = ry; g.add(f);
    }
    if (kind === 'medeu') {
      const works = M.createSign(this.t('sign_medeu_works').split('\n'), { arrow: null });
      works.position.set(-24, 0, 26); works.rotation.y = 0.4; g.add(works);
    }
    const tree = M.createNewYearTree(16);
    tree.position.set(0, ly(0, -24), -24);
    g.add(tree);
    const pool = this._lightPool(cx, y, -s - 24, 26, s + 24); this.root.add(pool);
    // people waiting
    const crowd = [];
    const kinds = ['akshakar', 'boy', 'girl', 'apa', 'skier', 'miner'];
    const spots = [[-3, 0, 19], [3, 0, 19.5], [-7.5, 0, 18], [7.5, 0, 18.5], [11, 0, 17], [-11, 0, 17]];
    kinds.forEach((k, i) => {
      const n = createNPC(k); const [sx, , sz] = spots[i]; n.group.position.set(sx, ly(sx, sz), sz); n.group.rotation.y = Math.PI; g.add(n.group); crowd.push(n);
    });
    // string lights around
    const pts = [];
    for (let i = 0; i <= 10; i++) { const a = Math.PI * (i / 10); pts.push(new THREE.Vector3(Math.cos(a) * 30, 5 + Math.sin(i * 1.7) * 0.4, -Math.sin(a) * 22 - 4)); }
    g.add(M.createStringLights(pts));
    for (const [lx, lz] of [[-30, 10], [30, 10], [-30, -18], [30, -18], [-12, 26], [12, 26]]) {
      const l = M.createLantern(); l.position.set(lx, ly(lx, lz), lz); g.add(l);
    }
    this.root.add(g);
    const e = { type: 'medeu', s, x: cx, y, z: -s, alive: true, r: 0, obj: g, extra: [pool], crowd, lights, treePos: new THREE.Vector3(cx, y + 8, -s - 24), rinkPos: new THREE.Vector3(cx, y, -s) };
    this.medeu = e;
    return e;
  }

  // ---------------------------------------------------------------- update
  update(dt, sPlayer, playerPos) {
    this.time += dt;
    this.lastS = sPlayer;
    const tr = this.track;
    tr.prune(sPlayer);
    // segments first (they register ramps/pockets before terrain needs them)
    const segA = Math.floor((sPlayer - BEHIND) / SEG), segB = Math.floor((sPlayer + AHEAD + 60) / SEG);
    for (let i = Math.max(0, segA); i <= segB; i++) this._spawnSegment(i);
    for (const i of [...this.segs.keys()]) if (i < segA - 1) this._despawnSegment(i);
    // chunks
    const cA = Math.floor((sPlayer - BEHIND) / CHUNK) - (sPlayer < BEHIND ? 1 : 0), cB = Math.floor((sPlayer + AHEAD) / CHUNK);
    let changed = false;
    for (let c = cA; c <= cB; c++) {
      if (this.chunks.has(c)) continue;
      const mesh = this._buildTerrain(c);
      this.root.add(mesh);
      const f = c >= -3 ? this._buildForest(c) : { trees: [], rocks: [], colliders: [] };
      const gondola = c >= 0 && this.map.gondola ? this._buildGondola(c) : null;
      if (gondola) this.root.add(gondola);
      this.chunks.set(c, { c, mesh, gondola, ...f });
      changed = true;
      break; // one chunk per frame keeps frames smooth
    }
    for (const [c, ch] of this.chunks) {
      if (c < cA - 1) {
        this.root.remove(ch.mesh); ch.mesh.geometry.dispose();
        if (ch.gondola) { this.root.remove(ch.gondola); ch.gondola.traverse((o) => { if (o.isLineSegments) o.geometry.dispose(); }); }
        this.chunks.delete(c); changed = true;
      }
    }
    if (changed) this._rebuildForestInstances();

    // animate entities
    const t = this.time;
    for (const e of this.entities) {
      if (!e.alive) continue;
      if (e.pickup) {
        e.obj.position.y = e.baseY + Math.sin(t * 3 + e.phase) * 0.15;
        e.obj.rotation.y = t * 2.4 + e.phase;
      } else if (e.move === 'up') {
        e.s -= e.speed * dt; e.z = -e.s;
        e.x = tr.cx(e.s) + e.it.u; e.y = tr.terrainY(e.x, e.s);
        e.obj.position.set(e.x, e.y, e.z);
        tr.normal(e.x, e.s, _n);
        e.obj.rotation.x = -Math.atan2(_n.z, _n.y) * 0.9;
      } else if (e.move === 'down') {
        if (Math.abs(e.s - sPlayer) < 260) {
          e.s += e.speed * dt; e.z = -e.s;
          e.x = tr.cx(e.s) + e.u0 + Math.sin(t * 0.9 + e.phase) * 4;
          e.y = tr.terrainY(e.x, e.s);
          e.obj.position.set(e.x, e.y, e.z);
          e.obj.rotation.y = Math.PI * 0 + Math.cos(t * 0.9 + e.phase) * -0.5;
        }
        if (e.npc) e.npc.update(dt, { t, happy: false, talking: false });
      } else if (e.npc) {
        e.npc.update(dt, { t, happy: !!e.happy, talking: false, running: false });
      } else if (e.quest === 'carrot') {
        e.obj.position.y = e.baseY + Math.sin(t * 3) * 0.2; e.obj.rotation.y = t * 2;
      }
      if (e.type === 'medeu') for (const n of e.crowd) n.update(dt, { t, happy: !!e.happy, talking: false });
    }

    // gondola cabins glide along the line
    const base = Math.floor((sPlayer - 120) / 60) * 60;
    for (let i = 0; i < this.cabins.length; i++) {
      if (!this.map.gondola) { this.cabins[i].visible = false; continue; }
      const c = this.cabins[i];
      const dir = i % 2 ? 1 : -1;
      const sC = base + i * 60 + ((t * 5 * dir) % 60 + 60) % 60;
      if (sC < 200 || (this.level.finishS !== undefined && sC > this.level.finishS - 40)) { c.visible = false; continue; }
      const p = this.cableAt(sC, dir * 2.25);
      c.visible = true;
      c.position.set(p.x, p.y, p.z);
      c.rotation.z = Math.sin(t * 1.3 + i) * 0.03;
    }

    // warm point lights: nearest lamps / houses ahead of the rider
    let best = [], bestD = [];
    for (const e of this.entities) {
      if (!e.alive || !(e.lamp || e.isHouse)) continue;
      const d = e.s - sPlayer;
      if (d < -10 || d > 90) continue;
      const score = Math.abs(d - 18) - (e.isHouse ? 30 : 0);
      best.push([score, e]);
    }
    best.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < this.lights.length; i++) {
      const L = this.lights[i];
      const it = best[i];
      if (it) {
        const e = it[1];
        if (e.isHouse) L.position.set(e.door.x, e.door.y + 2.2, e.door.z);
        else L.position.set(e.x, e.y + 2.6, e.z);
        L.intensity += ((e.isHouse ? 60 : 30) - L.intensity) * Math.min(1, dt * 3);
        L.distance = e.isHouse ? 22 : 16;
      } else L.intensity *= 0.9;
    }
  }

  /** Candidates around s for collision tests. */
  near(s, span = 14) {
    const out = [];
    for (const e of this.entities) if (e.alive && Math.abs(e.s - s) < span + (e.r || 0) + (e.fence ? 2 : 0)) out.push(e);
    const ci = Math.floor(s / CHUNK);
    for (const c of [ci - 1, ci, ci + 1]) {
      const ch = this.chunks.get(c);
      if (ch) for (const col of ch.colliders) if (Math.abs(col.s - s) < span) out.push(col);
    }
    return out;
  }

  dispose() {
    this.scene.remove(this.root);
    for (const ch of this.chunks.values()) {
      ch.mesh.geometry.dispose();
      if (ch.gondola) ch.gondola.traverse((o) => { if (o.isLineSegments) o.geometry.dispose(); });
    }
    for (const e of this.entities) if (e.dispose) e.dispose();
    if (this.medeu) this.medeu.obj.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    for (const set of this.treeSets) for (const im of set) im.dispose();
    for (const set of this.farSets) for (const im of set) im.dispose();
    for (const im of this.rockSet) im.dispose();
    for (const g of [this.poolGeo, this.beamGeo, this.postGeo, ...(this.ownGeos || [])]) g.dispose();
    this.poolMat.map.dispose(); this.poolMat.dispose();
    this.beamMat.map.dispose(); this.beamMat.dispose(); this.questBeamMat.dispose();
    this.terrainMat.dispose(); this.cableMat.dispose();
    for (const l of this.lights) l.dispose();
    // (re-rendering a disposed geometry simply re-uploads it, so shared model geometry stays safe)
    if (this.garlands) for (const gl of this.garlands.values()) gl.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  }
}
