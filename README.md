# Skyward Courier 苍穹航线

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/dengjunqian2/skyward-courier/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/dengjunqian2/skyward-courier/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

An entry for the make.fun bounty [Make the best flight game](https://make.fun/bounty/best-flight-game-20261219-1200).

**Skyward Courier** is a complete little flight game in a single static
site. Thread a small plane through procedural islands and cloud seas:
ring-run deliveries, checkpoint racing against your own ghost, free
flight star collecting, a stunt show, and a daily route seeded by the
date so every pilot flies the same course. Real flight physics — lift
from airspeed and angle of attack, stall buffet and nose-drop, banked
turns, flaps, gear, ground effect, wind, turbulence and thermals —
under a Canvas 2.5D renderer with gradient skies, cloud seas, lit
runways and a full glass-cockpit HUD. Fully bilingual (中文 / English),
zero assets, zero network requests.

## Play

Open `game/index.html` in a desktop browser — it plays fully offline,
no dependencies, no build step. Progress (pilot level, route stars,
achievements, ghosts, settings) saves automatically in `localStorage`.

## Controls

| Keys | Action |
| --- | --- |
| ↑ / ↓ or W / S | Pitch (pull back to climb by default) |
| ← / → or A / D | Roll — the plane turns by banking |
| Shift / Ctrl | Throttle up / down |
| Space | Brake |
| F | Flaps |
| G | Landing gear |
| C | Camera: chase / cockpit / top-down |
| P / Esc | Pause |
| R | Restart |
| Mouse drag | Steer |

Take off down the runway, follow the HUD target arrow through the
golden rings, then land on the glowing runway: gear and flaps down,
sink rate above −4 m/s, wings level.

## What's inside

- **8 aircraft** — trainer, biplane, seaplane (water landings), mini-jet,
  glider, freighter, stunt plane and night flyer — each with its own
  mass, wing, thrust, stall speed, fuel burn and procedural livery,
  plus a hangar codex with stat bars. Unlocked by pilot level.
- **6 maps** — Dawn Isles, Canyon Corridor, Snowpeak Pass, Desert Oasis,
  Nightfall Harbour, Storm Cloudsea — seeded terrain heightfields,
  towers, windmills, balloons and bird flocks, weather (clear, fog,
  snow, rain, crosswind, turbulence, night) and day/night lighting.
- **36 routes** (6 per map) with shrinking rings, rising wind and star
  ratings from time, completeness, fuel and smoothness.
- **5 modes** — route delivery, checkpoint race with a replayed ghost
  of your best lap, free-flight star collecting, a 120-second stunt
  challenge (rolls, loops, inverted flight, low passes, near misses,
  dive recoveries, combo multiplier), and the date-seeded daily route.
- **Systems** — 30 achievements, flight statistics, pilot XP/levels,
  settings (sensitivity, invert-Y, quality, volume, language, camera
  shake), tutorial, pause and settlement screens.
- **HUD** — airspeed and altitude tapes with stall band, vertical
  speed, compass strip with target bug, attitude indicator, fuel /
  throttle / damage bars, gear and flap state, target arrow with
  distance, ring counter, timer, stall and terrain warnings, minimap.
- **Synthesized WebAudio** — engine (prop and jet timbres), wind,
  ring chimes, alarms, gear clunks, touchdown thumps and fanfares.
- Deterministic screenshot staging via `?shot=1..4`; the captures in
  `screenshots/` are real renders of those scenes.

## Layout

- `game/` — the playable static game (`index.html`, `style.css`, `js/`
  modules: i18n, data, audio, save, physics, world, render, hud,
  menus, main)
- `main.ts` — Node 22 grader entrypoint: copies `game/` +
  `screenshots/` to `MAKEFUN_OUTPUT_DIR` (or `/output`) and writes
  `dossier.json`
- `vendor/makefun-game.ts` — vendored make.fun library, copied unchanged
- `screenshots/` — four real captures (isles ring run, canyon low pass,
  aircraft/map selection, night harbour approach)
- `LICENSE` — MIT

## Verify

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
