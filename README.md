# makefun-kart-racer
[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/rengorengoku-a11y/makefun-kart-racer/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/rengorengoku-a11y/makefun-kart-racer/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

# PARTSWAP GP

**Every item hit swaps a part of your kart — engine, tires or wing — with the kart you hit, so you gradually drive like the racers you stole from.** Steal BORO's blue engine and your top speed jumps; lose your tires to TINY and the kart suddenly grips like his. Parts wear their donor's colour on the kart and in the HUD chips, so the whole grid's builds visibly shuffle every lap.

A complete top-down kart racer in plain HTML/CSS/JavaScript canvas, no assets and no network: **8 racers, 3 tracks, 8 item types, 3 laps**, drift mini-turbos, a signposted dirt shortcut on every circuit, minimap, live standings, lap counter, countdown grid start, pause/restart, results table, and WebAudio oscillator sound (engine hum included).

- **Tracks:** Verdant Vale GP (meadows + grandstand), Ember Dunes Circuit (desert esses), Moonlit Harbor Loop (dusk docks) — each with its own shortcut.
- **Items:** Turbo Tonic, Seeker Spark, Triple Sparks, Slick Blob, Bubble Shield, Comet Crown, Static Storm, Part Magnet. Rolls are comeback-weighted: leaders get defence, trailers get fireworks.
- **Rivals:** 7 AI drivers with racing lines, drift decisions, sensible item timing and gentle rubber-banding.
- **Feel:** velocity-split grip physics, drift charge → mini-turbo on release, hits spin exactly once, boost flames, skid marks, dust and confetti.

## Run it

Serve the `game/` folder with any static server and open it in desktop Chrome, e.g. `python3 -m http.server -d game 8000`, then visit the local address it prints. It also plays fully offline.

- **Drive:** Arrow keys / WASD (or hold the mouse on the canvas to steer)
- **Drift:** Shift (release at full charge for a mini-turbo)
- **Item:** Space · **Pause:** P · **Restart:** R · **Mute:** M · **Pick track:** 1–3 or click

Source is split one job per file under `game/src/`: `track.js` (circuits, spline, shortcuts), `karts.js` (racers, swappable parts, physics), `items.js` (pickups, projectiles, the hit→swap path), `ai.js` (rival drivers), `render.js` (painted circuit + karts), `hud.js` (HUD, menu, results), `input.js`, `audio.js`, `main.js` (race orchestration).

Hand-in: `node main.ts` copies `game/` and `screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` via the vendored `buildDossier`.

<sub>Entered on [make.fun](https://make.fun/?ref=alvin-re&utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
