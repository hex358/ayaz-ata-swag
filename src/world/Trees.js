// Realistic-ish Tian Shan spruce (Picea schrenkiana): a narrow candle of drooping,
// jagged branch tiers with snow lying on them. Built once per variant, then instanced.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PAL } from './palette.js';
import { mulberry32 } from './Track.js';

const H = 10; // authored height; instances scale to the wanted height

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
    needles: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide, flatShading: true }),
    snow: new THREE.MeshStandardMaterial({ color: PAL.snow, roughness: 0.95, metalness: 0, flatShading: true }),
    trunk: new THREE.MeshStandardMaterial({ color: PAL.trunk, roughness: 0.95, metalness: 0 }),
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
