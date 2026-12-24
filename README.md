# solstice-meridian

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/sensitivecontenterror404notfound/solstice-meridian/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/sensitivecontenterror404notfound/solstice-meridian/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

SOLSTICE MERIDIAN — an open world on Kaldur, a deterministic 2400 × 2400 m
procedural land of five contrast biomes: turquoise salt flats, ochre dunes,
emerald steppe, basalt canyon and alpine snowfield. Cross it on foot, ride
thermals on a glider, or drive the all-terrain rover. Light the five
heliostats — one per biome — and their beams converge on the Solstice Ring
floating over the steppe.

Press START EXPEDITION on the title screen (orbiting Meridian Vale).
Controls: WASD/arrows move, drag mouse to orbit, wheel zoom, SHIFT
run/boost, SPACE jump/climb, 1/2/3 or TAB switch walk/glide/rover, E light
a heliostat, talk, or use a fast-travel signpost (Vale gate and every
heliostat foot), M topographic map, J expedition journal (biome and
landmark discoveries, distance by travel mode, highest altitude,
expedition rank and a bearing to the next unrecorded place; the record
persists between visits). The rover auto-rights, collides with
the Vale wall and buildings, goes airborne off ledges, and unsticks itself. Living world:
C pitch/pack camp, F cook venison stew (speed buff), T sleep through dawn /
day / dusk / aurora night, B draw the sun-bow, Q loose an arrow, X crouch
hidden to stalk Solstice Stags along their glowing tracks.

## Run it

```sh
node serve.ts   # or any static server over game/
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=x9jqt966&utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)</sub>

## The world

- **One seeded heightfield, five reliefs.** The same noise is shaped
  differently per biome: mirror-flat salt, rippled dune crests, rolling
  steppe, carved basalt ridges, true alpine peaks, rim mountains closing
  the horizon and a caldera lake at the steppe's edge.
- **Vegetation and waterfalls.** One instanced vertex-colour pipeline
  (wind-sway shader, hero-pocket clusters at the gate, heliostats, lake
  and falls): 645 per-biome trees, 3100 grass tufts, 980 flowers.
  Meridian Falls (Silverveil) drops 56 m in two tiers into a mist pool
  with a cave chest worth +120 SOL; Veridian Falls drops 36 m in the
  canyon. Both are parametric and marked with droplet map icons. A viaduct deck
  crosses the caldera lake with a real support surface for walk/rover.
- **Landmarks you can navigate by.** Each heliostat is a stone pylon with
  eight mirror petals, guardian obelisks and a gold orb; lit, it throws a
  beam to the Ring. A colossal broken arch stands on the salt flats.
- **Three ways to travel.** Walker with swinging limbs and scarf, thermal
  glider that climbs sun-baked rising air, and a six-light rover that
  pitches with the slope.
- **A living world.** The surveyor has a face — calm, focused,
  exhilarated and warm expressions with blinking, breathing and a HUD
  portrait. Solstice Stags with golden antlers graze, alert and flee;
  eagles circle the thermals; three lantern-bearing Meridian Keepers talk.
  Pitch camp under an orange tent, cook stew, sleep into aurora night, or
  hunt with a gravity-arced sun-bow for venison and antlers.
- **Meridian Vale.** A red-brick countryside village (64x64 procedural
  brick, cream trim): 4.8 m wall with walkable wall-walk, brick gate
  posts with halberd guards, Brickhouse Inn (classic room, 25 SOL),
  Harvester Flagon tavern (roast 18, ale 10), Sunforge Outfitter,
  Farmers Market, quest board, 14 villagers, a 5-stage main mission and
  6 side tasks, SOL economy, HP/stamina/XP/LVL, 24-slot inventory (I)
  and quick-equip (4-7). Outside the gate: instanced wheat field with
  scarecrow, pumpkin/cabbage/sunflower rows, split-rail fences, dirt
  road; inside: red gambrel barn, silo, rotating windmill, village well,
  farmhouse chimneys with smoke, and 23 livestock (cows, sheep, hens).
  Flat-shaded Walking-Zombie-2 style: faceted crystal terrain, saturated
  biomes, pastel poster fog, chunky comic RPG HUD, selective ink
  outlines on hero, rover, gate guards, hero tankard and stags, hearth
  smoke, fountain ripples, and a single nearest interaction prompt.
- **Surveyor's HUD.** Compass ribbon with heliostat bearings, topographic
  minimap rendered from the heightfield itself (contour bands + hillshade),
  objective card, and a full topographic map overlay naming every biome.
  Map symbols are 1:1 (square map, equal x/z scale): diamond heliostats,
  house for the Vale, ring for the Solstice Ring, player arrow with a
  camera view cone.

## Module map

| File | Job |
|---|---|
| `game/src/worldHeightfield.js` | Seeded noise, biome weights, `heightAt`, ground colour, sites |
| `game/src/terrainAndSky.js` | Terrain mesh, lake, sky shader, clouds |
| `game/src/vegetationAndFalls.js` | Instanced vegetation (645 trees, 3100 grass, 980 flowers, wind shader), Meridian/Veridian Falls |
| `game/src/heliostatLandmarks.js` | Heliostats + beams, Solstice Ring, salt arch |
| `game/src/playerModes.js` | Walk / glide / rover rigs, vector face panel + poses, movement |
| `game/src/livingWorld.js` | Stags, eagles, keepers, camp, hunt, aurora night |
| `game/src/hudMapAndCompass.js` | Compass, topographic minimap + map, objective HUD |
| `game/src/countrysideVillage.js` | Meridian Vale: brick wall/gate, inn, tavern, outfitter, market, farm, livestock |
| `game/src/meshFactory.js` | Cached mesh/material factory (shared geometry + materials) |
| `game/src/characterAnatomy.js` | 23-joint anatomy rig, face, poses |
| `game/src/expeditionJournal.js` | Expedition journal: biome/landmark discovery, journey statistics, ranks, J panel |
| `game/src/main.js` | Scene, light, input, mission, camera, `?shot=1..4` staging |

## Audit hardening

State-gated actions (no interact while gliding, stance reset on mode
switch), clamped fixed-step shot determinism, camera terrain collision,
swept arrow collision, vegetation exclusion zones with
frustumCulled=false instancing, transparency renderOrder, world bounds,
quest/economy anti-softlock safety valves, usable OWNED quick-slots,
real buff timers, synced sim-time toasts and phase cycle, stag
avoidance/respawn, shadow-follow texel snapping, camp placement
rejection, rescue (R / fall / deep water), and try/catch localStorage
save/restore. Zero console errors in headless verification.
