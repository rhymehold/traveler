
/* ============================ points of interest: lore ============================ */
// The valley's lore: four winds meet at the shrine. Ysmer (north) carries prayers up the mountain,
// Calan (east) brings mornings and rain, Orra (south) is warm and comes from the sea beyond Elsmere,
// Tes (west) is restless and brings the storms.
const LORE = {
  cairn: { title: 'A wayside cairn', text: 'A cairn of river stones, each one carried here by someone setting out. Faded ribbons are tied around its base. You add a stone of your own.' },
  milestone: { title: 'An old milestone', text: 'Its letters are soft with moss: <i>SHRINE — IV DAYS</i>. The road must have been longer once, or the walkers slower.' },
  camp: { title: 'A cold campsite', text: 'Ashes long cold, a ring of stones, a blanket stiff with old rain. Whoever camped here turned back — the bootprints lead south. They left their firewood behind.' },
  listening: { title: 'The Listening Stone', text: 'A tall stone pierced by a single hole. The people of the valley say it is how Tes, the west wind, speaks.' },
  statue: { title: 'A fallen statue', text: 'A robed figure, sunk to its knees and leaning, one arm raised toward the north. The plinth reads <i>YSMER, WHO CARRIES THE PRAYERS</i>. They say the north wind takes every wish up the mountain — if you ask it there.' },
  spring: { title: 'A spring in the rocks', text: 'Clear water wells up into a basin carved long ago. Someone has scratched a small spiral on its rim: the sign of the Four Winds. You drink, and fill your waterskin.' },
  bench: { title: 'A bench beneath a lone tree', text: 'A weathered bench looking out over the valley. Carved into the backrest: <i>Mara rested here, and was glad she did.</i> You sit with her for a while.' },
  grave: { title: 'A traveler’s grave', text: 'A low mound and a plain stone, with wildflowers someone still tends. The stone says only: <i>SHE WALKED AS FAR AS SHE COULD.</i>' },
  shepherd: { title: 'A shepherd’s shelter', text: 'Three walls of an old shepherd’s shelter. Tucked into a niche, wrapped in waxed cloth: a hard loaf and a note — <i>For whoever needs it. — B.</i>' },
  chimes: { title: 'Chimes in a dead pine', text: 'Someone has hung chimes of bone and copper in the branches of a dead pine. Each has a name scratched into it. They turn in the wind and remember for whoever cannot.' },
  chapel: { title: 'The keepers’ chapel', text: 'A roofless chapel, and its bell lying cracked in the grass. This was the shrine’s first bell, until Tes threw it down the mountain in a storm. The new one, they say, was carried up by hand.' },
  staff: { title: 'A pilgrim’s staff', text: 'A staff wedged upright among the stones, ribbons tied at its top — the old custom for those who come this far: leave something behind, and go on lighter.' },
  paintings: { title: 'Paintings in the rock', text: 'On the back wall, in faded ochre: four spirals turning toward a single point, and beneath them, dozens of small hand prints. People have sheltered here for a very long time.' },
};
const $lore = document.getElementById('lore'), $journal = document.getElementById('journal');
let loreT = 0, lorePoi = null;
function showLore(poi, extra = '') {
  const L = LORE[poi.id]; $lore.querySelector('h3').textContent = L.title; $lore.querySelector('p').innerHTML = L.text + (extra ? ' ' + extra : '');
  $lore.style.opacity = 1; loreT = 16; lorePoi = poi;
}
function updateLore(dt) {
  if (loreT <= 0) return; loreT -= dt;
  if (loreT <= 0 || mapOpen || (lorePoi && dist2(player.pos.x, player.pos.z, lorePoi.x, lorePoi.z) > lorePoi.r + 9)) { loreT = 0; $lore.style.opacity = 0; }
}
function updateJournal() {
  const found = POIS.filter(p => state.found.includes(p.id));
  $journal.innerHTML = `<h3>Journal</h3><p style="font-style:italic;color:#8a7a5a">${found.length} of ${POIS.length} things found along the way.</p>` +
    (found.length ? found.map(p => `<h4>${LORE[p.id].title}</h4><p>${LORE[p.id].text}</p>`).join('') : '<p style="margin-top:1em">Nothing yet. It is sometimes worth leaving the path.</p>');
}
function drawFoundPois(ctx, tx, tz) {
  ctx.fillStyle = '#7a5a3e';
  for (const p of POIS) if (state.found.includes(p.id)) { ctx.save(); ctx.translate(tx(p.x), tz(p.z)); ctx.rotate(Math.PI / 4); ctx.fillRect(-6, -6, 12, 12); ctx.restore(); }
}

/* ============================ points of interest: models ============================ */
const poi = Object.fromEntries(POIS.map(p => [p.id, p]));
const stoneCols = ['#a39e92', '#958f84', '#b3ab9c', '#8f897e'];
const ribbonCols = ['#f1e8d4', '#e0b964', '#c4614a', '#7fa36a', '#5d6b80', '#d98fa0'];
const poiAnim = [];   // things that sway
function at(p, yOff = 0) { const g = new THREE.Group(); g.position.set(p.x, groundAt(p.x, p.z) + yOff, p.z); g.rotation.y = p.rot; return g; }
function rib(len, col) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, len, 0.02), toon(col)); m.geometry.translate(0, -len / 2, 0); return m; }
const build = {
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
    addCollider(p.x, p.z, 1.0); return g;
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
    addCollider(p.x, p.z, 1.2); const c = Math.cos(p.rot), s = Math.sin(p.rot); addCollider(p.x + c * 2.8, p.z - s * 2.8, 1.0); return g;
  },
  spring(p) {
    const g = at(p, -0.3), rmat = new THREE.MeshToonMaterial({ gradientMap: gradTex, vertexColors: true });
    for (let i = 0; i < 5; i++) { const r = new THREE.Mesh(rockGeo(i * 2.7 + 40, 0.7), rmat); const a = Math.PI * (0.6 + i * 0.2), s = 1.2 + rand() * 0.8; r.scale.set(s, s * 1.3, s); r.position.set(Math.cos(a) * 2.2, s * 0.6, Math.sin(a) * 2.2); g.add(r); }
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.1, 0.7, 16, 1, true), toon('#a99f8a')); basin.material.side = THREE.DoubleSide; basin.position.y = 0.5; g.add(basin);
    const water = new THREE.Mesh(new THREE.CircleGeometry(0.95, 16).rotateX(-Math.PI / 2), new THREE.MeshToonMaterial({ color: 0x4f9ab0, gradientMap: gradTex, emissive: 0x1d4a5a })); water.position.y = 0.72; g.add(water);
    addCollider(p.x, p.z, 1.0); return g;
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
    const c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y); addCollider(p.x - s * 2.75, p.z - c * 2.75, 0.6);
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
    const c = Math.cos(p.rot), s = Math.sin(p.rot); addCollider(p.x - s * 2.2, p.z - c * 2.2, 0.9); addCollider(p.x - c * 2.2, p.z + s * 2.2, 0.7); return g;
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
    const wall = (x, z, w, d, h) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, h / 2, z); g.add(b); const c = Math.cos(p.rot), s = Math.sin(p.rot); addCollider(p.x + c * x + s * z, p.z - s * x + c * z, Math.max(w, d) / 2 * 0.6); };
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
    const back = HOLLOW.open + Math.PI, bx = Math.sin(back) * 3.3, bz = Math.cos(back) * 3.3;
    m.position.set(HOLLOW.x + bx, groundAt(HOLLOW.x, HOLLOW.z) + 2.2, HOLLOW.z + bz); m.lookAt(HOLLOW.x, m.position.y, HOLLOW.z);
    p.mat = m.material; return m;
  },
};
function addCairnStone(p, s = 0.3) {
  const k = p.stones++, ring = k < 5 ? 0.5 : k < 8 ? 0.28 : 0.05;
  const st = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), toon(stoneCols[k % 4]));
  const a = k * 2.4; st.position.set(Math.cos(a) * ring, 0.2 + Math.min(k, 9) * 0.17 + (k > 9 ? (k - 9) * 0.12 : 0), Math.sin(a) * ring); st.rotation.set(rand(), rand(), rand()); st.scale.y = 0.65;
  st.castShadow = true; p.group.add(st);
}
for (const p of POIS) { const o = build[p.id](p); scene.add(shadowed(o)); }

/* ============================ points of interest: interaction ============================ */
function discover(p) { if (!state.found.includes(p.id)) { state.found.push(p.id); sfx('pick'); return true; } return false; }
const POI_ACT = {
  cairn: (p, first) => { if (first) addCairnStone(p, 0.26); },
  camp: (p, first) => { if (first) { state.inv.wood = Math.min(6, state.inv.wood + 2); p.logs.forEach(l => l.visible = false); return 'You take two pieces of firewood.'; } },
  listening: () => W.wind > 1.05 ? 'It is singing now — a low, steady note that you feel in your chest.' : 'Today it is silent. Perhaps when the wind rises.',
  spring: () => { state.needs.water = 100; state.inv.skin = 100; sfx('water'); },
  bench: (p, first) => { state.gameMin += 20; if (first) state.needs.warmth = Math.min(100, state.needs.warmth + 5); return ''; },
  shepherd: (p, first) => { if (first) { state.inv.bread = Math.min(4, state.inv.bread + 1); p.loaf.visible = false; return 'You take the loaf, and leave the note.'; } },
};
for (const p of POIS) interactables.push({ x: p.x, z: p.z, r: p.r * 0.6 + (p.inside ? 2 : 0.5), avail: () => true,
  label: () => state.found.includes(p.id) ? (p.id === 'spring' ? 'drink from the spring' : 'look again') : 'look closer',
  act: () => { const first = discover(p); const extra = POI_ACT[p.id]?.(p, first); showLore(p, extra || ''); if (first) toast(`Added to your journal: ${LORE[p.id].title.toLowerCase()}.`); } });
