# The desert: words (Phase 3, workstream E)

A text-only draft for `src/13_world_desert.js`. Everything below can be pasted into the world file. Wherever the valley has
a key, the key and its shape stay the same. Directions say "north", like the valley. If the desert route runs another way,
change the compass words in `setOut`, `follow` and the arrival lines.

---

## 1. Names

| What | Name | Notes |
|------|------|-------|
| The world (`name`) | **the Long Sand** | "✦ the Long Sand". "Your next journey will take you to the Long Sand." |
| First oasis (start) | **Tamaret** | TAH-ma-ret. A village of palms, a pool, flat roofs and a well. |
| Second oasis | **Ilvesh** | IL-vesh. Smaller and older, half circled by dunes. |
| The caravanserai (wild safe site) | **the Old Caravanserai** | Thick mud walls around a courtyard. The cistern is dry (or holds a little after rain). |
| The goal (site name) | **the Temple of Aveth** | Cut into the red cliff around the spring. |
| The spring | **Aveth** | AH-veth. In the myth she is the spring itself, the last water of the old sea. |

Suggested goal entry: `goal: { label: 'pour your water into the spring', sound: '…' }`. In the ending you give back what you carried.
A soft splash or a low stone hum would suit it better than a bell.

---

## 2. Mythology (code comment)

```js
// The desert's lore: the Long Sand was a sea once. When the sun drank it, its last water, Aveth, ran into the red cliff
// to hide in the dark, and her sigh as she went became Orra, the warm wind. Orra still blows north across the sand and over
// the other sea to the green valleys, looking for rain to bring home. When she finds some, the desert blooms for a day.
// A hawk saw where Aveth went and led the first pilgrims there. They cut the temple around her so the sun could not reach her.
// Pilgrims carry water to the spring, not away from it, and leave a full jar on the way for whoever walks behind them.
// The cairns mark the way; the old wells mark where it used to run. The sand has no far side: keep the cliffs in sight.
```

This fits the valley's lore: there, Orra "is warm and comes from the sea beyond Elsmere". The desert simply lies beyond that sea.

---

## 3. `text`

```js
text: {
  subtitle: 'a pilgrimage to the spring in the red cliffs',
  intro: 'Far across the sand, a temple is cut into the cliffs around a spring.<br>Walk there. Drink when you can, keep out of the noon sun, and rest where there is water.',
  setOut: ['Day 1. You leave Tamaret before dawn, while the sand is still cool.', 'The Temple of Aveth waits in the red cliffs far to the north.'],
  arriveGoal: 'The Temple of Aveth. Somewhere inside, in the dark, water is running.',
  endTitle: 'The water you carried is home again',
  endSub: 'You have reached the Temple of Aveth, at the spring in the cliffs.',
  pilgrim: ['A small caravan comes along the cairns toward you. The driver halts the camels and lifts a hand.',
            '“You’ll hear her before you see her — the spring sings in the rock. Walk at dawn, rest at noon, and never lose the cliffs. The sand has no far side.”'],
  rainbow: 'Where the rain fell, small flowers are opening in the sand. They have been waiting years for this.',
  snow: ['The rain turns to sleet in the cold air.', 'The sleet turns back to rain.'],   // the desert's snowLine should sit out of reach, so these should never show
  follow: ['You follow the cairns north. Look around as you walk; move to take over.', 'You follow the cairns back south.'],
  water: 'Only the oases have water. Fill your skin whenever you can.',
},
```

---

## 4. `weather.msg` and `weather.words`

```js
msg: {
  clear: 'The haze lifts. The sand runs red to the edge of the sky.',
  cloudy: 'Thin high clouds drift over, and the glare softens.',
  rain: 'Rain, here, on the sand. It smells of hot stone. Orra has brought some home.',
  storm: 'The wind is rising and the horizon has turned brown. A sandstorm is coming — find shelter.',
  sandstorm: 'The wind is rising and the horizon has turned brown. A sandstorm is coming — find shelter.',
  mist: 'A pale haze lies over the dunes. The sun comes up through it like a coal.',
  snow: 'Snow, of all things, on the sand. It will not last, but it will be cold.',
  blizzard: 'The wind rises and the snow thickens. Find shelter.',
},
words: { storm: 'sandstorm', sandstorm: 'sandstorm', mist: 'haze' },   // HUD weather word; anything missing keeps the engine word
```

---

## 5. Heat and cold toasts

These match the shapes in `75_player.js`: `words.warmth` = [first warning, serious warning], the `h-warm` hint, and the `gameOver` causes.
A world could override them with something like `text.needs` (names up to B).

```js
// too cold (warmth falls below comfort)
cold:      ['You are getting cold.', 'You are shivering. Find shelter or light a fire.'],
coldHint:  'You are getting cold. Shelter or a fire will warm you, and the sun will come back.',
// too hot (warmth rises above comfort)
hot:       ['The sun is beating down on you. Find shade.', 'Your head is pounding with the heat. Get out of the sun.'],
hotHint:   'You are getting hot, and the heat is drinking your water. Find shade, or rest until the sun is lower.',
// first-time hints (once per journey, via hint())
noonHint:  'The sun is high. Rest through the noon, or walk from shade to shade.',
nightHint: 'The sand gives its heat back to the sky after dark. The night will be freezing.',
shadeHint: 'Shade. The air is cooler at once.',          // the first time you stand in real shade while too hot
// the end of a journey (gameOver causes)
endHeat:   'The heat was too much for you.',
endCold:   'The night cold crept in, and you could not shake it.',
```

A desert dusk hint, if the world can override the generic one: `'The sun is going down. The cold comes quickly here — be somewhere safe.'`

---

## 6. Discoveries

Read in route order, they tell the myth. The jars show the custom of giving water. The dry well shows the way has moved.
The bones are a caravan that strayed. The painting shows the old sea and the hawk. The salt flat is the sea's floor. The statue is Aveth hiding.
The shadow-stone teaches you to walk by the shade. The sandal is the custom at the end.

```js
// The desert's lore: see the comment in section 2.
lore: {
  jars:     { title: 'A cairn of water jars', again: 'look at the jars', text: 'Clay jars stacked into a cairn, most of them cracked and empty. One is still sealed with wax. The custom is old: take what you need, and leave a full jar for whoever walks behind you.' },
  drywell:  { title: 'A dry well', text: 'A ring of stones around a deep, dry throat. Cut into the lintel: <i>THE WATER WENT ON. FOLLOW THE CAIRNS.</i> A stone dropped in falls for a long time, and lands on sand.' },
  bones:    { title: 'Bones in the sand', text: 'The ribs of a camel arch out of a dune like the frame of a boat. A strip of blue cloth has been tied around one of them. The caravans remember the ones that strayed from the cairns.' },
  painting: { title: 'Paintings under a ledge', again: 'rest in the shade', text: 'In the shade of the ledge, in ochre and soot: wavy lines full of fish, and a hawk above them, and people with jars walking toward a cliff. The sand all around was water once.' },
  saltflat: { title: 'A white flat', text: 'A pan of white salt, cracked into plates. Small shells crunch underfoot, far from any sea. At noon it shines like water, always a little farther than you can walk.' },
  statue:   { title: 'A buried statue', again: 'rest in her shade', text: 'A stone woman, buried to her shoulders, her hands cupped in front of her as if to drink, or to give. The caravan folk call her Aveth, the water that hid from the sun. Her shadow is cool.' },
  shadow:   { title: 'The shadow-stone', text: 'A tall pillar on a ring of marked stones. Around its foot: <i>WALK WHILE MY SHADOW IS LONG. REST WHILE IT IS SHORT.</i>' },
  sandal:   { title: 'A pilgrim’s sandal', text: 'A single worn sandal hung on a post by its strap, among dozens of others gone pale in the sun. The old custom: walk the last stretch to Aveth barefoot, so your feet remember the way.' },
},
```

Lines returned by `act` (like the Listening Stone's), for repeat visits or the time of day:

```js
jars:     first ? 'You drink from the sealed jar, and pour the rest into your waterskin.' : 'The jars are empty now. Someone will fill them again.',
saltflat: hour > 10 && hour < 16 ? 'Out on the white, the water is there again, and gone again.' : 'Without the noon sun, it is only salt.',
shadow:   hour > 10.5 && hour < 15.5 ? 'Its shadow is short now, almost gone. Rest.' : 'Its shadow lies long across the marks. Walk.',
painting: '',   // rest: like the bench, '' after the time passes
statue:   '',
```

Building, rewards and placement:

| id | Look (for the mesh) | Reward (gentle, rare) | Route | Off the path |
|----|----------------------|-----------------------|-------|--------------|
| `jars` | A waist-high cairn of stacked clay jars, ochre and terracotta, several cracked, one whole with a pale wax cap. | First visit only: +30 waterskin, or +15 water and +15 skin. Hide the waxed jar afterwards. | early (t ≈ 0.08) | close, ~6 m |
| `drywell` | A low ring of dark stones with a stone lintel on two posts, half drifted over with sand on one side; no bucket. | None (the lore is the reward). | early–middle (t ≈ 0.22) | close, ~10 m, next to the old line of cairns |
| `bones` | Pale curved ribs rising from a dune slope, a skull at one end, a faded blue cloth tied to one rib; a small cactus growing between them. | First visit: +1 cactus fruit from the cactus inside the ribs. | middle (t ≈ 0.35) | off, ~45 m |
| `painting` | A low overhanging rock ledge (deep shade beneath, `cover`), the back wall painted with ochre wavy lines, fish and a hawk. | +20 min rest in the shade; warmth eases toward comfort (shade). | middle (t ≈ 0.45) | off, ~60 m |
| `saltflat` | A flat, bright white pan (~25 m across) of cracked hexagonal plates, a scatter of tiny shells; shimmers strongly at noon. | None. Best seen at noon (shimmer). | middle (t ≈ 0.55) | well off, ~80 m, on flat low ground |
| `statue` | Head, shoulders and cupped hands of a sandstone woman rising from a dune, leaning a little, wind-worn face. Tall enough to cast real shade. | Her shade (via the collider height). Again: +15 min rest, warmth eases toward comfort. | middle–late (t ≈ 0.65) | off, ~50 m |
| `shadow` | A slim stone pillar (~4 m) in the centre of a ring of small marked stones, like a sundial; the shadow falls across the marks. | None; it teaches the dawn and dusk rhythm. | late (t ≈ 0.78) | close, ~8 m |
| `sandal` | A tall weathered post by the path, hung with many small sun-bleached sandals on strings, one darker and newer. | None. | late (t ≈ 0.93), just before the canyon | close, ~4 m |

The old line of cairns could fade out beside `drywell` and bend away from the current route. That would show without words that the road moved.

---

## 7. Arrival lines

The engine says: `` `You reach ${s.name}. A safe place to rest${ctl('rest')}.` `` A per-site `arrive` string (the text before `ctl('rest')`) could replace it:

```js
arrive: {
  ilvesh: 'You reach Ilvesh. Palm shade, a still pool, and a well. A safe place to rest',
  caravanserai: 'The Old Caravanserai. Thick walls, a courtyard out of the wind, and a dry cistern. A safe place to rest',
},
```

Tamaret is the start, so it has no arrival line. If the cistern holds water after rain: `'Rain has gathered in the old cistern. You drink, and fill your waterskin.'`

---

## 8. Ambient life (each only once per journey, all optional)

```js
hawk:    'A hawk circles high above you. They say a hawk once led the first pilgrims to water.',
camels:  'A camel looks down its long nose at you, chewing slowly, unimpressed.',
lizard:  'A lizard darts into the shade of a stone. It knows.',
caravan: 'Far off along the dunes, a line of camels moves slowly against the sky.',   // a distant sighting before the meeting, if the caravan is seen from afar
```

---

## Other small lines the desert will likely need

These are for the engine agents, in case these spots get a world override:

```js
well:      'Cool water from deep in the ground. Your waterskin is full.',               // oasis well (73_actions.js)
pool:      'You kneel at the edge of the pool, drink, and fill your waterskin.',        // oasis pool
dates:     'Dates hang heavy in the palm. You pick a handful.',                         // forage at the oases
cactus:    'You pick a cactus fruit, carefully. It is sweet, and wet inside.',          // forage gather toast
eatCactus: 'You eat a cactus fruit. Sweet, a little sour, and wet.',
noRest:    'There is no shelter here. Rest at an oasis or the caravanserai, or make camp.',
campSand:  'Sand hissed against the tent all night. You slept badly.',                  // camp in a sandstorm (instead of the storm line)
campCold:  'The cold found its way into the tent before dawn, but the fire kept it off.',
fireSand:  'The wind throws sand into the fire, but it catches. Your tent is up.',
beyond:    'There is nothing out here but sand. Turn toward the cliffs.',               // optional, once, far beyond the map edge
```
