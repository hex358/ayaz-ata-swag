# «Аяз Ата: Шымбулак» — project rules

3D browser game (Three.js + Vite) for the Christmas gamedev hackathon. Case and judging: `CASE.md`. Design: `docs/GDD.md`. Research: `docs/RESEARCH.md`.

- Pillars, checked on every change: **cozy** (warm light, soft sound), **cute** (chibi, puppy, happy NPCs), **simple** (minimal UI, the world explains itself), **calm indie** (pleasant to look at and listen to, no stress, every mode has a reason to play). Direction and work packages: `docs/REDESIGN.md`.
- Colours only from `src/world/palette.js` (CSS tokens in `src/style.css`). Strings only in `src/ui/i18n.js`, always kk + ru + en. No AI-sounding copy.
- Audio: real recorded sounds and music (CC0, CC-BY or public domain only), loaded through `src/audio/AudioEngine.js`, each file credited in README; procedural voices only as fallback (owner's decision 2026-12-06). All other assets: own or CC0/CC-BY with a README credit.
- ≥30 FPS on an integrated-GPU laptop: reuse the two slope PointLights, instancing for repeated props, no per-frame allocations in hot loops.
- Run `npm run dev` to play, `npm run verify` to check (build + headless smoke + screenshots in `docs/shots/`).

## Work loop

This repo runs a loop-engineering work loop.
- State lives in `LOOP.md` (goal, settings, queue, done, blocked, run log). Read it before working on loop items and update it after each one.
- The full self-prompt is `LOOP_PROMPT.md` — paste it into `/loop` or `/goal` to continue after any stop.
- Triage rules: `.claude/skills/loop-triage/SKILL.md`. Maker: `.claude/agents/loop-maker.md` (own worktree). Checker: `.claude/agents/loop-checker.md` (read-only).
- The maker never declares its own work done; only a checker PASS lands a change.
