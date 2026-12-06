// Letters to Ayaz Ata. Six children from six towns write in turn; each child
// has a chain of three letters, and the next one comes the moment the last is
// collected. Three lie in the mailbox at a time, one of them rides along on
// the run (the active one): its goal is the only line on the screen.

// n: the target by tier, r: the reward in cookies by tier.
// sum: counted over several runs; without it the best single run counts.
// Every target fits in one three-minute delivery.
export const QUESTS = {
  tricks: { n: [10, 20, 30], r: [25, 45, 70], sum: true },
  line: { n: [2, 3, 4], r: [30, 60, 100] }, // different tricks in one flight
  cookies: { n: [40, 80, 120], r: [20, 40, 60], sum: true },
  near: { n: [3, 6, 10], r: [25, 45, 70], sum: true },
  gifts: { n: [15, 25, 40], r: [25, 45, 70], sum: true },
  combo: { n: [3000, 8000, 20000], r: [30, 60, 100] },
  perfect: { n: [2, 4, 7], r: [25, 45, 70], sum: true }, // perfect launches
  grab: { n: [3, 6, 10], r: [25, 45, 70], sum: true },
  clean: { n: [1, 1, 1], r: [50, 70, 90] }, // a delivery with no fall
  arches: { n: [20, 35, 50], r: [30, 60, 100] }, // arches in one run
  // These change the course. A find_* letter puts the lost thing on the
  // piste; the other four bring their mini-game to the first fork.
  find_hat: { n: [1, 1, 1], r: [40, 55, 70] },
  find_mitten: { n: [1, 1, 1], r: [40, 55, 70] },
  asyk: { n: [3, 6, 10], r: [35, 60, 90], sum: true }, // asyks knocked over
  ring: { n: [1, 3, 5], r: [35, 60, 90], sum: true }, // shanyraks flown through
  baige: { n: [1, 2, 3], r: [40, 65, 95], sum: true }, // sleigh races won
  mergen: { n: [3, 6, 10], r: [35, 60, 90], sum: true }, // targets of the range knocked down
};
const isFind = (q) => q.startsWith('find_');

// id (text keys), name in Cyrillic, name in Latin, age, town key, the chain,
// and the board the last letter of the chain brings (null: cookies only)
export const KIDS = [
  { id: 'aisulu', ru: 'Айсұлу', en: 'Aisulu', age: 7, town: 'krg', chain: ['find_mitten', 'cookies', 'gifts'], board: null },
  { id: 'daniyar', ru: 'Данияр', en: 'Daniyar', age: 9, town: 'tmt', chain: ['asyk', 'line', 'tricks'], board: 'shakhter' },
  { id: 'madina', ru: 'Мадина', en: 'Madina', age: 6, town: 'blk', chain: ['tricks', 'ring', 'find_hat'], board: null },
  { id: 'timur', ru: 'Тимур', en: 'Timur', age: 11, town: 'shm', chain: ['baige', 'combo', 'arches'], board: 'tulpar' },
  { id: 'dana', ru: 'Дана', en: 'Dana', age: 10, town: 'akb', chain: ['mergen', 'grab', 'perfect'], board: 'barys' },
  { id: 'arman', ru: 'Арман', en: 'Arman', age: 8, town: 'sem', chain: ['arches', 'near', 'clean'], board: null },
];
// kept for old imports: [name, latin, age, town]
export const WHO = KIDS.map((k) => [k.ru, k.en, k.age, k.town]);

const tier = (D) => Math.min(2, Math.floor(D.done / 6));
const make = (D, who, s, q) => {
  const k = tier(D);
  const last = s === KIDS[who].chain.length - 1;
  return { q, n: QUESTS[q].n[k], r: QUESTS[q].r[k], who, s, p: 0, open: false, board: last ? KIDS[who].board : null };
};

// The next envelope: the next child in turn whose chain goes on and who has
// no letter in the box yet. One lost thing at a time: the piste holds only one.
export function newLetter(D) {
  D.chain ||= KIDS.map(() => 0);
  const inBox = D.letters.map((l) => l.who);
  const find = D.letters.some((l) => isFind(l.q) && !isDone(l));
  for (let k = 0; k < KIDS.length; k++) {
    const who = ((D.turn || 0) + k) % KIDS.length;
    const s = D.chain[who];
    const q = KIDS[who].chain[s];
    if (!q || inBox.includes(who) || (find && isFind(q))) continue;
    D.mail++;
    D.turn = who + 1;
    return make(D, who, s, q);
  }
  // every chain is read through: the children write again, about anything
  D.mail++;
  const pool = Object.keys(QUESTS).filter((q) => !isFind(q) && !D.letters.some((l) => l.q === q));
  const who = D.mail % KIDS.length;
  return { ...make(D, who, -1, pool[D.mail % pool.length]), board: null };
}

// A mailbox from before the children had names: what is ready to collect is
// paid out, and the chains start from the first letter.
export function renewMailbox(D) {
  for (const l of D.letters || []) if (isDone(l)) D.cookies += l.r || 0;
  D.letters = [];
  D.chain = KIDS.map(() => 0);
  D.mail = 0;
  D.turn = 0;
  D.stamps = [];
  D.qv = 2;
}

export function fillMailbox(D) {
  if (D.qv !== 2) renewMailbox(D);
  D.letters ||= [];
  while (D.letters.length < 3) D.letters.push(newLetter(D));
  // the first letters are already open, so the first run has a goal
  if (D.mail <= 3) for (const l of D.letters) l.open = true;
}

// the letter that rides along on the run: the chosen one, else the first open unfinished one
export function active(D) {
  const L = D.letters;
  const a = L[D.act];
  if (a && a.open && !isDone(a)) return a;
  return L.find((l) => l.open && !isDone(l)) || null;
}
export function setActive(D, l) {
  D.act = D.letters.indexOf(l);
}

// what the run in progress adds to a letter
function runValue(q, R, mode) {
  switch (q) {
    case 'tricks': return R.tricks;
    case 'line': return R.bestLine;
    case 'cookies': return R.cookiesAll;
    case 'near': return R.nears;
    case 'gifts': return R.gifts;
    case 'combo': return R.bestCombo;
    case 'perfect': return R.perfects;
    case 'grab': return R.grabs;
    case 'clean': return mode === 'delivery' && R.win && R.crashes === 0 ? 1 : 0;
    case 'arches': return R.arches;
    case 'asyk': return R.asyks;
    case 'ring': return R.rings;
    case 'baige': return R.baige;
    case 'mergen': return R.mergen;
  }
  if (isFind(q)) return R.found === q.slice(5) ? 1 : 0;
  return 0;
}

export function progress(l, R, mode) {
  if (!QUESTS[l.q]) return 0;
  const v = runValue(l.q, R, mode);
  const counted = R.questCounted?.get(l) || 0;
  return Math.min(l.n, QUESTS[l.q].sum ? l.p + Math.max(0, v - counted) : Math.max(l.p, v));
}

export const isDone = (l) => !QUESTS[l.q] || l.p >= l.n;

// Save only the new part of this run. Repeated checkpoints never count the
// same trick twice; a reload starts fresh counters from the saved progress.
export function checkpoint(D, R, mode) {
  R.questCounted ||= new Map();
  R.completedLetters ||= [];
  let changed = false;
  for (const l of D.letters) {
    if (!l.open || isDone(l) || (R.questEligible && !R.questEligible.includes(l))) continue;
    const next = progress(l, R, mode);
    R.questCounted.set(l, runValue(l.q, R, mode));
    if (next === l.p) continue;
    l.p = next;
    changed = true;
    if (isDone(l) && !R.completedLetters.includes(l)) R.completedLetters.push(l);
  }
  return changed;
}

export function commit(D, R, mode) {
  checkpoint(D, R, mode);
  return R.completedLetters || [];
}

// Collect a finished letter: cookies, a board at the end of a chain, a stamp
// in the album, and the same child's next letter in the box.
// Returns what it gave: { r: cookies, board: id or null }.
export function claim(D, i) {
  const l = D.letters[i];
  if (!l || !isDone(l)) return null;
  D.cookies += l.r;
  let board = null;
  if (l.board && !D.boards.includes(l.board)) {
    D.boards.push(l.board);
    board = l.board;
  }
  D.done++;
  D.chain ||= KIDS.map(() => 0);
  if (l.s >= 0 && D.chain[l.who] === l.s) D.chain[l.who] = l.s + 1;
  D.stamps = [{ who: l.who, s: l.s, q: l.q, r: l.r, board }, ...(D.stamps || [])].slice(0, 12);
  D.letters.splice(i, 1);
  // the same child writes back at once while the chain goes on
  D.turn = l.who; // newLetter starts its turn from this child
  D.letters.splice(i, 0, newLetter(D));
  fillMailbox(D);
  D.letters[i].open = false;
  return { r: l.r, board };
}

// how far a child's chain has come: letters collected out of the chain length
export const chainOf = (D, who) => [Math.min((D.chain || [])[who] || 0, KIDS[who].chain.length), KIDS[who].chain.length];
