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
    return 6 + 16 * r * r * r * (0.6 + 0.4 * big) + 10 * big + 1.5 * Math.sin(b * 0.021 + Math.sin(a * 0.017) * 1.5);
  };
  const DUNES_GLSL = /* glsl */`
float outerHeight(vec2 p) {
  float a = p.x * 0.91 - p.y * 0.41, b = p.x * 0.41 + p.y * 0.91;
  float u = a * 0.05 + sin(b * 0.0093) * 1.6 + sin(a * 0.0061 + b * 0.0047) * 2.2, r = 0.5 + 0.5 * sin(u + 0.7 * sin(u));
  float big = sin(a * 0.0042 + 1.3) * sin(b * 0.0057 + 0.4);
  return 6.0 + 16.0 * r * r * r * (0.6 + 0.4 * big) + 10.0 * big + 1.5 * sin(b * 0.021 + sin(a * 0.017) * 1.5);
}`;
  const B = { x0: -600, z0: -1400, wx: 1200, wz: 2800, cell: 2.5 };
  const cxz = z => 70 * Math.sin(z * 0.0019 + 1.1) + 35 * Math.sin(z * 0.0047 + 0.3);   // the old caravan line: firm ground between the dunes
  const CLIFF_Z = -1250;                                                                    // foot of the red cliffs
  const NOTCH_X = cxz(CLIFF_Z), CANYON_Z = -1010;                                           // the temple's cleft; where the canyon's red walls begin
  // mesas far out among the dunes, and a few buttes nearer the way (b: narrower and sheerer; shade in the low sun)
  const MESAS = [{ x: 260, z: 820, r: 70, h: 48 }, { x: -330, z: 180, r: 95, h: 62 }, { x: 300, z: -560, r: 60, h: 40 }, { x: -260, z: -900, r: 80, h: 55 },
    { x: 360, z: 260, r: 40, h: 52 }, { x: -380, z: 760, r: 55, h: 44 }, { x: 410, z: -130, r: 28, h: 58 },
    { x: cxz(1040) + 120, z: 1040, r: 15, h: 32, b: 1 }, { x: cxz(640) - 105, z: 640, r: 13, h: 36, b: 1 }, { x: cxz(-120) - 115, z: -120, r: 19, h: 40, b: 1 }, { x: cxz(-640) + 110, z: -640, r: 14, h: 34, b: 1 }];
  // 0 inside, 1 at the bounds: the world's own shapes fade into the endless dunes so the seam is exact
  const edgeF = (x, z) => smooth(140, 0, Math.min(x - B.x0, B.x0 + B.wx - x, z - B.z0, B.z0 + B.wz - z));
  // distance from the caravan route, once the engine has made it (route() below fills CORR: its segments bucketed by z);
  // the site heights, asked for before the route exists, are all on the route
  let CORR = null; const CB = 40, CMAX = 200;
  const corr = (x, z) => {
    if (!CORR) return 0;
    let best = CMAX; for (const [ax, az, dx, dz, l2] of CORR.get(Math.floor(z / CB)) || []) {
      if (Math.abs(x - ax) > best + 12) continue;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1), d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < best) best = d;
    }
    return best;
  };
  // the canyon: two arms of red rock reaching south from the cliffs, the way between them narrowing and the walls rising toward the temple
  // (near its mouth the arms break up into separate towers; their outer sides fall away in talus to the dunes)
  const canyon = (x, z, pd) => {
    const t = smooth(CANYON_Z, CLIFF_Z + 30, z); if (t <= 0) return 0;
    const w = lerp(70, 22, t) + fbm(x * 0.012 + 4, z * 0.012, 3) * 18, th = lerp(25, 160, t) * (0.75 + 0.6 * clamp(fbm(z * 0.009, x * 0.004 + 2, 2) + 0.5, 0, 1));
    const towers = smooth(0, 0.12, fbm(x * 0.025 + 8, z * 0.025, 2) + t * 0.7 - 0.12);
    return smooth(w, w + 9, pd) * smooth(w + th + 55, w + th, pd) * lerp(10, 82, Math.pow(t, 1.2)) * towers * (0.85 + 0.3 * clamp(fbm(x * 0.03, z * 0.03 + 5, 2) + 0.5, 0, 1));
  };
  const cliffZ = x => CLIFF_Z - fbm(x * 0.008, 7.0, 3) * 25;
  const SAND = [0.86, 0.72, 0.52];
  WORLDS.desert = {
    id: 'desert', name: 'the Long Sand', seed: 3141593,
    bounds: B, centre: cxz,
    baseHeight(x, z) {
      const d = dunes(x, z), pd = corr(x, z);
      // firm gravel corridor along the caravan route, low rock shelves stepping up beside it, dunes rising away from it
      let shelf = 8 + fbm(x * 0.004, z * 0.004, 4) * 6 + Math.max(0, fbm(x * 0.011 + 9, z * 0.011, 3)) * 5;
      const ledge = fbm(x * 0.006 + 21, z * 0.006 - 4, 3);
      shelf += (smooth(0.12, 0.16, ledge) + smooth(0.3, 0.33, ledge)) * 3 * smooth(14, 34, pd);   // terraced shelves with short steep edges, kept off the way
      let h = lerp(shelf, d + 2, smooth(40, 150, pd + fbm(x * 0.006 + 3, z * 0.006, 3) * 50));
      for (const m of MESAS) {   // flat-topped mesas with steep, slightly terraced sides and a talus apron round the foot
        const r = Math.hypot(x - m.x, z - m.z) + fbm(x * 0.02 + m.x, z * 0.02, 3) * (m.b ? 6 : 18); if (r > m.r + 45) continue;
        const k = smooth(m.r + (m.b ? 8 : 22), m.r, r);
        h = Math.max(h, lerp(h, m.h + fbm(x * 0.03, z * 0.03, 2) * 3, k) + Math.floor(k * 3) * 0.6, lerp(h, shelf + 4, smooth(m.r + 45, m.r + 4, r)));
      }
      h = Math.max(h, shelf + canyon(x, z, pd) * (1 + fbm(x * 0.015, z * 0.015, 3) * 0.3));
      // the red cliffs across the north end; the temple sits in a cleft at NOTCH_X, where the face steps back between sheer walls
      const notch = smooth(34, 18, Math.abs(x - NOTCH_X) + fbm(z * 0.05, 3.0, 2) * 4);
      const cz = cliffZ(x) - notch * 14;
      h = Math.max(h, 10 + (95 + fbm(x * 0.01, z * 0.01, 3) * 20) * smooth(cz + 10, cz - 25, z));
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
      CORR = new Map();
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[i + 1], sg = [ax, az, bx - ax, bz - az, (bx - ax) ** 2 + (bz - az) ** 2 || 1];
        for (let k = Math.floor((Math.min(az, bz) - CMAX) / CB); k <= Math.floor((Math.max(az, bz) + CMAX) / CB); k++) (CORR.get(k) || CORR.set(k, []).get(k)).push(sg);
      }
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
    vegetation: { tries: 120000, maxH: 70, maxSlope: 0.6, types: ['palm', 'cactus', 'scrub', 'deadtree'], woodFrom: ['deadtree', 'scrub'], pick(x, z, s) {
      const r = rand(), pond = PONDS.reduce((m, p) => Math.min(m, dist2(x, z, p.x, p.z) - p.r), 1e9), pd = corr(x, z);
      if (pond < 50) return r < 0.17 * smooth(50, 8, pond) ? 'palm' : r < 0.2 ? 'scrub' : null;   // palms crowd round the pools
      if (s > 0.22 && r < 0.012 * smooth(0.22, 0.4, s)) return 'rock';                             // boulders fallen on the talus
      if (pd > 130) return r < 0.0003 ? 'deadtree' : null;                                        // the dunes are nearly bare
      const near = 1 - smooth(25, 110, pd);                                                       // what does grow keeps to the old way
      if (r < 0.0012 + 0.0016 * near) return 'scrub';
      if (r < 0.0016 + 0.0034 * near) return 'cactus';
      if (r < 0.0019 + 0.0038 * near) return 'rock';
      if (r < 0.0021 + 0.0040 * near) return 'deadtree';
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
      dry: [0.8, 0.68, 0.48], gravel: [0.64, 0.54, 0.42], salt: [0.93, 0.9, 0.84], pale: [0.92, 0.82, 0.64], rose: [0.84, 0.6, 0.46], rock: [0.66, 0.42, 0.3], rockD: [0.5, 0.32, 0.24], snow: [0.9, 0.86, 0.8], dirt: [0.74, 0.6, 0.44], yard: [0.78, 0.66, 0.5], snowPath: [0.74, 0.6, 0.44],
    },
    ground(x, z, h, slope, n2) {
      const P = WORLDS.desert.palette, pd = corr(x, z), n1 = clamp(fbm(x * 0.006, z * 0.006, 3) * 1.6 + 0.5, 0, 1);
      let c = mix3(P.sand, P.ochre, smooth(0.3, 0.8, n1) * 0.5);
      c = mix3(c, P.pale, smooth(0.25, 0.6, noise(x * 0.004 + 7, z * 0.004)) * 0.35 * smooth(60, 140, pd));   // paler, wind-sorted sand on the dune crests
      // gravel along the caravan route: darker desert pavement in patches, pebbled close up (the path channel)
      const way = 1 - smooth(30, 120, pd + n2 * 20), patch = smooth(-0.15, 0.25, fbm(x * 0.02 + 5, z * 0.02, 3));
      c = mix3(c, mix3(P.dry, P.gravel, patch), way * 0.75);
      // salt: pale crusts in a few low, flat hollows off the way
      const salt = smooth(0.36, 0.44, fbm(x * 0.008 + 40, z * 0.008 - 11, 3)) * smooth(25, 45, pd) * (1 - smooth(70, 130, pd)) * (1 - smooth(0.05, 0.12, slope));
      c = mix3(c, P.salt, salt * 0.85);
      // the canyon floor: rose sand washed down from the red walls
      c = mix3(c, P.rose, smooth(CANYON_Z + 60, CANYON_Z - 120, z) * (1 - smooth(30, 90, pd)) * 0.6);
      const near = PONDS.reduce((m, p) => Math.min(m, dist2(x, z, p.x, p.z) - p.r), 1e9);
      const green = smooth(26, 5, near + n2 * 4); c = mix3(c, mix3(P.sage, P.deep, smooth(10, 2, near) * 0.6), green * 0.85);   // green only right at the pools
      const rk = clamp(Math.max(smooth(0.55, 0.95, slope + n2 * 0.1), smooth(4, 16, canyon(x, z, pd)) * 0.8), 0, 1), cap = smooth(38, 46, h) * (1 - rk);   // rock faces and the canyon's arms; dark caprock on the mesa tops
      c = mix3(c, mix3(P.rock, P.rockD, clamp(n2 + 0.5 + smooth(60, 110, h) * 0.3, 0, 1)), rk);
      c = mix3(c, P.rockD, cap * 0.45);
      return { c, tall: green * 0.75 * (1 - rk), rk: Math.max(rk, cap * 0.6), sn: smooth(70, 150, pd) * (1 - rk) * (1 - cap) * 0.75, pebbles: way * patch * 0.6 * (1 - salt) };
    },
    /* ---- sky and weather ---- */
    sky: {
      // a clear, deep night full of stars; red dawns and dusks; by day a deep zenith over a pale, hot, white-gold horizon
      keys: [
        { e: -1.0, top: 0x02040f, hor: 0x111830, sun: 0x8aa0d0, si: 0.5, sky: 0x2a3866, gnd: 0x1a1a24, hi: 1.2, cl: 0x3c4668, cs: 0x1a2038 },
        { e: -0.16, top: 0x030614, hor: 0x161c38, sun: 0x8aa0d0, si: 0.5, sky: 0x2e3c6c, gnd: 0x1c1a24, hi: 1.25, cl: 0x46507a, cs: 0x202640 },
        { e: -0.07, top: 0x101a44, hor: 0x5a3450, sun: 0xa070a0, si: 0.0, sky: 0x4a4278, gnd: 0x2e2028, hi: 1.15, cl: 0x9a6070, cs: 0x3a3060 },
        { e: -0.01, top: 0x26306a, hor: 0xe0683e, sun: 0xff6a30, si: 0.0, sky: 0x705a88, gnd: 0x4e3024, hi: 1.2, cl: 0xf08a60, cs: 0x5a4474 },
        { e: 0.07, top: 0x3a5aa4, hor: 0xffa860, sun: 0xff9448, si: 2.2, sky: 0xa898b8, gnd: 0x704a2c, hi: 1.35, cl: 0xffc890, cs: 0x8a7aa0 },
        { e: 0.25, top: 0x3270c8, hor: 0xf8dcae, sun: 0xffd49a, si: 3.2, sky: 0xb4c4dc, gnd: 0x8a6438, hi: 1.55, cl: 0xfff0dc, cs: 0xa8a2bc },
        { e: 0.6, top: 0x1e5cbc, hor: 0xf2e8d2, sun: 0xfff0d8, si: 3.6, sky: 0xbcd0ea, gnd: 0x9a7444, hi: 1.65, cl: 0xffffff, cs: 0xb0b2c8 },
        { e: 1.0, top: 0x1a56b8, hor: 0xf4ecda, sun: 0xfff4e0, si: 3.7, sky: 0xc0d4ec, gnd: 0x9e7846, hi: 1.7, cl: 0xffffff, cs: 0xb0b4cc },
      ],
      // mesas and buttes all round the horizon (painted 'mesa' style); the nearest carries a tall red cliff band that turns to stand behind the
      // real cliffs (mark), so a lost walker can steer by it
      ranges: [{ rx: 3900, rz: 3900, y1: 1300, haze: 0.5, seed: 41, base: 0.14, amp: 0.2, freq: 1.5, order: -1.4, soft: 1, style: 'mesa' },
        { rx: 3150, rz: 3150, y1: 1100, haze: 0.3, seed: 67, base: 0.16, amp: 0.22, freq: 1.2, order: -1.2, style: 'mesa' },
        { rx: 2450, rz: 2450, y1: 900, haze: 0.12, seed: 93, base: 0.185, amp: 0.2, freq: 0.8, order: -1.0, style: 'mesa', mark: { u: 0.75, x: NOTCH_X, z: CLIFF_Z - 40 } }],
      banks: { seed: 22, rx: 3350, rz: 4200, y0: 150, y1: 700 },
      glare: 1, shimmer: 1, stars: 1.8, motes: { day: 0.1, glades: false },
    },
    mistFloor: '7.0',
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
    // measured (clear sky, walking): noon in the sun → 94, in shade → 62, night in the open → 15, a fire → 62; 9h and 15h → 80, 8h and 16h → 66.
    // Heat drinks your water: ~15 an hour at noon in the sun against 7 in the cool hours. Walk at dawn and dusk, rest in shade at noon, keep a fire at night.
    tuning: { warmth: { night: 15, day: 64, sunHeat: 32, shadeCool: 2, heatUp: 9, heatThirst: 0.8 } },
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
      // what the body says about the heat and the cold (72_ui.js NEED_TEXT; anything left out keeps the valley's words)
      needs: {
        cold: ['You are getting cold.', 'You are shivering. Find shelter or light a fire.'],
        coldHint: 'You are getting cold. Shelter or a fire will warm you, and the sun will come back.',
        hot: ['The sun is beating down on you. Find shade.', 'Your head is pounding with the heat. Get out of the sun.'],
        hotHint: 'You are getting hot, and the heat is drinking your water. Find shade, or rest until the sun is lower.',
        noonHint: 'The sun is high. Rest through the noon, or walk from shade to shade.',
        nightHint: 'The sand gives its heat back to the sky after dark. The night will be freezing.',
        shadeHint: 'Shade. The air is cooler at once.',
        dusk: 'The sun is going down. The cold comes quickly here — be somewhere safe.',
        endHeat: 'The heat was too much for you.',
        endCold: 'The night cold crept in, and you could not shake it.',
      },
      // arriving at a safe place (before the rest hint); Tamaret is the start
      arrive: {
        ilvesh: 'You reach Ilvesh. Palm shade, a still pool, and a well. A safe place to rest',
        serai: 'The Old Caravanserai. Thick walls, a courtyard out of the wind, and a dry cistern. A safe place to rest',
      },
    },
    discoveries: { lore: {}, build: {}, act: {} },   // 13_world_desert_pois.js fills these
    buildPlaces(site) {   // 13_world_desert_places.js replaces this stub
      const S = site.temple, st = menhir(1.4, 4.5, 0.9, 3.3); st.position.set(S.x, groundAt(S.x, S.z) - 0.3, S.z); scene.add(shadowed(st)); addCollider(S.x, S.z, 1.0, 4.5);
      return { goal: { x: S.x, z: S.z - 4, r: 2.4 } };
    },
  };
}
