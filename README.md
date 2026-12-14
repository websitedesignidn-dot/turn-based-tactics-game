# Banner of the Ashen Vale

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/websitedesignidn-dot/turn-based-tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/websitedesignidn-dot/turn-based-tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Built for the [make.fun best-turn-based-tactics-game bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).

A complete, original turn-based tactics game that plays offline in a desktop
browser from its own static files. Five banner-bearers — knight, archer,
embermage, cleric and lancer — hold a river ford at dusk against the Ashen
Host: seven raiders led by Vharok, the Ashen Warlord. Units act in an
interleaved initiative order shown across the top of the screen; blue tiles
are movement range, red tiles are attack reach, and every blow is priced by
a damage forecast (damage, hit %, crit, counterattack) before you commit.

## Play

```sh
node serve.ts          # then open http://localhost:8080
```

Or serve `game/` with any static file server and open `game/index.html`.
No network requests, no build step, no assets: every unit, tree, ember and
sound is drawn or synthesized in code.

## Controls

- **Mouse / WASD / arrow keys** — move the cursor (path preview follows)
- **Click / Enter** — move to a blue tile, then pick a bracketed target
- **Enter** on the forecast — attack · **Esc** — step back / undo the move
- **E** — wait in place · **Tab** — inspect the next unit
- **P / H** — how-to-play overlay · **M** — mute · **R** — restart

Terrain changes the plan: Duskwood soaks damage and hides you, Ruins soak
more, High Ground hits harder and truer, and the river can only be crossed
at the stone bridges. Archers have a dead zone up close; the embermage's
splash burns foes beside her target; the lancer's flank bonus rewards an
ally standing beside his foe; the cleric mends instead of striking. Kills
earn XP and level-ups. Rout all seven of the host to win — then take the
second map, the Ruins of the Ninth Bell, for a final rank (S/A/B/C).

Extras: `?seed=N` replays a deterministic battle, `?auto=1` runs the
autopilot demo (the same AI plays both sides by the same rules).

## Layout

- `game/index.html` + `game/src/` — the playable game (ES modules):
  `engine.js` pure rules (grid, initiative, forecast, combat — no DOM),
  `data.js` terrain/classes/maps, `ai.js` enemy + autopilot brain,
  `render.js` the canvas painter, `sound.js` procedural WebAudio,
  `shots.js` screenshot staging, `main.js` input/animation shell.
- `main.ts` — hand-in program (Node 22): copies `game/` + `screenshots/`
  to the output directory and writes `dossier.json` via `vendor/`.
- `serve.ts` — tiny local static server for `game/`.
- `screenshots/` — four real renders of the game (cover first).
- `vendor/makefun-game.ts` — the make.fun kit library, copied unchanged.

MIT licensed (see `LICENSE`).
