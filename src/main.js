import '@fontsource-variable/unbounded';
import '@fontsource-variable/nunito';
import './style.css';
import { Pipeline } from './render/Pipeline.js';
import { AudioEngine } from './audio/AudioEngine.js';
import { Input } from './game/Input.js';
import { UI } from './ui/UI.js';
import { Interior } from './game/Interior.js';
import { Game, MODES } from './game/Game.js';
import { getMap, MAPS } from './world/maps.js';
import { t, setLang, setTouchMode, onLang } from './ui/i18n.js';
import { preloadCharacters } from './world/characters.js';
import { unlockedStarts, chosenStart, chooseStart } from './game/Levels.js';

const params = new URLSearchParams(location.search);
if (params.has('reset')) { localStorage.clear(); history.replaceState(null, '', location.pathname); }
if (params.get('lang')) setLang(params.get('lang'));
const BENCH_LOW = params.get('bench') === 'low';
// debug=house: the bot lets the host talk at a normal pace, so the room can be looked at
const LINGER = (params.get('debug') || '').includes('house');

class App {
  constructor() {
    this.pipeline = new Pipeline(document.getElementById('app'));
    this.audio = new AudioEngine();
    this.input = new Input(document.body);
    setTouchMode(this.input.isTouch);
    this.interior = new Interior();
    this.records = JSON.parse(localStorage.getItem('aa_records') || '{}');
    this.mode = params.get('mode') || localStorage.getItem('aa_mode') || 'story';
    if (!MODES[this.mode]) this.mode = 'story';
    this.mapId = params.get('map') || localStorage.getItem('aa_map') || 'shymbulak';
    if (!MAPS[this.mapId]) this.mapId = 'shymbulak';
    if (this.mode === 'arches' && this.mapId !== 'shymbulak') this.mode = 'story'; // the level mode lives on Shymbulak
    this.userTrack = localStorage.getItem('aa_track') || null;
    this.state = 'title';
    this.dlg = null;

    this.ui = new UI(document.getElementById('ui'), {
      onPlay: (m) => this.play(m),
      onMode: (m) => this.setMode(m),
      onMap: (id) => {
        if (id === this.mapId) return;
        this.mapId = id; localStorage.setItem('aa_map', id);
        if (this.mode === 'arches' && id !== 'shymbulak') { this.mode = 'story'; this.ui.mode = 'story'; localStorage.setItem('aa_mode', 'story'); }
        this.ui.setRecords(this._recs()); this._rebuild();
      },
      onArchStart: () => {
        const list = unlockedStarts(), cur = chosenStart();
        const next = list[(list.indexOf(cur) + 1) % list.length];
        chooseStart(next); this.ui.setArchStart(next);
        if (this.mode === 'arches' && this.state === 'title') this._rebuild();
      },
      onMusic: (d) => this.cycleMusic(d),
      onLang: (l) => setLang(l),
      onPixels: () => { const m = this.pipeline.pixelMode === 'pixel' ? 'real' : 'pixel'; this.pipeline.setPixelMode(m); this.ui.setPixels(m); },
      onResume: () => this.resume(),
      onRestart: () => this.restart(),
      onMenu: () => this.toMenu(),
      onFinishRun: () => { this.resume(); this.game.endFree(); },
      onPause: () => this.pause(),
      onVolume: (music, sfx) => { this.vol = { music, sfx }; localStorage.setItem('aa_vol', JSON.stringify(this.vol)); this.audio.setVolumes({ music, sfx }); },
      onTod: () => {
        const order = ['evening', 'night', 'day'];
        const cur = localStorage.getItem('aa_tod') || 'evening';
        const next = order[(order.indexOf(cur) + 1) % order.length];
        localStorage.setItem('aa_tod', next); this.ui.setTod(next);
        if (this.mode === 'free' && this.state === 'title') this._rebuild();
      },
      click: () => this.audio.ready && this.audio.sfx('uiClick'),
      hover: () => this.audio.ready && this.audio.sfx('uiHover'),
    });
    this.ui.mode = this.mode;
    this.ui.map = this.mapId;
    this.ui.setTouch(this.input.isTouch);
    this.ui.setPixels(this.pipeline.pixelMode);
    this.vol = JSON.parse(localStorage.getItem('aa_vol') || '{"music":0.55,"sfx":0.85}');
    this.ui.setVolumes(this.vol.music, this.vol.sfx);
    this.ui.setRecords(this._recs());
    this.ui.archStart = chosenStart();
    this.ui.applyLang();
    onLang(() => { this.ui.applyLang(); this._rebuild(); });
    this._trackLabel();

    // audio unlock on the first gesture
    const unlock = async () => {
      if (this.audio.ready) return;
      await this.audio.unlock();
      this.audio.setVolumes({ music: this.vol.music, sfx: this.vol.sfx });
      this.audio.setAmbience('mountain');
      this.audio.playTrack(this.userTrack || (this.state === 'title' ? 'dombra' : MODES[this.mode].music));
      this._trackLabel();
    };
    for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(ev, unlock, { passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'play') this.pause(); });

    this._rebuild();
    this.ui.showTitle(true);
    this.last = performance.now();
    this.fps = 60;
    // weak GPU tiers reach into the game: smaller or no sun shadows
    this.pipeline.onTier = (n) => {
      const sun = this.game && this.game.sun;
      if (!sun) return;
      if (n >= 2) { sun.shadow.mapSize.set(1024, 1024); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
      if (n >= 4) sun.castShadow = false;
    };
    Object.defineProperty(window, '__gfxTier', { get: () => this.pipeline.tier });
    window.__app = this;
    if (params.get('autostart')) setTimeout(() => this.play(this.mode), 300);
    if (params.get('bot')) this._installBot();
    requestAnimationFrame((t) => this.frame(t));
  }

  _rebuild() {
    if (this.game) this.game.dispose();
    this.game = new Game(this, this.mode, this.mapId);
    this.pipeline.setView(this.game.scene, this.game.camera);
    if (this.audio.ready) { this.audio.setAmbience('mountain'); this.audio.duck(false); }
    if (this.pipeline.tier) this.pipeline.onTier(this.pipeline.tier);
  }

  _modeMusic() { return this.mode === 'story' ? getMap(this.mapId).music : MODES[this.mode].music; }

  /** records of the selected map (story/three/free) */
  _recs() {
    const out = {};
    for (const m of ['story', 'three', 'free']) out[m] = this.records[this.mapId + ':' + m] || (this.mapId === 'shymbulak' ? this.records[m] : null) || [];
    if (this.mapId === 'shymbulak') out.arches = this.records['shymbulak:arches'] || [];
    return out;
  }

  setMode(m) {
    if (m === this.mode) return;
    this.mode = m;
    localStorage.setItem('aa_mode', m);
    this._rebuild();
  }

  play(m) {
    if (this.state !== 'title') return;
    if (m && m !== this.mode) this.setMode(m);
    this.ui.showTitle(false);
    this.state = 'play';
    if (this.audio.ready && !this.userTrack) this.audio.playTrack(this._modeMusic());
    this._trackLabel();
    this.game.camRig.clearCinematic();
    this.game.start();
    this.input.clearPressed();
    const dbg = params.get('debug') || '';
    if (dbg.includes('finish') && this.mode === 'story') { this.game.player.reset(this.game.finishS - 220, 18); this.game.camRig.snap(this.game.player); }
    if (dbg === 'short') this.game.timeLeft = Math.min(this.game.timeLeft, 8);
    if (dbg.includes('house') && this.mode === 'story') { const h0 = this.game.level.houses[0]; const back = h0 && this.game.track.halfWidthBase(h0.s) > 30 ? 90 : 65; this.game.player.reset(h0 ? Math.max(40, h0.s - back) : 560, 18); this.game.camRig.snap(this.game.player); }
    if (params.get('at') && !dbg.includes('arch')) { this.game.player.reset(+params.get('at'), 16); this.game.camRig.snap(this.game.player); }
    // debug=arch&at=<level>: start just before that arch (story: earlier arches are skipped, «60 арок»: lit)
    if (dbg.includes('arch') && params.get('at') && this.game.arches.N) {
      const g = this.game, n = Math.max(1, Math.min(g.arches.N, +params.get('at')));
      if (g.run) { g.run.start = n; g.run.level = n; g.run.begin(); }
      else {
        g.arches.skipTo(n, false);
        const prev = g.arches.levels[n - 2], s = prev ? prev.s + 3 : 36, x = prev ? prev.gates[0].x : g.track.cx(s);
        g.player.reset(s, 16); g.player.pos.x = x; g.player.pos.y = g.track.ground(x, s); g.prevS = s;
        g.camRig.snap(g.player);
      }
    }
    if (dbg.includes('puppy')) { this.game.items.puppy = true; if (this.game.rig.parts.puppyInBag) this.game.rig.parts.puppyInBag.visible = true; }
    if (dbg.includes('night')) { this.game.cfg = { ...this.game.cfg, night0: 0.85, night1: 0.9 }; }
  }

  restart() {
    this.ui.show('result', false); this.ui.showPause(false); this.ui.hideDialogue();
    this.audio.setPaused(false);
    this._rebuild();
    this.state = 'title';
    this.play(this.mode);
  }

  toMenu() {
    this.ui.show('result', false); this.ui.showPause(false); this.ui.show('hud', false); this.ui.hideDialogue();
    this.audio.setPaused(false);
    this._rebuild();
    this.state = 'title';
    this.ui.showTitle(true);
    if (this.audio.ready && !this.userTrack) this.audio.playTrack('dombra');
    this._trackLabel();
    this.input.clearPressed();
  }

  pause() {
    if (this.state !== 'play') return;
    this.state = 'pause';
    this.audio.setPaused(true);
    this.ui.showPause(true);
  }
  resume() {
    if (this.state !== 'pause') return;
    this.state = 'play';
    this.audio.setPaused(false);
    this.ui.showPause(false);
    this.input.clearPressed();
    this.last = performance.now();
  }

  cycleMusic(d) {
    const list = this.audio.tracks;
    if (!list || !list.length) return;
    const cur = (this.audio.ready && this.audio.currentTrack) || this.userTrack || (this.state === 'title' ? 'dombra' : MODES[this.mode].music);
    let i = list.findIndex((x) => x.id === cur);
    i = (i + d + list.length) % list.length;
    this.userTrack = list[i].id;
    localStorage.setItem('aa_track', this.userTrack);
    if (this.audio.ready) this.audio.playTrack(this.userTrack);
    this._trackLabel();
  }

  _trackLabel() {
    const list = this.audio.tracks || [];
    const cur = this.audio.ready ? this.audio.currentTrack : null;
    const id = (cur && cur !== 'off' ? cur : null) || this.userTrack || (this.state === 'title' ? 'dombra' : MODES[this.mode].music);
    const tr = list.find((x) => x.id === id);
    this.ui.setTrack(tr ? tr.title : id);
  }

  showResult(r) {
    this.state = 'result';
    this.ui.show('hud', false);
    const rk = this.mapId + ':' + r.mode;
    const list = (this.records[rk] || []).slice();
    const top = list.length ? list[0].score : 0;
    const isRec = r.score > 0 && r.score > top;
    list.push({ score: r.score, date: new Date().toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }), ...(r.level ? { level: r.level, time: r.time, from: r.from } : {}) });
    list.sort((a, b) => b.score - a.score);
    this.records[rk] = list.slice(0, 5);
    localStorage.setItem('aa_records', JSON.stringify(this.records));
    this.ui.setRecords(this._recs());
    this.ui.showResult({ ...r, record: isRec });
    if (isRec && this.audio.ready) this.audio.sfx('questDone');
  }

  // ------------------------------------------------------------------ interior
  enterInterior(house, dlg) {
    return new Promise(async (resolve) => {
      this.state = 'interior';
      await this.ui.fade(1, 300);
      this.ui.show('hud', false);
      this.interior.ensureEnv(this.pipeline.renderer);
      this.interior.begin(house, { map: this.mapId });
      this.pipeline.setView(this.interior.scene, this.interior.camera);
      this.audio.setAmbience('interior');
      this.audio.duck(true);
      this.audio.sfx('doorOpen');
      await this.ui.fade(0, 300);
      this.dlg = { lines: dlg.lines, name: dlg.name, voice: dlg.voice, i: -1, t: 0, handed: false, resolve, done: false };
      this._nextLine();
    });
  }

  _nextLine() {
    const d = this.dlg;
    d.i++;
    d.t = 0;
    if (d.i >= d.lines.length) { this._exitInterior(); return; }
    const line = d.lines[d.i];
    d.dur = 2.2 + line.length * 0.04;
    this.ui.dialogue(d.name, line);
    this.audio.npcTalk(line, { voice: d.voice });
    this.interior.talking = true;
  }

  async _exitInterior() {
    const d = this.dlg;
    if (d.done) return;
    d.done = true;
    this.ui.hideDialogue();
    await this.ui.fade(1, 260);
    this.interior.end();
    this.pipeline.setView(this.game.scene, this.game.camera);
    this.audio.setAmbience('mountain');
    this.audio.duck(false);
    this.ui.show('hud', true);
    this.dlg = null;
    this.state = 'play';
    d.resolve();
    this.input.clearPressed();
    await this.ui.fade(0, 300);
  }

  _updateDialogue(dt, input) {
    const d = this.dlg;
    if (!d || d.done) return;
    d.t += dt;
    if (!d.handed && d.i === 0 && d.t > 0.9) {
      d.handed = true;
      this.interior.handOver();
      setTimeout(() => { this.audio.sfx('gift'); this.audio.sfx('deliver'); }, 650);
    }
    if (d.t > d.dur * 0.6) this.interior.talking = false;
    if ((input.confirm && d.t > 0.45) || d.t > d.dur) {
      if (d.t < Math.min(d.dur, 1.2) && input.confirm) { this.ui.dialogueComplete(); d.t = Math.max(d.t, 1.2); return; }
      this._nextLine();
    }
  }

  // ------------------------------------------------------------------ loop
  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (!(dt > 0)) dt = 1 / 60;
    this.fps += (1 / Math.max(dt, 1e-3) - this.fps) * 0.05;
    // dynamic resolution: keep weak laptops above ~40 FPS in the realistic mode
    this.qT = (this.qT || 0) + dt;
    if (this.qT > 2 && this.pipeline.pixelMode !== 'pixel' && !document.hidden) {
      this.qT = 0;
      const q = this.pipeline.quality;
      if (this.fps < 42) this.pipeline.setQuality(q - 0.1);
      else if (this.fps > 57 && q < 1) this.pipeline.setQuality(q + 0.05);
      // resolution already at its floor and still slow: switch the heavy effects off one by one
      if (q <= 0.56 && this.fps < 35 && this.state === 'play') this.pipeline.setTier(this.pipeline.tier + 1);
    }
    dt = Math.min(dt, 1 / 20);
    const input = this.input.read(dt);
    if (BENCH_LOW) { const t0 = performance.now(); while (performance.now() - t0 < 26); }

    if (this.state === 'title' && input.confirm && !document.activeElement?.closest?.('button:not(#play)')) this.play(this.mode);
    if ((this.state === 'play') && input.pause) this.pause();
    else if (this.state === 'pause' && input.pause) this.resume();

    if (this.state === 'interior') {
      this._updateDialogue(dt, input);
      const ih = this.pipeline.size ? this.pipeline.size.ih : innerHeight;
      this.interior.update(dt, ih / (2 * Math.tan((this.interior.camera.fov * Math.PI) / 360)));
    } else if (this.state !== 'pause') {
      this.game.update(dt, this.state === 'play' ? input : { steer: 0, tuck: false, brake: false, flip: 0, jump: false, grab: false });
    }
    if (this.state !== 'play' || this.game.phase !== 'ride') this.pipeline.grade.uniforms.uSpeed.value *= 0.85;
    this.pipeline.render(dt);
  }

  // ------------------------------------------------------------------ test driver
  _installBot() {
    let held = false;
    this.input.bot = (dt) => {
      const g = this.game;
      const P = g.player;
      const tr = g.track;
      // aim at a house door that still waits for a gift, else a quest item, else the nearest tangerine, else the centre
      // of the fork lane the rider is in (forked runs split around forested islands: never cut across one)
      const laneOf = (x, s) => (tr.lane ? tr.lane(x - tr.cx(s), s) : 0);
      const lane = laneOf(P.pos.x, P.s);
      let target = tr.cx(P.s + 20) + (tr.laneU ? tr.laneU(lane, P.s + 20) : 0), look = 20;
      let best = 1e9;
      // wide bowls need an early turn toward the door
      const reach = tr.halfWidthBase(P.s) > 30 ? 200 : 110;
      const house = g.level.houses.find((h) => !h.done && h.s - P.s > -2 && h.s - P.s < reach);
      const quest = g.world.entities.find((e) => e.alive && e.quest && e.s - P.s > 3 && e.s - P.s < 70 && laneOf(e.x, e.s) === lane);
      // the next arch in our lane comes first when it is nearer than the house
      const gate = g.arches.botGate(P, lane);
      const aimGate = gate && gate.s - P.s > -1 && gate.s - P.s < 90 && (!house || g.mode === 'three' || gate.s < house.s);
      if (aimGate) { target = gate.x; look = Math.max(6, gate.s - P.s); }
      else if (house && g.mode !== 'three') { target = house.door.x; look = Math.max(6, -house.door.z - P.s); }
      else if (quest) { target = quest.x; look = Math.max(6, quest.s - P.s); }
      else for (const e of g.world.entities) {
        if (!e.alive || !e.pickup) continue;
        const ds = e.s - P.s;
        if (ds < 4 || ds > 40) continue;
        if (laneOf(e.x, e.s) !== lane || (tr.onIsland && tr.onIsland(e.x - tr.cx(e.s), e.s, 1))) continue;
        if (ds < best) { best = ds; target = e.x; }
      }
      // dodge what blocks the line to the target in the next ~32 m (trees, rocks, fences, groomers):
      // try the target, then lines just beside each obstacle; keep the clear one that needs the smallest
      // sideways move (stable while closing in, so the bot never flip-flops around a cluster)
      const obs = [];
      for (const o of g.world.near(P.s + 17, 17)) {
        if (!o.solid || o.alive === false || o.isHouse) continue;
        const ds = o.s - P.s;
        if (ds < 1.5 || ds > 32) continue;
        obs.push(o.fence ? { ds, x0: o.fence.x0 - 1.3, x1: o.fence.x1 + 1.3 } : { ds, x0: o.x - (o.r || 1) - 1.4, x1: o.x + (o.r || 1) + 1.4 });
      }
      g.arches.botObstacles(P, obs);
      if (aimGate) for (let i = obs.length - 1; i >= 0; i--) if (obs[i].ds > gate.s - P.s + 1) obs.splice(i, 1); // the arch first, what lies beyond it later
      if (obs.length) {
        const lineAt = (tx, ds) => P.pos.x + (tx - P.pos.x) * Math.min(1, ds / look);
        // friendly movers only bump: they count less than trees, and never more than the arch itself
        const gap = (o, tx) => { const lx = lineAt(tx, o.ds); return lx < o.x0 ? o.x0 - lx : lx > o.x1 ? lx - o.x1 : -Math.min(lx - o.x0, o.x1 - lx); };
        const margin = (tx, soft = false) => Math.min(1e9, ...obs.filter((o) => !!o.soft === soft).map((o) => gap(o, tx)));
        if (margin(target) < 0 || margin(target, true) < 0) {
          let bestT = target, bestCost = Infinity;
          // aiming at an arch: a clear line must still end inside its opening
          const inGate = (tx) => (aimGate && Math.abs(tx - gate.x) > gate.w / 2 - 0.7 ? 400 + Math.abs(tx - gate.x) * 20 : 0);
          const cand = [];
          for (const o of obs) if (o.ds > 4) for (const edge of [o.x0 - 1, o.x1 + 1]) cand.push([edge, P.pos.x + (edge - P.pos.x) / Math.min(1, o.ds / look)]);
          cand.push([null, target]);
          if (aimGate) for (const f of [-0.32, -0.16, 0.16, 0.32]) cand.push([null, gate.x + f * gate.w]);
          for (const [edge, tx] of cand) {
            const m = margin(tx), ms = margin(tx, true);
            const cost = (m < 0 ? 1000 - m * 100 : 0) + (ms < 0 ? 120 - ms * 25 : 0) + (edge === null ? 0 : Math.abs(edge - P.pos.x) * 2) + Math.abs(tx - target) * 0.3 + inGate(tx);
            if (cost < bestCost) { bestCost = cost; bestT = tx; }
          }
          target = bestT;
        }
      }
      // already lined up inside an arch opening close in: hold the line instead of a late swerve
      if (aimGate && gate.s - P.s < 22 && Math.abs(P.pos.x - gate.x) < gate.w / 2 - 1.2 && Math.abs(target - gate.x) < 0.01) target = P.pos.x + (gate.x - P.pos.x) * 0.35;
      const desiredYaw = Math.atan2(target - P.pos.x, aimGate ? Math.max(look, P.speed * 0.45) : look);
      // the edge needs ~0.25 s to bite: steer on the error, ease off on the turn already going (more at speed)
      const steer = Math.max(-1, Math.min(1, (desiredYaw - P.yaw) * 3 - (P.yawRate || 0) * (0.3 + (aimGate ? P.speed / 70 : 0))));
      this._botDbg = [target, look, desiredYaw, P.yaw, Math.atan2(P.vel.x, -P.vel.z), steer, obs.filter((o) => o.x0 < target + 3 && o.x1 > target - 3).map((o) => (o.soft ? 's' : 'h') + o.ds.toFixed(0) + '[' + o.x0.toFixed(1) + ',' + o.x1.toFixed(1) + ']').join(' ')]; // TEMP
      const air = P.state === 'air';
      // a kicker in our line: load the jump on the run-up, the lip pops it
      const kicker = !air && tr.ramps.some((r) => r.s0 - P.s < 16 && r.s0 + r.L - P.s > 0 && Math.abs(P.pos.x - r.x0) < r.w * 0.5 + 0.5);
      const jumpHeld = kicker && P.state === 'ride';
      const jumpRelease = held && !jumpHeld;
      held = jumpHeld;
      // spin while there is time, let go so the spin finishes before touchdown
      let spin = 0;
      if (air) {
        let t = 0, x = P.pos.x, y = P.pos.y, z = P.pos.z, vy = P.vel.y;
        while (t < 2.5) { t += 0.04; x += P.vel.x * 0.04; z += P.vel.z * 0.04; vy -= 22 * 0.04; y += vy * 0.04; if (y <= tr.ground(x, -z)) break; }
        spin = t > 0.55 ? 1 : 0;
      }
      return { steer: air ? spin : steer, tuck: !air && !jumpHeld, brake: false, flip: 0, jump: false, jumpHeld, jumpRelease, jumpNow: false, grab: air, pause: false, confirm: !(LINGER && this.state === 'interior') };
    };
  }
}

window.addEventListener('DOMContentLoaded', async () => {
  // sign boards are drawn on canvases: make sure the font is there first (max 1.5 s);
  // the realistic people load meanwhile (max 8 s, otherwise the built-in characters are used)
  const fonts = Promise.race([Promise.all([document.fonts.load('800 40px "Nunito Variable"'), document.fonts.load('800 40px "Unbounded Variable"')]), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
  try { await Promise.all([fonts, preloadCharacters(6000)]); } catch {}
  try { new App(); }
  catch (err) {
    console.error(err);
    document.getElementById('ui').innerHTML = `<div class="screen dim"><div class="card stack"><h2>WebGL</h2><p>${String(err.message || err)}</p></div></div>`;
  }
});
