// Ayaz Ata on Shymbulak: every 3D model of the game, built in code.
//
// Conventions
//  - Y up, metres.
//  - Characters and vehicles face -Z, origin at the feet / ground centre.
//  - Houses face +Z (front door), origin at the ground centre.
//  - Props that present something to the player (signs, gate banner, snowman,
//    bench) also face +Z: the follow camera sits behind a skier travelling -Z,
//    so +Z faces are the ones the player reads.
//  - Every colour comes from PAL, every material from mat()/glow(). The only
//    extra materials are the canvas-textured boards (signs, banner, ornament
//    felt), which need a white Lambert carrying a map.
//  - Static models are "baked": built once from primitives, merged into one
//    geometry per material and cached, so every instance shares geometry and
//    costs one draw call per material.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PAL, mat, glow } from './palette.js';

const TAU = Math.PI * 2;
const HALF_PI = Math.PI / 2;
const GARLAND = [PAL.garlandA, PAL.garlandB, PAL.garlandC, PAL.garlandD];
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------------------
// Geometry cache: identical primitives are shared by every model.
// ---------------------------------------------------------------------------
const GEO = new Map();
const r3 = (n) => Math.round(n * 1000) / 1000;
function cached(key, make) {
  let g = GEO.get(key);
  if (!g) { g = make(); GEO.set(key, g); }
  return g;
}
const box = (w, h, d) => cached(`box${r3(w)},${r3(h)},${r3(d)}`, () => new THREE.BoxGeometry(w, h, d));
const cyl = (rt, rb, h, s = 8, open = false) =>
  cached(`cyl${r3(rt)},${r3(rb)},${r3(h)},${s},${open}`, () => new THREE.CylinderGeometry(rt, rb, h, s, 1, open));
const cone = (r, h, s = 8) => cached(`cone${r3(r)},${r3(h)},${s}`, () => new THREE.ConeGeometry(r, h, s));
const sph = (r, ws = 8, hs = 6) => cached(`sph${r3(r)},${ws},${hs}`, () => new THREE.SphereGeometry(r, ws, hs));
const hemi = (r, ws = 9, hs = 4) =>
  cached(`hemi${r3(r)},${ws},${hs}`, () => new THREE.SphereGeometry(r, ws, hs, 0, TAU, 0, HALF_PI));
const ico = (r, d = 0) => cached(`ico${r3(r)},${d}`, () => new THREE.IcosahedronGeometry(r, d));
const dode = (r) => cached(`dode${r3(r)}`, () => new THREE.DodecahedronGeometry(r, 0));
const octa = (r) => cached(`octa${r3(r)}`, () => new THREE.OctahedronGeometry(r, 0));
const torus = (R, t, rs = 4, ts = 10, arc = TAU) =>
  cached(`tor${r3(R)},${r3(t)},${rs},${ts},${r3(arc)}`, () => new THREE.TorusGeometry(R, t, rs, ts, arc));
const plane = (w, h) => cached(`pl${r3(w)},${r3(h)}`, () => new THREE.PlaneGeometry(w, h));

/** Extruded 2D outline (array of [x,y]) centred on z, depth d. Cached by key. */
function extrude(key, pts, d) {
  return cached(`ext${key},${r3(d)}`, () => {
    const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
    g.translate(0, 0, -d / 2);
    return g;
  });
}
const tri = (w, h, d) => extrude(`tri${r3(w)},${r3(h)}`, [[-w / 2, 0], [w / 2, 0], [0, h]], d);
function starGeo(R, r, d) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = HALF_PI + (i * Math.PI) / 5;
    const rr = i % 2 ? r : R;
    pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
  }
  return extrude(`star${r3(R)},${r3(r)}`, pts, d);
}

// ---------------------------------------------------------------------------
// Scene-graph helpers
// ---------------------------------------------------------------------------
/** Add a mesh: pos [x,y,z], rot [x,y,z] (radians), scl number | [x,y,z]. */
function add(parent, geometry, material, pos, rot, scl) {
  const m = new THREE.Mesh(geometry, material);
  if (pos) m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  if (scl !== undefined) {
    if (typeof scl === 'number') m.scale.setScalar(scl);
    else m.scale.set(scl[0], scl[1], scl[2]);
  }
  m.castShadow = true;
  parent.add(m);
  return m;
}
function grp(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (parent) parent.add(g);
  return g;
}
/** Place a cylinder-like (Y-axis) geometry between two points. */
function between(parent, geometry, material, a, b, thickness = 1) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(geometry, material);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.scale.set(thickness, len, thickness);
  m.castShadow = true;
  parent.add(m);
  return m;
}

/** Deterministic PRNG so baked variants never change between loads. */
function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
/** Non-indexed copy with each unique vertex nudged randomly (rocks, snow). */
function jittered(geo, amount, seed) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const pos = g.attributes.position;
  const r = rng(seed);
  const seen = new Map();
  for (let i = 0; i < pos.count; i++) {
    const k = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    let o = seen.get(k);
    if (!o) { o = [(r() - 0.5) * amount, (r() - 0.5) * amount, (r() - 0.5) * amount]; seen.set(k, o); }
    pos.setXYZ(i, pos.getX(i) + o[0], pos.getY(i) + o[1], pos.getZ(i) + o[2]);
  }
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------------------
// Baking: merge a static build into one geometry per material, cache it.
// ---------------------------------------------------------------------------
const BAKED = new Map();
function bake(key, build) {
  if (BAKED.has(key)) return BAKED.get(key);
  const root = build();
  root.updateMatrixWorld(true);
  const buckets = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    for (const n of Object.keys(g.attributes)) {
      if (n !== 'position' && n !== 'normal' && n !== 'uv') g.deleteAttribute(n);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    g.clearGroups();
    if (!buckets.has(o.material)) buckets.set(o.material, []);
    buckets.get(o.material).push(g);
  });
  const parts = [];
  for (const [material, list] of buckets) {
    const geometry = mergeGeometries(list, false);
    list.forEach((g) => g.dispose());
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    parts.push({ geometry, material });
  }
  BAKED.set(key, parts);
  return parts;
}
function instantiate(parts, name) {
  const g = new THREE.Group();
  g.name = name;
  for (const p of parts) {
    const m = new THREE.Mesh(p.geometry, p.material);
    m.castShadow = true;
    m.receiveShadow = !p.material.isMeshBasicMaterial;
    g.add(m);
  }
  return g;
}
const baked = (key, name, build) => instantiate(bake(key, build), name);

// ---------------------------------------------------------------------------
// Canvas textures (signs, banner, felt ornament). Cyrillic + Kazakh safe.
// ---------------------------------------------------------------------------
const FONT = '"Nunito Variable", "Nunito", "Arial Rounded MT Bold", system-ui, sans-serif';
const css = (c) => '#' + new THREE.Color(c).getHexString();
const rgba = (c, a) => { const h = new THREE.Color(c).getHex(); return `rgba(${(h >> 16) & 255},${(h >> 8) & 255},${h & 255},${a})`; };
const TEXMAT = new Map();
/** White Lambert carrying a canvas map; cached by key. */
function texMat(key, w, h, draw, setup, opts = {}) {
  if (TEXMAT.has(key)) return TEXMAT.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (setup) setup(tex);
  const m = new THREE.MeshLambertMaterial({ map: tex, ...opts });
  TEXMAT.set(key, m);
  return m;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
/** Light-wood board with dark-wood bold text, optional arrow. */
function drawBoard(ctx, w, h, lines, arrow) {
  ctx.fillStyle = css(PAL.woodLight);
  ctx.fillRect(0, 0, w, h);
  // planks
  const planks = Math.max(2, Math.round(h / 90));
  ctx.strokeStyle = css(PAL.wood);
  ctx.lineWidth = Math.max(2, h * 0.012);
  for (let i = 1; i < planks; i++) {
    ctx.beginPath();
    ctx.moveTo(0, (h * i) / planks);
    ctx.lineTo(w, (h * i) / planks);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = Math.max(1, h * 0.006);
  const r = rng(lines.join('').length + 7);
  for (let i = 0; i < 14; i++) {
    const y = r() * h, x = r() * w * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + w * 0.1, y + (r() - 0.5) * 10, x + w * 0.2, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // border
  const bw = Math.max(6, Math.min(w, h) * 0.06);
  ctx.strokeStyle = css(PAL.woodDark);
  ctx.lineWidth = bw;
  roundRect(ctx, bw / 2, bw / 2, w - bw, h - bw, bw);
  ctx.stroke();
  // arrow
  const ink = css(PAL.woodDark);
  let left = bw * 2, right = w - bw * 2;
  if (arrow === 'left' || arrow === 'right') {
    const aw = Math.min(h * 0.75, w * 0.2), ah = Math.min(h * 0.6, 160);
    const cx = arrow === 'left' ? left + aw / 2 : right - aw / 2;
    const cy = h / 2, s = arrow === 'left' ? -1 : 1;
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(cx + s * aw / 2, cy);
    ctx.lineTo(cx, cy - ah / 2);
    ctx.lineTo(cx, cy - ah / 5);
    ctx.lineTo(cx - s * aw / 2, cy - ah / 5);
    ctx.lineTo(cx - s * aw / 2, cy + ah / 5);
    ctx.lineTo(cx, cy + ah / 5);
    ctx.lineTo(cx, cy + ah / 2);
    ctx.closePath();
    ctx.fill();
    if (arrow === 'left') left += aw + bw; else right -= aw + bw;
  }
  // text: auto-fit size per board
  const avail = right - left;
  const n = Math.max(1, lines.length);
  let size = Math.floor(((h - bw * 4) / n) * 0.78);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const font = (s) => `bold ${s}px ${FONT}`;
  ctx.font = font(size);
  const widest = () => Math.max(...lines.map((l) => ctx.measureText(l).width), 1);
  while (size > 10 && widest() > avail) { size -= 2; ctx.font = font(size); }
  ctx.fillStyle = ink;
  const lh = size * 1.12;
  const y0 = h / 2 - (lh * (n - 1)) / 2;
  lines.forEach((l, i) => ctx.fillText(l, (left + right) / 2, y0 + i * lh + size * 0.04));
}

/** Red felt band with the qoshqar-muiz (ram's horn) motif, tiles along u. */
function drawQoshqar(ctx, w, h, field = PAL.feltOrnament, ink = PAL.felt) {
  ctx.fillStyle = css(field);
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = css(PAL.ornament);
  ctx.fillRect(0, h * 0.05, w, h * 0.07);
  ctx.fillRect(0, h * 0.88, w, h * 0.07);
  ctx.strokeStyle = css(ink);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = h * 0.085;
  const motifs = 2;
  for (let m = 0; m < motifs; m++) {
    const x0 = (w / motifs) * (m + 0.5), cy = h * 0.47, R = h * 0.26;
    ctx.beginPath();
    ctx.moveTo(x0, h * 0.8);
    ctx.lineTo(x0, cy);
    ctx.stroke();
    for (const s of [-1, 1]) {
      ctx.beginPath();
      const cx = x0 + s * R;
      for (let i = 0; i <= 40; i++) {
        const u = i / 40, a = Math.PI + u * Math.PI * 2.4, r = R * (1 - u * 0.72);
        const x = cx + s * Math.cos(a) * r, y = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // little diamond between motifs
    const dx = (w / motifs) * (m + 1) - 1;
    ctx.fillStyle = css(PAL.ornament);
    ctx.beginPath();
    ctx.moveTo(dx, h * 0.3); ctx.lineTo(dx + h * 0.12, h * 0.5);
    ctx.lineTo(dx, h * 0.7); ctx.lineTo(dx - h * 0.12, h * 0.5);
    ctx.closePath();
    ctx.fill();
  }
}
function qoshqarMat(repeat = 1) {
  return texMat(`qoshqar${repeat}`, 512, 160, (c, w, h) => drawQoshqar(c, w, h), (t) => {
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(repeat, 1);
  });
}
/** Square carpet (tekemet / syrmaq): red field, gold border, horn motifs. */
function carpetMat() {
  return texMat('carpet', 512, 512, (ctx, w, h) => {
    ctx.fillStyle = css(PAL.feltOrnament);
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = css(PAL.ornament);
    ctx.fillRect(18, 18, w - 36, h - 36);
    ctx.fillStyle = css(PAL.feltOrnament);
    ctx.fillRect(40, 40, w - 80, h - 80);
    ctx.fillStyle = css(PAL.chapanDark);
    ctx.fillRect(70, 70, w - 140, h - 140);
    // central rhombus
    ctx.fillStyle = css(PAL.ornament);
    ctx.beginPath();
    ctx.moveTo(w / 2, 110); ctx.lineTo(w - 110, h / 2); ctx.lineTo(w / 2, h - 110); ctx.lineTo(110, h / 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = css(PAL.feltOrnament);
    ctx.beginPath();
    ctx.moveTo(w / 2, 150); ctx.lineTo(w - 150, h / 2); ctx.lineTo(w / 2, h - 150); ctx.lineTo(150, h / 2);
    ctx.closePath();
    ctx.fill();
    // horn motif in the middle and in the corners
    ctx.save();
    ctx.translate(w / 2 - 80, h / 2 - 50);
    drawHorn(ctx, 160, 100, PAL.felt);
    ctx.restore();
    for (const [x, y] of [[80, 80], [w - 80, 80], [80, h - 80], [w - 80, h - 80]]) {
      ctx.save();
      ctx.translate(x - 40, y - 25);
      drawHorn(ctx, 80, 50, PAL.ornament);
      ctx.restore();
    }
  });
}
function drawHorn(ctx, w, h, color) {
  ctx.strokeStyle = css(color);
  ctx.lineWidth = h * 0.14;
  ctx.lineCap = 'round';
  const x0 = w / 2, cy = h * 0.5, R = w * 0.22;
  ctx.beginPath(); ctx.moveTo(x0, h * 0.95); ctx.lineTo(x0, cy); ctx.stroke();
  for (const s of [-1, 1]) {
    ctx.beginPath();
    const cx = x0 + s * R;
    for (let i = 0; i <= 30; i++) {
      const u = i / 30, a = Math.PI + u * Math.PI * 2.3, r = R * (1 - u * 0.7);
      const x = cx + s * Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

// ---------------------------------------------------------------------------
// String lights: sagging cable + glowing bulbs cycling garland colours.
// Merged into one cable mesh + one mesh per bulb colour (<= 5 draw calls).
// ---------------------------------------------------------------------------
const UP = new THREE.Vector3(0, 1, 0);
function lightsInto(parent, points, { sag = 0.1, spacing = 0.45, bulb = 0.075, cable = 0.016, offset = 0, intensity = 2.2 } = {}) {
  if (!points || points.length < 2) return parent;
  const poly = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const d = a.distanceTo(b);
    const n = sag > 0 ? Math.max(2, Math.ceil(d / 0.3)) : 1;
    for (let k = i === 0 ? 0 : 1; k <= n; k++) {
      const u = k / n;
      const p = a.clone().lerp(b, u);
      p.y -= sag * d * 4 * u * (1 - u);
      poly.push(p);
    }
  }
  const cableGeos = [];
  const bulbGeos = [[], [], [], []];
  const base = cyl(Math.max(cable, 0.001), Math.max(cable, 0.001), 1, 3, true);
  const bulbG = octa(bulb);
  const q = new THREE.Quaternion(), q0 = new THREE.Quaternion(), m4 = new THREE.Matrix4();
  const s = new THREE.Vector3(), dir = new THREE.Vector3(), mid = new THREE.Vector3();
  let carry = spacing * 0.5, ci = offset;
  for (let i = 0; i < poly.length - 1; i++) {
    const a = poly[i], b = poly[i + 1];
    dir.subVectors(b, a);
    const len = dir.length();
    if (len < 1e-4) continue;
    q.setFromUnitVectors(UP, dir.clone().divideScalar(len));
    mid.addVectors(a, b).multiplyScalar(0.5);
    m4.compose(mid, q, s.set(1, len, 1));
    cableGeos.push(base.clone().applyMatrix4(m4));
    let tp = carry;
    while (tp <= len) {
      const p = a.clone().lerp(b, tp / len);
      p.y -= bulb * 0.95;
      m4.compose(p, q0, s.set(1, 1.35, 1));
      bulbGeos[ci % 4].push(bulbG.clone().applyMatrix4(m4));
      ci++;
      tp += spacing;
    }
    carry = tp - len;
  }
  if (cable > 0 && cableGeos.length) add(parent, mergeGeometries(cableGeos), mat(PAL.pole));
  bulbGeos.forEach((list, c) => {
    if (list.length) add(parent, mergeGeometries(list), glow(GARLAND[c], intensity));
  });
  return parent;
}

// ===========================================================================
// AYAZ ATA: chibi Kazakh Grandfather Frost on skis.
// ===========================================================================
const HIP = 0.62;        // standing hip height
const THIGH = 0.24, SHIN = 0.22, ANKLE_Y = 0.19;

/** Ginger puppy head peeking out (used in the sack). Built facing -Z. */
function puppyHead(parent) {
  const ginger = mat(PAL.woodLight), white = mat(PAL.fur), ink = mat(PAL.pole);
  add(parent, sph(0.11, 6, 4), ginger, [0, 0.06, 0]);
  add(parent, sph(0.055, 5, 3), white, [0, 0.025, -0.085], null, [1.1, 0.8, 1]);
  add(parent, box(0.035, 0.025, 0.025), ink, [0, 0.05, -0.135]);
  for (const s of [-1, 1]) {
    add(parent, box(0.024, 0.034, 0.02), ink, [s * 0.045, 0.09, -0.092]);
    add(parent, cone(0.045, 0.085, 3), ginger, [s * 0.075, 0.155, 0.0], [0, 0, -s * 0.35]);
  }
}

export function createAyazAta() {
  const group = new THREE.Group();
  group.name = 'AyazAta';
  const M = {
    chapan: mat(PAL.chapan), chapanDark: mat(PAL.chapanDark), gold: mat(PAL.ornament),
    fur: mat(PAL.fur), skin: mat(PAL.skin), cheek: mat(PAL.cheek), beard: mat(PAL.beard),
    ink: mat(PAL.pole), bag: mat(PAL.bag), ski: mat(PAL.ski), boot: mat(PAL.woodDark),
  };

  // --- skis + boots: always flat on the ground plane -----------------------
  const skis = grp(group);
  for (const s of [-1, 1]) {
    add(skis, box(0.12, 0.04, 1.56), M.ski, [s * 0.15, 0.02, 0.03]);
    add(skis, box(0.12, 0.04, 0.17), M.ski, [s * 0.15, 0.052, -0.815], [0.55, 0, 0]);
    add(skis, box(0.16, 0.13, 0.27), M.boot, [s * 0.15, 0.105, -0.02]);
  }

  // --- hips: crouch moves this down, legs solve two-bone IK ----------------
  const hips = grp(group, 0, HIP, 0);
  const legs = [];
  for (const s of [-1, 1]) {
    const thigh = grp(hips, s * 0.14, 0, 0);
    add(thigh, cyl(0.085, 0.075, THIGH, 5), M.chapanDark, [0, -THIGH / 2, 0]);
    const shin = grp(thigh, 0, -THIGH, 0);
    add(shin, cyl(0.075, 0.07, SHIN + 0.02, 5), M.chapanDark, [0, -SHIN / 2, 0]);
    legs.push({ thigh, shin });
  }

  // --- body: robe, belt, fur, ornament -------------------------------------
  const body = grp(hips);
  add(body, cyl(0.24, 0.34, 0.56, 10), M.chapan, [0, 0.13, 0]);
  add(body, cyl(0.36, 0.365, 0.09, 10), M.fur, [0, -0.14, 0]);
  add(body, cyl(0.333, 0.339, 0.055, 10, true), M.gold, [0, -0.075, 0]);
  add(body, cyl(0.296, 0.302, 0.07, 10), M.gold, [0, 0.12, 0]);
  add(body, box(0.1, 0.56, 0.05), M.fur, [0, 0.13, -0.29], [0.178, 0, 0]);
  for (const s of [-1, 1]) add(body, box(0.03, 0.56, 0.05), M.gold, [s * 0.065, 0.13, -0.287], [0.178, 0, 0]);
  add(body, box(0.13, 0.1, 0.05), M.gold, [0, 0.12, -0.31]);
  add(body, torus(0.2, 0.07, 3, 10), M.fur, [0, 0.42, 0], [HALF_PI, 0, 0]);

  // --- head -----------------------------------------------------------------
  const head = grp(body, 0, 0.44, 0);
  add(head, sph(0.27, 9, 7), M.skin, [0, 0.24, 0]);
  for (const s of [-1, 1]) {
    add(head, box(0.05, 0.075, 0.03), M.ink, [s * 0.09, 0.28, -0.243]);
    add(head, box(0.1, 0.035, 0.04), M.fur, [s * 0.095, 0.355, -0.225], [0, 0, -s * 0.18]);
    add(head, sph(0.05, 5, 3), M.cheek, [s * 0.155, 0.2, -0.2], null, [1, 0.7, 0.6]);
  }
  add(head, sph(0.055, 6, 4), M.cheek, [0, 0.215, -0.275]);
  // beard pivots near the chin so it can bounce
  const beard = grp(head, 0, 0.16, -0.1);
  add(beard, sph(0.25, 8, 6), M.beard, [0, -0.13, -0.03], null, [1.05, 0.85, 0.75]);
  add(beard, cone(0.17, 0.3, 7), M.beard, [0, -0.36, -0.04], [Math.PI, 0, 0]);
  for (const s of [-1, 1]) add(beard, sph(0.065, 5, 4), M.beard, [s * 0.07, 0.03, -0.17], [0, 0, s * 0.35], [1.35, 0.7, 0.8]);
  // tall fur-trimmed hat
  const hat = grp(head, 0, 0.42, 0.01);
  hat.rotation.x = 0.1;
  add(hat, cyl(0.255, 0.265, 0.13, 10), M.fur, [0, 0.04, 0]);
  add(hat, cyl(0.145, 0.215, 0.27, 10), M.chapan, [0, 0.235, 0]);
  add(hat, cyl(0.2, 0.207, 0.05, 10, true), M.gold, [0, 0.14, 0]);
  add(hat, box(0.085, 0.085, 0.03), M.gold, [0, 0.24, -0.18], [0.245, 0, Math.PI / 4]);
  add(hat, ico(0.075, 0), M.fur, [0, 0.39, 0]);

  // --- arms + poles -----------------------------------------------------------
  const arms = [];
  for (const s of [-1, 1]) {
    const arm = grp(body, s * 0.27, 0.36, 0);
    const sleeve = add(arm, cyl(0.08, 0.1, 0.3, 6), M.chapan, [0, -0.14, 0]);
    const cuff = add(arm, cyl(0.11, 0.11, 0.07, 6), M.fur, [0, -0.3, 0]);
    const hand = grp(arm, 0, -0.36, 0);
    add(hand, sph(0.075, 6, 4), M.bag, [0, 0, 0], null, [1, 1.1, 1]);
    const pole = grp(hand);
    add(pole, cyl(0.014, 0.014, 0.9, 3, true), M.ink, [0, -0.35, 0]);
    add(pole, cyl(0.07, 0.07, 0.015, 6), M.ink, [0, -0.7, 0]);
    arms.push({ arm, sleeve, cuff, hand, pole, s });
  }
  const [armL, armR] = arms;

  // --- gift sack on the back, tied with gold string -------------------------
  const sack = grp(body, 0, 0.3, 0.3);
  add(sack, sph(0.3, 8, 6), M.bag, [0, -0.02, 0.06], null, [1, 1.15, 0.85]);
  add(sack, cyl(0.08, 0.14, 0.14, 6), M.bag, [0, 0.33, 0.04]);
  add(sack, torus(0.095, 0.025, 3, 8), M.gold, [0, 0.31, 0.04], [HALF_PI, 0, 0]);
  add(sack, cyl(0.15, 0.08, 0.1, 6), M.bag, [0, 0.42, 0.04]);
  // puppy peeks out toward the camera behind (+Z)
  const puppyInBag = grp(sack, 0, 0.42, 0.06);
  puppyInBag.rotation.y = Math.PI;
  puppyHead(puppyInBag);
  puppyInBag.visible = false;

  const parts = {
    skis, hips, body, head, beard, hat, sack, puppyInBag,
    armL: armL.arm, armR: armR.arm, poleL: armL.pole, poleR: armR.pole,
    legL: legs[0].thigh, legR: legs[1].thigh,
  };

  // --- animation --------------------------------------------------------------
  const st = { speed: 0, lean: 0, crouch: 0, grab: 0, wave: 0, crash: 0, air: 0, phase: 0 };
  function update(dt = 0, s = {}) {
    dt = Math.min(Math.max(dt, 0), 0.1);
    const t = s.t ?? 0;
    const k = 1 - Math.exp(-dt * 12);
    st.speed += (clamp01(s.speed01 ?? 0) - st.speed) * k;
    st.lean += (Math.max(-1, Math.min(1, s.lean ?? 0)) - st.lean) * k;
    st.crouch += (clamp01(s.crouch ?? 0) - st.crouch) * k;
    st.grab += ((s.grab ? 1 : 0) - st.grab) * k;
    st.wave += ((s.wave ? 1 : 0) - st.wave) * k;
    st.air += ((s.airborne ? 1 : 0) - st.air) * k;
    st.crash += ((s.crashed ? 1 : 0) - st.crash) * (1 - Math.exp(-dt * 7));
    const sp = st.speed, ground = 1 - st.air;

    // hips + legs
    const crouch = clamp01(Math.max(st.crouch, st.grab * 0.9, st.crash, st.air * 0.35) + sp * 0.18);
    const breathe = Math.sin(t * 2.2) * 0.008 * (1 - sp);
    const hipY = HIP - crouch * 0.22 + breathe;
    hips.position.set(st.lean * 0.05, hipY, crouch * 0.03);
    const d = Math.min(THIGH + SHIN - 0.001, Math.max(0.08, hipY - ANKLE_Y));
    const a1 = Math.acos(clamp01((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d)));
    const knee = Math.acos(Math.max(-1, Math.min(1, (THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN))));
    for (const L of legs) {
      L.thigh.rotation.x = a1;
      L.shin.rotation.x = -(Math.PI - knee);
    }

    // body: lean into turns, tuck with speed, slump on crash
    const pitch = -0.06 - sp * 0.22 - crouch * 0.2 - st.grab * 0.35 - st.crash * 0.3 + st.air * 0.08;
    body.rotation.set(pitch, 0, -st.lean * 0.32 + st.crash * 0.4);
    head.rotation.set(-pitch * 0.6 - st.crash * 0.55, st.lean * 0.15, st.lean * 0.12 + st.crash * 0.25);
    hat.rotation.z = st.crash * 0.45;

    // arms: pole planting rhythm on the ground, balance in the air
    st.phase += dt * (2.4 + 2.6 * sp);
    const amp = Math.min(1, sp * 5) * (0.45 - 0.3 * sp) * ground * (1 - st.crash);
    const swing = Math.sin(st.phase) * amp;
    let rx = 0.3 + sp * 0.35 + swing, rz = 0.3 + st.air * 0.75;
    let lx = 0.3 + sp * 0.35 - swing, lz = -(0.3 + st.air * 0.75);
    rx = lerp(rx, 0.75, st.grab); rz = lerp(rz, 0.2, st.grab);
    lx = lerp(lx, -0.15, st.wave); lz = lerp(lz, -2.8 + Math.sin(t * 9) * 0.35, st.wave);
    rx = lerp(rx, -0.25, st.crash); rz = lerp(rz, 1.15, st.crash);
    lx = lerp(lx, -0.25, st.crash * (1 - st.wave)); lz = lerp(lz, -1.15, st.crash * (1 - st.wave));
    armR.arm.rotation.set(rx, 0, rz);
    armL.arm.rotation.set(lx, 0, lz);
    // reach: stretch the grabbing sleeve so the mitten meets the ski
    const g = st.grab;
    armR.sleeve.scale.y = 1 + 0.6 * g;
    armR.sleeve.position.y = -0.14 * (1 + 0.6 * g);
    armR.cuff.position.y = -0.3 - 0.18 * g;
    armR.hand.position.y = -0.36 - 0.2 * g;
    for (const A of arms) {
      const ax = A.arm.rotation.x;
      A.pole.rotation.x = -(ax + pitch) - 0.25 - sp * 0.95 * ground;
      A.pole.rotation.z = -A.arm.rotation.z * 0.6;
    }

    // beard + sack bounce with speed
    const bounce = Math.sin(t * 17) * sp * ground;
    beard.position.y = 0.16 + bounce * 0.012;
    beard.rotation.x = bounce * 0.08 + st.air * 0.25;
    sack.rotation.x = 0.08 + Math.sin(t * 11 + 0.7) * 0.1 * sp * ground - st.air * 0.25;
    sack.rotation.z = -st.lean * 0.15;
    sack.position.y = 0.3 + Math.abs(Math.sin(t * 11)) * 0.03 * sp * ground + st.air * 0.05;
    if (puppyInBag.visible) {
      puppyInBag.rotation.z = Math.sin(t * 3) * 0.18;
      puppyInBag.position.y = 0.42 + Math.abs(Math.sin(t * 5)) * 0.02;
    }
  }
  update(0, {});
  return { group, parts, update };
}

// ===========================================================================
// NPCs: shared chibi rig, dressed per kind.
// ===========================================================================
function chibi({ scale = 1, headScale = 1, coat, coatLong = false, pants = PAL.chapanDark, boots = PAL.woodDark, mitten = coat, seed = 0 }) {
  const group = new THREE.Group();
  const rig = grp(group);
  rig.scale.setScalar(scale);
  const ink = mat(PAL.pole), cheek = mat(PAL.cheek);
  for (const s of [-1, 1]) {
    add(rig, cyl(0.075, 0.07, 0.36, 5), mat(pants), [s * 0.1, 0.26, 0]);
    add(rig, box(0.14, 0.1, 0.22), mat(boots), [s * 0.1, 0.05, -0.02]);
  }
  const body = grp(rig, 0, 0.42, 0);
  const torso = coatLong
    ? add(body, cyl(0.2, 0.34, 0.72, 8), mat(coat), [0, 0, 0])
    : add(body, cyl(0.2, 0.26, 0.46, 8), mat(coat), [0, 0.15, 0]);
  const topY = coatLong ? 0.36 : 0.38;
  const head = grp(body, 0, topY - 0.02, 0);
  head.scale.setScalar(headScale);
  const R = 0.24;
  add(head, sph(R, 9, 7), mat(PAL.skin), [0, R * 0.92, 0]);
  for (const s of [-1, 1]) {
    add(head, box(0.045, 0.065, 0.03), ink, [s * 0.08, R * 0.98, -R * 0.92]);
    add(head, sph(0.045, 5, 3), cheek, [s * 0.135, R * 0.72, -R * 0.78], null, [1, 0.7, 0.6]);
  }
  add(head, sph(0.03, 5, 3), cheek, [0, R * 0.8, -R * 0.99]);
  const arms = [], hands = [];
  for (const s of [-1, 1]) {
    const arm = grp(body, s * 0.21, topY - 0.08, 0);
    arm.rotation.z = s * 0.18;
    add(arm, cyl(0.06, 0.075, 0.28, 6), mat(coat), [0, -0.13, 0]);
    const hand = grp(arm, 0, -0.3, 0);
    add(hand, sph(0.065, 6, 4), mat(mitten));
    arms.push(arm);
    hands.push(hand);
  }
  return { group, rig, body, torso, head, R, topY, arms, hands, scale, seed };
}

function npcAnimator(c) {
  const st = { happy: 0, talk: 0 };
  return (dt = 0, s = {}) => {
    dt = Math.min(Math.max(dt, 0), 0.1);
    const t = s.t ?? 0;
    const k = 1 - Math.exp(-dt * 8);
    st.happy += ((s.happy ? 1 : 0) - st.happy) * k;
    st.talk += ((s.talking ? 1 : 0) - st.talk) * k;
    const h = st.happy, tk = st.talk, b = Math.sin(t * 2.1 + c.seed);
    c.torso.scale.set(1 + b * 0.015, 1 + b * 0.025, 1 + b * 0.015);
    c.rig.position.y = h * Math.abs(Math.sin(t * 6.5)) * 0.22 * c.scale;
    c.body.rotation.z = Math.sin(t * 1.1 + c.seed) * 0.03;
    c.head.rotation.set(
      tk * Math.sin(t * 9) * 0.12 - h * 0.1,
      tk * Math.sin(t * 2.7) * 0.18,
      Math.sin(t * 1.3 + c.seed) * 0.05,
    );
    const wave = Math.sin(t * 12) * 0.35;
    c.arms[1].rotation.set(tk * (0.6 + Math.sin(t * 5) * 0.25), 0, lerp(0.18, 2.6 + wave, h));
    c.arms[0].rotation.set(0, 0, lerp(-0.18, -2.6 - wave, h));
  };
}

const NPC_KINDS = {
  apa(c) {
    const { head, body, R } = c;
    const fur = mat(PAL.fur), gold = mat(PAL.ornament);
    add(head, sph(R * 1.12, 9, 7), fur, [0, R * 0.95, 0.07]);
    add(head, cyl(0.2, 0.23, 0.13, 9), fur, [0, R * 1.85, 0.04]);
    for (const s of [-1, 1]) add(head, torus(0.055, 0.008, 3, 10), mat(PAL.ornament), [s * 0.08, R * 0.98, -R * 0.99]);
    add(head, box(0.05, 0.012, 0.012), mat(PAL.ornament), [0, R * 0.99, -R * 1.02]);
    add(head, cyl(0.17, 0.2, 0.16, 9), fur, [0, R * 0.08, 0.03]);
    add(body, box(0.27, 0.3, 0.05), fur, [0, 0.2, -0.236], [0.19, 0, 0]);
    for (let i = 0; i < 3; i++) add(body, octa(0.026), gold, [0, 0.29 - i * 0.08, -0.266], [0.19, 0, 0], [1, 1.2, 0.5]);
    add(body, cyl(0.35, 0.355, 0.07, 8), fur, [0, -0.33, 0]);
    add(body, cyl(0.331, 0.337, 0.05, 8, true), gold, [0, -0.27, 0]);
    add(c.hands[1], cyl(0.02, 0.02, 0.56, 4), mat(PAL.trunk), [0, -0.17, -0.04]);
    add(c.hands[1], torus(0.05, 0.02, 3, 6, Math.PI), mat(PAL.trunk), [0, 0.12, -0.09], [0, HALF_PI, 0]);
  },
  boy(c) {
    const { head, body, R, topY } = c;
    const red = mat(PAL.giftRed), fur = mat(PAL.fur), scarf = mat(PAL.giftGold);
    add(head, cyl(0.16, 0.25, 0.2, 9), red, [0, R * 1.75, 0]);
    add(head, cyl(0.255, 0.262, 0.08, 9), fur, [0, R * 1.42, 0]);
    add(head, sph(0.08, 6, 4), fur, [0, R * 1.75 + 0.13, 0]);
    add(head, box(0.22, 0.05, 0.06), mat(PAL.woodDark), [0, R * 1.3, -R * 0.88], [0.4, 0, 0]);
    add(body, torus(0.17, 0.06, 3, 9), scarf, [0, topY - 0.02, 0], [HALF_PI, 0, 0]);
    add(body, box(0.09, 0.24, 0.05), scarf, [0.08, topY - 0.15, -0.215], [0.1, 0, 0.15]);
    add(body, box(0.095, 0.03, 0.055), red, [0.072, topY - 0.24, -0.225], [0.1, 0, 0.15]);
  },
  miner(c) {
    const { head, body, R } = c;
    const hard = mat(PAL.giftGold), silver = mat(PAL.silver);
    add(head, hemi(R * 1.1, 9, 4), hard, [0, R * 1.15, 0]);
    add(head, cyl(R * 1.22, R * 1.22, 0.03, 9), hard, [0, R * 1.15, -0.02]);
    add(head, box(0.05, 0.05, R * 1.7), hard, [0, R * 2.2, 0]);
    add(head, cyl(0.055, 0.06, 0.06, 6), mat(PAL.pole), [0, R * 1.55, -R * 1.03], [HALF_PI, 0, 0]);
    add(head, cyl(0.046, 0.046, 0.02, 6), glow(PAL.windowGlow, 2.8), [0, R * 1.55, -R * 1.03 - 0.035], [HALF_PI, 0, 0]);
    for (const s of [-1, 1]) add(head, sph(0.05, 5, 3), mat(PAL.woodDark), [s * 0.045, R * 0.6, -R * 0.94], [0, 0, s * 0.3], [1.4, 0.6, 0.7]);
    add(body, cyl(0.246, 0.249, 0.045, 8, true), silver, [0, 0.05, 0]);
    add(body, cyl(0.226, 0.229, 0.045, 8, true), silver, [0, 0.2, 0]);
    for (const a of c.arms) add(a, cyl(0.07, 0.072, 0.04, 6, true), silver, [0, -0.2, 0]);
    // «Шахтёр» Karaganda scarf: orange, black, white
    const blk = mat(PAL.pole), org = mat(PAL.tangerine), wht = mat(PAL.fur);
    add(body, torus(0.17, 0.06, 3, 9), blk, [0, c.topY - 0.02, 0], [HALF_PI, 0, 0]);
    for (let i = 0; i < 4; i++) add(body, box(0.09, 0.06, 0.05), [blk, wht, blk, org][i], [0.08, c.topY - 0.08 - i * 0.06, -0.215], [0.1, 0, 0.15]);
    add(body, box(0.095, 0.03, 0.055), org, [0.072, c.topY - 0.33, -0.225], [0.1, 0, 0.15]);
  },
  akshakar(c) {
    const { head, body, R } = c;
    const silver = mat(PAL.silver), fur = mat(PAL.fur), hair = mat(PAL.woodDark), ice = mat(PAL.akshakar);
    add(head, sph(R * 1.06, 9, 7), hair, [0, R * 0.98, 0.05]);
    add(head, cyl(0.2, 0.215, 0.08, 9), fur, [0, R * 1.72, 0.02]);
    add(head, cyl(0.035, 0.17, 0.52, 9), ice, [0, R * 1.72 + 0.3, 0.02]);
    add(head, cyl(0.14, 0.146, 0.035, 9, true), silver, [0, R * 1.72 + 0.14, 0.02]);
    add(head, cyl(0.093, 0.099, 0.03, 9, true), silver, [0, R * 1.72 + 0.32, 0.02]);
    add(head, octa(0.055), silver, [0, R * 1.72 + 0.58, 0.02], null, [1, 1.5, 1]);
    for (const s of [-1, 1]) add(head, box(0.03, 0.2, 0.03), silver, [s * 0.2, R * 1.35, 0.02]);
    add(body, cyl(0.35, 0.355, 0.07, 8), fur, [0, -0.33, 0]);
    add(body, cyl(0.331, 0.337, 0.05, 8, true), silver, [0, -0.26, 0]);
    add(body, cyl(0.243, 0.249, 0.05, 8), silver, [0, 0.15, 0]);
    add(body, box(0.06, 0.72, 0.04), silver, [0, 0, -0.27], [0.19, 0, 0]);
    // long braid down the back, silver tie
    for (let i = 0; i < 7; i++) {
      const y = 0.5 - i * 0.1, r = 0.2 + (0.14 * (0.36 - Math.min(0.36, y))) / 0.72;
      add(body, sph(0.068 - i * 0.004, 5, 4), hair, [0, y, r + 0.045], null, [1, 1.25, 1]);
    }
    add(body, cyl(0.045, 0.045, 0.04, 6), silver, [0, -0.2, 0.36]);
    add(body, cone(0.05, 0.12, 5), hair, [0, -0.28, 0.36], [Math.PI, 0, 0]);
  },
  girl(c) {
    const { head, R } = c;
    const hair = mat(PAL.woodDark), teal = mat(PAL.giftTeal), fur = mat(PAL.fur);
    add(head, sph(R * 1.06, 9, 7), hair, [0, R * 0.98, 0.05]);
    for (const s of [-1, 1]) {
      add(head, sph(0.085, 6, 4), hair, [s * R * 1.08, R * 0.62, 0.06]);
      add(head, octa(0.035), mat(PAL.garlandB), [s * R * 1.0, R * 0.85, 0.05]);
    }
    add(head, cyl(0.15, 0.255, 0.19, 9), teal, [0, R * 1.76, 0.01]);
    add(head, cyl(0.258, 0.264, 0.075, 9), fur, [0, R * 1.43, 0.01]);
    add(head, sph(0.075, 6, 4), fur, [0, R * 1.76 + 0.13, 0.01]);
    add(c.body, cyl(0.265, 0.27, 0.06, 8), fur, [0, -0.07, 0]);
  },
  skier(c) {
    const { head, rig, R } = c;
    const ski = mat(PAL.chapan), ink = mat(PAL.pole);
    add(head, hemi(R * 1.1, 9, 4), mat(PAL.giftTeal), [0, R * 1.05, 0]);
    add(head, box(0.36, 0.13, 0.05), ink, [0, R * 1.45, -R * 0.86], [-0.3, 0, 0]);
    add(head, box(0.3, 0.09, 0.04), mat(PAL.skyHorizon), [0, R * 1.45, -R * 0.9], [-0.3, 0, 0]);
    for (const s of [-1, 1]) {
      add(rig, box(0.11, 0.035, 1.45), ski, [s * 0.1, 0.0175, -0.04]);
      add(rig, box(0.11, 0.035, 0.15), ski, [s * 0.1, 0.045, -0.82], [0.55, 0, 0]);
    }
    for (const h of c.hands) {
      add(h, cyl(0.012, 0.012, 0.56, 3, true), ink, [0, -0.17, 0.04], [-0.25, 0, 0]);
      add(h, cyl(0.06, 0.06, 0.015, 6), ink, [0, -0.38, 0.09], [-0.25, 0, 0]);
    }
  },
};
const NPC_LOOK = {
  apa: { scale: 1.15, coat: PAL.roofRed, coatLong: true, mitten: PAL.skin, seed: 1 },
  boy: { scale: 0.82, headScale: 1.25, coat: PAL.giftGreen, mitten: PAL.giftRed, seed: 2 },
  miner: { scale: 1.22, coat: PAL.tangerine, boots: PAL.pole, mitten: PAL.woodDark, seed: 3 },
  akshakar: { scale: 1.0, coat: PAL.akshakar, coatLong: true, mitten: PAL.silver, seed: 4 },
  girl: { scale: 0.8, headScale: 1.25, coat: PAL.garlandA, mitten: PAL.fur, seed: 5 },
  skier: { scale: 1.15, coat: PAL.garlandB, boots: PAL.pole, mitten: PAL.pole, seed: 6 },
};

export function createNPC(kind = 'skier') {
  const k = NPC_KINDS[kind] ? kind : 'skier';
  const c = chibi(NPC_LOOK[k]);
  NPC_KINDS[k](c);
  c.group.name = `NPC_${k}`;
  const update = npcAnimator(c);
  update(0, {});
  return { group: c.group, update };
}

// ===========================================================================
// Puppy: small fluffy ginger-and-white, wagging tail. Faces -Z.
// ===========================================================================
export function createPuppy() {
  const group = new THREE.Group();
  group.name = 'Puppy';
  const rig = grp(group);
  const ginger = mat(PAL.woodLight), white = mat(PAL.fur), ink = mat(PAL.pole);
  add(rig, sph(0.14, 7, 5), ginger, [0, 0.2, 0.03], null, [1, 0.9, 1.35]);
  add(rig, sph(0.1, 6, 4), white, [0, 0.17, -0.1]);
  const head = grp(rig, 0, 0.33, -0.16);
  add(head, sph(0.13, 7, 5), ginger, [0, 0, 0]);
  add(head, sph(0.065, 6, 4), white, [0, -0.035, -0.1], null, [1.15, 0.8, 1]);
  add(head, box(0.045, 0.032, 0.03), ink, [0, -0.01, -0.165]);
  const tongue = add(head, box(0.03, 0.01, 0.045), mat(PAL.cheek), [0, -0.075, -0.13], [0.3, 0, 0]);
  for (const s of [-1, 1]) {
    add(head, box(0.028, 0.04, 0.02), ink, [s * 0.052, 0.025, -0.115]);
    add(head, cone(0.052, 0.1, 4), ginger, [s * 0.085, 0.11, 0.0], [0, 0, -s * 0.35]);
  }
  const legs = [];
  for (const [x, z] of [[-0.075, -0.1], [0.075, -0.1], [-0.075, 0.12], [0.075, 0.12]]) {
    const leg = grp(rig, x, 0.13, z);
    add(leg, cyl(0.038, 0.036, 0.13, 5), white, [0, -0.065, 0]);
    legs.push(leg);
  }
  const tail = grp(rig, 0, 0.26, 0.2);
  add(tail, ico(0.06, 0), ginger, [0, 0.06, 0.03], null, [1, 1.4, 1]);
  add(tail, ico(0.045, 0), white, [0, 0.14, 0.05]);
  const st = { run: 0 };
  function update(dt = 0, s = {}) {
    dt = Math.min(Math.max(dt, 0), 0.1);
    const t = s.t ?? 0;
    st.run += ((s.running ? 1 : 0) - st.run) * (1 - Math.exp(-dt * 8));
    const r = st.run, f = 14;
    tail.rotation.z = Math.sin(t * (12 + 8 * r)) * 0.6;
    tail.rotation.x = -0.4 + r * 0.3;
    rig.position.y = r * Math.abs(Math.sin(t * f)) * 0.06;
    rig.rotation.x = r * Math.sin(t * f) * 0.08;
    legs.forEach((L, i) => { L.rotation.x = r * Math.sin(t * f + (i % 2 ? Math.PI : 0) + (i > 1 ? 0.5 : 0)) * 0.8; });
    head.rotation.z = (1 - r) * Math.sin(t * 1.7) * 0.18;
    head.rotation.x = (1 - r) * Math.sin(t * 0.9) * 0.08;
    tongue.visible = r > 0.3;
  }
  update(0, {});
  return { group, update };
}

// ===========================================================================
// NATURE: Tian Shan spruce, rocks, snow piles.
// ===========================================================================
const SPRUCE_H = 8; // instance parts are authored at 8 m; scale matrices for others
const unitCone = () => cone(1, 1, 6);
/** Picea schrenkiana: tall, narrow column of many short stacked tiers. */
function buildSpruce(variant, snowy) {
  const g = new THREE.Group();
  const r = rng(101 + variant * 977);
  const tiers = 10 + variant;
  const R = 1.0 + variant * 0.07;
  const dark = mat(PAL.spruceDark), mid = mat(PAL.spruce), light = mat(PAL.spruceLight), snow = mat(PAL.snow);
  add(g, cyl(0.13, 0.22, 1.4, 5), mat(PAL.trunk), [0, 0.7, 0]);
  const base = 0.75, top = SPRUCE_H - 1.15;
  for (let i = 0; i < tiers; i++) {
    const f = i / (tiers - 1);
    const y0 = base + f * (top - base);
    const rr = R * (1 - 0.8 * Math.pow(f, 1.3)) * (0.9 + r() * 0.18);
    const h = lerp(1.25, 0.8, f);
    const ry = r() * TAU, lx = (r() - 0.5) * 0.08, lz = (r() - 0.5) * 0.08;
    const m = f > 0.78 ? light : i % 2 ? mid : dark;
    add(g, unitCone(), m, [0, y0 + h / 2, 0], [lx, ry, lz], [rr, h, rr]);
    if (snowy) add(g, unitCone(), snow, [0, y0 + h * 0.72, 0], [lx, ry, lz], [rr * 0.64, h * 0.6, rr * 0.64]);
  }
  add(g, unitCone(), light, [0, top + 0.95, 0], [0, 0.3, 0], [0.24, 1.6, 0.24]);
  if (snowy) add(g, unitCone(), snow, [0, top + 1.35, 0], [0, 0.3, 0], [0.13, 0.8, 0.13]);
  return g;
}
export function createSpruce(height = 8, snowy = true) {
  const variant = Math.abs(Math.round(height * 10)) % 3;
  const key = `spruce${variant}${snowy ? 's' : ''}`;
  const inner = baked(key, 'SpruceMesh', () => buildSpruce(variant, snowy));
  inner.scale.setScalar(height / SPRUCE_H);
  const g = new THREE.Group();
  g.name = 'Spruce';
  g.add(inner);
  return g;
}
/** Parts for InstancedMesh: snowy spruce, 8 m tall at scale 1, origin at the trunk base. */
export function spruceInstanceParts(variant = 0) {
  const v = ((Math.floor(variant) % 3) + 3) % 3;
  return bake(`spruce${v}s`, () => buildSpruce(v, true)).map((p) => ({ geometry: p.geometry, material: p.material }));
}

function buildRock() {
  const g = new THREE.Group();
  add(g, jittered(new THREE.DodecahedronGeometry(0.75, 0), 0.3, 42), mat(PAL.rock), [0, 0.32, 0], [0.3, 0.5, 0.1], [1.2, 0.82, 1]);
  add(g, jittered(new THREE.DodecahedronGeometry(0.42, 0), 0.2, 7), mat(PAL.rockDark), [0.62, 0.16, 0.3], [0.5, 1, 0], [1, 0.8, 1]);
  add(g, jittered(new THREE.IcosahedronGeometry(0.62, 0), 0.16, 9), mat(PAL.snow), [-0.05, 0.86, -0.02], [0, 0.3, 0], [1.2, 0.3, 1.0]);
  return g;
}
export function createRock(size = 1) {
  const inner = baked('rock', 'RockMesh', buildRock);
  inner.scale.setScalar(size);
  const g = new THREE.Group();
  g.name = 'Rock';
  g.add(inner);
  return g;
}
/** Parts for InstancedMesh: ~1.8 m boulder with a snow cap, origin at ground. */
export function rockInstanceParts() {
  return bake('rock', buildRock).map((p) => ({ geometry: p.geometry, material: p.material }));
}

export function createSnowPile() {
  return baked('snowpile', 'SnowPile', () => {
    const g = new THREE.Group();
    const s = mat(PAL.snow);
    add(g, jittered(new THREE.IcosahedronGeometry(0.8, 0), 0.2, 3), s, [0, 0.12, 0], [0, 0.4, 0], [1.2, 0.5, 1]);
    add(g, jittered(new THREE.IcosahedronGeometry(0.55, 0), 0.15, 5), s, [0.7, 0.08, 0.3], [0, 1.2, 0], [1, 0.45, 1]);
    add(g, jittered(new THREE.IcosahedronGeometry(0.45, 0), 0.12, 8), s, [-0.55, 0.06, -0.4], [0, 2, 0], [1, 0.5, 1.1]);
    return g;
  });
}

// ===========================================================================
// SMALL PROPS
// ===========================================================================
export function createSnowman(withCarrot = true) {
  return baked(`snowman${withCarrot}`, 'Snowman', () => {
    const g = new THREE.Group();
    const S = mat(PAL.snow), ink = mat(PAL.pole), stick = mat(PAL.trunk), scarf = mat(PAL.giftRed);
    add(g, sph(0.5, 8, 6), S, [0, 0.42, 0], null, [1, 0.86, 1]);
    add(g, sph(0.36, 7, 5), S, [0, 0.98, 0]);
    add(g, sph(0.27, 7, 5), S, [0, 1.42, 0]);
    for (const s of [-1, 1]) add(g, octa(0.042), ink, [s * 0.09, 1.48, 0.235]);
    add(g, octa(0.045), ink, [0, 1.06, 0.345]);
    add(g, octa(0.045), ink, [0, 0.86, 0.36]);
    if (withCarrot) add(g, cone(0.05, 0.26, 5), mat(PAL.tangerine), [0, 1.41, 0.37], [HALF_PI, 0, 0]);
    add(g, cyl(0.28, 0.3, 0.1, 7, true), scarf, [0, 1.2, 0]);
    add(g, box(0.1, 0.3, 0.04), scarf, [0.14, 1.06, 0.3], [0.25, 0, 0.2]);
    for (const s of [-1, 1]) {
      const a = new THREE.Vector3(s * 0.3, 1.02, 0), b = new THREE.Vector3(s * 0.8, 1.32, 0.05);
      between(g, cyl(0.022, 0.022, 1, 3, true), stick, a, b);
      between(g, cyl(0.016, 0.016, 1, 3, true), stick, new THREE.Vector3(s * 0.66, 1.24, 0.04), new THREE.Vector3(s * 0.76, 1.42, 0.04));
    }
    return g;
  });
}

export function createBench() {
  return baked('bench', 'Bench', () => {
    const g = new THREE.Group();
    const w = mat(PAL.wood), wd = mat(PAL.woodDark), s = mat(PAL.snow);
    for (const z of [-0.08, 0.13]) add(g, box(1.6, 0.06, 0.18), w, [0, 0.45, z]);
    add(g, box(1.6, 0.14, 0.05), w, [0, 0.66, -0.22], [-0.15, 0, 0]);
    add(g, box(1.6, 0.14, 0.05), w, [0, 0.86, -0.25], [-0.15, 0, 0]);
    for (const x of [-0.68, 0.68]) {
      add(g, box(0.08, 0.42, 0.42), wd, [x, 0.21, 0.03]);
      add(g, box(0.08, 0.52, 0.06), wd, [x, 0.72, -0.22], [-0.15, 0, 0]);
    }
    add(g, box(1.48, 0.07, 0.34), s, [0, 0.51, 0.03]);
    add(g, sph(0.12, 6, 4), s, [0.45, 0.55, 0.05], null, [1.4, 0.6, 1]);
    add(g, box(1.5, 0.05, 0.08), s, [0, 0.95, -0.26]);
    return g;
  });
}

export function createLantern() {
  return baked('lantern', 'Lantern', () => {
    const g = new THREE.Group();
    const wd = mat(PAL.woodDark), ink = mat(PAL.pole), s = mat(PAL.snow);
    add(g, box(0.32, 0.2, 0.32), mat(PAL.stone), [0, 0.1, 0]);
    add(g, box(0.14, 2.2, 0.14), wd, [0, 1.1, 0]);
    add(g, box(0.55, 0.08, 0.08), wd, [0.22, 2.08, 0]);
    add(g, box(0.02, 0.1, 0.02), ink, [0.4, 1.99, 0]);
    const lamp = grp(g, 0.4, 1.76, 0);
    add(lamp, box(0.2, 0.26, 0.2), glow(PAL.lantern, 2.2), [0, 0, 0]);
    add(lamp, box(0.26, 0.04, 0.26), ink, [0, -0.15, 0]);
    add(lamp, box(0.26, 0.04, 0.26), ink, [0, 0.15, 0]);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(lamp, box(0.03, 0.28, 0.03), ink, [x * 0.11, 0, z * 0.11]);
    add(lamp, cone(0.22, 0.16, 4), ink, [0, 0.25, 0], [0, Math.PI / 4, 0]);
    add(lamp, cone(0.16, 0.08, 4), s, [0, 0.3, 0], [0, Math.PI / 4, 0]);
    add(g, box(0.18, 0.05, 0.18), s, [0, 2.225, 0]);
    return g;
  });
}

/** Wooden sign on two posts; lines of Cyrillic/Kazakh text, optional arrow. Faces +Z. */
export function createSign(lines = ['Шымбұлақ'], { arrow = null } = {}) {
  const L = (Array.isArray(lines) ? lines : [String(lines)]).map(String);
  const maxChars = Math.max(1, ...L.map((l) => [...l].length));
  const W = Math.min(3.4, Math.max(1.4, 0.5 + maxChars * 0.13 + (arrow ? 0.45 : 0)));
  const H = 0.3 + 0.28 * L.length;
  const key = 'sign' + JSON.stringify([L, arrow]);
  return baked(key, 'Sign', () => {
    const g = new THREE.Group();
    const wd = mat(PAL.woodDark), wl = mat(PAL.woodLight), s = mat(PAL.snow);
    const y0 = 1.1, top = y0 + H;
    for (const sx of [-1, 1]) {
      add(g, box(0.14, top + 0.1, 0.14), wd, [sx * (W / 2 - 0.22), (top + 0.1) / 2, 0]);
      add(g, box(0.18, 0.06, 0.18), s, [sx * (W / 2 - 0.22), top + 0.13, 0]);
    }
    add(g, box(W, H, 0.08), wl, [0, y0 + H / 2, 0.11]);
    const tex = texMat(key, Math.round(W * 220), Math.round(H * 220), (c, w, h) => drawBoard(c, w, h, L, arrow));
    add(g, plane(W * 0.985, H * 0.97), tex, [0, y0 + H / 2, 0.152]);
    if (arrow === 'left' || arrow === 'right') {
      const sx = arrow === 'right' ? 1 : -1;
      add(g, extrude(`arrowTip${r3(H)}`, [[0, -H / 2], [0.34, 0], [0, H / 2]], 0.08), wl, [sx * W / 2, y0 + H / 2, 0.11], [0, sx > 0 ? 0 : Math.PI, 0]);
    }
    add(g, box(W + 0.04, 0.08, 0.14), s, [0, top + 0.04, 0.11]);
    return g;
  });
}

const GIFT_COLORS = { red: PAL.giftRed, green: PAL.giftGreen, gold: PAL.giftGold, teal: PAL.giftTeal };
function buildGift(color) {
  const g = new THREE.Group();
  const c = mat(typeof color === 'number' ? color : GIFT_COLORS[color] ?? PAL.giftRed);
  const rib = mat(color === 'gold' ? PAL.giftRed : PAL.ribbon);
  add(g, box(0.46, 0.34, 0.46), c, [0, 0.17, 0]);
  add(g, box(0.52, 0.1, 0.52), c, [0, 0.38, 0]);
  add(g, box(0.47, 0.345, 0.1), rib, [0, 0.17, 0]);
  add(g, box(0.1, 0.345, 0.47), rib, [0, 0.17, 0]);
  add(g, box(0.53, 0.105, 0.1), rib, [0, 0.38, 0]);
  add(g, box(0.1, 0.105, 0.53), rib, [0, 0.38, 0]);
  for (const s of [-1, 1]) add(g, torus(0.085, 0.032, 3, 6), rib, [s * 0.085, 0.5, 0], [0, 0, -s * 0.55]);
  add(g, box(0.07, 0.07, 0.07), rib, [0, 0.46, 0]);
  return g;
}
export function createGift(color = 'red') {
  return baked(`gift${color}`, 'Gift', () => buildGift(color));
}

export function createTangerine() {
  return baked('tangerine', 'Tangerine', () => {
    const g = new THREE.Group();
    add(g, sph(0.175, 8, 6), mat(PAL.tangerine), [0, 0.15, 0], null, [1, 0.85, 1]);
    add(g, cyl(0.015, 0.02, 0.06, 4), mat(PAL.trunk), [0, 0.3, 0]);
    add(g, octa(0.1), mat(PAL.tangerineLeaf), [0.06, 0.31, 0.03], [0.25, 0.6, 0.35], [0.55, 0.14, 1.3]);
    return g;
  });
}

export function createCarrot() {
  return baked('carrot', 'Carrot', () => {
    const g = new THREE.Group();
    add(g, cone(0.06, 0.34, 6), mat(PAL.tangerine), [0, 0.17, 0], [Math.PI, 0, 0]);
    const leaf = mat(PAL.tangerineLeaf);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU;
      add(g, cone(0.025, 0.16, 3), leaf, [Math.cos(a) * 0.02, 0.41, Math.sin(a) * 0.02], [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35]);
    }
    return g;
  });
}

const FLAG_COLORS = { red: PAL.giftRed, blue: PAL.chapan, green: PAL.giftGreen, gold: PAL.giftGold, teal: PAL.giftTeal, orange: PAL.tangerine };
export function createFlag(color = 'red') {
  const c = typeof color === 'number' ? color : FLAG_COLORS[color] ?? PAL.giftRed;
  return baked(`flag${c}`, 'Flag', () => {
    const g = new THREE.Group();
    const m = mat(c);
    add(g, cyl(0.025, 0.025, 1.8, 5), m, [0, 0.9, 0]);
    add(g, cyl(0.027, 0.027, 0.12, 5), mat(PAL.fur), [0, 1.0, 0]);
    add(g, cyl(0.027, 0.027, 0.12, 5), mat(PAL.fur), [0, 0.6, 0]);
    add(g, box(0.55, 0.4, 0.02), m, [0.29, 1.56, 0], [0, 0.15, 0]);
    add(g, octa(0.04), mat(PAL.fur), [0, 1.82, 0]);
    add(g, jittered(new THREE.IcosahedronGeometry(0.2, 0), 0.05, 4), mat(PAL.snow), [0, 0.02, 0], null, [1, 0.35, 1]);
    return g;
  });
}

function fenceMat() {
  return texMat('fenceMesh', 128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = css(PAL.tangerine);
    ctx.lineWidth = 9;
    const step = 32;
    for (let i = -h; i < w + h; i += step) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + h, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i, h); ctx.lineTo(i + h, 0); ctx.stroke();
    }
    ctx.fillStyle = css(PAL.tangerine);
    ctx.fillRect(0, 0, w, 10);
    ctx.fillRect(0, h - 10, w, 10);
  }, (t) => { t.wrapS = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; }, { alphaTest: 0.5, side: THREE.DoubleSide });
}
/** Orange mesh safety fence along X, centred on the origin. */
export function createFence(length = 10) {
  const L = Math.max(1, r3(length));
  return baked(`fence${L}`, 'Fence', () => {
    const g = new THREE.Group();
    const posts = Math.max(2, Math.ceil(L / 2.4) + 1);
    for (let i = 0; i < posts; i++) {
      const x = -L / 2 + (L * i) / (posts - 1);
      add(g, box(0.08, 1.3, 0.08), mat(PAL.pole), [x, 0.6, 0]);
      add(g, box(0.12, 0.05, 0.12), mat(PAL.snow), [x, 1.27, 0]);
    }
    const pg = new THREE.PlaneGeometry(L, 1.0);
    const uv = pg.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * L);
    add(g, pg, fenceMat(), [0, 0.62, 0.05]);
    return g;
  });
}

/** points: THREE.Vector3[] (or [x,y,z][]) in local space. */
export function createStringLights(points = []) {
  const g = new THREE.Group();
  g.name = 'StringLights';
  const pts = points.map((p) => (p.isVector3 ? p.clone() : new THREE.Vector3(p[0], p[1], p[2])));
  lightsInto(g, pts, { sag: 0.08, spacing: 0.5 });
  return g;
}

/** Ice-blue glowing snowflake ring, ~4 m across, in the XY plane (faces ±Z). */
export function createBoostRing() {
  return baked('boostRing', 'BoostRing', () => {
    const g = new THREE.Group();
    const c = grp(g, 0, 2.75, 0);
    const ice = glow(PAL.ice, 1.9), blue = glow(PAL.akshakar, 2.1);
    add(c, torus(1.92, 0.15, 4, 24), ice);
    add(c, torus(1.62, 0.05, 3, 24), blue);
    for (let i = 0; i < 6; i++) {
      const a = HALF_PI + (i * TAU) / 6;
      const spike = grp(c);
      spike.rotation.z = a - HALF_PI;
      add(spike, box(0.11, 0.6, 0.11), ice, [0, 2.3, 0]);
      add(spike, octa(0.12), blue, [0, 2.66, 0]);
      for (const s of [-1, 1]) add(spike, box(0.08, 0.28, 0.08), ice, [s * 0.1, 2.38, 0], [0, 0, -s * 0.75]);
      add(spike, octa(0.07), blue, [0, 1.62, 0], null, [1, 1.6, 0.6]);
    }
    return g;
  });
}

// ===========================================================================
// TRAIL FURNITURE: checkpoint gate, groomer, gondola, New Year tree.
// ===========================================================================
/** Checkpoint arch ~12 m wide, banner text readable from both sides. */
export function createGate(text = 'Шымбұлақ') {
  const T = String(text);
  return baked('gate' + T, 'Gate', () => {
    const g = new THREE.Group();
    const wd = mat(PAL.woodDark), w = mat(PAL.wood), wl = mat(PAL.woodLight), s = mat(PAL.snow), ink = mat(PAL.pole);
    for (const sx of [-1, 1]) {
      add(g, box(0.55, 6.2, 0.55), wd, [sx * 6, 3.1, 0]);
      add(g, box(0.9, 0.5, 0.9), mat(PAL.stone), [sx * 6, 0.25, 0]);
      add(g, box(0.66, 0.2, 0.66), s, [sx * 6, 6.3, 0]);
      add(g, cone(0.32, 0.5, 4), wd, [sx * 6, 6.65, 0], [0, Math.PI / 4, 0]);
      add(g, cone(0.22, 0.25, 4), s, [sx * 6, 6.82, 0], [0, Math.PI / 4, 0]);
      add(g, box(0.04, 0.5, 0.04), ink, [sx * 3.9, 5.4, 0.08]);
    }
    add(g, box(12.9, 0.45, 0.45), w, [0, 5.9, 0]);
    add(g, box(12.5, 0.16, 0.5), s, [0, 6.2, 0]);
    add(g, box(9.1, 1.6, 0.12), wl, [0, 4.4, 0.08]);
    const tex = texMat('gate' + T, 1200, 210, (c, cw, ch) => drawBoard(c, cw, ch, [T], null));
    add(g, plane(8.95, 1.55), tex, [0, 4.4, 0.141]);
    add(g, plane(8.95, 1.55), tex, [0, 4.4, 0.019], [0, Math.PI, 0]);
    add(g, box(9.0, 0.1, 0.18), s, [0, 5.25, 0.08]);
    add(g, starGeo(0.6, 0.26, 0.2), glow(PAL.garlandB, 2.4), [0, 6.85, 0]);
    // garland along the beam + spiralling down both posts
    const beam = [];
    for (let i = 0; i <= 4; i++) beam.push(new THREE.Vector3(-6 + i * 3, 5.68, 0.3));
    lightsInto(g, beam, { sag: 0.07, spacing: 0.42, bulb: 0.09 });
    for (const sx of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 22; i++) {
        const a = i * 0.95, y = 5.6 - i * 0.24;
        pts.push(new THREE.Vector3(sx * 6 + Math.cos(a) * 0.36, y, Math.sin(a) * 0.36));
      }
      lightsInto(g, pts, { sag: 0, spacing: 0.4, bulb: 0.085, offset: sx > 0 ? 2 : 0 });
    }
    return g;
  });
}

/** Snow groomer (ratrak), ~4 m long, faces -Z. */
export function createRatrak() {
  return baked('ratrak', 'Ratrak', () => {
    const g = new THREE.Group();
    const red = mat(PAL.roofRed), ink = mat(PAL.pole), white = mat(PAL.fur), glass = mat(PAL.ice);
    const head = glow(PAL.moon, 2.6);
    for (const s of [-1, 1]) {
      add(g, box(0.5, 0.62, 2.5), ink, [s * 0.92, 0.36, 0.25]);
      for (const z of [-1.0, 1.5]) add(g, cyl(0.31, 0.31, 0.5, 8), ink, [s * 0.92, 0.36, z], [0, 0, HALF_PI]);
      for (const z of [-0.75, 0.25, 1.25]) add(g, cyl(0.2, 0.2, 0.06, 8), mat(PAL.rock), [s * 1.19, 0.36, z], [0, 0, HALF_PI]);
    }
    add(g, box(1.62, 0.55, 2.9), red, [0, 0.92, 0.25]);
    add(g, box(1.64, 0.09, 2.92), white, [0, 1.02, 0.25]);
    add(g, box(1.45, 1.0, 1.25), red, [0, 1.68, -0.3]);
    add(g, box(1.56, 0.12, 1.36), white, [0, 2.24, -0.3]);
    add(g, box(1.25, 0.5, 0.06), glass, [0, 1.78, -0.94]);
    for (const s of [-1, 1]) add(g, box(0.06, 0.5, 0.95), glass, [s * 0.73, 1.78, -0.3]);
    add(g, box(0.5, 0.12, 0.22), glow(PAL.lantern, 2.4), [0, 2.36, -0.2]);
    for (const s of [-1, 1]) {
      add(g, box(0.22, 0.13, 0.08), head, [s * 0.5, 2.34, -0.97]);
      add(g, box(0.26, 0.15, 0.06), head, [s * 0.55, 0.98, -1.23]);
      add(g, box(0.08, 0.08, 0.5), ink, [s * 0.55, 0.75, -1.4]);
    }
    // front blade
    add(g, box(2.5, 0.7, 0.1), mat(PAL.giftGold), [0, 0.42, -1.68], [0.15, 0, 0]);
    for (const s of [-1, 1]) add(g, box(0.1, 0.7, 0.42), mat(PAL.giftGold), [s * 1.28, 0.42, -1.5], [0.15, -s * 0.5, 0]);
    // rear tiller + finisher comb
    add(g, box(2.0, 0.4, 0.45), mat(PAL.stone), [0, 0.5, 1.95]);
    add(g, box(2.1, 0.07, 0.42), ink, [0, 0.1, 2.25]);
    add(g, cyl(0.05, 0.05, 0.5, 5), ink, [0.55, 2.1, 0.45]);
    add(g, box(1.66, 0.06, 0.7), mat(PAL.snow), [0, 1.22, 1.15]);
    return g;
  });
}

/** Steel gondola tower; group.userData.cableAttach holds the two cable points. */
export function createGondolaTower(height = 14) {
  const H = Math.max(4, r3(height));
  const g = baked('tower' + H, 'GondolaTower', () => {
    const t = new THREE.Group();
    const steel = mat(PAL.rock), light = mat(PAL.silver), ink = mat(PAL.pole), s = mat(PAL.snow);
    add(t, box(1.7, 0.6, 1.7), mat(PAL.stone), [0, 0.3, 0]);
    add(t, cyl(0.34, 0.58, H, 4), steel, [0, H / 2 + 0.3, 0], [0, Math.PI / 4, 0]);
    for (let y = 2; y < H - 1; y += 1.4) add(t, box(0.5, 0.05, 0.05), light, [0, y, -0.36 - (0.2 * (H - y)) / H]);
    add(t, box(1.5, 0.07, 1.1), light, [0, H - 0.1, 0]);
    add(t, box(5.0, 0.38, 0.42), steel, [0, H + 0.3, 0]);
    add(t, box(4.9, 0.12, 0.44), s, [0, H + 0.55, 0]);
    for (const sx of [-1, 1]) {
      add(t, box(0.24, 0.18, 2.3), light, [sx * 2.25, H + 0.12, 0]);
      for (const z of [-0.8, -0.27, 0.27, 0.8]) add(t, cyl(0.15, 0.15, 0.1, 6), ink, [sx * 2.25, H + 0.02, z], [0, 0, HALF_PI]);
    }
    add(t, octa(0.13), glow(PAL.garlandA, 2.4), [0, H + 0.75, 0]);
    return t;
  });
  g.userData.cableAttach = [new THREE.Vector3(-2.25, H + 0.2, 0), new THREE.Vector3(2.25, H + 0.2, 0)];
  return g;
}

/** Gondola cabin; origin is the grip on the cable, the cabin hangs below. */
export function createGondolaCabin() {
  return baked('cabin', 'GondolaCabin', () => {
    const g = new THREE.Group();
    const red = mat(PAL.roofRed), ink = mat(PAL.pole), white = mat(PAL.fur), win = glow(PAL.windowGlow, 1.3);
    add(g, box(0.26, 0.22, 0.55), ink, [0, -0.05, 0]);
    add(g, box(0.09, 1.55, 0.09), ink, [0, -0.9, 0]);
    add(g, box(0.6, 0.08, 0.09), ink, [0, -1.66, 0]);
    add(g, box(1.7, 1.45, 1.5), red, [0, -2.55, 0]);
    add(g, box(1.82, 0.18, 1.62), white, [0, -1.78, 0]);
    add(g, box(1.55, 0.1, 1.38), mat(PAL.snow), [0, -1.64, 0]);
    add(g, box(1.72, 0.58, 1.2), win, [0, -2.4, 0]);
    add(g, box(1.4, 0.58, 1.52), win, [0, -2.4, 0]);
    for (const z of [-0.2, 0.2]) add(g, box(1.74, 0.6, 0.06), red, [0, -2.4, z]);
    add(g, box(0.06, 0.6, 1.54), red, [0, -2.4, 0]);
    add(g, box(1.74, 0.1, 1.54), white, [0, -2.98, 0]);
    add(g, box(1.5, 0.14, 1.3), mat(PAL.rockDark), [0, -3.32, 0]);
    return g;
  });
}

/** Big decorated New Year spruce for Medeu / village squares. */
export function createNewYearTree(height = 14) {
  const inner = baked('nyTree', 'NewYearTreeMesh', () => {
    const g = new THREE.Group();
    const H = 14, r = rng(2027);
    const dark = mat(PAL.spruceDark), mid = mat(PAL.spruce), snow = mat(PAL.snow);
    add(g, cyl(1.25, 1.4, 0.8, 8), mat(PAL.woodDark), [0, 0.4, 0]);
    add(g, cyl(1.3, 1.3, 0.12, 8), mat(PAL.ornament), [0, 0.72, 0]);
    add(g, cyl(0.35, 0.45, 2.2, 6), mat(PAL.trunk), [0, 1.5, 0]);
    const tiers = 8, R0 = 4.4, base = 1.8, top = H - 1.6;
    const env = (y) => Math.max(0.25, R0 * (1 - (y - base) / (top + 1.2 - base)));
    for (let i = 0; i < tiers; i++) {
      const f = i / (tiers - 1);
      const y0 = base + f * (top - base - 1.4);
      const rr = env(y0) * (0.95 + r() * 0.1), h = lerp(2.6, 1.7, f), ry = r() * TAU;
      add(g, cone(1, 1, 10), i % 2 ? mid : dark, [0, y0 + h / 2, 0], [0, ry, 0], [rr, h, rr]);
      add(g, cone(1, 1, 10), snow, [0, y0 + h * 0.72, 0], [0, ry, 0], [rr * 0.62, h * 0.58, rr * 0.62]);
      // baubles on the tier rim
      const n = Math.round(rr * 1.4);
      for (let k = 0; k < n; k++) {
        const a = ry + (k / n) * TAU + 0.3;
        const c = GARLAND[(i + k) % 4];
        add(g, ico(0.2, 0), (i + k) % 3 === 0 ? glow(c, 1.6) : mat(c), [Math.cos(a) * rr * 0.93, y0 + 0.05, Math.sin(a) * rr * 0.93]);
      }
    }
    add(g, cone(0.45, 2.2, 8), mid, [0, top + 0.6, 0]);
    // glowing garland spiral
    const pts = [];
    for (let i = 0; i <= 90; i++) {
      const f = i / 90, y = 2.3 + f * (top - 2.0), a = f * TAU * 5.5;
      const rr = env(y) * 0.72 + 0.25;
      pts.push(new THREE.Vector3(Math.cos(a) * rr, y, Math.sin(a) * rr));
    }
    lightsInto(g, pts, { sag: 0, spacing: 0.7, bulb: 0.15, cable: 0, intensity: 2.4 });
    // star
    const star = glow(PAL.garlandB, 2.6);
    add(g, starGeo(0.8, 0.34, 0.25), star, [0, H + 0.45, 0]);
    add(g, starGeo(0.8, 0.34, 0.25), star, [0, H + 0.45, 0], [0, HALF_PI, 0]);
    // presents under the tree
    const gifts = [['red', 1.7, 0.9, 0.3, 1.4], ['teal', -1.5, 1.2, 1.0, 1.2], ['gold', 0.3, 1.9, 2.2, 1.1]];
    for (const [c, x, z, ry, s] of gifts) {
      const gift = buildGift(c);
      gift.position.set(x, 0, z);
      gift.rotation.y = ry;
      gift.scale.setScalar(s);
      g.add(gift);
    }
    return g;
  });
  inner.scale.setScalar(height / 14);
  const g = new THREE.Group();
  g.name = 'NewYearTree';
  g.add(inner);
  return g;
}

// ===========================================================================
// HOUSES: front door faces +Z, origin at the ground centre.
// ===========================================================================
/** Glowing window with frame, cross, shutters and a snowy sill. */
function windowInto(parent, x, y, z, ry, shutter, size = 0.8) {
  const w = grp(parent, x, y, z);
  w.rotation.y = ry;
  const wd = mat(PAL.woodDark);
  add(w, box(size + 0.2, size + 0.2, 0.06), wd, [0, 0, 0]);
  add(w, box(size, size, 0.06), glow(PAL.windowGlow, 1.5), [0, 0, 0.025]);
  add(w, box(0.06, size + 0.02, 0.05), wd, [0, 0, 0.06]);
  add(w, box(size + 0.02, 0.06, 0.05), wd, [0, 0, 0.06]);
  if (shutter !== null) for (const s of [-1, 1]) add(w, box(0.34, size + 0.2, 0.05), mat(shutter), [s * (size / 2 + 0.28), 0, 0.02]);
  add(w, box(size + 0.3, 0.1, 0.22), mat(PAL.snow), [0, -size / 2 - 0.13, 0.08]);
  return w;
}
/** Two roof slabs meeting at a ridge along local Z; returns key heights. */
function gableRoofInto(parent, { halfSpan, wallTop, rise, depth, overhang, th, roofMat, icicles = 0 }) {
  const slope = rise / halfSpan, a = Math.atan(slope);
  const Xe = halfSpan + overhang, Ye = wallTop - slope * overhang;
  const ridgeY = wallTop + rise;
  const L = Math.hypot(Xe, ridgeY - Ye) + 0.2;
  const nx = Math.sin(a), ny = Math.cos(a);
  const snow = mat(PAL.snow);
  for (const s of [-1, 1]) {
    const cx = s * (Xe / 2 - 0.1 * Math.cos(a)), cy = (ridgeY + Ye) / 2 + 0.1 * Math.sin(a);
    add(parent, box(L, th, depth), roofMat, [cx + s * nx * th / 2, cy + ny * th / 2, 0], [0, 0, -s * a]);
    add(parent, box(L - 0.25, 0.18, depth - 0.12), snow, [cx + s * nx * (th + 0.08), cy + ny * (th + 0.08), 0], [0, 0, -s * a]);
    add(parent, cyl(0.12, 0.12, depth - 0.1, 6), snow, [s * (Xe + nx * th * 0.6), Ye + ny * th + 0.05, 0], [HALF_PI, 0, 0]);
    for (let i = 0; i < icicles; i++) {
      const z = -depth / 2 + 0.4 + (i * (depth - 0.8)) / Math.max(1, icicles - 1);
      add(parent, cone(0.05, 0.22 + ((i * 7) % 3) * 0.08, 4), mat(PAL.ice), [s * (Xe - 0.05), Ye - 0.12, z], [Math.PI, 0, 0]);
    }
  }
  add(parent, cyl(0.2, 0.2, depth + 0.02, 6), snow, [0, ridgeY + th / Math.cos(a) + 0.08, 0], [HALF_PI, 0, 0]);
  return { Xe, Ye, ridgeY, slope, a };
}

/** Alpine wooden chalet: log walls, steep snowy roof, porch, glowing windows. */
export function createChalet({ roof = 'red', garland = true } = {}) {
  const key = `chalet${roof}${garland}`;
  return baked(key, 'Chalet', () => {
    const g = new THREE.Group();
    const W = 5.6, D = 4.8, F = 0.25, rows = 6, rh = 0.46, wallTop = F + rows * rh, rise = 3.0;
    const roofCol = roof === 'green' ? PAL.roofGreen : PAL.roofRed;
    const roofMat = mat(roofCol), wd = mat(PAL.woodDark), w = mat(PAL.wood), wl = mat(PAL.woodLight), snow = mat(PAL.snow);
    add(g, box(W + 0.4, 0.4, D + 0.4), mat(PAL.stone), [0, F - 0.2, 0]);
    // crossing log walls
    for (let i = 0; i < rows; i++) {
      const y = F + i * rh + rh / 2;
      for (const s of [-1, 1]) {
        add(g, box(W + 0.5, rh * 0.97, 0.3), i % 2 ? w : wl, [0, y, s * D / 2]);
        add(g, box(0.3, rh * 0.93, D + 0.5), i % 2 ? wl : w, [s * W / 2, y, 0]);
      }
    }
    // gables, roof
    for (const s of [-1, 1]) add(g, tri(W + 0.3, rise, 0.3), wl, [0, wallTop, s * D / 2]);
    const R = gableRoofInto(g, { halfSpan: W / 2, wallTop, rise, depth: D + 1.0, overhang: 0.55, th: 0.22, roofMat, icicles: 5 });
    for (const s of [-1, 1]) {
      const z = s * (D / 2 + 0.17);
      const gw = grp(g, 0, wallTop + 1.15, z);
      gw.rotation.y = s > 0 ? 0 : Math.PI;
      add(gw, cyl(0.36, 0.36, 0.06, 10), glow(PAL.windowGlow, 1.5), [0, 0, 0], [HALF_PI, 0, 0]);
      add(gw, torus(0.4, 0.07, 3, 10), wd, [0, 0, 0.02]);
      add(gw, box(0.06, 0.74, 0.05), wd, [0, 0, 0.05]);
      add(gw, box(0.74, 0.06, 0.05), wd, [0, 0, 0.05]);
    }
    // chimney
    const cy = R.ridgeY - R.slope * 1.3;
    add(g, box(0.62, 2.2, 0.62), mat(PAL.stone), [1.3, cy + 0.85, -0.9]);
    add(g, box(0.78, 0.12, 0.78), mat(PAL.rockDark), [1.3, cy + 2.0, -0.9]);
    add(g, box(0.7, 0.14, 0.7), snow, [1.3, cy + 2.13, -0.9]);
    // windows
    const fz = D / 2 + 0.17, sx = W / 2 + 0.17;
    for (const s of [-1, 1]) windowInto(g, s * 1.75, 1.65, fz, 0, roofCol);
    for (const s of [-1, 1]) for (const z of [-1.1, 1.1]) windowInto(g, s * sx, 1.65, z, s * HALF_PI, roofCol);
    windowInto(g, 0, 1.65, -fz, Math.PI, roofCol);
    // door with glowing frame and a wreath
    const dz = D / 2 + 0.17;
    add(g, box(1.0, 1.9, 0.1), wd, [0, F + 0.95, dz]);
    for (const s of [-1, 1]) add(g, box(0.08, 2.0, 0.08), glow(PAL.windowGlow, 1.6), [s * 0.54, F + 1.0, dz]);
    add(g, box(1.16, 0.08, 0.08), glow(PAL.windowGlow, 1.6), [0, F + 1.98, dz]);
    add(g, torus(0.2, 0.075, 3, 8), mat(PAL.spruce), [0, 1.62, dz + 0.08]);
    add(g, octa(0.06), mat(PAL.giftRed), [0, 1.44, dz + 0.12], null, [1.6, 1, 0.6]);
    add(g, octa(0.045), mat(PAL.ornament), [0.32, 1.15, dz + 0.08]);
    // porch
    add(g, box(3.2, 0.25, 1.6), w, [0, 0.125, D / 2 + 0.95]);
    add(g, box(1.3, 0.12, 0.4), w, [0, 0.06, D / 2 + 1.95]);
    for (const s of [-1, 1]) {
      add(g, box(0.16, 2.4, 0.16), wd, [s * 1.45, F + 1.2, D / 2 + 1.6]);
      add(g, box(0.1, 0.5, 1.4), wd, [s * 1.45, 0.55, D / 2 + 0.9]);
      add(g, sph(0.3, 6, 4), snow, [s * 2.1, 0.05, D / 2 + 1.4], null, [1.4, 0.6, 1]);
    }
    const pr = grp(g, 0, 2.68, D / 2 + 0.85);
    pr.rotation.x = 0.18;
    add(pr, box(3.5, 0.14, 1.75), roofMat, [0, 0, 0]);
    add(pr, box(3.4, 0.14, 1.62), snow, [0, 0.13, -0.02]);
    add(g, box(0.16, 0.22, 0.16), glow(PAL.lantern, 2.2), [-0.8, 2.15, D / 2 + 0.3]);
    add(g, box(0.2, 0.05, 0.2), wd, [-0.8, 2.28, D / 2 + 0.3]);
    // firewood stack by the side wall
    for (let i = 0; i < 5; i++) {
      add(g, cyl(0.12, 0.12, 0.9, 6), mat(PAL.trunk), [-(W / 2 + 0.45), 0.12 + (i > 2 ? 0.21 : 0), -1.2 + (i % 3) * 0.25 + (i > 2 ? 0.12 : 0)], [HALF_PI, 0, 0]);
    }
    add(g, box(0.4, 0.1, 0.9), snow, [-(W / 2 + 0.45), 0.5, -1.0]);
    if (garland) {
      const ez = D / 2 + 0.45;
      lightsInto(g, [
        new THREE.Vector3(-R.Xe + 0.1, R.Ye - 0.04, ez),
        new THREE.Vector3(0, R.ridgeY - 0.06, ez),
        new THREE.Vector3(R.Xe - 0.1, R.Ye - 0.04, ez),
      ], { sag: 0.035, spacing: 0.42 });
      for (const s of [-1, 1]) {
        lightsInto(g, [
          new THREE.Vector3(s * (R.Xe - 0.1), R.Ye - 0.1, D / 2 + 0.4),
          new THREE.Vector3(s * (R.Xe - 0.1), R.Ye - 0.1, 0),
          new THREE.Vector3(s * (R.Xe - 0.1), R.Ye - 0.1, -(D / 2 + 0.4)),
        ], { sag: 0.06, spacing: 0.45, offset: 1 });
      }
      lightsInto(g, [
        new THREE.Vector3(-1.7, 2.4, D / 2 + 1.72),
        new THREE.Vector3(0, 2.4, D / 2 + 1.72),
        new THREE.Vector3(1.7, 2.4, D / 2 + 1.72),
      ], { sag: 0.08, spacing: 0.36, offset: 2 });
    }
    return g;
  });
}

/** Kazakh yurt (kiiz uy): felt dome, qoshqar-muiz band, shanyrak, glowing carved door. */
export function createYurt() {
  return baked('yurt', 'Yurt', () => {
    const g = new THREE.Group();
    const felt = mat(PAL.felt), red = mat(PAL.feltOrnament), wd = mat(PAL.woodDark), wl = mat(PAL.woodLight), snow = mat(PAL.snow);
    const warm = glow(PAL.windowGlow, 1.8), rot = [0, Math.PI / 12, 0];
    add(g, cyl(3.0, 3.0, 1.75, 12), felt, [0, 0.875, 0], rot);
    add(g, cyl(3.04, 3.04, 0.42, 12, true), qoshqarMat(6), [0, 1.2, 0], rot);
    for (const y of [0.45, 1.62]) add(g, cyl(3.03, 3.03, 0.07, 12, true), wd, [0, y, 0], rot);
    add(g, cyl(2.25, 3.18, 0.75, 12), felt, [0, 2.125, 0], rot);
    add(g, cyl(3.19, 3.2, 0.14, 12, true), red, [0, 1.82, 0], rot);
    add(g, cyl(0.8, 2.25, 0.85, 12), felt, [0, 2.925, 0], rot);
    add(g, cyl(0.86, 2.12, 0.76, 12), snow, [0, 3.0, 0], rot);
    // shanyrak crown with warm light inside
    add(g, cyl(0.72, 0.72, 0.04, 12), warm, [0, 3.4, 0]);
    add(g, torus(0.8, 0.1, 4, 12), wd, [0, 3.42, 0], [HALF_PI, 0, 0]);
    for (let i = 0; i < 3; i++) add(g, box(1.6, 0.08, 0.09), wl, [0, 3.5, 0], [0, (i * Math.PI) / 3, 0]);
    add(g, cyl(0.12, 0.12, 0.1, 6), wl, [0, 3.55, 0]);
    // carved door, glowing warm through the carving
    const dz = 2.9;
    add(g, box(1.2, 1.6, 0.16), wd, [0, 0.8, dz]);
    for (const s of [-1, 1]) {
      add(g, box(0.47, 1.34, 0.06), wl, [s * 0.25, 0.75, dz + 0.1]);
      add(g, octa(0.11), warm, [s * 0.25, 0.98, dz + 0.13], null, [1, 1.4, 0.4]);
      add(g, octa(0.07), warm, [s * 0.25, 0.5, dz + 0.13], null, [1.3, 1, 0.4]);
      add(g, octa(0.05), mat(PAL.ornament), [s * 0.25, 1.3, dz + 0.13], null, [1.6, 1, 0.4]);
    }
    add(g, box(0.04, 1.34, 0.05), warm, [0, 0.75, dz + 0.1]);
    add(g, box(1.0, 0.06, 0.05), warm, [0, 1.43, dz + 0.1]);
    add(g, box(1.3, 0.12, 0.5), wd, [0, 0.06, dz + 0.25]);
    add(g, cyl(0.1, 0.1, 1.25, 6), red, [0, 1.68, dz + 0.1], [0, 0, HALF_PI]);
    add(g, box(0.05, 0.4, 0.05), wd, [-0.55, 1.4, dz + 0.17]);
    return g;
  });
}

/** Little miner's house from Karaganda, with a snowy terrikon heap. */
export function createMinerHouse() {
  return baked('minerHouse', 'MinerHouse', () => {
    const g = new THREE.Group();
    const W = 4.4, D = 3.6, brick = mat(PAL.roofRed), mortar = mat(PAL.stone), w = mat(PAL.wood), wd = mat(PAL.woodDark), snow = mat(PAL.snow);
    add(g, box(W, 1.3, D), brick, [0, 0.65, 0]);
    for (const y of [0.33, 0.66, 0.99]) {
      add(g, box(W + 0.02, 0.04, D + 0.02), mortar, [0, y, 0]);
    }
    add(g, box(W + 0.1, 0.12, D + 0.1), wd, [0, 1.33, 0]);
    add(g, box(W, 1.15, D), w, [0, 1.9, 0]);
    for (let i = -2; i <= 2; i++) add(g, box(0.05, 1.15, 0.03), wd, [i * 0.85 + 0.42, 1.9, D / 2 + 0.01]);
    // roof: ridge along X (gables on the sides)
    const roof = grp(g);
    roof.rotation.y = HALF_PI;
    const R = gableRoofInto(roof, { halfSpan: D / 2, wallTop: 2.475, rise: 1.3, depth: W + 0.8, overhang: 0.4, th: 0.18, roofMat: mat(PAL.roofGreen), icicles: 4 });
    for (const s of [-1, 1]) add(g, tri(D + 0.2, 1.3, 0.2), w, [s * W / 2, 2.475, 0], [0, HALF_PI, 0]);
    add(g, box(0.5, 1.6, 0.5), brick, [-1.2, R.ridgeY - 0.1, -0.7]);
    add(g, box(0.6, 0.12, 0.6), snow, [-1.2, R.ridgeY + 0.76, -0.7]);
    // windows (blue frames, very Kazakh-village) + door
    const fz = D / 2 + 0.03;
    windowInto(g, -1.15, 1.45, fz, 0, PAL.chapan, 0.75);
    windowInto(g, W / 2 + 0.03, 1.45, 0, HALF_PI, PAL.chapan, 0.75);
    add(g, box(0.95, 1.85, 0.1), wd, [0.95, 0.93, fz + 0.02]);
    for (const s of [-1, 1]) add(g, box(0.07, 1.9, 0.07), glow(PAL.windowGlow, 1.5), [0.95 + s * 0.51, 0.95, fz + 0.03]);
    add(g, box(1.09, 0.07, 0.07), glow(PAL.windowGlow, 1.5), [0.95, 1.9, fz + 0.03]);
    add(g, octa(0.045), mat(PAL.ornament), [1.25, 0.95, fz + 0.09]);
    add(g, box(1.3, 0.14, 0.6), mortar, [0.95, 0.07, fz + 0.3]);
    add(g, box(0.16, 0.2, 0.16), glow(PAL.lantern, 2.2), [0.25, 1.95, fz + 0.12]);
    // sign «Қарағанды» standing on the ridge, facing the trail
    const sy = R.ridgeY + 0.75;
    for (const s of [-1, 1]) add(g, box(0.1, 0.9, 0.1), wd, [s * 1.1, R.ridgeY + 0.35, 0.05]);
    add(g, box(2.8, 0.66, 0.08), mat(PAL.woodLight), [0, sy, 0.12]);
    const tex = texMat('signKaraganda', 616, 145, (c, cw, ch) => drawBoard(c, cw, ch, ['Қарағанды'], null));
    add(g, plane(2.76, 0.64), tex, [0, sy, 0.161]);
    add(g, box(2.84, 0.08, 0.14), snow, [0, sy + 0.37, 0.12]);
    // terrikon (spoil heap) dusted with snow + a little coal
    const heap = jittered(new THREE.ConeGeometry(1.8, 2.6, 10, 2), 0.1, 11);
    add(g, heap, mat(PAL.rockDark), [3.9, 1.25, -0.6]);
    add(g, jittered(new THREE.ConeGeometry(0.84, 1.15, 10, 1), 0.04, 12), snow, [3.9, 2.03, -0.6]);
    add(g, jittered(new THREE.IcosahedronGeometry(0.5, 0), 0.1, 13), snow, [3.0, 0.1, 0.4], null, [1.3, 0.35, 1]);
    for (const [x, z] of [[2.1, 1.5], [2.3, 1.75], [2.0, 1.85]]) add(g, octa(0.14), mat(PAL.pole), [x, 0.1, z]);
    return g;
  });
}

// ===========================================================================
// INTERIORS: dollhouse rooms open toward +Z (the camera side).
// ===========================================================================
function tableSpreadInto(g, cx, cz, topY) {
  // baursaks on a plate, kese bowls, tangerines and sweets
  add(g, cyl(0.3, 0.22, 0.05, 10), mat(PAL.silver), [cx, topY + 0.025, cz]);
  const r = rng(77);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, rr = i === 0 ? 0 : 0.08 + (i % 3) * 0.05;
    add(g, dode(0.065), mat(i % 3 ? PAL.woodLight : PAL.ornament), [cx + Math.cos(a) * rr, topY + 0.1 + (i === 0 ? 0.07 : 0), cz + Math.sin(a) * rr], [r(), r(), r()], [1, 0.85, 1]);
  }
  for (const [x, z] of [[-0.55, 0.25], [0.6, 0.3], [-0.2, -0.38]]) {
    add(g, cyl(0.075, 0.05, 0.07, 8), mat(PAL.fur), [cx + x, topY + 0.035, cz + z]);
    add(g, cyl(0.077, 0.077, 0.015, 8, true), mat(PAL.chapan), [cx + x, topY + 0.063, cz + z]);
  }
  for (const [x, z] of [[0.45, -0.15], [0.55, -0.32], [0.36, -0.36]]) {
    add(g, sph(0.07, 7, 5), mat(PAL.tangerine), [cx + x, topY + 0.06, cz + z], null, [1, 0.85, 1]);
  }
  for (const [x, z, c] of [[-0.35, 0.05, 0], [-0.42, -0.12, 1], [-0.28, -0.18, 2]]) {
    add(g, octa(0.035), mat(GARLAND[c]), [cx + x, topY + 0.03, cz + z], null, [1.5, 0.8, 1]);
  }
}
function teapotInto(g, x, y, z, color = PAL.chapan) {
  const m = mat(color), gold = mat(PAL.ornament);
  add(g, sph(0.15, 8, 6), m, [x, y + 0.13, z], null, [1, 0.85, 1]);
  add(g, cyl(0.151, 0.151, 0.03, 8, true), gold, [x, y + 0.13, z]);
  add(g, cyl(0.07, 0.09, 0.05, 8), m, [x, y + 0.26, z]);
  add(g, octa(0.03), gold, [x, y + 0.3, z]);
  add(g, cyl(0.018, 0.034, 0.2, 5), m, [x + 0.19, y + 0.17, z], [0, 0, -0.9]);
  add(g, torus(0.07, 0.02, 3, 8), m, [x - 0.16, y + 0.15, z]);
}
function cushionInto(g, x, z, ry, color) {
  add(g, box(0.95, 0.13, 0.55), mat(color), [x, 0.065, z], [0, ry, 0]);
  add(g, box(0.97, 0.03, 0.57), mat(PAL.ornament), [x, 0.11, z], [0, ry, 0]);
}

function chaletRoom() {
  const group = new THREE.Group();
  group.name = 'Interior_chalet';
  const W = 7, D = 5.6, zBack = -3.0;
  const stat = baked('room_chalet', 'RoomStatic', () => {
    const g = new THREE.Group();
    const w = mat(PAL.wood), wl = mat(PAL.woodLight), wd = mat(PAL.woodDark), stone = mat(PAL.stone);
    add(g, box(W, 0.2, D), wl, [0, -0.1, zBack + D / 2]);
    for (let i = 0; i < 8; i++) add(g, box(0.03, 0.012, D), w, [-W / 2 + 0.45 + i * 0.87, 0.006, zBack + D / 2]);
    for (let i = 0; i < 7; i++) {
      const y = i * 0.46 + 0.23;
      add(g, box(W + 0.4, 0.44, 0.3), i % 2 ? w : wl, [0, y, zBack - 0.15]);
      for (const s of [-1, 1]) add(g, box(0.3, 0.42, D + 0.15), i % 2 ? wl : w, [s * (W / 2 + 0.15), y, zBack + D / 2]);
    }
    for (const s of [-1, 1]) add(g, box(0.36, 3.3, 0.14), wd, [s * (W / 2 + 0.15), 1.6, zBack + D + 0.04]);
    for (const x of [-2.4, 0, 2.4]) add(g, box(0.24, 0.24, D - 1.0), wd, [x, 3.1, zBack + (D - 1.0) / 2]);
    // window onto the snowy night
    const wx = -0.9, wy = 1.75, wz = zBack + 0.02;
    add(g, box(1.5, 1.2, 0.06), glow(PAL.skyTop, 1.2), [wx, wy, wz]);
    add(g, hemi(0.5, 8, 3), glow(PAL.snowShade, 0.85), [wx - 0.3, wy - 0.6, wz + 0.04], null, [1.0, 0.6, 0.1]);
    add(g, hemi(0.5, 8, 3), glow(PAL.snowDeep, 0.9), [wx + 0.38, wy - 0.6, wz + 0.05], null, [0.9, 0.45, 0.1]);
    add(g, cone(0.14, 0.5, 5), glow(PAL.spruceDark, 0.9), [wx + 0.3, wy - 0.2, wz + 0.07], null, [1, 1, 0.2]);
    add(g, cone(0.1, 0.38, 5), glow(PAL.spruceDark, 0.9), [wx - 0.45, wy - 0.28, wz + 0.07], null, [1, 1, 0.2]);
    add(g, cyl(0.12, 0.12, 0.02, 8), glow(PAL.moon, 1.6), [wx + 0.45, wy + 0.32, wz + 0.04], [HALF_PI, 0, 0]);
    for (const [x, y] of [[-0.5, 0.4], [-0.15, 0.25], [0.15, 0.45], [-0.6, 0.1]]) add(g, octa(0.025), glow(PAL.moon, 1.6), [wx + x, wy + y, wz + 0.04]);
    add(g, box(1.66, 0.1, 0.12), wd, [wx, wy + 0.65, wz + 0.06]);
    add(g, box(1.66, 0.1, 0.2), wd, [wx, wy - 0.65, wz + 0.1]);
    for (const s of [-1, 1]) add(g, box(0.1, 1.3, 0.12), wd, [wx + s * 0.78, wy, wz + 0.06]);
    add(g, box(0.06, 1.2, 0.08), wd, [wx, wy, wz + 0.07]);
    add(g, box(1.5, 0.06, 0.08), wd, [wx, wy, wz + 0.07]);
    for (const s of [-1, 1]) add(g, box(0.32, 1.45, 0.06), mat(PAL.feltOrnament), [wx + s * 0.98, wy - 0.05, wz + 0.15]);
    add(g, box(2.3, 0.12, 0.14), wd, [wx, wy + 0.8, wz + 0.15]);
    // fireplace
    const fx = 1.65, fz = zBack + 0.4;
    add(g, box(2.0, 1.3, 0.8), stone, [fx, 0.65, fz]);
    add(g, box(1.1, 0.8, 0.06), mat(PAL.pole), [fx, 0.48, fz + 0.39]);
    add(g, box(2.4, 0.12, 1.3), stone, [fx, 0.06, fz + 0.5]);
    add(g, box(1.5, 1.95, 0.6), stone, [fx, 2.27, fz - 0.1]);
    add(g, box(2.3, 0.14, 0.55), wd, [fx, 1.37, fz + 0.18]);
    for (const s of [-1, 1]) {
      add(g, cyl(0.04, 0.04, 0.16, 6), mat(PAL.fur), [fx + s * 0.8, 1.52, fz + 0.2]);
      add(g, octa(0.035), glow(PAL.lantern, 2.4), [fx + s * 0.8, 1.64, fz + 0.2], null, [1, 1.5, 1]);
    }
    for (const [x, c] of [[-0.25, 'teal'], [0.3, 'red']]) {
      const gift = buildGift(c);
      gift.position.set(fx + x, 1.44, fz + 0.18);
      gift.scale.setScalar(0.38);
      g.add(gift);
    }
    for (const s of [-1, 1]) add(g, cyl(0.07, 0.07, 0.75, 6), mat(PAL.trunk), [fx + s * 0.12, 0.2, fz + 0.48], [0, s * 0.5, HALF_PI]);
    // little decorated tree
    const tx = -2.75, tz = zBack + 0.75;
    add(g, cyl(0.25, 0.2, 0.35, 8), mat(PAL.roofRed), [tx, 0.175, tz]);
    for (const [y, r, h] of [[0.75, 0.68, 0.85], [1.25, 0.52, 0.75], [1.7, 0.35, 0.65]]) {
      add(g, cone(r, h, 8), mat(PAL.spruce), [tx, y, tz]);
    }
    for (let i = 0; i < 9; i++) {
      const a = i * 2.1, y = 0.45 + (i % 3) * 0.48, r = 0.6 - (i % 3) * 0.17;
      add(g, octa(0.06), glow(GARLAND[i % 4], 2.0), [tx + Math.cos(a) * r, y, tz + Math.sin(a) * r]);
    }
    add(g, starGeo(0.16, 0.07, 0.06), glow(PAL.garlandB, 2.6), [tx, 2.12, tz]);
    // tekemet rug, low table with dastarkhan
    add(g, plane(3.4, 2.5), carpetMat(), [0, 0.012, -0.7], [-HALF_PI, 0, 0]);
    const tz2 = -0.7, top = 0.4;
    add(g, box(1.8, 0.1, 1.1), wd, [0, top - 0.05, tz2]);
    for (const [x, z] of [[-0.8, -0.45], [0.8, -0.45], [-0.8, 0.45], [0.8, 0.45]]) add(g, box(0.1, top - 0.1, 0.1), wd, [x, (top - 0.1) / 2, tz2 + z]);
    add(g, box(1.96, 0.02, 1.26), mat(PAL.fur), [0, top + 0.01, tz2]);
    for (const s of [-1, 1]) {
      add(g, box(1.96, 0.12, 0.02), mat(PAL.fur), [0, top - 0.05, tz2 + s * 0.63]);
      add(g, box(1.97, 0.025, 0.08), mat(PAL.feltOrnament), [0, top + 0.015, tz2 + s * 0.56]);
      add(g, box(0.08, 0.025, 1.2), mat(PAL.feltOrnament), [s * 0.92, top + 0.015, tz2]);
    }
    tableSpreadInto(g, 0.15, tz2, top + 0.02);
    teapotInto(g, -0.55, top + 0.02, tz2 - 0.1);
    cushionInto(g, 0, tz2 - 0.95, 0, PAL.feltOrnament);
    cushionInto(g, -1.4, tz2, HALF_PI, PAL.giftTeal);
    cushionInto(g, 1.4, tz2, HALF_PI, PAL.chapan);
    // wall carpet + hanging lamp + garland along the top of the back wall
    add(g, plane(1.7, 1.2), carpetMat(), [-W / 2 + 0.01, 1.8, -0.9], [0, HALF_PI, 0]);
    add(g, box(0.02, 0.55, 0.02), mat(PAL.pole), [0, 2.75, tz2]);
    add(g, cone(0.32, 0.26, 8), wd, [0, 2.45, tz2]);
    add(g, sph(0.11, 6, 4), glow(PAL.lantern, 2.4), [0, 2.32, tz2]);
    lightsInto(g, [
      new THREE.Vector3(-3.3, 2.95, zBack + 0.12), new THREE.Vector3(-1.5, 2.95, zBack + 0.12),
      new THREE.Vector3(0.75, 2.95, zBack + 0.12), new THREE.Vector3(0.85, 2.95, zBack + 0.65),
      new THREE.Vector3(2.45, 2.95, zBack + 0.65), new THREE.Vector3(3.3, 2.95, zBack + 0.12),
    ], { sag: 0.1, spacing: 0.32, bulb: 0.05 });
    return g;
  });
  group.add(stat);
  // flickering fire
  const fire = grp(group, 1.65, 0.12, zBack + 0.86);
  const flames = [];
  for (const [x, r, h, c] of [[-0.22, 0.13, 0.42, PAL.fire], [0.2, 0.12, 0.38, PAL.fire], [0, 0.17, 0.55, PAL.fire], [-0.05, 0.09, 0.32, PAL.windowGlow], [0.1, 0.08, 0.28, PAL.windowGlow]]) {
    const f = add(fire, cone(r, h, 5), glow(c, c === PAL.fire ? 2.4 : 2.8), [x, h / 2, c === PAL.fire ? 0 : 0.06]);
    f.castShadow = false;
    flames.push(f);
  }
  const fireLight = new THREE.PointLight(PAL.fire, 9, 9, 1.2);
  fireLight.position.set(1.65, 0.7, zBack + 1.4);
  const lampLight = new THREE.PointLight(PAL.lantern, 6, 10, 1.2);
  lampLight.position.set(0, 2.2, -0.7);
  group.add(fireLight, lampLight);
  function update(dt = 0, { t = 0 } = {}) {
    flames.forEach((f, i) => {
      const n = Math.sin(t * 13 + i * 1.7) * 0.5 + Math.sin(t * 23 + i * 3.1) * 0.3;
      f.scale.set(1 + n * 0.08, 1 + n * 0.22, 1 + n * 0.08);
      f.rotation.z = Math.sin(t * 9 + i) * 0.08;
    });
    fireLight.intensity = 9 * (0.85 + 0.15 * Math.sin(t * 17) + 0.08 * Math.sin(t * 29 + 1));
  }
  update(0, {});
  return {
    group, update,
    anchors: {
      npc: new THREE.Vector3(0, 0, -1.65),
      guest: new THREE.Vector3(1.35, 0, 0.35),
      camera: new THREE.Vector3(0, 1.9, 5.6),
      lookAt: new THREE.Vector3(0, 1.15, -0.9),
    },
  };
}

function yurtRoom() {
  const group = new THREE.Group();
  group.name = 'Interior_yurt';
  const RR = 3.6, t0 = Math.PI / 3, tl = (Math.PI * 4) / 3;
  const at = (th, r, y) => new THREE.Vector3(Math.sin(th) * r, y, Math.cos(th) * r);
  const stat = baked('room_yurt', 'RoomStatic', () => {
    const g = new THREE.Group();
    const felt2 = mat(PAL.felt, { side: THREE.DoubleSide }), wl = mat(PAL.woodLight), wd = mat(PAL.woodDark), red = mat(PAL.feltOrnament);
    add(g, cyl(RR + 0.1, RR + 0.1, 0.16, 16), mat(PAL.felt), [0, -0.08, 0]);
    add(g, plane(4.4, 3.3), carpetMat(), [0, 0.006, -0.35], [-HALF_PI, 0, 0]);
    add(g, cached('yurtWall', () => new THREE.CylinderGeometry(RR, RR, 1.75, 18, 1, true, t0, tl)), felt2, [0, 0.875, 0]);
    add(g, cached('yurtRoof', () => new THREE.CylinderGeometry(0.85, RR, 2.1, 18, 1, true, t0, tl)), felt2, [0, 1.75 + 1.05, 0]);
    // kerege lattice
    const N = 16, rk = RR - 0.1, stick = cyl(0.03, 0.03, 1, 4);
    for (let k = 0; k < N; k++) {
      const a = t0 + (k / N) * tl, b = t0 + ((k + 1) / N) * tl;
      between(g, stick, wl, at(a, rk, 0.05), at(b, rk, 1.65));
      between(g, stick, wl, at(a, rk, 1.65), at(b, rk, 0.05));
      between(g, stick, red, at(a, rk - 0.03, 1.68), at(b, rk - 0.03, 1.68));
    }
    // uyk poles meeting at the shanyrak
    for (let k = 0; k <= 14; k++) {
      const a = t0 + (k / 14) * tl;
      between(g, cyl(0.045, 0.045, 1, 4), red, at(a, rk - 0.05, 1.7), at(a, 0.78, 3.82));
    }
    add(g, torus(0.82, 0.1, 4, 14), wd, [0, 3.85, 0], [HALF_PI, 0, 0]);
    for (let i = 0; i < 3; i++) add(g, box(1.7, 0.07, 0.09), wl, [0, 3.93, 0], [0, (i * Math.PI) / 3, 0]);
    add(g, cyl(0.8, 0.8, 0.02, 14), glow(PAL.skyMid, 1.6), [0, 4.0, 0]);
    for (const [x, z] of [[0.3, 0.2], [-0.35, 0.3], [0.1, -0.45], [-0.2, -0.2], [0.5, -0.2]]) add(g, octa(0.05), glow(PAL.moon, 2.0), [x, 3.97, z]);
    // wall carpet (tus kiiz) and a dombra
    const ca = Math.PI * 1.5 - 0.25;
    add(g, plane(1.7, 1.15), carpetMat(), at(ca, 3.3, 1.2).toArray(), [0, ca + Math.PI, 0]);
    const da = HALF_PI + 0.55, dp = at(da, 3.3, 1.15);
    const dombra = grp(g, dp.x, dp.y, dp.z);
    dombra.rotation.set(0, da + Math.PI, 0.5);
    add(dombra, sph(0.2, 8, 5), wl, [0, 0, 0], null, [1, 1.3, 0.35]);
    add(dombra, box(0.06, 0.75, 0.05), wd, [0, 0.6, 0]);
    add(dombra, box(0.09, 0.12, 0.06), wd, [0, 1.0, 0]);
    // sandyq chest piled with korpe blankets (the zhuk)
    const cp = at(Math.PI, 3.0, 0);
    const chest = grp(g, cp.x, 0, cp.z);
    add(chest, box(1.7, 0.6, 0.7), wl, [0, 0.3, 0]);
    for (const x of [-0.55, 0, 0.55]) add(chest, box(0.08, 0.62, 0.72), mat(PAL.ornament), [x, 0.3, 0]);
    [PAL.feltOrnament, PAL.giftTeal, PAL.ornament, PAL.chapan, PAL.giftGreen, PAL.feltOrnament].forEach((c, i) => {
      add(chest, box(1.55 - (i % 2) * 0.06, 0.13, 0.62), mat(c), [0, 0.67 + i * 0.13, 0]);
    });
    add(chest, box(1.3, 0.16, 0.5), mat(PAL.fur), [0, 1.5, 0]);
    // iron stove with a glowing window, pipe up to the crown
    const sp = at(Math.PI * 1.25, 2.6, 0);
    add(g, box(0.6, 0.7, 0.6), mat(PAL.pole), [sp.x, 0.35, sp.z]);
    add(g, box(0.3, 0.2, 0.05), glow(PAL.fire, 2.4), [sp.x, 0.35, sp.z + 0.31]);
    add(g, cyl(0.07, 0.07, 3.0, 6), mat(PAL.pole), [sp.x, 2.2, sp.z]);
    // round low table with baursaks and a brass samovar
    const tz = -0.45, top = 0.4;
    add(g, cyl(0.8, 0.8, 0.08, 12), wd, [0, top - 0.04, tz]);
    add(g, cyl(0.81, 0.81, 0.04, 12, true), mat(PAL.ornament), [0, top - 0.04, tz]);
    for (let i = 0; i < 3; i++) add(g, box(0.1, top - 0.08, 0.1), wd, [Math.cos(i * 2.09) * 0.5, (top - 0.08) / 2, tz + Math.sin(i * 2.09) * 0.5]);
    add(g, cyl(0.86, 0.86, 0.02, 12), mat(PAL.fur), [0, top + 0.01, tz]);
    tableSpreadInto(g, -0.15, tz + 0.05, top + 0.02);
    const brass = mat(PAL.ornament), sx = 0.4, sz = tz - 0.3, y0 = top + 0.02;
    add(g, cyl(0.12, 0.16, 0.08, 8), brass, [sx, y0 + 0.04, sz]);
    add(g, cyl(0.18, 0.15, 0.34, 8), brass, [sx, y0 + 0.25, sz]);
    add(g, cyl(0.1, 0.18, 0.08, 8), brass, [sx, y0 + 0.46, sz]);
    add(g, cyl(0.05, 0.05, 0.12, 6), brass, [sx, y0 + 0.56, sz]);
    add(g, box(0.03, 0.03, 0.14), mat(PAL.pole), [sx, y0 + 0.16, sz + 0.2]);
    for (const s of [-1, 1]) add(g, torus(0.05, 0.015, 3, 6), brass, [sx + s * 0.19, y0 + 0.36, sz], [0, HALF_PI, 0]);
    teapotInto(g, sx, y0 + 0.62, sz, PAL.feltOrnament);
    cushionInto(g, 0, tz - 1.15, 0, PAL.feltOrnament);
    cushionInto(g, -1.35, tz, HALF_PI, PAL.giftTeal);
    cushionInto(g, 1.35, tz, HALF_PI, PAL.chapan);
    return g;
  });
  group.add(stat);
  const sp = at(Math.PI * 1.25, 2.6, 0);
  const warm = new THREE.PointLight(PAL.lantern, 7, 10, 1.2);
  warm.position.set(0, 2.3, -0.4);
  const stove = new THREE.PointLight(PAL.fire, 4, 6, 1.3);
  stove.position.set(sp.x, 0.6, sp.z + 0.6);
  group.add(warm, stove);
  function update(dt = 0, { t = 0 } = {}) {
    stove.intensity = 4 * (0.8 + 0.2 * Math.sin(t * 15) + 0.1 * Math.sin(t * 27 + 2));
    warm.intensity = 7 * (0.97 + 0.03 * Math.sin(t * 3));
  }
  update(0, {});
  return {
    group, update,
    anchors: {
      npc: new THREE.Vector3(0, 0, -1.6),
      guest: new THREE.Vector3(1.35, 0, 0.55),
      camera: new THREE.Vector3(0, 1.7, 6.0),
      lookAt: new THREE.Vector3(0, 1.35, -0.6),
    },
  };
}

// ===========================================================================
// BURABAY LOG CABIN: dark round logs with notched corners, a thick snow roof,
// carved window trims (nalichniki), a little porch. Front door faces +Z.
// ===========================================================================
/** glowing window inside a carved trim: side boards, a pointed pediment, a sill board */
function nalichnikInto(parent, x, y, z, ry, trim, size = 0.8) {
  windowInto(parent, x, y, z, ry, trim, size);
  const w = grp(parent, x, y, z);
  w.rotation.y = ry;
  const m = mat(trim), s = size / 2;
  for (const sx of [-1, 1]) add(w, box(0.12, size + 0.46, 0.05), m, [sx * (s + 0.16), 0, 0.08]);
  add(w, box(size + 0.62, 0.1, 0.06), m, [0, s + 0.2, 0.08]);
  add(w, tri(size + 0.7, 0.3, 0.05), m, [0, s + 0.25, 0.08]);
  add(w, octa(0.06), mat(PAL.giftRed), [0, s + 0.37, 0.12], null, [1.4, 1, 0.6]);
  add(w, box(size + 0.5, 0.08, 0.06), m, [0, -s - 0.26, 0.06]);
  for (const sx of [-1, 0, 1]) add(w, octa(0.05), m, [sx * 0.22, -s - 0.34, 0.06], null, [1, 1.3, 0.5]);
  return w;
}

export function createLogCabin({ roof = 'red', garland = true } = {}) {
  const key = `logcabin${roof}${garland}`;
  return baked(key, 'LogCabin', () => {
    const g = new THREE.Group();
    const W = 5.6, D = 4.8, F = 0.3, R = 0.2, rows = 6, rise = 2.5;
    const wallTop = F + rows * 2 * R + R; // side logs sit half a log higher (notched corners)
    const trim = roof === 'green' ? PAL.fur : PAL.chapan;
    const logA = mat(PAL.logDark), logB = mat(PAL.woodDark), endM = mat(PAL.logEnd), moss = mat(PAL.moss), snow = mat(PAL.snow);
    add(g, box(W + 0.2, F + 0.1, D + 0.2), mat(PAL.stone), [0, (F + 0.1) / 2 - 0.1, 0]);
    const logX = cyl(R, R, W + 0.8, 9), logZ = cyl(R, R, D + 0.8, 9), cap = cyl(R * 0.9, R * 0.9, 0.04, 9);
    for (let i = 0; i < rows; i++) {
      const yA = F + R + i * 2 * R, yB = yA + R;
      for (const s of [-1, 1]) {
        add(g, logX, i % 2 ? logB : logA, [0, yA, s * D / 2], [0, 0, HALF_PI]);
        add(g, logZ, i % 2 ? logA : logB, [s * W / 2, yB, 0], [HALF_PI, 0, 0]);
        for (const e of [-1, 1]) {
          add(g, cap, endM, [e * (W / 2 + 0.41), yA, s * D / 2], [0, 0, HALF_PI]);
          add(g, cap, endM, [s * W / 2, yB, e * (D / 2 + 0.41)], [HALF_PI, 0, 0]);
        }
        add(g, box(W - 0.3, 0.05, 0.05), moss, [0, yA + R * 0.98, s * (D / 2 + R * 0.72)]);
        add(g, box(0.05, 0.05, D - 0.3), moss, [s * (W / 2 + R * 0.72), yB + R * 0.98, 0]);
      }
    }
    // board gables, roof of dark planks under a thick snow blanket
    const gy = F + rows * 2 * R;
    for (const s of [-1, 1]) add(g, tri(W + 0.2, rise + R, 0.24), logB, [0, gy, s * D / 2]);
    const roofMat = mat(PAL.woodDark);
    const RF = gableRoofInto(g, { halfSpan: W / 2 + 0.1, wallTop, rise, depth: D + 1.2, overhang: 0.6, th: 0.2, roofMat, icicles: 6 });
    for (const s of [-1, 1]) {
      const Lr = Math.hypot(RF.Xe, RF.ridgeY - RF.Ye);
      const cx = s * RF.Xe / 2, cy = (RF.ridgeY + RF.Ye) / 2;
      const nx = Math.sin(RF.a), ny = Math.cos(RF.a);
      add(g, box(Lr + 0.05, 0.34, D + 1.3), snow, [cx + s * nx * 0.5, cy + ny * 0.5, 0], [0, 0, -s * RF.a]);
    }
    add(g, cyl(0.3, 0.3, D + 1.3, 7), snow, [0, RF.ridgeY + 0.5, 0], [HALF_PI, 0, 0]);
    // gable window
    const fz = D / 2 + R + 0.03;
    add(g, box(0.62, 0.5, 0.06), glow(PAL.windowGlow, 1.5), [0, gy + 1.0, D / 2 + 0.13]);
    add(g, box(0.06, 0.56, 0.07), mat(trim), [0, gy + 1.0, D / 2 + 0.16]);
    add(g, box(0.74, 0.07, 0.08), mat(trim), [0, gy + 0.72, D / 2 + 0.16]);
    add(g, tri(0.9, 0.22, 0.06), mat(trim), [0, gy + 1.28, D / 2 + 0.16]);
    // windows with carved trims; shutters in the trim colour
    for (const s of [-1, 1]) nalichnikInto(g, s * 1.75, 1.45, fz, 0, trim, 0.78);
    for (const s of [-1, 1]) nalichnikInto(g, s * (W / 2 + R + 0.03), 1.5, 0, s * HALF_PI, trim, 0.78);
    nalichnikInto(g, 0, 1.45, -fz, Math.PI, trim, 0.78);
    // plank door with a warm glow around it and a wreath
    add(g, box(1.0, 1.85, 0.1), logB, [0, F + 0.93, fz]);
    for (let i = -1; i <= 1; i++) add(g, box(0.03, 1.8, 0.03), mat(PAL.logDark), [i * 0.25, F + 0.93, fz + 0.06]);
    for (const s of [-1, 1]) add(g, box(0.08, 1.95, 0.08), glow(PAL.windowGlow, 1.6), [s * 0.54, F + 0.97, fz]);
    add(g, box(1.16, 0.08, 0.08), glow(PAL.windowGlow, 1.6), [0, F + 1.94, fz]);
    add(g, torus(0.2, 0.075, 3, 8), mat(PAL.spruce), [0, 1.65, fz + 0.1]);
    add(g, octa(0.06), mat(PAL.giftRed), [0, 1.47, fz + 0.14], null, [1.6, 1, 0.6]);
    // porch: deck, steps, two posts, a small snowy canopy
    add(g, box(2.4, 0.3, 1.3), mat(PAL.wood), [0, 0.15, fz + 0.65]);
    add(g, box(1.4, 0.14, 0.4), mat(PAL.wood), [0, 0.07, fz + 1.45]);
    for (const s of [-1, 1]) add(g, box(0.14, 2.3, 0.14), logB, [s * 1.05, 1.15, fz + 1.18]);
    const pr = grp(g, 0, 2.42, fz + 0.65);
    for (const s of [-1, 1]) {
      const sl = grp(pr, s * 0.62, 0, 0);
      sl.rotation.z = -s * 0.5;
      add(sl, box(1.4, 0.1, 1.6), roofMat, [0, 0, 0]);
      add(sl, box(1.36, 0.2, 1.62), snow, [0, 0.15, 0]);
    }
    add(g, box(0.16, 0.22, 0.16), glow(PAL.lantern, 2.2), [0.8, 2.0, fz + 0.12]);
    // brick chimney with a snow cap
    add(g, box(0.6, 2.0, 0.6), mat(PAL.roofRed), [1.2, RF.ridgeY - 0.5, -0.8]);
    add(g, box(0.74, 0.22, 0.74), snow, [1.2, RF.ridgeY + 0.6, -0.8]);
    // stacked firewood by the side wall, snow drifts at the corners
    add(g, box(0.55, 1.0, 2.2), mat(PAL.logEnd), [-(W / 2 + 0.75), 0.5, -0.4]);
    for (let i = 0; i < 6; i++) add(g, cyl(0.1, 0.1, 0.06, 7), mat(PAL.trunk), [-(W / 2 + 1.04), 0.18 + (i % 3) * 0.3, -1.1 + Math.floor(i / 3) * 0.9 + (i % 2) * 0.25], [0, 0, HALF_PI]);
    add(g, box(0.62, 0.16, 2.3), snow, [-(W / 2 + 0.75), 1.06, -0.4]);
    for (const [x, z, sc] of [[-3.1, 2.4, 1.3], [3.2, 2.2, 1.1], [3.1, -2.6, 1.4], [-2.6, -2.8, 1.0]]) add(g, sph(0.6, 7, 4), snow, [x, 0, z], null, [sc, 0.45, sc * 0.8]);
    if (garland) {
      const ez = D / 2 + 0.75;
      lightsInto(g, [
        new THREE.Vector3(-RF.Xe + 0.1, RF.Ye - 0.04, ez),
        new THREE.Vector3(0, RF.ridgeY - 0.06, ez),
        new THREE.Vector3(RF.Xe - 0.1, RF.Ye - 0.04, ez),
      ], { sag: 0.035, spacing: 0.42 });
      lightsInto(g, [
        new THREE.Vector3(-1.05, 2.3, fz + 1.26), new THREE.Vector3(1.05, 2.3, fz + 1.26),
      ], { sag: 0.1, spacing: 0.3, offset: 2 });
    }
    return g;
  });
}

// ===========================================================================
// ROOM TEXTURES: wallpaper, parquet, the wall carpet, window views, a rag rug.
// ===========================================================================
function tiled(key, size, rx, ry, draw) {
  return texMat(key, size, size, draw, (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); });
}
/** cream wallpaper: soft stripes and small four-petal flowers (one tile = 0.8 m) */
function wallpaperMat(key, w, h) {
  return tiled('wallpaper' + key, 256, w / 0.8, h / 0.8, (ctx, W) => {
    ctx.fillStyle = css(PAL.wallpaper); ctx.fillRect(0, 0, W, W);
    ctx.fillStyle = css(PAL.wallpaperInk);
    ctx.globalAlpha = 0.28;
    for (const x of [0, 128]) { ctx.fillRect(x + 54, 0, 20, W); ctx.fillRect(x + 50, 0, 2, W); ctx.fillRect(x + 76, 0, 2, W); }
    ctx.globalAlpha = 0.75;
    const flower = (x, y, r) => {
      for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2; ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.75, r * 0.45, a, 0, TAU); ctx.fill(); }
      ctx.beginPath(); ctx.arc(x, y, r * 0.35, 0, TAU); ctx.fill();
    };
    flower(0, 0, 9); flower(256, 0, 9); flower(0, 256, 9); flower(256, 256, 9);
    flower(128, 128, 9); flower(0, 128, 6); flower(256, 128, 6); flower(128, 0, 6); flower(128, 256, 6);
    ctx.globalAlpha = 0.5;
    for (const [x, y] of [[64, 64], [192, 192], [64, 192], [192, 64]]) {
      ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x + 4, y); ctx.lineTo(x, y + 6); ctx.lineTo(x - 4, y); ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
  });
}
/** square-block parquet (one tile = 1 m): planks change direction square by square */
function parquetMat(w, h) {
  return tiled('parquet', 256, w, h, (ctx) => {
    const r = rng(19);
    ctx.fillStyle = css(PAL.parquet); ctx.fillRect(0, 0, 256, 256);
    for (let by = 0; by < 2; by++) for (let bx = 0; bx < 2; bx++) {
      const vert = (bx + by) % 2 === 0;
      for (let k = 0; k < 4; k++) {
        const x = bx * 128 + (vert ? k * 32 : 0), y = by * 128 + (vert ? 0 : k * 32);
        const pw = vert ? 32 : 128, ph = vert ? 128 : 32;
        ctx.fillStyle = css(r() < 0.5 ? PAL.woodLight : PAL.woodDark);
        ctx.globalAlpha = 0.1 + r() * 0.16; ctx.fillRect(x, y, pw, ph);
        ctx.globalAlpha = 0.5; ctx.strokeStyle = css(PAL.woodDark); ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, pw - 2, ph - 2);
        ctx.globalAlpha = 0.12; ctx.lineWidth = 1;
        for (let q = 0; q < 3; q++) { ctx.beginPath(); if (vert) { const gx = x + 6 + r() * 20; ctx.moveTo(gx, y); ctx.lineTo(gx + 2, y + ph); } else { const gy = y + 6 + r() * 20; ctx.moveTo(x, gy); ctx.lineTo(x + pw, gy + 2); } ctx.stroke(); }
      }
    }
    ctx.globalAlpha = 1;
  });
}
/** the wall carpet: deep red field, navy borders, a big stepped medallion, rosettes, fringe */
function wallCarpetMat() {
  return texMat('wallCarpet', 512, 320, (ctx, w, h) => {
    const red = css(PAL.carpetRed), navy = css(PAL.carpetNavy), cream = css(PAL.felt), gold = css(PAL.ornament);
    ctx.fillStyle = cream; ctx.fillRect(0, 0, w, h);
    // fringe on the short ends
    ctx.strokeStyle = cream; ctx.lineWidth = 2;
    const fx0 = 14, fx1 = w - 14;
    ctx.fillStyle = navy; ctx.fillRect(fx0, 0, fx1 - fx0, h);
    ctx.fillStyle = red; ctx.fillRect(fx0 + 12, 12, fx1 - fx0 - 24, h - 24);
    // border band with small diamonds
    ctx.fillStyle = navy; ctx.fillRect(fx0 + 22, 22, fx1 - fx0 - 44, h - 44);
    ctx.fillStyle = gold;
    for (let x = fx0 + 34; x < fx1 - 26; x += 22) for (const y of [27, h - 27]) { ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 4); ctx.lineTo(x - 5, y); ctx.closePath(); ctx.fill(); }
    for (let y = 46; y < h - 40; y += 22) for (const x of [fx0 + 27, fx1 - 27]) { ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x + 4, y); ctx.lineTo(x, y + 4); ctx.lineTo(x - 4, y); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = cream; ctx.fillRect(fx0 + 36, 36, fx1 - fx0 - 72, h - 72);
    ctx.fillStyle = red; ctx.fillRect(fx0 + 40, 40, fx1 - fx0 - 80, h - 80);
    const cx = w / 2, cy = h / 2;
    // stepped (Caucasian) medallion
    const lozenge = (rx, ry, steps, fill) => {
      ctx.fillStyle = fill; ctx.beginPath();
      const pts = [];
      for (let i = 0; i <= steps; i++) { const f = i / steps; pts.push([cx + rx * f, cy - ry * (1 - f)]); }
      const path = [];
      for (let i = 0; i < steps; i++) { path.push(pts[i], [pts[i + 1][0], pts[i][1]]); }
      path.push([cx + rx, cy]);
      const full = [...path, ...path.slice().reverse().map(([x, y]) => [x, 2 * cy - y]), ...path.map(([x, y]) => [2 * cx - x, 2 * cy - y]), ...path.slice().reverse().map(([x, y]) => [2 * cx - x, y])];
      full.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath(); ctx.fill();
    };
    lozenge(150, 105, 6, cream);
    lozenge(140, 96, 6, navy);
    lozenge(100, 68, 5, red);
    lozenge(62, 42, 4, gold);
    lozenge(36, 24, 3, navy);
    // corner quarter medallions
    for (const [x, y] of [[fx0 + 40, 40], [fx1 - 40, 40], [fx0 + 40, h - 40], [fx1 - 40, h - 40]]) {
      ctx.fillStyle = navy; ctx.beginPath(); ctx.arc(x, y, 46, 0, TAU); ctx.fill();
      ctx.fillStyle = gold; ctx.beginPath(); ctx.arc(x, y, 30, 0, TAU); ctx.fill();
      ctx.fillStyle = red; ctx.beginPath(); ctx.arc(x, y, 18, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = cream; ctx.fillRect(0, 0, fx0, h); ctx.fillRect(fx1, 0, w - fx1, h);
    // rosettes scattered on the field
    const rose = (x, y, r, c) => { ctx.fillStyle = c; for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; ctx.beginPath(); ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.42, 0, TAU); ctx.fill(); } ctx.fillStyle = navy; ctx.beginPath(); ctx.arc(x, y, r * 0.5, 0, TAU); ctx.fill(); };
    for (const [x, y] of [[cx - 175, cy], [cx + 175, cy], [cx, 62], [cx, h - 62], [cx - 120, 70], [cx + 120, 70], [cx - 120, h - 70], [cx + 120, h - 70]]) rose(x, y, 8, gold);
    // fringe threads + woollen speckle
    ctx.strokeStyle = cream; ctx.globalAlpha = 0.8;
    for (let y = 4; y < h; y += 5) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(fx0, y); ctx.moveTo(fx1, y); ctx.lineTo(w, y); ctx.stroke(); }
    const r = rng(5);
    ctx.fillStyle = navy;
    for (let i = 0; i < 900; i++) { ctx.globalAlpha = 0.06; ctx.fillRect(fx0 + r() * (fx1 - fx0), r() * h, 2, 2); }
    ctx.globalAlpha = 1;
  });
}
/** glowing canvas (MeshBasic, picked up by bloom): window views, the TV */
function glowTexMat(key, w, h, draw, k = 1.2) {
  if (TEXMAT.has(key)) return TEXMAT.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  m.color.setScalar(k);
  TEXMAT.set(key, m);
  return m;
}
function skyGradient(ctx, w, h, top, bottom) {
  const gr = ctx.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, css(top)); gr.addColorStop(1, css(bottom));
  ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
}
function snowfall(ctx, w, h, n, seed) {
  const r = rng(seed);
  ctx.fillStyle = css(PAL.fur);
  for (let i = 0; i < n; i++) { ctx.globalAlpha = 0.35 + r() * 0.6; ctx.beginPath(); ctx.arc(r() * w, r() * h, 0.8 + r() * 1.8, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
}
/** paper snowflake stuck to the glass, a Soviet New Year classic */
function paperFlake(ctx, x, y, R) {
  ctx.save(); ctx.translate(x, y);
  ctx.strokeStyle = css(PAL.fur); ctx.lineCap = 'round';
  for (let k = 0; k < 6; k++) {
    ctx.rotate(Math.PI / 3);
    ctx.lineWidth = R * 0.16; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -R); ctx.stroke();
    ctx.lineWidth = R * 0.1;
    for (const f of [0.45, 0.72]) { ctx.beginPath(); ctx.moveTo(0, -R * f); ctx.lineTo(R * 0.25, -R * (f + 0.18)); ctx.moveTo(0, -R * f); ctx.lineTo(-R * 0.25, -R * (f + 0.18)); ctx.stroke(); }
  }
  ctx.restore();
}
/** Karaganda flat window: panel blocks across the yard, lit windows, snow, a street lamp */
function flatViewMat() {
  return glowTexMat('viewFlat', 256, 288, (ctx, w, h) => {
    skyGradient(ctx, w, h, PAL.skyNightTop, PAL.skyMid);
    const r = rng(1934);
    const block = (x, y, bw, floors, cols) => {
      ctx.fillStyle = css(PAL.carpetNavy); ctx.fillRect(x, y, bw, h - y);
      ctx.fillStyle = css(PAL.snow); ctx.fillRect(x - 2, y - 4, bw + 4, 5);
      const cw = bw / cols, fh = (h - 40 - y) / floors;
      for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
        const lit = r() < 0.62;
        if (!lit) continue;
        ctx.fillStyle = css(r() < 0.75 ? PAL.windowGlow : PAL.lantern);
        ctx.fillRect(x + c * cw + cw * 0.25, y + 6 + f * fh, cw * 0.5, fh * 0.5);
        if (r() < 0.08) { for (let q = 0; q < 4; q++) { ctx.fillStyle = css(GARLAND[q]); ctx.fillRect(x + c * cw + cw * (0.2 + q * 0.17), y + 4 + f * fh, 2, 2); } }
      }
    };
    block(-10, 70, 120, 9, 6);
    block(126, 130, 150, 5, 8);
    // snowy yard, a street lamp, a little tree with lights
    ctx.fillStyle = css(PAL.snowShade); ctx.fillRect(0, h - 40, w, 40);
    ctx.fillStyle = css(PAL.snow); ctx.globalAlpha = 0.6; ctx.fillRect(0, h - 40, w, 6); ctx.globalAlpha = 1;
    ctx.fillStyle = css(PAL.pole); ctx.fillRect(118, 170, 3, 80);
    const gl = ctx.createRadialGradient(120, 170, 1, 120, 170, 26);
    gl.addColorStop(0, css(PAL.windowGlow)); gl.addColorStop(1, css(PAL.skyMid));
    ctx.globalAlpha = 0.85; ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(120, 170, 26, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = css(PAL.spruceDark); ctx.beginPath(); ctx.moveTo(200, 206); ctx.lineTo(222, 250); ctx.lineTo(178, 250); ctx.closePath(); ctx.fill();
    for (let i = 0; i < 9; i++) { ctx.fillStyle = css(GARLAND[i % 4]); ctx.fillRect(186 + r() * 28, 214 + r() * 32, 3, 3); }
    snowfall(ctx, w, h, 90, 7);
    // frost in the corners and paper snowflakes on the glass
    ctx.fillStyle = css(PAL.ice); ctx.globalAlpha = 0.35;
    for (const [x, y] of [[0, h], [w, h]]) { ctx.beginPath(); ctx.arc(x, y, 46, 0, TAU); ctx.fill(); }
    ctx.globalAlpha = 1;
    paperFlake(ctx, 52, 56, 22); paperFlake(ctx, 196, 92, 16); paperFlake(ctx, 72, 214, 14);
  }, 1.15);
}
/** Burabay cabin window: snowy pines, the frozen lake, the Okzhetpes rock across it, the moon */
function logViewMat() {
  return glowTexMat('viewLog', 256, 224, (ctx, w, h) => {
    skyGradient(ctx, w, h, PAL.skyNightTop, PAL.skyMid);
    snowfall(ctx, w, h * 0.55, 40, 3);
    ctx.fillStyle = css(PAL.moon); ctx.beginPath(); ctx.arc(196, 40, 13, 0, TAU); ctx.fill();
    // the rock across the lake: a blocky pyramid, pines on its lower half
    ctx.fillStyle = css(PAL.rockDark);
    ctx.beginPath(); ctx.moveTo(70, 150); ctx.lineTo(102, 92); ctx.lineTo(112, 98); ctx.lineTo(126, 70); ctx.lineTo(140, 86); ctx.lineTo(156, 110); ctx.lineTo(190, 150); ctx.closePath(); ctx.fill();
    ctx.fillStyle = css(PAL.snowShade); ctx.globalAlpha = 0.7;
    for (const [x, y] of [[118, 80], [104, 98], [140, 92], [150, 108]]) { ctx.beginPath(); ctx.moveTo(x - 6, y + 4); ctx.lineTo(x, y); ctx.lineTo(x + 6, y + 4); ctx.closePath(); ctx.fill(); }
    ctx.globalAlpha = 1;
    // the frozen lake
    ctx.fillStyle = css(PAL.snowShade); ctx.fillRect(0, 148, w, h - 148);
    ctx.fillStyle = css(PAL.ice); ctx.globalAlpha = 0.55; ctx.fillRect(0, 150, w, 10); ctx.fillRect(40, 176, 150, 5); ctx.globalAlpha = 1;
    // Zhumbaktas: stacked slabs on the ice
    ctx.fillStyle = css(PAL.rockDark);
    for (let i = 0; i < 4; i++) ctx.fillRect(176 - i * 1.5, 160 - i * 6, 22 - i * 3, 5);
    // a lit cottage on the far shore
    ctx.fillStyle = css(PAL.windowGlow); ctx.fillRect(40, 143, 4, 3); ctx.fillRect(48, 143, 4, 3);
    // tall Scots pines in front: bare trunks, umbrella crowns with snow
    const pine = (x, y0, hgt, s) => {
      ctx.fillStyle = css(PAL.trunk); ctx.fillRect(x - 2 * s, y0 - hgt, 4 * s, hgt);
      ctx.fillStyle = css(PAL.spruceDark);
      for (const [dx, dy, rr] of [[0, -hgt, 16], [-12, -hgt + 12, 12], [12, -hgt + 10, 13], [0, -hgt + 18, 10]]) { ctx.beginPath(); ctx.ellipse(x + dx * s, y0 + dy, rr * s, rr * 0.55 * s, 0, 0, TAU); ctx.fill(); }
      ctx.fillStyle = css(PAL.snow);
      for (const [dx, dy, rr] of [[0, -hgt - 4, 11], [-12, -hgt + 8, 8], [12, -hgt + 6, 9]]) { ctx.beginPath(); ctx.ellipse(x + dx * s, y0 + dy, rr * s, rr * 0.25 * s, 0, 0, TAU); ctx.fill(); }
    };
    pine(18, 224, 150, 1.25); pine(238, 224, 170, 1.3); pine(60, 200, 60, 0.6); pine(214, 196, 52, 0.55);
    ctx.fillStyle = css(PAL.snow); ctx.fillRect(0, 210, w, 14);
    ctx.fillStyle = css(PAL.ice); ctx.globalAlpha = 0.3;
    for (const [x, y] of [[0, h], [w, h]]) { ctx.beginPath(); ctx.arc(x, y, 40, 0, TAU); ctx.fill(); }
    ctx.globalAlpha = 1;
  }, 1.1);
}
/** striped homespun rag rug (половик) */
function rugMat() {
  return texMat('ragRug', 256, 128, (ctx, w, h) => {
    const cols = [PAL.feltOrnament, PAL.felt, PAL.giftTeal, PAL.felt, PAL.ornament, PAL.felt, PAL.chapan, PAL.felt];
    const r = rng(23);
    let x = 0, i = 0;
    while (x < w) { const sw = 10 + r() * 18; ctx.fillStyle = css(cols[i++ % cols.length]); ctx.fillRect(x, 0, sw + 1, h); x += sw; }
    ctx.fillStyle = css(PAL.woodDark);
    for (let k = 0; k < 600; k++) { ctx.globalAlpha = 0.08; ctx.fillRect(r() * w, r() * h, 3, 1); }
    ctx.globalAlpha = 1;
  });
}

// ---------------------------------------------------------------------------
// The old CRT in the Karaganda flat: night sky, snow, a fir, the greeting.
// One material for the game; the text is redrawn when the language changes.
// ---------------------------------------------------------------------------
let TV = null;
function tvScreen() {
  if (TV) return TV;
  const canvas = document.createElement('canvas');
  canvas.width = 320; canvas.height = 240;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  material.color.setScalar(1.25);
  let text = '';
  const draw = () => {
    const w = 320, h = 240;
    ctx.fillStyle = css(PAL.pole); ctx.fillRect(0, 0, w, h);
    ctx.save();
    roundRect(ctx, 6, 6, w - 12, h - 12, 34); ctx.clip();
    const gr = ctx.createRadialGradient(w / 2, h * 0.45, 10, w / 2, h / 2, w * 0.65);
    gr.addColorStop(0, css(PAL.skyMid)); gr.addColorStop(1, css(PAL.tvScreen));
    ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
    snowfall(ctx, w, h, 50, 31);
    // a little fir with lights in the corner
    ctx.fillStyle = css(PAL.spruce);
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(276, 120 + k * 26); ctx.lineTo(300, 160 + k * 26); ctx.lineTo(252, 160 + k * 26); ctx.closePath(); ctx.fill(); }
    for (let k = 0; k < 8; k++) { ctx.fillStyle = css(GARLAND[k % 4]); ctx.beginPath(); ctx.arc(262 + ((k * 37) % 30), 140 + ((k * 23) % 70), 3, 0, TAU); ctx.fill(); }
    ctx.fillStyle = css(PAL.garlandA); ctx.beginPath(); ctx.arc(276, 116, 5, 0, TAU); ctx.fill();
    // the greeting
    const lines = text.split('\n');
    let size = 46;
    const font = (s) => `800 ${s}px ${FONT}`;
    ctx.font = font(size);
    while (size > 14 && Math.max(...lines.map((l) => ctx.measureText(l).width)) > 236) { size -= 2; ctx.font = font(size); }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = css(PAL.garlandB); ctx.shadowBlur = 14;
    ctx.fillStyle = css(PAL.uiWarm);
    const lh = size * 1.1, y0 = 96 - ((lines.length - 1) * lh) / 2;
    lines.forEach((l, i) => ctx.fillText(l, 136, y0 + i * lh));
    ctx.shadowBlur = 8; ctx.shadowColor = css(PAL.garlandC);
    ctx.font = font(30); ctx.fillStyle = css(PAL.garlandC);
    ctx.fillText('2027', 136, 186);
    ctx.shadowBlur = 0;
    // scanlines and a soft vignette: it is an old set
    ctx.fillStyle = css(PAL.uiNight); ctx.globalAlpha = 0.16;
    for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
    ctx.globalAlpha = 1;
    const vg = ctx.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, w * 0.62);
    vg.addColorStop(0, rgba(PAL.uiNight, 0)); vg.addColorStop(1, rgba(PAL.uiNight, 0.65));
    ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
    ctx.restore();
    tex.needsUpdate = true;
  };
  TV = {
    material,
    setText(s) {
      if (s === text) return;
      text = s;
      draw();
      // canvas text needs the web font: redraw once it is surely loaded
      if (document.fonts && document.fonts.load) document.fonts.load('800 40px "Nunito Variable"').then(draw, () => {});
    },
  };
  return TV;
}

// ===========================================================================
// KARAGANDA FLAT: a Soviet-era flat at New Year. Wall carpet over the sofa,
// a sideboard with crystal, a little tree with tinsel, Olivier and tangerines,
// the old TV with a greeting, a window onto the snowy blocks across the yard.
// ===========================================================================
function smallTreeInto(g, tx, tz, { h = 1.55, star = PAL.garlandA, tinsel = true } = {}) {
  add(g, cyl(0.17, 0.2, 0.28, 8), mat(PAL.fur), [tx, 0.14, tz]);
  const tiers = [[0.55, 0.5, 0.62], [0.92, 0.41, 0.56], [1.25, 0.31, 0.5], [1.52, 0.19, 0.42]];
  tiers.forEach(([y, r, hh], i) => add(g, cone(r, hh, 9), mat(i % 2 ? PAL.spruce : PAL.spruceDark), [tx, y * (h / 1.55), tz], [0, i * 0.7, 0]));
  const env = (y) => Math.max(0.05, 0.5 * (1 - (y - 0.3) / (h - 0.2)));
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const f = i / 40, y = 0.36 + f * (h - 0.5), a = f * TAU * 3.2;
    pts.push(new THREE.Vector3(tx + Math.cos(a) * (env(y) + 0.03), y, tz + Math.sin(a) * (env(y) + 0.03)));
  }
  if (tinsel) {
    // silver tinsel: a fuzzy spiral of tiny glints
    const tin = mat(PAL.silver, { roughness: 0.15, metalness: 0.8 });
    for (let i = 0; i < 70; i++) {
      const f = i / 70, y = 0.42 + f * (h - 0.6), a = f * TAU * 2.6 + 1.3;
      add(g, octa(0.035), i % 7 === 0 ? glow(PAL.silver, 1.4) : tin, [tx + Math.cos(a) * (env(y) + 0.04), y, tz + Math.sin(a) * (env(y) + 0.04)], [i, i * 0.7, 0]);
    }
  }
  lightsInto(g, pts, { sag: 0, spacing: 0.17, bulb: 0.032, cable: 0.005, intensity: 2.3 });
  for (let i = 0; i < 10; i++) {
    const a = i * 2.3, y = 0.4 + (i % 4) * (h - 0.6) / 4, r = env(y) + 0.02;
    add(g, sph(0.045, 7, 5), mat(GARLAND[i % 4], { roughness: 0.25, metalness: 0.3 }), [tx + Math.cos(a) * r, y - 0.05, tz + Math.sin(a) * r]);
  }
  add(g, starGeo(0.12, 0.05, 0.035), glow(star, 2.6), [tx, h + 0.1, tz]);
}

function flatRoom() {
  const group = new THREE.Group();
  group.name = 'Interior_flat';
  const W = 7, D = 5.6, zBack = -3.0, H = 2.8, zc = zBack + D / 2;
  const tv = tvScreen();
  const stat = baked('room_flat', 'RoomStatic', () => {
    const g = new THREE.Group();
    const wd = mat(PAL.woodDark), wood = mat(PAL.wood), white = mat(PAL.fur), paper = mat(PAL.wallpaper);
    const crystal = mat(PAL.silver, { roughness: 0.06, metalness: 0.65 });
    const glass = mat(PAL.ice, { transparent: true, opacity: 0.16, roughness: 0.05, depthWrite: false });
    // parquet floor, cream wallpaper, a white ceiling with a cornice
    add(g, box(W + 0.4, 0.2, D), wd, [0, -0.1, zc]);
    add(g, plane(W, D), parquetMat(W, D), [0, 0.004, zc], [-HALF_PI, 0, 0]);
    add(g, box(W + 0.4, H, 0.2), paper, [0, H / 2, zBack - 0.1]);
    add(g, plane(W, H), wallpaperMat('Back', W, H), [0, H / 2, zBack + 0.002]);
    for (const s of [-1, 1]) {
      add(g, box(0.2, H, D), paper, [s * (W / 2 + 0.1), H / 2, zc]);
      add(g, plane(D, H), wallpaperMat('Side', D, H), [s * (W / 2 - 0.002), H / 2, zc], [0, -s * HALF_PI, 0]);
      add(g, box(0.34, H + 0.12, 0.16), white, [s * (W / 2 + 0.1), H / 2, zBack + D + 0.02]);
      add(g, box(0.04, 0.1, D), wd, [s * (W / 2 - 0.02), 0.05, zc]);
      add(g, box(0.1, 0.1, D), mat(PAL.felt), [s * (W / 2 - 0.05), H - 0.05, zc]);
    }
    add(g, box(W + 0.6, 0.12, D + 0.1), white, [0, H + 0.06, zc]);
    add(g, box(W, 0.1, 0.1), mat(PAL.felt), [0, H - 0.05, zBack + 0.05]);
    add(g, box(W, 0.1, 0.04), wd, [0, 0.05, zBack + 0.02]);

    // window: a white double frame with a fortochka, frost and paper snowflakes, radiator, gold drapes
    const wx = -1.95, wy = 1.55, ww = 1.15, wh = 1.4;
    add(g, plane(ww, wh), flatViewMat(), [wx, wy, zBack + 0.012]);
    const fr = (w, h, x, y) => add(g, box(w, h, 0.07), white, [wx + x, wy + y, zBack + 0.05]);
    fr(ww + 0.14, 0.09, 0, wh / 2); fr(ww + 0.14, 0.09, 0, -wh / 2); fr(0.09, wh + 0.1, -ww / 2, 0); fr(0.09, wh + 0.1, ww / 2, 0);
    fr(0.06, wh, 0, 0); fr(ww, 0.06, 0, wh * 0.2); fr(0.05, wh * 0.3, -ww / 4, wh * 0.35);
    add(g, box(ww + 0.34, 0.05, 0.3), white, [wx, wy - wh / 2 - 0.07, zBack + 0.15]);
    for (let i = 0; i < 9; i++) add(g, box(0.07, 0.46, 0.1), mat(PAL.silver), [wx - 0.42 + i * 0.105, 0.44, zBack + 0.1]);
    add(g, box(0.98, 0.04, 0.05), mat(PAL.silver), [wx, 0.2, zBack + 0.1]);
    add(g, box(ww + 1.2, 0.05, 0.05), wd, [wx, 2.55, zBack + 0.17]);
    const drape = mat(PAL.ornament);
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) add(g, box(0.13, 2.05, 0.05), drape, [wx + s * (ww / 2 + 0.1 + k * 0.11), 1.5, zBack + 0.19 + (k % 2) * 0.03]);
    // the little tree by the window: tinsel, glass balls, lights and a red star on top
    smallTreeInto(g, -2.72, -2.45);
    for (const [x, z, c, sc] of [[-2.35, -2.1, 'red', 0.42], [-3.0, -2.05, 'teal', 0.36], [-2.55, -1.95, 'gold', 0.3]]) {
      const gift = buildGift(c); gift.position.set(x, 0, z); gift.rotation.y = x * 3; gift.scale.setScalar(sc); g.add(gift);
    }
    // the wall carpet over the sofa (the star of every Soviet living room)
    add(g, plane(2.5, 1.55), wallCarpetMat(), [0.3, 1.8, zBack + 0.016]);
    const sz0 = -2.58, sw = 2.2, sofa = mat(PAL.sofa);
    add(g, box(sw, 0.3, 0.72), sofa, [0.3, 0.27, sz0]);
    add(g, box(sw - 0.1, 0.12, 0.66), sofa, [0.3, 0.47, sz0 + 0.02]);
    add(g, box(sw, 0.55, 0.18), sofa, [0.3, 0.72, zBack + 0.13]);
    for (const s of [-1, 1]) {
      add(g, box(0.12, 0.6, 0.78), wd, [0.3 + s * (sw / 2 + 0.06), 0.3, sz0]);
      add(g, box(0.36, 0.36, 0.11), mat(s < 0 ? PAL.carpetRed : PAL.ornament), [0.3 + s * 0.72, 0.7, sz0 - 0.16], [-0.3, s * 0.15, 0]);
    }
    // floor lamp with a fabric shade
    const lx = -1.0, lz = -2.6;
    add(g, cyl(0.16, 0.18, 0.04, 10), wd, [lx, 0.02, lz]);
    add(g, cyl(0.015, 0.015, 1.36, 5), mat(PAL.ornament), [lx, 0.7, lz]);
    add(g, cyl(0.13, 0.23, 0.3, 10, true), glow(PAL.windowGlow, 0.55), [lx, 1.52, lz]);
    add(g, sph(0.05, 6, 4), glow(PAL.lantern, 2.4), [lx, 1.45, lz]);

    // sideboard (сервант) on the right wall: glass doors, mirror back, crystal and a tea set
    const sv = grp(g, W / 2 - 0.23, 0, -2.15);
    sv.rotation.y = -HALF_PI;
    const SW = 1.5, SD = 0.44, SH = 2.0, gy0 = 0.9;
    add(sv, box(SW, 0.86, SD), wd, [0, 0.43, 0]);
    for (const x of [-0.5, 0, 0.5]) {
      add(sv, box(0.45, 0.66, 0.02), wood, [x, 0.47, SD / 2 + 0.006]);
      add(sv, sph(0.022, 6, 4), mat(PAL.ornament), [x + 0.17, 0.55, SD / 2 + 0.03]);
    }
    add(sv, box(SW + 0.04, 0.04, SD + 0.04), wood, [0, gy0 - 0.02, 0]);
    add(sv, box(SW + 0.04, 0.06, SD + 0.04), wd, [0, SH, 0]);
    for (const sx of [-1, 1]) add(sv, box(0.05, SH - gy0, SD), wd, [sx * (SW / 2 - 0.025), (SH + gy0) / 2, 0]);
    add(sv, box(SW - 0.1, SH - gy0 - 0.04, 0.02), mat(PAL.ice, { roughness: 0.08, metalness: 0.9 }), [0, (SH + gy0) / 2, -SD / 2 + 0.02]);
    for (const y of [1.25, 1.6]) add(sv, box(SW - 0.1, 0.015, SD - 0.06), glass, [0, y, 0]);
    const shelfY = [gy0, 1.255, 1.605];
    shelfY.forEach((y0, si) => {
      for (let k = 0; k < 6; k++) {
        const x = -0.6 + k * 0.24, kind = (k + si) % 3;
        if (kind === 0) { // wine glass
          add(sv, cyl(0.035, 0.035, 0.008, 8), crystal, [x, y0 + 0.006, 0.02]);
          add(sv, cyl(0.007, 0.007, 0.1, 5), crystal, [x, y0 + 0.06, 0.02]);
          add(sv, cone(0.045, 0.1, 8), crystal, [x, y0 + 0.16, 0.02], [Math.PI, 0, 0]);
        } else if (kind === 1) { // cut-glass tumbler / vase
          add(sv, cyl(0.045, 0.035, si === 2 ? 0.24 : 0.11, 8), crystal, [x, y0 + (si === 2 ? 0.12 : 0.055), 0]);
        } else { // tea cup with a blue rim on a saucer
          add(sv, cyl(0.06, 0.06, 0.01, 10), white, [x, y0 + 0.006, 0.02]);
          add(sv, cyl(0.045, 0.032, 0.06, 10), white, [x, y0 + 0.04, 0.02]);
          add(sv, cyl(0.046, 0.046, 0.012, 10, true), mat(PAL.chapan), [x, y0 + 0.065, 0.02]);
        }
        if ((k + si) % 2 === 0) add(sv, octa(0.012), glow(PAL.silver, 2.2), [x + 0.02, y0 + 0.14, 0.06]);
      }
    });
    for (const x of [-SW / 4, SW / 4]) {
      add(sv, box(SW / 2 - 0.05, SH - gy0 - 0.06, 0.012), glass, [x, (SH + gy0) / 2, SD / 2]);
      for (const dx of [-1, 1]) add(sv, box(0.03, SH - gy0 - 0.06, 0.02), wd, [x + dx * (SW / 4 - 0.035), (SH + gy0) / 2, SD / 2 + 0.006]);
      for (const dy of [-1, 1]) add(sv, box(SW / 2 - 0.04, 0.03, 0.02), wd, [x, (SH + gy0) / 2 + dy * ((SH - gy0) / 2 - 0.045), SD / 2 + 0.006]);
    }
    add(sv, cyl(0.07, 0.05, 0.3, 8), crystal, [-0.4, SH + 0.18, 0]);
    add(sv, cyl(0.05, 0.05, 0.12, 8), mat(PAL.giftRed), [0.35, SH + 0.09, 0]);
    // wall clock above it, a few minutes to midnight
    const ck = grp(g, W / 2 - 0.03, 2.38, -2.15);
    ck.rotation.y = -HALF_PI;
    add(ck, cyl(0.17, 0.17, 0.03, 16), white, [0, 0, 0], [HALF_PI, 0, 0]);
    add(ck, torus(0.17, 0.022, 4, 16), mat(PAL.ornament), [0, 0, 0.01]);
    for (let k = 0; k < 12; k++) { const a = (k * TAU) / 12; add(ck, box(0.012, k % 3 ? 0.02 : 0.04, 0.01), wd, [Math.sin(a) * 0.14, Math.cos(a) * 0.14, 0.02], [0, 0, -a]); }
    const hand = (len, a, wdt) => add(ck, box(wdt, len, 0.01), wd, [Math.sin(a) * len / 2, Math.cos(a) * len / 2, 0.028], [0, 0, -a]);
    hand(0.09, -0.04, 0.018); hand(0.13, -0.52, 0.012);

    // the old TV on its stand, turned to the room, rabbit-ear aerial, a lace doily
    const tvg = grp(g, 2.95, 0, -0.5);
    tvg.rotation.y = -0.65;
    add(tvg, box(0.8, 0.52, 0.48), wd, [0, 0.26, 0]);
    add(tvg, box(0.36, 0.3, 0.02), wood, [-0.18, 0.28, 0.245]);
    add(tvg, box(0.36, 0.3, 0.02), wood, [0.2, 0.28, 0.245]);
    add(tvg, cyl(0.24, 0.24, 0.006, 14), white, [0, 0.525, 0]);
    add(tvg, box(0.74, 0.56, 0.5), wood, [0, 0.81, -0.02]);
    add(tvg, box(0.6, 0.46, 0.02), mat(PAL.pole), [-0.05, 0.81, 0.235]);
    add(tvg, plane(0.54, 0.405), tv.material, [-0.05, 0.81, 0.247]);
    for (const y of [0.92, 0.82]) add(tvg, cyl(0.026, 0.026, 0.03, 8), mat(PAL.silver), [0.31, y, 0.24], [HALF_PI, 0, 0]);
    add(tvg, box(0.1, 0.12, 0.012), mat(PAL.pole), [0.31, 0.68, 0.236]);
    for (const s of [-1, 1]) add(tvg, cyl(0.006, 0.006, 0.55, 4), mat(PAL.silver), [s * 0.13, 1.33, -0.06], [0, 0, -s * 0.45]);
    add(tvg, sph(0.04, 6, 4), mat(PAL.pole), [0, 1.1, -0.06]);

    // the festive table: white cloth, Olivier in a crystal bowl, tangerines, baursaks, champagne
    const tX = -0.35, tZ = -0.45, tY = 0.75;
    for (const [x, z] of [[-0.66, -0.36], [0.66, -0.36], [-0.66, 0.36], [0.66, 0.36]]) add(g, box(0.06, tY - 0.04, 0.06), wd, [tX + x, (tY - 0.04) / 2, tZ + z]);
    add(g, box(1.5, 0.04, 0.88), wd, [tX, tY - 0.02, tZ]);
    const cloth = mat(PAL.felt);
    add(g, box(1.62, 0.012, 1.0), cloth, [tX, tY + 0.006, tZ]);
    for (const s of [-1, 1]) {
      add(g, box(1.62, 0.22, 0.012), cloth, [tX, tY - 0.1, tZ + s * 0.5]);
      add(g, box(0.012, 0.22, 1.0), cloth, [tX + s * 0.81, tY - 0.1, tZ]);
      add(g, box(1.63, 0.025, 0.014), mat(PAL.carpetRed), [tX, tY - 0.17, tZ + s * 0.501]);
    }
    const oX = tX - 0.02, oZ = tZ - 0.08;
    add(g, cyl(0.2, 0.11, 0.1, 12), crystal, [oX, tY + 0.06, oZ]);
    add(g, hemi(0.18, 10, 4), mat(PAL.olivier), [oX, tY + 0.1, oZ], null, [1, 0.55, 1]);
    const rr = rng(2027);
    for (let i = 0; i < 12; i++) {
      const a = rr() * TAU, d = rr() * 0.14, y = tY + 0.1 + Math.sqrt(Math.max(0, 0.0324 - d * d)) * 0.55;
      add(g, i % 2 ? sph(0.016, 5, 4) : box(0.024, 0.024, 0.024), mat(i % 2 ? PAL.giftGreen : PAL.tangerine), [oX + Math.cos(a) * d, y, oZ + Math.sin(a) * d]);
    }
    add(g, cone(0.03, 0.08, 4), mat(PAL.tangerineLeaf), [oX, tY + 0.22, oZ], [0.4, 0, 0.3]);
    const mX = tX + 0.48, mZ = tZ + 0.1;
    add(g, cyl(0.17, 0.14, 0.02, 12), white, [mX, tY + 0.012, mZ]);
    for (const [x, z, y] of [[0, 0, 0], [0.08, 0.05, 0], [-0.07, 0.06, 0], [0.05, -0.08, 0], [-0.06, -0.06, 0], [0.01, 0.01, 0.08]]) {
      add(g, sph(0.055, 8, 6), mat(PAL.tangerine), [mX + x, tY + 0.07 + y, mZ + z], null, [1, 0.86, 1]);
    }
    add(g, cone(0.025, 0.06, 4), mat(PAL.tangerineLeaf), [mX + 0.03, tY + 0.19, mZ], [0, 0, 1.0]);
    // baursaks on a plate
    const pX = tX - 0.5, pZ = tZ + 0.17;
    add(g, cyl(0.16, 0.12, 0.02, 12), white, [pX, tY + 0.012, pZ]);
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4, d = i === 0 ? 0 : 0.06 + (i % 3) * 0.03;
      add(g, dode(0.045), mat(i % 3 ? PAL.woodLight : PAL.ornament), [pX + Math.cos(a) * d, tY + 0.06 + (i === 0 ? 0.04 : 0), pZ + Math.sin(a) * d], [i, i * 0.5, 0], [1, 0.85, 1]);
    }
    const bX = tX + 0.2, bZ = tZ - 0.28;
    add(g, cyl(0.045, 0.047, 0.24, 10), mat(PAL.champagne, { roughness: 0.15, metalness: 0.2 }), [bX, tY + 0.12, bZ]);
    add(g, cyl(0.016, 0.045, 0.08, 10), mat(PAL.champagne, { roughness: 0.15, metalness: 0.2 }), [bX, tY + 0.28, bZ]);
    add(g, cyl(0.018, 0.018, 0.08, 8), mat(PAL.ornament, { roughness: 0.3, metalness: 0.7 }), [bX, tY + 0.36, bZ]);
    add(g, cyl(0.046, 0.046, 0.07, 10, true), mat(PAL.felt), [bX, tY + 0.1, bZ]);
    for (const [x, z] of [[0.36, -0.1], [-0.15, -0.3]]) {
      add(g, cyl(0.035, 0.035, 0.008, 8), crystal, [tX + x, tY + 0.016, tZ + z]);
      add(g, cyl(0.006, 0.006, 0.1, 5), crystal, [tX + x, tY + 0.07, tZ + z]);
      add(g, cyl(0.03, 0.022, 0.12, 8), crystal, [tX + x, tY + 0.18, tZ + z]);
    }
    // a chair at the end of the table
    const chx = tX - 1.05;
    add(g, box(0.42, 0.04, 0.42), wood, [chx, 0.45, tZ]);
    for (const [x, z] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) add(g, box(0.04, 0.45, 0.04), wd, [chx + x, 0.225, tZ + z]);
    add(g, box(0.04, 0.5, 0.42), wood, [chx - 0.2, 0.72, tZ]);
    // crystal chandelier over the table
    const cX = tX, cZ = tZ, brass = mat(PAL.ornament, { roughness: 0.3, metalness: 0.7 });
    add(g, cyl(0.012, 0.012, 0.32, 4), brass, [cX, H - 0.16, cZ]);
    add(g, cyl(0.07, 0.04, 0.12, 8), brass, [cX, H - 0.36, cZ]);
    add(g, octa(0.06), glow(PAL.silver, 1.6), [cX, H - 0.48, cZ], null, [1, 1.6, 1]);
    for (let k = 0; k < 5; k++) {
      const a = (k * TAU) / 5, ax = cX + Math.cos(a) * 0.3, az = cZ + Math.sin(a) * 0.3;
      between(g, cyl(0.012, 0.012, 1, 4), brass, new THREE.Vector3(cX, H - 0.38, cZ), new THREE.Vector3(ax, H - 0.44, az));
      add(g, cyl(0.04, 0.025, 0.05, 8), brass, [ax, H - 0.44, az]);
      add(g, sph(0.05, 7, 5), glow(PAL.windowGlow, 2.0), [ax, H - 0.38, az]);
      add(g, octa(0.022), glow(PAL.silver, 1.5), [ax, H - 0.53, az], null, [1, 1.8, 1]);
    }
    // garland along the cornice
    lightsInto(g, [
      new THREE.Vector3(-3.3, H - 0.14, zBack + 0.1), new THREE.Vector3(-1.95, H - 0.14, zBack + 0.1),
      new THREE.Vector3(-0.8, H - 0.14, zBack + 0.1), new THREE.Vector3(0.3, H - 0.14, zBack + 0.1),
      new THREE.Vector3(1.6, H - 0.14, zBack + 0.1), new THREE.Vector3(3.3, H - 0.14, zBack + 0.1),
      new THREE.Vector3(3.4, H - 0.14, -1.6), new THREE.Vector3(3.4, H - 0.14, -0.2),
    ], { sag: 0.07, spacing: 0.28, bulb: 0.045 });
    return g;
  });
  group.add(stat);
  const lamp = new THREE.PointLight(PAL.lantern, 2.6, 6, 1.4);
  lamp.position.set(-0.9, 1.35, -2.1);
  const chand = new THREE.PointLight(PAL.windowGlow, 7, 10, 1.2); // Interior tames ceiling lights to 30 %
  chand.position.set(-0.35, H - 0.5, -0.45);
  group.add(lamp, chand);
  function update(dt = 0, { t = 0 } = {}) {
    tv.material.color.setScalar(1.22 + 0.05 * Math.sin(t * 11) + 0.03 * Math.sin(t * 29 + 1));
  }
  update(0, {});
  return {
    group, update,
    setText: (s) => tv.setText(s),
    anchors: {
      npc: new THREE.Vector3(0, 0, -1.65),
      guest: new THREE.Vector3(1.35, 0, 0.35),
      camera: new THREE.Vector3(0, 1.9, 5.6),
      lookAt: new THREE.Vector3(0, 1.15, -0.9),
    },
  };
}

// ===========================================================================
// BURABAY LOG CABIN ROOM: round-log walls, a whitewashed stove with a fire,
// pine branches over the window, the frozen lake and pines outside.
// ===========================================================================
function pineSprigInto(g, x, y, z, ry, len = 0.34) {
  const s = grp(g, x, y, z);
  s.rotation.set(0, 0, ry);
  add(s, cyl(0.008, 0.012, len, 4), mat(PAL.trunk), [0, len / 2, 0]);
  for (let k = 0; k < 4; k++) {
    const yy = len * (0.25 + k * 0.22);
    for (const sd of [-1, 1]) add(s, cone(0.035, 0.16 - k * 0.025, 4), mat(k % 2 ? PAL.spruce : PAL.spruceDark), [sd * 0.05, yy, 0], [0, 0, -sd * 1.0]);
  }
  add(s, cone(0.04, 0.14, 4), mat(PAL.spruce), [0, len + 0.04, 0]);
  return s;
}

function logRoom() {
  const group = new THREE.Group();
  group.name = 'Interior_log';
  const W = 7, D = 5.6, zBack = -3.0, H = 3.05, zc = zBack + D / 2, R = 0.17;
  const fireAt = new THREE.Vector3(-2.45, 0.36, -2.1); // inside the stove opening
  const stat = baked('room_log', 'RoomStatic', () => {
    const g = new THREE.Group();
    const logA = mat(PAL.logDark), logB = mat(PAL.woodDark), moss = mat(PAL.moss), endM = mat(PAL.logEnd);
    const wood = mat(PAL.wood), wl = mat(PAL.woodLight), lime = mat(PAL.whitewash), linen = mat(PAL.felt);
    // wide floor planks
    add(g, box(W + 0.4, 0.2, D), wood, [0, -0.1, zc]);
    for (let i = 0; i < 12; i++) add(g, box(0.025, 0.012, D), logB, [-W / 2 + 0.3 + i * 0.58, 0.006, zc]);
    add(g, plane(2.7, 1.7), rugMat(), [-0.35, 0.014, -0.5], [-HALF_PI, 0, 0]);
    // round-log walls with moss in the joints; cut log ends show at the open side
    const rows = Math.ceil(H / (2 * R * 0.94));
    const logX = cyl(R, R, W + 0.5, 10), logZ = cyl(R, R, D + 0.2, 10), cap = cyl(R * 0.9, R * 0.9, 0.03, 10);
    for (let i = 0; i < rows; i++) {
      const y = R + i * 2 * R * 0.94;
      add(g, logX, i % 2 ? logB : logA, [0, y, zBack - R * 0.2], [0, 0, HALF_PI]);
      add(g, box(W, 0.035, 0.05), moss, [0, y + R * 0.9, zBack + R * 0.68]);
      for (const s of [-1, 1]) {
        add(g, logZ, i % 2 ? logA : logB, [s * (W / 2 + R * 0.2), y + R * 0.47, zc + 0.1], [HALF_PI, 0, 0]);
        add(g, box(0.05, 0.035, D), moss, [s * (W / 2 - R * 0.68), y + R * 1.37, zc]);
        add(g, cap, endM, [s * (W / 2 + R * 0.2), y + R * 0.47, zc + 0.1 + (D + 0.2) / 2], [HALF_PI, 0, 0]);
      }
    }
    // plank ceiling on three round beams
    add(g, box(W + 0.6, 0.1, D + 0.2), logB, [0, H + 0.05, zc]);
    for (const x of [-2.3, 0, 2.3]) add(g, cyl(0.15, 0.15, D + 0.2, 9), logA, [x, H - 0.13, zc], [HALF_PI, 0, 0]);
    // the whitewashed stove with its firebox, a blue enamel kettle and felt boots drying on top
    const sx = -2.45, sz = -2.48, ox = 0.26, oy0 = 0.34, oy1 = 0.78, fz = sz + 0.525, bz = sz + 0.28;
    add(g, box(1.3, 1.5, 0.81), lime, [sx, 0.75, sz - 0.12]);
    // front slab around the fire opening
    add(g, box(0.65 - ox, 1.5, 0.245), lime, [sx - (0.65 + ox) / 2, 0.75, (fz + bz) / 2]);
    add(g, box(0.65 - ox, 1.5, 0.245), lime, [sx + (0.65 + ox) / 2, 0.75, (fz + bz) / 2]);
    add(g, box(2 * ox, oy0, 0.245), lime, [sx, oy0 / 2, (fz + bz) / 2]);
    add(g, box(2 * ox, 1.5 - oy1, 0.245), lime, [sx, (1.5 + oy1) / 2, (fz + bz) / 2]);
    add(g, box(2 * ox, oy1 - oy0, 0.02), mat(PAL.pole), [sx, (oy0 + oy1) / 2, bz + 0.02]);
    add(g, box(1.42, 0.08, 1.14), lime, [sx, 1.54, sz]);
    add(g, box(1.36, 0.1, 1.1), lime, [sx, 0.05, sz]);
    add(g, box(0.62, H - 1.55, 0.6), lime, [sx - 0.15, 1.55 + (H - 1.55) / 2, sz - 0.2]);
    const joint = mat(PAL.wallpaperInk);
    for (const y of [0.26, 0.94, 1.26]) add(g, box(1.31, 0.012, 0.012), joint, [sx, y, fz + 0.005]);
    for (const s of [-1, 1]) add(g, box(0.34, 0.012, 0.012), joint, [sx + s * 0.47, 0.6, fz + 0.005]);
    for (const [x, y] of [[-0.42, 0.43], [0.42, 0.43], [-0.45, 1.1], [0.15, 1.1], [-0.2, 1.42], [0.4, 1.42]]) add(g, box(0.012, 0.3, 0.012), joint, [sx + x, y, fz + 0.005]);
    add(g, box(0.62, 0.06, 0.05), mat(PAL.pole), [fireAt.x, oy1 + 0.03, fz + 0.01]);
    add(g, box(0.62, 0.04, 0.05), mat(PAL.pole), [fireAt.x, oy0 - 0.02, fz + 0.01]);
    const dr = grp(g, fireAt.x + 0.27, 0.56, fz + 0.02);
    dr.rotation.y = -1.0;
    add(dr, box(0.26, 0.42, 0.025), mat(PAL.pole), [0.13, 0, 0]);
    add(g, box(0.62, 0.03, 0.46), mat(PAL.pole), [sx + 0.2, 1.595, sz + 0.15]);
    teapotInto(g, sx + 0.2, 1.61, sz + 0.15, PAL.chapan);
    for (const dz of [-0.15, 0.08]) {
      add(g, cyl(0.06, 0.065, 0.32, 8), mat(PAL.rockDark), [sx - 0.45, 1.74, sz + dz]);
      add(g, box(0.12, 0.09, 0.22), mat(PAL.rockDark), [sx - 0.45, 1.62, sz + dz + 0.06]);
    }
    for (let i = 0; i < 6; i++) {
      const fx = -3.15 + (i % 3) * 0.16, fy = 0.08 + Math.floor(i / 3) * 0.15;
      add(g, cyl(0.075, 0.075, 0.55, 7), mat(PAL.trunk), [fx + (i > 2 ? 0.08 : 0), fy, -1.75], [HALF_PI, 0, 0]);
      add(g, cyl(0.068, 0.068, 0.01, 7), endM, [fx + (i > 2 ? 0.08 : 0), fy, -1.47], [HALF_PI, 0, 0]);
    }
    // window onto the pines and the frozen lake; linen curtains with red embroidery, pine sprigs on the sill
    const wx = -0.95, wy = 1.6, ww = 1.45, wh = 1.22, wz = zBack + R + 0.02;
    add(g, plane(ww, wh), logViewMat(), [wx, wy, wz]);
    const fr = (w, h, x, y) => add(g, box(w, h, 0.08), wl, [wx + x, wy + y, wz + 0.04]);
    fr(ww + 0.16, 0.1, 0, wh / 2); fr(ww + 0.16, 0.1, 0, -wh / 2); fr(0.1, wh + 0.1, -ww / 2, 0); fr(0.1, wh + 0.1, ww / 2, 0);
    fr(0.06, wh, 0, 0); fr(ww, 0.06, 0, 0.12);
    add(g, box(ww + 0.4, 0.06, 0.26), wl, [wx, wy - wh / 2 - 0.08, wz + 0.1]);
    add(g, cyl(0.02, 0.02, ww + 1.1, 5), logB, [wx, wy + wh / 2 + 0.2, wz + 0.12], [0, 0, HALF_PI]);
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
      const cx = wx + s * (ww / 2 + 0.06 + k * 0.09), cz = wz + 0.15 + (k % 2) * 0.025;
      add(g, box(0.1, 1.3, 0.035), linen, [cx, wy - 0.05, cz]);
      for (const y of [-0.62, -0.52]) add(g, box(0.1, 0.03, 0.04), mat(PAL.feltOrnament), [cx, wy + y, cz]);
    }
    add(g, cyl(0.035, 0.035, 0.14, 8), mat(PAL.fur), [wx + 0.35, wy - wh / 2 - 0.0, wz + 0.12]);
    add(g, octa(0.03), glow(PAL.lantern, 2.6), [wx + 0.35, wy - wh / 2 + 0.1, wz + 0.12], null, [1, 1.6, 1]);
    for (const a of [1.3, 1.7]) pineSprigInto(g, wx - 0.35, wy - wh / 2 - 0.04, wz + 0.12, a, 0.3);
    add(g, ico(0.03, 0), mat(PAL.woodDark), [wx - 0.2, wy - wh / 2 - 0.02, wz + 0.16], null, [1, 1.4, 1]);
    // a swag of pine branches with cones, baubles and a red bow over the window
    const sw0 = wx - 1.05, sw1 = wx + 1.05, swY = wy + wh / 2 + 0.38;
    for (let i = 0; i <= 12; i++) {
      const f = i / 12, x = sw0 + (sw1 - sw0) * f, y = swY - 0.28 * 4 * f * (1 - f);
      pineSprigInto(g, x, y, wz + 0.16, HALF_PI + (f - 0.5) * 0.9 + (i % 2 ? 0.5 : -0.4), 0.3);
      if (i % 3 === 1) add(g, sph(0.045, 7, 5), mat(i % 2 ? PAL.giftRed : PAL.giftGold, { roughness: 0.25, metalness: 0.3 }), [x, y - 0.12, wz + 0.22]);
      if (i % 4 === 2) add(g, ico(0.035, 0), logB, [x + 0.05, y - 0.08, wz + 0.2], null, [1, 1.5, 1]);
    }
    for (const s of [-1, 1]) add(g, octa(0.07), mat(PAL.giftRed), [wx + s * 0.07, swY - 0.32, wz + 0.24], null, [1.5, 1, 0.5]);
    lightsInto(g, [new THREE.Vector3(sw0, swY + 0.02, wz + 0.2), new THREE.Vector3(sw1, swY + 0.02, wz + 0.2)], { sag: 0.13, spacing: 0.2, bulb: 0.04, cable: 0.008 });
    // a plank table with an embroidered runner, tea, baursaks and a jug of pine branches
    const tX = -0.35, tZ = -0.45, tY = 0.76;
    for (const [x, z] of [[-0.62, -0.32], [0.62, -0.32], [-0.62, 0.32], [0.62, 0.32]]) add(g, box(0.09, tY - 0.06, 0.09), logB, [tX + x, (tY - 0.06) / 2, tZ + z]);
    add(g, box(1.55, 0.07, 0.86), wl, [tX, tY - 0.035, tZ]);
    for (let i = -1; i <= 1; i++) add(g, box(1.55, 0.072, 0.012), wood, [tX, tY - 0.035, tZ + i * 0.215]);
    add(g, box(0.44, 0.008, 0.98), linen, [tX + 0.05, tY + 0.004, tZ]);
    for (const s of [-1, 1]) add(g, box(0.44, 0.01, 0.06), mat(PAL.feltOrnament), [tX + 0.05, tY + 0.006, tZ + s * 0.42]);
    tableSpreadInto(g, tX + 0.05, tZ + 0.02, tY + 0.01);
    const jX = tX - 0.52, jZ = tZ - 0.16;
    add(g, cyl(0.07, 0.09, 0.22, 10), mat(PAL.roofRed), [jX, tY + 0.11, jZ]);
    add(g, cyl(0.05, 0.07, 0.06, 10), mat(PAL.roofRed), [jX, tY + 0.25, jZ]);
    for (const a of [-0.5, -0.15, 0.2, 0.55]) pineSprigInto(g, jX, tY + 0.26, jZ, a, 0.36);
    add(g, sph(0.04, 7, 5), mat(PAL.giftGold, { roughness: 0.25, metalness: 0.3 }), [jX - 0.12, tY + 0.48, jZ]);
    add(g, sph(0.04, 7, 5), mat(PAL.giftRed, { roughness: 0.25, metalness: 0.3 }), [jX + 0.14, tY + 0.52, jZ]);
    add(g, cyl(0.06, 0.06, 0.1, 10), mat(PAL.ornament), [tX - 0.2, tY + 0.05, tZ + 0.3]);
    add(g, cyl(0.065, 0.065, 0.02, 10), mat(PAL.feltOrnament), [tX - 0.2, tY + 0.11, tZ + 0.3]);
    // right wall: a bench with a sheepskin, a shelf of jars, old wooden skis, a lantern on a hook
    add(g, box(0.42, 0.06, 1.8), wl, [W / 2 - 0.33, 0.46, -2.0]);
    for (const z of [-2.75, -1.25]) add(g, box(0.36, 0.43, 0.08), logB, [W / 2 - 0.33, 0.215, z]);
    add(g, box(0.44, 0.07, 0.85), mat(PAL.fur), [W / 2 - 0.34, 0.52, -2.3]);
    add(g, box(0.26, 0.04, 1.3), wl, [W / 2 - 0.2, 1.62, -2.3]);
    [[PAL.ornament, -2.8], [PAL.giftRed, -2.55], [PAL.giftGreen, -2.3], [PAL.ornament, -2.05], [PAL.giftRed, -1.82]].forEach(([c, z], i) => {
      add(g, cyl(0.06, 0.06, 0.14 + (i % 2) * 0.04, 8), mat(c), [W / 2 - 0.2, 1.71 + (i % 2) * 0.02, z]);
      add(g, cyl(0.065, 0.065, 0.025, 8), mat(PAL.felt), [W / 2 - 0.2, 1.8 + (i % 2) * 0.04, z]);
    });
    for (const dz of [0, 0.12]) {
      const sk = grp(g, W / 2 - 0.12, 0, -0.95 + dz);
      sk.rotation.x = -0.12;
      add(sk, box(0.04, 1.85, 0.07), wl, [0, 0.95, 0]);
      add(sk, box(0.045, 0.16, 0.075), mat(PAL.giftRed), [0, 1.82, 0]);
    }
    add(g, cyl(0.012, 0.012, 1.3, 4), mat(PAL.pole), [W / 2 - 0.3, 0.65, -0.65], [0.1, 0, 0.12]);
    add(g, box(0.04, 0.12, 0.04), mat(PAL.pole), [W / 2 - 0.06, 1.95, -1.4]);
    add(g, cyl(0.07, 0.08, 0.04, 8), mat(PAL.pole), [W / 2 - 0.22, 1.86, -1.4]);
    add(g, cyl(0.06, 0.06, 0.16, 8), glow(PAL.lantern, 2.2), [W / 2 - 0.22, 1.76, -1.4]);
    add(g, cyl(0.075, 0.075, 0.03, 8), mat(PAL.pole), [W / 2 - 0.22, 1.66, -1.4]);
    // a little pine in a wooden bucket, decorated with lights and a straw star
    add(g, cyl(0.22, 0.17, 0.3, 10), wood, [2.7, 0.15, -0.95]);
    add(g, cyl(0.225, 0.225, 0.03, 10, true), mat(PAL.pole), [2.7, 0.22, -0.95]);
    smallTreeInto(g, 2.7, -0.95, { h: 1.45, star: PAL.giftGold, tinsel: false });
    // garland along the beams over the window side
    lightsInto(g, [new THREE.Vector3(-3.3, H - 0.32, zBack + 0.3), new THREE.Vector3(-2.3, H - 0.32, -1.6), new THREE.Vector3(0, H - 0.32, -1.6), new THREE.Vector3(2.3, H - 0.32, -1.6), new THREE.Vector3(3.3, H - 0.32, zBack + 0.3)], { sag: 0.12, spacing: 0.3, bulb: 0.045 });
    return g;
  });
  group.add(stat);
  // flickering fire in the stove
  const fire = grp(group, fireAt.x, fireAt.y, fireAt.z);
  const flames = [];
  for (const [x, r, h, c] of [[-0.12, 0.08, 0.26, PAL.fire], [0.11, 0.07, 0.22, PAL.fire], [0, 0.1, 0.32, PAL.fire], [-0.03, 0.05, 0.2, PAL.windowGlow], [0.06, 0.05, 0.17, PAL.windowGlow]]) {
    const f = add(fire, cone(r, h, 5), glow(c, c === PAL.fire ? 2.4 : 2.8), [x, h / 2, c === PAL.fire ? 0 : 0.04]);
    f.castShadow = false;
    flames.push(f);
  }
  const fireLight = new THREE.PointLight(PAL.fire, 4.5, 8, 1.3);
  fireLight.position.set(fireAt.x + 0.2, 0.7, fireAt.z + 1.0);
  const lantern = new THREE.PointLight(PAL.lantern, 6, 9, 1.2);
  lantern.position.set(W / 2 - 0.4, 1.6, -1.4);
  group.add(fireLight, lantern);
  function update(dt = 0, { t = 0 } = {}) {
    flames.forEach((f, i) => {
      const n = Math.sin(t * 13 + i * 1.7) * 0.5 + Math.sin(t * 23 + i * 3.1) * 0.3;
      f.scale.set(1 + n * 0.08, 1 + n * 0.22, 1 + n * 0.08);
      f.rotation.z = Math.sin(t * 9 + i) * 0.08;
    });
    fireLight.intensity = 4.5 * (0.85 + 0.15 * Math.sin(t * 17) + 0.08 * Math.sin(t * 29 + 1));
  }
  update(0, {});
  return {
    group, update,
    anchors: {
      npc: new THREE.Vector3(0, 0, -1.65),
      guest: new THREE.Vector3(1.35, 0, 0.35),
      camera: new THREE.Vector3(0, 1.9, 5.6),
      lookAt: new THREE.Vector3(0, 1.15, -0.9),
    },
  };
}

/** 'chalet' | 'yurt' | 'flat' (Karaganda) | 'log' (Burabay); room open toward +Z, at most 2 PointLights */
export function createInteriorRoom(kind = 'chalet') {
  if (kind === 'yurt') return yurtRoom();
  if (kind === 'flat') return flatRoom();
  if (kind === 'log') return logRoom();
  return chaletRoom();
}
