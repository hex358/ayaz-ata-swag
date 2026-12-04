// Model gallery: every model from world/models.js on snow under dusk light.
// URL params: ?bloom=0 disables bloom, ?pixel=3 renders chunky pixels,
// ?focus=<name> frames one shot (see SHOTS below), ?labels=0 hides labels.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { PAL, mat } from './world/palette.js';
import * as M from './world/models.js';

const params = new URLSearchParams(location.search);
const BLOOM = params.get('bloom') !== '0';
const PIXEL = Math.max(1, Number(params.get('pixel') || 1));
const LABELS = params.get('labels') !== '0';
const css = (c) => '#' + new THREE.Color(c).getHexString();

document.body.style.background = css(PAL.skyTop);
document.getElementById('hud').style.color = css(PAL.uiInk);

// --- renderer / scene ---------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: PIXEL === 1, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2) / PIXEL);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
if (PIXEL > 1) renderer.domElement.classList.add('pixel');
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(PAL.skyMid);
scene.fog = new THREE.Fog(PAL.fog, 120, 320);

const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 500);
camera.position.set(0, 42, 92);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0, 4);
controls.enableDamping = true;

scene.add(new THREE.HemisphereLight(PAL.ice, PAL.snowShade, 1.25));
const sun = new THREE.DirectionalLight(PAL.skyHorizon, 2.0);
sun.position.set(-40, 34, 36);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 200 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.03;
scene.add(sun);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), mat(PAL.snow));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.7, 0.55, 0.92);
if (BLOOM) composer.addPass(bloom);
composer.addPass(new OutputPass());

// --- entries ---------------------------------------------------------------------
const entries = [];
const labelRoot = document.getElementById('labels');
const box3 = new THREE.Box3();

function countTris(obj) {
  let tris = 0, meshes = 0;
  obj.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    const g = o.geometry;
    tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
  });
  return { tris: Math.round(tris), meshes };
}

/** Lay entries out in rows along X. faceCamera rotates -Z-facing models to +Z. */
function row(z, items, gap = 1.4) {
  const built = items.map((it) => {
    const obj = it.obj;
    if (it.faceCamera) obj.rotation.y = Math.PI;
    if (it.lift) obj.position.y = it.lift;
    box3.setFromObject(obj);
    const size = box3.getSize(new THREE.Vector3());
    return { ...it, width: Math.max(size.x, it.minWidth ?? 0) };
  });
  const total = built.reduce((s, b) => s + b.width + gap, -gap);
  let x = -total / 2;
  for (const b of built) {
    b.obj.position.x = x + b.width / 2;
    b.obj.position.z = z;
    x += b.width + gap;
    scene.add(b.obj);
    const stats = countTris(b.full ?? b.obj);
    const el = document.createElement('div');
    el.className = 'lbl';
    el.style.color = css(PAL.uiNight);
    el.style.background = css(PAL.uiWarm);
    el.textContent = `${b.name} · ${stats.tris}▲`;
    if (!LABELS) el.classList.add('hide');
    labelRoot.appendChild(el);
    entries.push({ ...b, ...stats, el });
  }
}

const ayaz = (state, extra = {}) => {
  const a = M.createAyazAta();
  if (extra.puppy) a.parts.puppyInBag.visible = true;
  return { obj: a.group, update: (dt, t) => a.update(dt, { t, ...state(t) }), api: a };
};
const npc = (kind) => {
  const n = M.createNPC(kind);
  return { name: kind, obj: n.group, faceCamera: true, update: (dt, t) => n.update(dt, { t, happy: kind === 'boy' || kind === 'girl' ? Math.sin(t * 0.7) > 0 : false, talking: kind === 'apa' || kind === 'miner' }) };
};

row(34, [
  { name: 'ayaz-ski', faceCamera: true, ...ayaz((t) => ({ speed01: 0.7, lean: Math.sin(t * 0.9) * 0.9 })) },
  { name: 'ayaz-idle', faceCamera: true, ...ayaz(() => ({ speed01: 0 })) },
  { name: 'ayaz-crouch', faceCamera: true, ...ayaz(() => ({ speed01: 1, crouch: 1 })) },
  { name: 'ayaz-grab', faceCamera: true, lift: 0.6, ...ayaz(() => ({ grab: true, airborne: true })) },
  { name: 'ayaz-wave', faceCamera: true, ...ayaz(() => ({ wave: true })) },
  { name: 'ayaz-air', faceCamera: true, lift: 0.6, ...ayaz(() => ({ airborne: true, speed01: 0.5 })) },
  { name: 'ayaz-crash', faceCamera: true, ...ayaz(() => ({ crashed: true })) },
  { name: 'ayaz-puppy', faceCamera: false, ...ayaz(() => ({ speed01: 0.3 }), { puppy: true }) },
  npc('apa'), npc('boy'), npc('miner'), npc('akshakar'), npc('girl'), npc('skier'),
  (() => { const p = M.createPuppy(); return { name: 'puppy', obj: p.group, faceCamera: true, update: (dt, t) => p.update(dt, { t, running: false }) }; })(),
  (() => { const p = M.createPuppy(); return { name: 'puppy-run', obj: p.group, faceCamera: true, update: (dt, t) => p.update(dt, { t, running: true }) }; })(),
], 1.0);

row(24, [
  { name: 'snowman', obj: M.createSnowman() },
  { name: 'snowman-nocarrot', obj: M.createSnowman(false) },
  { name: 'gift-red', obj: M.createGift('red') },
  { name: 'gift-green', obj: M.createGift('green') },
  { name: 'gift-gold', obj: M.createGift('gold') },
  { name: 'gift-teal', obj: M.createGift('teal') },
  { name: 'tangerine', obj: M.createTangerine() },
  { name: 'carrot', obj: M.createCarrot() },
  { name: 'lantern', obj: M.createLantern() },
  { name: 'sign-left', obj: M.createSign(['Медеу'], { arrow: 'left' }) },
  { name: 'sign-right', obj: M.createSign(['Шымбұлақ', '3200 м'], { arrow: 'right' }) },
  { name: 'sign-kz', obj: M.createSign(['Жаңа жылыңыз', 'құтты болсын!']) },
  { name: 'bench', obj: M.createBench() },
  { name: 'snowpile', obj: M.createSnowPile() },
  { name: 'rock', obj: M.createRock() },
  { name: 'rock-2', obj: M.createRock(2) },
  { name: 'flag-red', obj: M.createFlag('red') },
  { name: 'flag-blue', obj: M.createFlag('blue') },
  { name: 'fence-8', obj: M.createFence(8) },
], 1.2);

const lightsDemo = (() => {
  const g = new THREE.Group();
  const pts = [new THREE.Vector3(-3, 3, 0), new THREE.Vector3(0, 3.2, 0), new THREE.Vector3(3, 3, 0)];
  g.add(M.createStringLights(pts));
  for (const p of [pts[0], pts[2]]) {
    const l = M.createLantern();
    l.position.set(p.x, 0, -0.3);
    l.scale.set(1, 1.35, 1);
    g.add(l);
  }
  return g;
})();
const gondola = (() => {
  const g = new THREE.Group();
  const tower = M.createGondolaTower(10);
  g.add(tower);
  const cab = M.createGondolaCabin();
  cab.position.copy(tower.userData.cableAttach[1]).add(new THREE.Vector3(0, 0, 3));
  g.add(cab);
  return g;
})();
row(10, [
  { name: 'boostRing', obj: M.createBoostRing() },
  { name: 'gate', obj: M.createGate('Медеу · Жаңа жыл!') },
  { name: 'ratrak', obj: M.createRatrak(), faceCamera: true },
  { name: 'gondola', obj: gondola },
  { name: 'stringLights', obj: lightsDemo },
  { name: 'spruce-6', obj: M.createSpruce(6) },
  { name: 'spruce-8', obj: M.createSpruce(8) },
  { name: 'spruce-11', obj: M.createSpruce(11.1) },
  { name: 'spruce-bare', obj: M.createSpruce(8, false) },
  { name: 'newYearTree', obj: M.createNewYearTree(14) },
], 2.5);

row(-10, [
  { name: 'chalet-red', obj: M.createChalet({ roof: 'red', garland: true }) },
  { name: 'chalet-green', obj: M.createChalet({ roof: 'green', garland: false }) },
  { name: 'yurt', obj: M.createYurt() },
  { name: 'minerHouse', obj: M.createMinerHouse() },
], 5);

const rooms = {};
{
  const items = ['chalet', 'yurt'].map((kind) => {
    const r = M.createInteriorRoom(kind);
    rooms[kind] = r;
    return { name: `interior-${kind}`, obj: r.group, update: (dt, t) => r.update(dt, { t }) };
  });
  row(-32, items, 8);
}

// instancing check: the engine path for forests
{
  const parts = M.spruceInstanceParts(1);
  const rockParts = M.rockInstanceParts();
  const dummy = new THREE.Object3D();
  const inst = (ps, n, place) => ps.forEach((p) => {
    const im = new THREE.InstancedMesh(p.geometry, p.material, n);
    im.castShadow = true;
    for (let i = 0; i < n; i++) { place(i); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); }
    scene.add(im);
  });
  inst(parts, 24, (i) => {
    const a = i * 0.7;
    dummy.position.set(-62 + (i % 6) * 4.5 + Math.sin(a) * 1.2, 0, -52 + Math.floor(i / 6) * 5);
    dummy.scale.setScalar(0.8 + ((i * 37) % 10) / 20);
    dummy.rotation.y = a;
  });
  inst(rockParts, 6, (i) => {
    dummy.position.set(40 + i * 3.5, 0, -50 + (i % 2) * 3);
    dummy.scale.setScalar(0.7 + (i % 3) * 0.3);
    dummy.rotation.y = i;
  });
}

// --- focus shots -------------------------------------------------------------------
const byName = (n) => entries.find((e) => e.name === n);
function frame(obj, dirLocal, distMul = 1.6, yOff = 0) {
  box3.setFromObject(obj);
  const c = box3.getCenter(new THREE.Vector3());
  const s = box3.getSize(new THREE.Vector3()).length();
  const dir = new THREE.Vector3(...dirLocal).normalize().applyQuaternion(obj.quaternion);
  c.y += yOff;
  controls.target.copy(c);
  camera.position.copy(c).addScaledVector(dir, s * distMul);
}
function frameRow(names, dir, distMul) {
  const g = new THREE.Box3();
  names.forEach((n) => g.union(new THREE.Box3().setFromObject(byName(n).obj)));
  const c = g.getCenter(new THREE.Vector3()), s = g.getSize(new THREE.Vector3()).length();
  controls.target.copy(c);
  camera.position.copy(c).addScaledVector(new THREE.Vector3(...dir).normalize(), s * distMul);
}
const SHOTS = {
  grid: () => { camera.position.set(0, 36, 74); controls.target.set(0, 0, 4); },
  characters: () => frameRow(entries.filter((e) => e.name.startsWith('ayaz') || e.name.startsWith('puppy') || ['apa', 'boy', 'miner', 'akshakar', 'girl', 'skier'].includes(e.name)).map((e) => e.name), [0, 0.35, 1], 0.55),
  ayaz: () => frame(byName('ayaz-ski').obj, [-0.55, 0.25, -1], 1.25, -0.1),
  'ayaz-back': () => frame(byName('ayaz-puppy').obj, [0.35, 0.45, 1], 1.35, -0.1),
  'ayaz-poses': () => frameRow(['ayaz-ski', 'ayaz-idle', 'ayaz-crouch', 'ayaz-grab', 'ayaz-wave', 'ayaz-air', 'ayaz-crash', 'ayaz-puppy'], [0, 0.25, 1], 0.78),
  npcs: () => frameRow(['apa', 'boy', 'miner', 'akshakar', 'girl', 'skier', 'puppy', 'puppy-run'], [0, 0.25, 1], 0.74),
  props: () => frameRow(['snowman', 'snowman-nocarrot', 'gift-red', 'gift-green', 'gift-gold', 'gift-teal', 'tangerine', 'carrot', 'lantern', 'sign-left'], [0, 0.4, 1], 0.62),
  'props-2': () => frameRow(['sign-right', 'sign-kz', 'bench', 'snowpile', 'rock', 'rock-2', 'flag-red', 'flag-blue', 'fence-8'], [0, 0.4, 1], 0.6),
  trail: () => frameRow(['boostRing', 'gate', 'ratrak', 'gondola'], [0, 0.3, 1], 0.62),
  'ayaz-crouch': () => frame(byName('ayaz-crouch').obj, [0.25, 0.7, -1], 1.25),
  game: () => frame(byName('ayaz-puppy').obj, [0, 0.42, 1], 3.2, 0.4),
  'ayaz-grab': () => frame(byName('ayaz-grab').obj, [0.8, 0.15, -0.7], 1.3),
  'ayaz-wave': () => frame(byName('ayaz-wave').obj, [-0.3, 0.2, -1], 1.3),
  chalet: () => frame(byName('chalet-red').obj, [0.7, 0.45, 1], 1.0),
  yurt: () => frame(byName('yurt').obj, [-0.45, 0.4, 1], 1.15),
  miner: () => frame(byName('minerHouse').obj, [0.3, 0.35, 1], 0.95),
  tree: () => frame(byName('newYearTree').obj, [0.2, 0.2, 1], 1.0),
  spruce: () => frameRow(['spruce-6', 'spruce-8', 'spruce-11', 'spruce-bare'], [0, 0.2, 1], 0.9),
  gate: () => frame(byName('gate').obj, [0.15, 0.25, 1], 0.9),
};
for (const kind of ['chalet', 'yurt']) {
  SHOTS[`interior-${kind}`] = () => {
    const r = rooms[kind];
    r.group.updateMatrixWorld(true);
    camera.position.copy(r.group.localToWorld(r.anchors.camera.clone()));
    controls.target.copy(r.group.localToWorld(r.anchors.lookAt.clone()));
    camera.fov = 50;
    camera.updateProjectionMatrix();
  };
}
let focused = null;
function focus(name) {
  camera.fov = 45;
  camera.updateProjectionMatrix();
  (SHOTS[name] ?? SHOTS.grid)();
  focused = name;
  labelRoot.classList.toggle('hide', name !== 'grid' || !LABELS);
  controls.update();
}

// --- loop ----------------------------------------------------------------------------
const clock = new THREE.Clock();
const v = new THREE.Vector3();
let t = 0;
function tick() {
  const dt = Math.min(clock.getDelta(), 0.1);
  t += dt;
  for (const e of entries) e.update?.(dt, t);
  controls.update();
  composer.render();
  if (!labelRoot.classList.contains('hide')) {
    for (const e of entries) {
      box3.setFromObject(e.obj);
      v.set((box3.min.x + box3.max.x) / 2, box3.max.y + 0.2, (box3.min.z + box3.max.z) / 2).project(camera);
      const on = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      e.el.style.display = on ? '' : 'none';
      if (on) e.el.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`, e.el.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`;
    }
  }
  requestAnimationFrame(tick);
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});

focus(params.get('focus') || 'grid');
tick();

window.__preview = {
  ready: true,
  focus,
  shots: Object.keys(SHOTS),
  stats: entries.map((e) => ({ name: e.name, tris: e.tris, meshes: e.meshes })),
  frame: () => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))),
};
