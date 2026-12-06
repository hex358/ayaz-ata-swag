// World = terrain chunks + forest + everything standing on the slope.
// Streams around the rider: builds ahead, drops behind.
import * as THREE from 'three';
import { PAL, mat, glow } from './palette.js';
import * as M from './models.js';
import { createNPC } from './characters.js';
import { SEG } from './Level.js';
import { mulberry32, clamp, smooth, vnoise } from './Track.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { spruceParts, createRealSpruce, SPRUCE_H, treeParts, createTree } from './Trees.js';
import { MAPS, zoneAt } from './maps.js';
import { Alatau, loadAlatau } from './Alatau.js';
import { Landmarks } from './Landmarks.js';

const CHUNK = 60;
const AHEAD = 460;
const BEHIND = 70;
const TREE_CAP = 1400;
const SCRUB_CAP = 1400;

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


const hexCss = (c) => '#' + new THREE.Color(c).getHexString();

/** A facade of windows on a transparent canvas: warm lit panes and a few dark ones. */
function windowsTexture(cols, rows, seed, lit = 0.74, tall = false) {
  const rnd = mulberry32(seed);
  const cw = 32, ch = tall ? 64 : 40;
  const c = document.createElement('canvas'); c.width = cols * cw; c.height = rows * ch;
  const g = c.getContext('2d');
  const warm = hexCss(PAL.windowGlow), warm2 = hexCss(PAL.lantern), dark = hexCss(PAL.uiNight);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const r = rnd();
    g.fillStyle = r < lit ? (r < lit * 0.22 ? warm2 : warm) : dark;
    g.fillRect(i * cw + 5, j * ch + 6, cw - 10, ch - 13);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Text on a blue LED board (the info screen at the mid-station). */
function ledTexture(lines) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = hexCss(PAL.uiNight); g.fillRect(0, 0, 512, 256);
  g.fillStyle = hexCss(PAL.garlandC);
  for (let y = 4; y < 256; y += 8) for (let x = 4; x < 512; x += 8) { g.globalAlpha = 0.08; g.fillRect(x, y, 4, 4); }
  g.globalAlpha = 1; g.fillStyle = hexCss(PAL.uiInk); g.textAlign = 'center'; g.textBaseline = 'middle';
  const n = lines.length, size = Math.min(92, Math.floor(200 / n));
  g.font = `800 ${size}px "Unbounded Variable", "Nunito Variable", system-ui, sans-serif`;
  lines.forEach((l, i) => g.fillText(l, 256, 128 + (i - (n - 1) / 2) * size * 1.15, 480));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Low juniper bush (instanced): three squashed, jittered blobs, very dark green, a dusting of snow. */
function juniperGeometry() {
  const rnd = mulberry32(55);
  const parts = [];
  const dark = new THREE.Color(PAL.juniper), light = new THREE.Color(PAL.spruceDark), snow = new THREE.Color(PAL.snow);
  for (let i = 0; i < 4; i++) {
    const g = new THREE.IcosahedronGeometry(0.55 + rnd() * 0.35, 1); // already non-indexed
    const p = g.attributes.position;
    const col = [];
    for (let q = 0; q < p.count; q++) {
      p.setXYZ(q, p.getX(q) * 1.1 + (rnd() - 0.5) * 0.2, p.getY(q) * 0.85 + (rnd() - 0.5) * 0.12, p.getZ(q) * 1.1 + (rnd() - 0.5) * 0.2);
      const top = p.getY(q) > 0.3;
      const c = top && rnd() < 0.5 ? snow : dark.clone().lerp(light, 0.3 + rnd() * 0.5);
      col.push(c.r, c.g, c.b);
    }
    g.translate((rnd() - 0.5) * 1.2, 0.38 + rnd() * 0.2, (rnd() - 0.5) * 1.0);
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    parts.push(g);
  }
  const m = mergeGeometries(parts); m.computeVertexNormals();
  parts.forEach((g) => g.dispose());
  return m;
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
    // variants 0-2 are the map's tree, 3-4 the mixed-in kind (Burabay: birches among the pines)
    this.treeMix = map.trees.mix || null;
    this.treeVariants = [[this.treeKind, 0], [this.treeKind, 1], [this.treeKind, 2]];
    if (this.treeMix) this.treeVariants.push([this.treeMix, 0], [this.treeMix, 1]);
    this.treeSets = [];   // near LOD
    this.farSets = [];    // far LOD
    for (const [kind, v] of this.treeVariants) {
      this.treeSets.push(treeParts(kind, v).map(({ geometry, material }) => {
        const im = new THREE.InstancedMesh(geometry, material, 700);
        im.count = 0; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
        this.root.add(im);
        return im;
      }));
      this.farSets.push((kind === 'spruce' ? M.spruceInstanceParts(v) : treeParts(kind, v)).map(({ geometry, material }) => {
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
    this.cableMat = new THREE.LineBasicMaterial({ color: PAL.pole });
    this.forestDirty = true;
    this.postGeo = new THREE.CylinderGeometry(0.12, 0.16, 5.8, 6); this.postGeo.translate(0, 2.9, 0);

    // real-place maps: an explicit pylon line, juniper scrub, set pieces
    const G = map.gondola;
    this.pylons = G && G.pylons ? G.pylons.slice().sort((a, b) => a - b) : null;
    this.tallPylons = new Set((G && G.tall) || []);
    this._towerCache = new Map();
    if (map.scrub) {
      this.scrubGeo = juniperGeometry();
      this.scrubMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, flatShading: true });
      this.scrubSet = new THREE.InstancedMesh(this.scrubGeo, this.scrubMat, SCRUB_CAP);
      this.scrubSet.count = 0; this.scrubSet.frustumCulled = false; this.scrubSet.receiveShadow = true;
      this.root.add(this.scrubSet);
    }
    this.setTemplates = new Map(); // built once per World, cloned on spawn
    this.setGeos = []; this.setTex = []; this.setMats = [];
    // Shymbulak: the real Zailiysky Alatau around the run (open elevation data, Alatau.js) and the resort's landmarks
    if (map.backdrop === 'alatau') {
      this.landmarks = new Landmarks(this);
      loadAlatau().then((D) => { if (D && !this.disposed) { this.alatau = new Alatau(scene, track, D); this._alatauHole(); } });
    }
  }

  // ---------------------------------------------------------------- terrain
  _buildTerrain(ci) {
    const tr = this.track;
    const s0 = ci * CHUNK;
    const us = [];
    if (tr.prof) {
      // real-place maps: the fine grid follows the piste (a 140 m bowl at the top, a road low down)
      // one fixed column set for the whole map so neighbouring chunks share their seam vertices
      const fine = 90, step = 2, outer = 185;
      for (let u = -outer; u < -fine; u += 6) us.push(u);
      for (let u = -fine; u < fine; u += step) us.push(u);
      for (let u = fine; u <= outer; u += 6) us.push(u);
    } else {
      for (let u = -140; u < -50; u += 6) us.push(u);
      for (let u = -50; u < 50; u += 1.6) us.push(u);
      for (let u = 50; u <= 140; u += 6) us.push(u);
    }
    const SCREE = this.map.scree, THIN = this.map.thinSnow;
    const cTalgar = new THREE.Color(PAL.talgarRock), cEarth = new THREE.Color(PAL.earth);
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
        if (off > 2 && SCREE) {
          // scree bands: grey streaks down the fall line on the Talgar banks
          const zk = zoneAt(SCREE, s, u < 0 ? 1 : 2);
          if (zk > 0) {
            const band = 0.5 + 0.5 * Math.sin(u * 0.3 + 7 * vnoise(u * 0.035 + 5, s * 0.006));
            const sk = smooth(0.4, 0.75, band) * (0.5 + 0.5 * vnoise(x * 0.12, s * 0.025)) * smooth(1.5, 7, off) * zk;
            if (sk > 0) tmp.lerp(n1 > 0.42 ? cTalgar : cRockD, sk * 0.95);
          }
        }
        if (off > 4 && THIN) {
          // low down the snow is thin: brown ground shows through in patches
          const tk = zoneAt(THIN, s, 1);
          if (tk > 0) tmp.lerp(cEarth, smooth(0.57, 0.72, vnoise(x * 0.045 + 3.3, s * 0.045)) * smooth(4, 14, off) * tk * 0.7);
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
    const trees = [], rocks = [], colliders = [], scrub = [];
    const Z = this.map.trees.zones;
    const L = this.level;
    const dMax = Z ? Math.max(L.treesAt(s0), L.treesAt(s0 + CHUNK * 0.5), L.treesAt(s0 + CHUNK)) : 1;
    const N = Math.round(78 * this.quality * (Z ? dMax : (this.map.trees.density ?? 1)));
    const sets = Z ? this._setFootprints() : null;
    for (let i = 0; i < N; i++) {
      const s = s0 + rnd() * CHUNK;
      const side = rnd() < 0.5 ? -1 : 1;
      const dist = 2.5 + Math.pow(rnd(), 1.5) * 95;
      if (Z && rnd() * dMax > L.treesAt(s, side)) continue; // tree line, Professor's forest on the left
      const [wl, wr] = tr.halfWidths(s);
      const u = side > 0 ? wr + dist : -(wl + dist);
      const x = tr.cx(s) + u;
      if (this.level.finishS !== undefined && s > this.level.finishS - 40) continue;
      let blocked = false;
      for (const h of this.level.houses) {
        if (Math.abs(h.s - s) < 40 && Math.hypot(h.x - x, h.s - s) < 16) { blocked = true; break; }
      }
      if (sets) for (const f of sets) if (Math.abs(f.s - s) < f.r + 4 && Math.hypot(f.x - x, f.s - s) < f.r) { blocked = true; break; }
      if (blocked) continue;
      const y = tr.terrainY(x, s) - 0.3;
      const sc = (5.5 + rnd() * 8) / 8;
      const t = { x, y, z: -s, sc, rot: rnd() * 6.28, v: Math.floor(rnd() * 3) };
      if (this.treeMix) {
        // birches gather at the forest edge, a few stand deeper in the pines (hash: the pine layout stays the same)
        const hk = vnoise(x * 0.9 + 11.3, s * 0.9 - 4.1);
        if (hk < (this.map.trees.mixK ?? 0.3) * (dist < 22 ? 1.9 : 0.7)) { t.v = 3 + (t.v % 2); t.sc *= 0.85; }
      }
      // no trees inside the Karaganda blocks (the random sequence stays the same either way)
      const inCity = this._inCity(x, s);
      if (!inCity) {
        trees.push(t);
        if (dist < 16) colliders.push({ x, z: -s, s, r: 0.75 * sc + 0.25, solid: true, kind: 'tree', top: y + sc * 8 });
      }
      if (rnd() < 0.12) {
        const rs = 0.6 + rnd() * 1.6;
        const rx = x + (rnd() - 0.5) * 6, rsS = s + (rnd() - 0.5) * 6;
        if (!inCity) rocks.push({ x: rx, y: tr.terrainY(rx, rsS) - 0.2, z: -rsS, sc: rs, rot: rnd() * 6.28 });
        else rnd();
      }
    }
    if (Z) this._realPlaceForest(ci, rnd, trees, rocks, colliders, scrub);
    return { trees, rocks, colliders, scrub };
  }

  /** fork-island spruces, rock outcrops on the scree banks, juniper scrub (real-place maps) */
  _realPlaceForest(ci, rnd, trees, rocks, colliders, scrub) {
    const tr = this.track;
    const s0 = ci * CHUNK, s1 = s0 + CHUNK;
    const fin = this.level.finishS;
    // dense spruce on the ridge islands between the fork lanes; every tree blocks
    const per10 = (this.map.trees.islands ?? 1.5) * this.quality;
    for (const f of tr.forks) {
      const a = Math.max(s0, f.s0 + 16), b = Math.min(s1, f.s1 - 24);
      if (b <= a) continue;
      const n = Math.round(((b - a) / 10) * per10);
      for (let k = 0; k < n; k++) {
        const s = a + rnd() * (b - a);
        const hw = tr.islandHW(f, s);
        const r1 = rnd(), r2 = rnd(), r3 = rnd(), r4 = rnd();
        if (hw < 2.2) continue;
        const x = tr.cx(s) + tr.islandU(f, s) + (r1 * 2 - 1) * hw * 0.55;
        const y = tr.terrainY(x, s) - 0.3;
        const sc = (5 + r2 * 7.5) / 8 * Math.min(1, hw / 5);
        trees.push({ x, y, z: -s, sc, rot: r3 * 6.28, v: Math.floor(r4 * 3) });
        colliders.push({ x, z: -s, s, r: 0.75 * sc + 0.25, solid: true, kind: 'tree', top: y + sc * 8 });
      }
    }
    // rock outcrops on the scree banks of the Talgar bowl (big ones further out)
    if (this.map.scree) {
      const kL = Math.max(zoneAt(this.map.scree, s0, 1), zoneAt(this.map.scree, s1, 1));
      const kR = Math.max(zoneAt(this.map.scree, s0, 2), zoneAt(this.map.scree, s1, 2));
      const n = Math.round(22 * Math.max(kL, kR) * this.quality);
      for (let k = 0; k < n; k++) {
        const s = s0 + rnd() * CHUNK;
        const side = rnd() * (kL + kR) < kL ? -1 : 1;
        const dist = 3 + Math.pow(rnd(), 1.3) * 75;
        const r5 = rnd(), r6 = rnd();
        const [wl, wr] = tr.halfWidths(s);
        if (this.level.nearHouse(s, 40)) continue;
        const x = tr.cx(s) + (side > 0 ? wr + dist : -(wl + dist));
        const sc = 1.2 + r5 * 1.8 + dist * 0.04;
        rocks.push({ x, y: tr.terrainY(x, s) - 0.12 * sc, z: -s, sc, rot: r6 * 6.28 });
        if (dist < 14) colliders.push({ x, z: -s, s, r: sc * 0.85, solid: true, kind: 'rock', top: tr.terrainY(x, s) + sc * 1.1 });
      }
    }
    // low juniper scrub along the upper Asiada edges (no colliders: you just brush through)
    if (this.map.scrub && this.scrubSet) {
      const k = Math.max(zoneAt(this.map.scrub, s0, 1), zoneAt(this.map.scrub, s1, 1));
      const n = Math.round(46 * k * this.quality);
      for (let q = 0; q < n; q++) {
        const s = s0 + rnd() * CHUNK;
        const side = rnd() < 0.65 ? 1 : -1;
        const dist = 0.5 + Math.pow(rnd(), 1.4) * 34;
        const r7 = rnd(), r8 = rnd();
        if (rnd() > zoneAt(this.map.scrub, s, 1)) continue;
        if (fin !== undefined && s > fin - 40) continue;
        const [wl, wr] = tr.halfWidths(s);
        const x = tr.cx(s) + (side > 0 ? wr + dist : -(wl + dist));
        scrub.push({ x, y: tr.terrainY(x, s) - 0.05, z: -s, sc: 0.6 + r7 * 0.9, rot: r8 * 6.28 });
      }
    }
  }

  /** where the set pieces stand (trees keep out) */
  _setFootprints() {
    if (this._footprints) return this._footprints;
    const R = { midstation: 30, hotel: 33, gondolastation: 22, liftstation: 12, restaurant: 10, lifttower: 4 };
    this._footprints = this.level.fixed.filter((it) => it.type === 'set').map((it) => ({ x: it.x, s: it.s, r: R[it.kind] || 10 }));
    return this._footprints;
  }

  _rebuildForestInstances() {
    const nv = this.treeVariants.length;
    const counts = this._cnt || (this._cnt = new Array(nv)), far = this._far || (this._far = new Array(nv));
    counts.fill(0); far.fill(0);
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
          _s.setScalar(this.treeVariants[t.v][0] === 'spruce' ? t.sc : (t.sc * 8) / SPRUCE_H);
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
    for (let v = 0; v < nv; v++) {
      for (const im of this.treeSets[v]) { im.count = Math.min(counts[v], 700); im.instanceMatrix.needsUpdate = true; }
      for (const im of this.farSets[v]) { im.count = Math.min(far[v], TREE_CAP); im.instanceMatrix.needsUpdate = true; }
    }
    for (const im of this.rockSet) { im.count = rc; im.instanceMatrix.needsUpdate = true; }
    if (this.scrubSet) {
      let sc = 0;
      for (const ch of this.chunks.values()) for (const b of ch.scrub || []) {
        if (sc >= SCRUB_CAP) break;
        _q.setFromAxisAngle(_up, b.rot); _s.set(b.sc, b.sc * 0.9, b.sc);
        _m4.compose(_v.set(b.x, b.y, b.z), _q, _s);
        this.scrubSet.setMatrixAt(sc++, _m4);
      }
      this.scrubSet.count = sc; this.scrubSet.instanceMatrix.needsUpdate = true;
    }
  }

  /** pylon positions (s) of the gondola line between s0 and s1 */
  _pylonList(s0, s1) {
    const fin = this.level.finishS;
    const out = [];
    if (this.pylons) {
      for (const ts of this.pylons) if (ts >= s0 && ts <= s1 && !(fin !== undefined && ts > fin - 25)) out.push(ts);
      return out;
    }
    for (let k = Math.floor(s0 / 180); k <= Math.ceil(s1 / 180); k++) {
      const ts = k * 180;
      if (ts < 40) continue;
      if (fin !== undefined && ts > fin - 30) continue;
      out.push(ts);
    }
    return out;
  }

  _buildGondola(ci) {
    // towers along the left of the run (real pylon spacing on real-place maps), cable between them
    const group = new THREE.Group();
    const s0 = ci * CHUNK, s1 = s0 + CHUNK;
    const towers = this._pylonList(s0 - 700, s1 + 700).map((ts) => this.towerPos(ts));
    const station = this.pylons ? this.pylons[0] : null;
    for (const p of towers) {
      if (p.s >= s0 && p.s < s1 && p.s !== station) {
        const t = M.createGondolaTower(p.h);
        t.position.set(p.x, p.ground, -p.s);
        group.add(t);
      }
    }
    // cable segments that start in this chunk
    const pts = [];
    for (let i = 0; i < towers.length - 1; i++) {
      const a = towers[i], b = towers[i + 1];
      if (a.s < s0 || a.s >= s1) continue;
      const steps = Math.max(10, Math.round((b.s - a.s) / 18));
      for (const lane of [-2.25, 2.25]) {
        let prev = null;
        for (let k = 0; k <= steps; k++) {
          const p = this.cableAt(a.s + (b.s - a.s) * (k / steps), lane);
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
    const hit = this._towerCache.get(ts);
    if (hit) return hit;
    const tr = this.track;
    const u = -(tr.halfWidthBase(ts) + 13);
    const x = tr.cx(ts) + u;
    const ground = tr.terrainY(x, ts);
    const isStation = this.pylons && ts === this.pylons[0];
    const h = this.tallPylons.has(ts) ? 22 : 14;
    const p = { s: ts, x, ground, h, top: ground + (isStation ? 9.5 : h + 0.2) };
    if (this._towerCache.size > 400) this._towerCache.clear();
    this._towerCache.set(ts, p);
    return p;
  }

  cableAt(s, lane = 0) {
    let a, b;
    if (this.pylons) {
      const P = this.pylons;
      let i = 0;
      while (i < P.length - 2 && s >= P[i + 1]) i++;
      a = this.towerPos(P[i]); b = this.towerPos(P[i + 1]);
    } else {
      const k = Math.floor(s / 180);
      a = this.towerPos(Math.max(180, k * 180)); b = this.towerPos(Math.max(360, (k + 1) * 180));
    }
    const span = b.s - a.s;
    const f = clamp((s - a.s) / span, 0, 1);
    const sag = 3.2 * Math.max(1, (span / 180) * (span / 180)) * 4 * f * (1 - f);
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
      if (e && e.colliders) for (const c of e.colliders) { list.push(c); this.entities.push(c); }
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
    // fork islands: a lantern on the island edge every 100 m (sides alternate) marks the lanes
    for (const f of tr.forks) {
      const s = i * SEG + 50;
      const hw = tr.islandHW(f, s);
      if (hw < 4.5) continue;
      const e = this._spawn({ type: 'lantern', s, u: tr.islandU(f, s) + (i % 2 ? 1 : -1) * (hw + 0.4) });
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
    // Karaganda: panel blocks with lit windows along the last part of the run
    const blocks = this._cityBlocks(i);
    if (blocks && blocks.length) {
      const { body, snow } = this._blockGeos(blocks);
      const g = new THREE.Group();
      const mb = new THREE.Mesh(body, this._cityMaterial()), ms = new THREE.Mesh(snow, mat(PAL.snow));
      mb.receiveShadow = ms.receiveShadow = true;
      g.add(mb, ms);
      this.root.add(g);
      const e = { type: 'deco', s: blocks[0].s, x: 0, y: 0, z: -blocks[0].s, alive: true, r: 0, obj: g, extra: [], dispose: () => { body.dispose(); snow.dispose(); } };
      list.push(e); this.entities.push(e);
    }
    // festive garlands strung across the piste every other segment
    if (i % 2 === 1 && i > 0) {
      const sG = i * SEG + 70;
      const fin = this.level.finishS;
      const [gwl, gwr] = tr.halfWidths(sG);
      if (!this.level.nearHouse(sG, 45) && !(fin !== undefined && sG > fin - 80) && gwl + gwr < 64) {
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
        o.scale.setScalar(it.big ? 2.3 : 1.6);
        e.r = 0; // never blocks
        o.rotation.y = it.face !== undefined ? it.face : it.u > 0 ? -0.35 : 0.35;
        if (it.big) o.traverse((m) => { if (m.isMesh) m.castShadow = false; });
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
      case 'set': return this._spawnSet(it);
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
    else if (this.map.houseStyle === 'log') o = M.createLogCabin({ roof: h.roof || 'red', garland: true });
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
        const tr2 = createTree(this.treeMix && i % 4 === 3 ? this.treeMix : 'pine', 13 + (i % 4) * 2, i % 3); tr2.position.set(tx, ly(tx, tz), tz); g.add(tr2);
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
    let city = null;
    if (kind === 'park' && this.map.city) {
      // the city behind the park: 5-storey slabs and 9-storey towers, warm windows, a few garlands
      const tints = [PAL.panelGrey, PAL.panelBeige, PAL.panelGrey, PAL.stalinka];
      const spots = [[-95, -128, 50, 5], [-40, -158, 17, 9, true], [10, -132, 56, 5], [64, -156, 36, 9], [104, -118, 30, 5], [-104, -64, 17, 9, true], [106, -40, 17, 9, true], [-66, -205, 58, 9], [40, -210, 60, 9], [-100, -178, 26, 5]];
      const list = spots.map(([lx, lz, len, floors, tower], k) => {
        const dep = tower ? 17 : 12, ry = tower ? (k % 2 ? 0.2 : -0.2) : ((k % 3) - 1) * 0.06;
        const ca = Math.cos(ry), sa = Math.sin(ry);
        let yy = Infinity;
        for (const [ax, az] of [[0, 0], [-len / 2, -dep / 2], [len / 2, -dep / 2], [-len / 2, dep / 2], [len / 2, dep / 2]]) yy = Math.min(yy, ly(lx + ax * ca + az * sa, lz - ax * sa + az * ca));
        return { x: cx + lx, y: y + yy - 0.2, z: -s + lz, ry, len, dep, floors, tower: !!tower, tint: tints[k % 4], seed: 900 + k };
      });
      const { body, snow } = this._blockGeos(list);
      city = new THREE.Group();
      city.add(new THREE.Mesh(body, this._cityMaterial()), new THREE.Mesh(snow, mat(PAL.snow)));
      this.root.add(city);
      this.ownGeos.push(body, snow);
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
    const e = { type: 'medeu', s, x: cx, y, z: -s, alive: true, r: 0, obj: g, extra: city ? [pool, city] : [pool], crowd, lights, treePos: new THREE.Vector3(cx, y + 8, -s - 24), rinkPos: new THREE.Vector3(cx, y, -s) };
    this.medeu = e;
    return e;
  }

  // ---------------------------------------------------------------- set pieces (real places)
  _geo(geo) { this.setGeos.push(geo); return geo; }
  _box(g, w, h, d, m, x, y, z, ry = 0, rx = 0) {
    const o = new THREE.Mesh(this._geo(new THREE.BoxGeometry(w, h, d)), m);
    o.position.set(x, y, z); o.rotation.set(rx, ry, 0); g.add(o); return o;
  }
  /** glowing window grid on a plane (MeshBasic, picked up by bloom) */
  _windows(g, w, h, x, y, z, ry, cols, rows, seed, lit = 0.74, tall = false) {
    const tex = windowsTexture(cols, rows, seed, lit, tall); this.setTex.push(tex);
    const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.5, toneMapped: false, color: new THREE.Color(1.7, 1.7, 1.7) });
    this.setMats.push(m);
    const o = new THREE.Mesh(this._geo(new THREE.PlaneGeometry(w, h)), m);
    o.position.set(x, y, z); o.rotation.y = ry; g.add(o); return o;
  }
  /** gable roof with snow; ridge along local X over an L x D footprint */
  _roof(g, L, D, y, rise, roofMat, gableMat) {
    const half = D / 2, len = Math.hypot(half, rise) + 0.9, a = Math.atan2(rise, half);
    for (const sz of [-1, 1]) {
      // panel centre sits half-way up the slope; rotate about X so it falls toward ±Z
      this._box(g, L + 1.4, 0.4, len, roofMat, 0, y + rise / 2, sz * half / 2, 0, sz * a);
      this._box(g, L + 1.2, 0.3, len - 0.4, mat(PAL.snow), 0, y + rise / 2 + 0.34 * Math.cos(a), sz * (half / 2 + 0.34 * Math.sin(a)), 0, sz * a);
    }
    const sh = new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(0, rise)]);
    const geo = this._geo(new THREE.ExtrudeGeometry(sh, { depth: 0.4, bevelEnabled: false }));
    geo.rotateY(Math.PI / 2);
    for (const sx of [-1, 1]) { const o = new THREE.Mesh(geo, gableMat); o.position.set(sx * (L / 2) - 0.2, y, 0); g.add(o); }
  }
  _canopy(g, w, d, x, y, z, ry = 0) {
    // orange sponsor canopy over dark-red railings, like the real lift stations
    const c = new THREE.Group(); c.position.set(x, y, z); c.rotation.y = ry; g.add(c);
    this._box(c, w, 0.35, d, mat(PAL.canopy), 0, 3.6, 0, 0, -0.08);
    this._box(c, w - 0.2, 0.12, d - 0.2, mat(PAL.snow), 0, 3.85, 0, 0, -0.08);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this._box(c, 0.18, 3.5, 0.18, mat(PAL.rockDark), sx * (w / 2 - 0.3), 1.75, sz * (d / 2 - 0.3));
    for (const sz of [-1, 1]) this._box(c, w - 0.6, 0.1, 0.1, mat(PAL.roofRed), 0, 1.05, sz * (d / 2 - 0.3));
    this._box(c, 0.1, 0.1, d - 0.6, mat(PAL.roofRed), -(w / 2 - 0.3), 1.05, 0);
    return c;
  }
  _bullWheel(g, x, y, z, r = 2.6) {
    const o = new THREE.Mesh(this._geo(new THREE.TorusGeometry(r, 0.22, 6, 20)), mat(PAL.silver));
    o.rotation.x = Math.PI / 2; o.position.set(x, y, z); g.add(o);
    this._box(g, r * 2, 0.25, 0.25, mat(PAL.rock), x, y, z);
    this._box(g, 0.25, 0.25, r * 2, mat(PAL.rock), x, y, z);
  }
  _put(g, obj, x, y, z, ry = 0, sc = 1) { obj.position.set(x, y, z); obj.rotation.y = ry; obj.scale.multiplyScalar(sc); g.add(obj); return obj; }

  /** merge a built group into one mesh per material (few draw calls, no shadow casting) */
  _bake(root) {
    root.updateMatrixWorld(true);
    const buckets = new Map();
    root.traverse((o) => {
      if (!o.isMesh) return;
      const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      geo.applyMatrix4(o.matrixWorld);
      for (const n of Object.keys(geo.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'uv') geo.deleteAttribute(n);
      if (!geo.attributes.normal) geo.computeVertexNormals();
      if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
      geo.clearGroups();
      if (!buckets.has(o.material)) buckets.set(o.material, []);
      buckets.get(o.material).push(geo);
    });
    const out = new THREE.Group();
    for (const [m, list] of buckets) {
      const geo = mergeGeometries(list, false);
      list.forEach((q) => q.dispose());
      this.setGeos.push(geo);
      const mesh = new THREE.Mesh(geo, m);
      mesh.castShadow = false; mesh.receiveShadow = !m.isMeshBasicMaterial;
      out.add(mesh);
    }
    return out;
  }

  _setTemplate(kind, it) {
    const key = kind + (it.roof || '');
    if (this.setTemplates.has(key)) return this.setTemplates.get(key);
    const g = new THREE.Group();
    const T = (k) => this.t(k).split('\n');
    const stone = mat(PAL.stone), wood = mat(PAL.wood), woodD = mat(PAL.woodDark), woodL = mat(PAL.woodLight);
    if (kind === 'hotel') {
      // Shymbulak Resort Hotel: stone base, timber floors, balconies, a grid of warm windows
      const L = 46, D = 15, F = 4.2, H = 12.6;
      this._box(g, L, F, D, stone, 0, F / 2, 0);
      this._box(g, L - 0.6, H, D - 0.6, wood, 0, F + H / 2, 0);
      for (let k = 1; k <= 3; k++) for (const sz of [-1, 1]) this._box(g, L - 0.3, 0.3, 0.25, woodD, 0, F + k * 3.15, sz * (D / 2 - 0.2));
      for (let x = -L / 2 + 0.5; x <= L / 2 - 0.4; x += 7.5) this._box(g, 0.5, H, 0.35, woodD, x, F + H / 2, D / 2 - 0.1);
      this._windows(g, L - 3, H - 0.6, 0, F + H / 2, D / 2 + 0.06, 0, 15, 4, 11, 0.78);
      this._windows(g, D - 3, H - 0.6, L / 2 + 0.06, F + H / 2, 0, Math.PI / 2, 4, 4, 12, 0.7);
      this._windows(g, D - 3, H - 0.6, -L / 2 - 0.06, F + H / 2, 0, -Math.PI / 2, 4, 4, 13, 0.7);
      this._windows(g, L - 8, 2.6, -2, 2.1, D / 2 + 0.06, 0, 10, 1, 14, 0.95, true);
      for (let k = 1; k <= 4; k++) {
        const y = F + (k - 1) * 3.15 + 0.15;
        this._box(g, L - 4, 0.22, 1.6, woodD, 0, y, D / 2 + 0.8);
        this._box(g, L - 4.2, 0.12, 1.5, mat(PAL.snow), 0, y + 0.16, D / 2 + 0.8);
        this._box(g, L - 4, 0.9, 0.08, woodD, 0, y + 0.6, D / 2 + 1.58);
      }
      this._roof(g, L, D, F + H, 6.2, mat(PAL.rockDark), woodL);
      const disc = this._geo(new THREE.CircleGeometry(1.1, 16));
      for (const sx of [-1, 1]) {
        const c = new THREE.Mesh(disc, glow(PAL.windowGlow, 1.6));
        c.position.set(sx * (L / 2 + 0.25), F + H + 2.4, 0); c.rotation.y = sx * Math.PI / 2; g.add(c);
      }
      this._box(g, 1.2, 4, 1.2, stone, 12, F + H + 4.5, -2.5);
      this._box(g, 1.3, 0.3, 1.3, mat(PAL.snow), 12, F + H + 6.6, -2.5);
      // entrance with a warm door and a canopy
      this._box(g, 7, 0.35, 3.4, woodD, 8, 3.7, D / 2 + 1.7);
      this._box(g, 6.8, 0.15, 3.2, mat(PAL.snow), 8, 3.95, D / 2 + 1.7);
      for (const sx of [-1, 1]) this._box(g, 0.3, 3.6, 0.3, woodD, 8 + sx * 3.2, 1.8, D / 2 + 3.2);
      this._box(g, 2.4, 2.8, 0.12, glow(PAL.windowGlow, 1.5), 8, 1.4, D / 2 + 0.08);
      g.add(M.createStringLights([[-L / 2, F + H - 0.1, D / 2 + 0.75], [0, F + H - 0.1, D / 2 + 0.75], [L / 2, F + H - 0.1, D / 2 + 0.75]]));
      this._put(g, M.createSign(T('sign_hotel'), {}), -12, 0, D / 2 + 5, 0, 2.2);
      for (const x of [-20, -4, 14]) this._put(g, M.createLantern(), x, 0, D / 2 + 4.5);
    } else if (kind === 'midstation') {
      // the N2 cluster: S.N.e.G hotel & restaurant, a glass café, the Combi station, a 2850 m board
      const L = 20, D = 12;
      this._box(g, L, 3.6, D, stone, -4, 1.8, 0);
      this._box(g, L - 0.6, 6.4, D - 0.6, woodD, -4, 3.6 + 3.2, 0);
      this._windows(g, L - 2.5, 5.4, -4, 6.8, D / 2 + 0.06, 0, 9, 2, 21, 0.8);
      this._windows(g, L - 3, 2.4, -4, 1.9, D / 2 + 0.06, 0, 8, 1, 22, 0.95, true);
      this._windows(g, D - 3, 5.4, -4 + L / 2 + 0.06, 6.8, 0, Math.PI / 2, 5, 2, 23, 0.7);
      const roofG = new THREE.Group(); roofG.position.x = -4; g.add(roofG);
      this._roof(roofG, L, D, 10, 4.6, mat(PAL.roofGreen), woodL);
      // glass café pavilion over the gorge
      this._box(g, 10, 0.5, 9, stone, 12, 0.25, 1);
      this._box(g, 10, 0.4, 9, woodD, 12, 4.4, 1);
      this._box(g, 9.8, 0.3, 8.8, mat(PAL.snow), 12, 4.75, 1);
      this._windows(g, 9.4, 3.6, 12, 2.4, 5.55, 0, 6, 1, 24, 1, true);
      this._windows(g, 8.4, 3.6, 17.05, 2.4, 1, Math.PI / 2, 5, 1, 25, 1, true);
      for (const [x, z] of [[7.2, 5.4], [16.8, 5.4], [7.2, -3.4], [16.8, -3.4]]) this._box(g, 0.25, 4, 0.25, woodD, x, 2.2, z);
      // Combi-1 top / Combi-2 bottom station behind, with the bull-wheel and the orange canopy
      this._box(g, 12, 6, 9, mat(PAL.rock), 4, 3, -13);
      this._box(g, 12.6, 0.4, 9.6, mat(PAL.snow), 4, 6.2, -13);
      this._bullWheel(g, 10.5, 6.6, -13, 3);
      this._canopy(g, 9, 4.5, 4, 0, -6.5);
      // LED info screen and the height board
      const led = ledTexture(T('sign_midstation')); this.setTex.push(led);
      const lm = new THREE.MeshBasicMaterial({ map: led, toneMapped: false, color: new THREE.Color(1.5, 1.5, 1.5) }); this.setMats.push(lm);
      for (const sx of [-1, 1]) this._box(g, 0.2, 3.2, 0.2, mat(PAL.pole), -17 + sx * 2, 1.6, 9);
      this._box(g, 4.8, 2.6, 0.25, mat(PAL.pole), -17, 4.1, 9);
      const scr = new THREE.Mesh(this._geo(new THREE.PlaneGeometry(4.5, 2.25)), lm); scr.position.set(-17, 4.1, 9.14); g.add(scr);
      this._put(g, M.createSign(T('sign_midstation'), {}), -9, 0, 10.5, 0.15, 2.4);
      g.add(M.createStringLights([[-14, 9.9, D / 2 + 0.6], [-4, 9.9, D / 2 + 0.6], [6, 9.9, D / 2 + 0.6]]));
      for (const x of [-20, -2, 8]) this._put(g, M.createLantern(), x, 0, 8.5);
    } else if (kind === 'gondolastation') {
      // the Medeu gondola top station at the base: concrete, steel and glass; the cable leaves downhill (+X)
      const L = 26, D = 14;
      this._box(g, L, 3, D, stone, 0, 1.5, 0);
      this._box(g, L - 1, 6.5, D - 1, mat(PAL.rockDark), -1, 3 + 3.25, 0);
      this._windows(g, L - 4, 5, -1, 6.2, D / 2 - 0.44, 0, 12, 2, 31, 0.6);
      this._windows(g, L - 4, 5, -1, 6.2, -D / 2 + 0.44, Math.PI, 12, 2, 32, 0.5);
      this._roof(g, L, D, 9.5, 3.2, mat(PAL.roofRed), mat(PAL.rockDark));
      this._bullWheel(g, L / 2 - 3, 8.6, 0, 3.4);
      this._canopy(g, 12, 5, -3, 0, D / 2 + 2.8);
      this._put(g, M.createSign(T('sign_gondola_medeu'), {}), 6, 0, D / 2 + 5, 0, 2.1);
      for (const x of [-12, 4]) this._put(g, M.createLantern(), x, 0, D / 2 + 6);
    } else if (kind === 'liftstation') {
      // Combi-1 / KKD-4 bottom: a shed with a bull-wheel; the line climbs back up the slope (-X)
      this._box(g, 11, 5, 8, mat(PAL.rock), 0, 2.5, 0);
      this._box(g, 11.6, 0.4, 8.6, mat(PAL.snow), 0, 5.2, 0);
      this._windows(g, 9, 2.2, 0, 2.4, 4.06, 0, 6, 1, 41, 0.9);
      this._bullWheel(g, -5.6, 5.8, 0, 2.4);
      this._canopy(g, 8, 4, 1, 0, 6.2);
    } else if (kind === 'restaurant') {
      // a chalet restaurant with a terrace and benches
      this._put(g, M.createChalet({ roof: it.roof || 'red', garland: true }), 0, 0, 0, 0, 1.7);
      this._box(g, 11, 0.35, 4.2, wood, 0, 0.17, 7.6);
      this._box(g, 10.8, 0.1, 4, mat(PAL.snow), 0, 0.4, 7.6);
      for (const x of [-3.5, 3.5]) this._put(g, M.createBench(), x, 0.35, 8.4);
      for (const x of [-5.4, 5.4]) this._put(g, M.createLantern(), x, 0, 9.4);
    }
    const t = this._bake(g);
    this.setTemplates.set(key, t);
    return t;
  }

  // ---------------------------------------------------------------- Karaganda: 5- and 9-storey panel blocks
  /** one window atlas for every block: 32 x 16 cells; the last column is blank wall (roofs, blind ends) */
  _cityMaterial() {
    if (this._cityM) return this._cityM;
    const CW = 32, CR = 16, px = 32;
    const mk = () => { const c = document.createElement('canvas'); c.width = CW * px; c.height = CR * px; return c; };
    const cCol = mk(), cEm = mk();
    const a = cCol.getContext('2d'), e = cEm.getContext('2d');
    const rnd = mulberry32(1934);
    a.fillStyle = hexCss(PAL.fur); a.fillRect(0, 0, cCol.width, cCol.height);
    e.fillStyle = hexCss(PAL.unlit); e.fillRect(0, 0, cEm.width, cEm.height);
    // panel seams: a line per floor, a joint every two bays
    a.fillStyle = hexCss(PAL.panelSeam);
    for (let r = 0; r <= CR; r++) a.fillRect(0, r * px - 1, (CW - 1) * px, 2);
    for (let c = 0; c < CW - 1; c += 2) a.fillRect(c * px - 1, 0, 2, CR * px);
    const warm = [PAL.windowGlow, PAL.windowGlow, PAL.windowGlow, PAL.lantern, PAL.lantern, PAL.fire, PAL.garlandC];
    const gar = [PAL.garlandA, PAL.garlandB, PAL.garlandC, PAL.garlandD];
    for (let r = 0; r < CR; r++) for (let c = 0; c < CW - 1; c++) {
      const x = c * px + 8, y = r * px + 8, w = 16, h = 15;
      if (rnd() > 0.64) { a.fillStyle = hexCss(PAL.uiNight); a.fillRect(x, y, w, h); continue; }
      const col = warm[Math.floor(rnd() * warm.length)];
      a.fillStyle = hexCss(col); a.fillRect(x, y, w, h);
      e.fillStyle = hexCss(col); e.fillRect(x, y, w, h);
      // dimmer rooms, curtains at the sides; a TV glow is faint
      e.fillStyle = hexCss(PAL.unlit);
      e.globalAlpha = col === PAL.garlandC ? 0.55 : rnd() * 0.35; e.fillRect(x, y, w, h);
      e.globalAlpha = 0.45; e.fillRect(x, y, 3, h); e.fillRect(x + w - 3, y, 3, h);
      e.globalAlpha = 1;
      if (rnd() < 0.07) {
        // a garland in the window
        for (let k = 0; k < 6; k++) {
          const gc = hexCss(gar[k % 4]);
          a.fillStyle = gc; e.fillStyle = gc;
          const gx = x + 1 + k * 2.6, gy = y + 1 + Math.abs(Math.sin(k * 1.3)) * 3;
          a.fillRect(gx, gy, 2, 2); e.fillRect(gx, gy, 2, 2);
        }
      }
    }
    const tCol = new THREE.CanvasTexture(cCol), tEm = new THREE.CanvasTexture(cEm);
    for (const t of [tCol, tEm]) { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; }
    const m = new THREE.MeshStandardMaterial({ map: tCol, emissiveMap: tEm, vertexColors: true, roughness: 0.92, metalness: 0 });
    m.emissive.setScalar(1);
    m.emissiveIntensity = 2.6;
    this.setTex.push(tCol, tEm); this.setMats.push(m);
    this._cityM = m;
    return m;
  }

  /** a block is a box: long facades carry windows, the blind ends and the roof are plain wall; roof snow apart */
  _blockGeos(list) {
    const bodies = [], snows = [];
    const plainUV = (g) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 31.5 / 32, 0.5 / 16); };
    const tint = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); };
    const col = new THREE.Color();
    for (const b of list) {
      const rnd = mulberry32(b.seed);
      const sink = 5.6, Hh = b.floors * 2.8 + 0.5;
      const g = new THREE.BoxGeometry(b.len, Hh + sink, b.dep);
      const uv = g.attributes.uv;
      const rows = b.floors + 2;
      // faces: +x, -x, +y, -y, +z, -z (4 vertices each)
      for (let f = 0; f < 6; f++) {
        const span = f >= 4 ? b.len : f <= 1 && b.tower ? b.dep : 0;
        const cu = span ? Math.max(1, Math.round(span / 3)) : 0, cv = span ? rows : 0;
        const u0 = span ? Math.floor(rnd() * (31 - cu + 1)) : 31.5, v0 = span ? Math.floor(rnd() * (16 - cv + 1)) : 0.5;
        for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, (u0 + uv.getX(i) * cu) / 32, (v0 + uv.getY(i) * cv) / 16); }
      }
      col.set(b.tint);
      tint(g, col);
      g.translate(0, (Hh + sink) / 2 - sink, 0);
      const parts = [g];
      if (b.floors > 5) {
        // lift machine room on the roof of the tall ones
        const lm = new THREE.BoxGeometry(4, 2.6, 5); plainUV(lm); tint(lm, col); lm.translate(b.len * 0.18, Hh + 1.3, 0); parts.push(lm);
        const ls = new THREE.BoxGeometry(4.3, 0.3, 5.3); ls.translate(b.len * 0.18, Hh + 2.75, 0); snows.push([ls, b]);
      }
      const sn = new THREE.BoxGeometry(b.len + 0.3, 0.35, b.dep + 0.3); sn.translate(0, Hh + 0.17, 0); snows.push([sn, b]);
      _m4.compose(_v.set(b.x, b.y, b.z), _q.setFromAxisAngle(_up, b.ry), _s.set(1, 1, 1));
      for (const p of parts) { p.applyMatrix4(_m4); bodies.push(p); }
    }
    for (const [sn, b] of snows) { _m4.compose(_v.set(b.x, b.y, b.z), _q.setFromAxisAngle(_up, b.ry), _s.set(1, 1, 1)); sn.applyMatrix4(_m4); }
    const body = mergeGeometries(bodies, false), snow = mergeGeometries(snows.map((x) => x[0]), false);
    bodies.forEach((g) => g.dispose()); snows.forEach((x) => x[0].dispose());
    body.computeBoundingSphere(); snow.computeBoundingSphere();
    return { body, snow };
  }

  /** deterministic blocks for segment i (story only, the last `city.from` metres before the finish) */
  _cityBlocks(i) {
    const C = this.map.city, fin = this.level.finishS;
    if (!C || fin === undefined || i < 0) return null;
    if (!this._cityCache) this._cityCache = new Map();
    if (this._cityCache.has(i)) return this._cityCache.get(i);
    const out = [];
    const s0 = i * SEG;
    if (s0 + SEG > fin - C.from && s0 < fin - 40) {
      const tr = this.track, rnd = mulberry32(tr.seed * 53 + i * 211);
      const tints = [PAL.panelGrey, PAL.panelGrey, PAL.panelBeige, PAL.stalinka];
      for (const side of [-1, 1]) {
        const n = 1 + (rnd() < 0.55 ? 1 : 0);
        for (let k = 0; k < n; k++) {
          const s = s0 + (k + 0.5) * (SEG / n) + (rnd() - 0.5) * 12;
          const tall = rnd() < 0.4, tower = tall && rnd() < 0.5;
          const floors = tall ? 9 : 5;
          const len = tower ? 17 + rnd() * 3 : tall ? 34 + rnd() * 14 : 40 + rnd() * 22;
          const dep = tower ? 17 : 12;
          const r1 = rnd(), r2 = rnd(), r3 = rnd();
          if (s < fin - C.from || s > fin - 40) continue;
          if (this.map.headframes && i % 4 === 2 && side > 0) continue; // the mine headframe stands there
          const h = this.level.nearHouse(s, 60);
          if (h && h.side === side) continue;
          const [wl, wr] = tr.halfWidths(s);
          const edge = side > 0 ? wr : wl;
          const half = tower ? dep / 2 : len / 2; // slabs stand across the slope: the long facade looks up the run
          const off = Math.min(126 - half, edge + 36 + half + r1 * 40);
          if (off < edge + 30 + half) continue;
          const x = tr.cx(s) + side * off;
          const ry = tower ? Math.PI / 2 - Math.atan(tr.dcx(s)) : -Math.atan(tr.dcx(s)) + (r2 - 0.5) * 0.12;
          // stand on the lowest corner; the body reaches 5.6 m below, so slopes never show a gap
          const ca = Math.cos(ry), sa = Math.sin(ry);
          let y = Infinity;
          for (const [lx, lz] of [[0, 0], [-len / 2, -dep / 2], [len / 2, -dep / 2], [-len / 2, dep / 2], [len / 2, dep / 2]]) {
            const wx = x + lx * ca + lz * sa, wz = -s - lx * sa + lz * ca;
            y = Math.min(y, tr.terrainY(wx, -wz));
          }
          out.push({ x, y: y - 0.2, z: -s, s, ry, len, dep, floors, tower, tint: tints[Math.floor(r3 * (floors > 5 ? 3 : 4))], seed: tr.seed * 7 + i * 31 + k * 5 + (side > 0 ? 1 : 0), half: Math.max(len, dep) / 2 + 2 });
        }
      }
    }
    this._cityCache.set(i, out);
    return out;
  }

  /** is (x, s) inside a city block footprint (trees keep out)? */
  _inCity(x, s) {
    if (!this.map.city || this.level.finishS === undefined) return false;
    const i = Math.floor(s / SEG);
    for (let k = i - 1; k <= i + 1; k++) {
      const list = this._cityBlocks(k);
      if (list) for (const b of list) if (Math.abs(b.s - s) < b.half && Math.abs(b.x - x) < b.half) return true;
    }
    return false;
  }

  _spawnSet(it) {
    const e = { type: 'set', it, s: it.s, x: it.x, y: it.y, z: -it.s, alive: true, r: 0, obj: null, extra: [] };
    if (it.kind === 'lifttower') {
      // a Combi-1 tower with the rope down to the next tower or the bottom station
      const g = new THREE.Group();
      const tw = M.createGondolaTower(12);
      tw.position.set(it.x, it.y, -it.s); g.add(tw);
      const next = this.level.fixed.filter((f) => f.type === 'set' && (f.kind === 'lifttower' || f.kind === 'liftstation') && f.s > it.s).sort((a, b) => a.s - b.s)[0];
      if (next) {
        const a = { x: it.x, y: it.y + 12.4, s: it.s };
        const b = { x: next.x, y: next.y + (next.kind === 'liftstation' ? 5.8 : 12.4), s: next.s };
        const at = (f, lane) => ({ x: a.x + (b.x - a.x) * f + lane, y: a.y + (b.y - a.y) * f - 2.4 * 4 * f * (1 - f), z: -(a.s + (b.s - a.s) * f) });
        const pts = [];
        for (const lane of [-2.25, 2.25]) {
          let prev = null;
          for (let k = 0; k <= 12; k++) { const p = at(k / 12, lane); if (prev) pts.push(prev.x, prev.y, prev.z, p.x, p.y, p.z); prev = p; }
        }
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        g.add(new THREE.LineSegments(geo, this.cableMat));
        e.dispose = () => geo.dispose();
        // Combi lifts: 8-seat cabins alternate with 4-seat chairs on one rope
        const cab = M.createGondolaCabin(); const p1 = at(0.33, -2.25); cab.position.set(p1.x, p1.y, p1.z); g.add(cab);
        const ch = this._chair(); const p2 = at(0.66, 2.25); ch.position.set(p2.x, p2.y, p2.z); g.add(ch);
      }
      g.traverse((m) => { if (m.isMesh) m.castShadow = false; });
      this.root.add(g);
      e.obj = g;
      e.r = 0.9; e.solid = true; e.top = it.y + 12; e.kind = 'tower';
      return e;
    }
    const o = this._setTemplate(it.kind, it).clone();
    o.position.set(it.x, it.y - 0.05, -it.s);
    o.rotation.y = it.rot;
    this.root.add(o);
    e.obj = o;
    // a warm light pool at the front, and colliders along the footprint (the long axis is local X)
    const fx = Math.sin(it.rot), fz = Math.cos(it.rot);
    const ax = Math.cos(it.rot), az = -Math.sin(it.rot);
    const pool = this._lightPool(it.x + fx * 11, it.y, -it.s + fz * 11, 16);
    this.root.add(pool); e.extra.push(pool);
    const C = { hotel: [46, 15], midstation: [30, 12], gondolastation: [26, 14], liftstation: [11, 8], restaurant: [10, 8.5] }[it.kind];
    if (C) {
      const r = C[1] / 2;
      e.colliders = [];
      for (let t = -C[0] / 2 + r; t <= C[0] / 2 - r + 0.01; t += Math.max(r * 1.3, 1)) {
        const cx = it.x + ax * t, cz = -it.s + az * t;
        e.colliders.push({ type: 'wall', kind: 'wall', s: -cz, x: cx, y: it.y, z: cz, r, solid: true, top: it.y + 12, alive: true, obj: null, extra: [] });
      }
    }
    return e;
  }

  _chair() {
    const g = new THREE.Group();
    const ink = mat(PAL.pole), seat = mat(PAL.rockDark), snow = mat(PAL.snow);
    const B = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(this._chairGeo(w, h, d), m); o.position.set(x, y, z); g.add(o); };
    B(0.1, 1.8, 0.1, ink, 0, -0.9, 0);
    B(2.4, 0.12, 0.7, seat, 0, -1.85, 0);
    B(2.4, 0.8, 0.1, seat, 0, -1.45, -0.32);
    B(2.3, 0.1, 0.6, snow, 0, -1.75, 0);
    B(2.4, 0.06, 0.06, ink, 0, -1.3, 0.45);
    return g;
  }
  _chairGeo(w, h, d) {
    const k = w + ',' + h + ',' + d;
    if (!this._chairGeos) this._chairGeos = new Map();
    if (!this._chairGeos.has(k)) this._chairGeos.set(k, this._geo(new THREE.BoxGeometry(w, h, d)));
    return this._chairGeos.get(k);
  }

  // ---------------------------------------------------------------- update
  update(dt, sPlayer, playerPos) {
    this.time += dt;
    this.lastS = sPlayer;
    const tr = this.track;
    if (this.alatau) this.alatau.update(dt, sPlayer);
    if (this.landmarks) this.landmarks.update(dt, sPlayer);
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
    if (changed) { this._rebuildForestInstances(); if (this.alatau) this._alatauHole(); }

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
      const from = this.pylons ? this.pylons[0] + 15 : 200;
      const to = this.pylons ? this.pylons[this.pylons.length - 1] : Infinity;
      if (sC < from || sC > to || (this.level.finishS !== undefined && sC > this.level.finishS - 40)) { c.visible = false; continue; }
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

  /** the real mountains leave a hole where the streamed terrain chunks are (contiguous run of chunk indices) */
  _alatauHole() {
    let lo = Infinity, hi = -Infinity;
    for (const c of this.chunks.keys()) { if (c < lo) lo = c; if (c > hi) hi = c; }
    if (lo <= hi) this.alatau.setHole(lo * CHUNK, (hi + 1) * CHUNK);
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
    this.disposed = true;
    if (this.alatau) this.alatau.dispose();
    if (this.landmarks) this.landmarks.dispose();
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
    for (const g of this.setGeos) g.dispose();
    for (const t of this.setTex) t.dispose();
    for (const m of this.setMats) m.dispose();
    if (this.scrubSet) { this.scrubSet.dispose(); this.scrubGeo.dispose(); this.scrubMat.dispose(); }
  }
}
