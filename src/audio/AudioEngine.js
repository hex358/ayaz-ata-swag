// AudioEngine — the only audio entry point the game uses.
// 100% procedural Web Audio: music sequencer, ride loops, ambience, SFX, NPC babble.
//
// Graph:
//   music  ─┬─ dry ───────────────┐
//           ├─ room send ─► room ─┤
//           └─ hall send ─► hall ─┤
//   sfx    ─┬─ dry ───────────────┤
//           ├─ room send ─► room ─┼─► mix ─► compressor ─► soft limiter (-1 dBFS) ─► master ─► out
//           └─ hall send ─► hall ─┤
//   ride   ───────────────────────┤
//   ambience ─────────────────────┘
import { clamp, makeImpulse, makeSoftClipCurve } from './core.js';
import { Kit } from './instruments.js';
import { MusicPlayer } from './sequencer.js';
import { TRACKS, TRACK_LIST } from './tracks/index.js';
import { RideSound } from './ride.js';
import { Ambience } from './ambience.js';
import { makeSfx, MIN_GAP, JITTER, SFX_NAMES } from './sfx.js';
import { babble } from './voice.js';

const DUCK = 0.355; // -9 dB
const LIMIT_RANGE = 4;

export class AudioEngine {
  constructor({ context } = {}) {
    this.ctx = context || null;
    this.offline = !!(context && typeof OfflineAudioContext !== 'undefined' && context instanceof OfflineAudioContext);
    this.vol = { master: 0.9, music: 0.55, sfx: 0.85 };
    this.muted = false;
    this.ducked = false;
    this.paused = false;
    this.intensity = 0.3;
    this._wantTrack = 'off';
    this._wantAmb = 'off';
    this._built = false;
    this._timer = null;
    this._unlocking = null;
    this._last = Object.create(null);
    this._warned = new Set();
    this._talk = null;
  }

  // ------------------------------------------------------------ lifecycle
  async unlock() {
    if (this._unlocking) return this._unlocking;
    this._unlocking = this._doUnlock().finally(() => { this._unlocking = null; });
    return this._unlocking;
  }

  async _doUnlock() {
    if (!this.ctx) {
      const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return false;
      this.ctx = new AC({ latencyHint: 'interactive' });
    }
    if (!this._built) this._build();
    const ctx = this.ctx;
    if (!this.offline && ctx.state !== 'running' && ctx.resume) {
      // resume() can stay pending without a gesture: never block the caller forever
      await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 400))]);
    }
    if (!this.offline && !this._timer) {
      this._timer = setInterval(() => this._tick(), 25);
      if (typeof document !== 'undefined') {
        this._onVis = () => {
          if (!document.hidden && this.ctx && this.ctx.state !== 'running' && this.ctx.state !== 'closed') this.ctx.resume().catch(() => {});
        };
        document.addEventListener('visibilitychange', this._onVis);
      }
    }
    return this.ready;
  }

  get ready() {
    return !!(this._built && (this.offline || (this.ctx && this.ctx.state === 'running')));
  }

  _gain(v = 1, to) {
    const g = this.ctx.createGain();
    g.gain.value = v;
    if (to) g.connect(to);
    return g;
  }

  _build() {
    const ctx = this.ctx;
    this._built = true;
    this.kit = new Kit(ctx);

    // master chain: mix -> glue compressor -> soft limiter -> master volume -> out
    this.mix = this._gain(1);
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -14;
    this.comp.knee.value = 10;
    this.comp.ratio.value = 3;
    this.comp.attack.value = 0.008;
    this.comp.release.value = 0.22;
    this.limitIn = this._gain(1 / LIMIT_RANGE);
    this.limiter = ctx.createWaveShaper();
    this.limiter.curve = makeSoftClipCurve(0.891, 0.6, LIMIT_RANGE);
    this.limiter.oversample = 'none'; // linear below the knee; avoids resampler latency
    this.masterVol = this._gain(this.vol.master);
    const mixHP = ctx.createBiquadFilter(); // DC / sub-rumble guard
    mixHP.type = 'highpass';
    mixHP.frequency.value = 24;
    mixHP.Q.value = 0.7;
    this.mix.connect(mixHP).connect(this.comp).connect(this.limitIn).connect(this.limiter).connect(this.masterVol).connect(ctx.destination);

    // reverbs (generated impulse responses)
    this.roomConv = ctx.createConvolver();
    this.roomConv.buffer = makeImpulse(ctx, { seconds: 1.1, preDelay: 0.008, damp0: 7000, damp1: 1400, seed: 5 });
    this.hallConv = ctx.createConvolver();
    this.hallConv.buffer = makeImpulse(ctx, { seconds: 3.0, preDelay: 0.022, damp0: 9000, damp1: 2200, seed: 8, early: 8 });
    const roomHP = ctx.createBiquadFilter();
    roomHP.type = 'highpass'; roomHP.frequency.value = 140;
    const hallHP = ctx.createBiquadFilter();
    hallHP.type = 'highpass'; hallHP.frequency.value = 200;
    this.roomConv.connect(roomHP).connect(this._gain(0.8, this.mix));
    this.hallConv.connect(hallHP).connect(this._gain(0.7, this.mix));

    // music: dry + sends, all scaled by music level (volume x duck x pause)
    this.musicDry = this._gain(0, this.mix);
    this.musicRoomVol = this._gain(0, this.roomConv);
    this.musicHallVol = this._gain(0, this.hallConv);
    this.musicIn = this._gain(1, this.musicDry);
    this.roomIn = this._gain(1, this.musicRoomVol);
    this.hallIn = this._gain(1, this.musicHallVol);

    // sfx: dry + sends, scaled by sfx volume
    this.sfxDryVol = this._gain(0, this.mix);
    const sfxRoomVol = this._gain(0, this.roomConv);
    const sfxHallVol = this._gain(0, this.hallConv);
    this.sfxSendVols = [sfxRoomVol, sfxHallVol];
    this.sfxDry = this._gain(1, this.sfxDryVol);
    const preset = (room, hall) => {
      const g = this._gain(1, this.sfxDry);
      if (room) g.connect(this._gain(room, sfxRoomVol));
      if (hall) g.connect(this._gain(hall, sfxHallVol));
      return g;
    };
    this.sfxRoom = preset(0.3, 0);
    this.sfxHall = preset(0.08, 0.38);
    this.sfxBig = preset(0, 0.75);
    this.talkIn = preset(0.18, 0);

    this.rideVol = this._gain(0, this.mix);
    this.rideIn = this._gain(1, this.rideVol);
    this.ambVol = this._gain(0, this.mix);
    this.ambIn = this._gain(1, this.ambVol);

    this.music = new MusicPlayer(this, TRACKS);
    this.music.intensity = this.intensity;
    this.ride = new RideSound(this);
    this.ambience = new Ambience(this);
    this.fx = makeSfx(this);

    this._applyLevels(0);
    if (this._wantTrack !== 'off') this.music.play(this._wantTrack, 1.2);
    if (this._wantAmb !== 'off') this.ambience.set(this._wantAmb);
  }

  _tick() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const hidden = typeof document !== 'undefined' && document.hidden;
    const lookahead = hidden ? 1.2 : 0.15; // background tabs tick ~1 Hz
    this.music.tick(lookahead);
    this.ambience.tick(lookahead);
  }

  _setParam(param, v, tc) {
    if (tc <= 0) param.setValueAtTime(v, this.ctx.currentTime);
    else param.setTargetAtTime(v, this.ctx.currentTime, tc);
  }

  _applyLevels(tc = 0.08) {
    if (!this._built) return;
    const m = this.vol.music * (this.ducked ? DUCK : 1) * (this.paused ? 0 : 1);
    for (const g of [this.musicDry, this.musicRoomVol, this.musicHallVol]) this._setParam(g.gain, m, tc);
    const s = this.vol.sfx;
    for (const g of [this.sfxDryVol, ...this.sfxSendVols]) this._setParam(g.gain, s, tc);
    this._setParam(this.rideVol.gain, s * (this.paused ? 0 : 1), tc);
    this._setParam(this.ambVol.gain, s * 0.8 * (this.paused ? 0.3 : 1), tc && tc * 2);
    this._setParam(this.masterVol.gain, this.muted ? 0 : this.vol.master, tc);
  }

  // ------------------------------------------------------------ mixing
  setVolumes({ master, music, sfx } = {}) {
    if (Number.isFinite(master)) this.vol.master = clamp(master);
    if (Number.isFinite(music)) this.vol.music = clamp(music);
    if (Number.isFinite(sfx)) this.vol.sfx = clamp(sfx);
    this._applyLevels(0.08);
  }

  get volumes() { return { ...this.vol }; }

  setMuted(on) {
    this.muted = !!on;
    this._applyLevels(0.05);
  }

  duck(on) {
    if (this.ducked === !!on) return;
    this.ducked = !!on;
    this._applyLevels(0.18);
  }

  setPaused(on) {
    on = !!on;
    if (this.paused === on) return;
    this.paused = on;
    if (!this._built) return;
    this.music.setPaused(on);
    this.ride.setPaused(on);
    this._applyLevels(0.06);
  }

  // ------------------------------------------------------------ music
  get tracks() { return TRACK_LIST.map((t) => ({ id: t.id, title: { ...t.title } })); }

  get currentTrack() { return this._built ? this.music.id : this._wantTrack; }

  playTrack(id) {
    const want = TRACKS[id] ? id : 'off';
    this._wantTrack = want;
    if (!this._built) return;
    this.music.play(want, 1.2);
  }

  setMusicIntensity(x) {
    const v = Math.round(clamp(Number(x) || 0) * 50) / 50;
    if (v === this.intensity) return;
    this.intensity = v;
    if (this._built) this.music.setIntensity(v);
  }

  // ------------------------------------------------------------ ride / ambience
  updateRide(state) {
    if (!this._built || this.paused) return;
    this.ride.update(state || {});
  }

  setAmbience(kind) {
    this._wantAmb = kind || 'off';
    if (this._built) this.ambience.set(this._wantAmb);
  }

  // ------------------------------------------------------------ one-shots
  sfx(name, opts = {}) {
    if (!this.ready) return;
    const fn = this.fx[name];
    if (!fn) {
      if (!this._warned.has(name)) {
        this._warned.add(name);
        console.warn(`[audio] unknown sfx "${name}"`);
      }
      return;
    }
    const now = this.ctx.currentTime;
    const gap = MIN_GAP[name];
    if (gap && now - (this._last[name] ?? -1) < gap) return;
    this._last[name] = now;
    const jit = JITTER[name];
    if (jit) this.kit.pitch = 1 + (Math.random() * 2 - 1) * jit;
    try {
      fn(now + 0.005, opts && typeof opts === 'object' ? opts : {});
    } catch (e) {
      // never let a sound break the game loop; report once per effect
      if (!this._warned.has('err:' + name)) {
        this._warned.add('err:' + name);
        console.error(`[audio] sfx "${name}" failed`, e);
      }
    } finally {
      this.kit.pitch = 1; // music and other effects never inherit the jitter
    }
  }

  static get sfxNames() { return SFX_NAMES.slice(); }

  npcTalk(text, { voice = 1 } = {}) {
    if (!this.ready) return 0;
    const t = this.ctx.currentTime;
    if (this._talk) {
      const g = this._talk.out.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(0, t + 0.04);
    }
    this._talk = babble(this, this.talkIn, text, voice);
    return this._talk.duration;
  }

  /** Debug info: active voices, current track, context state. */
  get stats() {
    return {
      state: this.ctx ? this.ctx.state : 'none',
      voices: this._built ? this.kit.voices : 0,
      track: this.currentTrack,
      intensity: this.intensity,
      fading: this._built ? this.music.fading.length : 0,
    };
  }

  destroy() {
    if (this._timer) clearInterval(this._timer);
    this._timer = null;
    if (this._onVis) document.removeEventListener('visibilitychange', this._onVis);
    if (this.ctx && !this.offline && this.ctx.close) this.ctx.close().catch(() => {});
  }

  // ------------------------------------------------------------ testing
  /** Render a track offline; returns { peak, rms, nan }. */
  static async renderOffline(trackId, seconds = 8, { intensity = 0.5, sampleRate = 44100, raw = false, sfx = null } = {}) {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const len = Math.ceil(seconds * sampleRate);
    const ctx = new OAC(2, len, sampleRate);
    const eng = new AudioEngine({ context: ctx });
    eng.setMusicIntensity(intensity);
    await eng.unlock();
    if (raw) {
      // debug: measure the signal before the soft limiter
      eng.limitIn.disconnect();
      eng.comp.disconnect();
      eng.comp.connect(eng.masterVol);
    }
    eng.playTrack(trackId);
    if (eng.music.current) eng.music.current.scheduleUntil(seconds + 0.5);
    if (sfx) eng.fx[sfx.name](sfx.at ?? 0.3, sfx.opts || {}); // debug: fire a one-shot after the compressor settles
    const buf = await ctx.startRendering();
    let peak = 0, sum = 0, nan = false;
    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < d.length; i++) {
        const v = d[i];
        if (v !== v) { nan = true; continue; }
        const a = Math.abs(v);
        if (a > peak) peak = a;
        sum += v * v;
      }
    }
    const rms = Math.sqrt(sum / (buf.length * buf.numberOfChannels));
    return { peak, rms, nan };
  }
}

export default AudioEngine;
