/* ============================ world: the desert — discoveries, life, ambience ============================ */
// Read in route order, the discoveries tell the myth (see 13_world_desert.js): the jars are the custom of giving water, the dry well shows the way
// has moved, the bones are a caravan that strayed, the painting shows the old sea and the hawk, the salt flat is the sea's floor, the statue is
// Aveth hiding, the shadow-stone teaches walking by the shade, and the sandals are the custom at the end. Water is precious: only the jars give any.
{
  const D = WORLDS.desert;
  D.pois = [
    { id: 'jars', t: 0.08, off: 6, side: 1, r: 2, minPath: 3 }, { id: 'drywell', t: 0.22, off: 10, side: -1, r: 3, minPath: 4 },
    { id: 'bones', t: 0.35, off: 45, side: 1, r: 3 }, { id: 'painting', t: 0.45, off: 60, side: -1, r: 5, maxSlope: 0.5 },
    { id: 'saltflat', t: 0.55, off: 80, side: 1, r: 12, maxSlope: 0.12 }, { id: 'statue', t: 0.71, off: 50, side: -1, r: 4 },
    { id: 'shadow', t: 0.78, off: 8, side: 1, r: 3.5, minPath: 4 }, { id: 'sandal', t: 0.93, off: 4, side: -1, r: 1.5, minPath: 2.5 },
  ];
  // camels resting and browsing round the oases
  D.flocks = [{ site: 'tamaret', n: 4, r: [1.1, 1.6], kind: 'camel' }, { site: 'ilvesh', n: 3, r: [1.05, 1.5], kind: 'camel' }];
  D.life = {
    flockTrees: ['palm'], flockTop: 7.6,                                                    // small birds only in the oasis palms
    soarers: { n: 1, scale: 5.5, height: 70, color: 0x4a3a2c, cry: true },                  // one hawk
    pilgrim: { cloak: '#e6dcc6', hood: '#3d4a7a', camels: 2 },                              // the returning pilgrim is a caravan driver with two camels
    lizards: true,
    say: {
      hawk: 'A hawk circles high above you. They say a hawk once led the first pilgrims to water.',
      camels: 'A camel looks down its long nose at you, chewing slowly, unimpressed.',
      lizard: 'A lizard darts into the shade of a stone. It knows.',
      caravan: 'Far off along the dunes, a line of camels moves slowly against the sky.',
    },
  };
  // wind hissing over the sand; birds only in the oasis palms; crickets at dusk and night; no woodland bed
  D.ambience = { birdTrees: ['palm'], treeTop: 7.6, dens: ['palm'], open: 0, grove: 0, songs: { day: ['birds_chiffchaff', 'birds_chaffinch'], dusk: ['birds_chiffchaff'] }, crickets: 0.85, hiss: 1 };

  /* ---- helpers ---- */
  const local = (p, lx, lz) => { const c = Math.cos(p.rot), s = Math.sin(p.rot); return { x: p.x + c * lx + s * lz, z: p.z - s * lx + c * lz }; };   // a point in a discovery's frame (+z faces the path)
  const ground = (g, p, o, lx, lz, y = 0) => { const w = local(p, lx, lz); o.position.set(lx, groundAt(w.x, w.z) - g.position.y + y, lz); g.add(o); return o; };   // set on the ground under it
  const tint = (g, a, b, sd = 0) => {   // warm desert stone in place of the valley's moss
    const p = g.attributes.position, col = [], c = new THREE.Color(), cb = new THREE.Color(b);
    for (let i = 0; i < p.count; i++) { c.set(a).lerp(cb, clamp(noise(p.getX(i) * 1.7 + sd, p.getZ(i) * 1.7 + p.getY(i) * 0.9) + 0.5, 0, 1)); col.push(c.r, c.g, c.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
  };
  const rough = (geo, k, sd, keep) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (keep?.(x, y, z)) continue;
    const n = noise(x * 0.9 + sd, z * 0.9 + y * 1.3) * k; p.setXYZ(i, x * (1 + n), y + n * 0.6, z * (1 + n)); } geo.computeVertexNormals(); return geo; };
  const SAND = '#cfa56c', BONE = '#e6dcc8';
  const sandMound = (sx, sy, sz) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 6), toon(SAND)); m.scale.set(sx, sy, sz); return m; };
  const jarGeo = (phi = Math.PI * 2) => new THREE.LatheGeometry([[0, 0], [0.15, 0.02], [0.24, 0.13], [0.26, 0.3], [0.21, 0.45], [0.11, 0.54], [0.09, 0.62], [0.12, 0.66]].map(([x, y]) => new THREE.Vector2(x, y)), 9, 0, phi);
  const CLAY = ['#b8683e', '#c98a52', '#a85a36', '#d09a64'];
  const clay = c => { const m = new THREE.MeshToonMaterial({ color: c, gradientMap: gradTex, side: THREE.DoubleSide }); return m; };
  const easeHeat = k => { const hi = TUNING.warmth.comfort[1]; if (state.needs.warmth > hi) state.needs.warmth = Math.max(hi, state.needs.warmth - k); };   // shade eases the heat (never warms)

  D.discoveries = {
    lore: {
      jars: { title: 'A cairn of water jars', again: 'look at the jars', text: 'Clay jars stacked into a cairn, most of them cracked and empty. One is still sealed with wax. The custom is old: take what you need, and leave a full jar for whoever walks behind you.' },
      drywell: { title: 'A dry well', text: 'A ring of stones around a deep, dry throat. Cut into the lintel: <i>THE WATER WENT ON. FOLLOW THE CAIRNS.</i> A stone dropped in falls for a long time, and lands on sand.' },
      bones: { title: 'Bones in the sand', text: 'The ribs of a camel arch out of a dune like the frame of a boat. A strip of blue cloth has been tied around one of them. The caravans remember the ones that strayed from the cairns.' },
      painting: { title: 'Paintings under a ledge', again: 'rest in the shade', text: 'In the shade of the ledge, in ochre and soot: wavy lines full of fish, and a hawk above them, and people with jars walking toward a cliff. The sand all around was water once.' },
      saltflat: { title: 'A white flat', text: 'A pan of white salt, cracked into plates. Small shells crunch underfoot, far from any sea. At noon it shines like water, always a little farther than you can walk.' },
      statue: { title: 'A buried statue', again: 'rest in her shade', text: 'A stone woman, buried to her shoulders, her hands cupped in front of her as if to drink, or to give. The caravan folk call her Aveth, the water that hid from the sun. Her shadow is cool.' },
      shadow: { title: 'The shadow-stone', text: 'A tall pillar on a ring of marked stones. Around its foot: <i>WALK WHILE MY SHADOW IS LONG. REST WHILE IT IS SHORT.</i>' },
      sandal: { title: 'A pilgrim’s sandal', text: 'A single worn sandal hung on a post by its strap, among dozens of others gone pale in the sun. The old custom: walk the last stretch to Aveth barefoot, so your feet remember the way.' },
    },
    build: {
      jars(p) {   // a waist-high cairn of clay jars; the one sealed with wax sits on top
        const g = at(p, -0.08); g.scale.setScalar(0.9);
        const layers = [[6, 0.46, 0], [4, 0.26, 0.6]];
        let k = 0;
        for (const [n, r, y] of layers) for (let i = 0; i < n; i++, k++) {
          const cracked = k % 3 !== 1, j = new THREE.Mesh(jarGeo(cracked ? 4.6 + rand() * 0.8 : Math.PI * 2), clay(CLAY[k % 4])), a = i / n * 6.28 + y;
          j.position.set(Math.cos(a) * r, y, Math.sin(a) * r); j.rotation.set((rand() - .5) * 0.25, rand() * 6.28, (rand() - .5) * 0.25); g.add(j);
        }
        const fallen = new THREE.Mesh(jarGeo(3.8), clay(CLAY[2])); fallen.rotation.set(0, 0.6, Math.PI / 2 - 0.1); fallen.position.set(0.9, 0.2, 0.55); g.add(fallen);
        for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.1), toon(CLAY[i % 4])); s.position.set((rand() - .5) * 2.2, 0.03, 0.6 + rand() * 0.6); s.rotation.y = rand() * 3; g.add(s); }
        p.seal = new THREE.Group(); p.seal.position.y = 1.17;
        p.seal.add(new THREE.Mesh(jarGeo(), clay('#9a4e30')));
        const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.07, 9), toon('#efe4c4')); wax.position.y = 0.67; p.seal.add(wax);
        g.add(p.seal); addCollider(p.x, p.z, 0.75, 1.6); return g;
      },
      drywell(p) {   // a ring of dark stones round a dry throat, a lintel on two posts, sand drifting over one side; an old line of cairns wandering off
        const g = at(p, -0.1), dk = ['#7a5e4a', '#6a5040', '#86684f', '#5e4838'];
        for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28, s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), toon(dk[i % 4])); s.position.set(Math.cos(a) * 1.15, 0.28 + (i % 2) * 0.22, Math.sin(a) * 1.15); s.rotation.set(rand(), rand(), rand()); s.scale.set(1, 0.75, 1); g.add(s); }
        const throat = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.2, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0x1a130e, side: THREE.BackSide })); throat.position.y = -0.1; g.add(throat);
        const hole = new THREE.Mesh(new THREE.CircleGeometry(0.9, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x120d09 })); hole.position.y = -0.3; g.add(hole);
        const post = new THREE.BoxGeometry(0.26, 2.0, 0.26), lintel = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.32, 0.36), toon('#8a6a50'));
        for (const sx of [-1.35, 1.35]) { const m = new THREE.Mesh(post, toon('#7a5e4a')); m.position.set(sx, 1.0, 0); m.rotation.z = sx * -0.03; g.add(m); }
        lintel.position.set(0, 2.08, 0); lintel.rotation.z = 0.04; g.add(lintel);
        const cut = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.07, 0.02), new THREE.MeshBasicMaterial({ color: 0x3a2a1e })); cut.position.set(0, 2.08, 0.19); cut.rotation.z = 0.04; g.add(cut);
        const drift = sandMound(1.9, 0.75, 1.5); drift.position.set(1.5, -0.15, -0.5); g.add(drift);
        // the old cairns fade off, smaller and fewer, away from the present way
        [[-3.5, -6, 4], [-8, -13, 3], [-14, -19, 3], [-21, -24, 2]].forEach(([lx, lz, n], c) => {
          for (let i = 0; i < n; i++) { const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3 - i * 0.05 - c * 0.02, 0), toon(stoneCols[(i + c) % 4])); ground(g, p, s, lx + (i ? (rand() - .5) * 0.15 : 0), lz, 0.12 + i * 0.32); s.scale.y = 0.7; s.rotation.y = rand() * 3; }
        });
        addCollider(p.x, p.z, 1.45, 1.0); return g;
      },
      bones(p) {   // a camel's ribs arching out of a dune, a skull, a blue cloth, a small cactus growing among them
        const g = at(p, -0.25), bone = toon(BONE); g.rotation.y += 0.9; g.scale.setScalar(1.35);   // turned so the ribs show from the path
        const dune = sandMound(3.6, 0.55, 2.2); dune.position.set(-0.3, 0, -0.9); g.add(dune);
        const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 3.6, 6), bone); spine.rotation.z = Math.PI / 2; spine.position.set(0, 0.1, -0.95); g.add(spine);
        for (let i = 0; i < 7; i++) {
          const R = 0.95 - Math.abs(i - 2.5) * 0.12, rb = new THREE.Mesh(new THREE.TorusGeometry(R, 0.05, 5, 12, Math.PI * 0.8), bone);
          rb.rotation.set(0, Math.PI / 2, 0.05 * (i - 3)); rb.position.set(-1.3 + i * 0.4, 0.1, -0.95 + R); g.add(rb);
          if (i === 3) { const knot = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.03, 4, 8), toon('#4a6aa8')); knot.position.set(-1.3 + i * 0.4, 0.1 + R, -0.95 + R); knot.rotation.y = Math.PI / 2; g.add(knot);
            const h = new THREE.Group(); h.position.copy(knot.position); h.add(rib(0.55, '#5577b0')); g.add(h); poiAnim.push(h); }
        }
        const skull = new THREE.Group(); skull.position.set(2.15, 0.22, -0.6); skull.rotation.set(0.2, -0.4, -0.35); g.add(skull);
        const cr = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), bone); cr.scale.set(1.2, 0.9, 0.9); skull.add(cr);
        const sn = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.16), bone); sn.position.set(0.32, -0.06, 0); skull.add(sn);
        for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.05, 5, 4), new THREE.MeshBasicMaterial({ color: 0x3a3026 })); e.position.set(0.12, 0.05, s * 0.17); skull.add(e); }
        const cactus = new THREE.Mesh(cactusGeo(1, 8), new THREE.MeshToonMaterial({ color: '#5d8a4a', gradientMap: gradTex, vertexColors: true })); cactus.scale.setScalar(0.32); cactus.position.set(0.1, 0.1, -0.35); g.add(cactus);
        p.fruit = new THREE.Group(); g.add(p.fruit);
        for (let i = 0; i < 2; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), new THREE.MeshToonMaterial({ color: '#c2305a', gradientMap: gradTex, emissive: 0x2a0410 })); f.scale.y = 1.3; f.position.set(0.1 + (i ? -0.12 : 0.13), 1.3 - i * 0.12, -0.35 + (i ? 0.05 : -0.04)); p.fruit.add(f); }
        addCollider(p.x, p.z, 0.9, 1.0); return g;
      },
      painting(p) {   // a sandstone wall under an overhanging ledge, painted with the old sea, its fish, the hawk and the pilgrims
        const g = at(p, -0.3), rmat = stoneMat, A = '#b07050', B = '#7e4e3a';
        const wall = new THREE.Mesh(tint(rough(new THREE.BoxGeometry(5.2, 3.3, 1.2, 6, 4, 2), 0.18, 3, (x, y, z) => z > 0.55 && y < 1.2 && Math.abs(x) < 2.3), A, B, 1), rmat); wall.position.set(0, 1.55, -2.2); g.add(wall);
        const ledge = new THREE.Mesh(tint(rockGeo(41, 0), A, B, 2), rmat); ledge.scale.set(3.4, 0.75, 2.0); ledge.position.set(0, 3.45, -1.0); ledge.rotation.set(0.05, 0.1, 0.03); g.add(ledge);
        const prop = new THREE.Mesh(tint(rockGeo(17, 0), A, B, 4), rmat); prop.scale.set(1.3, 1.9, 1.2); prop.position.set(2.9, 1.3, -0.6); g.add(prop);
        const fallen = new THREE.Mesh(tint(rockGeo(29, 0), A, B, 5), rmat); fallen.scale.set(0.9, 0.6, 0.8); fallen.position.set(-3.1, 0.35, 0.6); g.add(fallen);
        const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const c = cv.getContext('2d');
        c.lineCap = 'round'; c.strokeStyle = 'rgba(204,100,52,.95)'; c.fillStyle = 'rgba(204,100,52,.9)'; c.lineWidth = 5;
        for (let r = 0; r < 4; r++) { c.beginPath(); for (let x = 20; x < 330; x += 4) c.lineTo(x, 130 + r * 26 + Math.sin(x * 0.06 + r) * 6); c.stroke(); }   // the sea
        const fish = (x, y, s) => { c.beginPath(); c.ellipse(x, y, 13 * s, 6 * s, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(x - 11 * s, y); c.lineTo(x - 22 * s, y - 7 * s); c.lineTo(x - 22 * s, y + 7 * s); c.fill(); };
        [[70, 145, 1], [160, 170, 0.8], [250, 150, 1.1], [120, 198, 0.9], [215, 205, 0.7], [290, 185, 0.8]].forEach(f => fish(...f));
        c.strokeStyle = c.fillStyle = 'rgba(40,30,26,.85)';   // the hawk, in soot
        c.lineWidth = 4; c.beginPath(); c.moveTo(150, 60); c.quadraticCurveTo(178, 38, 205, 52); c.quadraticCurveTo(232, 38, 260, 60); c.stroke(); c.beginPath(); c.ellipse(205, 58, 6, 10, 0, 0, 7); c.fill();
        c.fillStyle = 'rgba(204,100,52,.95)';   // people with jars, walking toward a cliff
        for (let i = 0; i < 5; i++) { const x = 330 + i * 28, y = 150; c.beginPath(); c.arc(x, y - 30, 5, 0, 7); c.fill(); c.fillRect(x - 3, y - 25, 6, 20); c.fillRect(x - 5, y - 6, 3, 14); c.fillRect(x + 2, y - 6, 3, 14); c.beginPath(); c.ellipse(x, y - 40, 5, 6, 0, 0, 7); c.fill(); }
        c.fillStyle = 'rgba(126,60,36,.9)'; c.beginPath(); c.moveTo(478, 170); c.lineTo(478, 60); c.lineTo(500, 50); c.lineTo(506, 170); c.fill();
        const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
        const art = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 1.95), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.9, depthWrite: false, color: 0xd8c0a8 }));
        art.position.set(0, 1.45, -1.58); g.add(art);
        // shade: the wall, and a thin column under the ledge (a collider's height makes shade; see shadeAt)
        for (const lx of [-1.7, 0, 1.7]) { const w = local(p, lx, -2.2); addCollider(w.x, w.z, 0.75, 4.4); }
        const o = local(p, 0, -0.2); addCollider(o.x, o.z, 0.12, 6.5); const q = local(p, 2.9, -0.6); addCollider(q.x, q.z, 1.2, 2.4);
        return g;
      },
      saltflat(p) {   // a pan of white salt cracked into plates, laid over the ground; at noon a mirage of water hangs over it
        const g = at(p, 0); g.rotation.y = 0;
        const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d'), img = c.createImageData(N, N), pts = [];
        for (let gy = 0; gy < 9; gy++) for (let gx = 0; gx < 9; gx++) pts.push([(gx + 0.5 + (gy % 2) * 0.5 + (rand() - .5) * 0.55) / 9 * N, (gy + 0.5 + (rand() - .5) * 0.55) / 9 * N]);   // jittered hexagonal plates
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          let d1 = 1e9, d2 = 1e9; for (const [px, py] of pts) { const d = (x - px) ** 2 + (y - py) ** 2; if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
          const e = Math.sqrt(d2) - Math.sqrt(d1), crack = 1 - smooth(1.2, 3.5, e), rim = smooth(3, 12, e) * 0.06, v = 240 - crack * 95 - rim * 255 + noise(x * 0.05, y * 0.05) * 10, i = (y * N + x) * 4;
          img.data[i] = v; img.data[i + 1] = v - 4; img.data[i + 2] = v - 12; img.data[i + 3] = 255;
        }
        c.putImageData(img, 0, 0);
        const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
        const R = 12.5, geo = new THREE.RingGeometry(0.01, R, 48, 8).rotateX(-Math.PI / 2), P = geo.attributes.position;
        for (let i = 0; i < P.count; i++) {   // a ragged outline, draped over the ground
          const x = P.getX(i), z = P.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z), k = 0.84 + 0.1 * Math.sin(a * 3 + 1) * Math.cos(a * 2) + noise(Math.cos(a) * 3 + p.x, Math.sin(a) * 3) * 0.2 + noise(Math.cos(a) * 9, Math.sin(a) * 9 + p.z) * 0.06;
          const nx = x * (r > R - 0.1 ? k : 1 - (1 - k) * r / R), nz = z * (r > R - 0.1 ? k : 1 - (1 - k) * r / R); P.setXYZ(i, nx, groundAt(p.x + nx, p.z + nz) - g.position.y + 0.05, nz);
        }
        geo.computeVertexNormals();
        const salt = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ map: tex, gradientMap: gradTex, color: 0xe2dccf, emissive: 0x000000, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
        salt.receiveShadow = true; g.add(salt); p.salt = salt;
        for (let i = 0; i < 24; i++) { const a = rand() * 6.28, r = rand() * 9, x = Math.cos(a) * r, z = Math.sin(a) * r, sh = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.07, 5), toon(i % 3 ? '#f2e6dc' : '#e8c4b8'));
          sh.rotation.set(rand() * 3, rand() * 3, 1.4); sh.position.set(x, groundAt(p.x + x, p.z + z) - g.position.y + 0.07, z); g.add(sh); }
        const mir = new THREE.Mesh(new THREE.CircleGeometry(15, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xb4d0e4, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
        mir.position.y = groundAt(p.x, p.z) - g.position.y + 0.6; mir.visible = false; g.add(mir); p.mirage = mir;
        return g;
      },
      statue(p) {   // head, shoulders and cupped hands of a sandstone woman, buried in a dune, leaning a little
        const g = at(p, -0.5), stone = toon('#c99e74'), veil = toon('#b88c64'), two = c => new THREE.MeshToonMaterial({ color: c, gradientMap: gradTex, side: THREE.DoubleSide });
        const dune = sandMound(4.0, 1.0, 3.3); dune.position.y = 0.1; g.add(dune);
        const fig = new THREE.Group(); fig.scale.setScalar(1.55); fig.rotation.set(0.08, 0, -0.1); g.add(fig);
        const chest = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 9), stone); chest.scale.set(1.55, 0.95, 0.85); chest.position.y = 0.95; fig.add(chest);
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.38, 0.7, 10), stone); neck.position.y = 2.0; fig.add(neck);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), stone); head.scale.set(0.85, 1.1, 0.92); head.position.set(0, 2.72, 0.05); fig.add(head);
        const hood = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 10), veil); hood.scale.set(0.95, 1.12, 0.95); hood.position.set(0, 2.8, -0.12); fig.add(hood);
        const drape = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.4, 12, 1, true), two('#b88c64')); drape.position.set(0, 2.05, -0.2); fig.add(drape);
        for (const s of [-1, 1]) {
          const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.95, 3, 8), stone); arm.position.set(s * 0.85, 0.85, 0.75); arm.rotation.set(1.2, 0, s * 0.9); fig.add(arm);
          const hand = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), two('#c99e74')); hand.scale.set(1, 0.7, 1.25); hand.position.set(s * 0.22, 1.12, 1.25); hand.rotation.z = -s * 0.25; fig.add(hand);
        }
        const brow = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.08), veil); brow.position.set(0, 2.82, 0.53); fig.add(brow);
        addCollider(p.x, p.z, 2.1, 6); const h = local(p, 0, 1.9); addCollider(h.x, h.z, 0.7, 1.9); return g;   // a tall shade column: her shade reaches you even at noon
      },
      shadow(p) {   // a slim pillar on a ring of marked stones, like a sundial; its real shadow falls across the marks
        const g = at(p, -0.25), pil = menhir(0.55, 4.3, 0.5, 5.5); tint(pil.geometry, '#b98e68', '#94684a', 6); g.add(pil);
        for (let i = 0; i < 12; i++) {
          const a = i / 12 * 6.28, s = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.2, 0.32), toon(i % 3 ? '#a98a6a' : '#b89a78')); s.position.set(Math.cos(a) * 2.7, 0.3, Math.sin(a) * 2.7); s.rotation.y = -a; g.add(s);
          const mk = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.01, 0.2), new THREE.MeshBasicMaterial({ color: 0x3a2a1e })); mk.position.set(Math.cos(a) * 2.7, 0.41, Math.sin(a) * 2.7); mk.rotation.y = -a + Math.PI / 2; g.add(mk);
        }
        addCollider(p.x, p.z, 0.45, 4.3); return g;
      },
      sandal(p) {   // a weathered post hung with sun-bleached sandals on strings; one is darker and newer
        const g = at(p, -0.2), wood = toon('#a89a86');
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 3.3, 7), wood); post.position.y = 1.65; post.rotation.z = 0.03; g.add(post);
        const string = new THREE.MeshBasicMaterial({ color: 0x6a5a48 }), bleached = ['#d8ccb4', '#cfc2a8', '#e0d6c0', '#c8b898'];
        let k = 0;
        for (let j = 0; j < 6; j++) {   // short pegs sticking out all round the post, each with a couple of sandals
          const a = j * 2.4 + 0.3, y = 1.95 + j * 0.23, L = 0.6 + (j % 3) * 0.1, ca = Math.cos(a), sa = Math.sin(a);
          const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, L, 5), wood); peg.position.set(ca * L / 2, y, -sa * L / 2); peg.rotation.set(0, a, 0.15 - Math.PI / 2); g.add(peg);
          for (const f of [0.45, 0.85]) { k++;
          const h = new THREE.Group(); h.position.set(ca * L * f, y + L * f * 0.07 - 0.03, -sa * L * f); g.add(h); poiAnim.push(h);
          const len = 0.25 + rand() * 0.35, st = new THREE.Mesh(new THREE.BoxGeometry(0.012, len, 0.012), string); st.position.y = -len / 2; h.add(st);
          const fresh = k === 7, sole = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.27, 0.022), toon(fresh ? '#6e4a30' : bleached[k % 4])); sole.position.set(0, -len - 0.13, 0); sole.rotation.y = rand() * 3; h.add(sole); }
        }
        addCollider(p.x, p.z, 0.3, 3.3); return g;
      },
    },
    act: {
      jars: (p, first) => { if (!first) return 'The jars are empty now. Someone will fill them again.';
        state.needs.water = Math.min(100, state.needs.water + 15); state.inv.skin = Math.min(100, state.inv.skin + 15); p.seal.visible = false; sfx('water');
        return 'You drink from the sealed jar, and pour the rest into your waterskin.'; },
      bones: (p, first) => { if (first) { const f = FORAGE.find(f => f.host === 'cactus'); if (f) state.inv[f.id] = Math.min(f.carry, state.inv[f.id] + 1); p.fruit.visible = false; return 'A single fruit hangs on the little cactus. You pick it.'; } },
      painting: () => { state.gameMin += 20; easeHeat(12); return ''; },
      saltflat: () => { const h = (state.gameMin % 1440) / 60; return h > 10 && h < 16 ? 'Out on the white, the water is there again, and gone again.' : 'Without the noon sun, it is only salt.'; },
      statue: (p, first) => { if (!first) { state.gameMin += 15; easeHeat(10); } return ''; },
      shadow: () => { const h = (state.gameMin % 1440) / 60; return h > 10.5 && h < 15.5 ? 'Its shadow is short now, almost gone. Rest.' : 'Its shadow lies long across the marks. Walk.'; },
    },
    restore(found, poi) {   // after loading a save
      if (found.includes('jars') && poi.jars) poi.jars.seal.visible = false;
      if (found.includes('bones') && poi.bones) poi.bones.fruit.visible = false;
    },
    animate(dt, t) {   // the salt flat glares at noon, and from a distance a mirage of water lies over it
      const s = poi.saltflat; if (!s) return;
      const noon = (1 - W.cover) * (1 - W.dust) * smooth(0.45, 0.9, sunElev), d = dist2(player.pos.x, player.pos.z, s.x, s.z);
      s.salt.material.emissive.setScalar(0.03 * noon);
      const a = noon * smooth(30, 70, d) * (1 - smooth(300, 480, d)) * (0.75 + 0.25 * Math.sin(t * 1.7) * Math.sin(t * 0.63));
      s.mirage.visible = a > 0.01; s.mirage.material.opacity = 0.35 * a; s.mirage.scale.set(1 + 0.04 * Math.sin(t * 0.9), 1, 1 + 0.04 * Math.cos(t * 0.7));
    },
  };
}
