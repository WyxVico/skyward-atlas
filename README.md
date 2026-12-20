# Skyward Atlas — 48 Rings · 4 Routes · 4 Liveries · 12 Feats · One Runway Home

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/WyxVico/skyward-atlas/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/WyxVico/skyward-atlas/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

[![make.fun bounty](https://img.shields.io/badge/make.fun-best--flight--game-ffd166)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Node](https://img.shields.io/badge/node-22%2B-brightgreen)](#run-it)
[![No build step](https://img.shields.io/badge/build-none%20(static%20files)-blue)](#run-it)

**Skyward Atlas** is a complete chase-view flight game built from scratch in
vanilla JavaScript and Canvas 2D — no engine, no assets, no network requests.
Thread **48 target rings** across **4 routes** (Coastal Dawn, Alpine Dusk,
Night Mail, Storm Courier), drop parachute cargo on glowing targets, ride wind gusts over a
seeded world of **1,000+ placed objects** (3 cities, 4 islands, a lighthouse,
harbour barge, sailboats, wind turbines, pine forests, snow ridge), then land
on a lit runway for a graded touchdown, a star rating and **12 named feats**
(First Thread to Perfect Touchdown). Fly it in **4
liveries** under dawn, sunset, night and storm skies, with a full lit instrument
panel: artificial horizon, airspeed, altimeter, heading, vertical speed,
fuel, throttle, compass strip, speed/altitude tapes and a live atlas minimap.

## Features

- **4 routes × 12 rings = 48 rings**, each route ending in a scored landing
  (PERFECT / SMOOTH / FIRM / ROUGH) with sink-rate and centreline grading,
  time bonus, combo multiplier, dead-centre ring bonuses and 0–3 stars.
- **4 aircraft liveries** (Sunrise Coral, Lagoon Teal, Violet Dusk, Mail Gold)
  on one detailed airframe: swept wings, winglets, twin fan engines, lit
  windows, nav lights and strobes, landing gear, contrails, ground shadow.
- **12 feats** judged from each finished flight (clean sweep, dead-centre
  rings, combo chain, full cargo manifest, perfect touchdown, under par…),
  listed on the results screen.
- **Real flight feel**: throttle, bank-to-turn, pitch/speed trade-off, stall
  with nose-drop and warning, wind gusts (strongest on Alpine Dusk), fuel
  burn, boost, ground/sea collision, cargo ballistics under parachutes.
- **Living world**: coastline and islands, patchwork fields, forests, three
  cities with lit windows and aviation beacons, rotating lighthouse beam,
  boats, turbines, birds, drifting cloud layers, sequenced runway approach
  flashers, PAPI glidepath lights, edge lights and a painted `02` threshold.
- **Synthesised audio** (WebAudio, zero files): prop engine and wind that
  follow throttle and airspeed, ring chimes, cargo whistle, stall warning,
  landing thud and a four-chord pad loop. `M` mutes.
- **Deterministic screenshot scenes** via `?shot=cover|title|night|landing`.

## Controls

| Input | Action |
|---|---|
| ← → / A D | Bank and turn |
| ↑ ↓ / W S | Climb and descend |
| Mouse move | Steer (offset from centre banks and pitches) |
| SHIFT / CTRL | Throttle up / down |
| SPACE | Drop cargo crate |
| B | Boost (burns fuel fast) |
| 1 / 2 / 3 / 4 | Select route |
| Q / E | Cycle livery |
| ENTER / click | Take off / fly again |
| P | Pause |
| M | Mute |
| R | Restart route |
| H | Help overlay |

## Run it

Static files, no build step. Any static server works, e.g. with Node 22+:

```sh
node serve.ts            # serves game/ — then open the printed local URL
```

Or hand the entry in exactly as the grader does:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — page shell; loads `game/src/main.js` as an ES module.
- `game/src/` — one job per file: `config.js` (tunables, liveries, palettes),
  `missions.js` (4 routes, ring courses, landing grades, 12 feats), `world.js` (seeded
  terrain and 1,000+ objects), `physics.js` (flight model, rings, cargo,
  landing), `input.js` (keyboard + mouse), `audio.js` (WebAudio synth),
  `terrain.js` (projector, ground, objects, rings, runway), `aircraft.js`
  (hero aircraft), `hud.js` (instruments, tapes, minimap), `render.js`
  (scene + title/results screens), `shots.js` (screenshot scenes),
  `main.js` (boot and game loop).
- `screenshots/` — 1280×800 renders of the game itself (`1-cover.jpg` first).
- `main.ts`, `serve.ts`, `vendor/makefun-game.ts` — make.fun kit plumbing.

## License

MIT — see [LICENSE](LICENSE).
