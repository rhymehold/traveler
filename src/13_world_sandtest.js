/* ============================ world: sand test (temporary, only with ?world=sandtest) ============================ */
// A small flat-ish patch of sand whose dunes blend into WORLD.endless at the bounds: for testing the endless sand. Not a journey.
if (params.get('world') === 'sandtest') {
  // wind-aligned dunes from sines only, so JS and GLSL agree: ridged crests across the wind, slowly bending, on broad swells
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
  const SAND = [0.86, 0.76, 0.56], V = WORLDS.valley;
  WORLDS.sandtest = {
    id: 'sandtest', name: 'the Sand Test', seed: 424242,
    bounds: { x0: -300, z0: -300, wx: 600, wz: 600, cell: 2.5 },
    centre: z => 0,
    baseHeight: (x, z) => lerp(4 + dunes(x, z) * 0.2, dunes(x, z), smooth(170, 290, Math.max(Math.abs(x), Math.abs(z)))),   // exactly the dunes at the bounds
    endless: { height: dunes, glsl: DUNES_GLSL, sand: SAND },
    sites: [
      { id: 'camp', name: 'the Sand Camp', kind: 'wild', z: 150, off: 0, r: 12, flat: 18 },
      { id: 'stone', name: 'the Standing Stone', kind: 'goal', z: -150, off: 0, r: 10, flat: 14 },
    ],
    start: 'camp',
    goal: { label: 'touch the stone', sound: 'bell' },
    route: site => makePath(site.camp, site.stone, 0, 0, 1.3),
    ponds: [],
    settle: () => ({}),
    pois: [],
    buildPlaces(site) {
      const S = site.stone, st = menhir(1.4, 4.5, 0.9, 3.3); st.position.set(S.x, groundAt(S.x, S.z) - 0.3, S.z); scene.add(shadowed(st)); addCollider(S.x, S.z, 1.0);
      return { goal: { x: S.x, z: S.z, r: 2.2 } };
    },
    forest: () => 0,
    vegetation: { tries: 0, maxH: 999, maxSlope: 1, pick: () => null },
    palette: { ...V.palette, sand: SAND, dirt: [0.78, 0.68, 0.5], yard: SAND },
    ground: () => ({ c: SAND, tall: 0, rk: 0, sn: 0 }),
    sky: V.sky,
    mistFloor: '-100.0',
    snowLine: [1e4, 2e4],
    weather: V.weather,
    tuning: {},
    flocks: [],
    text: { ...V.text, subtitle: 'a test of the endless sand', intro: 'Sand, and more sand.', setOut: ['You set out.'], arriveGoal: 'The stone.', endTitle: 'The stone', endSub: 'You reached the stone.' },
    discoveries: { lore: {}, build: {}, act: {} },
  };
}
