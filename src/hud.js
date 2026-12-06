import { t } from './i18n.js';
import { fmt, clamp } from './util.js';
import { AVAL } from './config.js';
import { POST } from './post.js';

const $ = (id) => document.getElementById(id);

// DOM is built node by node; no markup strings anywhere.
export function el(tag, cls, text, kids) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  if (kids) e.append(...kids);
  return e;
}
export function icon(id) {
  const NS = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(NS, 'svg');
  const u = document.createElementNS(NS, 'use');
  u.setAttribute('href', '#' + id);
  s.appendChild(u);
  return s;
}

// A list menu in the PS2 manner: up and down pick a row, left and right
// change its value, Enter runs it. Rows are also plain click targets.
export class Menu {
  constructor(root, sfx) {
    this.root = root;
    this.sfx = sfx;
    this.items = [];
    this.sel = 0;
    this.active = false;
    root.addEventListener('click', (e) => {
      const row = e.target.closest('[data-i]');
      if (!row || !this.active) return;
      this.sel = +row.dataset.i;
      const it = this.items[this.sel];
      const arrow = e.target.closest('[data-a]');
      if (arrow) (arrow.dataset.a === 'l' ? it.left : it.right)?.();
      else if (it.value) (it.tap || it.right)?.(); // a tap on a value row changes the value
      else it.enter?.();
      this.sfx('ui');
      this.render();
    });
    addEventListener('keydown', (e) => {
      if (!this.active || !this.items.length) return;
      const it = this.items[this.sel];
      const n = this.items.length;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') this.sel = (this.sel + n - 1) % n;
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') this.sel = (this.sel + 1) % n;
      else if (e.code === 'ArrowLeft' || e.code === 'KeyA') it.left?.();
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') it.right?.();
      else if (e.code === 'Enter' || e.code === 'Space') (it.enter || it.right)?.();
      else return;
      e.preventDefault();
      this.sfx(e.code === 'Enter' || e.code === 'Space' ? 'ui' : 'uiMove');
      this.render();
    });
  }
  // fresh: the rows slide in, one after another, the first time they are drawn
  set(items, sel = 0, fresh = true) {
    this.items = items;
    this.sel = sel;
    this.fresh = fresh;
    this.render();
  }
  render() {
    const rows = this.items.map((it, i) => {
      const cls = 'row' + (i === this.sel ? ' on' : '') + (it.main ? ' main' : '') + (it.cls ? ' ' + it.cls() : '') + (this.fresh ? ' in' : '');
      const row = el('div', cls, null, [el('span', '', it.label())]);
      row.dataset.i = i;
      row.style.setProperty('--i', i);
      if (it.value) {
        const b = el('b', '', it.value());
        if (it.icon?.()) b.append(' ', icon(it.icon()));
        const kids = [b];
        if (it.left) {
          const l = el('i');
          l.dataset.a = 'l';
          const r = el('i');
          r.dataset.a = 'r';
          kids.unshift(l);
          kids.push(r);
        }
        row.append(el('span', 'v', null, kids));
      }
      return row;
    });
    this.fresh = false;
    this.root.replaceChildren(...rows);
    this.onRender?.();
  }
}

export class Hud {
  constructor() {
    this.el = $('hud');
    this.pops = $('h-pops');
    this.last = {};
  }
  set(id, v) {
    if (this.last[id] === v) return;
    this.last[id] = v;
    $(id).textContent = v;
  }
  show(on) {
    this.el.hidden = !on;
  }
  reset(mode) {
    this.last = {};
    this.pops.replaceChildren();
    $('h-swag-l').textContent = t('swag');
    $('h-clock').hidden = mode === 'free';
    $('h-night').hidden = mode !== 'delivery';
    $('h-clock').classList.remove('warn');
    $('h-quests').replaceChildren();
    this.avalanche(99, false, false);
    $('h-giftbox').classList.remove('done');
    $('h-archbox').classList.remove('done', 'bump');
    $('h-combo').classList.remove('on');
    $('h-items').replaceChildren();
    this.hint(null);
    this.swag(0, false);
  }
  setScore(n) {
    this.set('h-score', fmt(n));
  }
  setCookies(n) {
    this.set('h-cookies', String(n));
  }
  setGifts(n, quota) {
    this.set('h-gifts', String(n));
    this.set('h-quota', quota ? '/ ' + quota : '');
    $('h-giftbox').classList.toggle('done', quota > 0 && n >= quota);
  }
  // n arches ridden through, out of `all` when the mode counts them
  setArches(n, all, bump) {
    this.set('h-arches', String(n));
    this.set('h-archq', all ? '/ ' + all : '');
    const b = $('h-archbox');
    b.classList.toggle('done', all > 0 && n >= all);
    if (bump && this.last.archN !== n) {
      b.classList.remove('bump');
      void b.offsetWidth;
      b.classList.add('bump');
    }
    this.last.archN = n;
  }
  // frac: how much of the three minutes is gone; the avalanche rides the bar toward the village
  setClock(text, warn, frac = 0) {
    this.set('h-time', text);
    $('h-clock').classList.toggle('warn', warn);
    const k = Math.round(clamp(frac, 0, 1) * 100);
    if (this.last.moon === k) return;
    this.last.moon = k;
    $('h-moon').style.left = k * 0.66 + '%'; // it stops where the sun sits
  }
  // the letter on the road: [from whom, goal, progress or the way, done]; null clears it
  quest(row) {
    const box = $('h-quests');
    if (!row) return box.replaceChildren();
    const [who, goal, val, done] = row;
    const card = el('div', 'letter' + (done ? ' done' : ''), null, [el('small', '', who), el('span', '', goal), el('b', '', val)]);
    box.replaceChildren(card);
  }
  avalanche(gap, on, hot) {
    const a = $('h-aval');
    a.classList.toggle('on', on);
    a.classList.toggle('hot', hot);
    POST.uFrost.value = on ? clamp(1 - gap / AVAL.warn, 0, 1) : 0;
    if (!on) return;
    this.set('h-aval-l', t('av') + ' · ' + Math.max(0, Math.round(gap)) + ' ' + t('m'));
    $('h-aval-b').style.width = Math.round(clamp(1 - gap / AVAL.warn, 0, 1) * 100) + '%';
  }
  flash() {
    const f = $('flash');
    f.classList.remove('on');
    void f.offsetWidth;
    f.classList.add('on');
  }
  swag(frac, on) {
    POST.uSwag.value = on ? 1 : 0;
    $('h-swag').style.width = Math.round(frac * 100) + '%';
    $('h-swag').parentElement.parentElement.classList.toggle('on', on);
  }
  combo(pot, mult, frac, bump) {
    const c = $('h-combo');
    if (pot <= 0) return c.classList.remove('on');
    c.classList.add('on');
    this.set('h-mult', '×' + mult);
    this.set('h-pot', fmt(pot));
    $('h-ctime').style.width = Math.round(frac * 100) + '%';
    if (bump) {
      c.classList.remove('bump');
      void c.offsetWidth;
      c.classList.add('bump');
    }
  }
  pop(text, cls = '', sub = '') {
    const d = el('div', 'pop ' + cls, text);
    if (sub) d.appendChild(el('small', '', sub));
    this.pops.appendChild(d);
    setTimeout(() => d.remove(), 1300);
    if (this.pops.children.length > 5) this.pops.firstChild.remove();
  }
  zone(small, big) {
    const z = $('h-zone');
    z.children[0].textContent = small;
    z.children[1].textContent = big;
    z.classList.remove('on');
    void z.offsetWidth;
    z.classList.add('on');
  }
  hint(text) {
    const h = $('h-hint');
    if (this.last.hint === text) return;
    this.last.hint = text;
    if (text) h.textContent = text;
    h.classList.toggle('on', !!text);
  }
  items(list) {
    const key = list.join('|');
    if (this.last.items === key) return;
    this.last.items = key;
    $('h-items').replaceChildren(...list.map((s) => el('div', '', s)));
  }
  count(text, word = false) {
    const c = $('count');
    c.textContent = text ?? '';
    c.classList.remove('tick');
    c.classList.toggle('word', word);
    if (text == null) return;
    void c.offsetWidth;
    c.classList.add('tick');
  }
  lines(v) {
    $('lines').style.opacity = v.toFixed(2);
  }

  result(r) {
    $('result').hidden = false;
    const rank = $('r-rank');
    rank.textContent = r.rank;
    rank.classList.toggle('fail', r.fail);
    $('r-title').textContent = r.title;
    $('r-desc').textContent = r.desc || '';
    $('r-rows').replaceChildren(...r.rows.map(([k, v]) => el('div', '', null, [el('dt', '', k), el('dd', '', v)])));
    $('r-total-l').textContent = t('r_total');
    $('r-total').textContent = fmt(r.total);
    $('r-new').textContent = r.record ? t('newrec') : '';
  }
}
