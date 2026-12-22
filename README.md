# Sunpetal Kart Grand Prix

[![make.fun bounty](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/hanafixampret/makefun-best-kart-racer-20261222/rank.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/hanafixampret/makefun-best-kart-racer-20261222/reward.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)

An original kart racer built for the [make.fun](https://make.fun) best kart
racer game bounty. Eight karts race three laps around the Sunpetal Circuit,
a lagoon track with lantern-lined esses, a grandstand, blossom trees and a
plank shortcut across the hairpin.

## Play

Serve the `game/` folder with any static HTTP server and open `index.html`
in desktop Chrome. The game runs fully offline with no build step and no
external assets; all art is drawn on canvas and all sound is synthesised
with WebAudio.

- Drive: `W A S D` or arrow keys, or hold the mouse to steer
- Drift: hold `SHIFT` while steering, release for a mini-turbo
  (three charge tiers, blue → orange → pink sparks)
- Use item: `E`, `SPACE` or click
- Pause: `P` · Restart: `R` · Mute: `M`

## Features

- 8 distinct karts (you plus 7 AI rivals) on a starting grid, live
  position/lap HUD, standings tower, minimap and speedometer
- Items that create comebacks: Turbo Pepper, Triple Turbo, homing Comet
  Shell, Slip Peel, Lantern Oil slick, Bubble Shield and the Star
  Lantern — trailing racers draw stronger items
- Drift physics with grip, grass slowdown, boost pads, kart collisions
  and hits that spin you exactly once
- A discoverable plank shortcut, rocket starts, lap banners, results
  screen with times and best lap, pause and restart
- Source split by job: `track.js`, `kart.js`, `ai.js`, `items.js`,
  `input.js`, `audio.js`, `render.js`, `main.js`

## Hand-in

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with the
vendored make.fun library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

SPDX-License-Identifier: MIT
