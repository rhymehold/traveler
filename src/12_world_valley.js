/* ============================ world: the valley ============================ */
// x runs across the valley, z along it: the journey starts in the south (z ≈ +1300) and ends in the north (z ≈ -1270).
// Everything here is data or world-specific code that the engine calls at a fixed point, so the order of rand() calls stays the same.
{
  const cxz = z => 85 * Math.sin(z * 0.0021 + 0.5) + 45 * Math.sin(z * 0.0053 + 2.0);   // valley centre line
  const PEAK = { x: cxz(-1270), z: -1270 };
  const SPIRAL_R0 = 215;
  WORLDS.valley = {
    id: 'valley', name: 'the Valley', seed: 7041988,
    bounds: { x0: -500, z0: -1500, wx: 1000, wz: 3000, cell: 2.5 },
    centre: cxz, peak: PEAK,
    baseHeight(x, z) {
      const dx = Math.abs(x - cxz(z));
      let h = 14 + fbm(x * 0.0035, z * 0.0035, 5) * 24 + fbm(x * 0.012 + 30, z * 0.012, 3) * 3;
      h += clamp((400 - z) / 1700, 0, 1) * 38;                                     // the valley climbs gently north
      const w = smooth(150, 420, dx + fbm(x * 0.004 + 5, z * 0.004, 3) * 90);       // valley walls
      const ridge = 1 - Math.abs(noise(x * 0.006 + 7, z * 0.006 + 3));
      h += w * (130 + ridge * ridge * 120 + fbm(x * 0.011, z * 0.011, 3) * 50);
      h += smooth(-1340, -1490, z) * 230 + smooth(1380, 1495, z) * 110;            // closed ends
      const md2 = (x - PEAK.x) ** 2 + (z - PEAK.z) ** 2;
      h += 205 * Math.exp(-md2 / (2 * 150 * 150));                                  // the holy mountain
      return h;
    },
    // Safe places along the way. x defaults to the centre line + off; sink lowers the flattened ground; clear = vegetation keep-out radius
    // (default 0.8 × flat); ao = baked shade under a big landmark; rockFloor = [outer, inner] radius of bare rock ground; cover = under rock (rain and storm sound muffled, no rain falls).
    sites: [
      { id: 'elsmere', name: 'Elsmere', kind: 'village', z: 1290, off: 0, r: 40, flat: 50 },
      { id: 'oldtree', name: 'the Old Tree', kind: 'wild', z: 640, off: 55, r: 15, flat: 22, clear: 20, ao: { r: 20, k: 0.45 } },
      { id: 'hollow', name: 'Hollow Rock', kind: 'wild', z: -60, off: 160, r: 8, flat: 16, ao: { r: 10, k: 0.5 }, rockFloor: [12, 6], cover: true },
      { id: 'brindle', name: 'Brindlemoor', kind: 'village', z: -760, off: -45, r: 34, flat: 42 },
      { id: 'shrine', name: 'the Shrine of the Four Winds', kind: 'goal', x: PEAK.x, z: PEAK.z, off: 0, r: 13, flat: 18, sink: 1 },
    ],
    start: 'elsmere',
    goal: { label: 'ring the bell', sound: 'bell' },
    route(site) {
      const spiralStart = { x: PEAK.x, z: PEAK.z + SPIRAL_R0 }, pts = [];
      pts.push(...makePath(site.elsmere, site.oldtree, 0, 0, 1.3));
      pts.push(...makePath(site.oldtree, site.hollow, 0, 0, 4.1));
      pts.push(...makePath(site.hollow, site.brindle, 0, 0, 2.7));
      pts.push(...makePath(site.brindle, spiralStart, 0, 0, 5.5));
      for (let i = 0; i <= 64; i++) {                                    // one turn up around the mountain
        const t = i / 64, a = Math.PI / 2 - t * Math.PI * 2, r = lerp(SPIRAL_R0, 6, Math.pow(t, 0.85));
        pts.push([PEAK.x + Math.cos(a) * r, PEAK.z + Math.sin(a) * r]);
      }
      return pts;
    },
    ponds: [{ z: 990, off: -60, r: 11 }, { z: 612, off: 88, r: 12 }, { z: 300, off: -45, r: 9 }, { z: -390, off: 50, r: 11 }, { z: -1010, off: 70, r: 8 }],
    // villages, wells and bread baskets; returns world-specific spots for the props built later
    settle(site) {
      const mill = spotNear(site.brindle, 20, 30, []);
      FOOT.push({ ...mill, r: 6 });
      const els = layoutVillage(site.elsmere, 7, []), bri = layoutVillage(site.brindle, 3, [mill]);
      WELLS.push(spotNear(site.elsmere, 5, 11, FOOT), spotNear(site.brindle, 5, 11, [...FOOT, { ...mill, r: 8 }]));
      WELLS.forEach(w => FOOT.push({ ...w, r: 2.6 }));
      BASKETS.push(...[els[1], bri[1] || bri[0]].map(basketBy));
      site.hollow.open = Math.atan2(cxz(site.hollow.z) - site.hollow.x, 0);   // Hollow Rock opens toward the valley centre
      return { mill };
    },
    // discoveries: route fraction t, distance off the path, side; `at` places one at a site
    pois: [
      { id: 'cairn', t: 0.035, off: 30, side: 1, r: 3 }, { id: 'milestone', t: 0.1, off: 4, side: -1, r: 1.5, minPath: 2.5 },
      { id: 'camp', t: 0.17, off: 55, side: -1, r: 4 }, { id: 'listening', t: 0.3, off: 70, side: 1, r: 3, high: true },
      { id: 'statue', t: 0.36, off: 50, side: -1, r: 5 }, { id: 'spring', t: 0.49, off: 45, side: -1, r: 4 },
      { id: 'bench', t: 0.55, off: 60, side: 1, r: 6, high: true }, { id: 'grave', t: 0.6, off: 32, side: -1, r: 3 },
      { id: 'shepherd', t: 0.645, off: 70, side: -1, r: 6 }, { id: 'chimes', t: 0.71, off: 55, side: 1, r: 4 },
      { id: 'chapel', t: 0.79, off: 48, side: -1, r: 8, maxSlope: 0.45 }, { id: 'staff', t: 0.9, off: 22, side: 1, r: 2, maxSlope: 0.85 },
      { id: 'paintings', at: 'hollow', r: 2, inside: true },
    ],
    /* ---- landmarks (called from 50_places.js; keep the rand() calls in this order) ---- */
    buildPlaces(site, { mill: millSpot }) {
    const OLD = site.oldtree, HOLLOW = site.hollow, SHRINE = site.shrine;
    const sails = new THREE.Group(), bell = new THREE.Group();
    // ---- the Old Tree by the pond
    {
      const tree = new THREE.Group(); tree.position.set(OLD.x, groundAt(OLD.x, OLD.z) - 0.5, OLD.z); tree.scale.setScalar(1.35);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.3, 15, 12, 4), barkMat); trunk.position.y = 7.5; tree.add(trunk);
      const flare = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.6, 2.6, 12), barkMat); flare.position.y = 1.0; tree.add(flare);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + rand() * 0.5, root = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), barkMat);
        root.scale.set(2.6, 0.7, 0.9); root.rotation.y = -a; root.position.set(Math.cos(a) * 3.0, 0.3, Math.sin(a) * 3.0); tree.add(root); }
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.4, len = 9 + rand() * 3, b = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.8, len, 7), barkMat);
        b.position.set(Math.cos(a) * len * 0.35, 13 + rand() * 2, Math.sin(a) * len * 0.35); b.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); tree.add(b); }
      tree.add(new THREE.Mesh(blobGeo({ count: 22, spread: 12, rad: 5.5, detail: 2, lift: 19, flatBottom: 0.55, lump: 0.5 }), swayMat({ color: 0x5d9a46 }, 0.02)));
      scene.add(shadowed(tree)); addCollider(OLD.x, OLD.z, 4.5, 32);
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 1, r = 13, x = OLD.x + Math.cos(a) * r, z = OLD.z + Math.sin(a) * r; if (pathDist(x, z) < 3) continue;
        const st = menhir(1.3, 2.5 + rand() * 1.5, 0.8, i * 3.1); st.position.set(x, groundAt(x, z) - 0.3, z); st.rotation.y = -a; scene.add(shadowed(st)); addCollider(x, z, 0.9, 3.5); }
    }

    // ---- Hollow Rock: craggy boulders under a great slab, open toward the valley
    {
      const g = new THREE.Group(), base = groundAt(HOLLOW.x, HOLLOW.z); g.position.set(HOLLOW.x, base - 0.5, HOLLOW.z);
      const open = HOLLOW.open, rmat = new THREE.MeshToonMaterial({ gradientMap: gradTex, vertexColors: true });
      for (let i = 0; i < 9; i++) {
        const a = open + Math.PI * (0.36 + i / 8 * 1.28), r = 6.4 + rand() * 0.6, x = Math.sin(a) * r, z = Math.cos(a) * r, s = 2.2 + rand() * 1.2;
        const b = new THREE.Mesh(rockGeo(i * 5.3, 0.3), rmat); b.scale.set(s * 1.1, s * (1.8 + rand() * 0.5), s); b.rotation.y = rand() * 6;
        b.position.set(x, s * 1.3, z); g.add(b); addCollider(HOLLOW.x + x, HOLLOW.z + z, s * 1.0, s * 3);
      }
      const slab = new THREE.Mesh(rockGeo(77, 0.9), rmat); slab.scale.set(9.5, 1.8, 8.5); slab.rotation.y = open + 0.3;
      slab.position.set(-Math.sin(open) * 1.2, 8.0, -Math.cos(open) * 1.2); g.add(slab);
      scene.add(shadowed(g));
    }

    // ---- Brindlemoor windmill
    {
      const mill = new THREE.Group(); mill.position.set(millSpot.x, minGround(millSpot.x, millSpot.z, 3) - 0.3, millSpot.z);
      mill.rotation.y = Math.atan2(-WIND.x, -WIND.y);
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 3.4, 11, 18), toon('#ebe1ca')); tower.position.y = 5.5;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(2.62, 2.62, 0.4, 18), toon('#9b7a55')); band.position.y = 10.8;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 4.2, 18), toon('#9c5340')); roof.position.y = 13.1;
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.4, 0.3), toon('#5a4030')); door.position.set(0, 1.2, 3.2);
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.0, 0.3), winMat); win.position.set(0, 6.5, 2.85);
      mill.add(tower, band, roof, door, win);
      sails.position.set(0, 11.2, 3.5);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.2, 10), toon('#6e5038')); hub.rotation.x = Math.PI / 2; sails.add(hub);
      for (let k = 0; k < 4; k++) {
        const arm = new THREE.Group(); arm.rotation.z = k * Math.PI / 2;
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.3, 9.5, 0.2), toon('#7a5a3e')); beam.position.y = 4.9;
        const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.7, 7.2, 0.06), toon('#f1e8d4')); cloth.position.set(1.0, 5.6, 0.1);
        arm.add(beam, cloth); sails.add(arm);
      }
      mill.add(sails); scene.add(shadowed(mill)); addCollider(millSpot.x, millSpot.z, 3.7, 15);
    }

    // ---- The Shrine of the Four Winds
    {
      const g = new THREE.Group(), y0 = groundAt(SHRINE.x, SHRINE.z); g.position.set(SHRINE.x, y0, SHRINE.z);
      const plat = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.5, 1.6, 20), toon('#b3aa96')); plat.position.y = -0.3; g.add(plat);
      const hut = new THREE.Mesh(new THREE.BoxGeometry(3, 2.4, 3), toon('#c9c0aa')); hut.position.set(0, 1.7, 1.8); g.add(hut);
      const hroof = new THREE.Mesh(new THREE.ConeGeometry(2.9, 2.2, 4), toon('#5d6b80')); hroof.rotation.y = Math.PI / 4; hroof.position.set(0, 4.0, 1.8); g.add(hroof);
      const niche = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), glowMat.clone()); niche.position.set(0, 1.8, 0.28); g.add(niche); lanterns.push(niche);
      for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.35, 4.2, 0.35), toon('#6e5038')); p.position.set(s * 1.6, 2.4, -4.5); g.add(p); }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.35, 0.45), toon('#6e5038')); beam.position.set(0, 4.5, -4.5); g.add(beam);
      const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector2(0.15 + 0.55 * Math.pow(t, 1.6) + (t > 0.9 ? 0.08 : 0), -t * 1.3)); }
      const bm = new THREE.Mesh(new THREE.LatheGeometry(pts, 18), new THREE.MeshToonMaterial({ color: 0xb08a3e, gradientMap: gradTex, side: THREE.DoubleSide }));
      bell.add(bm); bell.position.set(0, 4.3, -4.5); g.add(bell);
      for (const [lx, lz] of [[-4, 3.5], [4, 3.5]]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 1.6, 8), toon('#a99f8a')); post.position.set(lx, 0.8, lz);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.5, 4), toon('#5d6b80')); cap.position.set(lx, 2.1, lz);
        const glow = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), glowMat.clone()); glow.position.set(lx, 1.75, lz);
        g.add(post, cap, glow); lanterns.push(glow);
      }
      scene.add(shadowed(g));
      addCollider(SHRINE.x, SHRINE.z + 1.8, 2.0, 5);
      // wind ribbons on tall poles around the shrine
      const RIB = { top: [], t: [], side: [], phase: [], col: [] }, idx = [];
      const ribCols = ['#f1e8d4', '#e0b964', '#c4614a', '#7fa36a', '#5d6b80', '#d98fa0'].map(c => new THREE.Color(c));
      let v0 = 0;
      for (let k = 0; k < 9; k++) {
        const a = k / 9 * Math.PI * 2 + 0.3, r = 8.3, px = SHRINE.x + Math.cos(a) * r, pz = SHRINE.z + Math.sin(a) * r;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 6.5, 6), toon('#6e5038')); pole.position.set(px, y0 + 3.0, pz); pole.castShadow = true; scene.add(pole);
        for (let j = 0; j < 3; j++) {
          const top = [px, y0 + 6.1 - j * 0.35, pz], col = ribCols[(k + j * 2) % ribCols.length], ph = rand();
          for (let s = 0; s <= 10; s++) for (const sd of [-0.5, 0.5]) { RIB.top.push(...top); RIB.t.push(s / 10); RIB.side.push(sd); RIB.phase.push(ph); RIB.col.push(col.r, col.g, col.b); }
          for (let s = 0; s < 10; s++) { const a0 = v0 + s * 2; idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
          v0 += 22;
        }
      }
      const rg = new THREE.BufferGeometry();
      rg.setAttribute('position', new THREE.Float32BufferAttribute(RIB.top, 3)); rg.setAttribute('aT', new THREE.Float32BufferAttribute(RIB.t, 1));
      rg.setAttribute('aSide', new THREE.Float32BufferAttribute(RIB.side, 1)); rg.setAttribute('aPhase', new THREE.Float32BufferAttribute(RIB.phase, 1));
      rg.setAttribute('color', new THREE.Float32BufferAttribute(RIB.col, 3)); rg.setIndex(idx);
      const rm = new THREE.ShaderMaterial({ fog: true, side: THREE.DoubleSide, vertexColors: true, uniforms: withFog({ ...U }),
        vertexShader: /* glsl */`
          #include <fog_pars_vertex>
          uniform float uTime, uWindStr; uniform vec2 uWind; uniform vec3 uSun, uAmbient;
          attribute float aT, aSide, aPhase; varying vec3 vC;
          void main() {
            vec2 wd = normalize(uWind);
            float lift = clamp(0.35 + uWindStr * 0.5 + sin(uTime * 1.3 + aPhase * 6.0) * 0.12, 0.0, 1.35);
            vec3 dir = normalize(vec3(wd.x * sin(lift), -cos(lift), wd.y * sin(lift)));
            vec3 sideV = normalize(vec3(-wd.y, 0.0, wd.x));
            float wave = sin(uTime * (4.0 + 3.0 * uWindStr) - aT * 7.0 + aPhase * 30.0) * 0.28 * aT * (0.4 + uWindStr * 0.5);
            vec3 p = position + dir * aT * 2.6 + sideV * (aSide * 0.22 + wave) + vec3(0.0, wave * 0.4, 0.0);
            vC = color * (uAmbient + uSun * 0.85);
            vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: `#include <common>
          #include <fog_pars_fragment>
          varying vec3 vC; void main(){ gl_FragColor = vec4(vC, 1.0);
          #include <fog_fragment>
          }` });
      const ribbons = new THREE.Mesh(rg, rm); ribbons.frustumCulled = false; scene.add(ribbons);
    }
    return {
      animate(dt, t) { sails.rotation.z -= dt * (0.3 + W.wind * 0.8); bell.rotation.x = Math.sin(t * 1.3) * 0.05 * W.wind; },
      goal: { x: SHRINE.x, z: SHRINE.z - 4.5, r: 2.2 },   // the bell
    };
    },
    /* ---- ground and vegetation (20_bake.js) ---- */
    forest: (x, z) => fbm(x * 0.008 + 300, z * 0.008 - 120, 4),
    // which plant (if any) grows at a candidate spot; forest density f; walls are the steep valley sides. Keep the rand() calls in this order.
    vegetation: { tries: 170000, maxH: 172, maxSlope: 0.75, pick(x, z, s) {
      const f = WORLDS.valley.forest(x, z), r = rand(), wall = Math.abs(x - cxz(z)) > 210;
      let type = null;
      if (f > 0.1) { if (r < 0.06) type = (wall || s > 0.32 || rand() < 0.15) ? 'poplar' : 'round'; else if (r < 0.08) type = 'bush'; }
      else if (f > 0.02) { if (r < 0.012) type = 'bush'; else if (r < 0.016) type = 'round'; }
      else if (r < 0.0016) type = wall ? 'poplar' : 'round';
      else if (r < 0.0042) type = 'rock';
      else if (r < 0.0062 && !wall) type = 'bush';
      return type;
    } },   // also: types (extra VEG_TYPES this world grows), scale: { type: [min, range] }, woodFrom (types that drop firewood, default ['round'])
    // food that grows on plants (73_actions.js), inventory keyed by id. host = vegetation type (one forage per type), chance per host plant (or (x, z) => chance);
    // food / cookedFood per item, water (optional) per item; carry = most you can hold; perPick = [min, max]. fruit: colors [[colour, share], ...], count per plant,
    // size = radius; y = [base, range] and r = [radius at base, inward per metre up], in host scale around the host type's anchor (default its foot); emissive (default 0x330000)
    forage: [{ id: 'berries', host: 'bush', chance: 0.45, label: 'gather berries', name: ['berry', 'berries'], desc: 'Gathered along the way. A handful keeps you going; cooked, they do more.',
      food: 7, cookedFood: 10, carry: 12, regrowDays: 1, perPick: [4, 6],
      fruit: { colors: [['#c7334a', 0.75], ['#6a3a8a', 0.25]], count: 7, size: 0.11, y: [0.5, 0.9], r: [1.05, 0.35] } }],
    palette: {
      sand: [0.86, 0.80, 0.63], wet: [0.55, 0.52, 0.42], sage: [0.47, 0.63, 0.35], yg: [0.62, 0.74, 0.35],
      deep: [0.32, 0.52, 0.30], ochre: [0.82, 0.71, 0.38], dry: [0.68, 0.66, 0.42], rock: [0.60, 0.57, 0.52],
      rockD: [0.46, 0.44, 0.43], snow: [0.84, 0.85, 0.88], dirt: [0.66, 0.55, 0.40], yard: [0.60, 0.58, 0.40], snowPath: [0.72, 0.70, 0.66],
    },
    // natural ground colour and grass tallness by height and slope: meadows, ochre patches, forest floor, dry heights, rock, snow.
    // Returns rk (rock, 0–1) and sn (snow, 0–1) for the material texture.
    ground(x, z, h, slope, n2) {
      const P = WORLDS.valley.palette, n1 = clamp(fbm(x * 0.006, z * 0.006, 3) * 1.6 + 0.5, 0, 1);
      let c = mix3(P.sage, P.yg, smooth(0.3, 0.75, n1)), tall = 0.62 + n1 * 0.15;
      const o = smooth(0.12, 0.3, fbm(x * 0.0095 + 40, z * 0.0095 - 20, 3));
      c = mix3(c, P.ochre, o * 0.85); tall = lerp(tall, 1.0, o);
      const f = smooth(0.04, 0.2, WORLDS.valley.forest(x, z));
      c = mix3(c, P.deep, f * 0.75); tall = lerp(tall, 0.45, f);
      c = mix3(c, P.dry, smooth(110, 170, h) * 0.6); tall *= 1 - smooth(140, 200, h) * 0.6;
      const rk = clamp(smooth(0.8, 1.2, slope + n2 * 0.1) + smooth(190, 220, h + n2 * 12) * 0.8, 0, 1);
      c = mix3(c, mix3(P.rock, P.rockD, clamp(n2 + 0.5, 0, 1)), rk); tall *= 1 - rk;
      const sn = smooth(222, 236, h + n2 * 10) * (1 - smooth(0.95, 1.4, slope));
      c = mix3(c, P.snow, sn); tall *= 1 - sn;
      return { c, tall, rk: rk * (1 - sn), sn };
    },
    /* ---- sky and weather (60_weather.js, 65_paintsky.js) ---- */
    sky: {
      keys: [   // sky colours by sun elevation e
      { e: -1.0, top: 0x070b1e, hor: 0x1b2647, sun: 0x8aa0d0, si: 0.6, sky: 0x34467a, gnd: 0x161b28, hi: 1.3, cl: 0x4c5678, cs: 0x232a44 },
      { e: -0.18, top: 0x070b1e, hor: 0x1b2647, sun: 0x8aa0d0, si: 0.6, sky: 0x34467a, gnd: 0x161b28, hi: 1.3, cl: 0x4c5678, cs: 0x232a44 },
      { e: -0.02, top: 0x2c3a70, hor: 0xc9826c, sun: 0xff8a50, si: 0.0, sky: 0x6a6496, gnd: 0x3a3038, hi: 1.2, cl: 0xe89a84, cs: 0x5a5a88 },
      { e: 0.08, top: 0x4a6cb0, hor: 0xf5b47a, sun: 0xffa262, si: 2.0, sky: 0x9a9cc8, gnd: 0x5a4a3a, hi: 1.35, cl: 0xffd2a4, cs: 0x8a88b8 },
      { e: 0.3, top: 0x5a8ed4, hor: 0xf3dcb4, sun: 0xffdaa8, si: 3.0, sky: 0xb0c8ea, gnd: 0x6a6440, hi: 1.5, cl: 0xfff3e0, cs: 0x9ca6cc },
      { e: 0.65, top: 0x4b88d6, hor: 0xcfe4f0, sun: 0xfff4e2, si: 3.2, sky: 0xbcd6f2, gnd: 0x6b6a45, hi: 1.6, cl: 0xffffff, cs: 0xa8b4d4 },
      { e: 1.0, top: 0x4b88d6, hor: 0xcfe4f0, sun: 0xfff4e2, si: 3.2, sky: 0xbcd6f2, gnd: 0x6b6a45, hi: 1.6, cl: 0xffffff, cs: 0xa8b4d4 },
      ],
      // matte-painted mountain rings (ellipses centred on the world, so they parallax) and a horizon cloud-bank ring
      ranges: [{ rx: 3700, rz: 4500, y1: 1900, haze: 0.72, seed: 31, base: 0.22, amp: 0.62, freq: 1.6, order: -1.4, soft: 1 },
        { rx: 3000, rz: 3900, y1: 1500, haze: 0.52, seed: 57, base: 0.2, amp: 0.6, freq: 2.3, order: -1.2 },
        { rx: 2350, rz: 3250, y1: 1100, haze: 0.34, seed: 83, base: 0.16, amp: 0.55, freq: 3.1, order: -1.0 }],
      banks: { seed: 12, rx: 3350, rz: 4200, y0: 150, y1: 900 },
    },
    // where valley mist pools (GLSL, world position vFogWorld): the floor rises from ~14 m in the south to ~52 m in the north, like baseHeight
    mistFloor: '14.0 + clamp((400.0 - vFogWorld.z) / 1700.0, 0.0, 1.0) * 38.0',
    snowLine: [160, 195],   // player height where rain turns to sleet, then snow
    weather: {
      types: {
        clear: { cover: 0.15, rain: 0, wind: 0.6, fog: 1.0, mist: 0 },
        cloudy: { cover: 0.65, rain: 0, wind: 0.95, fog: 0.5, mist: 0 },
        rain: { cover: 0.95, rain: 0.65, wind: 1.1, fog: 0.13, mist: 0.15 },
        storm: { cover: 1.0, rain: 1.0, wind: 2.1, fog: 0.08, mist: 0 },
        mist: { cover: 0.45, rain: 0, wind: 0.25, fog: 0.3, mist: 0.88 },     // mist lies in the valley; the ridges rise out of it
      },
      msg: {
        clear: 'The clouds part. The valley opens up around you.',
        cloudy: 'Clouds drift in over the ridge, and the wind freshens.',
        rain: 'The first drops of rain. It will be cold out in the open.',
        snow: 'Snow begins to fall, soft and silent. It will be cold out in the open.',
        blizzard: 'The wind rises and the snow thickens. Find shelter.',
        storm: 'The wind is rising hard. A storm is coming — find shelter.',
        mist: 'A soft mist has settled over the valley.',
      },
      script: [[0, 'clear'], [10.5 * 60, 'cloudy'], [13 * 60, 'rain'], [15.3 * 60, 'cloudy'], [17 * 60, 'clear'], [1440 + 4.5 * 60, 'mist'], [1440 + 9 * 60, 'clear'], [1440 + 14 * 60, 'cloudy'], [1440 + 16 * 60, 'storm'], [1440 + 18.5 * 60, 'rain'], [1440 + 20 * 60, 'cloudy']],
      scriptEnd: 1440 * 2,
      // after the script: r is a random number per 4-hour period
      random(r, hour, period) {
        if (hour > 4 && hour < 9 && hash1(period + 0.5) < 0.3) return 'mist';
        return r < 0.4 ? 'clear' : r < 0.7 ? 'cloudy' : r < 0.88 ? 'rain' : 'storm';
      },
    },
    tuning: {},   // the valley uses the defaults in 70_state.js
    flocks: [{ site: 'elsmere', n: 5, r: [0.9, 1.4] }, { site: 'brindle', n: 7, r: [0.9, 1.5] }],   // sheep near villages; r in multiples of the site's flat radius
    /* ---- words ---- */
    text: {
      subtitle: 'a pilgrimage to the Shrine of the Four Winds',
      water: 'Fill it at any well, spring or pond.',
      intro: 'The shrine sits on the mountain at the far end of the valley.<br>Walk there. Eat, drink, keep warm, and rest where it is safe.',
      setOut: ['Day 1. You leave Elsmere at first light.', 'The Shrine of the Four Winds waits on the mountain far to the north.'],
      arriveGoal: 'The Shrine of the Four Winds. The bell waits.',
      endTitle: 'The bell\'s voice carries on the wind', endSub: 'You have reached the Shrine of the Four Winds.',
      pilgrim: ['A pilgrim coming down the valley stops and nods to you.', '“The bell is still ringing in my ears. Go gently — and if Tes comes up the valley, don’t argue with him. Wait under rock.”'],
      rainbow: 'A rainbow arches over the valley.',
      snow: ['The rain turns to snow.', 'The snow turns back to rain.'],
      follow: ['You follow the path north. Look around as you walk; move to take over.', 'You follow the path back south.'],
    },
    /* ---- discoveries (76_pois.js): lore, meshes, actions ---- */
    discoveries: {
      // The valley's lore: four winds meet at the shrine. Ysmer (north) carries prayers up the mountain,
      // Calan (east) brings mornings and rain, Orra (south) is warm and comes from the sea beyond Elsmere,
      // Tes (west) is restless and brings the storms.
      lore: {
        cairn: { title: 'A wayside cairn', text: 'A cairn of river stones, each one carried here by someone setting out. Faded ribbons are tied around its base. You add a stone of your own.' },
        milestone: { title: 'An old milestone', text: 'Its letters are soft with moss: <i>SHRINE — IV DAYS</i>. The road must have been longer once, or the walkers slower.' },
        camp: { title: 'A cold campsite', text: 'Ashes long cold, a ring of stones, a blanket stiff with old rain. Whoever camped here turned back — the bootprints lead south. They left their firewood behind.' },
        listening: { title: 'The Listening Stone', text: 'A tall stone pierced by a single hole. The people of the valley say it is how Tes, the west wind, speaks.' },
        statue: { title: 'A fallen statue', text: 'A robed figure, sunk to its knees and leaning, one arm raised toward the north. The plinth reads <i>YSMER, WHO CARRIES THE PRAYERS</i>. They say the north wind takes every wish up the mountain — if you ask it there.' },
        spring: { title: 'A spring in the rocks', again: 'drink from the spring', text: 'Clear water wells up into a basin carved long ago. Someone has scratched a small spiral on its rim: the sign of the Four Winds. You drink, and fill your waterskin.' },
        bench: { title: 'A bench beneath a lone tree', text: 'A weathered bench looking out over the valley. Carved into the backrest: <i>Mara rested here, and was glad she did.</i> You sit with her for a while.' },
        grave: { title: 'A traveler’s grave', text: 'A low mound and a plain stone, with wildflowers someone still tends. The stone says only: <i>SHE WALKED AS FAR AS SHE COULD.</i>' },
        shepherd: { title: 'A shepherd’s shelter', text: 'Three walls of an old shepherd’s shelter. Tucked into a niche, wrapped in waxed cloth: a hard loaf and a note — <i>For whoever needs it. — B.</i>' },
        chimes: { title: 'Chimes in a dead pine', text: 'Someone has hung chimes of bone and copper in the branches of a dead pine. Each has a name scratched into it. They turn in the wind and remember for whoever cannot.' },
        chapel: { title: 'The keepers’ chapel', text: 'A roofless chapel, and its bell lying cracked in the grass. This was the shrine’s first bell, until Tes threw it down the mountain in a storm. The new one, they say, was carried up by hand.' },
        staff: { title: 'A pilgrim’s staff', text: 'A staff wedged upright among the stones, ribbons tied at its top — the old custom for those who come this far: leave something behind, and go on lighter.' },
        paintings: { title: 'Paintings in the rock', text: 'On the back wall, in faded ochre: four spirals turning toward a single point, and beneath them, dozens of small hand prints. People have sheltered here for a very long time.' },
      },
      build: {
        cairn(p) {
          const g = at(p, -0.1); p.stones = 0; p.group = g; g.scale.setScalar(1.7);
          for (let i = 0; i < 9; i++) addCairnStone(p, i < 5 ? 0.45 : 0.32);
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 2.6, 6), toon('#8a6644')); pole.position.set(0.1, 1.6, 0.1); g.add(pole);
          for (let i = 0; i < 4; i++) { const h = new THREE.Group(); h.position.set(0.1, 2.85, 0.1); h.rotation.y = i * 1.5; h.add(rib(0.7 + i * 0.1, ribbonCols[(i + 1) % 6])); g.add(h); poiAnim.push(h); }
          for (let i = 0; i < 6; i++) { const r = rib(0.5 + rand() * 0.4, ribbonCols[i]); const a = i / 6 * 6.28; r.position.set(Math.cos(a) * 0.75, 0.55, Math.sin(a) * 0.75); r.rotation.z = 0.3; g.add(r); }
          return g;
        },
        milestone(p) { const g = at(p, -0.2); const m = menhir(0.65, 1.4, 0.38, 9.1); g.add(m); return g; },
        camp(p) {
          const g = at(p, 0);
          for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28, s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), toon(stoneCols[i % 4])); s.position.set(Math.cos(a) * 0.7, 0.08, Math.sin(a) * 0.7); g.add(s); }
          const ash = new THREE.Mesh(new THREE.CircleGeometry(0.55, 12).rotateX(-Math.PI / 2), toon('#4a4642')); ash.position.y = 0.04; g.add(ash);
          const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.06, 1.1), toon('#9c5340')); blanket.position.set(2.2, 0.05, 0.4); blanket.rotation.y = 0.5; g.add(blanket);
          const pack = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), toon('#7a6a4a')); pack.scale.set(1, 0.8, 0.7); pack.position.set(2.6, 0.35, -0.6); g.add(pack);
          p.logs = []; for (let i = 0; i < 2; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.2, 6), toon('#6e5038')); l.rotation.set(0, i * 0.8, Math.PI / 2); l.position.set(-1.6, 0.1 + i * 0.15, 0.6); g.add(l); p.logs.push(l); }
          return g;
        },
        listening(p) {
          const g = at(p, -0.4); g.add(menhir(1.7, 5.8, 1.0, 4.4));
          for (const s of [-1, 1]) { const hole = new THREE.Mesh(new THREE.CircleGeometry(0.28, 14), new THREE.MeshBasicMaterial({ color: 0x1d1c1f })); hole.position.set(-0.05, 4.1, s * 0.47); if (s < 0) hole.rotation.y = Math.PI; g.add(hole); }
          addCollider(p.x, p.z, 1.0, 5.8); return g;
        },
        statue(p) {
          const g = at(p, 0), mat = toon('#b9b2a2');
          const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.4, 1.8), toon('#a39e92')); plinth.position.y = 0.4; plinth.rotation.set(0.12, 0, 0.08); g.add(plinth);
          const fig = new THREE.Group(); fig.position.set(2.6, -0.6, 0); fig.rotation.set(0.15, 0, -0.38); g.add(fig);
          const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.05, 3.6, 12), mat); robe.position.y = 1.8; fig.add(robe);
          const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), mat); shoulders.scale.set(1.15, 0.6, 0.9); shoulders.position.y = 3.6; fig.add(shoulders);
          const hood = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 10), mat); hood.position.set(0, 4.15, -0.05); fig.add(hood);
          const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.5, 4, 8), mat); arm.rotation.set(0, 0, 1.05); arm.position.set(0.85, 3.4, 0); fig.add(arm);
          const moss = new THREE.Mesh(blobGeo({ count: 3, spread: 0.6, rad: 0.45, lump: 0.1 }), swayMat({ color: 0x6f8a4c }, 0)); moss.position.set(0, 3.85, 0); moss.scale.set(1.2, 0.35, 1); fig.add(moss);
          addCollider(p.x, p.z, 1.2, 1.4); const c = Math.cos(p.rot), s = Math.sin(p.rot); addCollider(p.x + c * 2.8, p.z - s * 2.8, 1.0, 4); return g;
        },
        spring(p) {
          const g = at(p, -0.3), rmat = new THREE.MeshToonMaterial({ gradientMap: gradTex, vertexColors: true });
          for (let i = 0; i < 5; i++) { const r = new THREE.Mesh(rockGeo(i * 2.7 + 40, 0.7), rmat); const a = Math.PI * (0.6 + i * 0.2), s = 1.2 + rand() * 0.8; r.scale.set(s, s * 1.3, s); r.position.set(Math.cos(a) * 2.2, s * 0.6, Math.sin(a) * 2.2); g.add(r); }
          const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.1, 0.7, 16, 1, true), toon('#a99f8a')); basin.material.side = THREE.DoubleSide; basin.position.y = 0.5; g.add(basin);
          const water = new THREE.Mesh(new THREE.CircleGeometry(0.95, 16).rotateX(-Math.PI / 2), new THREE.MeshToonMaterial({ color: 0x4f9ab0, gradientMap: gradTex, emissive: 0x1d4a5a })); water.position.y = 0.72; g.add(water);
          addCollider(p.x, p.z, 1.0, 2); return g;
        },
        bench(p) {
          const g = at(p, -0.2);
          const tree = new THREE.Group(); tree.position.set(0, 0, -2.2); tree.scale.setScalar(1.25);
          const tr = new THREE.Mesh(trunkGeo, barkMat); tree.add(tr); tree.add(new THREE.Mesh(roundNear[1], swayMat({ color: 0xc9a646 }))); g.add(tree);
          const wood = toon('#8a6644');
          const seat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.45), wood); seat.position.y = 0.5; g.add(seat);
          const back = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.4, 0.06), wood); back.position.set(0, 0.85, -0.22); back.rotation.x = -0.15; g.add(back);
          for (const sx of [-0.75, 0.75]) for (const sz of [-0.15, 0.15]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.08), wood); l.position.set(sx, 0.25, sz); g.add(l); }
          g.rotation.y = p.rot + Math.PI;   // the bench faces away from the path, out over the valley
          const c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y); addCollider(p.x - s * 2.75, p.z - c * 2.75, 0.6, 10);
          return g;
        },
        grave(p) {
          const g = at(p, -0.1);
          const mound = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), toon('#6f8a4c')); mound.scale.set(0.9, 0.3, 1.7); g.add(mound);
          const st = menhir(0.7, 1.1, 0.25, 13); st.position.z = -1.9; g.add(st);
          for (let i = 0; i < 14; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), toon(['#f2ebdc', '#e0b964', '#d98fa0', '#b9a6e0'][i % 4])); f.position.set((rand() - .5) * 1.4, 0.3, (rand() - .5) * 2.6); g.add(f); }
          return g;
        },
        shepherd(p) {
          const g = at(p, -0.3), m = toon('#a99f8a');
          const w1 = new THREE.Mesh(new THREE.BoxGeometry(5, 1.8, 0.6), m); w1.position.set(0, 0.9, -2.2);
          const w2 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.4, 4), m); w2.position.set(-2.2, 0.7, -0.4);
          const w3 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.9, 3), m); w3.position.set(2.2, 0.45, -0.9);
          const beam = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 4.5), toon('#6e5038')); beam.rotation.set(0.25, 0.4, 0); beam.position.set(0.5, 0.9, -0.3);
          p.loaf = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), toon('#c9a060')); p.loaf.scale.set(1.4, 0.8, 1); p.loaf.position.set(-1.9, 1.0, -1.6);
          g.add(w1, w2, w3, beam, p.loaf);
          const c = Math.cos(p.rot), s = Math.sin(p.rot); addCollider(p.x - s * 2.2, p.z - c * 2.2, 0.9, 1.8); addCollider(p.x - c * 2.2, p.z + s * 2.2, 0.7, 1.4); return g;
        },
        chimes(p) {
          const g = at(p, -0.3), dead = toon('#7a6a5a');
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.4, 7, 7), dead); trunk.position.y = 3.5; g.add(trunk);
          p.chimes = [];
          for (let i = 0; i < 5; i++) {
            const a = i / 5 * 6.28 + 0.4, len = 2.2 + rand(), br = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, len, 5), dead);
            br.position.set(Math.cos(a) * len * 0.4, 4.2 + i * 0.5, Math.sin(a) * len * 0.4); br.rotation.set(Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1); g.add(br);
            for (let j = 0; j < 2; j++) {
              const tip = new THREE.Vector3(Math.cos(a) * len * (0.5 + j * 0.25), 4.2 + i * 0.5 + len * 0.12 * (j + 1) - 0.3, Math.sin(a) * len * (0.5 + j * 0.25));
              const holder = new THREE.Group(); holder.position.copy(tip);
              const c = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.45 + rand() * 0.3, 6), toon(j ? '#c07a4a' : '#e8e0cc')); c.position.y = -0.4; holder.add(c);
              g.add(holder); p.chimes.push(holder); poiAnim.push(holder);
            }
          }
          addCollider(p.x, p.z, 0.6); return g;
        },
        chapel(p) {
          const g = at(p, -0.6), m = toon('#c9c0aa');
          const wall = (x, z, w, d, h) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, h / 2, z); g.add(b); const c = Math.cos(p.rot), s = Math.sin(p.rot); addCollider(p.x + c * x + s * z, p.z - s * x + c * z, Math.max(w, d) / 2 * 0.6, h); };
          wall(0, -4, 7, 0.7, 4.5); wall(-3.5, 0, 0.7, 8, 3.2); wall(3.5, -1.5, 0.7, 5, 2.4); wall(-2.3, 4, 2.4, 0.7, 2.6); wall(2.6, 4, 1.6, 0.7, 1.2);
          const gable = new THREE.Mesh(new THREE.ConeGeometry(3.6, 2.2, 3), m); gable.rotation.set(Math.PI / 2, 0, 0); gable.scale.set(1, 0.18, 1); gable.position.set(0, 5.4, -4); g.add(gable);
          const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector2(0.2 + 0.75 * Math.pow(t, 1.6) + (t > 0.9 ? 0.1 : 0), -t * 1.7)); }
          const oldBell = new THREE.Mesh(new THREE.LatheGeometry(pts, 18), new THREE.MeshToonMaterial({ color: 0x7d7a52, gradientMap: gradTex, side: THREE.DoubleSide }));
          oldBell.rotation.set(1.2, 0.3, 0.2); oldBell.position.set(1.2, 0.9, 1.2); g.add(oldBell);
          const crack = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.2, 0.06), new THREE.MeshBasicMaterial({ color: 0x1d1c1f })); crack.position.set(1.4, 1.2, 1.9); crack.rotation.set(1.2, 0.3, 0.5); g.add(crack);
          return g;
        },
        staff(p) {
          const g = at(p, -0.2);
          const st = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.1, 6), toon('#8a6644')); st.position.y = 1.0; st.rotation.z = 0.08; g.add(st);
          for (let i = 0; i < 4; i++) { const h = new THREE.Group(); h.position.set(0.05, 1.95, 0); h.rotation.y = i * 1.6; const r = rib(0.6 + i * 0.12, ribbonCols[(i * 2) % 6]); h.add(r); g.add(h); poiAnim.push(h); }
          for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18 + rand() * 0.12, 0), toon(stoneCols[i % 4])); s.position.set((rand() - .5) * 0.7, 0.1, (rand() - .5) * 0.7); g.add(s); }
          return g;
        },
        paintings(p) {
          const cv = document.createElement('canvas'); cv.width = 512; cv.height = 320; const c = cv.getContext('2d');
          c.strokeStyle = 'rgba(176,96,52,.85)'; c.fillStyle = 'rgba(176,96,52,.75)'; c.lineWidth = 7; c.lineCap = 'round';
          const spiral = (cx, cy, s, dir) => { c.beginPath(); for (let t = 0; t < 14; t += 0.1) { const r = t * s; c.lineTo(cx + Math.cos(t * dir) * r, cy + Math.sin(t * dir) * r); } c.stroke(); };
          spiral(110, 80, 3.2, 1); spiral(400, 80, 3.2, -1); spiral(110, 210, 3.2, -1); spiral(400, 210, 3.2, 1);
          c.beginPath(); c.arc(256, 145, 10, 0, 7); c.fill();
          for (let i = 0; i < 26; i++) { const x = 40 + Math.random() * 430, y = 255 + Math.random() * 55, a = Math.random() * 0.6 - 0.3; c.save(); c.translate(x, y); c.rotate(a); c.globalAlpha = 0.35 + Math.random() * 0.4;
            c.beginPath(); c.ellipse(0, 0, 7, 9, 0, 0, 7); c.fill(); for (let f = 0; f < 5; f++) { c.beginPath(); c.ellipse((f - 2) * 4.2, -12 - (f === 2 ? 3 : 0), 1.8, 4.5, (f - 2) * 0.2, 0, 7); c.fill(); } c.restore(); }
          const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
          const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.85, depthWrite: false, color: 0xb8a690 }));
          const back = siteById.hollow.open + Math.PI, bx = Math.sin(back) * 3.3, bz = Math.cos(back) * 3.3;
          m.position.set(siteById.hollow.x + bx, groundAt(siteById.hollow.x, siteById.hollow.z) + 2.2, siteById.hollow.z + bz); m.lookAt(siteById.hollow.x, m.position.y, siteById.hollow.z);
          p.mat = m.material; return m;
        },
      },
      act: {
        cairn: (p, first) => { if (first) addCairnStone(p, 0.26); },
        camp: (p, first) => { if (first) { state.inv.wood = Math.min(6, state.inv.wood + 2); p.logs.forEach(l => l.visible = false); return 'You take two pieces of firewood.'; } },
        listening: () => W.wind > 1.05 ? 'It is singing now — a low, steady note that you feel in your chest.' : 'Today it is silent. Perhaps when the wind rises.',
        spring: () => { state.needs.water = 100; state.inv.skin = 100; sfx('water'); },
        bench: (p, first) => { state.gameMin += 20; if (first) state.needs.warmth = Math.min(100, state.needs.warmth + 5); return ''; },
        shepherd: (p, first) => { if (first) { state.inv.bread = Math.min(4, state.inv.bread + 1); p.loaf.visible = false; return 'You take the loaf, and leave the note.'; } },
      },
      restore(found, poi) { if (found.includes('cairn') && poi.cairn) addCairnStone(poi.cairn, 0.26); },   // after loading a save
    },
  };
  function addCairnStone(p, s = 0.3) {
    const k = p.stones++, ring = k < 5 ? 0.5 : k < 8 ? 0.28 : 0.05;
    const st = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), toon(stoneCols[k % 4]));
    const a = k * 2.4; st.position.set(Math.cos(a) * ring, 0.2 + Math.min(k, 9) * 0.17 + (k > 9 ? (k - 9) * 0.12 : 0), Math.sin(a) * ring); st.rotation.set(rand(), rand(), rand()); st.scale.y = 0.65;
    st.castShadow = true; p.group.add(st);
  }
}
