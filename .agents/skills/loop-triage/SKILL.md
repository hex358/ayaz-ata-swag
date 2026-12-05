---
name: loop-triage
description: Refresh the work queue in LOOP.md for the Ayaz Ata game - pull bugs from smoke output and screenshots, drop finished items, order by value for the jury, split anything too big. Used before each loop item.
---

# Loop triage for «Аяз Ата: Шымбулак»

## Work source
- The Queue in `LOOP.md`.
- Failures and console errors from `npm run verify` (`scripts/smoke.mjs` prints them).
- What the screenshots in `docs/shots/` show (open them with Read): empty grey areas, unreadable text, broken models, UI overlapping, anything not cozy.
- `CASE.md` checklist: any MVP line not clearly met is P0.

## Project knowledge the loop must not guess
- Stack: Three.js 0.187 + Vite 8, plain ES modules. Entry `src/main.js` (App: states title/play/pause/interior/result).
- `src/world/Track.js` height/centre-line math (s = −z), `Level.js` placement (story spine + 100 m procedural segments), `World.js` streaming chunks/entities/collisions, `Sky.js`, `FX.js`, `models.js` (all procedural low-poly models), `palette.js`.
- `src/game/Player.js` physics + tricks, `Combo.js` scoring, `CameraRig.js`, `Input.js`, `Interior.js`, `Game.js` rules/story/endings.
- `src/audio/AudioEngine.js` procedural music + sfx. `src/ui/UI.js`, `i18n.js`, `src/style.css`.
- Debug URL params: `?mode=story|three|free&autostart=1&bot=1&debug=finish|short`, `?reset` clears localStorage.
- Off limits without the human: deploy, push, publishing, secrets.
- Pillars: cozy (warm light, soft sound), cute (chibi, puppy, happy NPCs), simple (two buttons on the ground, minimal UI).

## Steps
1. Read `LOOP.md`. Note done, in progress, blocked.
2. Run `npm run verify` if it has not run this pass; collect failures.
3. Drop items already Done/Blocked; merge duplicates.
4. Every new item gets ID, priority and **acceptance criteria a checker can verify** (a screenshot, a number, a smoke assertion).
5. Split anything over ~45 minutes.
6. Order: broken path to the finish first (P0), then what the jury sees in the first minute, then sound and feel, then extras.
7. Write the Queue back. Report the top 3.
