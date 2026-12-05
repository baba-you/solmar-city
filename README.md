# Solmar City — Open-World Crime

A 2D top-down open-world crime game, built from scratch in vanilla JavaScript
(no libraries, no build step, no network requests). An original city, original
characters, original story — nothing from any commercial game.

## The game

You are a driver for hire in **Solmar City**, a sun-soaked coastal town of gridded
avenues, a central park, and a beachfront promenade. Explore on foot or by car,
steal cars, outrun the police, and run jobs for Marco and Rosa.

- **The city**: a 3600×2600 open world — streets, buildings, a park, a beach and
  the sea. Traffic cars follow the roads and brake for each other; pedestrians
  walk the sidewalks and run from speeding cars and gunshots.
- **Driving**: get in any parked car with **E** (stealing one raises the heat),
  drive with **WASD / arrows**, brake and reverse with **S**. Arcade car physics
  with speed-sensitive steering.
- **Wanted level**: 1–5 stars. Stealing cars, running people over and shooting
  raise it; police cars spawn, chase and ram you. Stay quiet and out of sight
  and the heat cools down.
- **Story missions** (press **N** for the next job, **M** for the mission log):
  1. *The Pickup* — grab a package at the docks, deliver it to Rosa's Cafe.
  2. *Heat on the Tail* — three stars on you; reach the South Hideout alive.
  3. *The Collection* — five cash bags hidden around the city, against the clock.
  4. *The Final Run* — one last stash on the promenade, four stars, North Hideout.
- **Side work**: taxi fares (pick up waving passengers with **E**) and time
  trials (press **T**: 3 checkpoints in 90 seconds for $200). Cash pays out and
  is saved, along with story progress, in localStorage.
- **Combat**: aim with the mouse, click to shoot, **Space** to punch.
- **HUD**: minimap with the job marker, wanted stars, cash, health, speed, and
  the current objective. Start screen, pause (**P**), game over / restart.
- **Sound**: fully synthesized WebAudio — engine hum, two-tone sirens, pickup
  blips, gunshots. No audio files.

## How to run

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. Everything runs offline
from `game/` — no build step.

## Screenshots

Deterministic scenes, staged from a fixed seed so they reproduce exactly:

| File | Scene | URL |
| --- | --- | --- |
| `1-cover.jpg` | Police chase — wanted stars, minimap, objective | `?shot=chase&seed=1` |
| `2-drive.jpg` | Driving through the city | `?shot=drive&seed=1` |
| `3-city.jpg` | On foot on the beach promenade | `?shot=city&seed=1` |
| `4-mission.jpg` | The first job in progress | `?shot=mission&seed=1` |

`?shot=start&seed=1` shows the title screen.

## Files

- `game/index.html` — the page shell.
- `game/src/main.js` — boot, loop, screens, save.
- `game/src/world.js` — state and the fixed-step simulation.
- `game/src/city.js` — the city: streets, buildings, park, beach, map queries.
- `game/src/player.js` — on-foot movement, stealing cars, driving physics.
- `game/src/traffic.js` — traffic cars and pedestrians.
- `game/src/police.js` — the wanted level and police chases.
- `game/src/missions.js` — story jobs, taxi fares, time trials.
- `game/src/combat.js` — shooting and punching.
- `game/src/hud.js` — HUD, minimap, mission log.
- `game/src/render.js` — all drawing, including the screens.
- `game/src/audio.js` — synthesized WebAudio sound.
- `game/src/input.js` — keyboard and mouse.
- `game/src/shots.js` — deterministic screenshot scenes.
- `game/src/config.js` — tuning and palette.
- `game/src/random.js` — seeded random source.
- `main.ts` — hands the entry in (copies `game/` and `screenshots/`, writes
  `dossier.json` with the vendored `vendor/makefun-game.ts`).
- `serve.ts` — a tiny static server for local play.

## License

MIT — see LICENSE.
