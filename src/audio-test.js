// Audio sandbox: drives every public AudioEngine call from buttons/sliders.
import { AudioEngine } from './audio/AudioEngine.js';

const audio = new AudioEngine();
window.AudioEngine = AudioEngine;
window.audio = audio;

const $ = (id) => document.getElementById(id);
const status = $('status');
const ride = { speed: 0, carve: 0, airborne: false, powder: false, tuck: false };
let demo = false;

function button(parent, label, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.addEventListener('click', () => onClick(b));
  b.addEventListener('mouseenter', () => audio.sfx('uiHover'));
  parent.appendChild(b);
  return b;
}

function toggle(id, onChange) {
  const b = $(id);
  b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', () => {
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', String(on));
    b.classList.toggle('on', on);
    onChange(on);
  });
}

function slider(id, onInput) {
  const el = $(id);
  const out = $(`${id}Val`);
  const update = () => {
    const v = Number(el.value);
    if (out) out.textContent = v.toFixed(2);
    onInput(v);
  };
  el.addEventListener('input', update);
  return update;
}

// ---------------------------------------------------------------- music
const trackButtons = new Map();
function markTrack() {
  for (const [id, b] of trackButtons) b.classList.toggle('on', id === audio.currentTrack);
}
for (const t of audio.tracks) {
  const b = button($('tracks'), `${t.title.ru} · ${t.title.kk} · ${t.title.en}`, () => { audio.playTrack(t.id); markTrack(); });
  trackButtons.set(t.id, b);
}
slider('intensity', (v) => audio.setMusicIntensity(v));
slider('master', (v) => audio.setVolumes({ master: v }));
slider('music', (v) => audio.setVolumes({ music: v }));
slider('sfxVol', (v) => audio.setVolumes({ sfx: v }));
toggle('duck', (on) => audio.duck(on));
toggle('pause', (on) => audio.setPaused(on));
toggle('mute', (on) => audio.setMuted(on));

// ---------------------------------------------------------------- ride
slider('speed', (v) => { ride.speed = v; });
slider('carve', (v) => { ride.carve = v; });
toggle('airborne', (on) => { ride.airborne = on; audio.sfx(on ? 'jump' : 'land', { hard: 0.4 }); });
toggle('powder', (on) => { ride.powder = on; });
toggle('tuck', (on) => { ride.tuck = on; });
toggle('demo', (on) => { demo = on; });

let demoT = 0, airT = 0, spun = 0;
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (demo) {
    demoT += dt;
    ride.speed = 0.55 + 0.4 * Math.sin(demoT * 0.35);
    ride.carve = Math.sin(demoT * 0.9) * 0.9;
    const cycle = demoT % 5;
    const air = cycle > 4 && cycle < 4.9;
    if (air && !ride.airborne) { audio.sfx('jump'); airT = 0; spun = 0; }
    if (air) {
      airT += dt;
      const steps = Math.floor(airT / 0.2);
      while (spun < steps) { audio.sfx('trickTick', { step: spun }); spun++; }
    }
    if (!air && ride.airborne) { audio.sfx('land', { hard: 0.3 }); audio.sfx('trickLanded', { points: 150 * spun, mult: 1 + (spun >> 1) }); }
    ride.airborne = air;
    audio.setMusicIntensity(ride.speed);
  }
  audio.updateRide({ ...ride, onGround: !ride.airborne });
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- ambience
for (const kind of ['mountain', 'interior', 'finish', 'off']) {
  button($('amb'), kind, () => audio.setAmbience(kind));
}

// ---------------------------------------------------------------- npc talk
const lines = [
  ['Grandpa (0.7)', 0.7, 'Сәлеметсіз бе, Аяз Ата! Сыйлық әкелдіңіз бе?'],
  ['Mama (1.0)', 1.0, 'Как хорошо, что вы пришли! Чаю хотите?'],
  ['Child (1.6)', 1.6, 'Ура! Мандарины! Спасибо, дедушка!'],
];
for (const [label, voice, text] of lines) button($('talk'), label, () => audio.npcTalk(text, { voice }));

// ---------------------------------------------------------------- sfx
let chain = 0, chainAt = 0, tick = 0, mult = 1, arch = 0;
const special = {
  pickup: () => {
    const now = performance.now();
    chain = now - chainAt < 1500 ? chain + 1 : 0;
    chainAt = now;
    return { chain };
  },
  trickTick: () => ({ step: tick++ % 8 }),
  comboUp: () => ({ mult: (mult = (mult % 8) + 1) }),
  firework: () => ({ pan: Math.random() * 2 - 1 }),
  land: () => ({ hard: 0.3 }),
  trickLanded: () => ({ points: 300, mult: 2 }),
  nearMiss: () => ({ pan: Math.random() < 0.5 ? -1 : 1 }),
  archPass: () => ({ level: (arch = (arch % 15) + 1) }),
};
for (const name of AudioEngine.sfxNames) {
  button($('sfx'), name, () => audio.sfx(name, special[name] ? special[name]() : {}));
}
button($('sfx'), 'land (hard)', () => audio.sfx('land', { hard: 1 }));
button($('sfx'), 'trickLanded (huge)', () => audio.sfx('trickLanded', { points: 5000, mult: 6 }));

// ---------------------------------------------------------------- start
$('start').addEventListener('click', async () => {
  const ok = await audio.unlock();
  status.textContent = ok ? 'Audio running' : 'Audio could not start';
  if (!ok) return;
  $('panel').classList.remove('locked');
  $('start').textContent = 'Audio running';
  audio.sfx('uiClick');
  if (audio.currentTrack === 'off') { audio.playTrack('jingle'); markTrack(); }
  audio.setAmbience('mountain');
  requestAnimationFrame(frame);
  setInterval(() => {
    const s = audio.stats;
    status.textContent = `state ${s.state} · track ${s.track} · intensity ${s.intensity.toFixed(2)} · voices ${s.voices}`;
  }, 250);
});
