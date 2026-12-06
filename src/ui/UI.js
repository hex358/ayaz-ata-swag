// DOM overlay. Little of it, and only what the world can't say itself.
import { t, getLang, langs } from './i18n.js';

const ICON = {
  gift: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11h16v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-9Z" fill="currentColor" opacity=".9"/><path d="M3 8h18v3H3z" fill="currentColor"/><path d="M11 8h2v13h-2z" fill="var(--ribbon)"/><path d="M12 8c-2.5 0-4.5-1-4.5-2.6C7.5 4 9.6 3.4 12 7c2.4-3.6 4.5-3 4.5-1.6C16.5 7 14.5 8 12 8Z" fill="none" stroke="var(--ribbon)" stroke-width="1.6"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.2" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1.2" fill="currentColor"/></svg>',
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  note: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V6l10-2v12" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="2.5" fill="currentColor"/><circle cx="16.5" cy="16" r="2.5" fill="currentColor"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z" fill="currentColor"/></svg>',
  clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3.5 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  paw: '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="16" rx="4.6" ry="3.8" fill="currentColor"/><circle cx="6.5" cy="10.5" r="2" fill="currentColor"/><circle cx="10" cy="7" r="2" fill="currentColor"/><circle cx="14" cy="7" r="2" fill="currentColor"/><circle cx="17.5" cy="10.5" r="2" fill="currentColor"/></svg>',
  carrot: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19 15 9l2 2L7 21c-1 .7-2.6-.6-2-2Z" fill="currentColor"/><path d="M15 9c0-2 1-4 3-5M16 10c2 0 4-1 5-3M15.5 9.5l3-3" stroke="#3f8f5a" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  // side quests
  golden: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="14" r="7" fill="currentColor"/><path d="M12 7c0-2 1.2-3.4 3.2-3.9M12 7c-1.5-1.7-3.7-1.8-5.2-.8C8 7.9 10 8.3 12 7Z" stroke="currentColor" fill="none" stroke-width="1.6" stroke-linecap="round"/></svg>',
  coal: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16 7 8l6-3 6 4 1 7-5 4H8Z" fill="currentColor"/><path d="M9 11l3 2 3-3" stroke="var(--night)" stroke-width="1.4" fill="none" opacity=".6"/></svg>',
  stones: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 21 6.5 10 12 3l5.5 7L15 21Z" fill="currentColor"/><path d="M12 7v10" stroke="var(--night)" stroke-width="1.4" opacity=".45"/></svg>',
  lanterns: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 2h4v2h-4z" fill="currentColor"/><path d="M7 6h10l-1.5 12h-7Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 9c1.6 1.8 1.6 3.6 0 5-1.6-1.4-1.6-3.2 0-5Z" fill="currentColor"/><path d="M8 21h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  race: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M5 4h14v9H5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 4h3.5v3H5zm7 0h3.5v3H12zM8.5 7H12v3H8.5zm7 0H19v3h-3.5zM5 10h3.5v3H5zm7 0h3.5v3H12z" fill="currentColor"/></svg>',
  slalom: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21V5M15 21V9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M6 5l7 3-7 3zM15 9l6 2.5-6 2.5z" fill="currentColor"/></svg>',
  photo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.5" fill="currentColor"/></svg>',
  kids: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 17c0-5 3-9 7-9s7 4 7 9Z" fill="currentColor"/><circle cx="12" cy="5.5" r="2.5" fill="currentColor"/><path d="M4 17h16v3H4z" fill="currentColor" opacity=".7"/></svg>',
  tea: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11h13v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5Z" fill="currentColor"/><path d="M17 12h1.5a2.5 2.5 0 0 1 0 5H16" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 8.5c-1-1.3 1-2.2 0-3.6M12 8.5c-1-1.3 1-2.2 0-3.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  medal: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 2h3l1.4 7M16 2h-3l-1.4 7" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="12" cy="15" r="6.5" fill="currentColor"/><path d="m12 11.5 1.1 2.2 2.4.3-1.8 1.6.5 2.4-2.2-1.2-2.2 1.2.5-2.4-1.8-1.6 2.4-.3Z" fill="var(--night)" opacity=".55"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  cross: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
};

const LANG_LABEL = { kk: 'ҚАЗ', ru: 'РУС', en: 'ENG' };
const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fmt = (n) => Math.round(n).toLocaleString('ru-RU').replace(/,/g, ' ');

export class UI {
  constructor(root, h) {
    this.root = root;
    this.h = h;
    root.innerHTML = `
      <div id="fade"></div>
      <section id="title" class="screen" aria-label="title">
        <div class="title-top">
          <p class="kicker" data-t="subtitle"></p>
          <h1><span data-t="title"></span></h1>
        </div>
        <div class="maps" role="radiogroup"></div>
        <div class="modes" role="radiogroup"></div>
        <button class="btn primary big" id="play"><span data-t="play"></span></button>
        <div class="title-row">
          <div class="pill music ui-hit">
            <button class="icon" id="mprev" aria-label="prev">${ICON.prev}</button>
            <span class="pill-label">${ICON.note}<span id="mtitle"></span></span>
            <button class="icon" id="mnext" aria-label="next">${ICON.next}</button>
          </div>
          <div class="pill seg ui-hit" id="langs"></div>
          <button class="pill ui-hit" id="pixels"></button>
          <button class="pill ui-hit" id="tod" hidden></button>
          <button class="pill ui-hit" id="recbtn"><span data-t="records"></span></button>
        </div>
        <p class="hint" id="controls"></p>
        <div class="records card ui-hit" id="records" hidden></div>
      </section>

      <section id="hud" class="hud" hidden>
        <div class="hud-tl"><div class="clock" id="clock"></div><div class="radio" id="radio" hidden><i class="ava"></i><div><b data-t="akshakar"></b><span id="radiotext"></span></div></div></div>
        <div class="hud-tc"><div class="score" id="score">0</div></div>
        <div class="hud-tr"><div class="gifts" id="gifts"></div><div class="quest" id="quest"></div><button class="icon pausebtn ui-hit" id="pausebtn" aria-label="pause">${ICON.pause}</button></div>
        <div class="trick" id="trick"><div class="trick-names" id="tnames"></div><div class="trick-pts" id="tpts"></div><div class="trick-bar"><i id="tbar"></i></div></div>
        <div class="toasts" id="toasts"></div>
        <div class="tip" id="tip"></div>
        <div class="qchips" id="qchips"></div>
        <button class="photobtn ui-hit" id="photobtn" hidden aria-label="photo">${ICON.photo}<b>F</b></button>
        <div class="polas" id="polas"></div>
        <div class="medal" id="medal" hidden><i></i><span></span></div>
        <div class="flash" id="flash"></div>
        <div class="touchhint" id="touchhint" hidden><span>◀</span><span>▲</span><span>▶</span></div>
      </section>

      <section id="dialogue" class="dialogue" hidden>
        <div class="dlg card"><b id="dname"></b><p id="dtext"></p><small id="dskip"></small></div>
      </section>

      <section id="pause" class="screen dim" hidden>
        <div class="card stack">
          <h2 data-t="pause"></h2>
          <button class="btn primary" id="resume"><span data-t="resume"></span></button>
          <button class="btn" id="restart"><span data-t="restart"></span></button>
          <button class="btn" id="endrun" hidden><span data-t="finish_run"></span></button>
          <div class="pill music ui-hit">
            <button class="icon" id="pmprev" aria-label="prev">${ICON.prev}</button>
            <span class="pill-label">${ICON.note}<span id="pmtitle"></span></span>
            <button class="icon" id="pmnext" aria-label="next">${ICON.next}</button>
          </div>
          <label class="vol ui-hit"><span data-t="vol_music"></span><input type="range" id="volMusic" min="0" max="100" step="5"></label>
          <label class="vol ui-hit"><span data-t="vol_sfx"></span><input type="range" id="volSfx" min="0" max="100" step="5"></label>
          <button class="btn ghost" id="tomenu"><span data-t="menu"></span></button>
        </div>
      </section>

      <section id="result" class="screen dim" hidden>
        <div class="card result">
          <div class="stars" id="stars"></div>
          <h2 id="rtitle"></h2>
          <p id="rsub" class="sub"></p>
          <dl id="rstats"></dl>
          <div class="rq" id="rq" hidden><h3 data-t="quests"></h3><ul id="rqlist"></ul><div class="rpolas" id="rpolas"></div></div>
          <p id="rrecord" class="record" hidden></p>
          <div class="row">
            <button class="btn primary" id="again"><span data-t="again"></span></button>
            <button class="btn ghost" id="rmenu"><span data-t="menu"></span></button>
          </div>
        </div>
      </section>
    `;
    this.$ = (id) => root.querySelector('#' + id);
    this.mode = 'story';
    this._bind();
    this.applyLang();
  }

  _bind() {
    const h = this.h;
    const click = (id, f) => this.$(id).addEventListener('click', (e) => { e.stopPropagation(); e.currentTarget.blur(); h.click?.(); f(); });
    click('play', () => h.onPlay(this.mode));
    click('mprev', () => h.onMusic(-1)); click('mnext', () => h.onMusic(1));
    click('pmprev', () => h.onMusic(-1)); click('pmnext', () => h.onMusic(1));
    click('pixels', () => h.onPixels());
    click('tod', () => h.onTod?.());
    click('recbtn', () => { const r = this.$('records'); r.hidden = !r.hidden; });
    click('resume', () => h.onResume());
    click('restart', () => h.onRestart());
    click('endrun', () => h.onFinishRun());
    click('tomenu', () => h.onMenu());
    click('again', () => h.onRestart());
    click('rmenu', () => h.onMenu());
    click('pausebtn', () => h.onPause());
    click('photobtn', () => h.onPhoto?.());
    for (const id of ['volMusic', 'volSfx']) this.$(id).addEventListener('input', () => h.onVolume?.(+this.$('volMusic').value / 100, +this.$('volSfx').value / 100));
    for (const b of this.root.querySelectorAll('button')) b.addEventListener('pointerenter', () => h.hover?.());
  }

  applyLang() {
    for (const el of this.root.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
    const L = this.$('langs');
    L.innerHTML = langs().map((l) => `<button class="${l === getLang() ? 'on' : ''}" data-l="${l}" aria-pressed="${l === getLang()}">${LANG_LABEL[l]}</button>`).join('');
    for (const b of L.querySelectorAll('button')) b.addEventListener('click', (e) => { e.stopPropagation(); this.h.click?.(); this.h.onLang(b.dataset.l); });
    this._modes();
    this._maps();
    this.$('controls').textContent = t(this.touch ? 'controls_touch' : 'controls_kb');
    this.setPixels(this.pixels);
    this.setTod(this.tod || localStorage.getItem('aa_tod') || 'evening');
    if (this.trackTitle) this.setTrack(this.trackTitle);
    if (this.recordsData) this.setRecords(this.recordsData);
  }

  _maps() {
    const box = this.$('title').querySelector('.maps');
    const ids = ['shymbulak', 'burabay', 'karaganda'];
    this.map = this.map || 'shymbulak';
    box.innerHTML = `<div class="seg pill ui-hit">${ids.map((m) => `<button class="${m === this.map ? 'on' : ''}" role="radio" aria-checked="${m === this.map}" data-map="${m}">${t('map_' + m)}</button>`).join('')}</div><span class="map-d">${t('map_' + this.map + '_d')}</span>`;
    for (const b of box.querySelectorAll('button')) b.addEventListener('click', (e) => {
      e.stopPropagation(); e.currentTarget.blur(); this.h.click?.();
      this.map = b.dataset.map; this._maps(); this.h.onMap?.(this.map);
    });
  }

  _modes() {
    const M = this.$('title').querySelector('.modes');
    const modes = ['story', 'three', 'free'];
    M.innerHTML = modes.map((m) => `
      <button class="mode ${m === this.mode ? 'on' : ''}" role="radio" aria-checked="${m === this.mode}" data-m="${m}">
        <b>${t('mode_' + m)}</b><span>${t('mode_' + m + '_d')}</span>
      </button>`).join('');
    for (const b of M.querySelectorAll('.mode')) b.addEventListener('click', (e) => {
      e.stopPropagation(); this.h.click?.();
      this.mode = b.dataset.m; this._modes(); this.h.onMode?.(this.mode); this.setTod(this.tod || 'evening');
    });
  }

  setTod(v) { this.tod = v; const b = this.$('tod'); b.textContent = `${t('tod')}: ${t('tod_' + v)}`; b.hidden = this.mode !== 'free'; }
  setTouch(v) { this.touch = v; this.$('controls').textContent = t(v ? 'controls_touch' : 'controls_kb'); }
  setPixels(mode) { this.pixels = mode; this.$('pixels').textContent = `${t('pixels')}: ${t(mode === 'pixel' ? 'px_pixel' : 'px_fine')}`; }
  setTrack(title) {
    this.trackTitle = title;
    const s = typeof title === 'object' ? (title[getLang()] || title.ru) : title;
    this.$('mtitle').textContent = s; this.$('pmtitle').textContent = s;
  }
  setRecords(data) {
    this.recordsData = data;
    const el = this.$('records');
    const rows = ['story', 'three', 'free'].map((m) => {
      const list = (data[m] || []).slice(0, 3);
      const items = list.length ? list.map((r, i) => `<li><i>${i + 1}</i><span>${fmt(r.score)}</span><em>${r.date || ''}</em></li>`).join('') : `<li class="empty">${t('no_records')}</li>`;
      return `<div><b>${t('mode_' + m)}</b><ol>${items}</ol></div>`;
    }).join('');
    el.innerHTML = rows;
  }

  show(id, on = true) { this.$(id).hidden = !on; }
  showTitle(on = true) { this.show('title', on); if (on) this.$('records').hidden = true; }

  // ---------------------------------------------------------------- HUD
  showHUD(mode) {
    this.show('hud', true);
    this.hudMode = mode;
    this.$('clock').classList.toggle('hidden', mode === 'free');
    this.$('gifts').classList.toggle('hidden', mode !== 'story');
    this.$('endrun').hidden = mode !== 'free';
    this.$('trick').className = 'trick';
    this.$('toasts').innerHTML = '';
    this.$('tip').classList.remove('show');
    this.$('quest').innerHTML = '';
    this.$('radio').hidden = true;
    this._rq = []; clearTimeout(this._rqT);
    this.$('qchips').innerHTML = ''; this.$('polas').innerHTML = ''; this.$('photobtn').hidden = true; this.$('medal').hidden = true;
    if (this.touch) { const th = this.$('touchhint'); th.hidden = false; clearTimeout(this._th); this._th = setTimeout(() => (th.hidden = true), 6000); }
  }

  setClock(text, urgent = false) {
    const c = this.$('clock');
    if (c._t !== text) { c.innerHTML = ICON.clock + '<span>' + text + '</span>'; c._t = text; }
    c.classList.toggle('urgent', urgent);
  }
  setScore(n) {
    const s = this.$('score');
    const v = fmt(n);
    if (s.textContent !== v) { s.textContent = v; s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump'); }
  }
  setGifts(done, total) {
    const g = this.$('gifts');
    const key = done + '/' + total;
    if (g._k === key) return;
    g._k = key;
    g.innerHTML = Array.from({ length: total }, (_, i) => `<i class="g ${i < done ? 'on' : ''}">${ICON.gift}</i>`).join('');
  }
  setQuest(items) {
    this.$('quest').innerHTML = items.map((k) => `<i class="q">${ICON[k] || ''}</i>`).join('');
  }

  trickLive(label) {
    const tr = this.$('trick');
    if (!label) { if (tr.classList.contains('live')) tr.classList.remove('live'); return; }
    tr.className = 'trick live show';
    this.$('tnames').textContent = label;
    this.$('tpts').textContent = '';
  }
  trickChain(label, base, mult, clean) {
    const tr = this.$('trick');
    tr.className = 'trick show';
    void tr.offsetWidth;
    tr.classList.add('pop');
    this.$('tnames').textContent = label;
    this.$('tpts').innerHTML = `${fmt(base)} <em>×${mult}</em>${clean ? ` <span class="clean">${t('clean')}</span>` : ''}`;
    const bar = this.$('tbar');
    bar.style.transition = 'none'; bar.style.transform = 'scaleX(1)';
    void bar.offsetWidth;
    bar.style.transition = 'transform 2.6s linear'; bar.style.transform = 'scaleX(0)';
  }
  trickBank(total) {
    const tr = this.$('trick');
    this.$('tpts').innerHTML = `<strong>+${fmt(total)}</strong>`;
    tr.className = 'trick show bank';
    clearTimeout(this._tb);
    this._tb = setTimeout(() => (tr.className = 'trick'), 900);
  }
  trickFail() {
    const tr = this.$('trick');
    this.$('tpts').innerHTML = `<span class="lost">${t('combo_lost')}</span>`;
    tr.className = 'trick show fail';
    clearTimeout(this._tb);
    this._tb = setTimeout(() => (tr.className = 'trick'), 900);
  }

  toast(text, kind = '') {
    const box = this.$('toasts');
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.textContent = text;
    box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => el.classList.add('out'), 1100);
    setTimeout(() => el.remove(), 1500);
  }

  tip(text, ms = 5200) {
    const el = this.$('tip');
    el.textContent = text;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(this._tip);
    this._tip = setTimeout(() => el.classList.remove('show'), ms);
  }

  /** Akshakar on the radio, or a character (who = { name, ava }); a line shown < 2.4 s ago is let finish first */
  radio(text, ms = 4200, who = null) {
    const r = this.$('radio');
    const now = performance.now();
    if (!r.hidden && now - (this._rShown || 0) < 2400) {
      (this._rq || (this._rq = [])).push([text, ms, who]);
      if (this._rq.length > 2) this._rq.shift();
      clearTimeout(this._rqT);
      this._rqT = setTimeout(() => this._radioNext(), 2400 - (now - this._rShown));
      return;
    }
    this._rShown = now;
    r.querySelector('b').textContent = who ? who.name : t('akshakar');
    r.querySelector('.ava').className = 'ava' + (who && who.ava ? ' ' + who.ava : '');
    this.$('radiotext').textContent = text;
    r.hidden = false;
    r.classList.remove('in'); void r.offsetWidth; r.classList.add('in');
    clearTimeout(this._rt);
    this._rt = setTimeout(() => { r.hidden = true; this._radioNext(); }, ms);
  }
  _radioNext() { const n = this._rq && this._rq.shift(); if (n) { this._rShown = 0; this.$('radio').hidden = true; this.radio(...n); } }

  // ---------------------------------------------------------------- side quests
  /** small chips under the gifts: the hunt and the one running errand */
  questChips(list) {
    this.$('qchips').innerHTML = list.map((c) => `<div class="qchip ${c.st}${c.urgent ? ' urgent' : ''}"><i>${ICON[c.icon] || ''}</i><span>${esc(c.text)}</span>${c.st === 'done' ? `<em>${ICON.check}</em>` : c.st === 'failed' ? `<em>${ICON.cross}</em>` : ''}</div>`).join('');
  }
  photoZone(on) { const b = this.$('photobtn'); b.hidden = !on; b.querySelector('b').hidden = !!this.touch; }
  flash() { const f = this.$('flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
  polaroid(src, cap) {
    const box = this.$('polas');
    const el = document.createElement('figure');
    el.className = 'pola';
    el.innerHTML = '<img alt=""><figcaption></figcaption>';
    el.querySelector('img').src = src; el.querySelector('img').alt = cap;
    el.querySelector('figcaption').textContent = cap;
    box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => el.classList.add('out'), 3800);
    setTimeout(() => el.remove(), 4300);
  }
  medal(kind, text) {
    const m = this.$('medal');
    m.className = 'medal ' + kind;
    m.querySelector('i').innerHTML = ICON.medal;
    m.querySelector('span').textContent = text;
    m.hidden = false;
    clearTimeout(this._md);
    this._md = setTimeout(() => (m.hidden = true), 2800);
  }

  // ---------------------------------------------------------------- dialogue
  dialogue(name, text) {
    this.show('dialogue', true);
    this.$('dname').textContent = name;
    this.$('dskip').textContent = t('skip');
    const p = this.$('dtext');
    p.textContent = '';
    clearInterval(this._dt);
    let i = 0;
    this._dfull = text;
    this._dt = setInterval(() => { i += 2; p.textContent = text.slice(0, i); if (i >= text.length) clearInterval(this._dt); }, 28);
  }
  dialogueComplete() { clearInterval(this._dt); this.$('dtext').textContent = this._dfull || ''; }
  hideDialogue() { clearInterval(this._dt); this.show('dialogue', false); }

  // ---------------------------------------------------------------- pause / result
  setVolumes(music, sfx) { this.$('volMusic').value = Math.round(music * 100); this.$('volSfx').value = Math.round(sfx * 100); }

  showPause(on) { this.show('pause', on); if (on) this.$('resume').focus({ preventScroll: true }); }

  showResult(r) {
    this.show('result', true);
    this.$('rtitle').textContent = r.title;
    this.$('rsub').textContent = r.sub || '';
    this.$('rsub').hidden = !r.sub;
    this.$('stars').innerHTML = r.stars == null ? '' : [0, 1, 2].map((i) => `<i class="${i < r.stars ? 'on' : ''}" style="--d:${i * 120}ms">${ICON.star}</i>`).join('');
    this.$('rstats').innerHTML = r.stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    // side quests: what was done, what was missed, and the polaroids
    const Q = r.quests || [], ph = r.photos || [];
    this.$('rq').hidden = !Q.length;
    this.$('result').querySelector('.result').classList.toggle('wide', Q.length > 0);
    this.$('rqlist').innerHTML = Q.map((q) => `<li class="${q.ok ? 'ok' : 'no'}"><i>${ICON[q.icon] || ''}</i><div><b>${esc(q.name)}</b><span>${esc(q.line)}</span></div><em>${q.ok ? ICON.check : ICON.cross}</em></li>`).join('');
    this.$('rpolas').innerHTML = ph.map((p, i) => `<figure class="pola still" style="--r:${[-4, 3, -2][i % 3]}deg"><img alt="${esc(p.cap)}" src="${p.src}"><figcaption>${esc(p.cap)}</figcaption></figure>`).join('');
    this.$('rpolas').hidden = !ph.length;
    const rec = this.$('rrecord');
    rec.hidden = !r.record; rec.textContent = t('new_record');
    setTimeout(() => this.$('again').focus({ preventScroll: true }), 50);
  }

  fade(to, ms = 350) {
    const f = this.$('fade');
    f.style.transitionDuration = ms + 'ms';
    f.classList.toggle('on', to > 0.5);
    return new Promise((res) => setTimeout(res, ms));
  }
}
