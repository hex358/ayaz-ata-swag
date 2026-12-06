// Little 3D things the side quests put on the mountain: quest markers, beacons,
// tripods, a tea table and thermos, dark lanterns, golden tangerines, coal on
// marmot mounds, legend stones, slalom flags, express-lane arrows, name tags.
// Geometry, textures and own materials are made once per run and disposed with it;
// palette materials (mat / glow) are shared caches and are never disposed here.
import * as THREE from 'three';
import { PAL, mat, glow } from '../world/palette.js';
import * as M from '../world/models.js';

const css = (c, a = 1) => { const k = new THREE.Color(c); return `rgba(${Math.round(k.r * 255)},${Math.round(k.g * 255)},${Math.round(k.b * 255)},${a})`; };

export class Props {
  constructor() {
    this.geos = []; this.mats = []; this.texs = [];
    const G = (g) => { this.geos.push(g); return g; };
    // marker: a warm ring lying on the snow + a soft light column
    this.ringGeo = G(new THREE.RingGeometry(2.3, 2.95, 48).rotateX(-Math.PI / 2));
    this.ringMat = this._own(new THREE.MeshBasicMaterial({ color: new THREE.Color(PAL.windowGlow).multiplyScalar(1.7), transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 }));
    this.discGeo = G(new THREE.CircleGeometry(2.3, 40).rotateX(-Math.PI / 2));
    this.discMat = this._own(new THREE.MeshBasicMaterial({ color: new THREE.Color(PAL.windowGlow).multiplyScalar(0.5), transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.columnGeo = G(new THREE.CylinderGeometry(0.5, 1.6, 26, 12, 1, true).translate(0, 13, 0));
    this.haloTex = this._tex(this._radial());
    this.columnMat = this._own(new THREE.MeshBasicMaterial({ map: this._tex(this._fadeUp()), color: new THREE.Color(PAL.windowGlow).multiplyScalar(0.9), transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    // beacon above a quest giver
    this.diamondGeo = G(new THREE.OctahedronGeometry(0.3, 0).scale(1, 1.5, 1));
    // halo sprites by colour
    this.halo = {};
    // express-lane arrow (points down the slope, -Z)
    const sh = new THREE.Shape();
    sh.moveTo(0, 1.3); sh.lineTo(1.5, -0.2); sh.lineTo(1.5, -1.0); sh.lineTo(0, 0.5); sh.lineTo(-1.5, -1.0); sh.lineTo(-1.5, -0.2); sh.closePath();
    this.chevGeo = G(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2));
    // blue on white snow: normal blending, additive would vanish on the lit snow
    this.chevMat = this._own(new THREE.MeshBasicMaterial({ color: new THREE.Color(PAL.chapan), transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 }));
    // small solids
    this.box = G(new THREE.BoxGeometry(1, 1, 1));
    this.cyl = G(new THREE.CylinderGeometry(0.5, 0.5, 1, 10));
    this.sph = G(new THREE.SphereGeometry(0.5, 10, 8));
    this.cone = G(new THREE.ConeGeometry(0.5, 1, 8));
    this.coalGeo = G(new THREE.DodecahedronGeometry(0.3, 0));
    this.stoneGeo = G(new THREE.IcosahedronGeometry(0.55, 0).scale(0.75, 1.2, 0.6));
    this.goldMat = mat(PAL.giftGold, { metalness: 0.75, roughness: 0.25, emissive: PAL.giftGold, emissiveIntensity: 0.65 });
    this.stoneMat = mat(PAL.ice, { emissive: PAL.akshakar, emissiveIntensity: 1.1, roughness: 0.3 });
    this.camTex = this._tex(this._cameraIcon());
    this.camMat = this._own(new THREE.SpriteMaterial({ map: this.camTex, color: new THREE.Color(PAL.uiInk), transparent: true, depthWrite: false, toneMapped: false }));
  }

  _own(m) { this.mats.push(m); return m; }
  _tex(canvas) { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; this.texs.push(t); return t; }
  _radial() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); return c;
  }
  _fadeUp() {
    const c = document.createElement('canvas'); c.width = 4; c.height = 64;
    const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(255,255,255,0.25)'); g.addColorStop(1, 'rgba(255,255,255,0.55)');
    x.fillStyle = g; x.fillRect(0, 0, 4, 64); return c;
  }
  _cameraIcon() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = css(PAL.uiNight, 0.78); x.beginPath(); x.arc(64, 64, 60, 0, Math.PI * 2); x.fill();
    x.strokeStyle = css(PAL.uiWarm); x.lineWidth = 6; x.stroke();
    x.fillStyle = css(PAL.uiInk);
    x.beginPath(); x.roundRect(26, 44, 76, 50, 10); x.fill();
    x.fillRect(48, 34, 30, 14);
    x.fillStyle = css(PAL.uiNight); x.beginPath(); x.arc(64, 69, 17, 0, Math.PI * 2); x.fill();
    x.fillStyle = css(PAL.uiWarm); x.beginPath(); x.arc(64, 69, 10, 0, Math.PI * 2); x.fill();
    return c;
  }

  /** additive glow sprite in a palette colour */
  haloSprite(color, size = 1.4) {
    let m = this.halo[color];
    if (!m) m = this.halo[color] = this._own(new THREE.SpriteMaterial({ map: this.haloTex, color: new THREE.Color(color), transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
    const s = new THREE.Sprite(m);
    s.scale.setScalar(size);
    return s;
  }

  /** the "ride into me" circle on the snow with a soft light column */
  marker() {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(this.ringGeo, this.ringMat); ring.renderOrder = 3;
    const disc = new THREE.Mesh(this.discGeo, this.discMat); disc.renderOrder = 2;
    const col = new THREE.Mesh(this.columnGeo, this.columnMat); col.renderOrder = 4; col.scale.set(1, 0.35, 1);
    g.add(disc, ring, col);
    g.userData.ring = ring;
    return g;
  }

  /** floating diamond over a quest giver's head */
  beacon(color = PAL.windowGlow) {
    const g = new THREE.Group();
    const d = new THREE.Mesh(this.diamondGeo, glow(color, 2.4));
    g.add(d, this.haloSprite(color, 1.8));
    return g;
  }

  /** a canvas label over a character ("Жылдам Жанар") */
  nameTag(text, color = PAL.uiWarm) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 112;
    const x = c.getContext('2d');
    x.font = '800 54px "Nunito Variable", system-ui, sans-serif';
    const w = Math.min(500, x.measureText(text).width + 56);
    x.fillStyle = css(PAL.uiNight, 0.8); x.beginPath(); x.roundRect((512 - w) / 2, 8, w, 92, 46); x.fill();
    x.strokeStyle = css(color); x.lineWidth = 5; x.stroke();
    x.fillStyle = css(PAL.uiInk); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 56);
    const tex = this._tex(c);
    const m = this._own(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
    const s = new THREE.Sprite(m);
    s.scale.set(2.6, 2.6 * 112 / 512, 1);
    s.renderOrder = 8;
    return s;
  }

  _part(g, geo, m, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz);
    o.castShadow = false; // the slope scene gets no new shadow casters
    g.add(o);
    return o;
  }

  /** wooden tripod with a box camera on top; a camera icon floats above */
  tripod() {
    const g = new THREE.Group();
    const wd = mat(PAL.woodDark);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      this._part(g, this.cyl, wd, Math.sin(a) * 0.28, 0.62, Math.cos(a) * 0.28, 0.06, 1.3, 0.06, Math.cos(a) * 0.38, 0, -Math.sin(a) * 0.38);
    }
    this._part(g, this.box, mat(PAL.pole), 0, 1.36, 0, 0.42, 0.3, 0.26);
    this._part(g, this.cyl, mat(PAL.silver), 0, 1.36, -0.2, 0.2, 0.18, 0.2, Math.PI / 2);
    this._part(g, this.box, glow(PAL.garlandA, 2), 0.14, 1.55, 0.02, 0.07, 0.07, 0.07);
    const icon = new THREE.Sprite(this.camMat); icon.scale.setScalar(1.25); icon.position.y = 2.6; icon.renderOrder = 7;
    g.add(icon);
    g.userData.icon = icon;
    return g;
  }

  /** a thermos (red with a silver cap) */
  thermos() {
    const g = new THREE.Group();
    this._part(g, this.cyl, mat(PAL.giftRed), 0, 0.18, 0, 0.17, 0.36, 0.17);
    this._part(g, this.cyl, mat(PAL.silver), 0, 0.4, 0, 0.18, 0.09, 0.18);
    this._part(g, this.cyl, mat(PAL.ornament), 0, 0.12, 0, 0.175, 0.04, 0.175);
    return g;
  }

  /** a little tea table with a thermos and two cups */
  teaTable() {
    const g = new THREE.Group();
    const w = mat(PAL.wood), s = mat(PAL.snow);
    this._part(g, this.box, w, 0, 0.72, 0, 1.0, 0.07, 0.6);
    for (const [x, z] of [[-0.42, -0.24], [0.42, -0.24], [-0.42, 0.24], [0.42, 0.24]]) this._part(g, this.box, mat(PAL.woodDark), x, 0.36, z, 0.06, 0.72, 0.06);
    this._part(g, this.box, s, 0, 0.77, 0, 0.98, 0.03, 0.56);
    const th = this.thermos(); th.position.set(-0.2, 0.78, 0); g.add(th);
    for (const x of [0.12, 0.3]) this._part(g, this.cyl, mat(PAL.felt), x, 0.84, 0.05, 0.09, 0.11, 0.09);
    g.userData.thermos = th;
    return g;
  }

  /** a lantern post whose lamp starts dark; set(lit, k) switches it */
  lantern() {
    const g = new THREE.Group();
    const wd = mat(PAL.woodDark), ink = mat(PAL.pole);
    this._part(g, this.box, mat(PAL.stone), 0, 0.1, 0, 0.34, 0.2, 0.34);
    this._part(g, this.box, wd, 0, 1.15, 0, 0.14, 2.3, 0.14);
    this._part(g, this.box, wd, 0.24, 2.16, 0, 0.56, 0.08, 0.08);
    const lamp = this._part(g, this.box, ink, 0.44, 1.86, 0, 0.24, 0.3, 0.24);
    this._part(g, this.cone, ink, 0.44, 2.07, 0, 0.42, 0.18, 0.42, 0, Math.PI / 4);
    this._part(g, this.cone, mat(PAL.snow), 0.44, 2.13, 0, 0.3, 0.1, 0.3, 0, Math.PI / 4);
    const halo = this.haloSprite(PAL.lantern, 2.2); halo.position.set(0.44, 1.86, 0); halo.visible = false; g.add(halo);
    g.userData.set = (lit, k = 1) => {
      lamp.material = lit ? glow(PAL.lantern, k > 1.2 ? 3.4 : 2.2) : ink;
      halo.visible = lit; halo.scale.setScalar(2.2 * k);
    };
    return g;
  }

  /** golden tangerine: the usual one, bigger and gold, with a halo */
  goldenTangerine() {
    const g = new THREE.Group();
    const t = M.createTangerine();
    let hit = false;
    t.traverse((o) => { if (o.isMesh && o.material === mat(PAL.tangerine)) { o.material = this.goldMat; hit = true; } });
    if (!hit && t.children[0]) t.children[0].material = this.goldMat; // the fruit is the first part
    t.scale.setScalar(1.9); t.position.y = -0.3;
    g.add(t, this.haloSprite(PAL.giftGold, 1.9));
    return g;
  }

  /** a snow mound with a marmot peeking out and a lump of coal on top */
  coalMound() {
    const g = new THREE.Group();
    const pile = M.createSnowPile(); pile.scale.setScalar(1.3); g.add(pile);
    const marmot = new THREE.Group();
    const fur = mat(PAL.woodLight), ink = mat(PAL.pole);
    this._part(marmot, this.sph, fur, 0, 0.3, 0, 0.42, 0.55, 0.38);
    this._part(marmot, this.sph, fur, 0, 0.66, 0.04, 0.32, 0.28, 0.3);
    for (const s of [-1, 1]) {
      this._part(marmot, this.sph, fur, s * 0.11, 0.8, 0.02, 0.08, 0.08, 0.05);
      this._part(marmot, this.sph, ink, s * 0.07, 0.7, 0.17, 0.05, 0.05, 0.05);
    }
    this._part(marmot, this.sph, ink, 0, 0.64, 0.19, 0.05, 0.04, 0.04);
    marmot.position.set(0.75, 0.05, 0.25);
    g.add(marmot);
    const coal = new THREE.Group();
    this._part(coal, this.coalGeo, mat(PAL.pole, { roughness: 0.4, metalness: 0.3 }), 0, 0, 0, 1, 1, 1);
    coal.add(this.haloSprite(PAL.fire, 1.3));
    g.userData.marmot = marmot;
    g.userData.item = coal;
    return g;
  }

  /** a glowing standing stone of the Okzhetpes legend */
  legendStone() {
    const g = new THREE.Group();
    this._part(g, this.stoneGeo, this.stoneMat, 0, 0, 0, 1, 1, 1);
    g.add(this.haloSprite(PAL.akshakar, 2.4));
    return g;
  }

  /** a pair of slalom flags 2*half apart */
  slalomGate(color, half = 2.6) {
    const g = new THREE.Group();
    const a = M.createFlag(color), b = M.createFlag(color);
    a.position.x = -half; b.position.x = half; b.scale.x = -1;
    g.add(a, b);
    return g;
  }

  /** a kid's bobble hat (thrown in the air when they win the bet) */
  hat(color) {
    const g = new THREE.Group();
    this._part(g, this.cone, mat(color), 0, 0.14, 0, 0.32, 0.3, 0.32);
    this._part(g, this.cyl, mat(PAL.fur), 0, 0.02, 0, 0.34, 0.07, 0.34);
    this._part(g, this.sph, mat(PAL.fur), 0, 0.32, 0, 0.13, 0.13, 0.13);
    return g;
  }

  /** bulb for the arch before the finish */
  bulb(parent, x, y, z) {
    const b = this._part(parent, this.sph, mat(PAL.pole), x, y, z, 0.3, 0.3, 0.3);
    b.castShadow = false;
    return b;
  }

  dispose() {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    for (const t of this.texs) t.dispose();
    this.geos.length = this.mats.length = this.texs.length = 0;
  }
}
