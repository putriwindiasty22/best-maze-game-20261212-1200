# 🏮 Lanternwick — Hedge Labyrinth

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

The hedge labyrinth shifts at dusk. You are its lantern-keeper: carry your light
through leafy corridors, fill in your map as you explore, gather keys and gems,
dodge the patrolling wisps, and reach the glowing EXIT gate before your par time
runs out. Every level the hedge grows bigger, the gates multiply, and more wisps
come out to play.

| Mid-run: maze, EXIT gate, filling map, timed HUD | Title |
| --- | --- |
| ![Lanternwick mid-run](screenshots/1-play.png) | ![Lanternwick title](screenshots/2-start.png) |

## How to play

- **Walk** with `W A S D` or the arrow keys — or **click a corridor** and your
  keeper pathfinds there, leaving lantern breadcrumbs.
- **Map** (right panel) fills in as you explore; you are the gold dot, the EXIT
  gate glows green once seen.
- **Keys** open gates of the same colour. Keys always lie before their gate, so
  every level is solvable — but finding them is the game.
- **Gems** are worth +150 each, tucked into dead ends and side branches.
- **Wisps** patrol the hedge and drift toward your lantern. A touch steals
  **5 seconds** — wrong turns and dawdling cost you.
- **Scoring:** +1000 per level, +6 per second under par, −2 per step. Your run
  is timed and counted in the HUD at all times.
- `P` pause · `R` restart level · `M` mute · `Enter` start / next level.

Levels scale from an 13×9 hedge with one gate up to a 27×19 labyrinth with four
locked gates and six wisps. Mazes are generated fresh from a seed
(`?seed=123` in the URL reproduces one exactly) with braided loops, so there is
always more than one way through — and plenty of ways to get lost.

## Run it

The game is plain static files with no build step and no network requests:

```sh
cd game && python3 -m http.server 8080   # then open http://localhost:8080
```

or simply open `game/index.html` in desktop Chrome. Sound effects are generated
with WebAudio; there are no image, font or audio files.

To hand the entry in (copies `game/` + `screenshots/` and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — page shell and controls
- `game/src/config.js` — tuning: levels, scoring, colours
- `game/src/random.js` — seeded PRNG for reproducible mazes
- `game/src/maze.js` — hedge generation, keys/doors/gems, BFS pathfinding
- `game/src/world.js` — state and rules: movement, wisps, pickups, win
- `game/src/render.js` — canvas drawing: maze, keeper, portal, minimap, HUD
- `game/src/input.js` — keyboard + click-to-pathfind mouse control
- `game/src/audio.js` — generated WebAudio chimes
- `game/src/shots.js` — deterministic staged scenes (`?shot=play&seed=7`)
- `game/src/main.js` — frame loop and button wiring
- `main.ts` — dossier hand-in program; `vendor/makefun-game.ts` is make.fun's library

<sub>Entered on [make.fun](https://make.fun/?ref=j9d1a2d9&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
