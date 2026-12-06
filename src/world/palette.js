// Single source of colour for the whole game. Cozy winter dusk on Shymbulak.
// Rule: models and shaders take colours from here, never raw hex elsewhere.
import * as THREE from 'three';

export const PAL = {
  // snow & ice
  snow: 0xf6f1e7,        // warm lit snow
  snowShade: 0xa9bad6,   // cool blue shadow side
  snowDeep: 0x8ea3c4,
  ice: 0xbfe3ef,

  // sky (dusk -> night is lerped in Sky.js)
  skyTop: 0x16213b,
  skyMid: 0x2f4a6d,
  skyHorizon: 0xf0b27a,
  skyNightTop: 0x070b18,
  skyNightHorizon: 0x2b3553,
  fog: 0x8d93a8,
  moon: 0xfff4d6,

  // nature
  spruceDark: 0x1f4a3d,
  spruce: 0x2c6150,
  spruceLight: 0x3d7a5f,
  trunk: 0x5a3b2a,
  rock: 0x6b6f7a,
  rockDark: 0x4a4e58,
  mountainFar: 0x5b6b8c,
  mountainNear: 0x7d8cab,
  // real-place tones measured from photos (docs/MAPS.md A.8)
  talgarRock: 0x343743,  // Talgar scree and rock bands
  juniper: 0x22382c,     // low juniper scrub
  earth: 0x6c574c,       // thin snow over ground below ~2000 m
  canopy: 0xe0692b,      // orange sponsor canopy at the lift stations
  // the real Zailiysky Alatau backdrop (src/world/Alatau.js)
  alpineSpruce: 0x1c3a33, // Tian Shan spruce forest on the north slopes, seen from afar
  foothill: 0x8a7458,    // dry grass and orchards under thin snow, Almaty foothills
  cityGlow: 0xff9d57,    // sodium haze over Almaty at night
  sodium: 0xffb067,      // street lights
  ledWhite: 0xd8ecff,    // new LED street lights and the floodlit runs
  damStone: 0x8d8479,    // the Medeu dam terraces
  piste: 0xe9e4da,       // groomed piste seen from the lifts

  // wood & buildings
  wood: 0x8a5a3b,
  woodLight: 0xb07a4f,
  woodDark: 0x5e3a26,
  roofRed: 0xb8413a,
  roofGreen: 0x3f6b55,
  stone: 0x9a948c,
  felt: 0xe9dcc3,        // yurt felt (kiiz)
  feltOrnament: 0xb8413a,
  // Burabay log cabins (docs/MAPS.md B.6: pine trunks, granite)
  logDark: 0x4f3626,     // weathered round logs
  logEnd: 0xa9825a,      // sawn log ends at the corners
  moss: 0x6f6a4e,        // moss caulking between the logs
  whitewash: 0xd3c8b2,   // the lime-washed stove
  // Karaganda: Soviet flat and panel blocks (docs/MAPS.md C.5)
  wallpaper: 0xe2c995,   // warm beige wallpaper
  wallpaperInk: 0xb08a52,
  carpetRed: 0x8e2b2b,   // the wall carpet field
  carpetNavy: 0x23304f,
  parquet: 0x9b6a3f,
  sofa: 0x7a6a3a,        // mustard-olive upholstery
  tvScreen: 0x16294a,    // a CRT showing a night sky
  champagne: 0x1f3a2a,   // the green bottle
  olivier: 0xf1e3b0,     // Olivier salad
  panelGrey: 0xb4b2ab,   // 5- and 9-storey panel blocks
  panelBeige: 0xc4b598,
  stalinka: 0xc79f5e,    // ochre Stalin-era blocks
  panelSeam: 0x8b877e,
  unlit: 0x000000,       // "off" in emissive masks (dark windows, walls)

  // light
  windowGlow: 0xffc56b,
  lantern: 0xffb347,
  fire: 0xff8a3d,
  garlandA: 0xff5a4f,
  garlandB: 0xffd166,
  garlandC: 0x4fd1c5,
  garlandD: 0x7bd88f,

  // Ayaz Ata (Kazakh Grandfather Frost): blue chapan, gold ornament, white fur
  chapan: 0x2b5aa8,
  chapanDark: 0x1e3f7a,
  ornament: 0xe8b04a,
  fur: 0xfbf8f2,
  skin: 0xf0c3a0,
  cheek: 0xe88f7a,
  beard: 0xfdfcf8,
  bag: 0xc8433b,
  ski: 0xd6453d,
  pole: 0x2a2a30,

  // Akshakar (Snow Maiden): ice blue + silver
  akshakar: 0x8fd3ea,
  silver: 0xdfe8f0,

  // gifts & pickups
  giftRed: 0xd6453d,
  giftGreen: 0x3f8f5a,
  giftGold: 0xe8b04a,
  giftTeal: 0x2f8f8f,
  ribbon: 0xfff1c9,
  tangerine: 0xff9a2e,
  tangerineLeaf: 0x3f8f5a,

  // ui (css mirrors these in style.css)
  uiInk: 0xfff7ea,
  uiWarm: 0xffc56b,
  uiNight: 0x16213b,
};

const matCache = new Map();

/** Faceted PBR material, cached by colour+options. */
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (matCache.has(key)) return matCache.get(key);
  // PBR everywhere: lit by the sun/moon and by the sky's image-based light
  const rough = color === PAL.ice ? 0.35 : color === PAL.snow || color === PAL.fur || color === PAL.beard ? 0.92 : 0.8;
  const m = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: rough, metalness: 0, ...opts });
  matCache.set(key, m);
  return m;
}

/** Emissive (glowing) material: windows, lanterns, garlands. Bloom picks these up. */
export function glow(color, intensity = 2.2) {
  const key = 'glow' + color + intensity;
  if (matCache.has(key)) return matCache.get(key);
  const c = new THREE.Color(color).multiplyScalar(intensity);
  const m = new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
  matCache.set(key, m);
  return m;
}
