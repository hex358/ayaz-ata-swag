// Realistic people for Ayaz Ata on Shymbulak.
//
// Bodies, faces and clothes: Microsoft Rocketbox Avatar Library (MIT licence),
// https://github.com/microsoft/Microsoft-Rocketbox — rigged avatars with a 3ds Max
// Biped skeleton. The textures in public/models/<role>/ are the originals cut down
// to 1024 px; clothes were recoloured offline to palette colours (skin untouched).
//
// Everything else is built here: the costume pieces (Ayaz Ata's coat skirt, beard,
// hat, fur trims, the gift sack, scarves, hats, helmet lamp, skis and poles) are
// fitted to each avatar's own mesh, and every pose is procedural bone rotation in
// update() — no animation files.
//
// Conventions (same as models.js): Y up, metres, face -Z, origin at the feet.
// Inside, the pose maths runs in the FBX frame: centimetres, facing +Z, the avatar's
// left side is +X. A rotation `D` per bone is expressed in that frame relative to the
// rest pose, so "pitch forward" is +X rotation for every bone, whatever Biped's local
// axes are.
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PAL, glow } from './palette.js';
import { createPuppy } from './models.js';

const BASE = `${import.meta.env.BASE_URL}models/`;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const clamp01 = (v) => clamp(v, 0, 1);
const lerp = (a, b, t) => a + (b - a) * t;
const LR = ['L', 'R'];
const BK = {};
for (const sd of LR) { BK[sd] = {}; for (const n of ["Calf", "Clavicle", "Foot", "Forearm", "Hand", "Thigh", "Toe0", "UpperArm"]) BK[sd][n] = `${sd}_${n}`; }
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
}

// role -> texture sets and real height (top of the head / hair / helmet, metres)
const ROLES = {
  ayaz: { maps: ['body', 'head', 'opacity'], height: 1.72 },      // Male_Adult_03
  apa: { maps: ['body', 'head', 'opacity'], height: 1.63 },       // Female_Adult_06
  akshakar: { maps: ['body', 'head', 'opacity'], height: 1.68 },  // Female_Adult_11
  boy: { maps: ['body', 'head'], height: 1.34 },                  // Male_Child_01
  girl: { maps: ['body', 'head'], height: 1.31 },                 // Female_Child_01
  miner: { maps: ['body', 'head', 'helmet'], height: 1.83 },      // Construction_Male_02
  skier: { maps: ['body', 'head'], height: 1.80 },                // Male_Adult_17
};
const NPC_KINDS = ['apa', 'boy', 'miner', 'akshakar', 'girl', 'skier'];

// bones we pose, parents first
const KEYS = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
  'L_Clavicle', 'L_UpperArm', 'L_Forearm', 'L_Hand', 'R_Clavicle', 'R_UpperArm', 'R_Forearm', 'R_Hand',
  'L_Thigh', 'L_Calf', 'L_Foot', 'R_Thigh', 'R_Calf', 'R_Foot'];
const CHILD = { L_Thigh: 'L_Calf', L_Calf: 'L_Foot', R_Thigh: 'R_Calf', R_Calf: 'R_Foot', L_UpperArm: 'L_Forearm', L_Forearm: 'L_Hand', R_UpperArm: 'R_Forearm', R_Forearm: 'R_Hand', L_Hand: 'L_Finger2', R_Hand: 'R_Finger2', L_Foot: 'L_Toe0', R_Foot: 'R_Toe0' };

const TPL = {};
let loading = null;

/** true when the avatar for this role (ayaz or an NPC kind) is loaded */
export function has(role) { return !!TPL[role]; }

/** Load every avatar once. Resolves true when at least one is ready; never throws. */
export function preload() {
  if (loading) return loading;
  loading = (async () => {
    const mgr = new THREE.LoadingManager();
    // the FBX files reference the original .tga maps: give FBXLoader a stub, we assign our own
    const stub = { path: '', setPath(p) { this.path = p; return this; }, load: () => new THREE.Texture() };
    mgr.addHandler(/\.(tga|dds|bmp|tiff?|png|jpe?g)$/i, stub);
    const fbx = new FBXLoader(mgr);
    const tl = new THREE.TextureLoader();
    await Promise.all(Object.keys(ROLES).map(async (role) => {
      try {
        const dir = `${BASE}${role}/`;
        const files = [];
        for (const m of ROLES[role].maps) {
          if (m === 'opacity') files.push(['opacity_color', 'opacity.png']);
          else files.push([`${m}_color`, `${m}_color.jpg`], [`${m}_normal`, `${m}_normal.jpg`]);
        }
        const [buf, ...texs] = await Promise.all([
          fetch(`${dir}${role}.fbx`).then((r) => { if (!r.ok) throw new Error(`${r.status} ${role}.fbx`); return r.arrayBuffer(); }),
          ...files.map(([, f]) => tl.loadAsync(dir + f)),
        ]);
        const maps = {};
        files.forEach(([k], i) => {
          const t = texs[i];
          if (k.endsWith('_color')) t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = 4;
          maps[k] = t;
        });
        const root = quietly(() => fbx.parse(buf, dir));
        TPL[role] = buildTemplate(role, root, maps);
      } catch (err) {
        console.warn(`Humans: «${role}» stays procedural`, err);
      }
    }));
    return Object.keys(TPL).length > 0;
  })();
  return loading;
}

function quietly(fn) {
  const warn = console.warn;
  console.warn = (...a) => { if (typeof a[0] === 'string' && a[0].includes('FBXLoader')) return; warn.apply(console, a); };
  try { return fn(); } finally { console.warn = warn; }
}

// ===========================================================================
// Procedural textures and materials (built once)
// ===========================================================================
const TEX = {};
function canvasTex(key, w, h, draw, srgb = true) {
  if (TEX[key]) return TEX[key];
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return (TEX[key] = t);
}
const grey = (v) => `rgb(${v | 0},${v | 0},${v | 0})`;
/** fur: fine soft strands, light grey on white */
const furTex = () => canvasTex('fur', 256, 256, (g, w, h) => {
  const R = rng(11);
  g.fillStyle = grey(200); g.fillRect(0, 0, w, h);
  g.lineCap = 'round';
  for (let i = 0; i < 9000; i++) {
    const x = R() * w, y = R() * h, a = -Math.PI / 2 + (R() - 0.5) * 1.8, l = 3 + R() * 8;
    g.strokeStyle = grey(150 + R() * 105); g.lineWidth = 0.6 + R() * 1.1;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.4) * l * 0.5, y + Math.sin(a + 0.4) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
});
/** Kazakh ram-horn ornament (қошқар мүйіз) band, repeats along u */
function ornamentTex(key, bg, fg) {
  const css = (c) => '#' + new THREE.Color(c).getHexString();
  return canvasTex(key, 256, 64, (g, w, h) => {
    g.fillStyle = css(bg); g.fillRect(0, 0, w, h);
    g.strokeStyle = css(fg); g.fillStyle = css(fg); g.lineWidth = 3.4; g.lineCap = 'round'; g.lineJoin = 'round';
    g.fillRect(0, 4, w, 3); g.fillRect(0, h - 7, w, 3);
    for (let x0 = 0; x0 < w; x0 += 64) {
      const cx = x0 + 32;
      g.beginPath(); g.moveTo(cx, h - 12); g.lineTo(cx, 27); g.stroke();
      for (const s of [-1, 1]) {
        g.beginPath();
        for (let k = 0; k <= 48; k++) {
          const a = k / 48, th = Math.PI + a * TAU * 0.92, r = 11 * (1 - a * 0.78);
          const x = cx + s * (11 + r * Math.cos(th)), y = 27 + r * Math.sin(th);
          if (k) g.lineTo(x, y); else g.moveTo(x, y);
        }
        g.stroke();
      }
      g.beginPath(); g.moveTo(x0, 30); g.lineTo(x0 + 5, 38); g.lineTo(x0, 46); g.lineTo(x0 - 5, 38); g.closePath(); g.fill();
    }
  });
}
/** soft noise displacement along the normals: fluffy fur silhouette (position-based, seams stay closed) */
function shaggy(geo, amount) {
  const p = geo.attributes.position, n = geo.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const f = 0.5 + 0.22 * Math.sin(x * 1.9 + Math.sin(z * 2.3) * 2) + 0.18 * Math.sin(y * 2.7 + x * 1.1) + 0.1 * Math.sin(z * 5.3 + y * 4.1);
    const d = amount * f;
    p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d);
  }
  geo.computeVertexNormals();
  return geo;
}
/** hair strands for beard / feather cards: white strands on black, used as map + alphaMap */
const strandTex = () => canvasTex('strand', 64, 256, (g, w, h) => {
  const R = rng(5);
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  g.lineCap = 'round';
  for (let k = 0; k < 17; k++) {
    const x0 = 4 + R() * (w - 8), len = 0.55 + R() * 0.45, wd = 2.2 + R() * 2.8, amp = 1 + R() * 3, ph = R() * 6, sh = 180 + R() * 75;
    for (let i = 0; i < 28; i++) {
      const a = i / 28, b = (i + 1) / 28;
      if (b > len) break;
      g.strokeStyle = grey(sh * (0.8 + 0.2 * (1 - a)));
      g.lineWidth = wd * (1 - (a / len) * 0.75);
      g.beginPath(); g.moveTo(x0 + Math.sin(a * 5 + ph) * amp, a * h); g.lineTo(x0 + Math.sin(b * 5 + ph) * amp, b * h); g.stroke();
    }
  }
}, false);
/** knitted rib: rows of V stitches */
const knitTex = () => canvasTex('knit', 128, 128, (g, w, h) => {
  g.fillStyle = grey(120); g.fillRect(0, 0, w, h);
  const cw = 8, rh = 6;
  for (let cx = 0; cx < w; cx += cw) for (let y = 0; y < h; y += rh) {
    for (const s of [-1, 1]) {
      g.fillStyle = grey(225 + ((cx * 7 + y * 3) % 30));
      g.beginPath();
      g.ellipse(cx + cw / 2 + s * 1.9, y + rh / 2, 1.7, 3.4, s * 0.55, 0, TAU);
      g.fill();
    }
  }
});
/** soft woven cloth (velvet / felt) */
const clothTex = () => canvasTex('cloth', 128, 128, (g, w, h) => {
  const R = rng(3);
  g.fillStyle = grey(228); g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) { g.fillStyle = grey(200 + R() * 55); g.fillRect(R() * w, R() * h, 1 + R() * 2, 1 + R() * 2); }
});
/** knitted stripes along u */
function stripeTex(key, colors) {
  return canvasTex(key, 128, 128, (g, w, h) => {
    const band = w / colors.length;
    colors.forEach((c, i) => { g.fillStyle = '#' + new THREE.Color(c).getHexString(); g.fillRect(i * band, 0, band + 1, h); });
    g.globalCompositeOperation = 'multiply';
    g.drawImage(knitTex().image, 0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
  });
}

const MATS = {};
const cachedMat = (key, make) => MATS[key] || (MATS[key] = make());
const furMat = () => cachedMat('fur', () => new THREE.MeshStandardMaterial({ color: PAL.fur, map: furTex(), bumpMap: furTex(), bumpScale: 2, roughness: 0.96 }));
const goldMat = () => cachedMat('gold', () => new THREE.MeshStandardMaterial({ color: PAL.ornament, metalness: 0.85, roughness: 0.3 }));
const silverMat = () => cachedMat('silver', () => new THREE.MeshStandardMaterial({ color: PAL.silver, metalness: 0.85, roughness: 0.25 }));
const hairCardMat = (color) => cachedMat('card' + color, () => new THREE.MeshStandardMaterial({ color, map: strandTex(), alphaMap: strandTex(), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.62 }));
const knitMat = (color) => cachedMat('knit' + color, () => new THREE.MeshStandardMaterial({ color, map: knitTex(), bumpMap: knitTex(), bumpScale: 1.5, roughness: 0.95 }));
const plainMat = (color, roughness = 0.6, metalness = 0) => cachedMat(`p${color}_${roughness}_${metalness}`, () => new THREE.MeshStandardMaterial({ color, roughness, metalness }));

// ===========================================================================
// Template: one loaded avatar, dressed, with its rest pose measured
// ===========================================================================
function partMaterial(part, maps) {
  if (part === 'opacity') {
    return new THREE.MeshStandardMaterial({ map: maps.opacity_color, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.7, metalness: 0 });
  }
  return new THREE.MeshStandardMaterial({
    map: maps[`${part}_color`] || null,
    normalMap: maps[`${part}_normal`] || null,
    roughness: part === 'head' ? 0.6 : part === 'helmet' ? 0.42 : 0.85,
    metalness: 0,
  });
}

/** vertex data of the avatar in the FBX root frame */
function surfaceOf(mesh) {
  const g = mesh.geometry, pa = g.attributes.position, na = g.attributes.normal, n = pa.count;
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), mat = new Int8Array(n).fill(-1);
  const m = mesh.matrixWorld, nm = new THREE.Matrix3().getNormalMatrix(m), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pa, i).applyMatrix4(m); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
    v.fromBufferAttribute(na, i).applyMatrix3(nm).normalize(); nrm[i * 3] = v.x; nrm[i * 3 + 1] = v.y; nrm[i * 3 + 2] = v.z;
  }
  const index = g.index;
  for (const gr of g.groups) for (let k = gr.start; k < gr.start + gr.count; k++) mat[index ? index.getX(k) : k] = gr.materialIndex;
  return { pos, nrm, mat, n, indexed: !!index, index };
}

function buildTemplate(role, root, maps) {
  root.updateMatrixWorld(true);
  let mesh = null;
  root.traverse((o) => { if (o.isSkinnedMesh && !mesh) mesh = o; });
  if (!mesh) throw new Error('no skinned mesh');

  // materials by FBX material name: <id>_body / _head / _opacity / _helmet
  const old = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const parts = old.map((m) => (/_(body|head|opacity|helmet)$/.exec(m.name) || [])[1] || 'body');
  mesh.material = parts.map((p) => partMaterial(p, maps));
  for (const m of old) { for (const k of ['map', 'normalMap', 'specularMap', 'bumpMap', 'alphaMap']) if (m[k]) m[k].dispose(); m.dispose(); }
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  // Biped bones: "Bip01" / "Bip02" root, "Bip01_L_Thigh" ...
  const byKey = {};
  let rootBone = null;
  root.traverse((o) => {
    if (!o.isBone) return;
    const m = /^Bip0\d(?:_(.+))?$/.exec(o.name);
    if (!m) return;
    if (m[1]) byKey[m[1]] = o; else if (!rootBone) rootBone = o;
  });
  if (!rootBone) throw new Error('no Biped root');
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const _m = new THREE.Matrix4(), _s = new THREE.Vector3();
  const T = { role, root, mesh, parts, byKey, idx: {}, order: [], parent: [], W0: [], P0: [], t: [], dir: [], len: [], lm: {} };
  const addBone = (key, bone) => {
    if (!bone) throw new Error('missing bone ' + key);
    const i = T.order.length;
    T.idx[key] = i;
    T.order.push({ key, name: bone.name });
    const pk = bone === rootBone ? -1 : T.order.findIndex((e) => e.name === bone.parent.name);
    if (bone !== rootBone && pk < 0) throw new Error('unexpected parent of ' + key);
    T.parent.push(pk);
    _m.multiplyMatrices(inv, bone.matrixWorld);
    const q = new THREE.Quaternion(), p = new THREE.Vector3();
    _m.decompose(p, q, _s);
    T.W0.push(q); T.P0.push(p); T.t.push(bone.position.clone());
  };
  addBone('root', rootBone);
  for (const k of KEYS) addBone(k, byKey[k]);
  const world = (b) => { _m.multiplyMatrices(inv, b.matrixWorld); return new THREE.Vector3().setFromMatrixPosition(_m); };
  for (const k of Object.keys(byKey)) T.lm[k] = world(byKey[k]);
  T.lm.root = world(rootBone);
  for (const k of KEYS) {
    const i = T.idx[k], c = CHILD[k];
    const end = c && T.lm[c] ? T.lm[c] : null;
    const d = end ? end.clone().sub(T.P0[i]) : new THREE.Vector3(0, 1, 0);
    T.len[i] = d.length();
    T.dir[i] = d.normalize();
  }
  for (let i = 0; i < T.order.length; i++) if (!T.dir[i]) { T.dir[i] = new THREE.Vector3(0, 1, 0); T.len[i] = 1; }

  T.surf = surfaceOf(mesh);
  let top = -Infinity;
  for (let i = 0; i < T.surf.n; i++) top = Math.max(top, T.surf.pos[i * 3 + 1]);
  T.top = top;
  T.scale = ROLES[role].height / top; // metres per FBX centimetre
  T.lift = 0;
  T.bones = mesh.skeleton.bones;
  T.boneIndex = (k) => T.bones.indexOf(byKey[k]);

  DRESS[role]?.(T);

  // generous bounds so skinned meshes are culled cheaply and never wrongly
  mesh.geometry.computeBoundingSphere();
  T.sphere = mesh.geometry.boundingSphere.clone();
  T.sphere.radius *= 1.45;
  root.updateMatrixWorld(true);
  return T;
}

// ---------------------------------------------------------------------------
// fitting helpers (FBX frame, centimetres)
// ---------------------------------------------------------------------------
/** attach a mesh built in the rest-pose root frame to a bone, keeping it where it is */
function attachRigid(T, boneKey, obj) {
  const bone = boneKey === 'root' ? T.root : T.byKey[boneKey];
  bone.updateMatrixWorld(true);
  obj.applyMatrix4(new THREE.Matrix4().copy(bone.matrixWorld).invert().multiply(T.root.matrixWorld));
  bone.add(obj);
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return obj;
}

/** bounds of vertices (materials in `mats`) above a height */
function boundsAbove(T, y0, mats) {
  const S = T.surf, b = new THREE.Box3();
  const v = new THREE.Vector3();
  for (let i = 0; i < S.n; i++) {
    if (!mats.includes(T.parts[S.mat[i]])) continue;
    if (S.pos[i * 3 + 1] < y0) continue;
    b.expandByPoint(v.fromArray(S.pos, i * 3));
  }
  return b;
}

/** max radius (around x=0, z=cz) of body vertices near height y, sampled on nA angles */
function radiusRing(T, y, band, nA, cz = 0, maxAbsX = 26, mats = ['body']) {
  const S = T.surf, out = new Float32Array(nA);
  for (let i = 0; i < S.n; i++) {
    const py = S.pos[i * 3 + 1];
    if (Math.abs(py - y) > band) continue;
    if (!mats.includes(T.parts[S.mat[i]])) continue;
    const x = S.pos[i * 3], z = S.pos[i * 3 + 2] - cz;
    if (Math.abs(x) > maxAbsX) continue;
    const a = (Math.atan2(x, z) + TAU) % TAU;
    const r = Math.hypot(x, z);
    const k = Math.round((a / TAU) * nA) % nA;
    for (const kk of [k - 1, k, k + 1]) { const j = (kk + nA) % nA; if (r > out[j]) out[j] = r; }
  }
  return out;
}
const ringAt = (ring, phi) => {
  const n = ring.length, f = (((phi % TAU) + TAU) % TAU) / TAU * n, i = Math.floor(f) % n, t = f - Math.floor(f);
  return lerp(ring[i], ring[(i + 1) % n], t);
};

/** closed tube through points (Catmull-Rom) */
function tubeGeo(points, radius, closed, tubular = 64, radial = 10) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal');
  return new THREE.TubeGeometry(curve, tubular, radius, radial, closed);
}
/** horizontal ellipse ring points with a front dip */
function ellipsePts(cx, y, cz, rx, rz, n = 24, frontDip = 0, backRise = 0) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, c = Math.cos(a);
    pts.push(new THREE.Vector3(cx + Math.sin(a) * rx, y - frontDip * Math.max(0, c) + backRise * Math.max(0, -c), cz + c * rz));
  }
  return pts;
}

/** hair cards (beard, moustache, brows, feathers) grown from sampled roots */
function cardsGeo(strands) {
  const pos = [], uv = [], idx = [];
  for (const s of strands) {
    const n = s.pts.length, base = pos.length / 3;
    for (let k = 0; k < n; k++) {
      const p = s.pts[k], w = s.width * (1 - (k / (n - 1)) * 0.45);
      pos.push(p.x - s.side.x * w / 2, p.y - s.side.y * w / 2, p.z - s.side.z * w / 2, p.x + s.side.x * w / 2, p.y + s.side.y * w / 2, p.z + s.side.z * w / 2);
      const v = 1 - k / (n - 1);
      uv.push(s.u0, v, s.u0 + s.du, v);
      if (k < n - 1) { const a = base + k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** sample points on triangles of the head material that pass `zone`, area-weighted */
function sampleSkin(T, zone, count, seed, part = 'head') {
  const S = T.surf, tris = [], cum = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), m = new THREE.Vector3();
  const vi = (k) => (S.indexed ? S.index.getX(k) : k);
  const nTri = (S.indexed ? S.index.count : S.n) / 3;
  let total = 0;
  for (let t = 0; t < nTri; t++) {
    const i0 = vi(t * 3), i1 = vi(t * 3 + 1), i2 = vi(t * 3 + 2);
    if (T.parts[S.mat[i0]] !== part) continue;
    a.fromArray(S.pos, i0 * 3); b.fromArray(S.pos, i1 * 3); c.fromArray(S.pos, i2 * 3);
    m.copy(a).add(b).add(c).multiplyScalar(1 / 3);
    if (!zone(m)) continue;
    const area = b.clone().sub(a).cross(c.clone().sub(a)).length() / 2;
    total += area; tris.push([i0, i1, i2]); cum.push(total);
  }
  const R = rng(seed), out = [];
  if (!tris.length) return out;
  for (let k = 0; k < count; k++) {
    const r = R() * total;
    let lo = 0, hi = cum.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < r) lo = mid + 1; else hi = mid; }
    const [i0, i1, i2] = tris[lo];
    let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const w = 1 - u - v;
    const p = new THREE.Vector3(), n = new THREE.Vector3();
    for (const [i, f] of [[i0, w], [i1, u], [i2, v]]) {
      p.x += S.pos[i * 3] * f; p.y += S.pos[i * 3 + 1] * f; p.z += S.pos[i * 3 + 2] * f;
      n.x += S.nrm[i * 3] * f; n.y += S.nrm[i * 3 + 1] * f; n.z += S.nrm[i * 3 + 2] * f;
    }
    out.push({ p, n: n.normalize(), r: R() });
  }
  return out;
}

/** grow one strand: start, initial direction, length, gravity, an optional floor, a lateral wave */
const _ax = new THREE.Vector3();
function grow(p0, d0, L, segs, gravity, floorZ, R, width, axisZ = 0, wave = 0) {
  const out = new THREE.Vector3(p0.x, 0, p0.z - axisZ).normalize();
  const side = new THREE.Vector3().crossVectors(d0, out);
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
  side.normalize().applyAxisAngle(_ax.copy(d0).normalize(), (R() - 0.5) * 0.9);
  const pts = [], p = p0.clone(), d = d0.clone().normalize();
  const ph = R() * 6, fr = 0.7 + R() * 0.7;
  for (let k = 0; k <= segs; k++) {
    const q = p.clone();
    if (wave) q.addScaledVector(side, Math.sin(k * fr + ph) * wave * (k / segs));
    pts.push(q);
    p.addScaledVector(d, L / segs);
    if (floorZ) { const fz = floorZ(p.y, p.x); if (p.z < fz) { p.z = fz; d.z = Math.max(d.z, 0.08); } }
    d.add(gravity).normalize();
  }
  const cols = 4, u0 = Math.floor(R() * cols) / cols;
  return { pts, side, width, u0, du: 1 / cols };
}

/** a knitted dome hat (or a helmet) fitted over the skull */
function skullCap(T, mat, { extra = 1.2, down = 0.5, tilt = -0.18, height = 1.0 } = {}) {
  const eyeY = (T.lm.LEye?.y ?? T.lm.Head.y + 9);
  const hb = boundsAbove(T, eyeY + 0.5, ['head', 'opacity']);
  const cz = (hb.min.z + hb.max.z) / 2, cy = eyeY + 1.5;
  const rx = (hb.max.x - hb.min.x) / 2 + extra, rz = (hb.max.z - hb.min.z) / 2 + extra;
  const ry = (hb.max.y - cy + extra) * height;
  const g = new THREE.SphereGeometry(1, 40, 20, 0, TAU, 0, Math.PI * down);
  g.scale(rx, ry, rz);
  const m = new THREE.Mesh(g, mat);
  m.position.set(0, cy, cz);
  m.rotation.x = tilt;
  return { mesh: m, rx, ry, rz, cy, cz };
}

/** scarf: thick knitted ring round the neck + one tail hanging in front */
function scarf(T, tex) {
  const ny = T.lm.Neck.y, mat = new THREE.MeshStandardMaterial({ map: tex, bumpMap: knitTex(), bumpScale: 1.2, roughness: 0.95, side: THREE.DoubleSide });
  const ring = radiusRing(T, ny - 5, 3, 24, T.lm.Neck.z, 11, ['body', 'head']);
  let r = 0; for (const v of ring) r = Math.max(r, v);
  r = Math.max(r, 6) + 1.2;
  const pts = ellipsePts(0, ny - 4.5, T.lm.Neck.z + 0.5, r, r * 0.98, 20, 2.5, -1);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(tubeGeo(pts, 2.8, true, 48, 10), mat));
  const tail = new THREE.Mesh(new THREE.BoxGeometry(8, 30, 1.6, 1, 6, 1), mat);
  tail.position.set(r * 0.35, ny - 20, T.lm.Neck.z + r + 2.5);
  tail.rotation.set(-0.16, 0, 0.12);
  g.add(tail);
  return g;
}

// ===========================================================================
// Costumes
// ===========================================================================
const DRESS = {
  ayaz(T) {
    const L = T.lm;
    // ---- long chapan: coat skirt skinned to pelvis, thighs and calves ----------
    buildCoat(T);
    // ---- fur collar, cuffs, ornamented sash ----------------------------------------
    const ny = L.Neck.y;
    const collar = radiusRing(T, ny - 6, 2.5, 24, L.Neck.z, 12);
    let cr = 0; for (const v of collar) cr = Math.max(cr, v);
    attachRigid(T, 'Spine2', new THREE.Mesh(shaggy(tubeGeo(ellipsePts(0, ny - 4.5, L.Neck.z - 0.5, cr + 0.6, cr + 0.2, 24, 4, -1), 2.5, true, 80, 14), 1.1), furMat()));
    for (const s of LR) {
      const f = L[BK[s].Forearm], h = L[BK[s].Hand];
      const c = f.clone().lerp(h, 0.84), ax = h.clone().sub(f).normalize();
      const S = T.surf, rs = [];
      for (let i = 0; i < S.n; i++) {
        if (T.parts[S.mat[i]] !== 'body') continue;
        const px = S.pos[i * 3] - c.x, py = S.pos[i * 3 + 1] - c.y, pz = S.pos[i * 3 + 2] - c.z;
        const along = px * ax.x + py * ax.y + pz * ax.z;
        if (Math.abs(along) > 2) continue;
        const r = Math.sqrt(Math.max(0, px * px + py * py + pz * pz - along * along));
        if (r < 9) rs.push(r);
      }
      rs.sort((x, y) => x - y);
      const rr = clamp(rs.length ? rs[Math.floor(rs.length * 0.85)] : 4.5, 3.5, 6);
      const cuff = new THREE.Mesh(shaggy(new THREE.TorusGeometry(rr + 0.7, 1.8, 12, 36), 0.8), furMat());
      cuff.position.copy(c);
      cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), ax);
      attachRigid(T, BK[s].Forearm, cuff);
    }
    // sash (белбеу): a cloth band round the waist with a ram-horn ornament
    const wy = T.coatTop.y - 0.6, waist = T.coatTop.ring;
    const N = 64, bp = [], bu = [], bi = [];
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * TAU, r = ringAt(waist, a) + 0.9;
      for (const [dy, dr, v] of [[2.9, 0, 1], [0, 0.45, 0.5], [-2.9, 0, 0]]) {
        bp.push(Math.sin(a) * (r + dr), wy + dy, Math.cos(a) * (r + dr));
        bu.push((i / N) * 9, v);
      }
      if (i < N) for (const [o0, o1] of [[0, 1], [1, 2]]) { const q = i * 3; bi.push(q + o0, q + o1, q + 3 + o0, q + o1, q + 3 + o1, q + 3 + o0); }
    }
    const sashGeo = new THREE.BufferGeometry();
    sashGeo.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
    sashGeo.setAttribute('uv', new THREE.Float32BufferAttribute(bu, 2));
    sashGeo.setIndex(bi);
    sashGeo.computeVertexNormals();
    const sashMat = new THREE.MeshStandardMaterial({ map: ornamentTex('ornSash', PAL.ornament, PAL.chapanDark), roughness: 0.55, metalness: 0.25, side: THREE.DoubleSide });
    attachRigid(T, 'Pelvis', new THREE.Mesh(sashGeo, sashMat));
    // ---- beard, moustache, white brows -----------------------------------------
    attachRigid(T, 'Head', buildBeard(T));
    // ---- tall blue hat with a fur band, gold trim and owl feathers (үкі) ------
    attachRigid(T, 'Head', buildHat(T));
    // ---- gift sack on the back, with Bublik peeking out --------------------------
    attachRigid(T, 'Spine2', buildSack(T));
    // ---- ski boots, skis and poles ---------------------------------------------
    skiGear(T, PAL.ski, PAL.pole);
  },
  apa() {},
  akshakar(T) {
    // white fur hat with a silver band
    const cap = skullCap(T, furMat(), { extra: 2.2, down: 0.5, tilt: -0.12, height: 1.15 });
    const g = new THREE.Group();
    const prof = [[1.0, -1], [1.06, 2], [1.1, 8], [1.06, 12], [0.86, 14.5], [0.5, 15.8], [0, 16.2]].map(([r, y]) => new THREE.Vector2(r, y));
    const lathe = new THREE.LatheGeometry(prof, 40);
    lathe.scale(cap.rx, 1, cap.rz);
    const hat = new THREE.Mesh(lathe, furMat());
    hat.position.set(0, cap.cy + 2, cap.cz);
    hat.rotation.x = -0.14;
    g.add(hat);
    const band = new THREE.Mesh(tubeGeo(ellipsePts(0, 0, 0, cap.rx * 1.07, cap.rz * 1.07, 32), 0.55, true, 64, 6), silverMat());
    band.position.set(0, cap.cy + 4.2, cap.cz); band.rotation.x = -0.14;
    g.add(band);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1.6, 0), silverMat());
    gem.scale.set(1, 1.5, 0.5);
    gem.position.set(0, cap.cy + 7.5, cap.cz + cap.rz * 1.08 + 0.6); gem.rotation.x = -0.14;
    g.add(gem);
    attachRigid(T, 'Head', g);
  },
  boy(T) {
    const cap = skullCap(T, knitMat(PAL.giftRed), { extra: 1.0, down: 0.52, tilt: -0.2, height: 1.12 });
    const g = new THREE.Group();
    g.add(cap.mesh);
    const fold = new THREE.Mesh(tubeGeo(ellipsePts(0, 0, 0, cap.rx + 0.2, cap.rz + 0.2, 32), 1.7, true, 64, 8), knitMat(PAL.fur));
    fold.position.set(0, cap.cy + 0.9, cap.cz); fold.rotation.x = -0.2;
    g.add(fold);
    const pom = new THREE.Mesh(new THREE.IcosahedronGeometry(3.4, 2), furMat());
    pom.position.set(0, cap.cy + cap.ry + 1.6, cap.cz - 2.2);
    g.add(pom);
    attachRigid(T, 'Head', g);
    attachRigid(T, 'Spine2', scarf(T, stripeTex('scarfBoy', [PAL.giftRed, PAL.giftGold, PAL.giftRed, PAL.fur])));
  },
  girl(T) {
    const cap = skullCap(T, knitMat(PAL.giftTeal), { extra: 1.4, down: 0.52, tilt: -0.22, height: 1.12 });
    const g = new THREE.Group();
    g.add(cap.mesh);
    const fold = new THREE.Mesh(tubeGeo(ellipsePts(0, 0, 0, cap.rx + 0.2, cap.rz + 0.2, 32), 1.6, true, 64, 8), knitMat(PAL.fur));
    fold.position.set(0, cap.cy + 0.9, cap.cz); fold.rotation.x = -0.22;
    g.add(fold);
    const pom = new THREE.Mesh(new THREE.IcosahedronGeometry(3.8, 2), furMat());
    pom.position.set(0, cap.cy + cap.ry + 1.8, cap.cz - 2.4);
    g.add(pom);
    attachRigid(T, 'Head', g);
  },
  miner(T) {
    // lamp on the front of the hard hat
    const S = T.surf;
    let best = -Infinity, at = new THREE.Vector3();
    const hb = boundsAbove(T, 0, ['helmet']);
    const midY = (hb.min.y + hb.max.y) / 2;
    for (let i = 0; i < S.n; i++) {
      if (T.parts[S.mat[i]] !== 'helmet') continue;
      const y = S.pos[i * 3 + 1], z = S.pos[i * 3 + 2], x = S.pos[i * 3];
      if (y < midY || Math.abs(x) > 2) continue;
      if (z > best) { best = z; at.set(0, y, z); }
    }
    const lamp = new THREE.Group();
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.7, 3.4, 20), plainMat(PAL.pole, 0.45, 0.3));
    housing.rotation.x = Math.PI / 2;
    lamp.add(housing);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(2.05, 20), glow(PAL.windowGlow, 3.2));
    lens.position.z = 1.75;
    lamp.add(lens);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.35, 6, 20), plainMat(PAL.silver, 0.3, 0.8));
    rim.position.z = 1.72;
    lamp.add(rim);
    lamp.position.copy(at).add(new THREE.Vector3(0, -0.4, 1.4));
    lamp.rotation.x = 0.12;
    attachRigid(T, 'Head', lamp);
    // «Шахтёр» Karaganda scarf: orange, black, white
    attachRigid(T, 'Spine2', scarf(T, stripeTex('scarfMiner', [PAL.tangerine, PAL.pole, PAL.fur, PAL.pole, PAL.tangerine, PAL.pole])));
  },
  skier(T) {
    const g = new THREE.Group();
    const cap = skullCap(T, plainMat(PAL.giftTeal, 0.32, 0.05), { extra: 2.4, down: 0.5, tilt: -0.1, height: 1.0 });
    g.add(cap.mesh);
    // goggles: dark frame + mirrored lens wrapped round the front at eye level
    const eyeY = T.lm.LEye.y, r = cap.rz + 0.4;
    const frame = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.5, r + 0.5, 5.2, 32, 1, true, -1.05, 2.1), plainMat(PAL.pole, 0.5));
    frame.position.set(0, eyeY + 0.8, cap.cz); frame.scale.set(cap.rx / cap.rz, 1, 1);
    frame.material.side = THREE.DoubleSide;
    g.add(frame);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.9, r + 0.9, 3.8, 32, 1, true, -0.95, 1.9), plainMat(PAL.tangerine, 0.08, 1));
    lens.position.set(0, eyeY + 0.8, cap.cz); lens.scale.set(cap.rx / cap.rz, 1, 1);
    g.add(lens);
    attachRigid(T, 'Head', g);
    skiGear(T, PAL.chapan, PAL.pole);
  },
};

/** Ayaz Ata's long chapan below the jacket: open in front, skinned so the flaps follow the legs */
function buildCoat(T) {
  const L = T.lm;
  const hipY = L.L_Thigh.y, kneeY = L.L_Calf.y;
  const yTop = hipY + 13, yBot = kneeY - 14;
  const NY = 16, NA = 60, GRID = 72;
  const bodyMat = T.mesh.material[T.parts.indexOf('body')];
  const coatMat = bodyMat.clone();
  coatMat.side = THREE.DoubleSide;
  // radius grid: body + margin, flaring out going down
  const rings = [];
  for (let k = 0; k < NY; k++) {
    const y = lerp(yTop, yBot, k / (NY - 1));
    const body = radiusRing(T, y, 4, GRID, 0, 26);
    const r = new Float32Array(GRID);
    for (let a = 0; a < GRID; a++) {
      const prev = k ? rings[k - 1][a] + ((yTop - yBot) / (NY - 1)) * 0.1 : 0;
      r[a] = Math.max(body[a] + 2, prev, 15);
    }
    // smooth round the body
    const s = new Float32Array(GRID);
    for (let a = 0; a < GRID; a++) s[a] = (r[(a + GRID - 1) % GRID] + 2 * r[a] + r[(a + 1) % GRID]) / 4;
    rings.push(s);
  }
  T.coatTop = { y: yTop, ring: rings[0] };
  const pel = T.boneIndex('Pelvis');
  const bi = { L: [T.boneIndex('L_Thigh'), T.boneIndex('L_Calf')], R: [T.boneIndex('R_Thigh'), T.boneIndex('R_Calf')] };
  const weights = (x, y, z, si, sw, o) => {
    const front = clamp01(Math.cos(Math.atan2(x, z)) * 1.15 + 0.3);
    const d = (hipY + 4 - y) / (hipY - kneeY);
    const toCalf = smooth(0.95, 1.35, d);
    const wt = front * smooth(0, 0.55, d) * (1 - toCalf) * 0.97;
    const wc = front * toCalf * 0.97;
    const [it, ic] = bi[x >= 0 ? 'L' : 'R'];
    si[o] = pel; si[o + 1] = it; si[o + 2] = ic; si[o + 3] = 0;
    sw[o] = 1 - wt - wc; sw[o + 1] = wt; sw[o + 2] = wc; sw[o + 3] = 0;
  };
  const skin = (g) => {
    const p = g.attributes.position, n = p.count;
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) weights(p.getX(i), p.getY(i), p.getZ(i), si, sw, i * 4);
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    return g;
  };
  const gapAt = (k) => lerp(0.2, 0.34, k / (NY - 1));
  const pos = [], uv = [], idx = [];
  const edgeL = [], edgeR = [], hem = [], band = [];
  for (let k = 0; k < NY; k++) {
    const y = lerp(yTop, yBot, k / (NY - 1)), gap = gapAt(k);
    for (let a = 0; a <= NA; a++) {
      const phi = lerp(gap, TAU - gap, a / NA);
      const r = ringAt(rings[k], phi);
      const p = new THREE.Vector3(Math.sin(phi) * r, y, Math.cos(phi) * r);
      pos.push(p.x, p.y, p.z);
      const f = (a / NA) * 3, tri = 1 - Math.abs(2 * (f - Math.floor(f)) - 1);
      uv.push(lerp(0.38, 0.62, tri), lerp(0.965, 0.72, k / (NY - 1)));
      if (a === 0) edgeL.push(new THREE.Vector3(Math.sin(phi - 0.05) * (r + 0.8), y, Math.cos(phi - 0.05) * (r + 0.8)));
      if (a === NA) edgeR.push(new THREE.Vector3(Math.sin(phi + 0.05) * (r + 0.8), y, Math.cos(phi + 0.05) * (r + 0.8)));
      if (k === NY - 1 && a % 2 === 0) {
        hem.push(new THREE.Vector3(Math.sin(phi) * (r + 0.9), y + 1.2, Math.cos(phi) * (r + 0.9)));
        band.push(new THREE.Vector3(Math.sin(phi) * (r + 0.35), y + 4.6, Math.cos(phi) * (r + 0.35)));
      }
    }
  }
  const W = NA + 1;
  for (let k = 0; k < NY - 1; k++) for (let a = 0; a < NA; a++) {
    const i0 = k * W + a, i1 = i0 + 1, i2 = i0 + W, i3 = i2 + 1;
    idx.push(i0, i2, i1, i1, i2, i3);
  }
  const cloth = new THREE.BufferGeometry();
  cloth.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  cloth.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  cloth.setIndex(idx);
  cloth.computeVertexNormals();
  // make sure the outside faces are the front faces (back of the coat must point to -Z)
  const nb = cloth.attributes.normal, mid = Math.round(NA / 2);
  if (nb.getZ(mid) > 0) { idx.reverse(); cloth.setIndex(idx); cloth.computeVertexNormals(); }
  const fur = mergeGeometries([shaggy(tubeGeo(hem, 2.5, false, 120, 12), 1.0), shaggy(tubeGeo(edgeL, 2.1, false, 40, 12), 0.9), shaggy(tubeGeo(edgeR, 2.1, false, 40, 12), 0.9)]);
  const gold = tubeGeo(band, 0.75, false, 90, 6);
  const geo = mergeGeometries([skin(cloth), skin(fur), skin(gold)], true);
  const coat = new THREE.SkinnedMesh(geo, [coatMat, furMat(), goldMat()]);
  coat.name = 'hum_coat';
  coat.castShadow = true; coat.receiveShadow = true;
  T.root.add(coat);
  coat.bind(T.mesh.skeleton, new THREE.Matrix4());
}

/** big soft white beard + moustache + bushy brows, as alpha-tested hair cards on the face */
function buildBeard(T) {
  const L = T.lm, R = rng(21);
  const lip = L.MUpperLip, low = L.MBottomLip, nose = L.MNose, cheekY = L.LCheek.y, eyeY = L.LEye.y;
  const mouthW = Math.abs(L.LMouthCorner.x) + 0.7;
  const headZ = L.Head.z, neckY = L.Neck.y;
  // chest surface in front of which the beard must stay
  const S = T.surf, chest = new Float32Array(60).fill(-99);
  for (let i = 0; i < S.n; i++) {
    const x = S.pos[i * 3], y = S.pos[i * 3 + 1], z = S.pos[i * 3 + 2];
    if (Math.abs(x) > 13 || y < neckY - 40 || y > neckY + 10) continue;
    const b = clamp(Math.round(y - (neckY - 40)), 0, 59);
    if (z > chest[b]) chest[b] = z;
  }
  const floorZ = (y) => { const b = clamp(Math.round(y - (neckY - 40)), 0, 59); return chest[b] > -99 && y < neckY + 2 ? chest[b] + 2.2 : -99; };

  const strands = [];
  const beardZone = (p) => {
    if (p.z < headZ - 0.5 || p.y > cheekY + 0.4 || p.y < neckY - 1) return false;
    const ax = Math.abs(p.x);
    if (ax < mouthW && p.y > low.y - 1.3 && p.y < nose.y && p.z > lip.z - 4.5) return false;
    if (ax < 2.8 && p.y > nose.y - 2.4) return false;
    return true;
  };
  const chinZ = L.MBottomLip.z - 1;
  for (const s of sampleSkin(T, beardZone, 1100, 3)) {
    const ax = Math.abs(s.p.x);
    const chin = Math.exp(-((ax / 6.5) ** 2)) * smooth(cheekY, low.y - 5, s.p.y);
    const sideness = smooth(3, 7.5, ax);
    const Lh = 5 + 25 * chin + R() * 3.5;
    const d0 = s.n.clone().multiplyScalar(0.5 + 0.55 * sideness).add(new THREE.Vector3(-s.p.x * 0.015, -1, 0.3));
    const g = new THREE.Vector3(-s.p.x * 0.005, -0.2, 0.025);
    // front strands keep their distance from the chest: the beard has depth, not one sheet
    const depth = 1.8 + clamp(s.p.z - (chinZ - 7), 0, 8) * 0.75;
    const floor = (y) => { const f = floorZ(y); return f > -99 ? f + depth : f; };
    strands.push(grow(s.p.clone().addScaledVector(s.n, -0.15), d0, Lh, 9, g, floor, R, 1.7 + chin * 1.1 + R() * 0.5, headZ, 0.5 + chin * 0.6));
  }
  // moustache: from under the nose, sweeping out and down over the lip and the mouth corners
  const moZone = (p) => Math.abs(p.x) < mouthW + 0.6 && p.y > lip.y - 0.2 && p.y < nose.y - 0.7 && p.z > lip.z - 3.2;
  for (const s of sampleSkin(T, moZone, 240, 4)) {
    const sx = Math.sign(s.p.x) || 1;
    const d0 = new THREE.Vector3(sx * (0.45 + Math.abs(s.p.x) * 0.14), -0.75, 0.6);
    strands.push(grow(s.p, d0, 5.5 + Math.abs(s.p.x) * 0.8 + R() * 1.8, 6, new THREE.Vector3(0, -0.24, -0.03), null, R, 1.5, headZ, 0.3));
  }
  // brows
  const by = L.MMiddleEyebrow?.y ?? eyeY + 1.5;
  const brZone = (p) => Math.abs(p.x) > 0.8 && Math.abs(p.x) < 6 && p.y > by - 0.9 && p.y < by + 1.1 && p.z > headZ + 6;
  for (const s of sampleSkin(T, brZone, 110, 5)) {
    const sx = Math.sign(s.p.x) || 1;
    strands.push(grow(s.p, new THREE.Vector3(sx * 0.9, 0.3, 0.55), 2.4 + R() * 1.0, 3, new THREE.Vector3(0, -0.18, 0), null, R, 1.1, headZ));
  }
  const m = new THREE.Mesh(cardsGeo(strands), hairCardMat(PAL.beard));
  m.name = 'hum_beard';
  return m;
}

function buildHat(T) {
  const L = T.lm;
  const browY = L.MMiddleEyebrow?.y ?? L.LEye.y + 1.5;
  const hb = boundsAbove(T, L.LEye.y + 0.5, ['head', 'opacity']);
  const cz = (hb.min.z + hb.max.z) / 2 - 0.4;
  const rx = (hb.max.x - hb.min.x) / 2 + 1.3, rz = (hb.max.z - hb.min.z) / 2 + 0.9;
  const y0 = browY + 1.6;
  const g = new THREE.Group();
  g.name = 'hum_hat';
  g.position.set(0, y0, cz);
  g.rotation.x = -0.13;
  // crown: a tall rounded felt hat, a little conical
  const prof = [[1.0, -1.5], [1.0, 3], [0.97, 8], [0.9, 13], [0.79, 17], [0.62, 20], [0.38, 22], [0.12, 23], [0, 23.2]].map(([r, y]) => new THREE.Vector2(r, y));
  const crown = new THREE.LatheGeometry(prof, 56);
  crown.scale(rx, 1, rz);
  const felt = new THREE.MeshPhysicalMaterial({ color: PAL.chapan, map: clothTex(), roughness: 0.85, sheen: 0.55, sheenRoughness: 0.5, sheenColor: new THREE.Color(PAL.chapan).lerp(new THREE.Color(PAL.fur), 0.2) });
  g.add(new THREE.Mesh(crown, felt));
  // embroidered band with the ram-horn ornament
  const bandGeo = new THREE.CylinderGeometry(1, 0.985, 4.6, 56, 1, true);
  bandGeo.scale(rx * 0.985 + 0.15, 1, rz * 0.985 + 0.15);
  bandGeo.translate(0, 5.6, 0);
  const buv = bandGeo.attributes.uv;
  for (let i = 0; i < buv.count; i++) buv.setX(i, buv.getX(i) * 7);
  g.add(new THREE.Mesh(bandGeo, new THREE.MeshStandardMaterial({ map: ornamentTex('ornHat', PAL.chapanDark, PAL.ornament), roughness: 0.5, metalness: 0.3 })));
  // fur band round the base
  g.add(new THREE.Mesh(shaggy(tubeGeo(ellipsePts(0, 1.1, 0, rx + 1.1, rz + 1.1, 32), 2.7, true, 96, 14), 1.2), furMat()));
  // үкі: a tuft of white owl feathers on top
  const R = rng(9), strands = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU, p = new THREE.Vector3(Math.sin(a) * 0.8, 22.6, Math.cos(a) * 0.8);
    const d = new THREE.Vector3(Math.sin(a) * 0.35, 1, Math.cos(a) * 0.35 - 0.25);
    strands.push(grow(p, d, 9 + R() * 4, 5, new THREE.Vector3(0, -0.05, -0.07), null, R, 2.6, 0));
  }
  g.add(new THREE.Mesh(cardsGeo(strands), hairCardMat(PAL.fur)));
  return g;
}

function buildSack(T) {
  const L = T.lm;
  const mount = new THREE.Group();
  const back = radiusRing(T, L.Spine2.y - 4, 4, 36, 0, 22);
  const backZ = -ringAt(back, Math.PI);
  mount.position.set(2, L.Spine2.y - 2, backZ - 2);
  const pivot = new THREE.Group(); // bounces in update()
  pivot.name = 'hum_sack';
  mount.add(pivot);
  const sackG = new THREE.Group();
  sackG.position.set(0, -4, -17);
  sackG.rotation.set(0.22, 0.1, 0.06);
  pivot.add(sackG);
  const prof = [[0.01, -23], [8, -22.5], [14.5, -18], [17.5, -9], [18, 2], [15.5, 11], [10, 18], [6, 21.8], [5.4, 24], [7.8, 26.6], [9.4, 28.6], [8.6, 29.6]].map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(prof, 40);
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const a = Math.atan2(v.x, v.z), gather = smooth(12, 21, v.y) * (1 - smooth(24, 27, v.y));
    const k = 1 + 0.06 * Math.sin(3 * a + v.y * 0.22) + 0.035 * Math.sin(7 * a + 1.3 + v.y * 0.35) + 0.02 * Math.sin(v.y * 0.8) + 0.09 * gather * Math.sin(13 * a) + 0.03 * Math.sin(9 * a + v.y * 0.6);
    p.setXYZ(i, v.x * k, v.y, v.z * k * 0.82);
  }
  geo.computeVertexNormals();
  const cloth = new THREE.MeshPhysicalMaterial({ color: PAL.bag, map: clothTex(), roughness: 0.88, sheen: 0.6, sheenRoughness: 0.45, sheenColor: new THREE.Color(PAL.bag).lerp(new THREE.Color(PAL.fur), 0.3), side: THREE.DoubleSide });
  sackG.add(new THREE.Mesh(geo, cloth));
  const rope = new THREE.Mesh(new THREE.TorusGeometry(5.0, 1.4, 10, 28), plainMat(PAL.ornament, 0.55, 0.3));
  rope.rotation.x = Math.PI / 2; rope.position.y = 23.2; rope.scale.set(1, 0.84, 1);
  sackG.add(rope);
  // Bublik: only the puppy's head peeks out of the sack, looking back at the camera
  const pup = createPuppy();
  const rig = pup.group.children[0];
  const head = rig && rig.children.find((c) => c.isGroup && Math.abs(c.position.y - 0.33) < 1e-3);
  const holder = new THREE.Group();
  holder.name = 'hum_puppy';
  if (head) { rig.remove(head); head.position.set(0, 0, 0); holder.add(head); }
  holder.scale.setScalar(40);
  holder.position.set(0, 29, -2.5);
  holder.visible = false;
  sackG.add(holder);
  return mount;
}

/** ski boots (feet + shins), skis on the ground plane, poles held in the hands */
function skiGear(T, skiColor, poleColor) {
  const L = T.lm;
  T.lift = 1.8;
  const bootMat = plainMat(PAL.pole, 0.38, 0.1), buckle = silverMat();
  const skiMat = new THREE.MeshStandardMaterial({ color: skiColor, roughness: 0.28, metalness: 0.05 });
  const skis = new THREE.Group();
  skis.name = 'hum_skis';
  for (const s of LR) {
    const foot = L[BK[s].Foot], toe = L[BK[s].Toe0];
    // shell fitted round the avatar's own shoe
    const sb = new THREE.Box3(), S = T.surf, v3 = new THREE.Vector3();
    for (let i = 0; i < S.n; i++) {
      const x = S.pos[i * 3], y = S.pos[i * 3 + 1];
      if (y > 11 || Math.sign(x) !== Math.sign(foot.x) || T.parts[S.mat[i]] !== 'body') continue;
      sb.expandByPoint(v3.fromArray(S.pos, i * 3));
    }
    if (sb.isEmpty()) sb.setFromCenterAndSize(new THREE.Vector3(foot.x, 5, foot.z + 6), new THREE.Vector3(10, 10, 28));
    const sc = sb.getCenter(new THREE.Vector3()), ss = sb.getSize(new THREE.Vector3());
    const shell = new THREE.Mesh(new RoundedBoxGeometry(ss.x + 3, 12, ss.z + 4, 3, 3.4), bootMat);
    shell.position.set(sc.x, 5.7, sc.z);
    attachRigid(T, BK[s].Foot, shell);
    const calf = L[BK[s].Calf];
    const cuffC = foot.clone().lerp(calf, 0.2);
    const cuff = new THREE.Mesh(new RoundedBoxGeometry(12.8, 22, 14, 3, 4), bootMat);
    cuff.position.set(cuffC.x, cuffC.y, cuffC.z + 1);
    attachRigid(T, BK[s].Calf, cuff);
    for (const dy of [-3, 4]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(13.4, 1.2, 1.4), buckle);
      b.position.set(cuffC.x, cuffC.y + dy, cuffC.z + 7.6);
      attachRigid(T, BK[s].Calf, b);
    }
    // ski: thin plank, narrow waist, curved tip, sitting under the boot
    const g = new THREE.BoxGeometry(8.6, 1.8, 172, 1, 1, 48);
    const p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const w = 1 - 0.13 * Math.exp(-((v.z / 38) ** 2));
      let y = v.y, z = v.z;
      if (z > 62) { const t = (z - 62) / 24; y += t * t * 9; z = 62 + (z - 62) * (1 - t * 0.25); }
      if (z < -80) { const t = (-80 - z) / 6; y += t * t * 1.2; }
      p.setXYZ(i, v.x * w, y, z);
    }
    g.computeVertexNormals();
    const ski = new THREE.Mesh(g, skiMat);
    ski.position.set(foot.x, -0.9, foot.z + 9);
    skis.add(ski);
    for (const [bz, h] of [[toe.z + 5, 3.2], [foot.z - 7, 4.4]]) {
      const b = new THREE.Mesh(new RoundedBoxGeometry(8, h, 8, 2, 1.2), plainMat(PAL.silver, 0.35, 0.6));
      b.position.set(foot.x, h / 2 - 0.2, bz);
      skis.add(b);
    }
  }
  skis.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  T.root.add(skis);
  // poles: grip at the origin, shaft along -Y
  for (const s of LR) {
    const pole = new THREE.Group();
    pole.name = `hum_pole${s}`;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.55, 112, 8), plainMat(PAL.silver, 0.3, 0.8));
    shaft.position.y = -56;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.3, 14, 10), plainMat(poleColor, 0.55));
    grip.position.y = -3;
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 0.6, 16), plainMat(poleColor, 0.55));
    basket.position.y = -102;
    pole.add(shaft, grip, basket);
    pole.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    T.root.add(pole);
  }
}

// ===========================================================================
// Instances and posing
// ===========================================================================
// Each person owns one GPU bone texture. World and Interior simply drop old characters,
// so we free that texture once a character is gone: garbage-collected (FinalizationRegistry)
// or detached from every scene for a few seconds (sweep). Only weak references are kept,
// so nothing here keeps an old world alive.
const LIVE = new Set();
const FREE = typeof FinalizationRegistry === 'function' ? new FinalizationRegistry((tex) => tex.dispose()) : null;
let lastSweep = 0;
function sweep(now) {
  lastSweep = now;
  for (const e of LIVE) {
    const g = e.ref.deref();
    if (g) {
      if (now - e.seen < 4000) continue;
      let o = g; while (o.parent) o = o.parent;
      if (o.isScene) continue;
    }
    e.tex.dispose();
    LIVE.delete(e);
    if (FREE) FREE.unregister(e);
  }
}
function track(inst) {
  const now = performance.now();
  const tex = inst.skeleton.computeBoneTexture().boneTexture;
  const e = { ref: new WeakRef(inst.group), tex, seen: now };
  LIVE.add(e);
  if (FREE) FREE.register(inst.group, tex, e);
  inst.live = e;
}
/** called from update(): keeps the character marked as alive, sweeps now and then */
function touch(inst) {
  const now = performance.now();
  inst.live.seen = now;
  if (now - lastSweep > 2000) sweep(now);
}

function instantiate(role) {
  sweep(performance.now());
  const T = TPL[role];
  const root = SkeletonUtils.clone(T.root);
  let skeleton = null;
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    if (!skeleton) skeleton = o.skeleton; else o.skeleton = skeleton; // one bone texture per person
    o.boundingSphere = T.sphere.clone();
    if (o.name === 'hum_coat') { o.geometry.computeBoundingSphere(); o.boundingSphere = o.geometry.boundingSphere.clone(); o.boundingSphere.radius *= 1.6; }
  });
  const fit = new THREE.Group();
  fit.rotation.y = Math.PI;               // FBX faces +Z, the game wants -Z
  fit.scale.setScalar(T.scale);           // centimetres -> metres
  fit.position.y = T.lift * T.scale;      // ski thickness
  fit.add(root);
  const group = new THREE.Group();
  group.add(fit);
  const inst = { role, T, root, group, skeleton, pose: new Pose(T, root), live: null };
  track(inst);
  return inst;
}

// scratch objects (no allocations per frame)
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion();
const _eul = new THREE.Euler(0, 0, 0, 'YXZ');
const _v1 = new THREE.Vector3(), _d = new THREE.Vector3(), _u = new THREE.Vector3(), _w = new THREE.Vector3();
const _k = new THREE.Vector3(), _e = new THREE.Vector3(), _dir = new THREE.Vector3();
const _off = new THREE.Vector3(), _tg = new THREE.Vector3(), _tg2 = new THREE.Vector3(), _h = new THREE.Vector3(), _h2 = new THREE.Vector3();
const IDENT = new THREE.Quaternion();
const DOWN = new THREE.Vector3(0, -1, 0);
const qe = (out, x, y, z) => out.setFromEuler(_eul.set(x, y, z, 'YXZ'));

class Pose {
  constructor(T, root) {
    this.T = T;
    this.bone = T.order.map((e) => root.getObjectByName(e.name));
    this.D = T.order.map(() => new THREE.Quaternion());
    this.R = T.order.map(() => new THREE.Quaternion());
    this.P = T.order.map(() => new THREE.Vector3());
  }
  /** Biped root: move (cm, FBX frame) and rotate relative to rest */
  root(offset, d) {
    const T = this.T;
    this.P[0].copy(T.P0[0]).add(offset);
    this.bone[0].position.copy(this.P[0]);
    this.D[0].copy(d);
    this.R[0].multiplyQuaternions(d, T.W0[0]);
    this.bone[0].quaternion.copy(this.R[0]);
  }
  /** joint position from the already posed parent */
  pos(i) { const p = this.T.parent[i]; return this.P[i].copy(this.T.t[i]).applyQuaternion(this.R[p]).add(this.P[p]); }
  /** world-frame rotation delta for bone i (parent must be posed) */
  rot(i, d) {
    const p = this.T.parent[i];
    this.D[i].copy(d);
    this.R[i].multiplyQuaternions(this.D[i], this.T.W0[i]);
    this.bone[i].quaternion.copy(this.R[p]).conjugate().multiply(this.R[i]);
  }
  set(i, d) { this.pos(i); this.rot(i, d); }
  /** follow the parent rigidly, plus an optional extra rotation in the rest frame */
  follow(i, extra) {
    _qc.copy(this.D[this.T.parent[i]]);
    if (extra) _qc.multiply(extra);
    this.set(i, _qc);
  }
  /** delta that turns bone i (on top of `base`) to point along `dir` */
  aim(out, i, base, dir) {
    _v1.copy(this.T.dir[i]).applyQuaternion(base);
    _qb.setFromUnitVectors(_v1, dir);
    return out.multiplyQuaternions(_qb, base);
  }
  /** two-bone IK: a (thigh/upper arm) -> b -> end c reaches `target`; `hint` bends the middle joint */
  limb(a, b, c, target, hint, endD) {
    const T = this.T;
    const A = this.pos(a);
    const L1 = T.len[a], L2 = T.len[b];
    _d.subVectors(target, A);
    const d = clamp(_d.length(), Math.abs(L1 - L2) + 0.5, (L1 + L2) * 0.999);
    _u.copy(_d).normalize();
    const ca = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
    _w.copy(hint).addScaledVector(_u, -hint.dot(_u));
    if (_w.lengthSq() < 1e-6) _w.set(0, 0, 1).addScaledVector(_u, -_u.z);
    _w.normalize();
    _k.copy(A).addScaledVector(_u, L1 * ca).addScaledVector(_w, L1 * sa);
    _dir.subVectors(_k, A).normalize();
    this.aim(_qa, a, this.D[T.parent[a]], _dir);
    this.rot(a, _qa);
    this.pos(b);
    _e.copy(A).addScaledVector(_u, d);
    _dir.subVectors(_e, _k).normalize();
    this.aim(_qa, b, this.D[a], _dir);
    this.rot(b, _qa);
    this.pos(c);
    this.rot(c, endD || this.D[b]);
  }
  /** hand position + pointing direction of the hand (for props) */
  handFrame(i, outPos, outDir) {
    outDir.copy(this.T.dir[i]).applyQuaternion(this.D[i]);
    outPos.copy(this.P[i]).addScaledVector(outDir, this.T.len[i] * 0.75);
  }
}

const HINT_KNEE = { L: new THREE.Vector3(0.15, 0, 1), R: new THREE.Vector3(-0.15, 0, 1) };
const _hint = new THREE.Vector3();

/** spine + head: shared by every pose. pitch > 0 bends forward, roll > 0 leans to the avatar's right */
function torso(Ps, I, pitch, roll, twist, headPitch, headYaw, headRoll, breathe = 0) {
  Ps.follow(I.Pelvis);
  Ps.follow(I.Spine, qe(_qb, pitch * 0.4, twist * 0.3, roll * 0.4));
  Ps.follow(I.Spine1, qe(_qb, pitch * 0.32 + breathe * 0.012, twist * 0.3, roll * 0.32));
  Ps.follow(I.Spine2, qe(_qb, pitch * 0.28 - breathe * 0.02, twist * 0.4, roll * 0.28));
  Ps.follow(I.Neck, qe(_qb, headPitch * 0.4, headYaw * 0.4, headRoll * 0.4));
  Ps.follow(I.Head, qe(_qb, headPitch * 0.6, headYaw * 0.6, headRoll * 0.6));
  // clavicles ride with the chest, not the neck
  for (const s of LR) Ps.set(I[BK[s].Clavicle], Ps.D[I.Spine2]);
}

/** hand target relative to the shoulder, in the chest frame */
function chestPoint(Ps, I, shoulder, x, y, z, out) {
  return out.set(x, y, z).applyQuaternion(Ps.D[I.Spine2]).add(shoulder);
}

// ---------------------------------------------------------------------------
// skiing pose: Ayaz Ata and the skier NPC
// ---------------------------------------------------------------------------
function skiPose(inst, st, t, poles) {
  const { pose: Ps, T } = inst, I = T.idx;
  const sp = st.speed, ground = 1 - st.air;
  const c = clamp01(Math.max(st.crouch, st.grab * 0.9, st.crash * 0.85, st.air * 0.5) + sp * 0.1);
  const breathe = Math.sin(t * 2.2) * (1 - sp);
  const lean = st.lean;
  // hips down and back, a little into the turn; knees solve to the planted feet
  _off.set(-lean * 4, -c * 24 + breathe * 0.25 - st.crash * 6, -c * 8);
  Ps.root(_off, qe(_qa, c * 0.24 + st.crash * 0.2, 0, lean * 0.1));
  const pitch = 0.1 + c * 0.42 + sp * 0.12 + st.grab * 0.35 + st.crash * 0.35 - st.air * 0.08;
  const total = c * 0.24 + pitch;
  torso(Ps, I, pitch, lean * 0.32 + st.crash * 0.35, -lean * 0.12, -total * 0.8 + st.crash * 0.9, lean * 0.18, -lean * 0.1 + st.crash * 0.3, breathe);
  for (const s of LR) Ps.limb(I[BK[s].Thigh], I[BK[s].Calf], I[BK[s].Foot], T.P0[I[BK[s].Foot]], HINT_KNEE[s], IDENT);

  // arms: poles in front of the hips, rhythm with speed; balance in the air; grab; wave; slump
  st.phase += st.dt * (2.4 + 2.6 * sp);
  const swing = Math.sin(st.phase) * Math.min(1, sp * 5) * (0.5 - 0.3 * sp) * ground * (1 - st.crash);
  for (const s of LR) {
    const sg = s === 'L' ? 1 : -1;
    const sh = Ps.pos(I[BK[s].UpperArm]);
    chestPoint(Ps, I, sh, sg * 7, -36 + swing * sg * 4, 25 + swing * sg * 9 - sp * 4, _tg);
    chestPoint(Ps, I, sh, sg * 24, -20, 20, _tg2); _tg.lerp(_tg2, st.air);
    chestPoint(Ps, I, sh, sg * 12, -48, 6, _tg2); _tg.lerp(_tg2, st.crash);
    _hint.set(sg * 0.55, -0.25, -1);
    if (s === 'R' && st.grab > 0.01) {
      _tg2.set(T.lm.R_Foot.x - 3, 14, T.lm.R_Toe0.z + 12);
      _tg.lerp(_tg2, st.grab);
      _hint.lerp(_h.set(-0.7, 0.4, -0.4), st.grab);
    }
    const wv = s === 'L' ? st.waveL : st.waveR;
    if (wv > 0.01) {
      _tg2.set(sh.x + sg * (15 + Math.sin(t * 9) * 7), sh.y + 42, sh.z + 8);
      _tg.lerp(_tg2, wv);
      _hint.lerp(_h.set(sg, -0.6, 0.2), wv);
    }
    Ps.limb(I[BK[s].UpperArm], I[BK[s].Forearm], I[BK[s].Hand], _tg, _hint, null);
    // pole: from the fist toward the snow behind; raised when waving
    const pole = poles[s];
    if (!pole) continue;
    Ps.handFrame(I[BK[s].Hand], _h, _h2);
    _dir.set(sg * 0.16, -1, -0.45 - sp * 0.9);
    _dir.lerp(_tg2.set(sg * 0.3, -0.55, -1), st.air);
    _dir.lerp(_tg2.set(sg * 0.7, -0.3, -0.6), st.crash);
    if (wv > 0.01) _dir.lerp(_tg2.set(sg * 0.2, 1, 0.1), wv);
    _dir.normalize();
    const minY = -T.lift + 1.5, Lp = 112;
    if (_h.y + _dir.y * Lp < minY) {
      _dir.y = (minY - _h.y) / Lp;
      const hl = Math.hypot(_dir.x, _dir.z) || 1, k = Math.sqrt(Math.max(0, 1 - _dir.y * _dir.y)) / hl;
      _dir.x *= k; _dir.z *= k;
    }
    pole.position.copy(_h);
    pole.quaternion.setFromUnitVectors(DOWN, _dir);
  }
}

/** smoothing of the rider state, shared by Ayaz Ata and the skier NPC */
function smoothRider(st, dt, s) {
  const k = 1 - Math.exp(-dt * 12);
  st.dt = dt;
  st.speed += (clamp01(s.speed01 ?? 0) - st.speed) * k;
  st.lean += (clamp(s.lean ?? 0, -1, 1) - st.lean) * k;
  st.crouch += (clamp01(s.crouch ?? 0) - st.crouch) * k;
  st.grab += ((s.grab ? 1 : 0) - st.grab) * k;
  st.waveL += ((s.wave ? 1 : 0) - st.waveL) * k;
  st.waveR += ((s.waveR ? 1 : 0) - st.waveR) * k;
  st.air += ((s.airborne ? 1 : 0) - st.air) * k;
  st.crash += ((s.crashed ? 1 : 0) - st.crash) * (1 - Math.exp(-dt * 7));
}

export function createAyazAta() {
  const inst = instantiate('ayaz');
  const { group, root, T } = inst;
  group.name = 'AyazAta';
  group.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  const find = (n) => root.getObjectByName(n);
  const B = (k) => inst.pose.bone[T.idx[k]];
  const poles = { L: find('hum_poleL'), R: find('hum_poleR') };
  const sack = find('hum_sack'), puppyInBag = find('hum_puppy');
  const parts = {
    skis: find('hum_skis'), hips: B('Pelvis'), body: B('Spine2'), head: B('Head'), beard: find('hum_beard'), hat: find('hum_hat'),
    sack, puppyInBag, armL: B('L_UpperArm'), armR: B('R_UpperArm'), poleL: poles.L, poleR: poles.R, legL: B('L_Thigh'), legR: B('R_Thigh'),
  };
  const st = { speed: 0, lean: 0, crouch: 0, grab: 0, waveL: 0, waveR: 0, crash: 0, air: 0, phase: 0, dt: 0 };
  function update(dt = 0, s = {}) {
    dt = clamp(dt, 0, 0.1);
    touch(inst);
    const t = s.t ?? 0;
    smoothRider(st, dt, s);
    skiPose(inst, st, t, poles);
    // sack bounces with speed and lifts in the air
    const ground = 1 - st.air, sp = st.speed;
    sack.rotation.x = Math.sin(t * 11 + 0.7) * 0.06 * sp * ground - st.air * 0.12;
    sack.rotation.z = -st.lean * 0.08;
    if (puppyInBag.visible) puppyInBag.rotation.z = Math.sin(t * 3) * 0.18;
  }
  update(0, {});
  return { group, parts, update };
}

export function createNPC(kind = 'skier') {
  const role = NPC_KINDS.includes(kind) ? kind : 'skier';
  const inst = instantiate(role);
  const { group, T, root } = inst;
  group.name = `NPC_${role}`;
  const seed = Math.random() * 20;
  const st = { happy: 0, talk: 0, speed: 0, lean: 0, crouch: 0, grab: 0, waveL: 0, waveR: 0, crash: 0, air: 0, phase: seed, dt: 0 };
  const poles = { L: root.getObjectByName('hum_poleL'), R: root.getObjectByName('hum_poleR') };
  const skier = role === 'skier';
  function update(dt = 0, s = {}) {
    dt = clamp(dt, 0, 0.1);
    touch(inst);
    const t = (s.t ?? 0) + seed;
    const k = 1 - Math.exp(-dt * 8);
    st.happy += ((s.happy ? 1 : 0) - st.happy) * k;
    st.talk += ((s.talking ? 1 : 0) - st.talk) * k;
    if (skier) {
      smoothRider(st, dt, { speed01: 0.35, crouch: 0.3, wave: s.happy, waveR: s.happy });
      skiPose(inst, st, t, poles);
    } else standPose(inst, st, t);
  }
  update(0, {});
  return { group, update };
}

/** standing NPC: breathing, small weight shifts; happy = hops with both arms up; talking = nods + gestures */
function standPose(inst, st, t) {
  const { pose: Ps, T } = inst, I = T.idx;
  const h = st.happy, tk = st.talk;
  const hop = h * Math.abs(Math.sin(t * 6.5));
  const jump = hop * 15, dip = h * (1 - Math.abs(Math.sin(t * 6.5))) * 5;
  const br = Math.sin(t * 2.1);
  const sway = Math.sin(t * 0.55) * (1 - h);
  _off.set(sway * 1.5, jump - dip + br * 0.15, 0);
  Ps.root(_off, qe(_qa, 0, Math.sin(t * 0.3) * 0.05, -sway * 0.03));
  torso(Ps, I, 0.03 - h * 0.08 + br * 0.01, sway * 0.04, Math.sin(t * 0.4) * 0.06,
    tk * Math.sin(t * 9) * 0.12 - h * 0.18 + Math.sin(t * 0.7) * 0.04,
    tk * Math.sin(t * 2.7) * 0.22 + Math.sin(t * 0.45) * 0.14,
    Math.sin(t * 1.3) * 0.04, br);
  for (const s of LR) {
    _tg.copy(T.P0[I[BK[s].Foot]]); _tg.y += jump;
    Ps.limb(I[BK[s].Thigh], I[BK[s].Calf], I[BK[s].Foot], _tg, HINT_KNEE[s], IDENT);
  }
  for (const s of LR) {
    const sg = s === 'L' ? 1 : -1;
    const sh = Ps.pos(I[BK[s].UpperArm]);
    chestPoint(Ps, I, sh, sg * 5.5, -50, 3 + br * 0.6, _tg);
    _hint.set(sg * 0.35, 0, -1);
    if (s === 'R' && tk > 0.01) {
      chestPoint(Ps, I, sh, -4 + Math.sin(t * 3.1) * 4, -30 + Math.sin(t * 5) * 4, 26 + Math.cos(t * 3.7) * 4, _tg2);
      _tg.lerp(_tg2, tk);
    }
    if (h > 0.01) {
      _tg2.set(sh.x + sg * (17 + Math.sin(t * 12 + sg) * 7), sh.y + 40, sh.z + 7);
      _tg.lerp(_tg2, h);
      _hint.lerp(_h.set(sg, -0.6, 0.1), h);
    }
    Ps.limb(I[BK[s].UpperArm], I[BK[s].Forearm], I[BK[s].Hand], _tg, _hint, null);
  }
}
