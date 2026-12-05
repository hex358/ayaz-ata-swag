// Painted storybook sky (amber horizon -> rose -> violet -> deep blue, brushy clouds, stars, moon),
// soft toon-lit mountain ranges (Zailiysky Alatau, Pik Talgar behind the pass), the lights of Almaty
// in the valley, and the warm light / haze the game reads every frame. Night lerps everything down.
import * as THREE from 'three';
import { PAL, fogFarOf } from './palette.js';
import { mulberry32, vnoise } from './Track.js';

const C = (h) => new THREE.Color(h);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.max(0, Math.min(1, x));

const SUN_AZ = new THREE.Vector3(-0.58, 0, -0.81).normalize(); // low in the west, ahead-left of the run
const MOON_DIR = new THREE.Vector3(0.3, 0.62, -0.72).normalize();
const _sunUp = new THREE.Vector3();
// dusk / night / day sets, linear colours (built once)
const K = {
  top: [C(PAL.skyTop), C(PAL.skyNightTop)], mid: [C(PAL.skyMid), C(PAL.skyNightMid)], rose: [C(PAL.skyRose), C(PAL.skyNightRose)],
  key: [C(PAL.keyGold), C(PAL.keyMoon), C(PAL.keyDay)], sky: [C(PAL.shadeSky), C(PAL.shadeSkyNight), C(PAL.shadeSkyDay)],
  ground: [C(PAL.shadeGround), C(PAL.shadeGroundNight)], fog: [C(PAL.fog), C(PAL.fogNight), C(PAL.fogDay)],
  dayTop: C(PAL.skyDayTop), dayHor: C(PAL.skyDayHorizon), sun: C(PAL.sunGlow), moon: C(PAL.moon),
};

function fbm(x, y) {
  let a = 0, f = 1, amp = 1, sum = 0;
  for (let i = 0; i < 5; i++) { a += (vnoise(x * f, y * f) - 0.5) * amp; sum += amp; f *= 2.03; amp *= 0.5; }
  return a / sum;
}

const SKY_FRAG = /* glsl */`
  uniform vec3 uTop, uMid, uRose, uHor, uSunCol, uSunDir, uMoonDir, uCloudLit, uCloudShade, uMoonCol, uStar;
  uniform float uNight, uDay, uTime, uSunDisc;
  varying vec3 vDir;
  float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p){ float a = 0.0, w = 0.5; for (int i = 0; i < 4; i++) { a += n2(p) * w; p = p * 2.07 + 13.1; w *= 0.5; } return a; }
  void main(){
    vec3 d = normalize(vDir);
    float h = d.y, hh = max(h, 0.0);
    // the painted gradient, with soft wide bands like gouache
    vec3 c = mix(uHor, uRose, smoothstep(0.0, 0.11, hh));
    c = mix(c, uMid, smoothstep(0.07, 0.32, hh));
    c = mix(c, uTop, smoothstep(0.26, 0.8, hh));
    c = mix(c, uHor * 0.92, smoothstep(0.0, -0.2, h));
    // warm glow around the low sun, wider along the horizon
    vec3 sd3 = normalize(vec3(uSunDir.x, 0.0, uSunDir.z));
    float az = max(dot(normalize(vec3(d.x, 0.0, d.z)), sd3), 0.0);
    float sd = max(dot(d, uSunDir), 0.0);
    float dusk = (1.0 - uNight) * (1.0 - uDay);
    c += uSunCol * (pow(az, 3.0) * 0.55 * (1.0 - smoothstep(0.0, 0.35, hh)) + pow(sd, 40.0) * 0.9) * (0.35 + 0.65 * dusk) * (1.0 - uNight * 0.85);
    c += uSunCol * smoothstep(0.9986, 0.9993, sd) * 2.5 * uSunDisc * (1.0 - uNight);
    // brushy clouds: long stretched strokes low in the sky, lit pink-gold on the sun side
    vec2 cp = d.xz / (hh + 0.18);
    float n = fbm(vec2(cp.x * 1.1, cp.y * 3.2) + vec2(uTime * 0.006, 0.0));
    float strokes = smoothstep(0.56, 0.7, n + 0.08 * sin(cp.x * 5.0 + cp.y * 2.0));
    float cl = strokes * smoothstep(0.02, 0.1, hh) * (1.0 - smoothstep(0.28, 0.55, hh));
    vec3 cloud = mix(uCloudShade, uCloudLit, 0.25 + 0.75 * pow(az, 1.5));
    cloud *= mix(1.0, 0.28, uNight);
    c = mix(c, cloud, cl * 0.8);
    // stars, a faint milky band, the moon
    vec3 sp = floor(d * 420.0);
    float s = hash(sp);
    float star = step(0.9978, s) * smoothstep(0.06, 0.3, h) * (1.0 - cl);
    float tw = 0.55 + 0.45 * sin(uTime * (1.5 + s * 3.0) + s * 90.0);
    c += uStar * star * tw * (0.1 + 1.5 * uNight) * (1.0 - uDay);
    float band = exp(-pow(dot(d, normalize(vec3(0.4, 0.2, 0.9))) * 3.2, 2.0)) * smoothstep(0.1, 0.5, h);
    c += uMid * band * uNight * 0.35 * (0.6 + 0.4 * hash(floor(d * 140.0)));
    float m = dot(d, normalize(uMoonDir));
    c += uMoonCol * smoothstep(0.99935, 0.99965, m) * 2.4 * (0.35 + 0.65 * uNight) * (1.0 - uDay);
    c += uMoonCol * pow(max(m, 0.0), 160.0) * 0.35 * uNight;
    gl_FragColor = vec4(c, 1.0);
  }`;

const RIDGE_VERT = /* glsl */`
  varying vec3 vN; varying float vH; varying vec3 vW;
  uniform float uHeight;
  void main(){
    vN = normalize(mat3(modelMatrix) * normal);
    vH = clamp((position.y + 300.0) / (uHeight + 300.0), 0.0, 1.0);
    vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const RIDGE_FRAG = /* glsl */`
  uniform vec3 uLightDir, uLightCol, uAmb, uHaze, uSnow, uRock, uForestCol; uniform float uHazeBase, uForest;
  varying vec3 vN; varying float vH; varying vec3 vW;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main(){
    vec3 n = normalize(vN);
    float slope = n.y;
    float streak = h(floor(vW.xz * 0.02));
    float snow = smoothstep(0.42, 0.72, slope + (streak - 0.5) * 0.25) * smoothstep(0.18, 0.45, vH);
    vec3 base = mix(uRock, uSnow, snow);
    // pine-covered hills: dark green speckle where it is not too steep
    float pines = uForest * smoothstep(0.5, 0.8, slope) * step(0.45, h(floor(vW.xz * 0.12)));
    base = mix(base, uForestCol, pines * 0.8);
    // two flat tones like a paper cut-out: the lit face and the shaded face
    float x = dot(n, uLightDir);
    float diff = 0.5 * smoothstep(-0.02, 0.06, x) + 0.5 * smoothstep(0.2, 0.3, x);
    vec3 col = base * (uLightCol * diff + uAmb);
    float haze = clamp(uHazeBase + (1.0 - vH) * 0.6, 0.0, 0.94);
    col = mix(col, uHaze, haze);
    gl_FragColor = vec4(col, 1.0);
  }`;

export class Sky {
  constructor(scene, map = { backdrop: 'alatau' }) {
    this.scene = scene;
    this.backdrop = map.backdrop || 'alatau';
    // open country: the low sun sits behind the rider so the view ahead glows pink-blue instead of blinding
    this.sunAz = this.backdrop === 'alatau' ? SUN_AZ.clone() : new THREE.Vector3(-0.45, 0, 0.89).normalize();
    this.group = new THREE.Group();
    scene.add(this.group);
    this.night = 0; this.day = 0;

    // --- painted sky: amber horizon -> rose -> violet -> deep blue, brushy clouds, sun glow, stars, moon
    this.uniforms = {
      uNight: { value: 0 }, uDay: { value: 0 }, uTime: { value: 0 }, uSunDisc: { value: 1 },
      uMoonDir: { value: MOON_DIR.clone() }, uSunDir: { value: new THREE.Vector3(0, 0.05, -1) },
      uTop: { value: C(PAL.skyTop) }, uMid: { value: C(PAL.skyMid) }, uRose: { value: C(PAL.skyRose) }, uHor: { value: C(PAL.skyHorizon) },
      uSunCol: { value: C(PAL.sunGlow) }, uCloudLit: { value: C(PAL.cloudLit) }, uCloudShade: { value: C(PAL.cloudShade) },
      uMoonCol: { value: C(PAL.moon) }, uStar: { value: C(PAL.starlight) },
    };
    this.atmo = new THREE.Mesh(
      new THREE.SphereGeometry(1, 48, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.uniforms,
        vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }',
        fragmentShader: SKY_FRAG,
      }),
    );
    this.atmo.scale.setScalar(1500);
    this.atmo.frustumCulled = false;
    this.atmo.renderOrder = -11;
    this.group.add(this.atmo);

    // --- mountain ranges
    this.ridgeMats = [];
    if (this.backdrop === 'kokshetau') {
      // Burabay: low rounded granite hills of the Kokshetau upland, pine-dark
      this.far = this._range({ radius: 1650, depth: 520, height: 240, seed: 51, segs: 220, rows: 7, round: true });
      this.near = this._range({ radius: 1080, depth: 320, height: 150, seed: 52, segs: 170, rows: 6, round: true, forest: true });
    } else if (this.backdrop === 'steppe') {
      // Karaganda: flat steppe horizon, terrikons and mine headframes in the distance
      this.far = this._range({ radius: 1650, depth: 520, height: 60, seed: 61, segs: 220, rows: 7, round: true });
      this.near = this._range({ radius: 1080, depth: 320, height: 40, seed: 62, segs: 170, rows: 6, round: true });
      this._terrikons();
    } else {
      this.far = this._range({ radius: 1650, depth: 520, height: 760, seed: 11, segs: 220, rows: 7, talgar: true });
      this.near = this._range({ radius: 1080, depth: 320, height: 360, seed: 23, segs: 170, rows: 6 });
    }
    this.near.renderOrder = -8;

    // --- Almaty city lights + the dark valley floor under them
    const rnd = mulberry32(99);
    const cityPos = [], cityCol = [];
    const warm = [C(PAL.windowGlow), C(PAL.lantern), C(0xfff1d0), C(0xffe0a0), C(0x9fd3ff)];
    for (let i = 0; i < 3200; i++) {
      const a = (rnd() - 0.5) * 1.6;
      const r = 900 + Math.pow(rnd(), 0.7) * 600;
      cityPos.push(Math.sin(a) * r, -330 + rnd() * 6, -Math.cos(a) * r);
      const c = warm[Math.floor(rnd() * warm.length)];
      cityCol.push(c.r, c.g, c.b);
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(cityPos, 3));
    cg.setAttribute('color', new THREE.Float32BufferAttribute(cityCol, 3));
    this.cityMat = new THREE.PointsMaterial({ size: 2.0, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, opacity: 0.0, depthWrite: false, toneMapped: false });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(2400, 24), new THREE.MeshBasicMaterial({ color: PAL.uiNight, fog: false, depthWrite: false }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -333; floor.renderOrder = -8;
    this.valley = floor;
    this.group.add(floor);
    this.city = new THREE.Points(cg, this.cityMat);
    this.city.renderOrder = -7;
    this.city.frustumCulled = false;
    this.group.add(this.city);

    // lighting the game reads every frame
    this.sunDir = new THREE.Vector3();
    this.lightDir = new THREE.Vector3();
    this.lightColor = new THREE.Color();
    this.lightIntensity = 2;
    this.skyLight = new THREE.Color();
    this.groundLight = new THREE.Color();
    this.hemiIntensity = 1;
    this.fogColor = new THREE.Color();
    this.envDirty = true;
    this._compute();
  }

  _terrikons() {
    // a dozen spoil heaps (dark cones, snow on the windward side) with headframes between them
    const rnd = mulberry32(1934);
    const g = new THREE.Group();
    const coneGeo = new THREE.ConeGeometry(1, 1, 7, 3);
    for (let i = 0; i < 12; i++) {
      const a = (rnd() - 0.5) * 2.6 + (rnd() < 0.3 ? Math.PI : 0);
      const r = 800 + rnd() * 500;
      const h = 110 + rnd() * 110;
      const m = new THREE.Mesh(coneGeo, this._coneMat || (this._coneMat = new THREE.ShaderMaterial({
        fog: false, depthWrite: false,
        uniforms: { uHaze: { value: new THREE.Color(0.6, 0.6, 0.7) }, uLight: { value: new THREE.Vector3(0, 1, 0) } },
        vertexShader: 'varying vec3 vN; varying float vY; void main(){ vN = normalize(mat3(modelMatrix) * normal); vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 uHaze, uLight; varying vec3 vN; varying float vY; void main(){ float snow = smoothstep(0.1, 0.5, dot(vN, normalize(vec3(-0.3, 0.8, 0.5)))) * smoothstep(-0.45, 0.2, vY); vec3 base = mix(vec3(0.08, 0.08, 0.09), vec3(0.86, 0.9, 1.0), snow); float d = max(dot(vN, uLight), 0.0) * 0.7 + 0.35; vec3 c = base * d; gl_FragColor = vec4(mix(c, uHaze, 0.45 - vY * 0.3), 1.0); }',
      })));
      m.scale.set(h * 1.9, h, h * 1.9);
      m.position.set(Math.sin(a) * r, -150 + h / 2, -Math.cos(a) * r);
      m.renderOrder = -8;
      g.add(m);
    }
    this.terrikons = g;
    this.group.add(g);
  }

  _range({ radius, depth, height, seed, segs, rows, talgar = false, round = false, forest = false }) {
    const pos = [], idx = [];
    const ph = seed * 1.7;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      let crest = 0.45 + 0.55 * (0.5 + fbm(Math.cos(a) * 2.1 + ph, Math.sin(a) * 2.1 - ph));
      crest = round ? 0.55 + crest * 0.7 : Math.pow(Math.max(0.05, crest), 1.6) * 1.35;
      if (talgar) {
        const da = Math.atan2(Math.sin(a - (Math.PI + 0.22)), Math.cos(a - (Math.PI + 0.22)));
        crest += 1.25 * Math.exp(-(da * da) / 0.006); // Pik Talgar, 4979 m
        const db = Math.atan2(Math.sin(a - 2.45), Math.cos(a - 2.45));
        crest += 0.6 * Math.exp(-(db * db) / 0.01);
      }
      for (let j = 0; j <= rows; j++) {
        const t = j / rows;
        const r = radius + t * depth;
        const prof = Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), round ? 1.4 : 0.75);
        const detail = fbm(Math.cos(a) * 14 + t * 3 + ph, Math.sin(a) * 14 - t * 3) * (round ? 0.12 : 0.28);
        const y = -300 + height * crest * Math.max(0, prof + detail * prof);
        pos.push(Math.sin(a) * r, y, -Math.cos(a) * r);
      }
    }
    const W = rows + 1;
    for (let i = 0; i < segs; i++) for (let j = 0; j < rows; j++) {
      const a = i * W + j, b = (i + 1) * W + j;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.ShaderMaterial({
      vertexShader: RIDGE_VERT, fragmentShader: RIDGE_FRAG, fog: false, depthWrite: false, side: THREE.DoubleSide,
      uniforms: {
        uHeight: { value: height }, uLightDir: { value: new THREE.Vector3(0, 1, 0) }, uLightCol: { value: new THREE.Color(1, 1, 1) },
        uAmb: { value: C(PAL.shadeSky) }, uHaze: { value: C(PAL.fog) }, uHazeBase: { value: radius > 1500 ? 0.4 : 0.22 },
        uForest: { value: forest ? 1 : 0 }, uSnow: { value: C(PAL.mountainSnow) }, uRock: { value: C(PAL.mountainRock) }, uForestCol: { value: C(PAL.juniper) },
      },
    });
    this.ridgeMats.push(m);
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = -9;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return mesh;
  }

  _compute() {
    const nk = this.night, dk = this.day;
    const elev = dk ? 0.62 : lerp(0.04, -0.2, clamp01(nk * 1.15));
    this.sunDir.copy(this.sunAz).multiplyScalar(Math.cos(elev)).setY(Math.sin(elev)).normalize();
    const u = this.uniforms;
    u.uSunDir.value.copy(this.sunDir);
    const dusk = dk ? 1 : clamp01(1 - nk * 1.5);
    const n = clamp01(nk * 1.15);
    if (dk) {
      this.lightDir.copy(this.sunDir);
      this.lightColor.copy(K.key[2]); this.lightIntensity = 2.6;
      this.skyLight.copy(K.sky[2]); this.groundLight.copy(K.ground[0]); this.hemiIntensity = 1.15;
      this.fogColor.copy(K.fog[2]);
      u.uTop.value.copy(K.dayTop); u.uMid.value.copy(K.dayTop).lerp(K.dayHor, 0.45); u.uRose.value.copy(K.dayHor).lerp(K.rose[0], 0.2);
    } else {
      // golden hour: a low warm key, violet shade, amber bounce; at night the moon takes over in lavender
      _sunUp.copy(this.sunDir).setY(Math.max(0.12, this.sunDir.y)).normalize();
      this.lightDir.copy(MOON_DIR).lerp(_sunUp, dusk).normalize();
      this.lightColor.copy(K.key[1]).lerp(K.key[0], dusk);
      this.lightIntensity = lerp(0.9, 3.1, dusk);
      this.skyLight.copy(K.sky[0]).lerp(K.sky[1], n);
      this.groundLight.copy(K.ground[0]).lerp(K.ground[1], n);
      this.hemiIntensity = lerp(0.7, 0.95, n);
      this.fogColor.copy(K.fog[0]).lerp(K.fog[1], n);
      u.uTop.value.copy(K.top[0]).lerp(K.top[1], n);
      u.uMid.value.copy(K.mid[0]).lerp(K.mid[1], n);
      u.uRose.value.copy(K.rose[0]).lerp(K.rose[1], n);
    }
    // the horizon is exactly where the haze ends up: the land melts into the sky
    fogFarOf(this.fogColor, u.uHor.value);
    if (this._coneMat) { this._coneMat.uniforms.uHaze.value.copy(this.fogColor); this._coneMat.uniforms.uLight.value.copy(this.lightDir); }
    for (const m of this.ridgeMats) {
      m.uniforms.uLightDir.value.copy(this.lightDir);
      m.uniforms.uLightCol.value.copy(this.lightColor).multiplyScalar(dk ? 1.0 : lerp(0.35, 1.0, dusk));
      m.uniforms.uAmb.value.copy(this.skyLight).multiplyScalar(dk ? 0.6 : 0.5);
      m.uniforms.uHaze.value.copy(this.fogColor).lerp(u.uHor.value, 0.35);
    }
  }

  setNight(k) {
    if (Math.abs(k - (this._envNight ?? -1)) > 0.04) this.envDirty = true;
    this.night = k; this.uniforms.uNight.value = k; this._compute();
  }
  setDay(d) { if (d !== this.day) this.envDirty = true; this.day = d; this.uniforms.uDay.value = d; this._compute(); }

  /** Bake image-based lighting from the current sky (only when the sky changed enough). */
  bakeEnv(renderer) {
    if (!this.envDirty) return this.envTex;
    this.envDirty = false;
    this._envNight = this.night;
    if (!this.pmrem) {
      this.pmrem = new THREE.PMREMGenerator(renderer);
      this.envScene = new THREE.Scene();
      this.envSky = new THREE.Mesh(this.atmo.geometry, this.atmo.material);
      this.envSky.scale.setScalar(100);
      this.envScene.add(this.envSky);
      const gnd = new THREE.Mesh(new THREE.CircleGeometry(80, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      gnd.rotation.x = -Math.PI / 2; gnd.position.y = -2;
      this.envGround = gnd; this.envScene.add(gnd);
    }
    this.envGround.material.color.copy(this.groundLight).multiplyScalar(0.9);
    const u = this.uniforms;
    u.uSunDisc.value = 0;
    const rt = this.pmrem.fromScene(this.envScene, 0.04, 0.1, 400);
    u.uSunDisc.value = 1;
    if (this.envRT) this.envRT.dispose();
    this.envRT = rt;
    this.envTex = rt.texture;
    return this.envTex;
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    if (this.envRT) this.envRT.dispose();
    if (this.pmrem) this.pmrem.dispose();
    if (this.envGround) { this.envGround.geometry.dispose(); this.envGround.material.dispose(); }
  }

  update(dt, camera, progress = 0) {
    this.uniforms.uTime.value += dt;
    this.group.position.set(camera.position.x, camera.position.y, camera.position.z);
    const lift = -60 + progress * 120;
    this.far.position.y = lift;
    this.near.position.y = lift - 20;
    if (this.terrikons) this.terrikons.position.y = lift;
    this.cityMat.opacity = (0.35 + 0.65 * Math.min(1, this.night * 0.8 + progress * 0.6)) * (1 - this.day);
    this.city.position.y = 80 - progress * 140;
    this.valley.position.y = -333 + this.city.position.y;
    // the valley floor melts into the haze at dusk and goes dark at night
    this.valley.material.color.copy(this.fogColor).lerp(this.uniforms.uHor.value, 0.5).multiplyScalar(0.6 + 0.25 * (1 - this.night));
  }
}
