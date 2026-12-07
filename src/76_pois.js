
/* ============================ points of interest: lore ============================ */
const LORE = WORLD.discoveries.lore;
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
const build = WORLD.discoveries.build;   // meshes, by discovery id
for (const p of POIS) { const o = build[p.id](p); scene.add(shadowed(o)); }

/* ============================ points of interest: interaction ============================ */
function discover(p) { if (!state.found.includes(p.id)) { state.found.push(p.id); sfx('pick'); return true; } return false; }
const POI_ACT = WORLD.discoveries.act;   // what happens when you look closer (returns extra text)
for (const p of POIS) interactables.push({ x: p.x, z: p.z, r: p.r * 0.6 + (p.inside ? 2 : 0.5), avail: () => true,
  label: () => state.found.includes(p.id) ? (LORE[p.id].again || 'look again') : 'look closer',
  act: () => { const first = discover(p); const extra = POI_ACT[p.id]?.(p, first); showLore(p, extra || ''); if (first) toast(`Added to your journal: ${LORE[p.id].title.toLowerCase()}.`); } });
