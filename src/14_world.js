/* ============================ the world ============================ */
/* ---- journeys: which world this one takes place in ---- */
// Storage: traveler.save.v2 = journey save { v: 2, world, ... } · traveler.suspend.v1 = interruption save (with world)
//          traveler.walked = ids of completed journeys, in order (replays repeat) · traveler.next = world chosen for the next journey
const SAVE_KEY = 'traveler.save.v2', SAVE_KEY_V1 = 'traveler.save.v1', SUSPEND_KEY = 'traveler.suspend.v1', WALKED_KEY = 'traveler.walked', NEXT_KEY = 'traveler.next';
const readKey = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const writeKey = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } };
const dropKey = k => { try { localStorage.removeItem(k); } catch { } };
const WORLD_IDS = Object.keys(WORLDS);
const readWalked = () => (readKey(WALKED_KEY) || []).filter(id => typeof id === 'string');
// The valley is always the first journey; then a random world not yet walked; once all are walked, any of them.
function nextWorld(walked, ids = WORLD_IDS, rnd = Math.random()) {
  if (ids.includes('valley') && !walked.includes('valley')) return 'valley';
  const fresh = ids.filter(id => !walked.includes(id)), pool = fresh.length ? fresh : ids;
  return pool[Math.min(pool.length - 1, Math.floor(rnd * pool.length))];
}
{ const v1 = readKey(SAVE_KEY_V1); if (v1 && !readKey(SAVE_KEY)) writeKey(SAVE_KEY, { ...v1, v: 2, world: 'valley' }); dropKey(SAVE_KEY_V1); }   // saves from before worlds
const known = id => (WORLDS[id] ? id : null);
const WORLD = WORLDS[known(params.get('world')) || known(readKey(SUSPEND_KEY)?.world ?? (readKey(SUSPEND_KEY) ? 'valley' : null))
  || known(readKey(SAVE_KEY)?.world) || known(readKey(NEXT_KEY)) || nextWorld(readWalked())] || WORLDS.valley;
if (!params.has('world') && !known(readKey(NEXT_KEY))) writeKey(NEXT_KEY, WORLD.id);   // so a reload doesn't pick a different world
const journey = { get walked() { return readWalked(); }, get next() { return readKey(NEXT_KEY); }, get number() { return readWalked().length + 1; } };
seed = WORLD.seed;
{ const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) perm[i] = p[i & 255]; }
const { x0: X0, z0: Z0, wx: WX, wz: WZ, cell: CELL } = WORLD.bounds;
const NX = WX / CELL + 1, NZ = WZ / CELL + 1;
const cxz = WORLD.centre, baseHeight = WORLD.baseHeight;
// Endless worlds (WORLD.endless): past the bounds the ground blends over EDGE_BAND into endless.height and goes on forever (outer sand in 32_sand.js)
const ENDLESS = WORLD.endless || null, EDGE_BAND = 6 * CELL, edgeOut = (x, z) => Math.max(X0 - x, x - X0 - WX, Z0 - z, z - Z0 - WZ);   // > 0 outside the bounds

// Safe places along the way
const SITES = WORLD.sites.map(s => ({ ...s }));
for (const s of SITES) { s.x = s.x ?? cxz(s.z) + s.off; s.h = baseHeight(s.x, s.z) - (s.sink || 0); delete s.sink; }
const siteById = Object.fromEntries(SITES.map(s => [s.id, s]));

/* ============================ the path ============================ */
function makePath(a, b, stopA, stopB, wobble) {
  const pts = [], len = dist2(a.x, a.z, b.x, b.z), n = Math.ceil(len / 7);
  const nx = -(b.z - a.z) / len, nz = (b.x - a.x) / len;
  for (let i = 0; i <= n; i++) {
    const t = i / n; if (t * len < stopA || t * len > len - stopB) continue;
    const off = Math.sin(t * Math.PI) * (Math.sin(t * 6.0 + wobble) * 14 + noise(t * 3 + wobble, 4.2) * 22);
    pts.push([lerp(a.x, b.x, t) + nx * off, lerp(a.z, b.z, t) + nz * off]);
  }
  return pts;
}
const route = WORLD.route(siteById);
const segs = []; for (let i = 0; i < route.length - 1; i++) segs.push([...route[i], ...route[i + 1]]);
let routeLen = 0; for (const [ax, az, bx, bz] of segs) routeLen += Math.hypot(bx - ax, bz - az);
const SEG_CELL = 16, segGrid = new Map();
segs.forEach((s, idx) => {
  const [ax, az, bx, bz] = s, m = 9;
  for (let gx = Math.floor((Math.min(ax, bx) - m) / SEG_CELL); gx <= Math.floor((Math.max(ax, bx) + m) / SEG_CELL); gx++)
    for (let gz = Math.floor((Math.min(az, bz) - m) / SEG_CELL); gz <= Math.floor((Math.max(az, bz) + m) / SEG_CELL); gz++) {
      const k = gx + ',' + gz; if (!segGrid.has(k)) segGrid.set(k, []); segGrid.get(k).push(idx);
    }
});
function pathDist(x, z) {
  const list = segGrid.get(Math.floor(x / SEG_CELL) + ',' + Math.floor(z / SEG_CELL)); if (!list) return 99;
  let best = 99;
  for (const i of list) {
    const [ax, az, bx, bz] = segs[i], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < best) best = d;
  }
  return best;
}

/* ============================ ponds ============================ */
const PONDS = [];
for (const p of WORLD.ponds) {
  const base = cxz(p.z) + p.off;
  let x = base;
  for (let k = 0; k < 40; k++) {
    x = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 4;
    const okPath = pathDist(x, p.z) > p.r + 6 && pathDist(x + p.r, p.z) > 6 && pathDist(x - p.r, p.z) > 6;
    const okSite = SITES.every(s => dist2(x, p.z, s.x, s.z) > s.flat + p.r + 3);
    if (okPath && okSite) break;
  }
  const h0 = baseHeight(x, p.z);
  PONDS.push({ x, z: p.z, r: p.r, h0, level: h0 - 1.0 });
}

const FLATS = [];
for (const s of SITES) FLATS.push({ x: s.x, z: s.z, r: s.flat, h: s.h });
for (const p of PONDS) { FLATS.push({ x: p.x, z: p.z, r: p.r * 2.2, h: p.h0 }); FLATS.push({ x: p.x, z: p.z, r: p.r * 1.3, h: p.h0 - 3.5, bowl: true }); }
function heightAt(x, z) {
  let h = baseHeight(x, z);
  for (const f of FLATS) { const d = Math.hypot(x - f.x, z - f.z); if (d < f.r) h = lerp(h, f.h, f.bowl ? smooth(f.r, f.r * 0.38, d) : smooth(f.r, f.r * 0.45, d)); }
  return h;
}
const H = new Float32Array(NX * NZ);
for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) H[iz * NX + ix] = heightAt(X0 + ix * CELL, Z0 + iz * CELL);
function groundAt(x, z) {
  const fx = clamp((x - X0) / CELL, 0, NX - 1.001), fz = clamp((z - Z0) / CELL, 0, NZ - 1.001);
  const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz, i = iz * NX + ix;
  const g = lerp(lerp(H[i], H[i + 1], tx), lerp(H[i + NX], H[i + NX + 1], tx), tz); if (!ENDLESS) return g;
  const e = edgeOut(x, z); return e <= 0 ? g : lerp(g, ENDLESS.height(x, z), smooth(0, EDGE_BAND, e));
}
function slopeAt(x, z) { const e = 2; return Math.hypot(groundAt(x + e, z) - groundAt(x - e, z), groundAt(x, z + e) - groundAt(x, z - e)) / (2 * e); }
const pondAt = (x, z, k = 1) => PONDS.find(p => dist2(x, z, p.x, p.z) < p.r * k);

/* ============================ colliders ============================ */
const COLL = 8, collGrid = new Map();
// h = height above the ground (0 = no shade); shadeAt (75_player.js) treats each collider as a column of radius max(r, 0.3 h), so a tree's canopy shades
function addCollider(x, z, r, h = 0) {
  const c = { x, z, r, h, y: h ? groundAt(x, z) : 0 }, R = Math.max(r, 0.3 * h);
  for (let gx = Math.floor((x - R) / COLL); gx <= Math.floor((x + R) / COLL); gx++)
    for (let gz = Math.floor((z - R) / COLL); gz <= Math.floor((z + R) / COLL); gz++) {
      const k = gx + ',' + gz; if (!collGrid.has(k)) collGrid.set(k, []); collGrid.get(k).push(c);
    }
}
function collide(pos) {
  const list = collGrid.get(Math.floor(pos.x / COLL) + ',' + Math.floor(pos.z / COLL)); if (!list) return;
  for (const c of list) {
    const dx = pos.x - c.x, dz = pos.z - c.z, r = c.r + 0.35, d2 = dx * dx + dz * dz;
    if (d2 < r * r && d2 > 1e-6) { const d = Math.sqrt(d2); pos.x = c.x + dx / d * r; pos.z = c.z + dz / d * r; }
  }
}

/* ============================ settlement layout ============================ */
const FOOT = [];       // cleared footprints {x,z,r}
const HOUSES = [];     // {x,z,rot,w,d,wall,roof,site,role}
function layoutVillage(site, n, extra) {
  const placed = [];
  for (let tries = 0; placed.length < n && tries < 4000; tries++) {
    const a = rand() * Math.PI * 2, r = 13 + rand() * (site.flat * 0.55 - 13);
    const x = site.x + Math.cos(a) * r, z = site.z + Math.sin(a) * r;
    if (pathDist(x, z) < 7.5) continue;
    if (placed.some(h => dist2(h.x, h.z, x, z) < 12) || extra.some(e => dist2(e.x, e.z, x, z) < 10)) continue;
    const w = 6 + rand() * 2.5, d = 4.8 + rand() * 1.4;
    placed.push({ x, z, w, d, rot: Math.atan2(site.x - x, site.z - z) + (rand() - .5) * 0.4, site: site.id,
      wall: ['#efe6d2', '#e8dcc2', '#d9cdb4', '#f2ebdc'][Math.floor(rand() * 4)], roof: ['#b89b5e', '#a95c45', '#6d6a75', '#9c5340'][Math.floor(rand() * 4)] });
  }
  placed[0].role = 'inn'; placed[0].w += 2; if (placed[1]) placed[1].role = 'bakery';
  for (const h of placed) { HOUSES.push(h); FOOT.push({ x: h.x, z: h.z, r: Math.max(h.w, h.d) * 0.65 }); }
  return placed;
}
function spotNear(site, rMin, rMax, avoid) {
  for (let i = 0; i < 3000; i++) {
    const a = rand() * Math.PI * 2, r = rMin + rand() * (rMax - rMin), x = site.x + Math.cos(a) * r, z = site.z + Math.sin(a) * r;
    if (pathDist(x, z) < 4) continue; if (avoid.some(o => dist2(o.x, o.z, x, z) < (o.r || 6) + 3)) continue;
    return { x, z };
  }
  return { x: site.x + rMin, z: site.z };
}
const WELLS = [], BASKETS = [];
function basketBy(h) {   // a bread basket on a table by a house's door
  const fx = h.x + Math.sin(h.rot) * (h.d / 2 + 1.6) + Math.cos(h.rot) * 2.2, fz = h.z + Math.cos(h.rot) * (h.d / 2 + 1.6) - Math.sin(h.rot) * 2.2;
  return { x: fx, z: fz, rot: h.rot, site: h.site, day: -1 };
}
const SPOTS = WORLD.settle(siteById) || {};   // world-specific spots for its own props

/* ============================ points of interest (layout only; meshes & lore in 76_pois.js) ============================ */
const routeCum = [0]; for (let i = 1; i < route.length; i++) routeCum.push(routeCum[i - 1] + dist2(route[i - 1][0], route[i - 1][1], route[i][0], route[i][1]));
function routeAt(t) {
  const L = clamp(t, 0, 1) * routeCum[routeCum.length - 1]; let i = routeCum.findIndex(c => c >= L); i = clamp(i, 1, route.length - 1);
  const a = route[i - 1], b = route[i], f = (L - routeCum[i - 1]) / ((routeCum[i] - routeCum[i - 1]) || 1);
  return { x: lerp(a[0], b[0], f), z: lerp(a[1], b[1], f), dx: b[0] - a[0], dz: b[1] - a[1] };
}
const POIS = [];
function poiSearch(d, side, slopeMax) {
  const p = routeAt(d.t), l = Math.hypot(p.dx, p.dz) || 1, ux = p.dx / l, uz = p.dz / l, nx = -uz * side, nz = ux * side;
  let best = null, bestScore = -1e9;
  for (let k = 0; k < 90; k++) {
    const off = d.off * (0.6 + (k % 10) / 10 * 0.8), along = (Math.floor(k / 10) - 4) * 9;
    const x = p.x + nx * off + ux * along, z = p.z + nz * off + uz * along;
    if (slopeAt(x, z) > slopeMax || pathDist(x, z) < (d.minPath ?? 8)) continue;
    if (PONDS.some(q => dist2(x, z, q.x, q.z) < q.r * 1.7) || SITES.some(s => dist2(x, z, s.x, s.z) < s.flat + 5)) continue;
    if (FOOT.some(f => dist2(x, z, f.x, f.z) < f.r + d.r + 4) || POIS.some(o => dist2(x, z, o.x, o.z) < 30)) continue;
    const score = d.high ? groundAt(x, z) - Math.abs(off - d.off) * 0.1 : -Math.abs(off - d.off) - Math.abs(along) * 0.3;
    if (score > bestScore) { bestScore = score; best = { x, z }; }
  }
  return best && { ...best, rot: Math.atan2(p.x - best.x, p.z - best.z) };
}
for (const d of WORLD.pois) {
  if (d.at) { const st = siteById[d.at]; POIS.push({ ...d, x: st.x, z: st.z, rot: 0 }); continue; }
  const s0 = d.maxSlope ?? 0.33;
  const best = poiSearch(d, d.side, s0) || poiSearch(d, -d.side, s0) || poiSearch(d, d.side, s0 + 0.2) || poiSearch(d, -d.side, s0 + 0.2);
  if (!best) { console.warn('no spot for', d.id); continue; }
  POIS.push({ ...d, ...best });
  FOOT.push({ x: best.x, z: best.z, r: d.r });
}
