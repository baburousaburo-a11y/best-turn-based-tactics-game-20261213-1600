# Ember Banner

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/baburousaburo-a11y/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/baburousaburo-a11y/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

Turn-based tactics at dusk. Five heroes of the Ember Banner — Mira the Lantern
Knight, Tova the Ember Archer, Sef the Grove Warden, Ilya the Spark Mage and
Ren the Swift Scout — hold a lantern-lit river crossing, race for the Shrine
of First Embers, and face Captain Vex of the Ashen Company in a ruin yard.
Every pine, lantern, hero and foe is drawn from code; every bowstring, blade
and heal chime is synthesised with WebAudio. No images, no audio files, no
libraries, no network.

## How to play

1. **Read the queue** — units act in initiative order (fastest first). The
   turn-order panel on the right shows everyone, who has acted (✓), and who
   is acting now (gold). The Ember Hound and Ren move before almost anyone;
   the Ash Brute lumbers last.
2. **Move** — click a blue tile; the number is its movement cost and the
   dotted path previews the route. Pinewood and Lantern Hills cost 2, the
   Mirror River and Broken Ruins block, the Stone Bridge is the way across.
3. **Forecast, then strike** — click a red-ringed enemy to see damage, hit %,
   crit % and the counterattack before you commit. Click again (or the
   Strike button / Enter) to attack; Esc backs out, and Esc after moving
   undoes the move.
4. **Use terrain** — Pinewood gives +2 DEF and evade, a Lantern Hill adds +1
   range to bows and tomes, the Ember Shrine and Lantern Village heal at the
   start of a unit's turn, and ruins block ranged line of sight.
5. **Spend abilities** — Aegis Guard shields Mira and her neighbours,
   Piercing Shot reaches range 4 through pinewood, Mend restores 13 HP,
   Ember Nova splashes half damage beside its centre, and Smoke Veil lets
   Ren vanish and move again.
6. **Win the objective** — rout the raiders at the crossing, seize the shrine
   (or rout its guards), then defeat Captain Vex. Each victory is graded
   S/A/B/C on rounds against par, survivors, kills and healing, and unlocks
   the next mission.

The Ashen AI scores every tile it could strike from — damage, kills, counter
risk, terrain cover, and target value (it hunts your wounded Warden) — and
advances through cover when no shot is on offer. Press **G** to wash the
enemy danger zone over the board and plan around it.

## Controls

| Input | Action |
| --- | --- |
| Mouse click | Move / forecast / strike / buttons |
| Mouse hover, Arrows / WASD | Move the gold cursor, preview path |
| Enter / Space | Confirm (tile, forecast, menu) |
| Esc / right-click | Cancel forecast, undo move, close help |
| Tab | Inspect the next hero |
| Q | Use the acting hero's ability |
| E | End turn (wait) |
| G | Toggle enemy danger zone |
| H | Help |
| M | Mute |

Add `?seed=N` to the URL to replay the same battle luck — the same seed with
the same orders gives the same hits, crits and counters, which makes a loss
replayable rather than a shrug. Screenshot poses: `?shot=battle`,
`?shot=forecast`, `?shot=enemy`, `?shot=victory` (see `shots.json`).

## Running it

No build step. Serve the `game/` folder with any static server:

```sh
node serve.ts          # then open http://localhost:8080
```

Hand the entry in (copies `game/` + `screenshots/` unchanged and writes
`dossier.json`, the summary the judge reads, beside them):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## What's inside

- `game/index.html` — the page; a 1280×720 canvas scaled to the window.
- `game/src/config.js` — terrain, the five hero classes, six Ashen kinds,
  and the three mission maps and objectives.
- `game/src/state.js` — the DOM-free rules engine: initiative order, Dijkstra
  movement, line of sight, combat forecasts and resolution, abilities,
  win/lose checks and mission rating. Node can import it to playtest.
- `game/src/ai.js` — the Ashen Company: scores every reachable strike,
  advances through cover otherwise; also the hero policy used in playtests.
- `game/src/art.js` — all painting: terrain tiles and every unit silhouette.
- `game/src/render.js` — board overlays, turn-order queue, objective and
  forecast panels, buttons, banners, title/help/victory screens.
- `game/src/input.js` — keyboard and mouse, button hit-testing.
- `game/src/audio.js` — synthesised WebAudio sound effects.
- `game/src/shots.js` — deterministic screenshot poses.
- `game/src/main.js` — orchestration: input flow, enemy sequencing, animation.
- `main.ts` — Node 22 hand-in: copies the game and writes the dossier.
- `vendor/makefun-game.ts` — the kit library, copied unchanged.
- `screenshots/` — four real frames of the game (battle is the cover).
