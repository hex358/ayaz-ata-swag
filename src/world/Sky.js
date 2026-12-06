// Physically based dusk sky (Preetham) + clouds, stars and moon on top,
// lit and hazed mountain ranges (Zailiysky Alatau, Pik Talgar behind the pass),
// the lights of Almaty in the valley, and the image-based lighting baked from it.
import * as THREE from 'three';
import { Sky as PreethamSky } from 'three/addons/objects/Sky.js';
import { PAL } from './palette.js';
import { mulberry32, vnoise } from './Track.js';
import { SKY, ALATAU } from './Alatau.js';

const C = (h) => new THREE.Color(h);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.max(0, Math.min(1, x));

// the real December sunset over Shymbulak (azimuth ~238°, south-west) in game space: left of the run, so the low
// sun lights the peaks on the right warm and leaves the view down the valley clear (Alatau.js maps the bearings)
const SUN_AZ = new THREE.Vector3(-0.97, 0, -0.24).normalize();
const MOON_DIR = new THREE.Vector3(0.3, 0.62, -0.72).normalize();
const _sunUp = new THREE.Vector3();

function fbm(x, y) {
  let a = 0, f = 1, amp = 1, sum = 0;
  for (let i = 0; i < 5; i++) { a += (vnoise(x * f, y * f) - 0.5) * amp; sum += amp; f *= 2.03; amp *= 0.5; }
  return a / sum;
}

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
  uniform vec3 uLightDir, uLightCol, uAmb, uHaze; uniform float uHazeBase, uForest;
  varying vec3 vN; varying float vH; varying vec3 vW;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main(){
    vec3 n = normalize(vN);
    float slope = n.y;
    float streak = h(floor(vW.xz * 0.02));
    float snow = smoothstep(0.42, 0.72, slope + (streak - 0.5) * 0.25) * smoothstep(0.18, 0.45, vH);
    vec3 rock = vec3(0.16, 0.17, 0.2);
    vec3 snowC = vec3(0.86, 0.9, 1.0);
    vec3 base = mix(rock, snowC, snow);
    // pine-covered hills: dark green speckle where it is not too steep
    float pines = uForest * smoothstep(0.5, 0.8, slope) * step(0.45, h(floor(vW.xz * 0.12)));
    base = mix(base, vec3(0.05, 0.1, 0.08), pines * 0.8);
    float diff = max(dot(n, uLightDir), 0.0);
    vec3 col = base * (uLightCol * diff + uAmb * (0.55 + 0.45 * slope));
    float haze = clamp(uHazeBase + (1.0 - vH) * 0.55, 0.0, 0.92);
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

    // --- Preetham atmosphere with soft clouds
    this.atmo = new PreethamSky();
    this.atmo.scale.setScalar(1600);
    const u = this.atmo.material.uniforms;
    u.turbidity.value = 4.0; u.rayleigh.value = 1.3; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.84;
    u.cloudCoverage.value = 0.32; u.cloudDensity.value = 0.35; u.cloudScale.value = 0.00025; u.cloudElevation.value = 0.42;
    this.atmo.frustumCulled = false;
    this.atmo.renderOrder = -11;
    this.group.add(this.atmo);

    // --- stars, moon and the night tint, added on top of the atmosphere
    this.uniforms = {
      uNight: { value: 0 }, uDay: { value: 0 }, uTime: { value: 0 },
      uMoonDir: { value: MOON_DIR.clone() },
      uNightTop: { value: C(PAL.skyNightTop) }, uNightHor: { value: C(PAL.skyNightHorizon) },
    };
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1500, 48, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false, transparent: true, blending: THREE.AdditiveBlending, uniforms: this.uniforms,
        vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
        fragmentShader: /* glsl */`
          uniform vec3 uNightTop, uNightHor, uMoonDir; uniform float uNight, uDay, uTime; varying vec3 vDir;
          float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
          void main(){
            vec3 d = normalize(vDir);
            float h = clamp(d.y, -0.2, 1.0);
            vec3 col = mix(uNightHor, uNightTop, smoothstep(-0.02, 0.5, h)) * uNight * 0.9;
            vec3 sp = floor(d * 420.0);
            float s = hash(sp);
            float star = step(0.9978, s) * smoothstep(0.04, 0.3, h);
            float tw = 0.55 + 0.45 * sin(uTime * (1.5 + s * 3.0) + s * 90.0);
            col += vec3(0.95, 0.96, 1.0) * star * tw * (0.15 + 1.6 * uNight) * (1.0 - uDay);
            float band = exp(-pow(dot(d, normalize(vec3(0.4, 0.2, 0.9))) * 3.2, 2.0)) * smoothstep(0.1, 0.5, h);
            col += vec3(0.25, 0.28, 0.38) * band * uNight * 0.25 * (0.6 + 0.4 * hash(floor(d * 140.0)));
            float m = dot(d, normalize(uMoonDir));
            col += vec3(1.0, 0.97, 0.88) * smoothstep(0.99955, 0.99975, m) * 2.4 * (0.35 + 0.65 * uNight) * (1.0 - uDay);
            col += vec3(0.5, 0.58, 0.8) * pow(max(m, 0.0), 220.0) * 0.5 * uNight;
            gl_FragColor = vec4(col, 1.0);
          }`,
      }),
    );
    dome.renderOrder = -10;
    dome.frustumCulled = false;
    this.group.add(dome);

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
    // Karaganda stands on the flat steppe: its lights come closer and sit on the horizon (blocks of windows)
    this.steppe = this.backdrop === 'steppe';
    for (let i = 0; i < 3200; i++) {
      if (this.steppe) {
        const a = (rnd() - 0.5) * 2.8;
        const r = 520 + Math.pow(rnd(), 0.8) * 680;
        cityPos.push(Math.sin(a) * r, rnd() * rnd() * 24, -Math.cos(a) * r);
        const c = warm[Math.floor(rnd() * 4)];
        cityCol.push(c.r, c.g, c.b);
        continue;
      }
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
    const floor = new THREE.Mesh(new THREE.CircleGeometry(2400, 24), new THREE.MeshBasicMaterial({ color: 0x0e1424, fog: false, depthWrite: false }));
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
        uAmb: { value: new THREE.Color(0.3, 0.35, 0.5) }, uHaze: { value: new THREE.Color(0.6, 0.6, 0.7) }, uHazeBase: { value: radius > 1500 ? 0.34 : 0.18 },
        uForest: { value: forest ? 1 : 0 },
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
    const elev = dk ? 0.62 : lerp(0.05, -0.2, clamp01(nk * 1.15));
    this.sunDir.copy(this.sunAz).multiplyScalar(Math.cos(elev)).setY(Math.sin(elev)).normalize();
    this.atmo.material.uniforms.sunPosition.value.copy(this.sunDir).multiplyScalar(450000);
    this.atmo.material.uniforms.turbidity.value = dk ? 2.5 : lerp(4.0, 2.5, nk);
    this.atmo.material.uniforms.rayleigh.value = dk ? 1.0 : lerp(1.3, 0.5, nk);
    const dusk = dk ? 1 : clamp01(1 - nk * 1.5);
    if (dk) {
      this.lightDir.copy(this.sunDir);
      this.lightColor.setRGB(1.0, 0.95, 0.88); this.lightIntensity = 2.2;
      this.skyLight.setRGB(0.62, 0.74, 0.95); this.groundLight.setRGB(0.55, 0.5, 0.45); this.hemiIntensity = 1.2;
      this.fogColor.setRGB(0.72, 0.8, 0.9);
    } else {
      _sunUp.copy(this.sunDir).setY(Math.max(0.09, this.sunDir.y)).normalize();
      this.lightDir.copy(MOON_DIR).lerp(_sunUp, dusk).normalize();
      this.lightColor.setRGB(lerp(0.5, 1.0, dusk), lerp(0.6, 0.62, dusk), lerp(0.95, 0.4, dusk));
      this.lightIntensity = lerp(0.7, 1.7, dusk);
      this.skyLight.setRGB(lerp(0.14, 0.5, dusk), lerp(0.19, 0.52, dusk), lerp(0.36, 0.72, dusk));
      this.groundLight.setRGB(lerp(0.08, 0.42, dusk), lerp(0.08, 0.32, dusk), lerp(0.14, 0.32, dusk));
      this.hemiIntensity = lerp(0.8, 0.75, dusk);
      this.fogColor.setRGB(lerp(0.07, 0.62, dusk), lerp(0.09, 0.52, dusk), lerp(0.17, 0.55, dusk));
    }
    if (this._coneMat) { this._coneMat.uniforms.uHaze.value.copy(this.fogColor); this._coneMat.uniforms.uLight.value.copy(this.lightDir); }
    // the real Alatau backdrop (Alatau.js) shares this light
    SKY.uLightDir.value.copy(this.lightDir);
    SKY.uLightCol.value.copy(this.lightColor).multiplyScalar(dk ? 1.25 : lerp(0.45, 1.3, dusk));
    SKY.uAmb.value.copy(this.skyLight).multiplyScalar(dk ? 0.75 : 0.65);
    SKY.uHaze.value.copy(this.fogColor);
    SKY.uNight.value = nk; SKY.uDay.value = dk;
    for (const m of this.ridgeMats) {
      m.uniforms.uLightDir.value.copy(this.lightDir);
      m.uniforms.uLightCol.value.copy(this.lightColor).multiplyScalar(dk ? 1.3 : lerp(0.45, 1.35, dusk));
      m.uniforms.uAmb.value.copy(this.skyLight).multiplyScalar(dk ? 0.75 : 0.65);
      m.uniforms.uHaze.value.copy(this.fogColor);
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
    const u = this.atmo.material.uniforms;
    u.showSunDisc.value = 0;
    const rt = this.pmrem.fromScene(this.envScene, 0.04, 0.1, 400);
    u.showSunDisc.value = 1;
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
    this.atmo.material.uniforms.time.value += dt;
    this.group.position.set(camera.position.x, camera.position.y, camera.position.z);
    // Shymbulak: once the real mountains are in (Alatau.js), the painted ranges, valley and city step aside
    if (this.backdrop === 'alatau') {
      const painted = ALATAU.live === 0;
      if (this.far.visible !== painted) this.far.visible = this.near.visible = this.valley.visible = this.city.visible = painted;
    }
    const lift = -60 + progress * 120;
    this.far.position.y = lift;
    this.near.position.y = lift - 20;
    if (this.terrikons) this.terrikons.position.y = lift;
    this.cityMat.opacity = (0.35 + 0.65 * Math.min(1, this.night * 0.8 + progress * 0.6)) * (1 - this.day);
    // the steppe city rises to the horizon as the rider comes down off the terrikons
    this.city.position.y = this.steppe ? -(1 - progress) * 230 : 80 - progress * 140;
    this.valley.position.y = -333 + (this.steppe ? 80 - progress * 140 : this.city.position.y);
    // the valley floor melts into the haze at dusk and goes dark at night
    this.valley.material.color.copy(this.fogColor).multiplyScalar(0.55 + 0.25 * (1 - this.night));
  }
}
