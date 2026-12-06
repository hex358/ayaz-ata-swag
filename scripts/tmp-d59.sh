#!/bin/sh
# TEMP debug helper (L60): repeat a short bot run until arch $2 is missed, keep the frame log
AT=${1:-58}; N=${2:-59}
export LOOK_AT=1
export LOOK_JS="(() => { window.__log = []; const tick = () => { try { const a = window.__app, g = a.game, P = g.player, A = g.arches, L = A.levels[A.next - 1]; if (L && L.n === $N) { const G = L.gates[0]; const d = a._botDbg || [0,0,0,0,0,0,'']; window.__log.push([(L.s - P.s).toFixed(1), (P.pos.x - G.x).toFixed(2), 'tgt', (d[0] - G.x).toFixed(2), 'des', d[2].toFixed(3), 'yaw', d[3].toFixed(3), 'st', d[5].toFixed(2), P.state, d[6]].join(' ')); } } catch (e) { window.__log.push('ERR ' + e.message); return; } requestAnimationFrame(tick); }; tick(); return 1; })()"
for i in 1 2 3 4 5; do
  rm -f docs/shots/dbg-log.txt
  out=$(node scripts/arches-look.mjs "http://localhost:5193/?mode=story&autostart=1&bot=1&debug=arch&at=$AT" 11 11 dbg 2>&1 | grep missed)
  echo "run $i: $out"
  case "$out" in *"\"$N@"*) break;; esac
done
