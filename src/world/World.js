// World = terrain chunks + forest + everything standing on the slope.
// Streams around the rider: builds ahead, drops behind.
import * as THREE from 'three';
import { PAL, mat, glow } from './palette.js';
import * as M from './models.js';
import { SEG } from './Level.js';
import { mulberry32, clamp, smooth, vnoise } from './Track.js';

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

export class World {
  constructor(scene, track, level, { t = (k) => k, quality = 1 } = {}) {
    this.scene = scene; this.track = track; this.level = level; this.t = t;
    this.quality = quality;
    this.root = new THREE.Group(); scene.add(this.root);
    this.chunks = new Map();
    this.segs = new Map(); // seg index -> entities[]
    this.entities = [];
    this.time = 0;
    this.terrainMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.poolGeo = new THREE.PlaneGeometry(1, 1);
    this.poolMat = new THREE.MeshBasicMaterial({ map: radialTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 });
    this.beamGeo = new THREE.CylinderGeometry(1.4, 2.6, 70, 10, 1, true); this.beamGeo.translate(0, 35, 0);
    this.beamMat = new THREE.MeshBasicMaterial({ map: beamTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
    this.questBeamMat = this.beamMat.clone(); this.questBeamMat.color = new THREE.Color(0x9fe3ff);

    // forest instancing (3 variants x parts)
    this.treeSets = [];
    for (let v = 0; v < 3; v++) {
      const parts = M.spruceInstanceParts(v).map(({ geometry, material }) => {
        const im = new THREE.InstancedMesh(geometry, material, TREE_CAP);
        im.count = 0; im.castShadow = true; im.receiveShadow = false; im.frustumCulled = false;
        this.root.add(im);
        return im;
      });
      this.treeSets.push(parts);
    }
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
    for (let u = -130; u < -46; u += 7) us.push(u);
    for (let u = -46; u < 46; u += 2.3) us.push(u);
    for (let u = 46; u <= 130; u += 7) us.push(u);
    const rows = [];
    for (let s = s0; s <= s0 + CHUNK + 0.01; s += 2.5) rows.push(s);
    const P = []; // grid of [x,y,z]
    for (const s of rows) {
      const c = tr.cx(s);
      const row = [];
      for (const u of us) { const x = c + u; row.push([x, tr.terrainY(x, s), -s]); }
      P.push(row);
    }
    const pos = new Float32Array((rows.length - 1) * (us.length - 1) * 6 * 3);
    const col = new Float32Array(pos.length);
    const cSnow = new THREE.Color(PAL.snow), cPiste = new THREE.Color(PAL.snow).lerp(new THREE.Color(PAL.snowShade), 0.12);
    const cShade = new THREE.Color(PAL.snowShade), cRock = new THREE.Color(PAL.rock), cRockD = new THREE.Color(PAL.rockDark);
    const tmp = new THREE.Color();
    let k = 0;
    const tri = (a, b, c2) => {
      const cxm = (a[0] + b[0] + c2[0]) / 3, czm = (a[2] + b[2] + c2[2]) / 3;
      const sm = -czm;
      // face normal y
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c2[0] - a[0], vy = c2[1] - a[1], vz = c2[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const ln = Math.hypot(nx, ny, nz) || 1;
      const ty = Math.abs(ny / ln);
      const off = tr.offPiste(cxm, sm);
      const n1 = vnoise(cxm * 0.11, sm * 0.11);
      if (off <= 0) {
        tmp.copy(cPiste).multiplyScalar(0.97 + n1 * 0.05);
      } else {
        tmp.copy(cSnow).lerp(cShade, clamp((0.92 - ty) * 1.6, 0, 0.55));
        if (off > 9 && ty < 0.8 && vnoise(cxm * 0.05 + 7, sm * 0.05) > 0.52) tmp.copy(n1 > 0.5 ? cRock : cRockD);
      }
      for (const p of [a, b, c2]) {
        pos[k] = p[0]; pos[k + 1] = p[1]; pos[k + 2] = p[2];
        col[k] = tmp.r; col[k + 1] = tmp.g; col[k + 2] = tmp.b; k += 3;
      }
    };
    for (let r = 0; r < rows.length - 1; r++) {
      for (let q = 0; q < us.length - 1; q++) {
        const a = P[r][q], b = P[r][q + 1], c2 = P[r + 1][q], d = P[r + 1][q + 1];
        // rows go downhill (z decreasing). winding so normals point up
        if ((r + q) % 2) { tri(a, b, c2); tri(b, d, c2); } else { tri(a, d, c2); tri(a, b, d); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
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
    const N = Math.round(78 * this.quality);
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
    const counts = [0, 0, 0];
    let rc = 0;
    for (const ch of this.chunks.values()) {
      for (const t of ch.trees) {
        const set = this.treeSets[t.v];
        const idx = counts[t.v]++;
        if (idx >= TREE_CAP) continue;
        _q.setFromAxisAngle(_up, t.rot); _s.setScalar(t.sc);
        _m4.compose(_v.set(t.x, t.y, t.z), _q, _s);
        for (const im of set) im.setMatrixAt(idx, _m4);
      }
      for (const r of ch.rocks) {
        if (rc >= 600) break;
        _q.setFromAxisAngle(_up, r.rot); _s.set(r.sc, r.sc * 0.8, r.sc);
        _m4.compose(_v.set(r.x, r.y, r.z), _q, _s);
        for (const im of this.rockSet) im.setMatrixAt(rc, _m4);
        rc++;
      }
    }
    for (let v = 0; v < 3; v++) for (const im of this.treeSets[v]) { im.count = Math.min(counts[v], TREE_CAP); im.instanceMatrix.needsUpdate = true; }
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
        o = M.createSpruce(it.h || 8, true);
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
        const n = M.createNPC('skier'); o = n.group; e.npc = n;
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
        const n = M.createNPC(it.npc); o = n.group; e.npc = n;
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
    // eight floodlight masts like the real Medeu
    const mastGeo = new THREE.CylinderGeometry(0.25, 0.4, 22, 6); mastGeo.translate(0, 11, 0);
    const headGeo = new THREE.BoxGeometry(2.4, 1.2, 0.6);
    this.ownGeos.push(mastGeo, headGeo);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const mx = Math.cos(a) * 36, mz = Math.sin(a) * 24;
      const my = ly(mx, mz);
      const mast = new THREE.Mesh(mastGeo, mat(PAL.rockDark)); mast.position.set(mx, my, mz); g.add(mast);
      const head = new THREE.Mesh(headGeo, glow(PAL.moon, 2.4)); head.position.set(mx, my + 22, mz); head.lookAt(0, 0, 0); head.visible = false; g.add(head);
      lights.push(head);
    }
    // repairs: orange fences with a sign (the rink is closed until 2027 — but not tonight)
    for (const [fx, fz, ry] of [[-34, 22, 0.3], [34, 22, -0.3]]) {
      const f = M.createFence(10); f.position.set(fx, 0, fz); f.rotation.y = ry; g.add(f);
    }
    const works = M.createSign(this.t('sign_medeu_works').split('\n'), { arrow: null });
    works.position.set(-24, 0, 26); works.rotation.y = 0.4; g.add(works);
    const tree = M.createNewYearTree(16);
    tree.position.set(0, ly(0, -24), -24);
    g.add(tree);
    const pool = this._lightPool(cx, y, -s - 24, 26, s + 24); this.root.add(pool);
    // people waiting
    const crowd = [];
    const kinds = ['akshakar', 'boy', 'girl', 'apa', 'skier', 'miner'];
    const spots = [[-3, 0, 19], [3, 0, 19.5], [-7.5, 0, 18], [7.5, 0, 18.5], [11, 0, 17], [-11, 0, 17]];
    kinds.forEach((k, i) => {
      const n = M.createNPC(k); const [sx, , sz] = spots[i]; n.group.position.set(sx, ly(sx, sz), sz); n.group.rotation.y = Math.PI; g.add(n.group); crowd.push(n);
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
      const gondola = c >= 0 ? this._buildGondola(c) : null;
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
    for (const set of this.treeSets) for (const im of set) im.dispose();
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
