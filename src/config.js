// Every number a designer would want to touch lives here.
export const CHUNK = 80;
export const VIEW_AHEAD = 440;

export const PHYS = {
  gravity: 24,
  airGravity: 17, // after a kicker the fall is slower: room for a line of tricks
  maxLateral: 16,
  carry: 0.7, // how much the piste curve carries the rider without input
  accelBoost: 0.4, // stick up: +40% of base speed
  brakeCut: 0.5, // stick down: -50%
  ollie: 7.5,
  rampSpeed: 26, // a kicker throws as if the rider came in no faster than this
  rampPop: 3, // extra lift every kicker gives, m/s
  perfectLaunch: 4.5, // and this on top for a jump pressed right at the lip
  launchWindow: 0.3, // seconds before the lip that count as a perfect launch
  crashTime: 0.95,
  invulnTime: 1.6,
};

// The stick direction in the air picks the trick: eight directions, eight
// tricks, counted anticlockwise from "right". kind: 0 spin, 1 flip, 2 off-axis.
// axis is the rotation axis in rider space; +x tips the head back, +y turns left.
// The last two are not on the stick: a full circle of it in the air gives one,
// by the way the circle was drawn. They tumble twice around a wandering axis.
export const TRICKS = [
  { id: 'spinR', kind: 0, axis: [0, -1, 0] },
  { id: 'cork', kind: 2, axis: [1, -1, 0.35] },
  { id: 'back', kind: 1, axis: [1, 0, 0] },
  { id: 'rodeo', kind: 2, axis: [1, 1, -0.35] },
  { id: 'spinL', kind: 0, axis: [0, 1, 0] },
  { id: 'misty', kind: 2, axis: [-1, 1, 0.35] },
  { id: 'front', kind: 1, axis: [-1, 0, 0] },
  { id: 'under', kind: 2, axis: [-1, -1, -0.35] },
  { id: 'kuyin', kind: 3, axis: [0, -1, 0] },
  { id: 'boran', kind: 3, axis: [0, 1, 0] },
];
export const SUPER_CW = 8;
export const SUPER_CCW = 9;

export const TRICK = {
  dur: [0.4, 0.5, 0.56, 0.82], // seconds for the whole trick, by kind
  pts: [250, 350, 450, 1000], // by kind
  grab: 150, // added when the grab is held through the trick
  repeat: [1, 0.5, 0.25], // share of the points for the 1st, 2nd, 3rd use in one flight
  variety: [0, 0, 300, 700, 1200, 1800, 2500, 3300, 4200], // landing bonus by different tricks in the flight
  landGrace: 0.62, // share of the rotation that must be done to land clean
  grabPerSec: 220,
  airPerSec: 90,
  perfectLaunch: 200,
  comboHold: 2.2, // seconds on the ground before the pot is banked
  maxMult: 10,
};

export const SCORE = {
  perMeter: 1,
  cookie: 10,
  gift: 100,
  nearMiss: 80,
  jumpOver: 120,
  escape: 1500, // the avalanche came close and was left behind
  timeBonus: 40, // per second left on the clock
  arch: 150, // an arch ridden through,
  archRow: 25, // and this much more for every arch in the row before it
  archAll: 20000, // every arch of a delivery
  asyk: 300, // an asyk knocked over
  ring: 2000, // a shanyrak flown through
  baige: 4000, // the sleigh race won
  mergen: 350, // a target of the Mergen range knocked off its post
  evAll: 2500, // a mini-game cleared to the last target
  evCookies: 8, // and the cookies that come with it
  found: 1000, // the lost thing of a letter picked up
};

export const SWAG = {
  duration: 7,
  speed: 1.15,
  gain: { trick: 0.08, gift: 0.04, near: 0.05, over: 0.07 },
};

// The avalanche follows the rider at a share of the zone speed. Riding at
// pace opens the gap, braking and falls close it. All distances in metres.
export const AVAL = {
  start: 75, // gap at the start of a run
  max: 95, // it never falls further behind than this
  warn: 55, // the HUD shows it from here
  hot: 22,
  hold: 330, // delivery: it stays put until the lesson stretch is over,
  holdMax: 22, // or until this many seconds have passed
  late: 2.2, // delivery: its pace once the three minutes are gone
  holdT: 7, // other modes: seconds before it moves
  pace: [0.9, 0.99], // delivery: share of the zone speed at the start and at the finish
  freePace: [0.9, 1.22, 9000], // free ride: from, to, over this many metres
  bell: 60, // the bell pickup throws it back this far
};

// Pickups the shop adds to the piste. Milk is there from the first run.
export const BONUSES = [
  { id: 'milk', price: 0 },
  { id: 'magnet', price: 40 },
  { id: 'x2', price: 90 },
  { id: 'samovar', price: 160 },
  { id: 'bell', price: 240 },
];
export const TURBO = { time: 4.5, speed: 1.3 };

export const ZONES = [
  { id: 'talgar', from: 0, base: 22 },
  { id: 'shym', from: 1200, base: 24.5 },
  { id: 'medeu', from: 2480, base: 27 },
];

// quota: gifts to hand out on the delivery run; a trick off a kicker sends one
export const MODES = {
  delivery: { len: 3680, time: 180, palette: 'night', quota: 25, arches: 60, aval: true, ranks: [30000, 90000, 200000, 400000] },
  free: { len: Infinity, time: 0, palette: 'day', aval: true, ranks: [50000, 150000, 400000, 1000000] },
  trick: { len: Infinity, time: 90, palette: 'night', ranks: [30000, 90000, 200000, 400000] },
};
export const MODE_IDS = ['delivery', 'free', 'trick'];

// Ayaz Ata and Akshakar, the Snow Maiden. She is lighter: she comes down
// slower than she goes up (fall), a grab held on the way down is a glide
// (glide), and she turns sharper. Her night is the hard one: the avalanche
// runs faster, the arches are narrower and more stands in the way (hard),
// and there are more gifts to hand out. Her longer flights already pay in
// tricks, so score stays at 1.
export const HEROES = [
  { id: 'ayaz', fall: 1, glide: 1, turn: 1, aval: 1, quota: 0, hard: false, score: 1 },
  { id: 'snow', fall: 0.85, glide: 0.55, turn: 1.12, aval: 1.04, quota: 5, hard: true, score: 1 },
];

export const BOARDS = [
  { id: 'classic', price: 0, speed: 1, turn: 1, air: 1, top: 0xe23b2e, stripe: 0xfff3dc, base: 0x171a46 },
  { id: 'shakhter', price: 150, speed: 1.06, turn: 0.95, air: 1, top: 0x1c1c22, stripe: 0xff7a1a, base: 0xff7a1a },
  { id: 'tulpar', price: 400, speed: 1, turn: 1.05, air: 1.12, top: 0xffc531, stripe: 0x171a46, base: 0xfff3dc },
  { id: 'barys', price: 800, speed: 1.08, turn: 1.12, air: 1.06, top: 0xdff4ff, stripe: 0x2aa7c9, base: 0x171a46 },
];

// Sky bands, fog and the two lights. Warm sun against blue shade, no purple.
export const PALETTES = {
  dusk: {
    top: 0x1f4f9c, mid: 0x86bfdc, horizon: 0xffc98c, fog: 0xecd6cc, disc: 0xfff2c4,
    sun: 0xffe2b8, sunI: 2.1, sunDir: [-0.6, 0.42, -0.5],
    hemiSky: 0x8cbdee, hemiGround: 0x7fa0d0, hemiI: 1.6,
    snow: 0xffffff, snowShade: 0xbfd6f2, stars: 0, rim: 0xa8824e, pool: 0.4,
  },
  night: {
    top: 0x050d2a, mid: 0x103064, horizon: 0x2c6592, fog: 0x1d4170, disc: 0xf2f6ff,
    sun: 0xbfd8ff, sunI: 1.2, sunDir: [0.45, 0.6, -0.4],
    hemiSky: 0x4f7fd8, hemiGround: 0x2a4a80, hemiI: 1.35,
    snow: 0xffffff, snowShade: 0xbfd6f2, stars: 1, rim: 0x6f95e0, pool: 0.9,
  },
  day: {
    top: 0x2f7fe0, mid: 0x8fcaf5, horizon: 0xe3f2ff, fog: 0xd9ebf9, disc: 0xffffff,
    sun: 0xfff4dc, sunI: 2.2, sunDir: [0.5, 0.75, -0.3],
    hemiSky: 0x8fbfff, hemiGround: 0xc8dcf5, hemiI: 1.6,
    snow: 0xffffff, snowShade: 0xbfd6f2, stars: 0, rim: 0x7c7c74, pool: 0,
  },
};

// Northern lights by the weather of a run: the colour at the foot of the
// curtain and at its top. Seed 2027 has the first pair.
export const AURORAS = [
  [[0.25, 1.0, 0.62], [0.75, 0.35, 1.0]],
  [[0.3, 0.95, 0.85], [0.35, 0.55, 1.0]],
  [[0.55, 1.0, 0.45], [1.0, 0.55, 0.45]],
  [[1.0, 0.8, 0.4], [0.45, 0.85, 1.0]],
];
