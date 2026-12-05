// One run on the mountain: world, rider, rules, scoring, story beats.
import * as THREE from 'three';
import { Track, clamp } from '../world/Track.js';
import { Level, STORY } from '../world/Level.js';
import { getMap } from '../world/maps.js';
import { World } from '../world/World.js';
import { Sky } from '../world/Sky.js';
import { FX } from '../world/FX.js';
import { Props } from '../world/Props.js';
import { SkiTracks } from '../world/SkiTracks.js';
import { PAL } from '../world/palette.js';
import * as M from '../world/models.js';
import { createAyazAta } from '../world/characters.js';
import { Player } from './Player.js';
import { CameraRig } from './CameraRig.js';
import { Combo } from './Combo.js';
import { t, lines } from '../ui/i18n.js';

const STORY_TIME = 420; // 23:53:00 -> 00:00:00
const THREE_TIME = 180;
const _v = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const NIGHT_C = {
  fogDusk: new THREE.Color(0x9a8f9e), fogNight: new THREE.Color(0x1d2540),
  hemiDusk: new THREE.Color(0xa9bcdf), hemiNight: new THREE.Color(0x6f86b8),
  sunDusk: new THREE.Color(0xffcf9a), sunNight: new THREE.Color(0x9fb6ff),
};
const _w = new THREE.Vector3();

export const MODES = {
  story: { seed: 7, music: 'jingle', night0: 0.12, night1: 0.9 },
  three: { seed: 21, music: 'tau', night0: 0.35, night1: 0.55 },
  free: { seed: 33, music: 'calm', night0: 0.55, night1: 0.55 },
};

export class Game {
  constructor(app, mode, mapId = 'shymbulak') {
    this.app = app;
    this.mode = mode;
    this.map = getMap(mapId);
    const cfg = MODES[mode];
    this.cfg = cfg;
    const seed = mode === 'free' ? 33 + Math.floor(Math.random() * 9999) : this.map.id === 'shymbulak' ? cfg.seed : cfg.seed + this.map.seed * 101;
    this.storyTime = this.map.time || STORY_TIME;
    this.finishS = this.map.length;
    this.track = new Track({ seed, finishS: mode === 'story' ? this.finishS : Infinity, terrain: this.map.terrain });
    this.level = new Level(this.track, mode, this.map);

    const scene = (this.scene = new THREE.Scene());
    this.fog = new THREE.FogExp2(0x9a93a6, 0.0042);
    scene.fog = this.fog;
    this.hemi = new THREE.HemisphereLight(0xa9bcdf, 0x6b5a4a, 1.1);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffcf9a, 1.7);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -34; sc.right = 34; sc.top = 34; sc.bottom = -34; sc.near = 1; sc.far = 180;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.05;
    this.sun.shadow.radius = 3;
    scene.environmentIntensity = 0.45;
    scene.add(this.sun, this.sun.target);
    this.sky = new Sky(scene, this.map);
    this.world = new World(scene, this.track, this.level, { t, map: this.map });
    this.fx = new FX(scene);
    this.fx.track = this.track; // little snowballs roll on the snow
    this.props = new Props(scene, this.track); // knockable toys
    this.stopT = 0; // hit-stop left, s
    this.ballAcc = 0;
    this.tracks = new SkiTracks(scene);
    // charge ring: grows at the skis while the jump is being loaded
    this.chargeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.78, 48),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(PAL.lantern).multiplyScalar(2.2), transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
    );
    this.chargeRing.renderOrder = 6;
    this.chargeRing.visible = false;
    scene.add(this.chargeRing);
    this.rig = createAyazAta();
    this.rig.group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    scene.add(this.rig.group);
    this.player = new Player(this.track, this.rig);
    this.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 2600);
    this.camRig = new CameraRig(this.camera, this.track);
    this.combo = new Combo(t);

    // session state
    this.phase = 'intro';
    this.score = 0;
    this.tangerines = 0;
    this.tChain = 0; this.tChainT = 0;
    this.delivered = 0;
    this.elapsed = 0;
    this.timeLeft = mode === 'story' ? this.storyTime : mode === 'three' ? THREE_TIME : Infinity;
    this.items = { puppy: false, carrot: false };
    this.radioDone = new Set();
    const firstTime = !localStorage.getItem('aa_tips_seen');
    this.tips = mode === 'story'
      ? [{ s: 4, key: 'hint_steer' }, { s: 228, key: 'hint_jump' }, { s: 362, key: 'hint_tricks' }, { s: 528, key: 'hint_house' }]
      : firstTime ? [{ s: 4, key: 'hint_steer' }, { s: 90, key: 'hint_jump' }, { s: 200, key: 'hint_tricks' }] : [];
    this.introT = 0;
    this.prevS = this.player.s;
    this.minuteWarned = false;
    this.finished = false;
    this.distance = 0;
    this.night = cfg.night0;
    this.day = 0;
    if (mode === 'free') {
      const tod = localStorage.getItem('aa_tod') || 'evening';
      this.night = tod === 'night' ? 0.9 : tod === 'day' ? 0 : 0.15;
      this.day = tod === 'day' ? 1 : 0;
    }
    this.player.frozen = true;
    this.player.waving = true;
    // warm the world around the start
    for (let i = 0; i < 12; i++) this.world.update(0, this.player.s, this.player.pos);
    this.camRig.snap(this.player);
    this._applyNight(this.night);
  }

  get audio() { return this.app.audio; }
  get ui() { return this.app.ui; }

  // ------------------------------------------------------------------ flow
  start() {
    this.phase = 'ride';
    this.player.frozen = false;
    this.player.waving = false;
    const P = this.player;
    P.yaw = Math.atan(this.track.dcx(P.s));
    P.vel.set(Math.sin(P.yaw) * 11, 0, -Math.cos(P.yaw) * 11);
    P.boost(0.6);
    this.ui.showHUD(this.mode);
    this.ui.setGifts(0, this.level.houses.length);
    this.ui.setScore(0);
    this.audio.sfx('go');
    this.ui.toast(t('go'), 'gold');
    this._hud(0);
    if ((new URLSearchParams(location.search).get('debug') || '').includes('props')) this._debugProps();
  }

  /** ?debug=props: a row of knockables straight down the start line (screenshots, feel checks) */
  _debugProps() {
    const P = this.player, s0 = P.s, u0 = P.pos.x - this.track.cx(s0);
    const row = [
      { type: 'snowman', s: s0 + 26, u: u0 },
      { type: 'gifts', s: s0 + 42, u: u0 + 0.2 },
      { type: 'pile', s: s0 + 58, u: u0 - 0.2 },
      { type: 'gatepair', s: s0 + 74, u: u0 + 3, color: 'red' },
      { type: 'lantern', s: s0 + 90, u: u0 + 0.6 },
      { type: 'sign', s: s0 + 106, u: u0, key: 'tut_jump', face: 0 },
      { type: 'skier', s: s0 + 124, u: u0, speed: 0 },
      { type: 'snowman', s: s0 + 140, u: u0 + 0.3 },
      { type: 'fence', s: s0 + 160, u0: u0 - 4, u1: u0 + 4 },
    ];
    for (const it of row) {
      const e = this.world._spawn(it);
      if (!e) continue;
      if (e.posts) { e.x -= e.postX; e.obj.position.x = e.x; } // a post right on the line
      if (e.type === 'skier') e.move = 'stand';
      this.world.entities.push(e);
      const seg = this.world.segs.get(Math.floor(it.s / 100));
      if (seg) seg.push(e);
    }
  }

  _hitStop(t) { this.stopT = Math.max(this.stopT, t); }

  _applyNight(k) {
    const S = this.sky;
    S.setNight(k);
    if (this.day) S.setDay(1);
    this.fog.color.copy(S.fogColor);
    this.fog.density = this.day ? 0.0024 : 0.0034 + k * 0.0012;
    this.hemi.color.copy(S.skyLight); this.hemi.groundColor.copy(S.groundLight); this.hemi.intensity = S.hemiIntensity;
    this.sun.color.copy(S.lightColor); this.sun.intensity = S.lightIntensity;
  }

  // ------------------------------------------------------------------ frame
  update(dt, input) {
    const P = this.player;
    // hit-stop: a few frames of near standstill sell an impact
    if (this.stopT > 0) { this.stopT -= dt; dt *= 0.06; }
    if (this.phase === 'intro') {
      this.introT += dt;
      // slow orbit around Ayaz Ata at the start gate
      // swing in front of Ayaz Ata: the pass and Pik Talgar rise behind him
      const a = Math.PI + Math.sin(this.introT * 0.22) * 0.75;
      const portrait = innerWidth < innerHeight;
      const R = portrait ? 8.5 : 5.4;
      _v.set(P.pos.x + Math.sin(a) * R, P.pos.y + (portrait ? 0.9 : 1.15), P.pos.z + Math.cos(a) * R);
      _w.set(P.pos.x, P.pos.y + (portrait ? -0.3 : 0.55), P.pos.z);
      if (!portrait) {
        // shift the aim to the camera's left so Ayaz Ata stands on the right third
        const dx = _w.x - _v.x, dz = _w.z - _v.z, l = Math.hypot(dx, dz) || 1;
        _w.x += (dz / l) * 1.9; _w.z -= (dx / l) * 1.9;
      }
      this.camRig.setCinematic(_v, _w);
    }

    if (this.phase === 'ride') this._ride(dt, input);
    else P.update(dt, { steer: 0, tuck: false, brake: false, flip: 0, jump: false, grab: false });
    if (this.phase === 'finish') this._finish(dt);
    if (this.phase === 'done' && this.mode === 'three' && !this.resultShown && (this.doneT += dt) > 1.8) {
      this.resultShown = true;
      this.app.showResult(this._result(true));
    }

    this.world.update(dt, P.s, P.pos);
    this.props.update(dt, P);
    if (this.props.impactN) this._propImpacts();
    this.camRig.update(dt, P);
    const progress = this.mode === 'story' ? clamp(P.s / this.finishS, 0, 1) : clamp(P.s / 8000, 0, 1);
    this.sky.update(dt, this.camera, progress);
    // key light (sun at dusk, moon at night) follows the rider for crisp shadows
    this.sun.position.copy(P.pos).addScaledVector(this.sky.lightDir, 70);
    this.sun.target.position.copy(P.pos);
    // image-based lighting baked from the sky when it changes
    const env = this.sky.bakeEnv(this.app.pipeline.renderer);
    if (env && this.scene.environment !== env) this.scene.environment = env;
    // effects
    const ps = this.app.pipeline.size;
    const pxScale = ps ? ps.ih / (2 * Math.tan((this.camera.fov * Math.PI) / 360)) : 300;
    this.fx.update(dt, this.camera, pxScale, (f) => this.audio.sfx('firework', { pan: clamp((f.x - P.pos.x) / 40, -1, 1) }));
    // audio ride loop
    this.audio.updateRide({
      speed: this.phase === 'ride' ? clamp(P.speed / 32, 0, 1) : 0,
      carve: P.carve || 0, airborne: P.state === 'air', powder: !!P.powder,
      tuck: !!input.tuck, onGround: P.onGround,
    });
    this.audio.setMusicIntensity(this.phase === 'ride' ? clamp((P.speed - 8) / 22, 0, 1) : 0.2);
  }

  _ride(dt, input) {
    const P = this.player;
    // clock
    this.elapsed += dt;
    if (this.timeLeft !== Infinity) {
      this.timeLeft -= dt;
      if (this.timeLeft <= 60 && !this.minuteWarned && this.mode === 'story') { this.minuteWarned = true; this._radio('radio_minute'); }
      if (this.timeLeft <= 0) { this.timeLeft = 0; this._timeUp(); return; }
    }
    if (this.mode === 'story') {
      const k = 1 - this.timeLeft / this.storyTime;
      this.night = this.cfg.night0 + (this.cfg.night1 - this.cfg.night0) * k;
      this._applyNight(this.night);
    }

    this.prevS = P.s;
    P.update(dt, input);
    this.distance = Math.max(this.distance, P.s);
    this._playerEvents();
    this._collide(dt);
    // live trick label while airborne
    if (P.state === 'air' && P.trick) this.ui.trickLive(this.combo.liveLabel(P.trick));
    // combo chain banks
    const banked = this.combo.update(dt);
    if (banked > 0) { this.score += banked; this.ui.trickBank(banked); this.audio.sfx('comboUp', { mult: 1 }); }
    this.tracks.update(P);
    this._chargeRing(dt);
    // spray: fine powder, chunky clods and now and then a little snowball that rolls away
    if (P.onGround && P.state === 'ride' && P.speed > 4) {
      const sp01 = clamp(P.speed / 30, 0, 1), cv = P.carve || 0;
      this.fx.spray(P.pos, P.vel, sp01, cv, P.powder);
      this.fx.sprayChunks(P.pos, P.vel, sp01, cv, P.powder);
      this.ballAcc += dt * sp01 * (Math.abs(cv) * 2.2 + (P.powder ? 2.5 : 0) + (P.sliding ? 3 : 0));
      if (this.ballAcc >= 1) { this.ballAcc = Math.min(1, this.ballAcc - 1); this.fx.snowballs(P.pos, P.vel, 1, -Math.sign(cv)); }
    }
    _v.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    this.fx.speedLines(this.camera.position, _v, clamp(P.speed / 34, 0, 1));
    this.app.pipeline.grade.uniforms.uSpeed.value = clamp((P.speed - 22) / 16, 0, 1) * 0.9 + (P.boostT > 0 ? 0.5 : 0);
    // tutorial tips
    while (this.tips.length && P.s >= this.tips[0].s) {
      const tip = this.tips.shift();
      this.ui.tip(t(tip.key), tip.key === 'hint_tricks' || tip.key === 'hint_house' ? 6500 : 5200);
      if (!this.tips.length) localStorage.setItem('aa_tips_seen', '1');
    }
    // radio beats
    for (const r of this.level.radio) {
      if (!this.radioDone.has(r.key) && P.s >= r.s) { this.radioDone.add(r.key); this._radio(r.key); }
    }
    // missed houses
    for (const h of this.level.houses) {
      if (!h.done && !h.missed && P.s > h.s + 45) { h.missed = true; if (this.mode === 'story') this._radio('radio_missed'); }
    }
    // story finish
    if (this.mode === 'story' && P.s >= this.finishS - 20 && !this.finished) this._reachFinish();
    this._hud(dt);
  }

  _chargeRing(dt) {
    const P = this.player, R = this.chargeRing;
    const on = P.charging && P.onGround && P.state === 'ride';
    if (!on) { if (R.visible) { R.material.opacity *= 0.7; if (R.material.opacity < 0.02) R.visible = false; } this.chargeFull = false; return; }
    R.visible = true;
    const c = P.charge || 0;
    const full = c >= 0.999;
    const pulse = full ? 1 + Math.sin(this.elapsed * 22) * 0.08 : 1;
    R.position.set(P.pos.x, P.pos.y + 0.06, P.pos.z);
    R.quaternion.setFromUnitVectors(_up, P.normal);
    R.rotateX(-Math.PI / 2);
    R.scale.setScalar((0.7 + c * 0.9) * pulse);
    R.material.opacity = 0.3 + c * 0.6;
    if (full && !this.chargeFull) { this.chargeFull = true; this.audio.sfx('trickTick', { step: 4 }); }
  }

  _hud(dt) {
    if (this.mode === 'story') {
      const left = Math.max(0, this.timeLeft);
      const sec = Math.floor(this.storyTime - left);
      const total = 24 * 3600 - this.storyTime + sec;
      const hh = Math.floor(total / 3600) % 24, mm = Math.floor(total / 60) % 60, ss = total % 60;
      this.ui.setClock(`${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`, left < 60);
      this.ui.setGifts(this.delivered, this.level.houses.length);
    } else if (this.mode === 'three') {
      const left = Math.max(0, Math.ceil(this.timeLeft));
      this.ui.setClock(`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`, left <= 20);
    }
    this.ui.setScore(this.score);
  }

  _radio(key) {
    const text = t(key);
    this.ui.radio(text);
    this.audio.npcTalk(text, { voice: 1.3 });
  }

  _playerEvents() {
    const P = this.player;
    for (const ev of P.events) {
      switch (ev.type) {
        case 'jump': this.audio.sfx('jump'); break;
        case 'skid':
          this.fx.skid(P.pos, P.vel, ev.amount, ev.side);
          if (Math.random() < ev.amount * 0.12) this.fx.snowballs(P.pos, P.vel, 1, -ev.side);
          break;
        case 'trickTick': this.audio.sfx('trickTick', { step: ev.step }); break;
        case 'land': {
          this.ui.trickLive('');
          if (!ev.ok) break;
          const hard = clamp(ev.impact / 14, 0, 1);
          this.fx.land(P.pos, hard);
          if (!ev.clean) this.fx.skid(P.pos, P.vel, 0.6, P.skidSide || 1);
          this.camRig.shake((ev.clean ? 0.2 : 0.3) + hard * 0.45, 0.25);
          this.camRig.kick(0.5 + hard * 2.8); // the camera dips into the landing and springs back
          if (hard > 0.15) this.fx.snowballs(P.pos, P.vel, 1 + Math.round(hard * 4));
          const r = this.combo.land(ev);
          if (r) {
            this.ui.trickChain(r.label, this.combo.base, this.combo.mult, r.clean);
            this.audio.sfx(r.clean ? 'landPerfect' : 'land', { hard });
            this.audio.sfx('trickLanded', { points: r.pts, mult: this.combo.mult });
          } else this.audio.sfx('land', { hard });
          break;
        }
        case 'crash': {
          this.audio.sfx('crash');
          this.fx.poof(P.pos, 50, 0.5);
          this.camRig.shake(0.9, 0.45);
          this.camRig.kick(2.2, 1.2);
          this._hitStop(0.06);
          this.fx.snowballs(P.pos, P.vel, 4);
          this.ui.toast(t('crash'), 'red');
          const lost = this.combo.fail();
          if (lost > 0) { this.ui.trickFail(); this.audio.sfx('trickFail'); }
          else this.ui.trickLive('');
          this._scatterTangerines();
          break;
        }
      }
    }
    P.events.length = 0;
  }

  _scatterTangerines() {
    const n = Math.min(6, this.tangerines);
    if (!n) return;
    this.tangerines -= n;
    const P = this.player;
    for (let i = 0; i < n; i++) {
      const s = P.s + 10 + i * 4;
      const u = P.pos.x - this.track.cx(s) + (Math.random() - 0.5) * 8;
      const e = this.world._spawn({ type: 'tangerine', s, u });
      if (e) {
        this.world.entities.push(e);
        const seg = this.world.segs.get(Math.floor(s / 100));
        if (seg) seg.push(e);
      }
    }
    this.fx.sparkle(P.pos.clone().setY(P.pos.y + 1), PAL.tangerine, 18);
  }

  _collide(dt) {
    const P = this.player;
    const W = this.world;
    const s = P.s, prevS = this.prevS;
    const px = P.pos.x, py = P.pos.y, pz = P.pos.z;
    const crashed = P.state === 'crash';
    for (const e of W.near(s, 8)) {
      if (e.alive === false) continue;
      if (e.pickup) {
        const o = e.obj;
        const dx = o.position.x - px, dy = o.position.y - (py + 1), dz = o.position.z - pz;
        const d = Math.hypot(dx, dy, dz);
        if (d < 4.2 && !crashed) {
          // magnet
          const k = Math.min(1, dt * 12);
          o.position.x -= dx * k; o.position.y -= dy * k; o.position.z -= dz * k; e.baseY = o.position.y;
        }
        if (d < 1.5 && !crashed) this._collectTangerine(e);
        continue;
      }
      if (e.quest) {
        const d = Math.hypot(e.x - px, e.z - pz);
        if (d < 3 && !crashed) this._collectQuest(e);
        continue;
      }
      if (e.ring) {
        if (prevS <= e.s + 0.5 && s >= e.s - 0.5 && Math.abs(px - e.x) < 2.6 && Math.abs(py + 1 - e.ringY) < 2.8 && !e.used) {
          e.used = true; P.boost(1.2);
          this.audio.sfx('ring'); this.audio.sfx('boost');
          this.fx.ring(new THREE.Vector3(e.x, e.ringY, e.z));
          this.ui.toast(t('bonus_ring'), 'ice');
          this.score += 100;
          this._comboBonus('bonus_ring', 100, false);
        }
        continue;
      }
      if (e.gate) {
        if (!e.used && prevS < e.s && s >= e.s) {
          e.used = true;
          if (Math.abs(px - e.x) < 3.1) { this._comboBonus('bonus_slalom', 120); this.audio.sfx('checkpoint'); }
        }
        if (!crashed && e.obj && Math.abs(s - e.s) < 1.5) this._flagTouch(e);
        continue;
      }
      if (e.posts) {
        if (!crashed && py < e.top && (e.touchT || 0) < this.elapsed) this._signTouch(e, px, pz);
        continue;
      }
      if (e.checkpoint) {
        if (e.it.cp && !e.used && prevS < e.s && s >= e.s) {
          e.used = true;
          this.audio.sfx('checkpoint');
          this.ui.toast(t(e.checkpoint), 'gold');
          this.score += 200;
        }
        continue;
      }
      if (e.isHouse) {
        const h = e.house;
        const dd = Math.hypot(h.door.x - px, h.door.z - pz);
        if (!h.done && dd < 3.4 && !crashed && this.mode !== 'three') { this._enterHouse(e); return; }
        if (!h.done && dd < 3.4 && this.mode === 'three') { this._quickDeliver(e); continue; }
        const dh = Math.hypot(e.x - px, e.z - pz);
        if (dh < e.r + 0.4) {
          // friendly bump off the walls
          _v.set(px - e.x, 0, pz - e.z).normalize();
          P.pos.x = e.x + _v.x * (e.r + 0.45); P.pos.z = e.z + _v.z * (e.r + 0.45);
          P.bump(0.6);
        }
        continue;
      }
      if (e.fence) {
        if (!crashed && Math.abs(s - e.s) < 0.7 && px > e.fence.x0 && px < e.fence.x1 && py < e.top) {
          if (P.crash('fence')) { e.hit = true; this._fenceHit(e, 2.6); }
          else if (!e.wob) { e.wob = true; this._fenceHit(e, 1.1); } // blinking through it: it still shakes
        }
        continue;
      }
      if (!(e.solid || e.soft) || crashed) continue;
      const r = e.r + 0.45;
      const dx = px - e.x, dz = pz - e.z;
      const d = Math.hypot(dx, dz);
      const top = e.top ?? (e.y + 3);
      if (d < r && py < top) {
        if (e.soft) {
          this._knock(e);
        } else if (e.lamp && (P.state !== 'air' || py < top - 0.4)) {
          this._lampTouch(e, dx, dz, r);
        } else if (P.state !== 'air' || py < top - 0.4) {
          // where did the path enter the obstacle? the angle there decides: brush past or crash
          const evz = e.move === 'up' ? e.speed : 0; // ratraks climb toward the rider
          const vx = P.vel.x, vz = P.vel.z - evz;
          const vh = Math.hypot(vx, vz);
          let enx = dx / (d || 1), enz = dz / (d || 1);
          if (vh > 0.5) {
            const ux = vx / vh, uz = vz / vh;
            const b = dx * ux + dz * uz;
            const back = b + Math.sqrt(Math.max(0, b * b - (d * d - r * r)));
            const qx = dx - ux * back, qz = dz - uz * back, ql = Math.hypot(qx, qz) || 1;
            enx = qx / ql; enz = qz / ql;
          }
          const sinA = vh > 0.5 ? clamp(-(vx * enx + vz * enz) / vh, 0, 1) : 0;
          const deg = (Math.asin(sinA) * 180) / Math.PI;
          if (deg < 25 || vh < 7) {
            // glancing: out to the surface, inward speed gone, 85 % kept, no fall
            const nx = dx / (d || 1), nz = dz / (d || 1);
            P.pos.x = e.x + nx * (r + 0.02); P.pos.z = e.z + nz * (r + 0.02);
            if (P.onGround) P.pos.y = this.track.ground(P.pos.x, P.s);
            if (P.glance(nx, nz, evz)) {
              this.audio.sfx('land', { hard: 0.3 });
              this.camRig.shake(0.22, 0.2);
              this.fx.poof(_v.set(P.pos.x - nx * 0.4, P.pos.y + 0.8, P.pos.z - nz * 0.4), 12, 0.3);
            }
          } else if (P.crash(`${e.type || e.kind || 'hit'} ${Math.round(deg)}°`)) e.hitByPlayer = true;
        }
        continue;
      }
      // near miss
      if (e.solid && !e.nm && !e.hitByPlayer && prevS < e.s && s >= e.s && d < r + 2.0 && P.speed > 13 && Math.abs(py - e.y) < 3) {
        e.nm = true;
        this.audio.sfx('nearMiss');
        this._comboBonus('bonus_near', 150);
      }
    }
  }

  /** a soft toy is hit: it flies apart (Props), a puff, a thud, a 40 ms hit-stop, the camera takes the punch */
  _knock(e) {
    const P = this.player;
    _w.set(e.x, e.y + 0.5, e.z);
    if (e.type === 'skier') {
      P.bump(0.75);
      this.audio.sfx('snowPoof');
      this.ui.toast(t('bonus_poof'));
      e.soft = false;
      e.move = 'knocked'; // Props has him now: he tumbles, lies a moment, hops back up and skis on
      this.props.skier(e, P.vel, (o, ent) => this._skierUp(o, ent));
      this.fx.poof(_w, 30, 0.45);
    } else {
      if (e.type === 'snowman') this.props.snowman(e, P.vel);
      else if (e.type === 'pile') this.props.pile(e, P.vel);
      else if (e.type === 'gifts') this.props.gifts(e, P.vel);
      this.world.remove(e);
      this.fx.poof(_w, e.type === 'gifts' ? 26 : 60, 0.55);
      this.audio.sfx('snowPoof');
      P.bump(e.type === 'gifts' ? 0.9 : 0.82);
      this._comboBonus('bonus_poof', 50);
    }
    this.audio.sfx(e.type === 'gifts' ? 'woodKnock' : 'snowThud', { v: 0.85 });
    this._hitStop(0.04);
    this.camRig.kick(0.6, 0.8);
    this.camRig.shake(0.22, 0.15);
    P.wobbleT = Math.max(P.wobbleT, 0.3);
  }

  /** the knocked skier is back on his skis: carry on down from where he stands */
  _skierUp(o, e) {
    e.s = -o.position.z; e.z = o.position.z; e.x = o.position.x; e.y = o.position.y;
    if (e.speed > 0) { e.u0 = o.position.x - this.track.cx(e.s) - Math.sin(this.world.time * 0.9 + e.phase) * 4; e.move = 'down'; }
    else e.move = 'stand';
  }

  /** slalom poles: brushed ones whip down and spring back; at speed they pop out and cartwheel */
  _flagTouch(e) {
    const P = this.player, kids = e.obj.children;
    for (let i = kids.length - 1; i >= 0; i--) {
      const f = kids[i];
      const fx = e.x + f.position.x, fz = e.z + f.position.z;
      if (Math.abs(P.pos.x - fx) > 0.6 || Math.abs(P.pos.z - fz) > 0.9 || P.pos.y > e.y + 2) continue;
      if ((f.userData.hitT || 0) > this.elapsed) continue;
      f.userData.hitT = this.elapsed + 0.6;
      const sp = P.speed || 1;
      if (sp > 17) this.props.flag(f, P.vel);
      else this.props.sway(f, P.vel.x / sp, P.vel.z / sp, 3 + sp * 0.2, 'flag');
      this.audio.sfx('woodKnock', { v: 0.35 + Math.min(0.5, sp / 40) });
      this.fx.poof(_v.set(fx, e.y, fz), 8, 0.25);
    }
  }

  /** sign posts: brushing one makes the board wobble (signs never stop you) */
  _signTouch(e, px, pz) {
    const c = Math.cos(e.ry), sn = Math.sin(e.ry), R = e.postR + 0.45;
    for (let k = -1; k <= 1; k += 2) {
      const qx = e.x + c * e.postX * k, qz = e.z - sn * e.postX * k;
      if ((px - qx) * (px - qx) + (pz - qz) * (pz - qz) > R * R) continue;
      e.touchT = this.elapsed + 0.5;
      const P = this.player, sp = P.speed || 1;
      this.props.sway(e.obj, P.vel.x / sp, P.vel.z / sp, 0.6 + sp * 0.05, 'sign');
      this.audio.sfx('woodKnock', { v: 0.4 + Math.min(0.5, sp / 40) });
      this.fx.poof(_v.set(qx, P.pos.y, qz), 10, 0.3);
      P.bump(0.97);
      P.wobbleT = Math.max(P.wobbleT, 0.25);
      return;
    }
  }

  /**
   * A lantern never throws you: the rider slides round the post on his own line (sidestep only,
   * heading kept), a straight hit costs some speed, and the lantern swings on its post.
   */
  _lampTouch(e, dx, dz, r) {
    const P = this.player, vh = Math.hypot(P.vel.x, P.vel.z);
    if (vh < 0.5) { const l = Math.hypot(dx, dz) || 1; P.pos.x = e.x + (dx / l) * r; P.pos.z = e.z + (dz / l) * r; return; }
    const ux = P.vel.x / vh, uz = P.vel.z / vh;
    const off = dx * -uz + dz * ux; // side offset from the post, across the travel direction
    const want = (off < 0 ? -1 : 1) * r;
    P.pos.x += -uz * (want - off); P.pos.z += ux * (want - off);
    if (P.onGround) P.pos.y = this.track.ground(P.pos.x, P.s);
    if ((e.touchT || 0) > this.elapsed) return;
    e.touchT = this.elapsed + 0.5;
    const head = 1 - Math.min(1, Math.abs(off) / r); // 1 = dead centre
    this.props.sway(e.obj, ux, uz, 1.5 + vh * (0.12 + 0.2 * head), 'lamp');
    this.audio.sfx('woodKnock', { v: 0.4 + 0.5 * head });
    this.camRig.shake(0.15 + 0.15 * head, 0.15);
    P.bump(1 - 0.3 * head);
    P.wobbleT = Math.max(P.wobbleT, 0.35);
    this.fx.poof(_v.set(e.x, P.pos.y + 0.6, e.z), 10, 0.3);
  }

  /** the orange fence leans back from the hit and wobbles */
  _fenceHit(e, k) {
    const P = this.player, sp = P.speed || 1;
    this.props.sway(e.obj, 0, P.vel.z / sp || -1, k, 'fence');
    this.audio.sfx('woodKnock', { v: Math.min(1, 0.4 + k * 0.25) });
    if (k > 2) this._hitStop(0.05);
  }

  /** pieces hitting the snow: one thud for the loudest, a puff for the big snow ones */
  _propImpacts() {
    const pr = this.props, P = this.player;
    let best = null;
    for (let i = 0; i < pr.impactN; i++) {
      const im = pr.impacts[i];
      const dx = im.x - P.pos.x, dz = im.z - P.pos.z;
      if (dx * dx + dz * dz > 1600) continue;
      if (!best || im.v > best.v) best = im;
      if (im.snow && im.v > 5) this.fx.poof(_w.set(im.x, im.y - 0.6, im.z), 6, 0.3);
    }
    if (best) this.audio.sfx(best.snow ? 'snowThud' : 'woodKnock', { v: clamp(best.v / 10, 0.15, 0.75) });
  }

  _comboBonus(key, pts, toast = true) {
    const r = this.combo.bonus(key, pts);
    this.ui.trickChain(r.label, this.combo.base, this.combo.mult, false);
    if (toast && key !== 'bonus_near') this.ui.toast(t(key));
  }

  _collectTangerine(e) {
    this.world.remove(e);
    this.tangerines++;
    this.score += 10;
    const now = this.elapsed;
    this.tChain = now - this.tChainT < 0.7 ? this.tChain + 1 : 0;
    this.tChainT = now;
    this.audio.sfx('pickup', { chain: this.tChain });
    this.fx.sparkle(e.obj.position, PAL.tangerine, 8);
  }

  _collectQuest(e) {
    this.world.remove(e);
    this.items[e.quest] = true;
    this.audio.sfx('questItem');
    if (e.quest === 'puppy') { this.audio.sfx('puppyBark'); this.ui.toast(t('quest_puppy_got'), 'ice'); if (this.rig.parts.puppyInBag) this.rig.parts.puppyInBag.visible = true; }
    else this.ui.toast(t('quest_carrot_got'), 'ice');
    this.score += 500;
    this.fx.sparkle(new THREE.Vector3(e.x, e.y + 1, e.z), 0x9fe3ff, 24);
    this.ui.setQuest(Object.keys(this.items).filter((k) => this.items[k]).map((k) => (k === 'puppy' ? 'paw' : 'carrot')));
  }

  _quickDeliver(e) {
    const h = e.house;
    h.done = true;
    this.delivered++;
    this.score += 1000;
    this.audio.sfx('deliver');
    this.fx.confetti(new THREE.Vector3(h.door.x, h.door.y + 2, h.door.z));
    this.ui.toast(t('deliver'), 'gold');
    if (e.beam) { e.beam.visible = false; }
    this.player.boost(0.8);
  }

  // ------------------------------------------------------------------ houses
  async _enterHouse(e) {
    const h = e.house;
    h.done = true;
    this.phase = 'interior';
    if (e.beam) e.beam.visible = false;
    this.ui.trickLive('');
    // bank whatever chain is running
    this._bankCombo(false);
    this.audio.sfx('doorBell');
    await this.app.enterInterior(h, this._dialogueFor(h));
    // back on the slope, facing the piste, with a push
    this.delivered++;
    this.score += 1000;
    const P = this.player;
    const tr = this.track;
    const s = h.s + 6;
    const u = h.u * 0.55;
    const x = tr.cx(s) + u;
    P.pos.set(x, tr.ground(x, s), -s);
    P.yaw = Math.atan(tr.dcx(s)) - Math.sign(h.u) * 0.5;
    P.vel.set(Math.sin(P.yaw) * 14, 0, -Math.cos(P.yaw) * 14);
    P.state = 'ride'; P.onGround = true; P.trick = null; P.invuln = 1.2;
    P.boost(1);
    this.camRig.snap(P);
    if (h.snowman && this.items.carrot && e.snowman) {
      // the snowman gets his nose
      const nm = M.createSnowman(true);
      nm.position.copy(e.snowmanPos); nm.rotation.copy(e.snowman.rotation);
      e.snowman.parent.remove(e.snowman);
      this.world.root.add(nm); e.extra.push(nm);
      this.items.carrot = false;
      this.score += 1500;
    }
    this.ui.setQuest(Object.keys(this.items).filter((k) => this.items[k]).map((k) => (k === 'puppy' ? 'paw' : 'carrot')));
    this.ui.toast(t('deliver'), 'gold');
    this.phase = 'ride';
  }

  _bankCombo(show = false) {
    const b = this.combo.bank();
    if (b) { this.score += b; if (show) this.ui.trickBank(b); }
    return b;
  }

  /** stop the rider cleanly (no mid-air pose, no stuck trick label) */
  _settleRider() {
    const P = this.player;
    P.frozen = true;
    if (P.state !== 'ride') { P.state = 'ride'; P.onGround = true; }
    P.trick = null; P.grabbing = false;
    this.ui.trickLive('');
  }

  _dialogueFor(h) {
    const id = h.npcId || h.id;
    let L = [...lines(id)];
    if (this.mode !== 'story') L = L.slice(0, 1); // no puppy hunt or Medeu date outside the story
    else if (id === 'aigerim') L = L.concat(lines(this.items.carrot ? 'aigerim_carrot' : 'aigerim_nocarrot'));
    // place names follow the map: «на Шымбулаке», «в Бурабае», «в Караганде»…
    const m = this.map.id;
    L = L.map((x) => x.replace('{place}', t('place_' + m)).replace('{lift}', t('lift_' + m)).replace('{finish}', t('finish_' + m)));
    return { name: t('npc_' + id), lines: L, voice: h.voice || 1 };
  }

  // ------------------------------------------------------------------ endings
  _reachFinish() {
    this.finished = true;
    this.phase = 'finish';
    this.finishT = 0;
    // glide in and stop right in front of the crowd at the rink
    const sp = this.player.speed;
    this.player.frozenDecel = clamp((sp * sp) / (2 * (this.finishS + 26 - this.player.s)), 1.2, 9);
    this._settleRider();
    this._bankCombo(true);
    this.audio.sfx('checkpoint');
    this.audio.setAmbience('finish');
    const m = this.world.medeu;
    if (m) {
      _v.copy(m.rinkPos).add(new THREE.Vector3(6.5, 4.2, 37));
      _w.copy(m.treePos).add(new THREE.Vector3(0, -3.5, 10));
      this.camRig.setCinematic(_v, _w);
      m.happy = true;
      m.relight = 0; // Ayaz Ata's magic turns the rink lights on one by one
    }
    this.timeAtFinish = this.timeLeft;
    this.finishStage = 0;
  }

  _finish(dt) {
    this.finishT += dt;
    const m = this.world.medeu;
    if (m && m.relight !== undefined && m.lights) {
      const before = Math.floor(m.relight);
      m.relight = Math.min(m.lights.length, m.relight + dt * 18);
      for (let i = before; i < Math.floor(m.relight); i++) {
        m.lights[i].visible = true;
        if (i % 6 === 0) { this.audio.sfx('trickTick', { step: 1 + (i / 6) }); this.fx.sparkle(m.lights[i].getWorldPosition(_w), 0xffe0a0, 6); }
      }
    }
    if (this.finishStage === 0 && this.finishT > 1.6) {
      this.finishStage = 1;
      if (this.items.puppy) {
        this.ui.dialogue(t('npc_erzhan'), lines('finish_puppy')[0]);
        this.audio.npcTalk(lines('finish_puppy')[0], { voice: 1.5 });
        this.audio.sfx('puppyBark');
        if (this.rig.parts.puppyInBag) this.rig.parts.puppyInBag.visible = false;
        // Bublik hops out of the sack and runs to Erzhan
        if (m && m.crowd[1]) {
          this.pup = M.createPuppy();
          this.scene.add(this.pup.group);
          this.pupFrom = this.player.pos.clone();
          this.pupTo = m.crowd[1].group.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0.9, 0, -0.5));
          this.pupT = 0;
          this.fx.sparkle(this.pupFrom.clone().setY(this.pupFrom.y + 1.2), PAL.garlandB, 14);
        }
      }
    }
    if (this.pup) {
      this.pupT = Math.min(1, this.pupT + dt / 1.7);
      const g = this.pup.group, f = this.pupT;
      g.position.lerpVectors(this.pupFrom, this.pupTo, f);
      g.position.y = this.track.ground(g.position.x, -g.position.z) + Math.abs(Math.sin(f * Math.PI * 5)) * 0.35 * (1 - f * 0.6);
      const dx = this.pupTo.x - this.pupFrom.x, dz = this.pupTo.z - this.pupFrom.z;
      g.rotation.y = f < 1 ? Math.atan2(-dx, -dz) : Math.PI;
      this.pup.update(dt, { t: this.finishT, running: f < 1 });
      if (f >= 1 && !this.pupHome) { this.pupHome = true; this.audio.sfx('puppyBark'); this.fx.confetti(this.pupTo.clone().setY(this.pupTo.y + 1)); }
    }
    // fast-forward the clock to midnight
    if (this.finishStage === 1 && this.finishT > (this.items.puppy ? 4.2 : 2.2)) {
      this.ui.hideDialogue();
      this.finishStage = 2;
      this.ffFrom = this.timeLeft;
      this.ffT = 0;
    }
    if (this.finishStage === 2) {
      this.ffT += dt / 2.2;
      this.timeLeft = Math.max(0, this.ffFrom * (1 - Math.min(1, this.ffT)));
      this._hud(0);
      if (this.ffT >= 1) { this.finishStage = 3; this._midnight(true); }
    }
    if (this.finishStage === 3) {
      if (this.winSfxT > 0 && (this.winSfxT -= dt) <= 0) this.audio.sfx('win');
      this.fwT = (this.fwT || 0) - dt;
      if (this.fwT <= 0 && this.finishT < this.midT + 7) {
        this.fwT = 0.35 + Math.random() * 0.35;
        const base = m ? m.rinkPos : this.player.pos;
        const cols = [PAL.garlandA, PAL.garlandB, PAL.garlandC, PAL.garlandD, PAL.giftGold, 0xffffff];
        this.fx.firework(new THREE.Vector3(base.x + (Math.random() - 0.5) * 60, base.y + 2, base.z - 20 - Math.random() * 40), cols[Math.floor(Math.random() * cols.length)]);
      }
      if (this.finishT > this.midT + 7.5 && !this.resultShown) { this.resultShown = true; this.app.showResult(this._result(true)); }
    }
  }

  _midnight(win) {
    this.midT = this.finishT || 0;
    this.audio.sfx('midnightBells');
    this.ui.toast(t('midnight'), 'gold');
    this.winSfxT = win ? 0.6 : -1;
  }

  _timeUp() {
    if (this.mode === 'three') {
      this.phase = 'done';
      this.doneT = 0; // the result card follows from update(), never from a stale timer
      this._settleRider();
      this._bankCombo(true);
      this.audio.sfx('win');
      this.ui.toast(t('result_three'), 'gold');
      return;
    }
    // story: midnight came first
    this.phase = 'finish';
    this.finished = true;
    this._settleRider();
    this._bankCombo(false);
    this.finishT = 0; this.finishStage = 3;
    this.audio.sfx('lose');
    this._midnight(false);
    this.late = true;
  }

  endFree() {
    this.phase = 'done';
    this._settleRider();
    this._bankCombo(false);
    this.resultShown = true;
    this.app.showResult(this._result(true));
  }

  _result(ok) {
    const fmtT = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    const best = this.combo.best.points ? `${this.combo.best.label}` : '—';
    if (this.mode === 'story') {
      const late = !!this.late;
      const stars = late ? 0 : this.delivered >= 5 ? 3 : this.delivered >= 3 ? 2 : 1;
      const stats = [
        [t('stat_gifts'), `${this.delivered} ${t('of')} ${this.level.houses.length}`],
        [t('stat_tangerines'), String(this.tangerines)],
        [t('stat_best'), best],
        [t('stat_score'), Math.round(this.score).toLocaleString('ru-RU')],
      ];
      if (!late) stats.push([t('stat_time'), fmtT(this.storyTime - (this.timeAtFinish ?? 0))]);
      if (this.items.puppy && !late) stats.push([t('stat_puppy'), '✓']);
      return { mode: 'story', score: Math.round(this.score), title: late ? t('result_late') : t('result_win'), sub: late ? t('result_late_d') : t('midnight'), stars, stats };
    }
    if (this.mode === 'three') {
      const s = this.score;
      const stars = s >= 30000 ? 3 : s >= 14000 ? 2 : s >= 5000 ? 1 : 0;
      return { mode: 'three', score: Math.round(s), title: t('result_three'), stars, stats: [[t('stat_score'), Math.round(s).toLocaleString('ru-RU')], [t('stat_best'), best], [t('stat_tangerines'), String(this.tangerines)], [t('stat_gifts'), String(this.delivered)]] };
    }
    return { mode: 'free', score: Math.round(this.score), title: t('result_free'), stars: null, stats: [[t('stat_score'), Math.round(this.score).toLocaleString('ru-RU')], [t('stat_best'), best], [t('stat_tangerines'), String(this.tangerines)], [t('stat_time'), fmtT(this.elapsed)]] };
  }

  dispose() {
    this.world.dispose();
    this.sky.dispose();
    this.fx.dispose();
    this.props.dispose();
    this.tracks.mesh.geometry.dispose(); this.tracks.mesh.material.dispose();
    this.chargeRing.geometry.dispose(); this.chargeRing.material.dispose();
    if (this.sun.shadow.map) this.sun.shadow.map.dispose();
    this.sun.dispose();
    if (this.pup) this.scene.remove(this.pup.group);
  }
}
