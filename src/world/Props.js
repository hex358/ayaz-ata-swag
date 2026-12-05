// Toys on the slope that react when the rider hits them (a Bruno Simon kind of world).
//
// Bodies: a rigid-body-lite for loose pieces — position, velocity, spin, gravity, ground contact
// against the track (bounce + Coulomb friction, rolling for round pieces), boxes and poles settle
// flat, everything sleeps when slow. At most 40 awake, cleaned up 50 m behind the rider. The rider
// pokes resting pieces again on the way through.
// Sways: springy hinges at the base for what stays planted (lanterns, sign posts, fence sections,
// slalom poles): a push tilts the top, the spring brings it back with a few wobbles.
//
// Pieces are built here from shared geometry (cached once, never per hit) and palette materials;
// none of them casts a shadow. Props.update never allocates.
import * as THREE from 'three';
import { PAL, mat } from './palette.js';

const CAP = 64;           // pieces alive at once (awake + asleep)
const AWAKE_MAX = 40;
const SWAY_CAP = 24;
const IMPACT_CAP = 8;
const G = 16;             // toy gravity: a little heavier than real, arcs read snappier
const BEHIND = 50;        // m behind the rider: gone
const SLEEP_V2 = 0.35 * 0.35, SLEEP_W2 = 0.7 * 0.7, SLEEP_T = 0.45;
const MAX_AGE = 14;       // s: whatever still rolls by then goes to sleep
const RESAMPLE = 1.5;     // m: ground plane under a piece is re-read after it moved this far
const GETUP_T = 0.5;      // s: a knocked skier stands back up

// spring hinges by kind: natural frequency (rad/s), damping ratio, max tilt (rad)
const SWAY = {
  lamp: [7, 0.12, 0.6],
  flag: [9, 0.14, 1.25],
  sign: [13, 0.22, 0.22],
  fence: [10, 0.18, 0.35],
};

const _v = new THREE.Vector3();
const _t = new THREE.Vector3();
const _ax = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _qi = new THREE.Quaternion();
const _e = new THREE.Euler();
const _up = new THREE.Vector3(0, 1, 0);

const easeOutBack = (x) => { const c1 = 1.70158, c3 = c1 + 1, u = x - 1; return 1 + c3 * u * u * u + c1 * u * u; };

// ---------------------------------------------------------------- shared geometry (built once)
let GEO = null;
function clumpGeo(r, seed) {
  // a lumpy snowball: icosahedron with its corners nudged (shared corners stay shared)
  const g = new THREE.IcosahedronGeometry(r, 1);
  const pos = g.attributes.position;
  const seen = new Map();
  let s = seed * 9973 + 17;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < pos.count; i++) {
    const k = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    let f = seen.get(k);
    if (f === undefined) { f = 0.86 + rnd() * 0.24; seen.set(k, f); }
    pos.setXYZ(i, pos.getX(i) * f, pos.getY(i) * f * 0.9, pos.getZ(i) * f);
  }
  g.computeVertexNormals();
  return g;
}
function geos() {
  if (GEO) return GEO;
  const base = new THREE.SphereGeometry(0.5, 8, 6); base.scale(1, 0.86, 1);
  const carrot = new THREE.ConeGeometry(0.05, 0.26, 5); carrot.rotateX(Math.PI / 2); // tip along +Z
  const stick = new THREE.CylinderGeometry(0.022, 0.022, 0.62, 3, 1); stick.rotateZ(Math.PI / 2); // along X
  GEO = {
    base, mid: new THREE.SphereGeometry(0.36, 7, 5), head: new THREE.SphereGeometry(0.27, 7, 5),
    coal: new THREE.OctahedronGeometry(0.045, 0), carrot, stick,
    scarf: new THREE.TorusGeometry(0.26, 0.055, 4, 9).rotateX(Math.PI / 2), // a loop of red knit
    clumps: [0, 1, 2].map((i) => clumpGeo(1, i + 1)),
  };
  return GEO;
}

function mesh(geo, material) {
  const m = new THREE.Mesh(geo, material);
  m.castShadow = false; // no new shadow casters on the slope
  m.receiveShadow = true;
  return m;
}

function makeBody() {
  return {
    on: false, awake: false, pivot: new THREE.Group(), obj: null, pool: '', home: null, ent: null,
    vel: new THREE.Vector3(), w: new THREE.Vector3(), n: new THREE.Vector3(0, 1, 0),
    hx: 0.2, hy: 0.2, hz: 0.2, round: false, r: 0.2, reach: 0.3, lie: -1,
    bounce: 0.3, mu: 0.6, snow: true, still: 0, age: 0, kickT: 0, contact: false, pokable: true,
    g0: 0, gx: 0, gz: 0, sx: 0, sz: 0, plane: false,
    getup: -1, yaw0: 0, upA: new THREE.Quaternion(), upB: new THREE.Quaternion(),
    upFrom: new THREE.Vector3(), upTo: new THREE.Vector3(), onUp: null,
  };
}

export class Props {
  constructor(scene, track) {
    this.scene = scene;
    this.track = track;
    this.root = new THREE.Group();
    this.root.name = 'Props';
    scene.add(this.root);
    this.bodies = [];
    for (let i = 0; i < CAP; i++) this.bodies.push(makeBody());
    this.sways = [];
    for (let i = 0; i < SWAY_CAP; i++) this.sways.push({ on: false, obj: null, base: new THREE.Quaternion(), ax: 0, az: 0, vx: 0, vz: 0, k: 1, c: 1, max: 1, lockZ: false });
    this.impacts = [];
    for (let i = 0; i < IMPACT_CAP; i++) this.impacts.push({ x: 0, y: 0, z: 0, v: 0, snow: true });
    this.impactN = 0;
    this.pool = new Map(); // piece kind -> spare meshes
    this.mats = { snow: mat(PAL.snow), coal: mat(PAL.pole), carrot: mat(PAL.tangerine), stick: mat(PAL.trunk), scarf: mat(PAL.giftRed) };
    geos();
  }

  /** awake pieces (for the HUD-less debug overlay and tests) */
  get awake() { let n = 0; for (const b of this.bodies) if (b.on && b.awake) n++; return n; }
  get active() { let n = 0; for (const b of this.bodies) if (b.on) n++; return n; }

  // ---------------------------------------------------------------- pieces
  _piece(kind) {
    const spare = this.pool.get(kind);
    if (spare && spare.length) return spare.pop();
    const g = GEO, M = this.mats;
    switch (kind) {
      case 'base': return mesh(g.base, M.snow);
      case 'mid': return mesh(g.mid, M.snow);
      case 'head': {
        // the head keeps its coal eyes: it rolls away looking at you
        const h = new THREE.Group();
        h.add(mesh(g.head, M.snow));
        for (const sx of [-1, 1]) { const c = mesh(g.coal, M.coal); c.position.set(sx * 0.09, 0.06, 0.235); h.add(c); }
        return h;
      }
      case 'carrot': return mesh(g.carrot, M.carrot);
      case 'stick': return mesh(g.stick, M.stick);
      case 'scarf': return mesh(g.scarf, M.scarf);
      default: { // clump0..2
        const m = mesh(g.clumps[+kind.slice(5) || 0], M.snow);
        return m;
      }
    }
  }

  _slot() {
    let oldest = null;
    for (const b of this.bodies) {
      if (!b.on) return b;
      if (b.getup < 0 && (!oldest || b.age > oldest.age)) oldest = b;
    }
    if (oldest) this._free(oldest);
    return oldest;
  }

  _wake(b) {
    if (b.awake) return;
    let n = 0, oldest = null;
    for (const o of this.bodies) {
      if (!o.on || !o.awake) continue;
      n++;
      if (!oldest || o.age > oldest.age) oldest = o;
    }
    if (n >= AWAKE_MAX && oldest) this._sleep(oldest);
    b.awake = true;
    b.still = 0;
  }

  _sleep(b) {
    b.awake = false;
    b.vel.set(0, 0, 0); b.w.set(0, 0, 0);
  }

  /**
   * A loose piece. obj is placed in the piece's pivot (its centre of mass) at offset (ox, oy, oz).
   * shape: { round, r } or { hx, hy, hz, lie } (lie = index of the long axis that should end up lying)
   */
  _body(obj, pool, x, y, z, quat, shape, ox = 0, oy = 0, oz = 0) {
    const b = this._slot();
    if (!b) return null;
    b.on = true; b.awake = false; b.obj = obj; b.pool = pool; b.home = null; b.ent = null;
    b.pivot.position.set(x, y, z);
    if (quat) b.pivot.quaternion.copy(quat); else b.pivot.quaternion.identity();
    b.pivot.scale.set(1, 1, 1);
    obj.position.set(ox, oy, oz);
    obj.quaternion.identity();
    b.pivot.add(obj);
    if (!b.pivot.parent) this.root.add(b.pivot);
    b.round = !!shape.round;
    b.r = shape.r || 0.2;
    b.hx = shape.hx ?? b.r; b.hy = shape.hy ?? b.r; b.hz = shape.hz ?? b.r;
    b.reach = b.round ? b.r : Math.max(b.hx, b.hy, b.hz);
    b.lie = shape.lie ?? -1;
    b.bounce = shape.bounce ?? 0.3;
    b.mu = shape.mu ?? (b.round ? 0.32 : 0.65);
    b.snow = shape.snow ?? true;
    b.pokable = shape.pokable ?? true;
    b.vel.set(0, 0, 0); b.w.set(0, 0, 0);
    b.age = 0; b.kickT = 0.35; b.still = 0; b.contact = false; b.plane = false;
    b.getup = -1; b.onUp = null;
    this._wake(b);
    return b;
  }

  _free(b) {
    if (b.obj && b.obj.parent === b.pivot) {
      b.pivot.remove(b.obj);
      if (b.pool) {
        if (!this.pool.has(b.pool)) this.pool.set(b.pool, []);
        this.pool.get(b.pool).push(b.obj);
      }
    }
    if (b.pivot.parent) b.pivot.parent.remove(b.pivot);
    b.on = false; b.awake = false; b.obj = null; b.ent = null; b.home = null; b.onUp = null; b.getup = -1;
  }

  /** throw: velocity = rider velocity * k + up + sideways spread, random spin */
  _throw(b, rv, k, up, spread, spin) {
    const sp = Math.hypot(rv.x, rv.z) || 1;
    const px = -rv.z / sp, pz = rv.x / sp; // perpendicular to the rider's travel
    const side = (Math.random() * 2 - 1) * spread;
    b.vel.set(rv.x * k + px * side, up, rv.z * k + pz * side);
    b.w.set((Math.random() * 2 - 1) * spin, (Math.random() * 2 - 1) * spin, (Math.random() * 2 - 1) * spin);
  }

  // ---------------------------------------------------------------- knock-overs
  /** Snowman: three snowballs, the carrot, two stick arms and the scarf fly apart. */
  snowman(e, rv) {
    const x = e.x, y = e.y, z = e.z;
    const ry = e.obj ? e.obj.rotation.y : 0;
    _q.setFromAxisAngle(_up, ry);
    const c = Math.cos(ry), s = Math.sin(ry);
    const at = (lx, ly, lz) => _v.set(x + lx * c + lz * s, y + ly, z - lx * s + lz * c);
    let b;
    at(0, 0.43, 0); b = this._body(this._piece('base'), 'base', _v.x, _v.y, _v.z, _q, { round: true, r: 0.45 });
    if (b) this._throw(b, rv, 0.42, 2.6, 1.2, 4);
    at(0, 0.98, 0); b = this._body(this._piece('mid'), 'mid', _v.x, _v.y, _v.z, _q, { round: true, r: 0.36 });
    if (b) this._throw(b, rv, 0.58, 4.2, 2.2, 6);
    at(0, 1.42, 0); b = this._body(this._piece('head'), 'head', _v.x, _v.y, _v.z, _q, { round: true, r: 0.27 });
    if (b) this._throw(b, rv, 0.72, 6.5, 3, 9);
    at(0, 1.41, 0.45); b = this._body(this._piece('carrot'), 'carrot', _v.x, _v.y, _v.z, _q, { hx: 0.05, hy: 0.05, hz: 0.13, lie: 2, bounce: 0.45, snow: false });
    if (b) this._throw(b, rv, 0.8, 7.5, 3.5, 16);
    at(0, 1.2, 0); b = this._body(this._piece('scarf'), 'scarf', _v.x, _v.y, _v.z, _q, { hx: 0.32, hy: 0.06, hz: 0.32, bounce: 0.15, snow: false });
    if (b) this._throw(b, rv, 0.5, 5, 2.5, 8);
    for (const sx of [-1, 1]) {
      at(sx * 0.55, 1.17, 0.02); b = this._body(this._piece('stick'), 'stick', _v.x, _v.y, _v.z, _q, { hx: 0.31, hy: 0.03, hz: 0.03, lie: 0, bounce: 0.35, snow: false });
      if (b) { this._throw(b, rv, 0.55, 5.2, 1.5, 12); b.vel.x += sx * c * 2.5; b.vel.z -= sx * s * 2.5; }
    }
  }

  /** Snow pile: bursts into a few big snowballs (the powder is the caller's poof). */
  pile(e, rv) {
    const n = 3 + ((Math.abs(Math.round(e.s * 13.7)) % 2));
    for (let i = 0; i < n; i++) {
      const r = 0.24 + ((i * 7 + Math.round(e.s)) % 4) * 0.05;
      const k = 'clump' + (i % 3);
      const m = this._piece(k);
      m.scale.setScalar(r);
      const a = (i / n) * Math.PI * 2;
      const b = this._body(m, k, e.x + Math.cos(a) * 0.45, e.y + 0.35 + r, e.z + Math.sin(a) * 0.45, null, { round: true, r: r * 0.9, mu: 0.4 });
      if (b) this._throw(b, rv, 0.5 + Math.random() * 0.2, 3 + Math.random() * 3, 2.6, 6);
    }
  }

  /** A stack of gift boxes: every box tumbles on its own. */
  gifts(e, rv) {
    if (!e.obj) return;
    e.obj.updateWorldMatrix(true, true);
    const kids = e.obj.children.slice();
    for (let i = 0; i < kids.length; i++) {
      const box = kids[i];
      box.getWorldQuaternion(_q);
      box.getWorldPosition(_v);
      _t.set(0, 0.24, 0).applyQuaternion(_q);
      e.obj.remove(box);
      const b = this._body(box, '', _v.x + _t.x, _v.y + _t.y, _v.z + _t.z, _q, { hx: 0.26, hy: 0.25, hz: 0.26, bounce: 0.35, mu: 0.7, snow: false }, 0, -0.24, 0);
      if (b) this._throw(b, rv, 0.5 + i * 0.12, 3.5 + i * 1.4, 2.4, 7);
    }
  }

  /** A slalom pole pops out of the snow and cartwheels. */
  flag(child, rv) {
    if (!child.parent) return;
    child.updateWorldMatrix(true, false);
    child.getWorldQuaternion(_q);
    child.getWorldPosition(_v);
    _t.set(0, 0.9, 0).applyQuaternion(_q);
    child.parent.remove(child);
    this._unsway(child);
    const b = this._body(child, '', _v.x + _t.x, _v.y + _t.y, _v.z + _t.z, _q, { hx: 0.14, hy: 0.92, hz: 0.14, lie: 1, bounce: 0.3, mu: 0.6, snow: false }, 0, -0.9, 0);
    if (b) { this._throw(b, rv, 0.62, 4.5, 1.5, 3); b.w.x += -rv.z * 0.35; b.w.z += rv.x * 0.35; }
  }

  /** A skier NPC: tumbles over, lies a moment, then hops back up (onUp gets his group back). */
  skier(e, rv, onUp) {
    const o = e.obj;
    if (!o || !o.parent) return;
    const home = o.parent;
    const ry = o.rotation.y;
    o.getWorldQuaternion(_q);
    _t.set(0, 0.9, 0).applyQuaternion(_q);
    const x = o.position.x + _t.x, y = o.position.y + _t.y, z = o.position.z + _t.z;
    home.remove(o);
    const b = this._body(o, '', x, y, z, _q, { hx: 0.28, hy: 0.9, hz: 0.25, lie: 1, bounce: 0.2, mu: 0.8, pokable: false, snow: true }, 0, -0.9, 0);
    if (!b) { home.add(o); return; }
    b.home = home; b.ent = e; b.yaw0 = ry; b.onUp = onUp || null;
    this._throw(b, rv, 0.55, 4.2, 1.2, 2);
    b.w.x += -rv.z * 0.28; b.w.z += rv.x * 0.28; // head over heels in the travel direction
  }

  // ---------------------------------------------------------------- sways
  /** Push the top of a planted thing toward (dx, dz) with an angular speed (rad/s). */
  sway(obj, dx, dz, speed, kind = 'lamp') {
    if (!obj) return;
    let sw = null, free = null;
    for (const s of this.sways) {
      if (s.on && s.obj === obj) { sw = s; break; }
      if (!s.on && !free) free = s;
    }
    if (!sw) {
      if (!free) return;
      sw = free;
      sw.on = true; sw.obj = obj; sw.base.copy(obj.quaternion);
      sw.ax = 0; sw.az = 0; sw.vx = 0; sw.vz = 0;
    }
    const P = SWAY[kind] || SWAY.lamp;
    sw.k = P[0] * P[0]; sw.c = 2 * P[1] * P[0]; sw.max = P[2];
    sw.lockZ = kind === 'fence'; // a long fence only leans forward / back
    const l = Math.hypot(dx, dz) || 1;
    sw.vx += (dz / l) * speed;
    if (!sw.lockZ) sw.vz -= (dx / l) * speed;
  }

  _unsway(obj) {
    for (const s of this.sways) if (s.on && s.obj === obj) { obj.quaternion.copy(s.base); s.on = false; s.obj = null; }
  }

  // ---------------------------------------------------------------- step
  _plane(b) {
    const p = b.pivot.position, tr = this.track;
    const s = -p.z;
    tr.normal(p.x, s, b.n);
    b.g0 = tr.ground(p.x, s);
    b.sx = p.x; b.sz = p.z;
    b.gx = -b.n.x / b.n.y; b.gz = -b.n.z / b.n.y;
    b.plane = true;
  }

  _impact(b, v) {
    if (this.impactN >= IMPACT_CAP) return;
    const im = this.impacts[this.impactN++];
    const p = b.pivot.position;
    im.x = p.x; im.y = p.y; im.z = p.z; im.v = v; im.snow = b.snow;
  }

  _step(b, h) {
    const p = b.pivot.position, q = b.pivot.quaternion, n = b.n;
    b.vel.y -= G * h;
    const drag = 1 - 0.1 * h;
    b.vel.x *= drag; b.vel.z *= drag;
    p.x += b.vel.x * h; p.y += b.vel.y * h; p.z += b.vel.z * h;
    const wl = Math.hypot(b.w.x, b.w.y, b.w.z);
    if (wl > 1e-4) {
      _ax.set(b.w.x / wl, b.w.y / wl, b.w.z / wl);
      _q.setFromAxisAngle(_ax, wl * h);
      q.premultiply(_q);
    }
    if (!b.plane || Math.abs(p.x - b.sx) + Math.abs(p.z - b.sz) > RESAMPLE) this._plane(b);
    const gy = b.g0 + b.gx * (p.x - b.sx) + b.gz * (p.z - b.sz);
    // how far the piece reaches down: a sphere by radius, a box by its rotated half extents
    let dep = b.r;
    if (!b.round) {
      const x = q.x, y = q.y, z = q.z, w = q.w;
      dep = Math.abs(2 * (x * y + w * z)) * b.hx + Math.abs(1 - 2 * (x * x + z * z)) * b.hy + Math.abs(2 * (y * z - w * x)) * b.hz;
    }
    const pen = gy + dep - p.y;
    if (pen <= 0) { b.contact = false; return; }
    p.y += pen;
    b.contact = true;
    let vn = b.vel.x * n.x + b.vel.y * n.y + b.vel.z * n.z;
    if (vn < 0) {
      if (vn < -2.6) this._impact(b, -vn);
      const k = vn < -1.5 ? 1 + b.bounce : 1;
      b.vel.x -= k * vn * n.x; b.vel.y -= k * vn * n.y; b.vel.z -= k * vn * n.z;
      if (!b.round && vn < -2) {
        // a hard landing while sliding throws it over: spin about (n x v)
        _t.crossVectors(n, b.vel).multiplyScalar(0.9 / Math.max(0.15, b.reach));
        b.w.add(_t);
      }
    }
    // Coulomb friction along the ground (snow grips: pieces stop on the piste, roll on steep bits)
    vn = b.vel.x * n.x + b.vel.y * n.y + b.vel.z * n.z;
    _t.set(b.vel.x - vn * n.x, b.vel.y - vn * n.y, b.vel.z - vn * n.z);
    const vt = Math.hypot(_t.x, _t.y, _t.z);
    const dv = b.mu * G * n.y * h;
    if (vt <= dv) b.vel.sub(_t);
    else b.vel.addScaledVector(_t, -dv / vt);
    if (b.round) {
      // rolls without slipping
      b.w.crossVectors(n, b.vel).divideScalar(b.r);
    } else {
      b.w.multiplyScalar(Math.exp(-6 * h));
      this._settle(b, h);
    }
  }

  /** slow on the ground: ease the nearest face (never the long axis) down onto the snow */
  _settle(b, h) {
    const sp2 = b.vel.lengthSq();
    if (sp2 > 6) return;
    const q = b.pivot.quaternion, n = b.n;
    let best = -1, bestD = 0, bestS = 1;
    for (let i = 0; i < 3; i++) {
      if (i === b.lie) continue;
      _ax.set(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0).applyQuaternion(q);
      const d = _ax.dot(n);
      if (Math.abs(d) > bestD) { bestD = Math.abs(d); best = i; bestS = d < 0 ? -1 : 1; }
    }
    if (best < 0) return;
    _ax.set(best === 0 ? 1 : 0, best === 1 ? 1 : 0, best === 2 ? 1 : 0).applyQuaternion(q);
    _t.copy(n).multiplyScalar(bestS);
    _q2.setFromUnitVectors(_ax, _t);
    _q.copy(_qi).slerp(_q2, 1 - Math.exp(-7 * h));
    q.premultiply(_q);
  }

  _getup(b, dt) {
    b.getup += dt;
    const o = b.obj;
    const k = Math.min(1, b.getup / GETUP_T);
    const e = easeOutBack(k);
    o.quaternion.copy(b.upA).slerp(b.upB, Math.min(1, e));
    o.position.lerpVectors(b.upFrom, b.upTo, Math.min(1, k * 1.3));
    o.position.y += Math.sin(k * Math.PI) * 0.45;
    if (k >= 1) {
      o.quaternion.copy(b.upB);
      o.position.copy(b.upTo);
      const cb = b.onUp, ent = b.ent;
      b.obj = null; // the group is home again: not ours to remove
      this._free(b);
      if (cb) cb(o, ent);
    }
  }

  _startGetup(b) {
    const o = b.obj, home = b.home;
    if (!o || !home || o.parent !== b.pivot) { this._free(b); return; }
    home.attach(o); // keeps the world pose
    b.upA.copy(o.quaternion);
    b.upB.setFromAxisAngle(_up, b.yaw0);
    b.upFrom.copy(o.position);
    const p = b.pivot.position;
    b.upTo.set(p.x, this.track.ground(p.x, -p.z), p.z);
    b.getup = 0;
    b.awake = false;
  }

  /** dt: frame time; player: the rider (pos, vel, speed, state, s). */
  update(dt, player) {
    this.impactN = 0;
    const steps = dt > 1 / 50 ? 2 : 1, h = dt / steps;
    const sP = player.s, R = player.pos, RV = player.vel;
    const rsp = Math.hypot(RV.x, RV.z);
    const canPoke = player.state !== 'crash' && rsp > 3;
    for (let i = 0; i < CAP; i++) {
      const b = this.bodies[i];
      if (!b.on) continue;
      const p = b.pivot.position;
      if (-p.z < sP - BEHIND) { this._free(b); continue; }
      if (b.getup >= 0) { this._getup(b, dt); continue; }
      if (b.ent && b.obj && b.obj.parent !== b.pivot) { b.obj = null; this._free(b); continue; } // the world took it back
      b.age += dt;
      b.kickT -= dt;
      // the rider skis through a piece: it gets booted again
      if (canPoke && b.pokable && b.kickT <= 0) {
        const dx = p.x - R.x, dz = p.z - R.z, dy = p.y - (R.y + 0.5);
        const reach = b.reach + 0.5;
        if (dx * dx + dz * dz < reach * reach && Math.abs(dy) < b.reach + 0.9) {
          const l = Math.hypot(dx, dz) || 1;
          b.vel.set(RV.x * 0.7 + (dx / l) * 2.5, 2 + rsp * 0.12, RV.z * 0.7 + (dz / l) * 2.5);
          b.w.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 12);
          b.kickT = 0.4;
          b.age = Math.min(b.age, MAX_AGE - 4);
          this._wake(b);
          this._impact(b, 3 + rsp * 0.2);
        }
      }
      if (!b.awake) continue;
      for (let k = 0; k < steps; k++) this._step(b, h);
      // sleep when it has come to rest (or after a long roll)
      if ((b.contact && b.vel.lengthSq() < SLEEP_V2 && b.w.lengthSq() < SLEEP_W2) || b.age > MAX_AGE) {
        b.still += dt;
        if (b.still > SLEEP_T || b.age > MAX_AGE) {
          this._sleep(b);
          if (b.onUp && b.home) this._startGetup(b);
        }
      } else b.still = 0;
    }
    // spring hinges
    for (let i = 0; i < SWAY_CAP; i++) {
      const s = this.sways[i];
      if (!s.on) continue;
      if (!s.obj.parent) { s.on = false; s.obj = null; continue; }
      s.vx += (-s.k * s.ax - s.c * s.vx) * dt;
      s.vz += (-s.k * s.az - s.c * s.vz) * dt;
      s.ax += s.vx * dt; s.az += s.vz * dt;
      if (s.ax > s.max) { s.ax = s.max; if (s.vx > 0) s.vx *= -0.3; }
      else if (s.ax < -s.max) { s.ax = -s.max; if (s.vx < 0) s.vx *= -0.3; }
      if (s.az > s.max) { s.az = s.max; if (s.vz > 0) s.vz *= -0.3; }
      else if (s.az < -s.max) { s.az = -s.max; if (s.vz < 0) s.vz *= -0.3; }
      if (Math.abs(s.ax) + Math.abs(s.az) < 0.002 && Math.abs(s.vx) + Math.abs(s.vz) < 0.02) {
        s.obj.quaternion.copy(s.base); s.on = false; s.obj = null; continue;
      }
      _e.set(s.ax, 0, s.az);
      _q.setFromEuler(_e);
      s.obj.quaternion.multiplyQuaternions(_q, s.base);
    }
  }

  dispose() {
    for (const b of this.bodies) if (b.on) this._free(b);
    for (const s of this.sways) if (s.on && s.obj) { s.obj.quaternion.copy(s.base); s.on = false; s.obj = null; }
    if (this.root.parent) this.root.parent.remove(this.root);
    this.pool.clear();
    // geometry is shared by every run (built once), materials come from the palette cache
  }
}
