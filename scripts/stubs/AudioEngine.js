// TEMP silent stub
export class AudioEngine {
  constructor() { this._t = 'jingle'; }
  async unlock() { this._r = true; }
  get ready() { return !!this._r; }
  setVolumes() {} setMuted() {}
  get tracks() { return ['jingle', 'shchedryk', 'dombra', 'tau', 'calm', 'off'].map((id) => ({ id, title: { ru: id, kk: id, en: id } })); }
  playTrack(id) { this._t = id; } get currentTrack() { return this._t; }
  setMusicIntensity() {} duck() {} setPaused() {} updateRide() {} sfx() {} npcTalk() {} setAmbience() {}
}
