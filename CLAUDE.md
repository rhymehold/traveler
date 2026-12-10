# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Traveler is a slow, contemplative browser game built with three.js and no other framework. Each journey is a pilgrimage through a generated world (the valley first, then the desert or another unwalked world), looking after food, water and warmth. `NOTES.md` is the living design and status doc: the user's decisions, what's built, tuning rationale and hosting. `WORLDS.md` is the backlog for the planned multi-world feature. Read NOTES.md before making design-level changes, and update it when you add or change features.

## Build

```sh
./build.sh
```

- `src/00_head.html`, every `src/*.js` and `src/99_tail.html` are **concatenated in filename order** into a single `<script type="module">` in `traveler.html`. That file loads three.js 0.160.0 from unpkg through an importmap.
- `docs/` is generated from it: `index.html` with the importmap rewritten to the bundled `vendor/three`, the PWA manifest and icons, a service worker stamped with the build time, and `assets/audio`. GitHub Pages serves `docs/` from `main`.
- **Always edit `src/`, never `traveler.html` or `docs/`.** Run `./build.sh` after editing, and commit the built outputs together with the source.

## Tests

The tests are regression tests, and they run against the **built** `docs/`, so build first.

```sh
cd tests && npm install          # playwright-core + pngjs; needs a Chromium (set CHROME=... or `npx playwright install chromium`)
node run.mjs                     # full: valley + desert layouts identical, 15 screenshots pixel-identical, ~76 gameplay checks (~10 min)
node run.mjs logic               # gameplay checks only
node run.mjs baseline            # re-record layout.json + screenshots into tests/baseline/ (git-ignored)
```

- Rendering uses SwiftShader, so it's deterministic: `?test` seeds Math.random and fixes the frame time.
- **Re-record the baseline whenever a change is *meant* to alter the look or the world.** Otherwise, any diff in layout or screenshots is a regression.
- Results go to `tests/out/results.txt`, and screenshots to `tests/out/*.png`.
- There is no single-test selector. To check one thing, add or edit a check in `run.mjs`, or use the `logic` mode.

## URL parameters (for debugging and tests)

- `?preview`: skips the title card. `still=N`: renders N frames and then sets `window._ready`. `nohud`.
- `t=<hour>`, `x=&z=&yaw=&pitch=`, `y=<fly height>`, `weather=clear|cloudy|rain|storm|mist`, `rate=<game min per real sec>`, `wet=0-1`.
- `q=low|medium|high` sets the quality tier. `grass=0-4` sets grass density. `touch` forces touch UI.
- `?debug`: F toggles fly and T adds +1 hour.
- In `preview` or `debug`, `window._game` (defined in `src/90_start.js`) exposes state, player, actions (`eat`, `drink`, `rest`, `makeCamp`, `findInteract`, `placeAtSite`, …) and world data. The tests use it for gameplay checks. Add to it when a new feature needs testing.

## Architecture

- **One module, shared scope.** The parts are not ES modules of their own. Each file sees every top-level `const`/`function` from earlier files. The numeric prefix sets the load order: core → world data → world generation → bake → render → props → places → weather → sky → state/tuning → sound/UI/actions/input/player → POIs, life, ambience, camp → touch/gamepad → `90_start` (main loop, last so earlier files can register per-frame hooks first).
- **Worlds:** each journey's world is a data file, `src/12_world_valley.js` or `src/13_world_desert.js`, which registers `WORLDS.<id>`; a big world may split into `13_world_<id>_*.js` parts that sort after it and add to the same object. `14_world.js` picks `WORLD` (`?world=<id>`, default `valley`), and the engine reads `WORLD.*` for terrain, sites, route, palette, vegetation, sky, weather, texts, discoveries and landmarks. World-specific code is passed in as functions (`route`, `settle`, `buildPlaces`, `house`, `well`, `vegetation.pick`, `ground`, `discoveries.build/act/animate`) that the engine calls at a fixed point. Don't add valley ids like `'hollow'` to engine code: use site fields (`cover`, `rockFloor`, `clear`, `ao`) or a world hook. Every new optional `WORLD` field must default to the valley's current behaviour, so the valley stays pixel-identical. `WORLD.endless` (desert) replaces the world border with endless sand (`32_sand.js`). The list of fields is in NOTES.md ("The desert and the engine it needed"); `WORLDS.md` is the backlog.
- **The world comes from one seeded `rand()` sequence** (`WORLD.seed`; consumed in `14_world`, `20_bake`, `40_props`, `50_places`, the world file's hooks, …). Adding, removing or reordering any `rand()` call that runs at load time, including moving code between files, changes the whole valley, and the layout test will fail. For new randomness that must not disturb the world, use a separate hash, e.g. `hash1` as the snow particles do.
- **Balance numbers all live in `TUNING`** at the top of `src/70_state.js`. Needs run 0–100 and rates are per game hour. Warmth is two-sided: comfort is `TUNING.warmth.comfort` ([35, 65]), 0 is death by cold and 100 death by heat; shade (`shadeAt`, from collider heights `addCollider(x, z, r, h)`) cools. A world overrides numbers with `WORLD.tuning`. 1 real minute = 30 game minutes.
- **Shared shaders:** `30_render.js` holds the shared uniforms `U` and GLSL chunks (`NOISE_GLSL`, `GUST_GLSL`/`gustAt`, `CLOUD_GLSL`, `GROUND_GLSL`). Every toon surface goes through `patchToon` (a MeshToonMaterial `onBeforeCompile` hook) to get cloud shadows, wetness/puddles and ground detail. three's fog chunks are overridden to add valley mist. The ground uses two baked textures: colour, plus `matTex` (R rock, G snow, B path, A yard).
- **Weather/time** (`60_weather`) drives a palette that the painted sky (`65_paintsky`, canvas-painted at load and tinted live), the fog, wind/gusts (grass, trees, wind sound) and the warmth targets all read from.
- **Saves and journeys** (keys at the top of `14_world.js`): `traveler.save.v2` (with `world`) is written only when resting at safe places. `traveler.suspend.v1` is a one-shot interruption save written on pagehide/hidden. Camps never save. Failure (faint from an empty need) is game over and deletes the save. `traveler.walked` lists completed worlds and `traveler.next` the world of the next journey; the world is chosen before generation, so moving to the next journey is a reload.
- **Quality tiers** `Q` live in `30_render.js`: low is the touch default, high the desktop default. The tier is stored in localStorage as `traveler.quality`.
- **Audio:** CC0/public-domain MP3 recordings in `assets/audio` (sources in `SOURCES.md`), with synthesized WebAudio fallbacks when files can't load (e.g. `traveler.html` opened over `file://`). Loudness is set in the `SND` table in `78_ambience.js`.

## Conventions

- **Code style is deliberately compact:** dense lines, one statement group per line. Don't reformat. Prettier was tried and rejected because it doubled the file length.
- Design principle from the user: **"go deeper, not wider."** Challenge feature creep, prefer deepening existing systems, and keep the tone gentle and meditative. "Less is more" applies to ambience too.
- In world-space detail shaders, avoid square-grid hashes (they show as a checkerboard) and big lichen-like blobs.
- New assets must be CC0 or public domain, recorded in `assets/audio/SOURCES.md`. Keep personal info out of public files.

## Publishing

The public repo is `rhymehold/traveler` (the user's personal account; the work account `saizr_roche` stays the active `gh` login). Commits use the repo-local git identity. **Ask before every publish.** To publish: `./build.sh`, commit, then:

```sh
GH_TOKEN=$(gh auth token --user rhymehold) git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push
```
