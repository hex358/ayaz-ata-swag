import { BOARDS, MODE_IDS, BONUSES, HEROES } from './config.js';
import { LANGS, setLang, lang, t } from './i18n.js';
import { TRACKS } from './music.js';
import { Menu, el } from './hud.js';
import { fmt } from './util.js';
import { WHO, claim, isDone } from './quests.js';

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

  // an envelope is opened first, read, and its reward collected when the task is done
  const letter = (i) => {
    const l = D.letters[i];
    if (!l.open) {
      l.open = true;
      sfx('letter');
    } else if (isDone(l)) {
      claim(D, i);
      sfx('buy');
      title.set(items(), Math.min(i, D.letters.length - 1), false);
    } else return;
    save.write();
    drawTabs();
  };
  const from = (l) => (lang() === 'en' ? WHO[l.who][1] : WHO[l.who][0]) + ' · ' + t('c_' + WHO[l.who][3]);

  const items = () => {
    if (tab === 'mail') {
      return D.letters.map((l, i) => ({
        cls: () => (!l.open ? 'new' : isDone(l) ? 'gold' : ''),
        label: () => (!l.open ? t('l_new') : l.q === 'parcel' ? t('l_parcel') + ' · ' + from(l) : from(l)),
        value: () => (!l.open ? t('l_open') : isDone(l) ? t('l_take') + ' +' + l.r : fmt(l.p) + ' / ' + fmt(l.n)),
        icon: () => (l.open && isDone(l) ? 'i-cookie' : null),
        enter: () => letter(i),
        tap: () => letter(i),
      }));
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
      if (l && l.open) {
        lines.push(el('q', '', t('lq_' + l.q)));
        if (l.q !== 'parcel') lines.push(el('b', '', t('q_' + l.q, { n: fmt(l.n) })));
      } else lines.push(el('span', '', t('l_done', { n: D.done })));
    } else if (tab === 'shop') {
      const b = BONUSES[title.sel];
      if (note) lines.push(el('b', '', note));
      else if (b) lines.push(el('span', '', t('bnd_' + b.id)), ...(has(b) ? [] : [el('span', '', t('shop_note'))]));
      else lines.push(el('span', '', t('bd_' + BOARDS[bi].id) + (owned() ? '' : ' ' + t('buy') + ': Enter.')));
    } else lines.push(el('span', '', t(title.sel === 2 ? 'hd_' + D.hero : title.sel === 3 ? 'trd_' + g.seedKind : 'd_' + D.mode)));
    seedLine('t-seed', $('t-sub'));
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
