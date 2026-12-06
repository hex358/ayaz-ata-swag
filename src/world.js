import * as THREE from 'three';
import { CHUNK, VIEW_AHEAD, MODES, PALETTES } from './config.js';
import { rng } from './rng.js';
import { centerX, halfWidth, terrainY, addRamp, dropRamps, dropLanes, rampH } from './course.js';
import * as P from './props.js';
import { QuadBuilder, matrix, merge, put, cyl, octa } from './geo.js';
import { planChunk, zoneIndex, setLine, setRun, placeQuestTarget } from './spawner.js';
import { toon, tones, noInk, LOOK } from './post.js';
import { extras } from './world-extra.js';

const U = [-80, -62, -48, -38, -30, -26, -22, -18, -14, -10, -6, -2, 2, 6, 10, 14, 18, 22, 26, 30, 38, 48, 62, 80];
const ROWS = 16;
const SIGNS = [
  ['ГДЕ-ГДЕ?', 'В КАРАГАНДЕ!', '1000 км по прямой'],
  ['BAURSAK', 'ENERGY · 174 BPM'],
  ['ҚАРАҒАНДЫ', 'КӨМІРІ', 'жылу әр үйге'],
  ['ЖАҢА ЖЫЛ', '2027', 'құтты болсын!'],
  ['ТЕМІРТАУ', 'STEEL BOARDS', 'не гнутся с 1960'],
  ['ҚЫМЫЗ', 'COLA · вкус степи'],
  ['ШЫМБҰЛАҚ', '2260 м'],
  ['МЕДЕУ', '1691 м · каток'],
];
const SIGN_COLORS = [
  ['#171a46', '#fff3dc', '#e23b2e'],
  ['#e23b2e', '#fff3dc', '#171a46'],
  ['#ffc531', '#171a46', '#e23b2e'],
  ['#fff3dc', '#171a46', '#2a7fbf'],
];
const vTmp = new THREE.Vector3();

// Groomed snow as a small texture with hard texels: corduroy lines down the
// fall line and a few specks, so the ground visibly streams past at speed.
function snowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, 64, 64);
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  x.fillStyle = '#f1f5fc';
  for (let i = 0; i < 64; i += 8) x.fillRect(i, 0, 2, 64);
  for (let i = 0; i < 26; i++) {
    x.fillStyle = r() > 0.6 ? '#cfdcf3' : '#dde7f8';
    x.fillRect(Math.floor(r() * 64), Math.floor(r() * 64), 1 + Math.floor(r() * 5), 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  return t;
}

export class World {
  constructor(scene, fx) {
    this.scene = scene;
    this.fx = fx;
    this.chunks = new Map();
    this.matLit = toon({ vertexColors: true });
    // snow takes the light at a lower angle than props, so the piste is not one big shade
    this.matSnow = noInk(toon({ vertexColors: true, map: snowTexture(), gradientMap: tones(3, 5) }), true);
    this.matRamp = toon({ vertexColors: true, side: THREE.DoubleSide });
    this.matGlow = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.proto = {
      spruce: [P.tree('tree-snow-a', 9), P.tree('tree-snow-b', 12), P.tree('tree-snow-c', 7), P.tree('tree', 8)],
      tree: P.tree('tree-snow-c', 5.4),
      rock: P.model('rocks-small', 1.6),
      rocks: [P.model('rocks-small', 1.5), P.model('rocks-medium', 1.4), P.model('rocks-large', 1.2)],
      snowman: P.snowman(),
      fence: { 6: P.fence(6), 7: P.fence(7) },
      lamp: P.lamp(),
      chalet: [P.chalet(1), P.chalet(-1)],
      yurt: P.yurt(),
      pylon: P.pylon(),
      cabin: P.cabin(),
      bigTree: P.bigTree(),
      deer: P.model('reindeer', 1.9),
      guard: P.model('nutcracker', 2.6),
      sled: P.model('sled', 2),
      cookie: P.cookieGeo(),
      flag: P.flag(),
      gift: P.giftGeo(),
      power: { milk: P.powerGeo('milk'), magnet: P.powerGeo('magnet'), x2: P.powerGeo('x2'), samovar: P.powerGeo('samovar'), bell: P.powerGeo('bell') },
      npc: [],
    };
    for (let k = 0; k < 4; k++) for (let c = 0; c < 3; c++) this.proto.npc.push(P.npc(k, k * 2 + c, c === 2));
    this.modeId = 'delivery';
    this.seed = 1;
    this.smokeT = 0;
    this.opts = {};
    this.initExtras();
  }

  // pool: the pickups that may lie on the piste in this run.
  // opts: what the letters in hand ask of it, { want: a mini-game, find: a lost thing }
  reset(modeId, seed, d = 0, pool = ['milk'], opts = {}) {
    for (const i of [...this.chunks.keys()]) this.drop(i);
    dropRamps(() => false);
    dropLanes(() => false);
    this.rival.visible = false;
    this.opts = opts;
    this.modeId = modeId;
    this.seed = seed;
    this.pool = pool;
    // the line and its bends come from the seed, before any chunk is built
    setLine(seed);
    setRun(modeId, seed, opts);
    this.pal = PALETTES[MODES[modeId].palette];
    this.update(d, 0, true);
  }

  // a place for a quest target on this run: { x, y, z, u, d } (see spawner.js placeQuestTarget)
  questTarget(kind) {
    const p = placeQuestTarget(kind);
    const x = centerX(p.d) + p.u;
    return { ...p, x, y: terrainY(x, p.d), z: -p.d };
  }

  drop(i) {
    const c = this.chunks.get(i);
    if (!c) return;
    this.scene.remove(c.group);
    c.group.traverse((o) => {
      if (o.geometry && !o.userData.shared) o.geometry.dispose();
    });
    dropRamps((r) => r.chunk !== i);
    dropLanes((l) => l.chunk !== i);
    this.chunks.delete(i);
  }

  update(d, dt, all = false) {
    const a = Math.floor((d - 100) / CHUNK);
    const b = Math.floor((d + VIEW_AHEAD) / CHUNK);
    for (const i of [...this.chunks.keys()]) if (i < a || i > b) this.drop(i);
    for (let i = a; i <= b; i++) {
      if (this.chunks.has(i)) continue;
      this.build(i);
      if (!all) break; // one chunk per frame keeps the frame time flat
    }
    this.lightPools(d);
    this.smokeT -= dt;
    const smoke = this.smokeT <= 0;
    if (smoke) this.smokeT = 0.45;
    const t = performance.now() / 1000;
    this.moveRival(dt);
    for (const c of this.near(d, 30, 260)) {
      this.animate(c, t);
      for (const p of c.powerups) if (!p.taken) p.mesh.rotation.y = t * 2.4;
      for (const h of c.houses) {
        const hop = h.cheer > 0 ? Math.abs(Math.sin(h.cheer * 9)) * 0.8 : Math.abs(Math.sin(t * 2.2 + h.d)) * 0.12;
        h.npc.position.y = h.npcY + hop;
        if (h.cheer > 0) h.cheer -= dt;
        if (smoke) this.fx.smoke(h.chimney.x, h.chimney.y, h.chimney.z);
      }
    }
  }

  // the shader takes the pools of light nearest to the stretch in view
  lightPools(d) {
    const list = [];
    for (const c of this.near(d, 60, 300)) list.push(...c.pools);
    list.sort((a, b) => Math.abs(a[3] - d - 50) - Math.abs(b[3] - d - 50));
    LOOK.uPools.value.forEach((v, i) => (list[i] ? v.set(list[i][0], list[i][1], list[i][2]) : v.set(0, 0, 0.001)));
  }

  *near(d, back, ahead) {
    for (let i = Math.floor((d - back) / CHUNK); i <= Math.floor((d + ahead) / CHUNK); i++) {
      const c = this.chunks.get(i);
      if (c) yield c;
    }
  }

  build(i) {
    const plan = planChunk(i, this.modeId, this.seed, this.pool, this.opts);
    const lane = plan.event ? this.openLane(plan.event) : null;
    const inLane = lane && this.laneItems(plan, lane);
    const d0 = i * CHUNK;
    const r = rng(this.seed * 977 + i * 3571 + 5);
    const zone = zoneIndex(d0, this.modeId);
    const group = new THREE.Group();
    const lit = [];
    const glow = [];
    const lights = [];
    const chunk = { i, group, colliders: [], cookies: [], cookieMesh: null, powerups: [], houses: [], pools: [], arches: [], targets: [], rings: [], shots: [], find: null };
    const X = (u, d) => centerX(d) + u;

    const place = (proto, x, d, ry = 0, s = 1, sink = 0) => {
      const m = matrix(x, terrainY(x, d) - sink, -d, ry, s);
      lit.push(proto.lit.clone().applyMatrix4(m));
      if (proto.glow) glow.push(proto.glow.clone().applyMatrix4(m));
      if (proto.lights) for (const l of proto.lights) {
        vTmp.set(l[0], l[1], l[2]).applyMatrix4(m);
        lights.push([vTmp.x, vTmp.y, vTmp.z, l[3] * s, l[4], l[5], l[6]]);
      }
      if (proto.pool) {
        vTmp.set(proto.pool[0], 0, proto.pool[1]).applyMatrix4(m);
        chunk.pools.push([vTmp.x, vTmp.z, proto.pool[2] * s, d]);
      }
      return m;
    };

    group.add(this.terrain(d0));

    // houses first, so bank trees can keep clear of them
    for (const h of plan.houses) {
      const hw = halfWidth(h.d, h.side);
      const x = X(h.side * (hw + 7.5), h.d);
      const proto = h.kind === 'yurt' ? this.proto.yurt : r.pick(this.proto.chalet);
      const m = place(proto, x, h.d, h.side > 0 ? -0.75 : 0.75, 1, 0.5);
      const porch = new THREE.Vector3(...proto.porch).applyMatrix4(m);
      const chimney = new THREE.Vector3(...proto.chimney).applyMatrix4(m);
      const npc = new THREE.Mesh(r.pick(this.proto.npc), this.matLit);
      npc.userData.shared = true;
      const nx = X(h.side * (hw + 2.6), h.d - 2.5);
      const npcY = terrainY(nx, h.d - 2.5);
      npc.position.set(nx, npcY, -(h.d - 2.5));
      npc.rotation.y = h.side > 0 ? -1.0 : 1.0;
      group.add(npc);
      chunk.houses.push({ x, d: h.d, side: h.side, got: 0, cheer: 0, npc, npcY, porch, chimney });
    }

    // scenery on the banks
    const treeN = Math.round([7, 18, 10][zone] * (plan.forest || 1));
    const cl = plan.clearing;
    for (let k = 0; k < treeN; k++) {
      const side = r.chance(0.5) ? 1 : -1;
      const d = d0 + r.range(0, CHUNK);
      const a = r.range(3.5, 44);
      if (plan.houses.some((h) => h.side === side && Math.abs(h.d - d) < 10 && a < 17)) continue;
      // a clearing in the forest, drawn from the seed
      if (cl && cl.side === side && Math.abs(cl.d - d) < cl.len && a < cl.depth) continue;
      place(r.pick(this.proto.spruce), X(side * (halfWidth(d, side) + a), d), d, r.range(0, 6), r.range(0.75, 1.35), 0.3);
    }
    for (let k = 0; k < (zone === 0 ? 7 : 2); k++) {
      const side = r.chance(0.5) ? 1 : -1;
      const d = d0 + r.range(0, CHUNK);
      place(r.pick(this.proto.rocks), X(side * (halfWidth(d, side) + r.range(4, 40)), d), d, r.range(0, 6), r.range(1, 2.6), 0.2);
    }
    place(this.proto.lamp, X(-(halfWidth(d0 + 20, -1) + 4.5), d0 + 20), d0 + 20, 0);
    place(this.proto.lamp, X(halfWidth(d0 + 60, 1) + 4.5, d0 + 60), d0 + 60, Math.PI);

    if (i > 0 && i % 3 === 1 && plan.kind !== 'finish') this.garland(d0 + 40, 6.5, lit, glow, lights, i);
    if (i > 0 && i % 5 === 2) {
      const side = i % 2 ? 1 : -1;
      const d = d0 + 34;
      const x = X(side * (halfWidth(d, side) + 13), d);
      const y = terrainY(x, d);
      const idx = Math.floor(i / 5) % SIGNS.length;
      const s = P.signMesh('bb' + idx, SIGNS[idx], 9, 4.5, SIGN_COLORS[idx % 4]);
      s.position.set(x, y + 6, -d);
      s.rotation.y = side > 0 ? -0.45 : 0.45;
      s.userData.shared = true;
      group.add(s);
      lit.push(P.posts(6, 5).applyMatrix4(matrix(x, y - 0.5, -d - 0.15, s.rotation.y)));
    }
    if (zone === 1 && plan.kind !== 'finish') this.gondola(d0, lit, glow, lights);

    if (plan.kind === 'start') this.gate(group, lit, glow, lights, 14, 'start', ['СТАРТ', 'ТАЛГАР АСУЫ · 3200 м']);
    if (plan.kind === 'finish') this.finish(group, lit, glow, lights, d0, r, chunk.pools);

    // obstacles
    for (const o of plan.obstacles) {
      const x = X(o.u, o.d);
      const y = terrainY(x, o.d);
      const col = { type: o.type, x, d: o.d, y, dead: false, near: false, mesh: null };
      if (o.type === 'tree') {
        place(this.proto.tree, x, o.d, r.range(0, 6), r.range(0.9, 1.15));
        Object.assign(col, { rx: 0.6, rd: 0.6, h: 6 });
      } else if (o.type === 'rock') {
        place(this.proto.rock, x, o.d, r.range(0, 6), 1);
        Object.assign(col, { rx: 1.05, rd: 0.9, h: 1.2 });
      } else if (o.type === 'fence') {
        place(this.proto.fence[o.w] || this.proto.fence[6], x, o.d);
        Object.assign(col, { rx: o.w / 2, rd: 0.35, h: 1.05 });
      } else {
        const m = new THREE.Mesh(this.proto.snowman.lit, this.matLit);
        m.userData.shared = true;
        m.position.set(x, y - 0.1, -o.d);
        m.rotation.y = r.range(-0.4, 0.4);
        group.add(m);
        Object.assign(col, { rx: 0.7, rd: 0.65, h: 2.5, mesh: m });
      }
      chunk.colliders.push(col);
    }

    // kickers
    for (const k of plan.ramps) {
      const ramp = { x: X(k.u, k.d + k.len / 2), d: k.d, len: k.len, w: k.w, h: k.h, big: !!k.big, lane: !!k.lane, hop: k.hop || 0, chunk: i, used: false };
      addRamp(ramp);
      group.add(new THREE.Mesh(this.rampGeo(ramp), this.matRamp));
      // flags at the lip: a kicker has to be seen from far up the piste
      for (const side of [-1, 1]) place(this.proto.flag, ramp.x + side * (k.w / 2 + 0.5), k.d + k.len, 0, k.big ? 1.5 : 1);
    }

    // pickups are unlit, so they read at a glance in any light
    if (plan.cookies.length) {
      const im = new THREE.InstancedMesh(this.proto.cookie, this.matGlow, plan.cookies.length);
      im.userData.shared = true;
      im.frustumCulled = false;
      plan.cookies.forEach((ck, k) => {
        const x = X(ck.u, ck.d);
        const y = terrainY(x, ck.d) + 0.85 + ck.h;
        im.setMatrixAt(k, matrix(x, y, -ck.d));
        chunk.cookies.push({ x, y, d: ck.d, taken: false, k });
      });
      chunk.cookieMesh = im;
      group.add(im);
    }
    for (const pu of plan.powerups) {
      const x = X(pu.u, pu.d);
      const y = terrainY(x, pu.d) + 1.1 + pu.h;
      const mesh = new THREE.Mesh(this.proto.power[pu.type], this.matGlow);
      mesh.userData.shared = true;
      mesh.scale.setScalar(2.2);
      mesh.position.set(x, y, -pu.d);
      group.add(mesh);
      chunk.powerups.push({ x, y, d: pu.d, type: pu.type, mesh, taken: false });
    }

    this.buildExtras(plan, chunk, { group, place, lit, lights, X }, lane, inLane);

    if (lit.length) group.add(new THREE.Mesh(merge(lit), this.matLit));
    group.traverse((o) => {
      if (o.isMesh) o.receiveShadow = true;
      if (o.isMesh && (o.material === this.matLit || o.material === this.matRamp)) o.castShadow = true;
    });
    if (glow.length) group.add(new THREE.Mesh(merge(glow), this.matGlow));
    if (lights.length) group.add(this.fx.glowPoints(lights));
    this.scene.add(group);
    this.chunks.set(i, chunk);
  }

  terrain(d0) {
    const nx = U.length;
    const pos = new Float32Array(nx * (ROWS + 1) * 3);
    const nor = new Float32Array(pos.length);
    const col = new Float32Array(pos.length);
    const uv = new Float32Array((pos.length / 3) * 2);
    const snow = new THREE.Color(this.pal.snow);
    const shade = new THREE.Color(this.pal.snowShade);
    const c = new THREE.Color();
    let p = 0;
    for (let iz = 0; iz <= ROWS; iz++) {
      const d = d0 + (iz * CHUNK) / ROWS;
      const cx = centerX(d);
      for (let ix = 0; ix < nx; ix++) {
        const x = cx + U[ix];
        const y = terrainY(x, d);
        pos[p] = x;
        pos[p + 1] = y;
        pos[p + 2] = -d;
        const fx = (terrainY(x + 0.5, d) - terrainY(x - 0.5, d));
        const fd = (terrainY(x, d + 0.5) - terrainY(x, d - 0.5));
        const inv = 1 / Math.hypot(fx, 1, fd);
        nor[p] = -fx * inv;
        nor[p + 1] = inv;
        nor[p + 2] = fd * inv;
        const a = Math.max(0, Math.abs(U[ix]) - halfWidth(d, Math.sign(U[ix])));
        const grain = 0.5 + 0.5 * Math.sin(x * 1.7 + d * 0.9) * Math.sin(d * 0.37 + ix);
        c.copy(snow).lerp(shade, Math.min(0.62, 0.05 + grain * 0.07 + a * 0.028));
        col[p] = c.r;
        col[p + 1] = c.g;
        col[p + 2] = c.b;
        uv[(p / 3) * 2] = x / 9;
        uv[(p / 3) * 2 + 1] = d / 9;
        p += 3;
      }
    }
    const idx = [];
    for (let iz = 0; iz < ROWS; iz++)
      for (let ix = 0; ix < nx - 1; ix++) {
        const a = iz * nx + ix;
        const b = a + 1;
        const d = a + nx;
        const e = d + 1;
        idx.push(a, b, e, a, e, d);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    return new THREE.Mesh(g, this.matSnow);
  }

  rampGeo(r) {
    const qb = new QuadBuilder();
    const n = 6;
    const xl = r.x - r.w / 2;
    const xr = r.x + r.w / 2;
    const stripes = [0xfff3dc, 0xe23b2e, 0xfff3dc, 0xe23b2e, 0xfff3dc, 0xffc531];
    const at = (x, j, top) => {
      const d = r.d + (r.len * j) / n;
      return [x, terrainY(x, d) + (top ? rampH(r, d) + 0.04 : -0.3), -d];
    };
    for (let j = 0; j < n; j++) {
      qb.quad(at(xl, j, 1), at(xr, j, 1), at(xr, j + 1, 1), at(xl, j + 1, 1), stripes[j]);
      qb.quad(at(xl, j, 0), at(xl, j, 1), at(xl, j + 1, 1), at(xl, j + 1, 0), 0x171a46);
      qb.quad(at(xr, j, 1), at(xr, j, 0), at(xr, j + 1, 0), at(xr, j + 1, 1), 0x171a46);
    }
    qb.quad(at(xl, n, 0), at(xr, n, 0), at(xr, n, 1), at(xl, n, 1), 0x2a2f7a);
    return qb.build();
  }

  garland(d, h, lit, glow, lights, salt = 0) {
    const xl = centerX(d) - halfWidth(d, -1) - 5;
    const xr = centerX(d) + halfWidth(d, 1) + 5;
    const yl = terrainY(xl, d);
    const yr = terrainY(xr, d);
    lit.push(put(cyl(0.1, 0.14, h + 0.6, 5, 0x171a46, 0x4a4f7a), xl, yl + h / 2, -d), put(cyl(0.1, 0.14, h + 0.6, 5, 0x171a46, 0x4a4f7a), xr, yr + h / 2, -d));
    const n = 17;
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const x = xl + (xr - xl) * t;
      const y = yl + (yr - yl) * t + h - 1.9 * Math.sin(Math.PI * t);
      const ci = (k + salt) % P.BULBS.length;
      glow.push(put(octa(0.2, P.BULBS[ci]), x, y, -d));
      const c = new THREE.Color(P.BULBS[ci]);
      lights.push([x, y, -d, 2.4, c.r + 0.25, c.g + 0.25, c.b + 0.25]);
    }
  }

  gondola(d0, lit, glow, lights) {
    const top = (d) => {
      const x = centerX(d) + halfWidth(d, 1) + 22;
      return [x, terrainY(x, d) + 14.3, -d];
    };
    const a = top(d0 + 10);
    const b = top(d0 + 10 + CHUNK);
    lit.push(this.proto.pylon.lit.clone().applyMatrix4(matrix(a[0], a[1] - 14.8, a[2])));
    const qb = new QuadBuilder();
    const up = (p, o) => [p[0] - 1.5, p[1] + o, p[2]];
    qb.quad(up(a, 0), up(b, 0), up(b, 0.12), up(a, 0.12), 0x2a2f55);
    qb.quad(up(b, 0), up(a, 0), up(a, 0.12), up(b, 0.12), 0x2a2f55);
    lit.push(qb.build());
    const m = matrix((a[0] + b[0]) / 2 - 1.5, (a[1] + b[1]) / 2 - 2.3, (a[2] + b[2]) / 2);
    const cab = this.proto.cabin;
    lit.push(cab.lit.clone().applyMatrix4(m));
    glow.push(cab.glow.clone().applyMatrix4(m));
    vTmp.set(0, 0.2, 0).applyMatrix4(m);
    lights.push([vTmp.x, vTmp.y, vTmp.z, 5, 1, 0.8, 0.45]);
  }

  gate(group, lit, glow, lights, d, key, lines) {
    const hw = halfWidth(d) - 1;
    const x = centerX(d);
    const y = terrainY(x, d);
    lit.push(P.posts(hw * 2, 9).applyMatrix4(matrix(x, y - 0.5, -d)));
    const s = P.signMesh(key, lines, hw * 2, 3.2, ['#e23b2e', '#fff3dc', '#171a46']);
    s.position.set(x, y + 7, -d);
    s.userData.shared = true;
    group.add(s);
    for (let k = 0; k <= 16; k++) {
      const px = x - hw + (2 * hw * k) / 16;
      glow.push(put(octa(0.2, P.BULBS[k % 3]), px, y + 5.15, -d + 0.1));
      const c = new THREE.Color(P.BULBS[k % 3]);
      lights.push([px, y + 5.15, -d + 0.1, 2.4, c.r + 0.25, c.g + 0.25, c.b + 0.25]);
    }
  }
}

Object.assign(World.prototype, extras);
