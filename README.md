# emberline-gp

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/leopad12121/emberline-gp/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/leopad12121/emberline-gp/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Emberline GP is a top-down 2D arcade racing championship: 8 cars, 3 laps, 3 invented circuits (Ember Coast at golden hour, Juniper Hairpins in the mountains, Neon Docks at night) and 3 invented cars with distinct silhouettes and handling. Standing start under a 5-light gantry, slipstream, boost pads, braking-zone chevrons, handbrake drifts that leave skid marks, rubber-banded AI that makes mistakes, and championship points across the three races. Plain HTML + canvas + ES modules, no library, no network — it runs from static files anywhere.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. Arrows / WASD drive, Space is the handbrake, R restarts, P pauses, M mutes. Enter moves through title → car select → track select → countdown → race → results; press C on track select for the full three-race championship.

## How it is built

- `game/src/main.js` — boot, fixed-timestep loop, screen state machine, `?shot=` staging
- `game/src/config.js` — tuning, cars, tracks, palettes
- `game/src/track.js` — Catmull-Rom centreline, curvature, braking zones, boost pads
- `game/src/car.js` — arcade physics: grip, drift, off-track scrub, boost
- `game/src/ai.js` — racing-line drivers, mistakes, overtaking, rubber-banding, slipstream
- `game/src/race.js` — grid, standing start, laps, positions, timing, points
- `game/src/render.js` — canvas drawing: track, cars, particles, camera, HUD, screens
- `game/src/input.js` — keyboard + mouse
- `game/src/audio.js` — synthesised WebAudio sounds (no audio files)
- `game/src/shots.js` — deterministic screenshot staging (real races, fixed seeds)
- `main.ts` — hands the game in: copies `game/` + `screenshots/` and writes `dossier.json`

Everything is invented — tracks, cars, names, art drawn in code, sounds synthesised in code. No real circuits, no licensed cars, no commercial-game art or music.

---

<sub>Entered on [make.fun](https://make.fun/?ref=d5a50dzy&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
