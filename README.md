# LANTERNFALL — Relight the Cinder Reach

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/Node-22%2B-brightgreen.svg)](https://nodejs.org/)
[![make.fun bounty](https://img.shields.io/badge/make.fun-best%20space%20exploration%20game-blueviolet.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)

A complete 2D space exploration game, built for the make.fun **"Make the best space exploration game"** bounty. The Cinder Reach went dark when its seven beacon-lighthouses died. You pilot the survey skiff **ISV Firefly**, the last lamplighter — relight all seven beacons before Sol 12 ends, or the Long Dark swallows the Reach.

## How to play

Serve `game/` with any static server and open it in a desktop browser:

```sh
node serve.ts
# then open http://localhost:8080
```

- **WASD / arrows** — thrust. Fuel burns and the ship drifts, so every burn is a decision.
- **Click** — set an autopilot waypoint; the skiff flies itself there.
- **E** — scan a nearby world (2.5 s). Charting finds sites and salvage, and writes the discovery log.
- **F** — dock at a station. Freeport Kestrel refuels free and repairs the hull for 4 LUMEN; the derelict Hollow Saint hides salvage.
- **R** — relight a dark beacon (costs 3 LUMEN). Seven beacons win the Reach.
- **M** — full star chart. **P** pause, **H** help, **Q** sound on/off, **Enter** launch / restart.

Fuel, hull, LUMEN, beacons, charted worlds, the sol clock and the Long Dark's closing ring are all live in the HUD. Scoop plasma at the gas giant Embermaw to refuel — it cooks the hull. Asteroid fields hurt. Solar flares slow scans. The dark closes in every sol.

## What's inside

- `game/index.html` — the page; everything else is a module under `game/src/`.
- `game/src/config.js` — every tuning number in one place.
- `game/src/random.js` — seeded RNG (mulberry32); `?seed=` replays the same Reach.
- `game/src/world.js` — the nine worlds, two stations, seven beacons, asteroid fields, comet and the Long Dark.
- `game/src/ship.js` — thrust, drift, autopilot, fuel, hull, scooping and collisions.
- `game/src/audio.js` — WebAudio-only sounds: engine hum, scan chimes, beacon chords. No audio files.
- `game/src/discoveryLog.js` — the timestamped discovery log.
- `game/src/render.js` — all canvas drawing: space, HUD, log, minimap, chart, title and endings.
- `game/src/input.js` — keyboard and mouse.
- `game/src/shots.js` — `?shot=` presets (title / play / scan / chart / beacon) that drive the real game into screenshot states.
- `game/src/main.js` — the loop, the rules and the state machine.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
- `screenshots/` — four real renders of the game's own code (cover first).

No network anywhere: every script, image and sound is a file under `game/` or made in code. No build step.
