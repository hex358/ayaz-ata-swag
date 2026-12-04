// Rebuild public/models/<role>/ from the Microsoft Rocketbox Avatar Library (MIT,
// https://github.com/microsoft/Microsoft-Rocketbox). Dev tool, needs ffmpeg.
//
//   1. download, per avatar, Assets/Avatars/<Group>/<Name>/Export/<Name>.fbx and the
//      Textures/*_color.tga + *_normal.tga (no specular) into <raw>/<Name>/
//      (files are in Git LFS: https://media.githubusercontent.com/media/microsoft/Microsoft-Rocketbox/master/<path>)
//   2. node scripts/rocketbox-textures.mjs <raw> public/models [role]
//
// Textures go down to 1024 px (JPEG; PNG where alpha is needed). Clothes are recoloured
// to the game palette keeping the original shading; skin is left alone.
import { readFileSync, writeFileSync, unlinkSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { PAL as GAME_PAL } from '../src/world/palette.js';

function readTGA(path) {
  const b = readFileSync(path);
  const idLen = b[0], cmapType = b[1], type = b[2];
  const w = b.readUInt16LE(12), h = b.readUInt16LE(14), bpp = b[16], desc = b[17];
  if (cmapType !== 0) throw new Error('colour-mapped TGA not supported ' + path);
  const ch = bpp / 8;
  const n = w * h;
  const out = new Uint8Array(n * 4);
  let p = 18 + idLen;
  const put = (i, o) => {
    if (ch === 1) { out[o] = out[o + 1] = out[o + 2] = b[i]; out[o + 3] = 255; }
    else { out[o] = b[i + 2]; out[o + 1] = b[i + 1]; out[o + 2] = b[i]; out[o + 3] = ch === 4 ? b[i + 3] : 255; }
  };
  if (type === 2 || type === 3) {
    for (let k = 0; k < n; k++, p += ch) put(p, k * 4);
  } else if (type === 10 || type === 11) {
    let k = 0;
    while (k < n) {
      const hdr = b[p++];
      const cnt = (hdr & 0x7f) + 1;
      if (hdr & 0x80) { for (let j = 0; j < cnt; j++) put(p, (k + j) * 4); p += ch; }
      else { for (let j = 0; j < cnt; j++) { put(p, (k + j) * 4); p += ch; } }
      k += cnt;
    }
  } else throw new Error('TGA type ' + type);
  // origin: bit 5 set = top-left; otherwise bottom-left -> flip to top-down
  if (!(desc & 0x20)) {
    const row = w * 4, tmp = new Uint8Array(row);
    for (let y = 0; y < h / 2; y++) {
      const a = y * row, c = (h - 1 - y) * row;
      tmp.set(out.subarray(a, a + row)); out.copyWithin(a, c, c + row); out.set(tmp, c);
    }
  }
  return { w, h, ch, data: out };
}

function resize(img, W, H) {
  if (img.w === W && img.h === H) return img;
  const out = new Uint8Array(W * H * 4);
  const fx = img.w / W, fy = img.h / H;
  for (let y = 0; y < H; y++) {
    const y0 = Math.floor(y * fy), y1 = Math.max(y0 + 1, Math.floor((y + 1) * fy));
    for (let x = 0; x < W; x++) {
      const x0 = Math.floor(x * fx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * fx));
      let r = 0, g = 0, bl = 0, a = 0, c = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
        const i = (yy * img.w + xx) * 4;
        r += img.data[i]; g += img.data[i + 1]; bl += img.data[i + 2]; a += img.data[i + 3]; c++;
      }
      const o = (y * W + x) * 4;
      out[o] = r / c; out[o + 1] = g / c; out[o + 2] = bl / c; out[o + 3] = a / c;
    }
  }
  return { w: W, h: H, ch: img.ch, data: out };
}

/** fmt: 'jpg' | 'png' (rgba) */
function writeImage(img, path, fmt = 'jpg', q = 3) {
  const tmp = path + '.raw';
  writeFileSync(tmp, img.data);
  const args = ['-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${img.w}x${img.h}`, '-i', tmp];
  if (fmt === 'jpg') args.push('-pix_fmt', 'yuvj444p', '-q:v', String(q), path);
  else args.push('-pix_fmt', 'rgba', '-compression_level', '9', path);
  execFileSync('ffmpeg', args);
  unlinkSync(tmp);
}

// ---- colour helpers -------------------------------------------------------
function rgb2hsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 1e-6) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return [h, mx === 0 ? 0 : d / mx, mx];
}


const [rawRoot, outRoot, only] = process.argv.slice(2);
const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const PAL = Object.fromEntries(Object.entries(GAME_PAL).map(([k, v]) => [k, hex(v)]));
const lum = (r, g, b) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const inRect = (u, v, [u0, v0, u1, v1]) => u >= u0 && u <= u1 && v >= v0 && v <= v1;

/** paint: target colour keeps the source shading (luminance ratio), blended by weight w */
function tint(d, i, target, ref, w, gain = 1) {
  if (w <= 0) return;
  const L = lum(d[i], d[i + 1], d[i + 2]);
  const k = Math.min(1.6, (L / ref) * gain);
  for (let c = 0; c < 3; c++) {
    const v = Math.min(255, target[c] * k);
    d[i + c] = d[i + c] * (1 - w) + v * w;
  }
}

// --- recolour rules per role (u,v in 0..1, v down) ------------------------------
const RULES = {
  // Ayaz Ata: tweed jacket -> blue chapan, trousers -> dark blue, shirt -> white fur, hands -> white mittens
  ayaz: {
    body(d, u, v, i) {
      const [h, s, val] = rgb2hsv(d[i], d[i + 1], d[i + 2]);
      const hand = inRect(u, v, [0, 0.76, 0.3, 1]) || inRect(u, v, [0.7, 0.76, 1, 1]);
      if (hand) { if (val > 0.08) tint(d, i, PAL.chapanDark, 0.55, 1, 0.95); return; }
      const shoes = inRect(u, v, [0.22, 0.83, 0.78, 1]) && val < 0.3;
      if (shoes) return;
      const redShirt = (h > 320 || h < 22) && s > 0.32 && val > 0.12;
      if (redShirt) { tint(d, i, PAL.fur, 0.32, 1, 0.95); return; }
      const trousers = (inRect(u, v, [0, 0, 0.34, 0.44]) || inRect(u, v, [0.66, 0, 1, 0.44]));
      if (trousers) { tint(d, i, PAL.chapanDark, 0.09, 1, 0.6); return; }
      // everything else on the clothes (tweed, socks) -> chapan blue
      if (val > 0.04) tint(d, i, PAL.chapan, 0.33, smooth(0.35, 0.22, s), 0.62);
    },
  },
  // apa: olive coat -> warm red-brown wool
  apa: {
    body(d, u, v, i) {
      const [h, s] = rgb2hsv(d[i], d[i + 1], d[i + 2]);
      const hand = inRect(u, v, [0, 0, 0.2, 0.3]) || inRect(u, v, [0.8, 0, 1, 0.3]);
      if (hand) return;
      if (h > 32 && h < 80 && s > 0.15) tint(d, i, PAL.roofRed, 0.28, 0.92, 0.46);
    },
  },
  // Akshakar: brown dress -> ice blue, legs -> white tights, boots + belt -> silver
  akshakar: {
    body(d, u, v, i) {
      const [h, s, val] = rgb2hsv(d[i], d[i + 1], d[i + 2]);
      const hand = inRect(u, v, [0, 0, 0.2, 0.24]) || inRect(u, v, [0.8, 0, 1, 0.24]);
      if (hand) return;
      const neck = inRect(u, v, [0.42, 0.48, 0.58, 0.64]) && val > 0.45 && s > 0.15;
      if (neck) return;
      const boots = v > 0.84 && (u < 0.33 || u > 0.67);
      if (boots) { tint(d, i, PAL.silver, 0.2, 1, 0.75); return; }
      const legs = (inRect(u, v, [0, 0.58, 0.34, 0.86]) || inRect(u, v, [0.66, 0.58, 1, 0.86])) && val > 0.3 && s > 0.12;
      if (legs) { tint(d, i, PAL.silver, 0.55, 1, 0.92); return; }
      const belt = inRect(u, v, [0, 0.28, 0.34, 0.38]) || inRect(u, v, [0.66, 0.28, 1, 0.38]);
      if (belt) { tint(d, i, PAL.silver, 0.12, 1, 0.7); return; }
      if (val > 0.03) tint(d, i, PAL.akshakar, 0.17, 1, 0.78);
    },
  },
  // skier: jeans -> dark ski pants
  skier: {
    body(d, u, v, i) {
      if (inRect(u, v, [0, 0, 0.32, 0.43]) || inRect(u, v, [0.68, 0, 1, 0.43])) tint(d, i, PAL.pole, 0.2, 1, 1.0);
    },
  },
  // girl: magenta t-shirt -> warm red
  girl: {
    body(d, u, v, i) {
      const [h, s] = rgb2hsv(d[i], d[i + 1], d[i + 2]);
      if (h > 270 && h < 345 && s > 0.35) tint(d, i, PAL.giftRed, 0.3, 1, 0.9);
    },
  },
  boy: {},
  miner: {},
};

const ROLES = {
  ayaz: { src: 'Male_Adult_03', id: 'm004', extra: ['opacity'] },
  apa: { src: 'Female_Adult_06', id: 'f202', extra: ['opacity'] },
  akshakar: { src: 'Female_Adult_11', id: 'f011', extra: ['opacity'] },
  boy: { src: 'Male_Child_01', id: 'cm001', extra: [] },
  girl: { src: 'Female_Child_01', id: 'cf001', extra: [] },
  miner: { src: 'Construction_Male_02', id: 'm101', extra: ['helmet'] },
  skier: { src: 'Male_Adult_17', id: 'm022', extra: [] },
};

function apply(img, fn) {
  const { w, h, data } = img;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) fn(data, (x + 0.5) / w, (y + 0.5) / h, (y * w + x) * 4);
}

for (const [role, R] of Object.entries(ROLES)) {
  if (only && only !== role) continue;
  const dir = `${outRoot}/${role}`;
  mkdirSync(dir, { recursive: true });
  const src = `${rawRoot}/${R.src}`;
  copyFileSync(`${src}/${R.src}.fbx`, `${dir}/${role}.fbx`);
  for (const part of ['body', 'head', ...R.extra]) {
    for (const kind of ['color', 'normal']) {
      const f = `${src}/${R.id}_${part}_${kind}.tga`;
      if (!existsSync(f)) continue;
      const img = readTGA(f);
      const W = Math.min(1024, img.w);
      const s = resize(img, W, Math.round((img.h * W) / img.w));
      const rule = RULES[role] && RULES[role][part];
      if (kind === 'color' && rule) apply(s, rule);
      if (part === 'opacity' && kind === 'color') writeImage(s, `${dir}/${part}.png`, 'png');
      else writeImage(s, `${dir}/${part}_${kind}.jpg`, 'jpg', kind === 'normal' ? 4 : 3);
      console.log(role, part, kind, s.w + 'x' + s.h);
    }
  }
}
