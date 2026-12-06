// ?debug=quests — a scripted proof that every side quest of this map and mode can be
// finished. Collectibles and markers are reached by teleport; the race, the tea run,
// the slalom and the kids' trick are ridden by the test bot (main.js) aiming at the goal.
// Results: console table + window.__questProof = { rows, finished }.
// scripts/quests.mjs sets window.__questRunner and screenshots each window.__questShot.
const TAU = Math.PI * 2;

export async function runQuestProof(app) {
  const out = { map: app.mapId, mode: app.mode, rows: [], finished: false, error: null };
  window.__questProof = out;
  window.__questShotAck = window.__questShotAck || 0;
  const frames = (n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
  // budgets count frames (game time), not wall time: a loaded machine only makes the proof slower
  const until = async (cond, ms = 10000) => { let n = Math.ceil(ms * 0.03); while (!cond()) { if (--n < 0) return false; await frames(2); } return true; };
  let shotN = 0;
  const shot = async (name) => {
    if (!window.__questRunner) return;
    // the world holds still while the picture is taken
    const was = app.state;
    if (was === 'play') app.state = 'pause';
    window.__questShot = { name, n: ++shotN };
    const t0 = performance.now();
    while (window.__questShotAck < shotN && performance.now() - t0 < 20000) await frames(2);
    if (app.state === 'pause' && was === 'play') app.state = 'play';
  };

  await until(() => app.state === 'play' && app.game && app.game.phase === 'ride', 30000);
  const g = app.game, Q = g.quests, P = g.player, tr = g.track;
  app._installBot();
  const bot = app.input.bot;
  const idle = () => ({ steer: 0, tuck: false, brake: false, flip: 0, jump: false, jumpHeld: false, jumpRelease: false, jumpNow: false, grab: false, pause: false, confirm: true });
  app.input.bot = idle;
  // keep the clock from running out while the proof hops around
  const keep = setInterval(() => { if (g.timeLeft !== Infinity && g.phase === 'ride') g.timeLeft = Math.max(g.timeLeft, 100); }, 400);
  const ahead = (k = 28) => ({ x: tr.cx(P.s + k), s: P.s + k });
  const ride = (aim, wrap = null) => { Q.botAim = aim; app.input.bot = wrap ? (dt) => wrap(bot(dt)) : bot; };
  const stop = () => { Q.botAim = null; app.input.bot = idle; };
  const offer = async (q) => { Q.teleport(q.markerS - 75, q.markerU, 12); await until(() => q.state !== 'idle', 4000); };

  const row = (q, how, t0, extra = '') => out.rows.push({ map: out.map, mode: out.mode, quest: q.key, kind: q.kind, result: q.state, how, secs: +((performance.now() - t0) / 1000).toFixed(1), note: extra });

  // tasks in the order they come down the mountain (teleporting past an errand would skip it)
  const tasks = [];
  const hunt = Q.hunt;
  for (const q of Q.list) if (q !== hunt) tasks.push({ s: q.markerS - 120, q });
  if (hunt) hunt.items.forEach((it, i) => tasks.push({ s: it.s, item: it, i }));
  tasks.sort((a, b) => a.s - b.s);
  const high = hunt ? hunt.items.reduce((b, it) => (it.lift > (b ? b.lift : -1) ? it : b), null) : null;

  try {
    for (const tk of tasks) {
      const t0 = performance.now();
      if (tk.item) {
        const it = tk.item;
        if (it === high && it.lift > 2 && !it.got) { Q.teleport(it.s - 30, it.u - 3.5, 3); await frames(45); await shot('hunt_high'); }
        let how = 'teleport';
        if (it.lift > 2) {
          // high finds hang over a kicker: first try to fly through it
          Q.teleport(it.s - 75, it.u, 18);
          ride(() => ({ x: tr.cx(it.s) + it.u, s: it.s }), (o) => { if (P.state === 'air') { o.steer = 0; o.flip = 0; o.grab = false; } return o; });
          await until(() => it.got || P.s > it.s + 25 || P.state === 'crash', 9000);
          stop();
          if (it.got) how = 'bot jumps the kicker';
        }
        if (!it.got) Q.teleport(it.s - 2, it.u, 3);
        await frames(4);
        if (!it.obj) hunt._ensure(P.s);
        const y = it.y;
        Q.proof = { step: () => { P.invuln = 0.5; P.pos.set(tr.cx(it.s) + it.u, y - 1, -it.s); } };
        if (!it.got) await until(() => it.got, 3000);
        Q.proof = null;
        Q.teleport(it.s + 3, it.u, 6);
        await frames(30);
        if (tk.i === 0) await shot('hunt_got');
        out.rows.push({ map: out.map, mode: out.mode, quest: `${hunt.key} #${tk.i + 1}`, kind: 'hunt', result: it.got ? 'done' : 'failed', how, secs: +((performance.now() - t0) / 1000).toFixed(1), note: (it.lift ? `lift ${it.lift.toFixed(1)} m` : '') + (it.got ? '' : ` rider ${P.state} at ${P.s.toFixed(0)}`) });
        continue;
      }
      const q = tk.q;
      await offer(q);
      await frames(20);
      switch (q.kind) {
        case 'photo': {
          Q.teleport(q.markerS - 3, q.markerU, 6);
          await until(() => q.state === 'active', 3000);
          for (let i = 0; i < q.views.length; i++) {
            const v = q.views[i];
            Q.teleport(v.s - 11, v.u - Math.sign(v.u) * 2.5, 4);
            await frames(40);
            if (i === 0) await shot('photo_zone');
            Q.requestPhoto();
            await until(() => v.shot, 3000);
            await frames(30);
            if (i === 0) await shot('photo_polaroid');
          }
          await until(() => q.state === 'done' || q.state === 'failed', 3000);
          row(q, 'teleport + F', t0, q.state === 'done' ? '' : `${q.n}/${q.N} shots, rider at ${P.s.toFixed(0)}`);
          break;
        }
        case 'lanterns': {
          for (const it of q.items) {
            const mid = Q.laneMid(it.s);
            Q.teleport(it.s - 3, it.u + Math.sign(mid - it.u) * 2, 12);
            await frames(5);
          }
          await until(() => q.state === 'done' || q.state === 'failed', 2000);
          row(q, 'teleport past each', t0, q.state === 'done' ? '' : `${q.n}/${q.N} lit, rider at ${P.s.toFixed(0)}`);
          Q.teleport(q.items[0].s - 35, Q.laneMid(q.items[0].s), 2);
          await frames(50);
          await shot('lanterns_blaze');
          break;
        }
        case 'race': {
          Q.teleport(q.markerS - 22, q.markerU, 16);
          ride(() => (q.state === 'active' || q.state === 'done' || q.state === 'failed' ? ahead() : { x: q.markerX, s: q.markerS }));
          await until(() => q.state === 'active', 5000);
          await frames(24);
          await shot('race');
          await until(() => q.state === 'done' || q.state === 'failed', 150000);
          await frames(40);
          if (q.state === 'done') await shot('race_won');
          stop();
          row(q, 'bot rides', t0, `rival ${(P.s - q.r.s).toFixed(0)} m behind`);
          break;
        }
        case 'slalom': {
          Q.teleport(q.markerS - 20, q.markerU, 11);
          ride(() => { const gt = q.gates[q.next]; return q.state === 'active' && gt ? { x: gt.x, s: gt.s } : q.state === 'active' ? ahead() : { x: q.markerX, s: q.markerS }; },
            (o) => { if (P.speed > 16) o.tuck = false; o.jumpHeld = false; o.jumpRelease = false; return o; });
          await until(() => q.next >= 2 || q.state === 'failed', 20000);
          await shot('slalom');
          await until(() => q.state === 'done' || q.state === 'failed', 40000);
          await frames(20);
          if (q.state === 'done') await shot('slalom_medal');
          stop();
          row(q, 'bot rides the gates', t0, q.medal ? `${q.medal} ${q.time.toFixed(1)} s` : `missed gate ${q.missAt || '?'} at ${P.speed.toFixed(0)} m/s`);
          break;
        }
        case 'kids': {
          const K = q.K;
          Q.teleport(q.markerS - 30, K.u, 17);
          const trick = q.d.trick;
          let airN = 0;
          ride(() => ({ x: tr.cx(K.s + K.L) + K.u, s: K.s + K.L + 10 }), (o) => {
            airN = P.state === 'air' ? airN + 1 : 0;
            if (P.state === 'air' && P.trick) {
              const T = P.trick;
              o.steer = 0; o.flip = 0; o.grab = false;
              // like a player: let go of the run-up keys, then press ↓ (the flip lock wants a fresh press)
              if (trick === 'back') { if (airN > 3 && Math.abs(T.pitch) < TAU - 0.55) o.flip = -1; }
              else if (Math.abs(T.spin) < (trick === 'spin720' ? 2 * TAU : TAU) - 0.6) o.steer = 1;
            }
            return o;
          });
          // sample the flight: peak height and the closest pass to a hunt find hanging over this kicker
          const over = hunt && hunt.items.find((it) => Math.abs(it.s - (K.s + K.L + 8)) < 2 && !it.got);
          let peak = 0, peakS = 0, near = 1e9, v0 = 0;
          Q.proof = { step: () => {
            const h = P.pos.y - tr.terrainY(P.pos.x, P.s);
            if (P.state === 'air' && !v0) v0 = P.speed;
            if (h > peak) { peak = h; peakS = P.s - K.s - K.L; }
            if (over) near = Math.min(near, Math.hypot(P.pos.x - (tr.cx(over.s) + over.u), P.pos.y + 1 - over.y, P.s - over.s));
          } };
          await until(() => q.state === 'done' || q.state === 'failed', 25000);
          Q.proof = null;
          await frames(14);
          await shot('kids');
          stop();
          const L = P.lastLanding;
          row(q, 'bot rides + trick', t0, (L ? `spin ${L.spinDeg} flips ${L.flips}${L.clean ? ' clean' : ''}` : '') + ` · take-off ${v0.toFixed(0)} m/s, peak ${peak.toFixed(1)} m at +${peakS.toFixed(0)} m` + (over ? `, ${over.got ? 'caught' : 'missed'} the find (${near.toFixed(1)} m)` : ''));
          break;
        }
        case 'tea': {
          Q.teleport(q.markerS - 20, q.markerU, 14);
          ride(() => {
            if (q.state !== 'active') return q.state === 'done' ? ahead() : { x: q.markerX, s: q.markerS };
            const left = q.dropS - P.s;
            if (left > 70) { const s = P.s + 30, k = Math.max(0, Math.min(1, 1 - (left - 70) / 300)); return { x: tr.cx(s) + q.dropU * k, s }; }
            return { x: tr.cx(q.dropS) + q.dropU, s: q.dropS };
          });
          await until(() => q.state === 'active', 5000);
          await frames(170);
          await shot('tea');
          await until(() => q.state === 'done' || q.state === 'failed', (q.limit + 15) * 1000);
          await frames(8);
          if (q.state === 'done') await shot('tea_done');
          stop();
          row(q, 'bot rides', t0, `${(q.limit - q.left).toFixed(0)} of ${q.limit} s`);
          break;
        }
        default: row(q, '—', t0);
      }
      stop();
    }
    // the arch before the finish (story) once the hunt is complete
    if (hunt && hunt.gate) {
      const t0 = performance.now(), gt = hunt.gate;
      Q.teleport(gt.s - 36, -3.5, 3);
      await frames(60);
      await shot('gate');
      Q.teleport(gt.s - 10, 0, 18);
      await until(() => gt.passed, 4000);
      out.rows.push({ map: out.map, mode: out.mode, quest: 'gate_' + hunt.key, kind: 'gate', result: gt.passed ? 'done' : 'failed', how: 'teleport + ride through', secs: +((performance.now() - t0) / 1000).toFixed(1), note: gt.lit ? 'lit' : 'dark' });
    }
    // the result screen with the quest list and the polaroids
    clearInterval(keep);
    if (g.mode === 'story') { Q.teleport(g.finishS - 120, 0, 18); ride(() => null); }
    else if (g.mode === 'three') g.timeLeft = 0.5;
    else g.endFree();
    await until(() => app.state === 'result', 90000);
    stop();
    await frames(60);
    await shot('result');
  } catch (e) {
    out.error = String(e && e.stack || e);
    console.error(e);
  }
  clearInterval(keep);
  console.table(out.rows);
  out.finished = true;
}
