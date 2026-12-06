// Trim, level and encode recorded audio into public/audio/ with ffmpeg.
// It only reads local files you already have (licence checked, credited in README);
// it never downloads anything.
//
// usage: node scripts/audio-encode.mjs plan.json
// plan.json: [{ "src": "/abs/path/in.wav", "out": "sfx/puppy-bark.mp3",
//               "start": 0, "end": 1.4, "mono": true, "kbps": 96,
//               "lufs": -18, "fadeIn": 0.005, "fadeOut": 0.05, "loop": 0 }]
//   loop: N > 0 makes a seamless loop: the last N seconds crossfade into the head.
//   lufs: integrated loudness target (music ~ -20, effects ~ -16, beds ~ -24).
import { spawnSync } from 'node:child_process';
import { readFileSync, mkdirSync, statSync } from 'node:fs';
import path from 'node:path';

const plan = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const OUT = path.resolve('public/audio');
let total = 0;

for (const it of plan) {
  const out = path.join(OUT, it.out);
  mkdirSync(path.dirname(out), { recursive: true });
  const start = it.start ?? 0;
  const trim = `atrim=start=${start}${it.end ? `:end=${it.end}` : ''},asetpts=PTS-STARTPTS`;
  const level = `loudnorm=I=${it.lufs ?? -18}:TP=-1.5:LRA=11`;
  let filter;
  if (it.loop) {
    const x = it.loop;
    filter = `[0:a]${trim},asplit=2[a][b];[a]atrim=start=${x},asetpts=PTS-STARTPTS[body];` +
      `[b]atrim=end=${x},asetpts=PTS-STARTPTS[head];[body][head]acrossfade=d=${x}:c1=tri:c2=tri,${level}[out]`;
  } else {
    const len = it.end ? it.end - start : null;
    const fades = [`afade=t=in:d=${it.fadeIn ?? 0.005}`];
    if (len && it.fadeOut) fades.push(`afade=t=out:st=${Math.max(0, len - it.fadeOut)}:d=${it.fadeOut}`);
    filter = `[0:a]${trim},${fades.join(',')},${level}[out]`;
  }
  const args = ['-hide_banner', '-loglevel', 'error', '-y', '-i', it.src, '-filter_complex', filter, '-map', '[out]',
    '-ar', '44100', '-ac', it.mono ? '1' : '2', '-c:a', 'libmp3lame', '-b:a', `${it.kbps ?? (it.mono ? 96 : 128)}k`, out];
  const r = spawnSync('ffmpeg', args, { stdio: 'inherit' });
  if (r.status !== 0) { console.error('FAIL', it.out); process.exitCode = 1; continue; }
  const kb = statSync(out).size / 1024;
  total += kb;
  console.log(`ok ${it.out} ${kb.toFixed(0)} KB`);
}
console.log(`total ${(total / 1024).toFixed(2)} MB (budget 25 MB for public/audio)`);
