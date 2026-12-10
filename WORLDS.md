# Worlds: implementation backlog

Status: **Phases 0–2 done (2026-12-08); Phase 3 (the desert) next.**

## The idea

Each journey takes place in its own world. The valley is always the first. After you reach a world's shrine (or holy place), the next journey
takes you to a world you haven't walked yet. Every world is a self-contained pilgrimage with its own lore. It uses the same core systems
(walking, food, water, warmth, weather, the clock, safe sites, camp), but each world **pushes a different one to the front**. That is how
this stays "deeper, not wider": no new systems per world unless one is truly unavoidable. Instead, the existing dials are turned differently.

Candidate worlds, in the agreed order:

| # | World | What it pushes to the front | Notes |
|---|-------|-----------------------------|-------|
| 1 | **Valley** (exists) | Everything gently, evenly | The first journey, always |
| 2 | **Desert** | Water; heat by day and cold at night; walking at dawn and dusk | Best fit: nearly all retuning. Chosen to prove the framework |
| 3 | **Morass** or **Forest** | Morass: wet feet and warmth, boiling water. Forest: light, direction, sound | Pick after playing the desert |
| 4 | the other of the two | | |
| 5 | **High plateau / tundra** | Warmth, shelter, whiteouts, short days | Replaces "snowy mountains", which overlaps the valley's upper climb |
| later | **Archipelago** | Wind and sailing | Changes the core verb (walking → sailing). A separate decision once 1–4 are proven |

### Guiding rules (from the user's feedback over time)
- **One world at a time, fully realised.** Five thin worlds are worse than one rich valley.
- **Less is more.** Every addition has to deepen an existing system or the mood.
- Tone stays gentle and meditative. Failure is still game over (the save of that journey is deleted).
- Assets are CC0 or public domain only, with sources recorded in `assets/audio/SOURCES.md`. No personal info in public files.
- Ask before every publish (see NOTES.md → Hosting).

---

## Phase 0: Decisions (confirmed by the user on 2026-12-07)

- [x] **How the next world is chosen:** the valley is always the first world. After that, the next one is always a random world that hasn't been completed yet.
- [x] **What carries over between journeys:** nothing in the inventory. Only the list of walked worlds, and maybe a line in the journal.
- [x] **Replaying:** yes. Once every world is walked, the next one is random among all of them.
- [x] **The goal per world:** each world has its own holy place (e.g. an oasis temple, a sunken bell, a great tree, a cairn), not always a shrine.
  The `WORLD` schema's `goal` therefore carries its own type, model/placement, lore and ending text.

## Phase 1: World-definition refactor (valley stays pixel-identical)

Goal: the engine reads one `WORLD` object instead of valley assumptions scattered through the code. There is **no visible change**. The test
suite proves it: the world layout must be identical, the 8 views pixel-identical, and the 33 gameplay checks must pass.

Where the valley is currently hard-coded:
- `10_world.js`
  - the `baseHeight` terrain shape and `PEAK`
  - the north–south route assumptions (`cxz(z)`)
  - the hand-placed `SITES`
  - ponds, settlements (`HOUSES`, `FOOT`) and the POI layout
- `20_bake.js`
  - the vegetation mix and densities (`veg.round / poplar / bush / rock`)
  - the palette `P`
  - the colour bands by height (dry, rock and snow lines)
- `30_render.js` / `65_paintsky.js`: the painted far ranges and cloud banks, sky colours, and the fog and mist floor
- `60_weather.js`: the `WEATHER` table, the `SCRIPT` for days 1–2, the random weather mix, `WEATHER_MSG`, and the snow line (`snowF` in `90_start.js`)
- `70_state.js`: the `TUNING` table (needs, warmth, the clock), plus the start inventory and position
- `50_places.js` / `76_pois.js`: wells, baskets, the Old Tree, Hollow Rock, the windmill, the shrine, the discoveries and lore text
- `71_sound.js` / `78_ambience.js`: the ambience mix (birds, crickets, owls, water, wind)

Tasks:
- [x] Define a `WORLD` schema. Each part below is a list of fields:
  - **identity:** `id`, `name`, `intro`
  - **terrain:** `size`, `heightFn`, `routeFn`
  - **places:** `sites[]`, `palette`, `bands`, `vegetation`, `settlements`, `pois[]` (with lore)
  - **sky and weather:** `sky`, `weather` (the table, script and random mix), `snowLine`
  - **balance and sound:** `tuning` (overrides on top of the defaults), `ambience`
  - **ending:** `goal` (type, lore, ending text)
- [x] Move all valley data into `src/12_world_valley.js` and make the engine read `WORLD.*`.
- [x] Keep the seeded `rand()` sequence identical for the valley: the order of world generation must not change. The test suite's layout check guards this.
- [x] Add a world selector: a `?world=<id>` URL param for debugging (also available in `?preview`), plus `_game.world`.
- [x] Re-run the full suite: everything must pass with **no** new baseline.

**How it was built (2026-12-07):**
- `10_core.js` (imports, params, noise helpers, the `WORLDS` registry) → `12_world_<id>.js` (one per world, registers `WORLDS.<id>`)
  → `14_world.js` (picks `WORLD` from `?world=`, default valley; seeds `rand()` from `WORLD.seed`; generates terrain, sites, route, ponds, settlements, discovery spots).
- World-specific code is passed as functions the engine calls at the same point as before: `route(site)`, `settle(site)` (villages, wells,
  baskets; returns spots for its props), `buildPlaces(site, spots)` (landmarks; returns `{ animate, goal }`), `vegetation.pick`, `ground`,
  `weather.random`, `discoveries.build/act/restore`. That keeps the `rand()` order, so the valley stays pixel-identical.
- Site fields replace hard-coded ids: `clear` (vegetation keep-out), `ao`, `rockFloor`, `cover` (rock shelter: no rain, muffled sound), `sink`.
- The goal is generic: `WORLD.goal` (label, sound) + `LANDMARKS.goal` (position) + `WORLD.text.arriveGoal/endTitle/endSub`.

**Valley assumptions still in the engine** (updated after the desert):
- `placeAtSite` stands you on the route "north" of a site (`p[1] <= s.z`): assumes the route runs toward −z (the desert also runs north, so still fine).
- ~~The ambience mix~~ is now `WORLD.ambience`; the spring, chimes and Listening Stone hooks are still engine code (guarded by `poi.<id>`, harmless elsewhere).
- ~~The house style~~ is now `WORLD.house`/`WORLD.well`; the colour grading of the painted ranges is still shared (plus `style: 'mesa'`).
- ~~Need warnings~~ are now `WORLD.text.needs`; a few generic hints still mention bread and berries.

Acceptance: the valley is byte-for-byte the same in play. Adding a world means adding one file of data plus any world-specific shader or prop code.

## Phase 2: Journeys and saves (done 2026-12-08)

- [x] Saves keyed per journey: `traveler.save.v2` = `{ v: 2, world, ...state }` and `traveler.walked = [ids]`. A v1 save is migrated as `valley` on load.
- [x] The interruption save (`traveler.suspend.v1`) also records the world.
- [x] End card after the goal: "Your journey is complete", plus a line naming the next world (or, when it's the same world again,
  "One day, perhaps, your feet will bring you back to …"). "Begin the next journey" reloads to the title of the next world, with fresh needs and inventory.
- [x] The title screen shows "Journey N" and the walked worlds as quiet marks (✦ name), not achievements.
- [x] Tests: save round-trip with the world, migration from v1, `nextWorld` logic, ringing the goal, the title marks.

**How it works:** `14_world.js` picks the world before generating it: `?world=` → the interruption save's world → the journey save's world
→ `traveler.next` → `nextWorld(walked)`. The pick is stored in `traveler.next`, so reloads keep it; ringing the goal appends to
`traveler.walked` and stores the next pick. Game over deletes the save and keeps the same world. A save from another world (e.g. after a
`?world=` debug visit) is ignored, not deleted. Until a second world exists, every journey is the valley again.

## Phase 3: The desert (built 2026-12-10, waiting for the user's playthrough)

**Pitch:** a pilgrimage across red and ochre dunes and rock shelves to a temple at a spring in the cliffs. Water is the journey.

Systems, turned (mostly `tuning` overrides):
- **Water:**
  - thirst roughly doubles in daytime heat
  - oases and wells are the safe sites
  - a few dry wells along the way (lore: the old route moved)
  - a waterskin capacity matters
- **Warmth inverted:**
  - midday sun *overheats*: warmth above a comfort band costs water and slows you, so shade under rock or a tent helps
  - nights are freezing, so camp and fire matter
  - built as one engine-wide, two-sided warmth bar with a comfort zone in the middle (the user's choice), with shade from `shadeAt`
- **The clock:**
  - dawn and dusk are the walking hours, and resting through noon becomes a real choice
  - longer, clearer nights with a huge star sky
- **Weather:** mostly clear, with heat shimmer (a post-processing wobble near the horizon), and a **sandstorm** in place of the thunderstorm (low visibility, wind, warmth loss, take shelter). There is no rain, apart from a rare desert rain that brings a short bloom.
- **Food:** scarce. Dates at oases, and rare traders in settlements.
- **Path:** cairns and posts instead of a trodden path. Follow-the-path follows the cairn line. Sand drifts partly hide it.

Content:
- [x] Terrain: dunes (ridged noise aligned to the wind), rock shelves and mesas, a canyon to the goal. Find the route along firm ground.
- [x] Palette and bands: sand, ochre, red rock, dark varnished rock, salt flats. The ground detail (`GROUND_GLSL`) gets a sand channel with wind ripples, which can reuse the snow ripple code.
- [x] Vegetation: palms at oases, scrub and thorn bushes, a few dead trees. No grass, or sparse dry tufts only (the grass system at a low level and coloured dry).
- [x] Settlements: 2 oasis villages (flat-roofed mud-brick houses, awnings), a caravanserai as a wild safe site.
- [x] Sky: a pale hot horizon, deep blue zenith, dust haze. Painted far ranges become mesas.
- [x] Sound: wind over sand (hiss, gusts), rare birds at oases only, insects at dusk, total quiet at night, and a well rope and bucket. All CC0.
- [x] Discoveries and lore: about 8 POIs (a half-buried statue, a dry well with an inscription, bones of a caravan animal, a rock shelter with old paintings, a salt-flat mirage, …) with text telling the desert's mythology of the spring.
- [x] The goal: a temple carved into the cliff, built around a spring. The ending text has its own voice.
- [x] Ambient life: lizards, a hawk circling, camels at the oasis (instead of sheep), the pilgrim equivalent (a lone caravan in the distance).
- [x] Tests: add desert views and desert-specific gameplay checks (heat drains water at noon, the sandstorm toast and shelter, the oasis rest saves).

How it was built and every new `WORLD` field: NOTES.md, "The desert and the engine it needed".
Still open: the caravanserai cistern fills after rain but can't be drunk from; desert birdsong reuses the valley's European recordings; the sand mounds under some discoveries are toon spheres that don't quite match the baked ground; there is no well rope sound.

Acceptance: played start to finish, it feels like a *different pilgrimage*, not a reskin. Water planning and time of day really shape the walk.

## Phase 4: Second new world (morass or forest; decide after playing the desert)

**Morass:**
- wading costs warmth, and boardwalks are the path
- standing water must be boiled at the fire, which deepens cooking: raw water costs a little health or warmth
- mist most mornings and will-o'-wisps at night
- stilt villages and a sunken bell tower as the goal
- frogs and bitterns in the sound

**Forest:**
- the canopy dims the light, and dusk comes an hour early under the trees
- short sightlines, so the map and the path matter more
- food is plentiful (mushrooms, nuts) but warmth is fine
- clearings as safe sites
- the goal is a great tree or a ring of stones
- sound takes the lead: woodpeckers, creaking trunks, and wind in the canopy you hear before you feel

## Phase 5: High plateau / tundra

Warmth dominates. There are shelter huts, whiteouts (the snowfall from `60_weather.js` with heavy wind and fog), short days, and a cairn line as
the path. Reindeer or wild horses take the place of sheep. The goal is a lonely chapel or a standing stone on the high ground.

## Later: archipelago (a separate decision)

A journey by sea between islands. Wind becomes the engine, which suits Windward's "a world shaped by wind" perfectly. Islands are the safe
sites, and fresh water is scarce. It needs new controls (sail trim, rudder), boat physics, a camera and open-water rendering at scale, so it's
basically a second game mode. Only consider it once worlds 1–4 work.

---

## Cross-cutting checklist (per world)
- [ ] `WORLD` data file and any world-specific shaders or props
- [ ] tuning overrides, reviewed against the needs balance
- [ ] weather table and the day 1–2 script
- [ ] palette, ground detail channels, vegetation, painted sky
- [ ] ambience mix with CC0 sounds (recorded in SOURCES.md)
- [ ] 6–10 discoveries with lore, plus the goal and its ending text
- [ ] control-aware hints still make sense (wording per world, if needed)
- [ ] mobile performance check (low quality tier)
- [ ] test views plus world-specific gameplay checks, a new baseline, and the full suite green
- [ ] NOTES.md section, then ask before publishing
