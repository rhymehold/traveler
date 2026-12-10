# Traveler: PoC (started 2026-12-02)

The user's old game idea, built on the Windward art style (`../Windward/`).
**Pitch:** a contemplative pilgrimage on foot to a distant holy site. You manage food, water and warmth.
The challenges are weather, gathering resources, and the distance between safe places.
**Later, out of PoC scope:** side quests and money, a carriage or more carrying capacity, boats and other biomes.

## Decisions made by the user
- Tone: **gentle and meditative**. Failure: **game over** (the save is deleted). Goal: **a simple mountain shrine**.
- Walking must feel slow and the clock must be slow, like a contemplative journey.

## What's built (`traveler.html`, assembled from `src/` by `./build.sh`; always edit src/, then rebuild)
- A valley 3 km long (x across, z along; the start is south at z ≈ +1290, the shrine is north at z ≈ -1270). Route about 3.2 km.
  Safe places: **Elsmere** (village: well, bread basket, inn) → **the Old Tree** (pond nearby) → **Hollow Rock** (rock shelter)
  → **Brindlemoor** (hamlet: windmill, well, bread) → **the Shrine of the Four Winds** (snowy summit, reached by a path spiralling around the mountain; ring the bell to finish).
- Pace: walking 1.9 m/s, Shift 3.0 m/s (tiring), slower uphill. **1 real minute = 30 game minutes** (a day lasts 48 minutes). Start: day 1, 07:30.
- Needs per game hour while walking: food −4.5, water −7 (more when striding or in hot sun); during sleep both drop at 35 %.
  Warmth moves toward a target set by sun height, altitude, cloud/rain/storm, wading, shelter and fire.
  **Warmth is two-sided (Phase 3, engine-wide):** 0 = the cold kills you, 100 = the heat does, comfort is 35–65. Target = air (night 30 ↔ day 60 by sun height)
  − chill (altitude, wading, weather; by day the first 22 points are absorbed, so every cold case is exactly as before) + sunHeat × clear midday sun × (1 − shade) − shadeCool × shade.
  Shelters clamp the target into 55–65, the fire lifts it to at most 62 (less in rain/wind), and it never pushes past comfort. Heat above 65 builds slowly (heatUp 6/h) and is shed fast (22/h);
  heat stress raises thirst (heatThirst). In the valley (sunHeat 8) only a clear midday (≈ 10–14 h) on open low ground drifts just past comfort (≈ 66–67), with no warnings. Warnings at > 72 (hint), > 80, > 93; 100 faints → "The heat was too much for you."
  `shadeAt(x, z, y)` (75_player.js) samples 1/2.5/5/9 m toward the sun against collider columns (`addCollider(x, z, r, h)`, radius max(r, 0.3 h)) and 4–45 m of terrain; `site.cover` = 1, tent = 0.8. Sampled every 0.3 s, smoothed.
  `heatF` (0–1, above comfort) is exposed for the grade pass. HUD: one centred warmth bar, ❄ left / ☀ right, the comfort band in the middle, a marker that drifts out (blue fill cold, red fill hot) and pulses far out.
  Old saves (without `heat: 1`) have warmth clamped to 65 on load.
  If any need is at 0, faintness builds over about 150 real seconds and then the game is over. It recovers when the need is restored.
- Gathering: berry bushes (E, +7 food each), firewood (E, max 6; C lights a fire with 3, lasting 3 game hours), wells and ponds (E, refill water fully),
  village bread baskets (2 loaves per day). 1 = eat (bread +30), 2 = drink from the waterskin (4 sips).
  Berries and wood regrow after a game day.
- R = rest at a safe place: before 16:00 you rest 2 hours, otherwise you sleep until 06:30. Resting **saves** to localStorage (`traveler.save.v1`).
- Weather: the first 2 days are scripted (cloudy 10:30, rain 13:00–15:20, mist on the morning of day 2, storm in the afternoon of day 2), then random in 4-hour periods.
  Weather affects fog distance, the sky, clouds, rain streaks, wind strength (grass, trees, ribbons, windmill), lightning and thunder, and warmth.
- UI: serif HUD (time/weather, needs bars, inventory), contextual hints, M = parchment map with route, sites and player arrow.
  Grade-pass feedback: the screen desaturates and darkens at the edges when faint, and tints blue when cold.
- Sound (WebAudio, no files): wind, rain, footsteps (gravel on the path), thunder, fire crackle, bell. N mutes.

## Life & discoveries (added 2026-12-03, after the user's first short test: "feels great")
- The user asked for ambient sound beyond wind, plus small things to discover off the path.
- `src/75_pois.js`: 13 points of interest with lore (E = look closer; recorded in a **journal** shown beside the map, saved, counted on the end card).
  Cairn (adds your stone), milestone, cold campsite (+2 wood), Listening Stone (hums when wind > 1), leaning statue of Ysmer,
  spring (water source), Mara's bench (+20 min), traveler's grave, shepherd's shelter (+1 bread), wind chimes, keepers' chapel (cracked first bell),
  pilgrim's staff on the mountain, paintings inside Hollow Rock. Layout in `10_world.js` (POI_DEF: route fraction t, offset, side).
- **Lore:** four winds meet at the shrine. Ysmer (north) carries prayers, Calan (east) brings mornings and rain, Orra (south) is warm from the sea, Tes (west) brings storms.
- `src/76_life.js`: sheep flocks at both villages (graze, wander, shy away from the player), a returning pilgrim NPC (day 1, greets you once),
  birds bursting from trees and soaring above, fish rings on ponds, shooting stars, a rainbow after rain, chimney smoke. Butterflies are in the mote shader.
- `src/77_ambience.js`: synthesized birdsong (5 call types, scales with tree density and dawn, none in rain or storm), crickets and owl at night,
  water lapping and droplets near ponds, wells and the spring, wind chimes, the stone's hum, sheep bleats and bells, wing flutter. `updateLife()` runs every frame.
- `90_start.js` holds the main loop (split out so later files can register hooks before the first frame).

## Painted sky (added 2026-12-03, the user chose "generated painted layers" over a static skybox image)
- `src/65_paintsky.js` replaces the sky material: brushed gradient bands, fine brush grain, painted high clouds drifting along the wind,
  and an overcast sheet that thickens with cloud cover and hides the sun and moon.
- Three matte-painted mountain rings (ellipses roughly 2.3–4.5 km out, centred on the valley, so they **parallax** against each other as you walk),
  painted onto canvases at load (slope-following brush strokes, snow caps, a lit ridge line). They're greyscale, tinted live (ridge, body, snow, haze) from the time/weather palette.
- A horizon cloud-bank ring: canvas R channel = density, G = light. Banks appear as cover rises and drift slowly.
- The layers fade out in heavy fog (`rangeU.uVis`). The old flat range ring in 30_render.js was removed.
- Option if the user ever wants real artwork: swap the canvas textures for painted strips (same greyscale + alpha convention).

## Mobile, camp, follow-the-path (added 2026-12-03, leaving the PoC phase)
- **The user's principle: go deeper, not wider.** Challenge feature creep. Agreed reductions: the camp **replaces** the standalone fire;
  cooking is a single "cook a meal" action (no recipes or new ingredients); a camp does **not** save (only safe places do); follow-the-path is optional, and manual walking is the default.
- **Camp** (`78_camp.js`): C / button, needs 3 wood, not inside safe places, not steep or wet. Fades out, then tent + fire + bedroll (+30 min).
  The fire warms within 7 m (less in rain and wind); the tent (5 m) halves the weather chill. At the fire: cook a meal (bread +42, berry +10, versus raw 30 / 7).
  R at camp → sleep. A storm night leaves warmth at 42, rain at 50 (waking warmth is otherwise clamped into comfort, at least 58). The camp is packed in the morning, with **no save**.
  Walking > 22 m away offers "pack up and travel on"; > 45 m packs automatically.
- **Follow the path:** F / button when within 3.5 m of the route. Direction comes from where you face. Any movement input takes over; it stops on leaving the path or arriving at a safe place.
- **Quality tiers** (`30_render.js` `Q`): low (touch default: pixel ratio 0.85, 1024 shadows, 30k grass, no bloom, 30 fps cap, 2048 px sky paintings),
  medium, high (desktop default). Changed via the title or pause card (stored in localStorage `traveler.quality`, reloads), or the URL `?q=`.
- **Touch** (`80_touch.js`, CSS `body.touch`): left-side floating joystick (push far = stride), right-side drag to look, a context action button,
  eat/drink/camp/rest buttons, map ✦ and pause ❙❙, a "turn your device sideways" notice in portrait. `?touch` forces touch mode on desktop.
- **Installable app:** `./build.sh` also writes `docs/` (served by GitHub Pages) (index.html with three.js bundled from `vendor/three`, manifest, service worker, icons from `src/pwa`).
  It must be served over **https** (or localhost) to install and work offline. For example, it is published from `docs/` on GitHub Pages (see below).
  Tested with phone emulation (844×390, touch): starts, touch UI works, the service worker registers.
- **Not yet tested on a real phone:** performance, load time (terrain + sky painting are generated at load, so pre-baking them is the next step if it's slow), and iOS Safari behaviour.

## Saving, bag, controllers (2026-12-03)
- **Saves:** the journey save (`traveler.save.v2` since 2026-12-08, with its world; v1 saves are migrated) is written only when resting at safe places. The **interruption save** (`traveler.suspend.v1`) is written on
  visibilitychange-hidden / pagehide, offered once as "Resume where you left off", and cleared when the game is visible again or a real save happens (so it is never a checkpoint).
  Both also store hints seen, baskets taken, pilgrim met and the cairn stone.
- **Bag (B / bag button / controller B):** the inventory moved off the HUD into a parchment window that pauses time. Eat and drink buttons live there on touch.
- **Controllers** (`82_gamepad.js`, Gamepad API, standard mapping): left stick walk (full push + LT/RT or L3 = stride), right stick look, A act, B bag, X eat, Y drink,
  LB camp, RB rest, D-pad up follow path, View map, Menu pause. Menus: D-pad or stick to choose, A to confirm. `body.pad` hides touch buttons and shows the prompt with controller glyphs.
  Any touch switches back to touch mode. Note: browsers may not count a controller press as a "user gesture", so sound may wait for the first tap or key.
- **Pilgrim** now stops when you meet him, turns to you, waits about 14 s (longer while you stay close), then walks on.
- **Real recordings** replace the synthesized birds, crickets, owl and footsteps (user feedback: the synth versions sounded artificial). CC0/public-domain only, sources and licenses in
  `assets/audio/SOURCES.md` (BigSoundBank + Wikimedia Commons). About 2.7 MB of mono MP3s. Bird and cricket "beds" are laid end to end with 3.5 s overlap (random pick, pan, rate);
  dawn chorus is preferred 5–8:30. Footsteps: 4 grass + 4 gravel single steps cut from walking recordings (steps on the path use gravel), with random pitch and gain.
  The loudness table `SND` in 77_ambience.js levels them. Synth fallbacks remain when files can't load (traveler.html from file://).
  Processing tools (temporary): `/tmp/audiotools/process.mjs` (trim/fade/normalise → MP3) and `steps.mjs` (auto-slice steps). Waveforms were checked visually; nothing was listened to.

## Hosting (2026-12-03)
- Public repo **https://github.com/rhymehold/traveler** (the user's personal account `rhymehold`; NOT the work login `saizr_roche`, which stays the active gh account).
  The game is live at **https://rhymehold.github.io/traveler/** (GitHub Pages from `main` /docs).
- Commits use `rhymehold <340102901+rhymehold@users.noreply.github.com>` (repo-local git config).
- To publish an update: `./build.sh`, commit, then push with the personal token:
  `GH_TOKEN=$(gh auth token --user rhymehold) git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push`
  The service worker cache name changes on every build, so installed copies update on their next online launch.

## Atmosphere round (2026-12-04, user: "birdsong too omnipresent, less is more")
- **Gusts as one field** (`GUST_GLSL` / `gustAt` in 30_render): drives grass waves, tree sway and the wind sound (main wind, leaves in groves, a whistle on high ground).
  Phases `U.uGust` are integrated per frame (90_start), so changes in wind strength never make the waves jump.
- **Cloud shadows** (`CLOUD_GLSL`): soft patches drifting with the wind on every toon surface (via `patchToon`, the MeshToonMaterial onBeforeCompile hook), grass and pond glints.
  Strongest under broken cloud, none at full overcast or night (`U.uCloudShadow`, `uCloudThr` set in updateSky).
- **Valley mist:** three's fog chunks are overridden so every fogged shader adds height mist that pools over the valley floor (floor ≈ 14 m south → 52 m north).
  Sources: mist weather (mist 0.88, fog far now 0.3 instead of 0.045), calm dawns 4:30–9:00, and lightly after rain. Coloured by the horizon and the low sun.
- **Wet world:** `wetness` builds in rain (about 30 min) and dries over 1–2 h (faster in sun and wind). Toon surfaces and grass darken; puddles reflecting the sky on bare,
  flat ground (paths, yards), using the map alpha (grass tallness) plus vertex normal y. Puddles are scattered pools (about 25% of a flat path; one solid sheet
  read as a stream), with a dark soaked rim, a fresnel surface (dark looking down, sky at grazing angles) and small rain rings (about 40 cm cells) while it rains.
- **Ground detail:** a second baked texture `matTex` records what the ground is (R rock · G snow · B trodden path · A village yard). `GROUND_GLSL`
  in 30_render.js paints world-space detail from it: earth gets dusty/damp patches, scuffs, grit and irregular pebbles lit on the sun side with a
  small shadow; yards get worn grass tufts; rock gets Voronoi plates (layered slabs on steep faces, projected on the face), broken seams, strata
  and lichen; snow gets wind ripples across the wind, drifts and rare glints; snow paths are packed and uneven. Fine detail fades out by ~60 m.
  Avoid square-grid hashes (they show as a checkerboard) and big lichen blobs (leopard spots).
- **Snow line:** `snowF = smooth(160, 195, player y)` (Brindlemoor is at 42 m, the shrine at 259 m). Above it the same rain/storm weather falls as
  slow drifting snowflakes (a Points mesh seeded by `hash1`, so the world's `rand()` sequence is untouched), in between it is sleet. Snow is
  nearly silent, doesn't wet the ground, brings no rainbow, and the text says snow/blizzard. A toast marks crossing the line while it falls.
  Warmth is unchanged (snow counts as cold as rain).
- **Birds:** single songs from a random tree 10–55 m away, as a 5–12 s excerpt through an HRTF PannerNode (true 3D, the listener follows the camera),
  then 9–80 s of silence depending on time of day (birdActivity: dawn > morning > evening > midday) and tree density. Beds only for the dawn chorus (5:00–7:45) and a soft woodland murmur deep in groves.
- The test baseline was re-recorded for the new look (2026-12-04).

## Night sky (2026-12-07, user: "too many glowbugs", "stars look jarring")
- **Fireflies** are now few and only in contained places: about 6.5% of the motes (was 70%), and only around ponds (within ~28 m of the shore)
  and in a few meadow glades (low-frequency noise, `glade()` in the mote shader in 60_weather.js). Elsewhere the night is dark.
- **Stars are painted into the sky dome** (`starLayer()` in 65_paintsky.js) instead of 1800 hard point sprites: two layers of soft dabs
  (many faint, few bright) with warm/cool tints and a slow twinkle, plus a faint painted milky band. They fade toward the horizon and are
  hidden by the painted cloud and overcast (`uStars` from night and cover). Each star is kept inside its grid cell (a clipped halo shows as a square).
  The old stars' rand() calls are still drawn in 30_render.js so everything generated afterwards stays the same. Night baseline re-recorded.

## The desert and the engine it needed (Phase 3, 2026-12-10)
The second world, **the Long Sand** (`?world=desert`; journeys pick it after the valley): from the oasis of Tamaret north past the Old Caravanserai and the oasis of Ilvesh,
up a red canyon to the Temple of Aveth at a spring in the cliffs. Water only at the oases; food is dates (oasis palms) and sparse cactus fruit (food and a little water);
noon sun overheats you, nights freeze. Built in three waves of parallel agents; the valley stayed pixel-identical throughout.
- **Files:** `13_world_desert.js` (terrain, sites, route, vegetation and forage, palette and ground, sky, weather, tuning, texts),
  `13_world_desert_places.js` (`house`, `well`, `buildPlaces`: mud-brick houses, wells, caravanserai, temple and stele, cairns, pool rims),
  `13_world_desert_pois.js` (8 discoveries, herds, life, ambience). They sort after the core file and add to `WORLDS.desert`. Words drafted in `design/desert-text.md`.
- **Endless sand** (`WORLD.endless = { height(x, z), glsl, sand }`; `glsl` defines `float outerHeight(vec2 p)` and must equal `height()` exactly, so use sines):
  outside the bounds `groundAt` and the GLSL `hAt` fall back to it, and `baseHeight` must blend into it at the edges. `32_sand.js` draws three nested camera-following grids
  (2 m to ±180 m, 8 m to ±880 m, 32 m to ±4.2 km) that discard inside the bounds; the fine one casts shadows. No grass outside. The player is only clamped in worlds without `endless`;
  painted ranges and banks follow the camera with 15% parallax and clouds wrap around it, so the sand never ends; the map pins your arrow at its edge ("beyond the edge of your map").
  The way back is the sun and the north landmark on the painted horizon.
- **Warmth is a balance (all worlds):** 0 = cold kills you, 100 = heat does, comfort `[35, 65]`, one centred HUD bar (❄ … ☀). The target is night↔day air by sun elevation,
  minus chill (altitude, wading, weather), plus noon sun × (1 − shade) (`sunHeat`, `shadeCool`); shelters and the fire pull you toward comfort instead of up to 100.
  Heat raises thirst (`heatThirst`); the heat game over is "The heat was too much for you." `shadeAt(x, z)` marches toward the sun against collider heights
  (`addCollider(x, z, r, h)`) and the terrain; `site.cover` gives 1, the tent 0.8. Old saves above comfort are clamped to 65. The valley is tuned so overheating is rare.
- **Sky FX** (all default 0/off, the valley uses none): `WORLD.sun.tilt` (0.35), `sky.glare` (sun glow and ghosts in the grade pass), `sky.shimmer` (heat wobble under the horizon;
  its own pass, or inside grade on the low tier), weather types with `dust` (sand particles, ochre haze, dimmed sun), `weather.dustCol`, `weather.words` (HUD weather word, e.g. sandstorm),
  `sky.stars` (night star gain), `sky.motes { day, glades }`, painted ranges with `style: 'mesa'` and `mark: { u, x, z }` (a landmark that turns to stay in line with a place).
- **Forage and vegetation types:** `WORLD.forage = [{ id, host, chance, label, name: [one, many], desc, food, water?, cookedFood, carry, regrowDays, perPick, title?, fruit: {...} }]`
  (the valley has berries on bushes; inventory and saves are keyed by `id`). `VEG_TYPES` (20_bake, meshes in 40_props) adds `palm`, `cactus`, `scrub`, `deadtree`;
  a world lists `vegetation.types`, `vegetation.scale` and `woodFrom`. `text.water` is the waterskin sentence.
- **Places hooks:** `WORLD.house(h)` and `WORLD.well(w)` replace the cottage and well builders (same footprints and fields, so `basketBy` and drinking still work).
- **Life and sound:** `flocks[].kind` (`'sheep'` or `'camel'`); `WORLD.life = { flockTrees, flockTop, soarers, pilgrim: { cloak, hood, camels }, lizards, say }`
  (the hawk, the caravan that replaces the returning pilgrim, basking lizards, one-time lines); `WORLD.ambience = { birdTrees, treeTop, dens, open, grove, songs, crickets, owl, hiss }`
  with the valley's mix as defaults (desert: birds only in the oasis palms, sand hiss, crickets at night); `discoveries.animate(dt, t)` is called each frame.
- **Words:** `text.needs` (cold/hot warnings and hints, noon/night/shade/dusk hints, `endHeat`, `endCold`; valley defaults in `NEED_TEXT` in 72_ui.js) and `text.arrive[siteId]`.
- **Desert terrain and look:** a firm gravel corridor along the way, dunes beyond it running invisibly into the endless sand, terraced shelves, 7 mesas and 4 buttes (noon shade),
  a red canyon from z −1010 narrowing to the temple, which stands in a 14 m recess in the cliff with a 46 m stele on top as the far landmark. Pale crests, pebbles on the way
  (`ground().pebbles`), salt flats, rose canyon floor; ripples and sparkle through the snow channel. Palms only at the pools, scrub and cactus near the way, the dunes almost bare.
- **Desert tuning** (`warmth: night 15, day 64, sunHeat 32, shadeCool 2, heatUp 9, heatThirst 0.8`): walking in the sun targets 94 at noon, 80 at 9h/15h, 66 at 8h/16h, 46 at 7h,
  14.5 at night; 62 in a butte's shade at noon; 86 in a sandstorm at 13h. Dawn and dusk are the walking hours, noon costs water, nights need a fire.
- **Performance (measured on low/medium):** the desert has fewer draws and triangles than the valley; its extra cost was the sand grids. A grid level is skipped when its square
  can't reach past the bounds (`updateSand`), the fine grid casts shadows only within 90 m of the edge and never on low (`Q.sandShadow`), dust is hidden in calm air,
  and medium folds the shimmer into the grade pass like low.
- **Discoveries:** the pilgrims' jars (water once), a dry well, caravan bones (a cactus fruit), a painted rock shelter (shade, cools), a salt flat with a mirage, a half-buried statue
  (shade), a sundial shadow, a lost sandal. The myth: the sun drank the sea; its last water, Aveth, hid in the red cliff, and her sigh became Orra, the warm wind.

## Code structure (refactor 2026-12-03, behaviour unchanged)
`src/` parts are concatenated in filename order into one module (`./build.sh`). Order matters only for code that runs at load:
the world is generated from one seeded random sequence, so moving rand()-consuming code between files changes the valley (the tests catch it).
- `10_core` imports, URL params, seeded `rand()`, noise helpers, the `WORLDS` registry
- `12_world_valley` **everything specific to the valley** (added 2026-12-07, see WORLDS.md Phase 1): terrain, sites, route, ponds, villages,
  vegetation rules, palette, sky colours and painted ranges, weather, snow line, mist floor, texts, discoveries (lore, meshes, actions), landmarks, flocks
- `13_world_desert*` the desert (see above)
- `14_world` picks `WORLD` (`?world=`, default valley) and generates terrain, sites, path, ponds, settlements, discovery spots · `20_bake` vegetation placement, ground colour, normals
- `30_render` quality tiers, renderer, shared uniforms and GLSL (`NOISE_GLSL`, `GLSL`), terrain, grass · `32_sand` endless sand beyond the bounds · `40_props` blob geometry, chunked vegetation (LOD), berries, firewood
- `50_places` cottages, wells, baskets, shared stone shapes, the world's landmarks (`WORLD.buildPlaces`), ponds, campfire · `60_weather` clouds, motes, rain, post-processing, time of day, weather
- `65_paintsky` painted sky dome, matte-painted ranges, cloud banks
- `70_state` **TUNING** (all balance numbers; a world may override them via `WORLD.tuning`), state, player, saves · `71_sound` audio core, footsteps, effects · `72_ui` cards, toasts, HUD, map, bag, endings
- `73_actions` gathering, eating, drinking, resting · `74_input` keyboard and mouse · `75_player` movement, needs
- `76_pois` discoveries · `77_life` herds (sheep, camels), pilgrim or caravan, hawk, lizards, birds, rings, stars, rainbow, smoke · `78_ambience` recordings and synthesized ambience
- `79_camp` camp and follow-the-path · `80_touch` touch controls · `82_gamepad` controllers · `90_start` main loop, debug hooks
- Kept deliberately compact (one statement group per line). Prettier was tried and rejected because it doubled the length.

## Testing
- **Regression suite (in the repo):** `cd tests && npm install && node run.mjs baseline` records the reference (valley and desert layouts + 8 valley and 7 desert screenshots, kept out of git);
  `node run.mjs` compares (world identical, screenshots pixel-identical) and runs ~76 gameplay checks (gathering, eating, discoveries, rest/save, camp, cooking,
  follow path, pilgrim, cold, controller, interruption save/resume, recordings, journeys; desert: noon heat vs shade, cold nights, heat thirst, oasis water, cactus fruit and dates,
  the jars and bones, rest save with `world: 'desert'`, a seamless `groundAt` at the bounds, walking and camping 2 km out, the sandstorm word and toast, the temple ending). Takes about 10 minutes.
  First-time hint toasts show even with `nohud`, so the views avoid the hours and spots where they fire. `?test` makes runs repeatable (seeded Math.random, fixed frame time).
  **Re-record the baseline whenever a change is meant to alter the look or the world.**
- Old ad-hoc scripts: `/tmp/wwtest/shot.mjs` (playwright-core + swiftshader; recreate it if /tmp was cleared, see ../Windward/NOTES.md).
  URL params: `?preview&still=3` plus `t=<hour>`, `x,z,yaw,pitch`, `y=<fly height>`, `weather=rain|storm|mist|cloudy|clear`, `grass=0-3`, `rate=<game min per sec>`, `nohud`, `wet=0-1` (start wetness).
  `?debug` enables F (fly) and T (+1 hour). In preview/debug, `window._game` exposes state for logic tests (`/tmp/wwtest/logic.mjs`, `cold.mjs`).
- Verified headless: all interactions, rest/save, mist after sleep, cold drain at night on the summit, rendering of every site.
- **Not yet verified:** real-GPU frame rate, how mouse and movement feel, audio, and a full playthrough.

## Ideas / next steps
- **Worlds (2026-12-07):** a different world per journey (valley first, then a random unwalked one; desert, morass/forest, plateau; archipelago later).
  Phase 0 decisions, Phase 1 (the `WORLD` refactor, valley pixel-identical) and Phase 2 (journeys, per-world saves, walked marks) are done.
  Phase 3 (the desert) is built (see "The desert" above); next: play it, then Phase 4. Full backlog in `WORLDS.md`.
- Feedback from the user after playing (pace, needs balance, weather frequency).
- People in the villages (simple figures), birds, a stream, cloud shadows, a "rest by the fire" option, a short ending sequence.
- Balance passes: food may still be too easy (the start has 1 bread plus baskets).
