// Dev-only pose sheet of the toy people (Toys.js): every Ayaz Ata state, every NPC
// idle / happy / talking, the puppy idle and running. Warm dusk light like the game.
// ?view=sheet (all) | ayaz | npc | happy | talk | face | back · ?labels=0 · ?t=<s> freezes time
// ?cam=x,y,z&at=x,y,z sets the camera
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PAL, mat } from './world/palette.js';
import * as T from './world/Toys.js';

const params = new URLSearchParams(location.search);
const VIEW = params.get('view') || 'sheet';
const LABELS = params.get('labels') !== '0';
const FREEZE = params.has('t') ? +params.get('t') : null;
const css = (c) => '#' + new THREE.Color(c).getHexString();
document.body.style.background = css(PAL.skyTop);
document.getElementById('hud').style.color = css(PAL.uiInk);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(PAL.skyMid);
scene.fog = new THREE.Fog(PAL.skyMid, 30, 80);
const pm = new THREE.PMREMGenerator(renderer);
scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;
scene.add(new THREE.HemisphereLight(0xffe2bd, PAL.snowShade, 0.9));
const sun = new THREE.DirectionalLight(PAL.windowGlow, 2.2);
sun.position.set(-6, 9, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 12, bottom: -12, near: 1, far: 40 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), mat(PAL.snow));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.05, 200);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

const items = [];
const labelRoot = document.getElementById('labels');
function place(name, obj, x, z, update, faceCamera = true) {
  obj.position.set(x, 0, z);
  if (faceCamera) obj.rotation.y = Math.PI;
  obj.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  scene.add(obj);
  const el = document.createElement('div');
  el.className = 'lbl' + (LABELS ? '' : ' hide');
  el.style.color = css(PAL.uiNight);
  el.style.background = css(PAL.uiWarm);
  el.textContent = name;
  labelRoot.appendChild(el);
  items.push({ name, obj, update, el });
}
const ayaz = (name, x, z, state, opts = {}) => {
  const a = T.createAyazAta();
  if (opts.puppy) a.parts.puppyInBag.visible = true;
  if (opts.lift) a.group.position.y = opts.lift;
  place(name, a.group, x, z, (dt, t) => a.update(dt, { t, ...state(t) }), opts.face !== false);
  if (opts.lift) a.group.position.y = opts.lift;
};
const npc = (name, kind, x, z, s) => { const n = T.createNPC(kind); place(name, n.group, x, z, (dt, t) => n.update(dt, { t, ...s })); };
const puppy = (name, x, z, running) => { const p = T.createPuppy(); place(name, p.group, x, z, (dt, t) => p.update(dt, { t, running })); };

const KINDS = ['apa', 'boy', 'girl', 'miner', 'akshakar', 'skier'];
const ROW = VIEW === 'sheet' ? 3.3 : 0; // row spacing on the sheet
if (VIEW === 'sheet' || VIEW === 'ayaz' || VIEW === 'face' || VIEW === 'back') {
  const g = 1.5;
  const row = [
    ['idle', () => ({})],
    ['ski', () => ({ speed01: 0.6 })],
    ['lean left', () => ({ speed01: 0.7, lean: -1 })],
    ['lean right', () => ({ speed01: 0.7, lean: 1 })],
    ['tuck', () => ({ speed01: 1, crouch: 1 })],
    ['air', () => ({ airborne: true, speed01: 0.5 })],
    ['grab', () => ({ airborne: true, grab: true })],
    ['wave', () => ({ wave: true })],
    ['crash', () => ({ crashed: true })],
  ];
  row.forEach(([n, f], i) => ayaz(n, (i - row.length / 2) * g, 0, f, { lift: n === 'air' || n === 'grab' ? 0.5 : 0 }));
  ayaz('puppy in sack (back)', (row.length / 2) * g, 0, () => ({ speed01: 0.3 }), { puppy: true, face: false });
}
if (VIEW === 'sheet' || VIEW === 'npc' || VIEW === 'happy' || VIEW === 'talk') {
  const rows = VIEW === 'sheet' ? [['', {}, 1], [' happy', { happy: true }, 2], [' talking', { talking: true }, 3]]
    : VIEW === 'npc' ? [['', {}, 0]] : VIEW === 'happy' ? [[' happy', { happy: true }, 0]] : [[' talking', { talking: true }, 0]];
  for (const [suffix, s, r] of rows) {
    const z = -r * ROW;
    KINDS.forEach((k, i) => npc(k + suffix, k, (i - 3.5) * 1.6, z, s));
    if (!suffix) { puppy('puppy', 4.4, z, false); puppy('puppy run', 5.6, z, true); }
  }
}

const views = {
  sheet: [[0, 14, 14.5], [0, 0.3, -4.8]],
  ayaz: [[0, 2.4, 19], [0, 0.85, 0]],
  face: [[-6.75, 1.3, 2.6], [-6.75, 1.1, 0]],
  back: [[7.6, 1.75, 2.6], [6.75, 1.0, 0]],
  npc: [[0, 1.6, 13], [0, 0.65, 0]],
  happy: [[0, 1.6, 13], [0, 0.75, 0]],
  talk: [[0, 1.6, 13], [0, 0.65, 0]],
};
let [cp, ct] = views[VIEW] || views.sheet;
if (params.get('cam')) cp = params.get('cam').split(',').map(Number);
if (params.get('at')) ct = params.get('at').split(',').map(Number);
camera.position.set(...cp);
controls.target.set(...ct);

const v = new THREE.Vector3();
const clock = new THREE.Clock();
let t = 0;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  t = FREEZE ?? t + dt;
  for (const it of items) {
    it.update(FREEZE !== null ? 1 / 60 : dt, t);
    v.copy(it.obj.position); v.y = -0.02; v.project(camera);
    it.el.style.left = ((v.x + 1) / 2) * innerWidth + 'px';
    it.el.style.top = ((1 - v.y) / 2) * innerHeight + 4 + 'px';
    it.el.style.display = v.z < 1 && LABELS ? '' : 'none';
  }
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
window.__toys = { ready: true, info: () => renderer.info };
