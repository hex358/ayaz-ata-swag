import * as THREE from 'three';
import { PHYS, TRICK, TRICKS, SCORE, SWAG, ZONES, MODES, BOARDS, HEROES, TURBO, AURORAS } from './config.js';
import { clamp, damp, smooth, fmt } from './util.js';
import { centerX, groundY, terrainY } from './course.js';
import { zoneIndex, findChunk, fairSeed, weather } from './spawner.js';
import { dailySeed, newSeed, urlSeed } from './rng.js';
import { Player } from './player.js';
import { rules, makeGifts } from './rules.js';
import { events } from './events.js';
import { mergen, makeBalls } from './mergen.js';
import { Avalanche } from './avalanche.js';
import { progress, commit } from './quests.js';
import { t } from './i18n.js';

const RANKS = ['D', 'C', 'B', 'A', 'S'];
const FIRE = [[1, 0.35, 0.25], [1, 0.8, 0.25], [0.4, 0.9, 0.55], [0.4, 0.7, 1], [1, 0.5, 0.85]];
const look = new THREE.Vector3();
const focus = new THREE.Vector3();

export class Game {
  constructor(ctx) {
    Object.assign(this, ctx); // scene camera world sky fx rider trail audio music hud input save
    this.player = new Player(this.callbacks());
    this.gifts = makeGifts(this.scene, this.world.proto.gift, this.world.matGlow);
    this.balls = makeBalls(this.scene, this.world.matGlow);
    this.aval = new Avalanche(this.scene, this.fx);
    this.state = 'title';
    this.modeId = this.save.data.mode;
    this.run = this.blankRun();
    this.shake = 0;
    this.slow = false;
    this.orbit = 0.6;
    this.cam = { x: 0, y: 0, lookY: 0, fov: 62 };
    this.auto = false;
    this.sprayAcc = 0;
    this.trailD = 0;
    this.onState = () => {};
  }

  blankRun() {
    return {
      t: 0, timeLeft: 0, score: 0, cookies: 0, gifts: 0, quota: 0, pot: 0, mult: 0, comboT: 0, bump: false,
      swag: 0, swagT: 0, shield: false, magnet: 0, x2: 0, bestTrick: 0, bestCombo: 0, tricks: 0, crashes: 0,
      zone: -1, throwAnim: -1, throwSide: 1, firstTrick: false, endT: 0, fireT: 0, reason: '', lastSec: -1,
      // what the letters count
      cookiesAll: 0, nears: 0, circles: 0, perfects: 0, grabs: 0, escapes: 0, bestLine: 0, dist: 0,
      turbo: 0, close: false, chased: false, late: false, told: [],
      // arches, the mini-games of the forks, the lost thing of a letter
      arches: 0, archRow: 0, archAll: 0, asyks: 0, rings: 0, baige: 0, mergen: 0, ev: null, evId: -1, find: null, found: null, findI: -1,
    };
  }

  board() {
    return BOARDS.find((b) => b.id === this.save.data.board) || BOARDS[0];
  }

  hero() {
    return HEROES.find((h) => h.id === this.save.data.hero) || HEROES[0];
  }

  setState(s) {
    this.state = s;
    this.input.enabled = s === 'play';
    if (s !== 'play') this.input.reset();
    this.onState(s);
  }

  // menu backdrop: the rider waits at the start gate of the chosen mode
  enterTitle(modeId = this.modeId) {
    this.modeId = modeId;
    // the yard shows the track the next run will take
    this.pickSeed();
    this.world.reset(modeId, this.seed, 22);
    this.setWeather(this.seed);
    this.player.reset(22);
    this.trail.clear();
    this.aval.reset(22, false);
    this.audio.rumble(0);
    this.sky.blend(MODES[modeId].palette, MODES[modeId].palette, 0);
    this.hud.show(false);
    this.hud.count(null);
    this.hud.lines(0);
    this.audio.silenceRide();
    this.music.setMode(true);
    this.snap = true; // no camera glide from wherever it was
    this.setState('title');
  }

  // «Трасса дня» (the date), «Новый заезд» (a fresh seed) or ?seed= in the
  // address. A seed the validator turns down moves on to the next fair one.
  pickSeed() {
    const D = this.save.data;
    const u = urlSeed();
    this.seedKind = u ? 'url' : D.seedKind === 'new' ? 'new' : 'day';
    const want = u || (this.seedKind === 'new' ? newSeed() : dailySeed());
    this.fair = fairSeed(want);
    this.seed = this.fair.seed;
    return this.seed;
  }

  setWeather(seed) {
    const w = weather(seed);
    this.weather = w;
    this.sky.setWeather(w, AURORAS[w.hue]);
    this.fx.flake.points.geometry.setDrawRange(0, Math.round(this.fx.flakeN * w.snow));
  }

  start(modeId = this.modeId) {
    const cfg = MODES[modeId];
    this.modeId = modeId;
    // The first delivery is always the same course; after that every night is
    // a new one. The lesson stretch at the top never changes.
    const D = this.save.data;
    const seed = this.seed || this.pickSeed();
    // the shop decides which pickups lie on the piste, the letters in hand what else does
    const h = this.hero();
    const asks = { ...this.asks(), hard: h.hard };
    this.rider.setHero(h.id);
    this.world.reset(modeId, seed, 20, D.bonus.filter((b) => b !== 'bell' || cfg.aval), asks);
    this.player.reset(20);
    this.trail.clear();
    this.aval.reset(20, !!cfg.aval);
    this.gifts.forEach((g) => ((g.on = false), (g.mesh.visible = false)));
    const R = (this.run = this.blankRun());
    R.timeLeft = cfg.time;
    R.quota = cfg.quota ? cfg.quota + h.quota : 0;
    R.archAll = cfg.arches || 0;
    R.find = (modeId !== 'trick' && asks.find) || null;
    R.findI = R.find ? findChunk(modeId, seed, asks) : -1;
    this.sky.blend(cfg.palette, cfg.palette, 0);
    this.setWeather(seed);
    R.seed = seed;
    this.hud.reset(modeId);
    this.hud.show(true);
    this.music.setMode(false);
    this.countT = 0;
    this.countN = 4;
    this.setState('count');
    this.hud.hint(modeId === 'delivery' ? t('h_goal', { q: R.quota }) : t(modeId === 'free' ? 'h_free' : 'h_trickmode'));
    this.syncHud(0);
  }

  togglePause() {
    if (this.state === 'play' || this.state === 'count') {
      this.resumeTo = this.state;
      this.audio.silenceRide();
      this.audio.rumble(0);
      this.audio.setCutoff(700);
      this.setState('pause');
    } else if (this.state === 'pause') {
      this.audio.setCutoff(18000);
      this.setState(this.resumeTo);
    }
  }

  update(dt) {
    const ev = this.input.poll();
    for (const e of ev) if (e.type === 'pause') this.togglePause();
    const R = this.run;
    const p = this.player;

    if (this.state === 'count') {
      this.countT -= dt;
      if (this.countT <= 0) {
        this.countN--;
        this.countT = 0.72;
        if (this.countN > 0) {
          this.hud.count(String(this.countN));
          this.audio.sfx('count');
        } else {
          this.hud.count(t('go'), true);
          this.audio.sfx('go');
          this.setState('play');
        }
      }
    }
    this.rdt = dt;
    if (this.state === 'play' || this.state === 'finish') this.step(dt * (this.slow ? 0.45 : 1), ev);

    if (this.state !== 'pause') {
      this.world.update(p.d, dt);
      this.fx.update(dt, this.camera, this.viewH || innerHeight);
      this.updateGifts(dt);
      this.updateBalls(dt);
      this.rider.update(dt, this.riderState());
      this.updateCamera(dt);
      this.sky.update(this.camera, focus.set(p.x, p.y, -p.d - 26));
      this.trail.update();
    }
    R.bump = false;
  }

  step(dt, ev) {
    const R = this.run;
    const p = this.player;
    const cfg = MODES[this.modeId];
    const play = this.state === 'play';
    const stick = { x: this.input.stick.x, y: this.input.stick.y };

    if (play) {
      for (const e of ev) {
        // on the Mergen range a tap or Space throws a snowball
        if (e.type === 'shoot' || (e.type === 'jump' && this.aiming())) this.shoot(e);
        else if (e.type === 'jump') p.jump();
        else if (e.type === 'trick') p.tryTrick(e.n);
      }
      p.grabHeld = this.input.grab;
      if (this.auto) this.autopilot(stick);
    } else stick.x = stick.y = 0;

    const zi = zoneIndex(p.d, this.modeId);
    if (zi !== R.zone) {
      if (R.zone >= 0 && play) {
        this.hud.zone(t('zone') + ' ' + (zi + 1), t('z_' + ZONES[zi].id));
        this.hud.pop(t('z_harder'), 'red');
        this.audio.sfx('zone');
      }
      R.zone = zi;
    }
    const b = this.board();
    const h = this.hero();
    const env = { base: ZONES[zi].base * b.speed * (R.swagT > 0 ? SWAG.speed : 1) * (R.turbo > 0 ? TURBO.speed : 1), turn: b.turn * h.turn, air: b.air, fall: h.fall, glide: h.glide, stop: !play };

    const d0 = p.d;
    const n = dt > 0.021 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const prev = p.d;
      p.update(dt / n, stick, env);
      if (play) {
        this.collide(prev);
        this.cross(prev);
      }
    }
    this.speedN = clamp(p.v / 42, 0, 1);

    if (play) {
      R.t += dt;
      this.addScore((p.d - d0) * SCORE.perMeter);
      this.pickups();
      this.input.setAir(!p.grounded);
      if (R.pot > 0 && p.grounded) {
        R.comboT -= dt;
        if (R.comboT <= 0) this.bank();
      }
      R.magnet -= dt;
      R.x2 -= dt;
      R.dist = p.d - 20;
      if (R.turbo > 0) {
        R.turbo -= dt;
        p.invuln = Math.max(p.invuln, 0.3);
        this.fx.sparkle(p.x, p.y + 0.4, -p.d + 0.8, 1, 0.55, 0.2, 2, 0.7);
      }
      // the Snow Maiden's glide leaves a trail of ice-blue flakes
      if (p.grabbing && p.vy < 0 && p.light < 0.5) this.fx.sparkle(p.x, p.y + 0.6, -p.d + 0.6, 0.6, 0.9, 1, 1, 0.6);
      this.chase(dt, zi);
      this.eventTick(dt);
      if (R.swagT > 0) {
        R.swagT -= dt;
        if (R.swagT <= 0) {
          R.swag = 0;
          this.music.setMode(false, false);
        }
        this.fx.sparkle(p.x, p.y + 0.3, -p.d + 0.6, 1, 0.75, 0.25, 1, 0.5);
      }
      if (cfg.time) {
        R.timeLeft -= dt;
        const sec = Math.ceil(R.timeLeft);
        if (sec !== R.lastSec && sec <= 10 && sec > 0) this.audio.sfx('tick');
        R.lastSec = sec;
        // a delivery has no second way to lose: when the clock is out, the avalanche comes for the rider
        if (R.timeLeft <= 0 && !cfg.aval) this.finishRun('time');
      }
      if (p.d >= cfg.len) this.finishRun('line');
      this.updateHints();
      // the delivery night runs out into the dawn
      if (this.modeId === 'delivery') this.sky.blend('night', 'dusk', smooth(0.3, 1, 1 - Math.max(0, R.timeLeft) / cfg.time));
    } else {
      R.endT += dt;
      // the snow that caught the rider rolls on over him
      if (R.reason === 'avalanche') this.aval.update(dt, p, 24, null);
      R.fireT -= dt;
      if (R.win && R.fireT <= 0) {
        R.fireT = 0.3 + Math.random() * 0.35;
        const c = FIRE[Math.floor(Math.random() * 5)];
        this.fx.firework(p.x + (Math.random() - 0.5) * 70, p.y + 22 + Math.random() * 22, -p.d - 50 - Math.random() * 60, ...c);
        this.audio.sfx('firework');
      }
      if (R.endT > (R.win ? 4.6 : 2.6)) this.showResult();
    }
    if (R.throwAnim >= 0) {
      R.throwAnim += dt / 0.4;
      if (R.throwAnim > 1) R.throwAnim = -1;
    }

    // snow off the edge of the board, and the line it leaves
    const carve = Math.abs(p.lean);
    if (p.grounded && (carve > 0.3 || p.brake > 0.2) && p.v > 6) {
      this.sprayAcc += dt * 40 * Math.max(carve, p.brake);
      while (this.sprayAcc > 1) {
        this.sprayAcc -= 1;
        this.fx.spray(p.x, p.y, -p.d, -Math.sign(p.lean || 1), 0.4 + this.speedN * 0.8);
      }
    }
    if (p.d - this.trailD > 0.45) {
      this.trailD = p.d;
      this.trail.push(p.x, terrainY(p.x, p.d) + 0.05, -p.d, 1, 0, 0.19, p.grounded && !p.onRamp);
    }
    this.audio.ride(this.speedN, carve, p.grounded, p.brake);
    this.hud.lines(clamp((p.v - 30) / 12, 0, 1) * 0.42 + (R.swagT > 0 ? 0.2 : 0));
    this.syncHud(dt);
  }

  syncHud() {
    const R = this.run;
    const cfg = MODES[this.modeId];
    const h = this.hud;
    h.setScore(R.score);
    h.setCookies(R.cookies);
    h.setGifts(R.gifts, R.quota);
    h.setArches(R.arches, R.archAll, R.bump);
    if (cfg.time) {
      const s = Math.max(0, Math.ceil(R.timeLeft));
      h.setClock(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, s <= (this.modeId === 'delivery' ? 15 : 10), 1 - R.timeLeft / cfg.time);
    }
    h.swag(R.swagT > 0 ? R.swagT / SWAG.duration : R.swag, R.swagT > 0);
    h.combo(R.pot, R.mult, clamp(R.comboT / TRICK.comboHold, 0, 1), R.bump);
    const items = [];
    if (R.shield) items.push(t('i_milk'));
    if (R.magnet > 0) items.push(t('i_magnet') + ' ' + Math.ceil(R.magnet));
    if (R.x2 > 0) items.push(t('i_x2') + ' ' + Math.ceil(R.x2));
    if (R.turbo > 0) items.push(t('i_samovar') + ' ' + Math.ceil(R.turbo));
    h.items(items);
    // letters in hand: progress, and a cheer the moment one is done
    const L = this.save.data.letters.filter((l) => l.open && l.q !== 'parcel' && l.p < l.n);
    h.quests(L.map((l, i) => {
      const v = progress(l, R, this.modeId);
      if (v >= l.n && !R.told[i] && this.state === 'play') {
        R.told[i] = true;
        h.pop(t('q_done'), 'big gold');
        this.audio.sfx('quest');
      }
      // a thing to find shows the way to it instead of a count
      const f = v < l.n && l.q === 'find_' + R.find && this.findInfo();
      const way = f && f.dist > 0 ? Math.round(f.dist / 10) * 10 + ' ' + t('m') + (f.side ? ' ' + t(f.side > 0 ? 'on_right' : 'on_left') : '') : null;
      return [t('q_' + l.q, { n: fmt(l.n) }), way || fmt(v) + ' / ' + fmt(l.n), v >= l.n];
    }));
  }

  finishRun(reason) {
    if (this.state !== 'play') return;
    const R = this.run;
    this.bank();
    R.reason = reason;
    R.endT = 0;
    const delivery = this.modeId === 'delivery';
    R.win = !delivery || (reason === 'line' && R.gifts >= R.quota);
    this.slow = false;
    this.hud.hint(null);
    this.hud.avalanche(99, false, false);
    if (reason !== 'avalanche') {
      this.aval.reset(0, false);
      this.audio.rumble(0);
    }
    this.setState('finish');
    this.audio.sfx(R.win && reason !== 'avalanche' ? 'win' : 'fail');
    if (R.win && delivery) this.fx.confetti(this.player.x, this.player.y + 4, -this.player.d - 4, 80);
  }

  showResult() {
    const R = this.run;
    const cfg = MODES[this.modeId];
    const delivery = this.modeId === 'delivery';
    const fail = !R.win;
    const timeBonus = delivery && !fail ? Math.round(Math.max(0, R.timeLeft) * SCORE.timeBonus) : 0;
    const archBonus = !fail && R.archAll && R.arches >= R.archAll ? SCORE.archAll : 0;
    const hero = this.hero();
    const total = Math.round((R.score + timeBonus + archBonus) * hero.score);
    const rank = fail ? '?' : RANKS[cfg.ranks.filter((x) => total >= x).length];
    const D = this.save.data;
    D.cookies += R.cookies;
    D.runs = (D.runs || 0) + 1;
    const letters = commit(D, R, this.modeId);
    const record = !fail && this.save.addScore(this.modeId, total, rank, hero.id);
    this.save.write();
    this.audio.rumble(0);
    const rows = [];
    if (delivery || R.gifts) rows.push([t('r_gifts'), delivery ? `${R.gifts} / ${R.quota}` : String(R.gifts)]);
    rows.push([t('r_arches'), R.archAll ? `${R.arches} / ${R.archAll}` : String(R.arches)]);
    rows.push([t('r_combo'), fmt(R.bestCombo)], [t('r_tricks'), fmt(R.bestTrick)], [t('r_cookies'), '+' + R.cookies]);
    if (delivery && !fail) rows.push([t('r_time'), '+' + fmt(timeBonus)]);
    if (archBonus) rows.push([t('r_archall'), '+' + fmt(archBonus)]);
    if (hero.score !== 1) rows.push([t('hero_' + hero.id), '×' + hero.score]);
    for (const l of letters) rows.push([t('r_letter'), t('q_' + l.q, { n: fmt(l.n) })]);
    let title = t(delivery ? 'win' : R.reason === 'avalanche' ? 'lose_aval' : this.modeId === 'free' ? 'done_free' : 'done_trick');
    let desc = letters.length ? t('r_mail') : '';
    if (fail) {
      const why = R.reason === 'avalanche' ? 'lose_aval' : 'lose_gifts';
      title = t(why);
      desc = t(R.late && why === 'lose_aval' ? 'lose_late_d' : why + '_d', { q: R.quota, n: R.gifts });
    }
    this.hud.show(false);
    this.hud.lines(0);
    this.hud.result({ rank, fail, title, desc, rows, total, record });
    this.audio.silenceRide();
    this.music.setMode(true);
    this.setState('result');
  }

  riderState() {
    const p = this.player;
    const R = this.run;
    const calm = this.state === 'title' || this.state === 'count';
    const ended = this.state === 'result' || (this.state === 'finish' && p.v < 2);
    const gy = groundY(p.x, p.d);
    return {
      x: p.x, y: p.y, z: -p.d, ground: terrainY(p.x, p.d),
      yaw: -Math.atan2(p.vx, Math.max(8, p.v)),
      slope: p.grounded ? Math.atan((groundY(p.x, p.d + 0.7) - gy) / 0.7) : clamp(Math.atan2(p.vy, Math.max(8, p.v)) * 0.45, -0.5, 0.5),
      lean: p.lean, crouch: p.crouch, brake: calm ? 0 : p.brake, air: !p.grounded,
      axis: p.axis, angle: p.angle, tuck: p.dive || (!!p.trick && TRICKS[p.trick.n].kind > 0), grab: p.grabbing,
      throwT: R.throwAnim, throwSide: R.throwSide,
      crash: clamp(p.crashT / PHYS.crashTime, 0, 1),
      victory: ended && R.win, idle: calm || (ended && !R.win),
      speedN: this.speedN || 0,
      hidden: R.reason === 'avalanche' && this.state === 'finish' ? this.aval.gap < -2 : p.invuln > 0 && p.crashT <= 0 && R.turbo <= 0 && Math.floor(performance.now() / 70) % 2 === 0,
    };
  }

  updateCamera(dt) {
    const p = this.player;
    const c = this.cam;
    const cam = this.camera;
    // buried by the avalanche: the camera stays where it was and watches the snow roll over
    const showcase = this.state === 'title' || this.state === 'result' || (this.state === 'finish' && p.v < 5 && this.run.reason !== 'avalanche');
    if (showcase) {
      // Slow orbit. The title is a low shot from down the slope: the rider
      // stands against the sky, right of the menu (above it on a tall screen).
      const title = this.state === 'title';
      const wide = innerWidth > innerHeight;
      this.orbit += dt * (title ? 0.16 : 0.3);
      const a = title ? 2.05 + Math.sin(this.orbit) * 0.3 : this.orbit;
      const r = title ? (wide ? 5.4 : 8) : 7;
      const tx = p.x + Math.sin(a) * r;
      const tz = -p.d + Math.cos(a) * r;
      const ty = title ? terrainY(tx, -tz) + 0.8 : Math.max(p.y + 1.7, terrainY(tx, -tz) + 1.2);
      const k = this.snap ? Infinity : 3;
      this.snap = false;
      cam.position.x = damp(cam.position.x, tx, k, dt);
      cam.position.y = damp(cam.position.y, ty, k, dt);
      cam.position.z = damp(cam.position.z, tz, k, dt);
      c.fov = damp(c.fov, 50, 3, dt);
      const side = wide ? 1.5 : 0;
      look.set(p.x - Math.cos(a) * side, p.y + (wide ? 1.25 : title ? 0.3 : 1.6), -p.d + Math.sin(a) * side);
      c.x = cam.position.x;
      c.y = cam.position.y;
      c.lookY = look.y;
    } else {
      const sp = this.speedN || 0;
      // Far enough back and high enough to read the piste well ahead. In a
      // flight the camera rises less than the rider, so the height is felt
      // and the landing stays in the frame.
      const h = p.grounded ? 0 : Math.max(0, p.y - terrainY(p.x, p.d));
      c.back = damp(c.back || 7.6, 7.6 - sp * 0.8 + Math.min(2.2, h * 0.2), 3, dt);
      const d = p.d - c.back;
      c.x = damp(c.x, p.x - p.vx * 0.1, 6, dt);
      c.y = damp(c.y, p.y + 3.5 - h * 0.2, p.grounded ? 9 : 5, dt);
      c.y = Math.max(c.y, terrainY(c.x, d) + 1.5);
      const w = p.grounded ? 0.5 : 0.7;
      c.lookY = damp(c.lookY, (p.y + 1.3) * w + (terrainY(p.x, p.d + 20) + 2.2) * (1 - w), 7, dt);
      c.fov = damp(c.fov, 60 + sp * 22 + (this.run.swagT > 0 || this.run.turbo > 0 ? 6 : 0), 4, dt);
      this.shake = damp(this.shake, 0, 7, dt);
      const s = this.shake * 0.3;
      cam.position.set(c.x + (Math.random() - 0.5) * s, c.y + (Math.random() - 0.5) * s, -d);
      look.set(p.x + p.vx * 0.2, c.lookY, -(p.d + 20));
    }
    cam.fov = c.fov;
    cam.updateProjectionMatrix();
    cam.lookAt(look);
    if (!showcase) cam.rotateZ(-p.lean * 0.05);
  }
}

Object.assign(Game.prototype, rules, events, mergen);
