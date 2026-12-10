/* ============================ world: the desert (the Long Sand) ============================ */
// x runs across, z along: the journey starts at the oasis of Tamaret in the south (z ≈ +1250) and ends at the Temple of Aveth,
// cut into the red cliffs in the north (z ≈ -1215). Beyond the bounds the dunes go on forever (WORLD.endless).
// Other parts of this world live in 13_world_desert_*.js (places, discoveries & life, rules & words); they add to WORLDS.desert.
// The desert's lore: the Long Sand was a sea once. When the sun drank it, its last water, Aveth, ran into the red cliff
// to hide in the dark, and her sigh as she went became Orra, the warm wind. Orra still blows north across the sand and over
// the other sea to the green valleys, looking for rain to bring home. When she finds some, the desert blooms for a day.
// A hawk saw where Aveth went and led the first pilgrims there. They cut the temple around her so the sun could not reach her.
// Pilgrims carry water to the spring, not away from it, and leave a full jar on the way for whoever walks behind them.
// The cairns mark the way; the old wells mark where it used to run. The sand has no far side: keep the cliffs in sight.
{
  // wind-aligned dunes from sines only, so JS and GLSL agree exactly: ridged crests across the wind on broad swells
  const dunes = (x, z) => {
    const a = x * 0.91 - z * 0.41, b = x * 0.41 + z * 0.91;
    const u = a * 0.05 + Math.sin(b * 0.0093) * 1.6 + Math.sin(a * 0.0061 + b * 0.0047) * 2.2, r = 0.5 + 0.5 * Math.sin(u + 0.7 * Math.sin(u));
    const big = Math.sin(a * 0.0042 + 1.3) * Math.sin(b * 0.0057 + 0.4);
    return 6 + 13 * r * r * r * (0.6 + 0.4 * big) + 9 * big + 1.5 * Math.sin(b * 0.021 + Math.sin(a * 0.017) * 1.5);
  };
  const DUNES_GLSL = /* glsl */`
float outerHeight(vec2 p) {
  float a = p.x * 0.91 - p.y * 0.41, b = p.x * 0.41 + p.y * 0.91;
  float u = a * 0.05 + sin(b * 0.0093) * 1.6 + sin(a * 0.0061 + b * 0.0047) * 2.2, r = 0.5 + 0.5 * sin(u + 0.7 * sin(u));
  float big = sin(a * 0.0042 + 1.3) * sin(b * 0.0057 + 0.4);
  return 6.0 + 13.0 * r * r * r * (0.6 + 0.4 * big) + 9.0 * big + 1.5 * sin(b * 0.021 + sin(a * 0.017) * 1.5);
}`;
  const B = { x0: -600, z0: -1400, wx: 1200, wz: 2800, cell: 2.5 };
  const cxz = z => 70 * Math.sin(z * 0.0019 + 1.1) + 35 * Math.sin(z * 0.0047 + 0.3);   // the old caravan line: firm ground between the dunes
  const CLIFF_Z = -1250;                                                                    // foot of the red cliffs
  const MESAS = [{ x: 260, z: 820, r: 70, h: 48 }, { x: -330, z: 180, r: 95, h: 62 }, { x: 300, z: -560, r: 60, h: 40 }, { x: -260, z: -900, r: 80, h: 55 }];
  // 0 inside, 1 at the bounds: the world's own shapes fade into the endless dunes so the seam is exact
  const edgeF = (x, z) => smooth(140, 0, Math.min(x - B.x0, B.x0 + B.wx - x, z - B.z0, B.z0 + B.wz - z));
  const SAND = [0.86, 0.72, 0.52];
  WORLDS.desert = {
    id: 'desert', name: 'the Long Sand', seed: 3141593,
    bounds: B, centre: cxz,
    baseHeight(x, z) {
      const d = dunes(x, z), dx = Math.abs(x - cxz(z));
      // firm gravel corridor along the caravan line, low rock shelves, dunes rising away from it
      const shelf = 8 + fbm(x * 0.004, z * 0.004, 4) * 6 + Math.max(0, fbm(x * 0.011 + 9, z * 0.011, 3)) * 5;
      let h = lerp(shelf, d + 2, smooth(45, 170, dx + fbm(x * 0.006 + 3, z * 0.006, 3) * 60));
      for (const m of MESAS) {   // flat-topped mesas with steep, slightly terraced sides
        const r = Math.hypot(x - m.x, z - m.z) + fbm(x * 0.02 + m.x, z * 0.02, 3) * 18;
        const k = smooth(m.r + 22, m.r, r); h = Math.max(h, lerp(h, m.h + fbm(x * 0.03, z * 0.03, 2) * 3, k) + Math.floor(k * 3) * 0.6);
      }
      // the red cliffs across the north end, with the temple's notch in the middle
      const notch = smooth(60, 20, Math.abs(x - cxz(CLIFF_Z)));
      const cz = CLIFF_Z - fbm(x * 0.008, 7.0, 3) * 25 + notch * 0;
      h = Math.max(h, 10 + (95 + fbm(x * 0.01, z * 0.01, 3) * 20) * smooth(cz + 10, cz - 25, z) * (1 - notch * 0.55));
      return lerp(h, d, edgeF(x, z));
    },
    endless: { height: dunes, glsl: DUNES_GLSL, sand: SAND },
    sites: [
      { id: 'tamaret', name: 'Tamaret', kind: 'village', z: 1250, off: 0, r: 40, flat: 52 },
      { id: 'serai', name: 'the Old Caravanserai', kind: 'wild', z: 420, off: 45, r: 14, flat: 24, cover: true },
      { id: 'ilvesh', name: 'Ilvesh', kind: 'village', z: -350, off: -40, r: 34, flat: 44 },
      { id: 'temple', name: 'the Temple of Aveth', kind: 'goal', z: CLIFF_Z + 35, off: 0, r: 13, flat: 20 },
    ],
    start: 'tamaret',
    goal: { label: 'pour your water into the spring', sound: 'bell' },
    route(site) {
      const pts = [];
      pts.push(...makePath(site.tamaret, site.serai, 0, 0, 2.1));
      pts.push(...makePath(site.serai, site.ilvesh, 0, 0, 3.7));
      pts.push(...makePath(site.ilvesh, site.temple, 0, 0, 5.2));
      return pts;
    },
    // oasis pools: the only open water (the engine nudges them clear of the path and the village)
    ponds: [{ z: 1250, off: 72, r: 15 }, { z: -350, off: -100, r: 13 }],
    settle(site) {
      const t = layoutVillage(site.tamaret, 6, []), i = layoutVillage(site.ilvesh, 4, []);
      WELLS.push(spotNear(site.tamaret, 5, 11, FOOT), spotNear(site.ilvesh, 5, 11, FOOT));
      WELLS.forEach(w => FOOT.push({ ...w, r: 2.6 }));
      BASKETS.push(basketBy(t[1]));   // bread only at Tamaret; after that, dates and cactus fruit
      return { houses: { tamaret: t, ilvesh: i } };
    },
    pois: [],   // the discoveries (13_world_desert_pois.js) replace this
    /* ---- ground and vegetation ---- */
    forest: () => 0,
    vegetation: { tries: 120000, maxH: 60, maxSlope: 0.6, types: ['palm', 'cactus', 'scrub', 'deadtree'], woodFrom: ['deadtree', 'scrub'], pick(x, z, s) {
      const r = rand(), oasis = PONDS.some(p => dist2(x, z, p.x, p.z) < p.r + 45), dx = Math.abs(x - cxz(z));
      if (oasis) return r < 0.09 ? 'palm' : r < 0.11 ? 'scrub' : null;
      if (dx > 150) return r < 0.0004 ? 'deadtree' : null;               // the dunes are nearly bare
      if (r < 0.0016) return 'scrub';
      if (r < 0.0024) return 'cactus';
      if (r < 0.0028) return 'rock';
      if (r < 0.0031) return 'deadtree';
      return null;
    } },
    forage: [
      { id: 'dates', host: 'palm', chance: 0.6, label: 'pick dates', name: ['date', 'dates'], desc: 'Sweet and sticky, from the oasis palms.', food: 9, cookedFood: 11, carry: 16, regrowDays: 2, perPick: [4, 7],
        fruit: { colors: [['#8a4a22', 0.6], ['#b0662c', 0.4]], count: 9, size: 0.09, y: [-0.6, 0.5], r: [0.6, 0.1], emissive: 0x1a0800 } },
      { id: 'pears', host: 'cactus', chance: 0.35, label: 'pick cactus fruit', name: ['cactus fruit', 'cactus fruits'], title: 'Cactus fruit', desc: 'Spiny outside, wet and sweet inside.', food: 6, water: 5, cookedFood: 7, carry: 10, regrowDays: 2, perPick: [2, 3],
        fruit: { colors: [['#c2305a', 0.7], ['#e0703a', 0.3]], count: 5, size: 0.1, y: [0, 0.2], r: [0.38, 0.0] } },
    ],
    palette: {
      sand: SAND, wet: [0.62, 0.48, 0.34], sage: [0.6, 0.62, 0.4], yg: [0.68, 0.66, 0.42], deep: [0.4, 0.5, 0.3], ochre: [0.84, 0.6, 0.36],
      dry: [0.8, 0.68, 0.48], rock: [0.66, 0.42, 0.3], rockD: [0.5, 0.32, 0.24], snow: [0.9, 0.86, 0.8], dirt: [0.74, 0.6, 0.44], yard: [0.78, 0.66, 0.5], snowPath: [0.74, 0.6, 0.44],
    },
    ground(x, z, h, slope, n2) {
      const P = WORLDS.desert.palette, dx = Math.abs(x - cxz(z)), n1 = clamp(fbm(x * 0.006, z * 0.006, 3) * 1.6 + 0.5, 0, 1);
      let c = mix3(P.sand, P.ochre, smooth(0.3, 0.8, n1) * 0.5);
      c = mix3(c, P.dry, (1 - smooth(40, 150, dx)) * 0.6);                               // gravel along the caravan line
      const near = PONDS.reduce((m, p) => Math.min(m, dist2(x, z, p.x, p.z) - p.r), 1e9);
      const green = smooth(40, 8, near); c = mix3(c, P.sage, green * 0.8);                // grass only round the oases
      const rk = clamp(smooth(0.55, 0.95, slope + n2 * 0.1), 0, 1);
      c = mix3(c, mix3(P.rock, P.rockD, clamp(n2 + 0.5, 0, 1)), rk);
      return { c, tall: green * 0.7 * (1 - rk), rk, sn: 0 };
    },
    /* ---- sky and weather ---- */
    sky: {
      keys: [
        { e: -1.0, top: 0x060a1c, hor: 0x1a2140, sun: 0x8aa0d0, si: 0.55, sky: 0x2e3c6c, gnd: 0x1a1a24, hi: 1.3, cl: 0x4c5678, cs: 0x232a44 },
        { e: -0.18, top: 0x060a1c, hor: 0x1a2140, sun: 0x8aa0d0, si: 0.55, sky: 0x2e3c6c, gnd: 0x1a1a24, hi: 1.3, cl: 0x4c5678, cs: 0x232a44 },
        { e: -0.02, top: 0x2a3468, hor: 0xd8805a, sun: 0xff7a40, si: 0.0, sky: 0x6a5a8a, gnd: 0x4a3028, hi: 1.2, cl: 0xf09070, cs: 0x5a4a78 },
        { e: 0.08, top: 0x4466aa, hor: 0xf8b070, sun: 0xff9a50, si: 2.1, sky: 0xa09cc0, gnd: 0x6a4a30, hi: 1.35, cl: 0xffcc98, cs: 0x8a80a8 },
        { e: 0.3, top: 0x4a84d0, hor: 0xf6dcb0, sun: 0xffd8a0, si: 3.2, sky: 0xb8c8e0, gnd: 0x80603c, hi: 1.55, cl: 0xfff0dc, cs: 0xa8a4c0 },
        { e: 0.65, top: 0x3a78cc, hor: 0xe8e0cc, sun: 0xfff2dc, si: 3.5, sky: 0xc4d4ea, gnd: 0x86683e, hi: 1.65, cl: 0xffffff, cs: 0xb0b4cc },
        { e: 1.0, top: 0x3a78cc, hor: 0xe8e0cc, sun: 0xfff2dc, si: 3.5, sky: 0xc4d4ea, gnd: 0x86683e, hi: 1.65, cl: 0xffffff, cs: 0xb0b4cc },
      ],
      ranges: [{ rx: 3700, rz: 4500, y1: 1500, haze: 0.7, seed: 41, base: 0.16, amp: 0.4, freq: 1.4, order: -1.4, soft: 1 },
        { rx: 3000, rz: 3900, y1: 1200, haze: 0.5, seed: 67, base: 0.14, amp: 0.38, freq: 2.0, order: -1.2 },
        { rx: 2350, rz: 3250, y1: 900, haze: 0.32, seed: 93, base: 0.12, amp: 0.34, freq: 2.7, order: -1.0 }],
      banks: { seed: 22, rx: 3350, rz: 4200, y0: 150, y1: 700 },
      glare: 1, shimmer: 1,
    },
    mistFloor: '6.0 + vFogWorld.y * 0.0',
    snowLine: [1e4, 2e4],   // never snows
    sun: { tilt: 0.25 },
    flocks: [],
    weather: {
      types: {
        clear: { cover: 0.05, rain: 0, wind: 0.5, fog: 1.2, mist: 0 },
        cloudy: { cover: 0.45, rain: 0, wind: 0.9, fog: 0.8, mist: 0 },
        rain: { cover: 0.9, rain: 0.5, wind: 1.0, fog: 0.25, mist: 0.1 },
        storm: { cover: 0.3, rain: 0, wind: 2.2, fog: 0.1, mist: 0.35, dust: 1 },   // the desert's storm is a sandstorm
        mist: { cover: 0.2, rain: 0, wind: 0.2, fog: 0.45, mist: 0.6 },              // dawn haze
      },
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
      words: { storm: 'sandstorm', sandstorm: 'sandstorm', mist: 'haze' },
      dustCol: 0xc9a26a,
      script: [[0, 'mist'], [8 * 60, 'clear'], [15 * 60, 'cloudy'], [18 * 60, 'clear'], [1440 + 11 * 60, 'storm'], [1440 + 13.5 * 60, 'cloudy'], [1440 + 16 * 60, 'clear']],
      scriptEnd: 1440 * 2,
      random(r, hour, period) {
        if (hour > 4 && hour < 8 && hash1(period + 0.5) < 0.25) return 'mist';
        return r < 0.62 ? 'clear' : r < 0.84 ? 'cloudy' : r < 0.95 ? 'storm' : 'rain';
      },
    },
    // hot noon in the sun (~95), cold nights (~15), shade worth ~30; heat drinks your water twice as fast
    tuning: { warmth: { night: 15, day: 60, sunHeat: 34, shadeCool: 2, heatThirst: 2 } },
    /* ---- words ---- */
    text: {
      subtitle: 'a pilgrimage to the spring in the red cliffs',
      water: 'Only the oases have water. Fill your skin whenever you can.',
      intro: 'Far across the sand, a temple is cut into the cliffs around a spring.<br>Walk there. Drink when you can, keep out of the noon sun, and rest where there is water.',
      setOut: ['Day 1. You leave Tamaret before dawn, while the sand is still cool.', 'The Temple of Aveth waits in the red cliffs far to the north.'],
      arriveGoal: 'The Temple of Aveth. Somewhere inside, in the dark, water is running.',
      endTitle: 'The water you carried is home again', endSub: 'You have reached the Temple of Aveth, at the spring in the cliffs.',
      pilgrim: ['A small caravan comes along the cairns toward you. The driver halts the camels and lifts a hand.',
        '“You’ll hear her before you see her — the spring sings in the rock. Walk at dawn, rest at noon, and never lose the cliffs. The sand has no far side.”'],
      rainbow: 'Where the rain fell, small flowers are opening in the sand. They have been waiting years for this.',
      snow: ['The rain turns to sleet in the cold air.', 'The sleet turns back to rain.'],
      follow: ['You follow the cairns north. Look around as you walk; move to take over.', 'You follow the cairns back south.'],
    },
    discoveries: { lore: {}, build: {}, act: {} },   // 13_world_desert_pois.js fills these
    buildPlaces(site) {   // 13_world_desert_places.js replaces this stub
      const S = site.temple, st = menhir(1.4, 4.5, 0.9, 3.3); st.position.set(S.x, groundAt(S.x, S.z) - 0.3, S.z); scene.add(shadowed(st)); addCollider(S.x, S.z, 1.0, 4.5);
      return { goal: { x: S.x, z: S.z - 4, r: 2.4 } };
    },
  };
}
