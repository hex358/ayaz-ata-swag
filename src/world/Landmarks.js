// Shymbulak likeness: the things anyone who has skied there knows (docs/MAPS.md A.4-A.7, docs/RESEARCH.md §1-2).
// Combi-2 on the right of the Talgar bowl (cabins and chairs moving on one rope), Combi-1 on the left down to the base,
// the signpost column, Tenir cabins and Base Camp yurts on the pass, ski-patrol huts, red/blue/black piste poles,
// wooden snow fences on the windy upper banks, the big «ШЫМБҰЛАҚ» letters over the base village, the stepped Medeu dam
// with the lit «Stairway of Health», the stands around the rink and the gondola's lower terminal at Medeu.
// Built once per World from the track; static parts are merged per material, poles and fences are instanced.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PAL, mat, glow } from './palette.js';
import * as M from './models.js';
import { mulberry32 } from './Track.js';

const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _up = new THREE.Vector3(0, 1, 0);
const FONT = '"Unbounded Variable", "Unbounded", "Nunito Variable", system-ui, sans-serif';
const CARRY = 9; // Combi-2 carriers kept around the rider

export class Landmarks {
  constructor(world) {
    this.w = world; this.tr = world.track;
    this.fin = world.level.finishS ?? Infinity;
    this.root = new THREE.Group();
    world.root.add(this.root);
    this.own = [];        // geometries / materials / textures made here
    this.foot = [];       // trees keep out of these {x, s, r}
    this.col = [];        // solid bits the rider can reach
    this._markers();
    this._snowFences();
    this._combi2();
    this._combi1();
    this._pass();
    this._patrolHuts();
    this._bigLetters();
    this._dam();
    this._medeu();
    world._setFootprints().push(...this.foot);
    for (const c of this.col) world.entities.push(c);
  }

  // ---------------------------------------------------------------- helpers
  ground(x, s) { return this.tr.terrainY(x, s); }
  /** x of a point `off` metres beyond the piste edge on `side` */
  edgeX(s, side, off) { const [wl, wr] = this.tr.halfWidths(s); return this.tr.cx(s) + side * ((side < 0 ? wl : wr) + off); }
  solid(x, s, r, h) { const y = this.ground(x, s); this.col.push({ type: 'wall', kind: 'wall', s, x, y, z: -s, r, solid: true, top: y + h, alive: true, obj: null, extra: [] }); }
  /** merge a built group (World._bake) and hang it under the root */
  bake(g) { const b = this.w._bake(g); this.root.add(b); return b; }

  // ---------------------------------------------------------------- piste poles
  /** red poles along the Talgar and Asiada runs, blue on the Professor, black down the forest line under the gondola */
  _markers() {
    const tr = this.tr, pts = [];
    const skip = [[1480, 1625], [3340, 3560], [4770, 4805]];
    for (let s = 36; s < Math.min(this.fin - 70, 5740); s += 26) {
      if (skip.some(([a, b]) => s > a && s < b)) continue;
      const col = s < 2860 ? PAL.giftRed : s < 3395 ? PAL.chapan : PAL.pole;
      for (const side of [-1, 1]) { const x = this.edgeX(s, side, 1.1); pts.push([x, this.ground(x, s) - 0.1, -s, col]); }
    }
    const pole = new THREE.CylinderGeometry(0.04, 0.05, 1.7, 5); pole.translate(0, 0.85, 0);
    const cap = new THREE.CylinderGeometry(0.056, 0.056, 0.32, 5); cap.translate(0, 1.56, 0);
    const pm = new THREE.MeshStandardMaterial({ color: PAL.fur, roughness: 0.55, flatShading: true });
    this.own.push(pole, cap, pm);
    const body = new THREE.InstancedMesh(pole, pm, pts.length), top = new THREE.InstancedMesh(cap, mat(PAL.fur), pts.length);
    pts.forEach(([x, y, z, c], i) => {
      _m4.makeTranslation(x, y, z);
      body.setMatrixAt(i, _m4); top.setMatrixAt(i, _m4);
      body.setColorAt(i, _c.set(c));
    });
    for (const im of [body, top]) { im.castShadow = false; im.receiveShadow = true; im.computeBoundingSphere(); this.root.add(im); }
    this.poles = [body, top];
  }

  // ---------------------------------------------------------------- wooden snow fences on the upper banks
  _snowFences() {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64;
    const x = c.getContext('2d');
    x.clearRect(0, 0, 128, 64);
    x.fillStyle = '#' + new THREE.Color(PAL.woodDark).getHexString();
    for (let i = 0; i < 128; i += 11) x.fillRect(i, 4, 6, 60);   // slats with gaps: the wind passes, the snow drops
    x.fillRect(0, 14, 128, 5); x.fillRect(0, 44, 128, 5);         // two rails
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping;
    const m = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide });
    const panel = new THREE.PlaneGeometry(6, 1.5); panel.translate(0, 0.85, 0);
    const uv = panel.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 3);
    const post = new THREE.BoxGeometry(0.1, 1.8, 0.1); post.translate(-3, 0.75, 0);
    const post2 = post.clone(); post2.translate(6, 0, 0);
    const posts = mergeGeometries([post, post2]);
    post.dispose(); post2.dispose();
    this.own.push(tex, m, panel, posts);
    const tr = this.tr, rnd = mulberry32(3200), list = [];
    for (let s = 230; s < 1260; s += 6.4) {
      for (const [side, off] of [[-1, 40], [-1, 68], [1, 44], [1, 74]]) {
        if (rnd() < 0.38) continue;           // broken rows, the way they stand on a real slope
        const xx = this.edgeX(s, side, off + Math.sin(s * 0.013 + off) * 6);
        list.push([xx, this.ground(xx, s) - 0.2, -s, Math.atan(tr.dcx(s)) + Math.PI / 2 + (rnd() - 0.5) * 0.12]);
      }
    }
    const a = new THREE.InstancedMesh(panel, m, list.length), b = new THREE.InstancedMesh(posts, mat(PAL.woodDark), list.length);
    list.forEach(([px, py, pz, ry], i) => {
      _m4.compose(_v.set(px, py, pz), _q.setFromAxisAngle(_up, ry), _s.set(1, 1, 1));
      a.setMatrixAt(i, _m4); b.setMatrixAt(i, _m4);
    });
    for (const im of [a, b]) { im.computeBoundingSphere(); this.root.add(im); }
    this.fences = [a, b];
  }

  // ---------------------------------------------------------------- lifts
  /** a rope line through towers [{x, s, top}]: point at distance s along the run, lane = +-2.25 m across */
  _rope(T) {
    return (s, lane, out) => {
      let i = 0;
      while (i < T.length - 2 && s >= T[i + 1].s) i++;
      const a = T[i], b = T[i + 1], f = Math.max(0, Math.min(1, (s - a.s) / (b.s - a.s)));
      out.set(a.x + (b.x - a.x) * f + lane, a.top + (b.top - a.top) * f - 2.2 * Math.max(1, (b.s - a.s) / 120) * 4 * f * (1 - f), -s);
      return out;
    };
  }
  _cable(T, at) {
    const pts = [], p = new THREE.Vector3(), q = new THREE.Vector3();
    for (const lane of [-2.25, 2.25]) {
      at(T[0].s, lane, q);
      for (let s = T[0].s + 6; s <= T[T.length - 1].s + 0.01; s += 6) { at(s, lane, p); pts.push(q.x, q.y, q.z, p.x, p.y, p.z); q.copy(p); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.own.push(g);
    const l = new THREE.LineSegments(g, this.w.cableMat);
    this.root.add(l);
    return l;
  }
  /** a lift terminal: grey shed, bull-wheel, orange sponsor canopy (like the real Combi stations), facing the piste */
  _terminal(x, s, side, wheelZ) {
    const W = this.w, g = new THREE.Group();
    W._box(g, 9, 4.6, 8, mat(PAL.rock), 0, 2.3, 0);
    W._box(g, 9.6, 0.4, 8.6, mat(PAL.snow), 0, 4.8, 0);
    W._bullWheel(g, 0, 5.4, wheelZ, 2.4);
    W._windows(g, 7, 2, 0, 2.5, 4.06, 0, 5, 1, 61 + Math.abs(Math.round(s)), 0.9);
    W._canopy(g, 7, 3.6, -side * 7, 0, 0, Math.PI / 2);
    g.position.set(x, this.ground(x, s) - 0.3, -s);
    this.bake(g);
    this.solid(x, s, 4.6, 5);
    this.foot.push({ x, s, r: 12 });
  }

  /** Combi-2: the pass -> the mid-station on the right of the Talgar run; 8-seat cabins alternate with 4-seat chairs */
  _combi2() {
    const T = [];
    const put = (s, h) => { const x = this.edgeX(s, 1, 30); const g = this.ground(x, s); T.push({ s, x, ground: g, top: g + h }); };
    put(-22, 6.6);
    for (let s = 70; s <= 1430; s += 120) put(s, 11.2);
    put(1520, 6.6);
    const parts = new THREE.Group();
    for (const t of T.slice(1, -1)) {
      const tw = M.createGondolaTower(11);
      tw.position.set(t.x, t.ground, -t.s);
      parts.add(tw);
      this.solid(t.x, t.s, 0.9, 11);
      this.foot.push({ x: t.x, s: t.s, r: 4 });
    }
    this.bake(parts);
    this._terminal(T[0].x + 1.5, T[0].s, 1, 0);
    this._terminal(T[T.length - 1].x + 1.5, T[T.length - 1].s, 1, 0);
    this.c2 = { T, at: this._rope(T) };
    this._cable(T, this.c2.at);
    // carriers: cabins and chairs alternate on the rope, going up on one side and down on the other
    this.carriers = [];
    for (let i = 0; i < CARRY; i++) {
      const o = i % 2 ? this.w._chair() : M.createGondolaCabin();
      if (!(i % 2)) o.scale.setScalar(0.82);
      o.traverse((m) => { if (m.isMesh) m.castShadow = false; });
      this.root.add(o);
      this.carriers.push(o);
    }
    this.cP = new THREE.Vector3();
  }

  /** Combi-1 from the mid-station down to the towers the base already has (left of the Asiada run) */
  _combi1() {
    const first = this.w.level.fixed.filter((f) => f.type === 'set' && f.kind === 'lifttower').sort((a, b) => a.s - b.s)[0];
    if (!first) return;
    const T = [];
    for (let s = 1650; s < first.s - 60; s += 125) { const x = this.edgeX(s, -1, 26); const g = this.ground(x, s); T.push({ s, x, ground: g, top: g + 12.4 }); }
    T.push({ s: first.s, x: first.x, ground: first.y, top: first.y + 12.4 });
    const at = this._rope(T), parts = new THREE.Group(), p = new THREE.Vector3();
    T.slice(0, -1).forEach((t, i) => {
      const tw = M.createGondolaTower(12);
      tw.position.set(t.x, t.ground, -t.s);
      parts.add(tw);
      this.solid(t.x, t.s, 0.9, 12);
      this.foot.push({ x: t.x, s: t.s, r: 4 });
      // one cabin and one chair hang on each span, as on the lower towers
      const nx = T[i + 1], cab = M.createGondolaCabin(), ch = this.w._chair();
      at(t.s + (nx.s - t.s) * 0.33, -2.25, p); cab.position.copy(p); parts.add(cab);
      at(t.s + (nx.s - t.s) * 0.66, 2.25, p); ch.position.copy(p); parts.add(ch);
    });
    this.bake(parts);
    this._cable(T, at);
  }

  // ---------------------------------------------------------------- Talgar pass
  /** the signpost column (brown arrows, one yellow), Tenir cabins with saunas, Base Camp yurts */
  _pass() {
    const W = this.w, g = new THREE.Group();
    // signpost column by the start gate
    const sx = this.tr.cx(16) - 15, sy = this.ground(sx, 16);
    const col = new THREE.Group(); col.position.set(sx, sy, -16); g.add(col);
    W._box(col, 0.32, 4.6, 0.32, mat(PAL.woodDark), 0, 2.3, 0);
    W._box(col, 0.42, 0.14, 0.42, mat(PAL.snow), 0, 4.66, 0);
    const shape = new THREE.Shape([new THREE.Vector2(0, -0.17), new THREE.Vector2(1.25, -0.17), new THREE.Vector2(1.5, 0), new THREE.Vector2(1.25, 0.17), new THREE.Vector2(0, 0.17)]);
    const arrow = W._geo(new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false }));
    const rnd = mulberry32(3186);
    for (let k = 0; k < 10; k++) {
      const a = new THREE.Mesh(arrow, mat(k === 8 ? PAL.giftGold : PAL.wood));
      a.position.set(0, 4.2 - k * 0.36, 0); a.rotation.y = rnd() * Math.PI * 2;
      a.position.x = Math.cos(a.rotation.y) * 0.16; a.position.z = -Math.sin(a.rotation.y) * 0.16;
      col.add(a);
    }
    this.solid(sx, 16, 0.5, 4.6);
    // Tenir Eco Hotel: little timber cabins behind-right of the top station, each with its own sauna stove
    for (let k = 0; k < 3; k++) {
      const s = -52 - k * 15, x = this.edgeX(s, 1, 18 + k * 8);
      const c = new THREE.Group(); c.position.set(x, this.ground(x, s) - 0.2, -s); c.rotation.y = -0.4 + k * 0.2; g.add(c);
      W._box(c, 4.2, 2.8, 3.6, mat(PAL.logDark), 0, 1.4, 0);
      const r = new THREE.Group(); c.add(r); W._roof(r, 4.2, 3.6, 2.8, 1.5, mat(PAL.roofRed), mat(PAL.logDark));
      W._box(c, 1.1, 0.8, 0.06, glow(PAL.windowGlow, 1.6), 0.9, 1.5, 1.83);
      W._box(c, 0.8, 1.7, 0.06, mat(PAL.woodLight), -1.1, 0.85, 1.83);
      W._box(c, 0.35, 1.2, 0.35, mat(PAL.stone), 1.4, 4.2, -0.6);
      this.foot.push({ x, s, r: 6 });
    }
    // Base Camp yurts on the left
    for (let k = 0; k < 2; k++) {
      const s = -40 - k * 16, x = this.edgeX(s, -1, 14 + k * 10);
      const y = M.createYurt(); y.scale.setScalar(0.75); y.position.set(x, this.ground(x, s) - 0.1, -s); y.rotation.y = 0.6 + k;
      g.add(y);
      this.foot.push({ x, s, r: 7 });
    }
    this.bake(g);
  }

  /** red rescue huts with a white cross: on the pass, at the mid-station, at the base */
  _patrolHuts() {
    const W = this.w;
    for (const [s, side] of [[66, -1], [1590, 1], [3330, 1]]) {
      const x = this.edgeX(s, side, 9), g = new THREE.Group();
      g.position.set(x, this.ground(x, s) - 0.15, -s); g.rotation.y = side * -0.5;
      W._box(g, 3.4, 2.6, 3.2, mat(PAL.roofRed), 0, 1.3, 0);
      const r = new THREE.Group(); g.add(r); W._roof(r, 3.4, 3.2, 2.6, 1.2, mat(PAL.rockDark), mat(PAL.roofRed));
      W._box(g, 1.3, 0.36, 0.06, mat(PAL.fur), 0, 1.9, 1.64);
      W._box(g, 0.36, 1.3, 0.06, mat(PAL.fur), 0, 1.9, 1.64);
      W._box(g, 0.06, 0.8, 1.0, glow(PAL.windowGlow, 1.5), side * -1.73, 1.5, 0);
      W._box(g, 0.08, 3.4, 0.08, mat(PAL.pole), 1.9, 1.7, 1.3);
      W._box(g, 0.9, 0.6, 0.04, mat(PAL.fur), 2.35, 3.1, 1.3);
      W._box(g, 0.5, 0.14, 0.05, mat(PAL.giftRed), 2.35, 3.1, 1.33);
      W._box(g, 0.14, 0.5, 0.05, mat(PAL.giftRed), 2.35, 3.1, 1.33);
      this.bake(g);
      this.solid(x, s, 2.2, 3.8);
      this.foot.push({ x, s, r: 5 });
    }
  }

  /** big letters on the bank above the hotel, warm at night: «ШЫМБҰЛАҚ» (kk) / «ШЫМБУЛАК» / «SHYMBULAK» */
  _bigLetters() {
    const text = this.w.t('sign_shymbulak_big');
    const c = document.createElement('canvas'); c.width = 1536; c.height = 256;
    const x = c.getContext('2d');
    x.clearRect(0, 0, c.width, c.height);
    let size = 200;
    x.font = `800 ${size}px ${FONT}`;
    while (size > 60 && x.measureText(text).width > c.width - 60) { size -= 8; x.font = `800 ${size}px ${FONT}`; }
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineJoin = 'round'; x.lineWidth = 18; x.strokeStyle = '#' + new THREE.Color(PAL.woodDark).getHexString();
    x.strokeText(text, c.width / 2, c.height / 2 + 8);
    x.fillStyle = '#' + new THREE.Color(PAL.windowGlow).getHexString();
    x.fillText(text, c.width / 2, c.height / 2 + 8);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.3, toneMapped: false, color: new THREE.Color(1.5, 1.45, 1.35) });
    const geo = new THREE.PlaneGeometry(32, 32 / 6);
    this.own.push(tex, m, geo);
    const s = 3300, xx = this.edgeX(s, 1, 62), y = this.ground(xx, s);
    const g = new THREE.Group(); g.position.set(xx, y, -s); g.rotation.y = -0.42; this.root.add(g);
    const sign = new THREE.Mesh(geo, m); sign.position.y = 5.2; g.add(sign);
    // the frame it stands on (built apart, merged, then hung in the sign's own frame)
    const f = new THREE.Group();
    for (const px of [-13, -4.5, 4.5, 13]) this.w._box(f, 0.25, 5.6, 0.25, mat(PAL.rock), px, 2.6, -0.4);
    this.w._box(f, 31, 0.22, 0.22, mat(PAL.rock), 0, 2.9, -0.4);
    for (const px of [-12, -4, 4, 12]) this.w._box(f, 0.5, 0.3, 0.4, glow(PAL.lantern, 2.4), px, 2.4, 0.3);
    g.add(this.w._bake(f));
    this.foot.push({ x: xx, s, r: 18 });
  }

  // ---------------------------------------------------------------- Medeu
  /** the mudflow dam above the rink: three stepped stone terraces across the valley and the lit Stairway of Health */
  _dam() {
    const W = this.w, g = new THREE.Group();
    const stone = mat(PAL.damStone), snow = mat(PAL.snow), lamp = glow(PAL.lantern, 2.6);
    const seg = W._geo(new THREE.BoxGeometry(10.6, 3.4, 2.6)), cap = W._geo(new THREE.BoxGeometry(10.6, 0.35, 3.0));
    const bulb = W._geo(new THREE.SphereGeometry(0.28, 6, 5)), postG = W._geo(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 5));
    // the crest and three levels below it; each wall follows the bank up both sides of the valley
    for (let k = 0; k < 4; k++) {
      const s = 5478 + k * 56;
      for (const side of [-1, 1]) {
        for (let d = 4; d < 150; d += 10) {
          const xa0 = this.edgeX(s, side, d), xb0 = this.edgeX(s, side, d + 10);
          const xa = Math.min(xa0, xb0), xb = Math.max(xa0, xb0), ya = this.ground(xa, s), yb = this.ground(xb, s);
          const a = Math.atan2(yb - ya, xb - xa), xm = (xa + xb) / 2, ym = (ya + yb) / 2;
          const b = new THREE.Mesh(seg, stone); b.position.set(xm, ym + 0.9, -s); b.rotation.z = a; g.add(b);
          const c = new THREE.Mesh(cap, snow); c.position.set(xm - Math.sin(a) * 1.85, ym + 0.9 + Math.cos(a) * 1.85, -s); c.rotation.z = a; g.add(c);
          if (d < 60) this.solid(xm, s, 3.2, 2.6);
          if (d % 20 === 4) this.foot.push({ x: xm, s, r: 11 });
          if (k === 0 && d % 20 === 14) { const l = new THREE.Mesh(bulb, lamp); l.position.set(xm, ym + 3.4, -s + 0.6); g.add(l); }
        }
      }
    }
    // the Stairway of Health: a white zig-zag up the right flank, lamps at every turn
    const steps = W._geo(new THREE.BoxGeometry(1.6, 0.25, 1));
    let prev = null;
    for (let i = 0; i <= 18; i++) {
      const s = 5660 - i * 10.5, side = i % 2 ? 1 : 0;
      const xx = this.edgeX(s, 1, 22 + side * 22), y = this.ground(xx, s) + 0.1;
      const p = new THREE.Vector3(xx, y, -s);
      if (prev) {
        const len = p.distanceTo(prev), st = new THREE.Mesh(steps, snow);
        st.position.copy(p).add(prev).multiplyScalar(0.5);
        st.lookAt(p); st.scale.z = len;
        g.add(st);
      }
      const post = new THREE.Mesh(postG, mat(PAL.pole)); post.position.set(xx, y + 1.2, -s); g.add(post);
      const l = new THREE.Mesh(bulb, lamp); l.position.set(xx, y + 2.5, -s); g.add(l);
      this.foot.push({ x: xx, s, r: 6 });
      prev = p;
    }
    this.bake(g);
  }

  /** the stands around the rink (grey concrete, rows of red/blue/yellow seats) and the gondola's lower terminal */
  _medeu() {
    const W = this.w;
    this._lowerTerminal();
    if (!Number.isFinite(this.fin)) return;
    const tr = this.tr, sm = this.fin + 45, cx = tr.cx(sm), y0 = tr.terrainY(cx, sm);
    const g = new THREE.Group(); g.position.set(cx, y0, -sm);
    const conc = mat(PAL.stone), seats = [mat(PAL.giftRed), mat(PAL.chapan), mat(PAL.giftGold)];
    // far side: a long stand behind the New Year tree, rising away from the ice
    for (let k = 0; k < 8; k++) {
      const z = -33 - k * 1.8, y = 0.5 + k * 1.05;
      W._box(g, 84 - k * 2, y + 0.6, 1.8, conc, 0, (y + 0.6) / 2 - 0.6, z);
      for (let j = 0; j < 8; j++) W._box(g, 9.4, 0.32, 0.7, seats[(j + k) % 3], -36.75 + j * 10.5, y + 0.15, z + 0.3);
    }
    // short ends: stands curving round the oval
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 6; k++) {
        const x = sx * (46 + k * 1.8), y = 0.5 + k * 1.05;
        W._box(g, 1.8, y + 0.6, 40, conc, x, (y + 0.6) / 2 - 0.6, -8);
        for (let j = 0; j < 4; j++) W._box(g, 0.7, 0.32, 8.8, seats[(j + k + 1) % 3], x - sx * 0.3, y + 0.15, -23 + j * 10);
      }
    }
    this.bake(g);
  }

  /** the gondola's lower terminal at Medeu: past the last tower, on the left; the rope runs into it */
  _lowerTerminal() {
    const W = this.w, P = W.pylons;
    if (P && P.length) {
      const last = W.towerPos(P[P.length - 1]);
      const s = last.s + 34, x = this.edgeX(s, -1, 22), y = this.ground(x, s);
      const st = W._setTemplate('gondolastation', {}).clone();
      st.position.set(x, y - 0.4, -s); st.rotation.y = Math.PI / 2;
      this.root.add(st);
      for (let d = -10; d <= 10; d += 7) this.solid(x, s + d, 7, 10);
      this.foot.push({ x, s, r: 16 });
      const pts = [];
      for (const lane of [-2.25, 2.25]) pts.push(last.x + lane, last.top, -last.s, x + lane, y + 8.6, -(s - 10));
      const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      this.own.push(cg);
      this.root.add(new THREE.LineSegments(cg, W.cableMat));
    }
  }

  // ---------------------------------------------------------------- frame
  update(dt, sPlayer) {
    if (!this.c2) return;
    const T = this.c2.T, s0 = T[0].s + 8, s1 = T[T.length - 1].s - 8;
    this.t = (this.t || 0) + dt;
    // keep the carriers on the stretch of rope around the rider, gliding 4 m/s (up the left lane, down the right)
    const base = Math.floor((sPlayer - 160) / 40) * 40;
    for (let i = 0; i < CARRY; i++) {
      const o = this.carriers[i], dir = i % 2 ? -1 : 1;
      const sC = base + i * 40 + (((this.t * 4 * dir) % 40) + 40) % 40;
      if (sC < s0 || sC > s1) { o.visible = false; continue; }
      this.c2.at(sC, dir * 2.25, this.cP);
      o.visible = true;
      o.position.copy(this.cP);
      o.rotation.z = Math.sin(this.t * 1.1 + i) * 0.03;
    }
  }

  dispose() {
    for (const o of this.own) o.dispose();
    for (const im of [...(this.poles || []), ...(this.fences || [])]) im.dispose();
    if (this.root.parent) this.root.parent.remove(this.root);
  }
}
