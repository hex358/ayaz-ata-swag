// Recorded-file bank: fetch + decodeAudioData on demand, one decode per file,
// failures fall back to the synth (a warning once, never an error).
import { MUSIC, DOMBRA, SFX, LOOPS } from './assets.js';

const baseUrl = () => (typeof document !== 'undefined' ? document.baseURI : '/');

export class SampleBank {
  constructor(ctx) {
    this.ctx = ctx;
    this.bufs = new Map();
    this.jobs = new Map();
    this.failed = new Set();
    this._dombra = null; // sorted [{ midi, buf }]
  }

  url(file) { return new URL('audio/' + file, baseUrl()).href; }

  get(file) { return (file && this.bufs.get(file)) || null; }

  /** Resolves to an AudioBuffer, or null if the file is missing or broken. */
  load(file) {
    if (!file) return Promise.resolve(null);
    if (this.bufs.has(file)) return Promise.resolve(this.bufs.get(file));
    if (this.failed.has(file)) return Promise.resolve(null);
    if (this.jobs.has(file)) return this.jobs.get(file);
    const job = fetch(this.url(file))
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
      .then((ab) => this.ctx.decodeAudioData(ab))
      .then((buf) => { this.bufs.set(file, buf); this._dombra = null; return buf; })
      .catch((e) => {
        this.failed.add(file);
        console.warn(`[audio] ${file} not loaded, the synth plays instead (${e && e.message})`);
        return null;
      })
      .finally(() => this.jobs.delete(file));
    this.jobs.set(file, job);
    return job;
  }

  /** Decoded music is large (~10 MB a minute): drop it when the track is gone. */
  release(file) { this.bufs.delete(file); }

  /** Small files: effects, dombra notes and loops. Music loads per track. */
  preloadSmall() {
    const files = [];
    for (const f of Object.values(DOMBRA.notes)) if (f) files.push(f);
    for (const s of Object.values(SFX)) for (const f of s.files || []) if (f) files.push(f);
    for (const f of Object.values(LOOPS)) if (f) files.push(f);
    return Promise.all(files.map((f) => this.load(f)));
  }

  musicFile(id) { const m = MUSIC[id]; return m && m.file ? m.file : null; }

  /** A decoded variant of a recorded effect, or null. */
  sfx(name, r = Math.random) {
    const s = SFX[name];
    if (!s || !s.files || !s.files.length) return null;
    const ready = s.files.map((f) => this.get(f)).filter(Boolean);
    if (!ready.length) return null;
    return { buf: ready[Math.floor(r() * ready.length) % ready.length], def: s };
  }

  loop(name) { return this.get(LOOPS[name]); }

  /** Nearest sampled dombra note -> { buf, rate }, or null when none is loaded. */
  dombra(midi) {
    if (!this._dombra) {
      this._dombra = Object.entries(DOMBRA.notes)
        .map(([m, f]) => ({ midi: +m, buf: this.get(f) }))
        .filter((x) => x.buf)
        .sort((a, b) => a.midi - b.midi);
    }
    const list = this._dombra;
    if (!list.length) return null;
    let best = list[0];
    for (const x of list) if (Math.abs(x.midi - midi) < Math.abs(best.midi - midi)) best = x;
    return { buf: best.buf, rate: Math.pow(2, (midi - best.midi) / 12) };
  }
}
