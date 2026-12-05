// Realistic-ish Tian Shan spruce (Picea schrenkiana): a narrow candle of drooping,
// jagged branch tiers with snow lying on them. Built once per variant, then instanced.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PAL } from './palette.js';
import { mulberry32 } from './Track.js';

const H = 10; // authored height; instances scale to the wanted height

// ---------------------------------------------------------------- wind
/** shared wind clock (World.update advances it); every tree material sways with it */
export const WIND = { value: 0 };
/** Trees sway gently: a sine keyed to the tree's world position, growing with height (instanced meshes too). */
export function windy(m, height = H) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = WIND;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        vec3 wo = vec3(modelMatrix[3][0], modelMatrix[3][1], modelMatrix[3][2]);
        #ifdef USE_INSTANCING
          wo += mat3(modelMatrix) * vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #endif
        float k = max(position.y - ${(height * 0.1).toFixed(2)}, 0.0) / ${(height * 0.9).toFixed(2)}; k *= k;
        float ph = uWind * 1.25 + wo.x * 0.11 + wo.z * 0.07;
        float sw = sin(ph) * 0.7 + sin(ph * 2.3 + 1.3) * 0.3;
        transformed.x += sw * k * ${(height * 0.026).toFixed(3)};
        transformed.z += cos(ph * 0.8 + 0.5) * k * ${(height * 0.012).toFixed(3)};
      }`);
  };
  m.customProgramCacheKey = () => 'wind' + height;
  return m;
}
const windClones = new Map();
/** a swaying copy of a shared material (the far forest borrows palette materials used elsewhere) */
export function windClone(m, height = H) {
  const key = m.uuid + height;
  if (!windClones.has(key)) windClones.set(key, windy(m.clone(), height));
  return windClones.get(key);
}

function tierGeometry(rnd, yTop, drop, radius, segs, colTop, colRim) {
  // a star-shaped skirt: centre top -> mid ring -> jagged drooping rim
  const pos = [], col = [], idx = [];
  pos.push(0, yTop, 0); col.push(colTop.r, colTop.g, colTop.b);
  const n = segs * 2;
  const a0 = rnd() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * Math.PI * 2;
    const tip = i % 2 === 0;
    const rm = radius * 0.45 * (0.9 + rnd() * 0.2);
    pos.push(Math.cos(a) * rm, yTop - drop * 0.35, Math.sin(a) * rm);
    col.push(colTop.r, colTop.g, colTop.b);
  }
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.12;
    const tip = i % 2 === 0;
    const r = radius * (tip ? 1 : 0.62) * (0.85 + rnd() * 0.3);
    const y = yTop - drop * (tip ? 1.0 + rnd() * 0.25 : 0.7);
    pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
    const c = tip ? colRim : colTop;
    col.push(c.r, c.g, c.b);
  }
  for (let i = 0; i < n; i++) {
    const m0 = 1 + i, m1 = 1 + ((i + 1) % n);
    const r0 = 1 + n + i, r1 = 1 + n + ((i + 1) % n);
    idx.push(0, m1, m0);
    idx.push(m0, m1, r0, m1, r1, r0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g.toNonIndexed();
}

function snowCap(rnd, yTop, drop, radius, segs) {
  // a thin white blanket on the upper half of a tier, a bit lumpy
  const pos = [], idx = [];
  pos.push(0, yTop + 0.06, 0);
  const n = segs;
  const a0 = rnd() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * Math.PI * 2;
    const r = radius * (0.5 + rnd() * 0.32);
    pos.push(Math.cos(a) * r, yTop - drop * (0.38 + rnd() * 0.25) + 0.05, Math.sin(a) * r);
  }
  for (let i = 0; i < n; i++) idx.push(0, 1 + ((i + 1) % n), 1 + i);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g.toNonIndexed();
}

function buildSpruce(seed, { tiers = 12, segs = 8, snowy = 0.8 } = {}) {
  const rnd = mulberry32(seed);
  const needleDark = new THREE.Color(PAL.spruceDark).multiplyScalar(0.82);
  const needleTip = new THREE.Color(PAL.spruceLight).lerp(new THREE.Color(PAL.spruce), 0.4);
  const needles = [], snow = [];
  const maxR = H * (0.15 + rnd() * 0.03);
  const base = 1.3;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const yTop = base + (H - base - 0.4) * Math.pow(t, 0.92) + 0.5;
    const r = maxR * Math.pow(1 - t, 0.85) * (0.92 + rnd() * 0.16) + 0.25;
    const drop = 0.9 + (1 - t) * 0.55;
    const cTop = needleDark.clone().lerp(needleTip, rnd() * 0.25);
    const cRim = needleTip.clone().multiplyScalar(0.9 + rnd() * 0.2);
    needles.push(tierGeometry(rnd, yTop, drop, r, segs, cTop, cRim));
    if (rnd() < snowy) snow.push(snowCap(rnd, yTop, drop, r, segs));
  }
  // leader at the very top
  const top = new THREE.ConeGeometry(0.22, 1.3, 6); top.translate(0, H - 0.2, 0);
  const tc = []; for (let i = 0; i < top.attributes.position.count; i++) tc.push(needleDark.r, needleDark.g, needleDark.b);
  top.setAttribute('color', new THREE.Float32BufferAttribute(tc, 3));
  needles.push(top.toNonIndexed());
  const trunk = new THREE.CylinderGeometry(0.12, 0.24, base + 1.2, 6); trunk.translate(0, (base + 1.2) / 2, 0);
  const gN = mergeGeometries(needles.map((g) => { g.deleteAttribute('uv'); g.deleteAttribute('normal'); return g; }));
  gN.computeVertexNormals();
  const gS = mergeGeometries(snow);
  gS.computeVertexNormals();
  return { needles: gN, snow: gS, trunk };
}

let shared = null;
function materials() {
  if (shared) return shared;
  shared = {
    needles: windy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide, flatShading: true })),
    snow: windy(new THREE.MeshStandardMaterial({ color: PAL.snow, roughness: 0.95, metalness: 0, flatShading: true })),
    trunk: windy(new THREE.MeshStandardMaterial({ color: PAL.trunk, roughness: 0.95, metalness: 0 })),
  };
  return shared;
}

const cache = new Map();
/** [{ geometry, material }] for instancing, authored 10 m tall (scale = height / 10). */
export function spruceParts(variant = 0) {
  if (!cache.has(variant)) {
    const g = buildSpruce(1013 + variant * 7919, { tiers: 11 + variant, segs: 8, snowy: 0.75 + variant * 0.08 });
    const m = materials();
    cache.set(variant, [{ geometry: g.needles, material: m.needles }, { geometry: g.snow, material: m.snow }, { geometry: g.trunk, material: m.trunk }]);
  }
  return cache.get(variant);
}

export const SPRUCE_H = H;

// ---------------------------------------------------------------- Scots pine (Burabay)
function vcol(g, c) { const a = []; for (let i = 0; i < g.attributes.position.count; i++) a.push(c.r, c.g, c.b); g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3)); return g; }
function strip(g) { g = g.index ? g.toNonIndexed() : g; if (g.attributes.uv) g.deleteAttribute('uv'); if (g.attributes.normal) g.deleteAttribute('normal'); return g; }

function buildPine(seed) {
  const rnd = mulberry32(seed);
  const bark = new THREE.Color(0x7a4a2e), barkTop = new THREE.Color(0xc0703f);
  const needle = new THREE.Color(0x1e3b2a), needleL = new THREE.Color(0x2f5a3c);
  const trunkParts = [], crown = [], snow = [];
  // tall straight trunk, orange-brown higher up like a real Scots pine
  const tr = new THREE.CylinderGeometry(0.14, 0.32, H * 0.82, 7, 4); tr.translate(0, H * 0.41, 0);
  const cols = []; const p = tr.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = p.getY(i) / (H * 0.82); const c = bark.clone().lerp(barkTop, Math.min(1, k * 1.3)); cols.push(c.r, c.g, c.b); }
  tr.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  trunkParts.push(strip(tr));
  // umbrella-like crown: flattened needle clumps on short branches in the top third
  const clumps = 7 + Math.floor(rnd() * 3);
  for (let i = 0; i < clumps; i++) {
    const y = H * (0.62 + rnd() * 0.36);
    const a = rnd() * Math.PI * 2, r = (1 - (y / H - 0.62) / 0.4) * 2.2 * (0.5 + rnd() * 0.6);
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    const br = new THREE.CylinderGeometry(0.05, 0.08, r + 0.2, 4); br.rotateZ(Math.PI / 2); br.rotateY(-a); br.translate(cx / 2, y - 0.2, cz / 2);
    trunkParts.push(strip(vcol(br, barkTop)));
    const cl = new THREE.IcosahedronGeometry(1.0 + rnd() * 0.6, 1); cl.scale(1.15, 0.7, 1.15); cl.translate(cx, y, cz);
    // jitter the clump so it reads as needles, not a pebble
    { const pp = cl.attributes.position; for (let q = 0; q < pp.count; q++) { pp.setXYZ(q, pp.getX(q) + (rnd() - 0.5) * 0.35, pp.getY(q) + (rnd() - 0.5) * 0.25, pp.getZ(q) + (rnd() - 0.5) * 0.35); } }
    crown.push(strip(vcol(cl, needle.clone().lerp(needleL, rnd() * 0.6))));
    const sc = new THREE.IcosahedronGeometry(0.8 + rnd() * 0.45, 0); sc.scale(1.1, 0.25, 1.1); sc.translate(cx, y + 0.5, cz);
    snow.push(strip(sc));
  }
  const gC = mergeGeometries(crown); gC.computeVertexNormals();
  const gT = mergeGeometries(trunkParts); gT.computeVertexNormals();
  const gS = mergeGeometries(snow); gS.computeVertexNormals();
  return { needles: gC, snow: gS, trunk: gT };
}

// ---------------------------------------------------------------- winter birch (Karaganda steppe)
function buildBirch(seed) {
  const rnd = mulberry32(seed);
  const white = new THREE.Color(0xe9e6df), dark = new THREE.Color(0x2a2a2a), twig = new THREE.Color(0x6b4a3a);
  const parts = [], snow = [];
  const tr = new THREE.CylinderGeometry(0.1, 0.2, H * 0.75, 7, 10); tr.translate(0, H * 0.375, 0);
  const cols = []; const p = tr.attributes.position;
  for (let i = 0; i < p.count; i++) { const mark = rnd() < 0.18; const c = mark ? dark : white; cols.push(c.r, c.g, c.b); }
  tr.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  parts.push(strip(tr));
  for (let i = 0; i < 14; i++) {
    const y = H * (0.35 + rnd() * 0.5), a = rnd() * Math.PI * 2, len = 1.2 + rnd() * 2.2;
    const br = new THREE.CylinderGeometry(0.02, 0.05, len, 4); br.translate(0, len / 2, 0);
    br.rotateZ(-(0.5 + rnd() * 0.6)); br.rotateY(a); br.translate(0, y, 0);
    parts.push(strip(vcol(br, twig)));
    if (rnd() < 0.5) { const sc = new THREE.IcosahedronGeometry(0.18, 0); sc.scale(1.6, 0.4, 1.6); const tip = new THREE.Vector3(0, len * 0.7, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), -(0.5)).applyAxisAngle(new THREE.Vector3(0, 1, 0), a); sc.translate(tip.x, y + tip.y, tip.z); snow.push(strip(sc)); }
  }
  // a wispy dark crown of fine twigs
  const crown = new THREE.IcosahedronGeometry(1.6, 1); crown.scale(1, 1.3, 1); crown.translate(0, H * 0.82, 0);
  const gN = strip(vcol(crown, new THREE.Color(0x4a3a33)));
  const gT = mergeGeometries(parts); gT.computeVertexNormals();
  const gS = snow.length ? mergeGeometries(snow) : new THREE.BufferGeometry(); if (snow.length) gS.computeVertexNormals();
  gN.computeVertexNormals();
  return { needles: gN, snow: gS, trunk: gT };
}

let shared2 = null;
function mats2() {
  if (shared2) return shared2;
  shared2 = {
    crown: windy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, flatShading: true })),
    wisp: windy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, transparent: true, opacity: 0.55, depthWrite: false })),
    snow: windy(new THREE.MeshStandardMaterial({ color: PAL.snow, roughness: 0.95, metalness: 0, flatShading: true })),
    bark: windy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 })),
  };
  return shared2;
}

/** instancing parts for any forest kind: 'spruce' | 'pine' | 'birch' */
export function treeParts(kind = 'spruce', variant = 0) {
  if (kind === 'spruce') return spruceParts(variant);
  const key = kind + variant;
  if (!cache.has(key)) {
    const m = mats2();
    const g = kind === 'pine' ? buildPine(2207 + variant * 613) : buildBirch(3307 + variant * 911);
    cache.set(key, [
      { geometry: g.needles, material: kind === 'pine' ? m.crown : m.wisp },
      { geometry: g.snow, material: m.snow },
      { geometry: g.trunk, material: m.bark },
    ]);
  }
  return cache.get(key);
}

/** single tree of any kind (on-piste islands) */
export function createTree(kind = 'spruce', height = 9, variant = 0) {
  const g = new THREE.Group();
  for (const { geometry, material } of treeParts(kind, variant)) {
    const m = new THREE.Mesh(geometry, material); m.castShadow = true; g.add(m);
  }
  g.scale.setScalar(height / H);
  return g;
}

/** A single spruce as a normal group (for the few trees standing on the piste). */
export function createRealSpruce(height = 9, variant = 0) {
  const g = new THREE.Group();
  for (const { geometry, material } of spruceParts(variant)) {
    const m = new THREE.Mesh(geometry, material);
    m.castShadow = true;
    g.add(m);
  }
  g.scale.setScalar(height / H);
  return g;
}
