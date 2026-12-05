// Single source of colour for the whole game. A warm toy diorama on Shymbulak at dusk.
// Rule: models and shaders take colours from here, never raw hex elsewhere.
import * as THREE from 'three';

export const PAL = {
  // snow & ice: creamy where the low sun hits, lavender in the shade
  snow: 0xfff3e2,        // warm cream snow
  snowShade: 0xb8acd8,   // lavender shadow side
  snowDeep: 0x9d90c6,
  ice: 0xbfe3ef,

  // painted sky (Sky.js lerps dusk -> night): amber horizon, rose, violet, deep blue overhead
  skyTop: 0x232a66,
  skyMid: 0x7457a3,
  skyRose: 0xea8f98,
  skyHorizon: 0xffb47c,
  skyNightTop: 0x080a22,
  skyNightMid: 0x1d1a4c,
  skyNightRose: 0x3b2c5e,
  skyNightHorizon: 0x5a3f6e,
  skyDayTop: 0x6b9ede,
  skyDayHorizon: 0xffe2c6,
  sunGlow: 0xffc27a,
  cloudLit: 0xffb99a,
  cloudShade: 0x8a6aa8,
  fog: 0xa17fae,         // violet haze in the middle distance
  fogFar: 0xf0a882,      // amber haze at the horizon (fog warms with distance)
  fogNight: 0x2b2554,
  fogDay: 0xd9cbe6,
  moon: 0xfff4d6,
  starlight: 0xf1f0ff,

  // light: golden key, violet shade, amber bounce (the toon ramp in this file bands them)
  keyGold: 0xffd4a2,
  keyMoon: 0xaab0ff,
  keyDay: 0xfff0dc,
  shadeSky: 0x9585d6,    // hemisphere sky: what the shadows are made of
  shadeGround: 0xd88d66, // hemisphere ground: warm bounce from the lit snow
  shadeSkyNight: 0x3e3780,
  shadeGroundNight: 0x47303e,
  shadeSkyDay: 0xa9b6ec,
  ink: 0x4a2c4e,         // soft plum ink of the outlines
  gradeShadow: 0x6a54a6, // final grade: violet lift in the darks
  gradeHigh: 0xffcf96,   // final grade: amber in the lights

  // nature
  spruceDark: 0x1f4a3d,
  spruce: 0x2c6150,
  spruceLight: 0x3d7a5f,
  trunk: 0x5a3b2a,
  rock: 0x6b6f7a,
  rockDark: 0x4a4e58,
  mountainFar: 0x5b6b8c,
  mountainNear: 0x7d8cab,
  mountainSnow: 0xf2e2e6,
  mountainRock: 0x3a3352,
  // real-place tones measured from photos (docs/MAPS.md A.8)
  talgarRock: 0x343743,  // Talgar scree and rock bands
  juniper: 0x22382c,     // low juniper scrub
  earth: 0x6c574c,       // thin snow over ground below ~2000 m
  canopy: 0xe0692b,      // orange sponsor canopy at the lift stations

  // wood & buildings
  wood: 0x8a5a3b,
  woodLight: 0xb07a4f,
  woodDark: 0x5e3a26,
  roofRed: 0xb8413a,
  roofGreen: 0x3f6b55,
  stone: 0x9a948c,
  felt: 0xe9dcc3,        // yurt felt (kiiz)
  feltOrnament: 0xb8413a,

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
  uiPaper: 0xfff3df,
  uiPaperDeep: 0xf6dfbd,
  uiBrown: 0x3b2417,
  uiMuted: 0x6b4630,
  uiAmberDeep: 0xa8551f,
};

// ---------------------------------------------------------------------------------------------
// Storybook shading for every lit material (MeshStandard / Physical / Lambert): the diffuse term
// is banded into shade -> half-tone -> light, a warm rim lights the silhouettes, highlights are
// small crisp toy-plastic spots, metals read as painted. Installed once into three's shader
// chunks, so mat(), the snow, the trees and the people (Rocketbox textures included) share it.
// A material can opt out of the rim with defines: { TOON_NO_RIM: '' } (the terrain does).
// ---------------------------------------------------------------------------------------------
const FOG_RATIO = (() => { const n = new THREE.Color(PAL.fog), f = new THREE.Color(PAL.fogFar); return new THREE.Color(f.r / n.r, f.g / n.g, f.b / n.b); })();
const glslColor = (c) => `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;

const TOON_FN = /* glsl */`
#ifndef TOON_RAMP_FN
#define TOON_RAMP_FN
float toonRamp( float x ) {
	// a soft terminator, a half-tone band, then full light
	return 0.5 * smoothstep( -0.04, 0.05, x ) + 0.5 * smoothstep( 0.16, 0.26, x );
}
float toonRim( vec3 n, vec3 v, vec3 l ) {
	float fres = 1.0 - saturate( dot( n, v ) );
	return smoothstep( 0.55, 0.78, fres ) * smoothstep( -0.25, 0.3, dot( n, l ) );
}
#endif
`;

let toonInstalled = false;
export function installToonLighting() {
  if (toonInstalled) return;
  toonInstalled = true;
  const C = THREE.ShaderChunk;
  const NL = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );';
  const IRR = /vec3 irradiance = dotNL \* directLight\.color;/;
  const RIM = /* glsl */`
	#ifndef TOON_NO_RIM
		reflectedLight.directDiffuse += directLight.color * toonRim( geometryNormal, geometryViewDir, directLight.direction ) * 0.16;
	#endif`;
  const ok = (chunk) => chunk.includes(NL) && IRR.test(chunk);
  if (!ok(C.lights_physical_pars_fragment) || !ok(C.lights_lambert_pars_fragment)) {
    console.warn('toon lighting: three.js light chunks changed, keeping the default shading');
    return;
  }
  for (const name of ['lights_physical_pars_fragment', 'lights_lambert_pars_fragment']) {
    C[name] = TOON_FN + C[name].replace(IRR, `vec3 irradiance = toonRamp( dot( geometryNormal, directLight.direction ) ) * directLight.color;${RIM}`);
  }
  // crisp toy highlights: the GGX lobe becomes a small even spot, matte surfaces get none
  C.lights_physical_pars_fragment = C.lights_physical_pars_fragment.replace(
    'reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;',
    `{ float sl = dot( specularBRDF, vec3( 0.3333 ) );
	reflectedLight.directSpecular += irradiance * specularBRDF / max( sl, 1e-3 ) * smoothstep( 0.32, 0.42, sl ) * 0.55 * material.multiScatteringCompensation; }`,
  );
  // metals read as painted toy metal
  C.metalnessmap_fragment = C.metalnessmap_fragment.replace('float metalnessFactor = metalness;', 'float metalnessFactor = metalness * 0.35;');
  // the haze warms with distance: violet in the middle distance, amber where it meets the sky
  C.fog_fragment = C.fog_fragment.replace(
    'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );',
    `gl_FragColor.rgb = mix( gl_FragColor.rgb, mix( fogColor, fogColor * ${glslColor(FOG_RATIO)}, smoothstep( 0.4, 1.0, fogFactor ) ), fogFactor );`,
  );
}
/** colour the far fog reaches for a given near fog colour (keeps the sky horizon in step with the haze) */
export function fogFarOf(fogColor, out) {
  return out.setRGB(fogColor.r * FOG_RATIO.r, fogColor.g * FOG_RATIO.g, fogColor.b * FOG_RATIO.b);
}
installToonLighting();

const matCache = new Map();

/** Faceted toy material, cached by colour+options (shaded by the storybook ramp above). */
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (matCache.has(key)) return matCache.get(key);
  const rough = color === PAL.ice ? 0.35 : color === PAL.snow || color === PAL.fur || color === PAL.beard ? 0.92 : 0.8;
  const m = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: rough, metalness: 0, ...opts });
  matCache.set(key, m);
  return m;
}

/** Emissive (glowing) material: windows, lanterns, garlands. Bloom and the soft halos pick these up. */
export function glow(color, intensity = 2.2) {
  const key = 'glow' + color + intensity;
  if (matCache.has(key)) return matCache.get(key);
  const c = new THREE.Color(color).multiplyScalar(intensity);
  const m = new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
  m.userData.glow = color; // Halos.js hangs a soft warm halo on meshes with this mark
  matCache.set(key, m);
  return m;
}
