// Bake the real Zailiysky Alatau around Shymbulak into one compact heightfield asset.
// Data: AWS Open Data «Terrain Tiles» (Terrarium PNG, derived from SRTM / NASA and others, open with attribution):
//   https://registry.opendata.aws/terrain-tiles/   https://github.com/tilezen/joerd/blob/master/docs/attribution.md
// The tiles are cached in a scratch folder outside the repo (TILE_DIR or the OS temp dir) and never committed.
//
//   node scripts/bake-terrain.mjs [out=public/terrain/shymbulak.bin]
//
// Output (little-endian): "AYTR", u16 version, u16 grids, f64 originLat, f64 originLon,
// then per grid: f32 east0, f32 north0, f32 cell, u16 nx, u16 ny; then each grid's Int16 heights (m), rows south->north.
// Local metres: x = east, y = north of the origin (the Talgar Pass, top of Combi-2; docs/MAPS.md A.1 N1).
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import path from 'node:path';

const OUT = process.argv[2] || 'public/terrain/shymbulak.bin';
const TILE_DIR = process.env.TILE_DIR || path.join(tmpdir(), 'ayaz-terrain-tiles');
const Z = 12;
// N1 = Medeu rink (43.1575 N, 77.0586 E) minus its OSM offset from N1 (-4249 m E, +4937 m N), docs/MAPS.md A.1
const LAT0 = 43.1131, LON0 = 77.1109;
const MX = 111320 * Math.cos((LAT0 * Math.PI) / 180), MY = 110574; // metres per degree here
// a fine grid over the resort and the Medeu gorge, a coarse one out to Pik Talgar and the Almaty plain
const GRIDS = [
  { east0: -7600, north0: -3200, cell: 40, nx: 266, ny: 291 },
  { east0: -26000, north0: -14000, cell: 150, nx: 321, ny: 254 },
];

mkdirSync(TILE_DIR, { recursive: true });

// ---- tiny PNG decoder (8-bit RGB/RGBA, not interlaced): enough for Terrarium tiles
function decodePNG(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let off = 8, w = 0, h = 0, ct = 0, depth = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off), type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); depth = data[8]; ct = data[9]; if (data[12]) throw new Error('interlaced PNG'); }
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (depth !== 8 || (ct !== 2 && ct !== 6)) throw new Error(`unsupported PNG (depth ${depth}, colour type ${ct})`);
  const bpp = ct === 6 ? 4 : 3, stride = w * bpp;
  const raw = inflateSync(Buffer.concat(idat));
  const out = new Uint8Array(w * h * bpp);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let i = 0; i < stride; i++) {
      const x = raw[src + i];
      const a = i >= bpp ? out[dst + i - bpp] : 0, b = y ? out[dst - stride + i] : 0, c = i >= bpp && y ? out[dst - stride + i - bpp] : 0;
      let v;
      if (f === 0) v = x; else if (f === 1) v = x + a; else if (f === 2) v = x + b; else if (f === 3) v = x + ((a + b) >> 1);
      else { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); }
      out[dst + i] = v & 255;
    }
  }
  return { w, h, bpp, px: out };
}

// ---- tiles
const tiles = new Map();
async function tile(x, y) {
  const key = x + '/' + y;
  if (tiles.has(key)) return tiles.get(key);
  const file = path.join(TILE_DIR, `${Z}-${x}-${y}.png`);
  if (!existsSync(file)) {
    const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${x}/${y}.png`;
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
    writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  }
  const png = decodePNG(readFileSync(file));
  const h = new Float32Array(256 * 256);
  for (let i = 0; i < 256 * 256; i++) { const o = i * png.bpp; h[i] = png.px[o] * 256 + png.px[o + 1] + png.px[o + 2] / 256 - 32768; }
  tiles.set(key, h);
  return h;
}
const N = 256 * 2 ** Z;
const merc = (lat, lon) => [((lon + 180) / 360) * N, ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * N];
async function pixel(px, py) {
  const tx = Math.floor(px / 256), ty = Math.floor(py / 256);
  return (await tile(tx, ty))[(py - ty * 256) * 256 + (px - tx * 256)];
}
async function heightAt(lat, lon) {
  const [fx, fy] = merc(lat, lon);
  const x = Math.floor(fx - 0.5), y = Math.floor(fy - 0.5), u = fx - 0.5 - x, v = fy - 0.5 - y;
  const a = await pixel(x, y), b = await pixel(x + 1, y), c = await pixel(x, y + 1), d = await pixel(x + 1, y + 1);
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}
const toLatLon = (e, n) => [LAT0 + n / MY, LON0 + e / MX];

// prefetch every tile the grids touch (a few in parallel)
let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
for (const g of GRIDS) for (const e of [g.east0, g.east0 + g.cell * g.nx]) for (const n of [g.north0, g.north0 + g.cell * g.ny]) {
  const [mx, my] = merc(...toLatLon(e, n));
  x0 = Math.min(x0, Math.floor(mx / 256) - 1); x1 = Math.max(x1, Math.floor(mx / 256) + 1);
  y0 = Math.min(y0, Math.floor(my / 256) - 1); y1 = Math.max(y1, Math.floor(my / 256) + 1);
}
const list = [];
for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) list.push([x, y]);
console.log(`tiles: ${list.length} at z${Z} (cache ${TILE_DIR})`);
for (let i = 0; i < list.length; i += 6) await Promise.all(list.slice(i, i + 6).map(([x, y]) => tile(x, y)));

// ---- resample into the local grids
const head = 4 + 2 + 2 + 16 + GRIDS.length * 16;
const body = GRIDS.reduce((a, g) => a + g.nx * g.ny * 2, 0);
const buf = Buffer.alloc(head + body);
buf.write('AYTR', 0, 'ascii'); buf.writeUInt16LE(1, 4); buf.writeUInt16LE(GRIDS.length, 6);
buf.writeDoubleLE(LAT0, 8); buf.writeDoubleLE(LON0, 16);
let o = 24;
for (const g of GRIDS) { buf.writeFloatLE(g.east0, o); buf.writeFloatLE(g.north0, o + 4); buf.writeFloatLE(g.cell, o + 8); buf.writeUInt16LE(g.nx, o + 12); buf.writeUInt16LE(g.ny, o + 14); o += 16; }
let lo = Infinity, hi = -Infinity;
for (const g of GRIDS) {
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
    const h = Math.round(await heightAt(...toLatLon(g.east0 + i * g.cell, g.north0 + j * g.cell)));
    lo = Math.min(lo, h); hi = Math.max(hi, h);
    buf.writeInt16LE(h, o); o += 2;
  }
}
mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, buf);
// sanity: real heights at the known nodes (SRTM via OpenTopoData in docs/MAPS.md A.1)
for (const [name, e, n, ref] of [['N1 Talgar Pass', 0, 0, 3186], ['N2 mid-station', -913, 629, 2830], ['N8 base', -2422, 1626, 2296], ['N9 Medeu gondola', -4824, 5516, 1620], ['N10 Medeu rink', -4249, 4937, 1695]]) {
  console.log(`${name.padEnd(18)} ${(await heightAt(...toLatLon(e, n))).toFixed(0)} m (MAPS.md ${ref} m)`);
}
console.log(`wrote ${OUT}: ${(buf.length / 1024).toFixed(0)} KB, heights ${lo}..${hi} m`);
