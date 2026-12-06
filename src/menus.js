import { BOARDS, MODE_IDS, BONUSES, HEROES } from './config.js';
import { LANGS, setLang, lang, t } from './i18n.js';
import { TRACKS } from './music.js';
import { Menu, el } from './hud.js';
import { fmt } from './util.js';
import { KIDS, claim, isDone, active, setActive, chainOf } from './quests.js';

const $ = (id) => document.getElementById(id);
const LANG_NAME = { ru: 'Русский', kk: 'Қазақша', en: 'English' };
const TABS = ['ride', 'mail', 'shop'];
const cyc = (n, i, d) => (i + d + n) % n;

// The yard: where the rider stands between runs. Three stalls on one list:
// the ride itself, the mailbox with letters, and the shop. Boards are tried
// on the rider standing in the scene.
export function setupMenus(g) {
  const { save, audio, music, rider } = g;
  const D = save.data;
  const sfx = (n) => audio.sfx(n);
  const title = new Menu($('menu'), sfx);
  const pause = new Menu($('pmenu'), sfx);
  const result = new Menu($('rmenu'), sfx);
  let tab = 'ride';
  let showRec = false;
  let note = '';
  let bi = Math.max(0, BOARDS.findIndex((b) => b.id === D.board));
  const owned = () => D.boards.includes(BOARDS[bi].id);
  const has = (b) => D.bonus.includes(b.id);
  const waiting = () => D.letters.filter((l) => !l.open || isDone(l)).length;

  const setMode = (d) => {
    D.mode = MODE_IDS[cyc(MODE_IDS.length, MODE_IDS.indexOf(D.mode), d)];
    save.write();
    g.enterTitle(D.mode);
  };
  const setTrack = (d) => {
    D.track = cyc(TRACKS.length, D.track, d);
    save.write();
    music.start(D.track);
  };
  const setHero = (d) => {
    D.hero = HEROES[cyc(HEROES.length, Math.max(0, HEROES.findIndex((h) => h.id === D.hero)), d)].id;
    save.write();
    rider.setHero(D.hero);
  };
  const setBoard = (d) => {
    bi = cyc(BOARDS.length, bi, d);
    note = '';
    rider.setBoard(BOARDS[bi]);
    if (owned()) {
      D.board = BOARDS[bi].id;
      save.write();
    }
  };
  const pay = (price) => {
    if (D.cookies < price) {
      note = t('poor');
      sfx('deny');
      return false;
    }
    D.cookies -= price;
    note = '';
    sfx('buy');
    return true;
  };
  const buyBoard = () => {
    const b = BOARDS[bi];
    if (owned() || !pay(b.price)) return;
    D.boards.push(b.id);
    D.board = b.id;
    save.write();
  };
  const buyBonus = (b) => {
    if (has(b) || !pay(b.price)) return;
    D.bonus.push(b.id);
    save.write();
  };
  // «Трасса дня» or «Новый заезд»; a track from a link gives way to the day's one
  const setSeedKind = () => {
    D.seedKind = g.seedKind === 'day' ? 'new' : 'day';
    if (g.seedKind === 'url') {
      const q = new URLSearchParams(location.search);
      q.delete('seed');
      history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : ''));
    }
    save.write();
    g.enterTitle(D.mode);
  };
  // the number of the track, small, so a run can be shared
  const seedLine = (id, after) => {
    let p = $(id);
    if (!p) {
      p = el('p', 'seed');
      p.id = id;
      after.after(p);
    }
    p.textContent = t('seed_n', { n: g.seed }) + ' · ?seed=' + g.seed;
  };
  const setL = (d) => {
    D.lang = LANGS[cyc(LANGS.length, LANGS.indexOf(D.lang), d)];
    save.write();
    setLang(D.lang);
    drawTabs();
  };
  const play = () => {
    // a phone gets the whole screen, without the address bar
    if (matchMedia('(pointer: coarse)').matches && !document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
    bi = Math.max(0, BOARDS.findIndex((b) => b.id === D.board));
    rider.setBoard(g.board());
    g.start(D.mode);
  };

  // An envelope is opened first and read. Enter on an open letter takes it
  // on the road (its goal is the line on the screen during the run); a
  // finished one is collected: cookies, maybe a board, a stamp, and the same
  // child writes again.
  const letter = (i) => {
    const l = D.letters[i];
    if (!l.open) {
      l.open = true;
      if (!active(D) || active(D) === l) setActive(D, l);
      sfx('letter');
    } else if (isDone(l)) {
      const got = claim(D, i);
      sfx('buy');
      note = t('l_got', { r: got.r }) + (got.board ? '. ' + t('l_newboard', { b: t('b_' + got.board) }) : '');
      title.set(items(), Math.min(i, D.letters.length - 1), false);
    } else {
      setActive(D, l);
      note = '';
    }
    save.write();
    drawTabs();
  };
  const kid = (l) => KIDS[l.who] || KIDS[0];
  const name = (l) => (lang() === 'en' ? kid(l).en : kid(l).ru);
  const from = (l) => name(l) + ' · ' + t('c_' + kid(l).town);
  const hook = (l) => t(l.s >= 0 ? 'lq_' + kid(l).id + '_' + l.s : 'lq_' + l.q, { n: fmt(l.n) });

  const items = () => {
    if (tab === 'mail') {
      return [
        ...D.letters.map((l, i) => ({
          cls: () => (!l.open ? 'new' : isDone(l) ? 'gold' : l === active(D) ? 'road' : ''),
          label: () => (!l.open ? t('l_new') + ' · ' + name(l) : from(l)),
          value: () => (!l.open ? t('l_open') : isDone(l) ? t('l_take') + ' +' + l.r : (l === active(D) ? t('l_active') + ' · ' : '') + fmt(l.p) + ' / ' + fmt(l.n)),
          icon: () => (l.open && isDone(l) ? 'i-cookie' : null),
          enter: () => letter(i),
          tap: () => letter(i),
        })),
        // the stamps: letters already answered, newest first
        ...(D.stamps || []).slice(0, 3).map((st) => ({
          cls: () => 'stamp',
          label: () => from(st),
          value: () => t('l_stamp'),
        })),
      ];
    }
    if (tab === 'shop') {
      return [
        ...BONUSES.map((b) => ({
          cls: () => (has(b) ? 'owned' : ''),
          label: () => t('bn_' + b.id),
          value: () => (has(b) ? t('onpiste') : String(b.price)),
          icon: () => (has(b) ? null : 'i-cookie'),
          enter: () => buyBonus(b),
          tap: () => buyBonus(b),
        })),
        {
          label: () => t('board'),
          value: () => t('b_' + BOARDS[bi].id) + (owned() ? '' : ' · ' + BOARDS[bi].price),
          icon: () => (owned() ? null : 'i-cookie'),
          left: () => setBoard(-1), right: () => setBoard(1), enter: buyBoard,
          tap: () => (owned() ? setBoard(1) : buyBoard()),
        },
      ];
    }
    return [
      { main: true, label: () => t('play'), enter: play },
      { label: () => t('mode'), value: () => t('m_' + D.mode), left: () => setMode(-1), right: () => setMode(1), enter: play },
      { label: () => t('hero'), value: () => t('hero_' + D.hero), left: () => setHero(-1), right: () => setHero(1), enter: play },
      { label: () => t('track'), value: () => t('tr_' + g.seedKind) + ' · №' + g.seed, left: setSeedKind, right: setSeedKind, enter: play },
      { label: () => t('music'), value: () => TRACKS[D.track].name, left: () => setTrack(-1), right: () => setTrack(1) },
      { label: () => t('records'), enter: () => (showRec = !showRec) },
      { label: () => t('lang'), value: () => LANG_NAME[D.lang], left: () => setL(-1), right: () => setL(1) },
    ];
  };

  const setTab = (name) => {
    tab = name;
    showRec = false;
    note = '';
    title.set(items(), 0);
    drawTabs();
  };
  function drawTabs() {
    const n = waiting();
    $('tabs').replaceChildren(
      ...TABS.map((id) => {
        const b = el('button', id === tab ? 'on' : '', t('tab_' + id));
        if (id === 'mail' && n) b.appendChild(el('em', '', String(n)));
        b.addEventListener('click', () => {
          sfx('ui');
          setTab(id);
        });
        return b;
      })
    );
  }
  addEventListener('keydown', (e) => {
    if (!title.active || (e.code !== 'Tab' && e.code !== 'KeyQ' && e.code !== 'KeyE')) return;
    e.preventDefault();
    sfx('uiMove');
    setTab(TABS[cyc(3, TABS.indexOf(tab), e.code === 'KeyQ' || e.shiftKey ? -1 : 1)]);
  });

  title.onRender = () => {
    $('t-sub').textContent = t('sub');
    $('t-cookies').textContent = fmt(D.cookies);
    const lines = [];
    if (tab === 'mail') {
      const l = D.letters[title.sel];
      const st = !l && (D.stamps || [])[title.sel - D.letters.length];
      if (l && l.open) {
        lines.push(el('q', '', hook(l)));
        lines.push(el('b', '', t('q_' + l.q, { n: fmt(l.n) })));
        const [a, b] = chainOf(D, l.who);
        const reward = t('l_reward', { r: l.r }) + (l.board && !D.boards.includes(l.board) ? ' ' + t('l_board', { b: t('b_' + l.board) }) : '');
        lines.push(el('span', '', (l.s >= 0 ? t('l_step', { a: Math.min(a + 1, b), b }) + ' · ' : '') + reward));
        if (!isDone(l) && l !== active(D)) lines.push(el('span', '', t('l_ride') + ': Enter'));
      } else if (st) {
        lines.push(el('q', '', t('ty_' + KIDS[st.who].id)));
        lines.push(el('span', '', t('l_got', { r: st.r }) + (st.board ? '. ' + t('l_newboard', { b: t('b_' + st.board) }) : '')));
      } else lines.push(el('span', '', t('l_done', { n: D.done })));
      if (note) lines.push(el('b', '', note));
    } else if (tab === 'shop') {
      const b = BONUSES[title.sel];
      if (note) lines.push(el('b', '', note));
      else if (b) lines.push(el('span', '', t('bnd_' + b.id)), ...(has(b) ? [] : [el('span', '', t('shop_note'))]));
      else lines.push(el('span', '', t('bd_' + BOARDS[bi].id) + (owned() ? '' : ' ' + t('buy') + ': Enter.')));
    } else lines.push(el('span', '', title.sel === 2 ? t('hd_' + D.hero) : title.sel === 3 ? t('trd_' + g.seedKind) + ' ' + t(g.weather.snow < 0.3 ? 'wx_clear' : g.weather.snow < 0.6 ? 'wx_light' : 'wx_snow') : t('d_' + D.mode)));
    $('t-desc').replaceChildren(...lines);
    const rec = $('t-records');
    rec.hidden = !showRec || tab !== 'ride';
    if (!rec.hidden) {
      const list = D.scores[D.mode];
      rec.replaceChildren(
        ...(list.length
          ? list.map((s, i) => el('li', '', null, [el('span', '', `${i + 1}. ${s.rank}`), el('span', '', fmt(s.score)), el('span', '', s.hero === 'snow' ? t('hero_snow') : s.date)]))
          : [el('li', '', t('none'))])
      );
    }
  };

  // back to the yard; a letter that wants attention opens the mailbox first
  const toYard = () => {
    rider.setBoard(g.board());
    tab = waiting() ? 'mail' : 'ride';
    g.enterTitle(D.mode);
  };
  const pauseItems = () => {
    const list = [
      { main: true, label: () => t('resume'), enter: () => g.togglePause() },
      { label: () => t('restart'), enter: () => g.start(g.modeId) },
      { label: () => t('music'), value: () => TRACKS[D.track].name, left: () => setTrack(-1), right: () => setTrack(1) },
    ];
    if (g.modeId === 'free') {
      list.push({
        label: () => t('endrun'),
        enter: () => {
          g.togglePause();
          g.finishRun('user');
        },
      });
    }
    list.push({ label: () => t('tomenu'), enter: toYard });
    return list;
  };

  g.onState = (s) => {
    $('title').hidden = s !== 'title';
    $('pause').hidden = s !== 'pause';
    $('result').hidden = s !== 'result';
    title.active = s === 'title';
    pause.active = s === 'pause';
    result.active = s === 'result';
    if (s === 'title') {
      title.set(items(), 0);
      drawTabs();
    }
    if (s === 'pause') {
      $('p-title').textContent = t('paused');
      pause.set(pauseItems());
    }
    if (s === 'result') {
      seedLine('r-seed', $('r-new'));
      result.set([
        { main: true, label: () => t('again'), enter: () => g.start(g.modeId) },
        { label: () => t('next'), enter: toYard },
      ]);
    }
  };

  $('b-pause').addEventListener('click', () => {
    sfx('ui');
    g.togglePause();
  });
  return { title, nextTrack: () => setTrack(1) };
}
