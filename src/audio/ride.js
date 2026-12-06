// Continuous ride layer driven by updateRide() every frame.
// A handful of always-running noise loops whose gains/filters follow the
// player's state through setTargetAtTime ramps (no clicks, silent at speed 0).
// The sources are recorded loops when assets.js LOOPS ships them (ski on snow,
// wind), else generated noise; the filters and speed curves stay the same.
import { clamp, smoothstep } from './core.js';

export class RideSound {
  constructor(eng) {
    this.eng = eng;
    this.started = false;
    this.cache = new Map();
    this.paused = false;
  }

  _loop(buf, offset) {
    const s = this.eng.ctx.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    s.start(0, offset % buf.duration);
    return s;
  }

  _filter(type, f, q) {
    const b = this.eng.ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    return b;
  }

  _gain(v = 0) {
    const g = this.eng.ctx.createGain();
    g.gain.value = v;
    return g;
  }

  _start() {
    if (this.started) return;
    this.started = true;
    const { ctx, kit, samples } = this.eng;
    const ski = samples.loop('ski') || kit.white;
    const windBuf = samples.loop('wind') || kit.pink;
    this.out = this._gain(1);
    this.out.connect(this.eng.rideIn);

    // ski hiss: band-passed white noise, brighter with speed
    this.hissF = this._filter('bandpass', 1500, 0.7);
    this.hissShelf = this._filter('highshelf', 5000, 0.7);
    this.hissShelf.gain.value = -6;
    this.hissG = this._gain();
    this._loop(ski, 0.0).connect(this.hissF).connect(this.hissShelf).connect(this.hissG).connect(this.out);

    // carve scrape: narrower band, grainy amplitude modulation, panned to the edge side
    this.carveF = this._filter('bandpass', 2800, 2.2);
    this.carveAM = this._gain(0.55);
    this.carveG = this._gain();
    this.carvePan = ctx.createStereoPanner();
    this._loop(ski, 0.7).connect(this.carveF).connect(this.carveAM).connect(this.carveG).connect(this.carvePan).connect(this.out);
    const grain = this._loop(kit.brown, 1.3);
    const grainF = this._filter('lowpass', 38, 0.5);
    const grainDepth = this._gain(0.9);
    grain.connect(grainF).connect(grainDepth).connect(this.carveAM.gain);

    // powder whoosh: soft low-passed pink noise
    this.powderF = this._filter('lowpass', 700, 0.5);
    this.powderG = this._gain();
    this._loop(kit.pink, 0.4).connect(this.powderF).connect(this.powderG).connect(this.out);

    // wind: two band-passed pink layers panned L/R with slow independent sweeps
    this.windG = this._gain();
    this.windG.connect(this.out);
    this.windF = [];
    [-0.55, 0.55].forEach((p, i) => {
      const f = this._filter('bandpass', 500, 0.6);
      const pan = ctx.createStereoPanner();
      pan.pan.value = p;
      this._loop(windBuf, 1.1 + i * 0.9).connect(f).connect(pan).connect(this.windG);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.13 + i * 0.07;
      const depth = this._gain(140);
      lfo.connect(depth).connect(f.frequency);
      lfo.start();
      this.windF.push(f);
    });

    // whistle: narrow resonant band that wobbles, loud in the air
    this.whistleF = this._filter('bandpass', 1100, 16);
    this.whistleG = this._gain();
    this._loop(kit.white, 0.25).connect(this.whistleF).connect(this.whistleG).connect(this.out);
    const wl = ctx.createOscillator();
    wl.frequency.value = 0.31;
    const wd = this._gain(120);
    wl.connect(wd).connect(this.whistleF.detune);
    wl.start();
  }

  _set(param, key, value, tc = 0.07, eps = 0.002) {
    const prev = this.cache.get(key);
    if (prev !== undefined && Math.abs(prev - value) <= eps * Math.max(1, Math.abs(prev))) return;
    this.cache.set(key, value);
    param.setTargetAtTime(value, this.eng.ctx.currentTime, tc);
  }

  update({ speed = 0, carve = 0, airborne = false, powder = false, tuck = false, onGround = true } = {}) {
    if (!this.eng.ready) return;
    if (!this.started) {
      if (!(speed > 0.001)) return;
      this._start();
    }
    const s = clamp(Number(speed) || 0);
    const c = clamp(Number(carve) || 0, -1, 1);
    const ground = onGround && !airborne ? 1 : 0;
    const tk = tuck ? 1 : 0;

    this._set(this.hissG.gain, 'hiss', ground * Math.pow(s, 1.2) * 0.2, ground ? 0.06 : 0.03);
    this._set(this.hissF.frequency, 'hissF', 900 + 3600 * s, 0.1, 0.01);

    const carveAmt = ground * Math.pow(Math.abs(c), 1.3) * smoothstep(0.04, 0.45, s);
    this._set(this.carveG.gain, 'carve', carveAmt * 0.34, 0.05);
    this._set(this.carveF.frequency, 'carveF', 2000 + 2400 * s + 600 * Math.abs(c), 0.1, 0.01);
    this._set(this.carvePan.pan, 'carvePan', c * 0.45, 0.1, 0.01);

    this._set(this.powderG.gain, 'powder', (powder ? 1 : 0) * ground * s * 0.3, 0.12);
    this._set(this.powderF.frequency, 'powderF', 500 + 900 * s, 0.15, 0.01);

    const air = airborne ? 1 : 0;
    this._set(this.windG.gain, 'wind', Math.pow(s, 1.5) * 0.16 * (1 + 0.35 * tk) * (1 + 0.6 * air), 0.15);
    for (let i = 0; i < 2; i++) this._set(this.windF[i].frequency, `windF${i}`, 380 + 850 * s + i * 160, 0.2, 0.01);
    this._set(this.whistleG.gain, 'whistle', s * s * (0.012 + 0.075 * air) * (1 + 0.5 * tk), air ? 0.12 : 0.2);
    this._set(this.whistleF.frequency, 'whistleF', 850 + 950 * s + 250 * air, 0.25, 0.01);
  }

  setPaused(on) {
    this.paused = on;
    if (!this.started) return;
    this.out.gain.setTargetAtTime(on ? 0 : 1, this.eng.ctx.currentTime, 0.05);
  }
}
