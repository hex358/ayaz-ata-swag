// Sky dome (dusk -> night), stars, moon, low-poly Zailiysky Alatau ridges,
// the lights of Almaty in the valley. Everything follows the camera.
import * as THREE from 'three';
import { PAL } from './palette.js';
import { mulberry32 } from './Track.js';

const C = (h) => new THREE.Color(h);

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.night = 0; // 0 dusk .. 1 midnight

    // --- dome
    this.uniforms = {
      uTop: { value: C(PAL.skyTop) }, uMid: { value: C(PAL.skyMid) }, uHor: { value: C(PAL.skyHorizon) },
      uNightTop: { value: C(PAL.skyNightTop) }, uNightHor: { value: C(PAL.skyNightHorizon) },
      uNight: { value: 0 }, uDay: { value: 0 }, uTime: { value: 0 }, uMoonDir: { value: new THREE.Vector3(-0.45, 0.42, -0.78).normalize() },
    };
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1800, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.uniforms,
        vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
        fragmentShader: `
          uniform vec3 uTop,uMid,uHor,uNightTop,uNightHor,uMoonDir; uniform float uNight,uDay,uTime; varying vec3 vDir;
          float hash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
          void main(){
            vec3 d = normalize(vDir);
            float h = clamp(d.y, -0.2, 1.0);
            vec3 dusk = mix(uHor, uMid, smoothstep(-0.02, 0.22, h));
            dusk = mix(dusk, uTop, smoothstep(0.18, 0.75, h));
            // warm glow toward the west (sunset side, -x)
            float west = pow(max(0.0, dot(d, normalize(vec3(-1.0, 0.05, 0.25)))), 6.0);
            dusk += vec3(1.0, 0.55, 0.3) * west * 0.35 * (1.0 - smoothstep(0.0, 0.3, h));
            vec3 night = mix(uNightHor, uNightTop, smoothstep(-0.02, 0.5, h));
            vec3 col = mix(dusk, night, uNight);
            vec3 day = mix(vec3(0.80, 0.88, 0.95), vec3(0.20, 0.45, 0.80), smoothstep(-0.02, 0.6, h));
            col = mix(col, day, uDay);
            // stars
            vec3 sp = floor(d * 260.0);
            float s = hash(sp);
            float star = step(0.9965, s) * smoothstep(0.05, 0.35, h);
            float tw = 0.6 + 0.4 * sin(uTime * 2.0 + s * 80.0);
            col += vec3(1.0, 0.95, 0.85) * star * tw * (0.35 + 0.9 * uNight) * (1.0 - uDay);
            // moon
            float m = dot(d, normalize(uMoonDir));
            col += vec3(1.0, 0.96, 0.85) * smoothstep(0.9993, 0.9996, m) * 1.6;
            col += vec3(0.6, 0.65, 0.8) * pow(max(m, 0.0), 180.0) * 0.35;
            gl_FragColor = vec4(col, 1.0);
          }`,
      }),
    );
    dome.renderOrder = -10;
    dome.frustumCulled = false;
    this.group.add(dome);

    // --- mountain ridges (two rings, low poly)
    this.ridges = [];
    const ridge = (radius, height, color, seed, count) => {
      const rnd = mulberry32(seed);
      const g = new THREE.BufferGeometry();
      const pos = [];
      const N = count;
      const peaks = [];
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI * 2;
        let hgt = height * (0.35 + 0.65 * rnd());
        // big named peaks ahead-left (Talgar side) and right
        const ahead = Math.cos(a - Math.PI) ; // a = PI is -z (ahead)
        hgt *= 0.75 + 0.4 * Math.max(0, Math.cos(a - 2.4)) + 0.25 * Math.max(0, Math.cos(a - 4.0));
        peaks.push([Math.sin(a) * radius, hgt, -Math.cos(a) * radius]);
      }
      for (let i = 0; i < N; i++) {
        const [x0, h0, z0] = peaks[i], [x1, h1, z1] = peaks[i + 1];
        const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, mh = Math.max(h0, h1) * (0.9 + rnd() * 0.25);
        // two triangles per span: base -> peak
        pos.push(x0, -300, z0, x1, -300, z1, mx, mh, mz);
        pos.push(x0, -300, z0, mx, mh, mz, x0, h0, z0);
        pos.push(mx, mh, mz, x1, -300, z1, x1, h1, z1);
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      // snow caps via vertex colour by height
      const col = [];
      const base = C(color), snow = C(PAL.snowShade).lerp(C(PAL.snow), 0.3);
      for (let i = 0; i < pos.length; i += 3) {
        const y = pos[i + 1];
        const k = THREE.MathUtils.smoothstep(y, height * 0.45, height * 0.8);
        const c = base.clone().lerp(snow, k);
        col.push(c.r, c.g, c.b);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide, transparent: true, opacity: 1, depthWrite: false }));
      m.renderOrder = -9;
      m.frustumCulled = false;
      this.group.add(m);
      this.ridges.push(m);
      return m;
    };
    this.far = ridge(1500, 520, PAL.mountainFar, 11, 70);
    // Pik Talgar 4979 m: a white pyramid towering over the pass, behind the start
    {
      const pg = new THREE.ConeGeometry(420, 820, 5, 1);
      const pc = [];
      const pos = pg.attributes.position;
      const snowC = C(PAL.snow), rockC = C(PAL.mountainFar);
      for (let i = 0; i < pos.count; i++) { const k = THREE.MathUtils.smoothstep(pos.getY(i), -410, 100); const c = rockC.clone().lerp(snowC, 0.35 + k * 0.65); pc.push(c.r, c.g, c.b); }
      pg.setAttribute('color', new THREE.Float32BufferAttribute(pc, 3));
      const peak = new THREE.Mesh(pg.toNonIndexed(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: false }));
      peak.position.set(-260, 150, 1350);
      peak.rotation.y = 0.4;
      peak.renderOrder = -9;
      peak.frustumCulled = false;
      this.group.add(peak);
      this.ridges.push(peak);
      this.peak = peak;
    }
    this.near = ridge(1150, 300, PAL.mountainNear, 23, 54);
    this.near.renderOrder = -8;

    // --- city lights of Almaty: warm points far ahead and below
    const rnd = mulberry32(99);
    const cityPos = [], cityCol = [];
    const warm = [C(PAL.windowGlow), C(PAL.lantern), C(0xfff1d0), C(0xffe0a0), C(0x9fd3ff)];
    for (let i = 0; i < 2600; i++) {
      // a fan-shaped valley ahead (-z)
      const a = (rnd() - 0.5) * 1.6;
      const r = 900 + Math.pow(rnd(), 0.7) * 600;
      // streets: snap some points to lines
      const street = rnd() < 0.6;
      const x = Math.sin(a) * r + (street ? Math.round(rnd() * 20) * 0 : 0);
      const z = -Math.cos(a) * r;
      cityPos.push(x, -330 + rnd() * 6, z);
      const c = warm[Math.floor(rnd() * warm.length)];
      cityCol.push(c.r, c.g, c.b);
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(cityPos, 3));
    cg.setAttribute('color', new THREE.Float32BufferAttribute(cityCol, 3));
    this.cityMat = new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, opacity: 0.0, depthWrite: false, toneMapped: false });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(2400, 24), new THREE.MeshBasicMaterial({ color: 0x0e1424, fog: false, depthWrite: false }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -333; floor.renderOrder = -8;
    this.valley = floor;
    this.group.add(floor);
    this.city = new THREE.Points(cg, this.cityMat);
    this.city.renderOrder = -7;
    this.city.frustumCulled = false;
    this.group.add(this.city);
  }

  setNight(k) { this.night = k; this.uniforms.uNight.value = k; }
  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  }
  setDay(d) { this.day = d; this.uniforms.uDay.value = d; }

  update(dt, camera, progress = 0) {
    this.uniforms.uTime.value += dt;
    this.group.position.set(camera.position.x, camera.position.y, camera.position.z);
    // ridges sit a bit lower when we are high up, rise as we descend
    const lift = -60 + progress * 120;
    this.far.position.y = lift;
    if (this.peak) this.peak.position.y = 150 + lift * 1.2;
    this.near.position.y = lift - 20;
    this.cityMat.opacity = (0.35 + 0.65 * Math.min(1, this.night * 0.8 + progress * 0.6)) * (1 - (this.day || 0));
    this.city.position.y = 80 - progress * 140;
    this.valley.position.y = -333 + this.city.position.y;
    { const vn = this.night; this.valley.material.color.setRGB(0.055 + 0.04 * (1 - vn), 0.075 + 0.04 * (1 - vn), 0.13 + 0.05 * (1 - vn)); }
    const nk = this.night;
    for (const r of this.ridges) r.material.color.setScalar(1 - nk * 0.55);
  }
}
