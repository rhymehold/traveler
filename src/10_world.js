import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const params = new URLSearchParams(location.search);
const PREVIEW = params.has('preview'), DEBUG = params.has('debug'), TEST = params.has('test');
// ?test makes runs repeatable for the regression tests: seeded Math.random and a fixed frame time (see 90_start.js)
if (TEST) { let s = 98765; Math.random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }
await new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));

/* ============================ noise & helpers ============================ */
let seed = 7041988;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const perm = new Uint8Array(512);
{ const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) perm[i] = p[i & 255]; }
const GX = [1, -1, 1, -1, 1, -1, 0, 0], GZ = [1, 1, -1, -1, 0, 0, 1, -1];
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
function noise(x, y) {
  const fx = Math.floor(x), fy = Math.floor(y), X = fx & 255, Y = fy & 255; x -= fx; y -= fy;
  const u = fade(x), v = fade(y), a = perm[X] + Y, b = perm[X + 1] + Y;
  const g = (h, dx, dy) => { h &= 7; return GX[h] * dx + GZ[h] * dy; };
  return lerp(lerp(g(perm[a], x, y), g(perm[b], x - 1, y), u), lerp(g(perm[a + 1], x, y - 1), g(perm[b + 1], x - 1, y - 1), u), v);
}
function fbm(x, y, oct = 5) { let s = 0, a = 1, f = 1, n = 0; for (let i = 0; i < oct; i++) { s += a * noise(x * f + i * 17.3, y * f - i * 9.1); n += a; a *= 0.5; f *= 2.03; } return s / n; }
const hash1 = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/* ============================ the valley ============================ */
// x runs across the valley, z along it: the journey starts in the south (z ≈ +1300) and ends in the north (z ≈ -1270).
const X0 = -500, Z0 = -1500, WX = 1000, WZ = 3000, CELL = 2.5;
const NX = WX / CELL + 1, NZ = WZ / CELL + 1;
const cxz = z => 85 * Math.sin(z * 0.0021 + 0.5) + 45 * Math.sin(z * 0.0053 + 2.0);   // valley centre line
const PEAK = { x: cxz(-1270), z: -1270 };
function baseHeight(x, z) {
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
}

// Safe places along the way
const SITES = [
  { id: 'elsmere', name: 'Elsmere', kind: 'village', z: 1290, off: 0, r: 40, flat: 50 },
  { id: 'oldtree', name: 'the Old Tree', kind: 'wild', z: 640, off: 55, r: 15, flat: 22 },
  { id: 'hollow', name: 'Hollow Rock', kind: 'wild', z: -60, off: 160, r: 8, flat: 16 },
  { id: 'brindle', name: 'Brindlemoor', kind: 'village', z: -760, off: -45, r: 34, flat: 42 },
  { id: 'shrine', name: 'the Shrine of the Four Winds', kind: 'goal', z: PEAK.z, off: 0, r: 13, flat: 18 },
];
for (const s of SITES) { s.x = s.id === 'shrine' ? PEAK.x : cxz(s.z) + s.off; s.h = baseHeight(s.x, s.z) - (s.id === 'shrine' ? 1 : 0); }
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
const SPIRAL_R0 = 215;
const spiralStart = { x: PEAK.x, z: PEAK.z + SPIRAL_R0 };
const route = [];
route.push(...makePath(siteById.elsmere, siteById.oldtree, 0, 0, 1.3));
route.push(...makePath(siteById.oldtree, siteById.hollow, 0, 0, 4.1));
route.push(...makePath(siteById.hollow, siteById.brindle, 0, 0, 2.7));
route.push(...makePath(siteById.brindle, spiralStart, 0, 0, 5.5));
for (let i = 0; i <= 64; i++) {                                    // one turn up around the mountain
  const t = i / 64, a = Math.PI / 2 - t * Math.PI * 2, r = lerp(SPIRAL_R0, 6, Math.pow(t, 0.85));
  route.push([PEAK.x + Math.cos(a) * r, PEAK.z + Math.sin(a) * r]);
}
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
for (const p of [{ z: 990, off: -60, r: 11 }, { z: 612, off: 88, r: 12 }, { z: 300, off: -45, r: 9 }, { z: -390, off: 50, r: 11 }, { z: -1010, off: 70, r: 8 }]) {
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
  return lerp(lerp(H[i], H[i + 1], tx), lerp(H[i + NX], H[i + NX + 1], tx), tz);
}
function slopeAt(x, z) { const e = 2; return Math.hypot(groundAt(x + e, z) - groundAt(x - e, z), groundAt(x, z + e) - groundAt(x, z - e)) / (2 * e); }
const pondAt = (x, z, k = 1) => PONDS.find(p => dist2(x, z, p.x, p.z) < p.r * k);

/* ============================ colliders ============================ */
const COLL = 8, collGrid = new Map();
function addCollider(x, z, r) {
  const c = { x, z, r };
  for (let gx = Math.floor((x - r) / COLL); gx <= Math.floor((x + r) / COLL); gx++)
    for (let gz = Math.floor((z - r) / COLL); gz <= Math.floor((z + r) / COLL); gz++) {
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
const MILL_POS = spotNear(siteById.brindle, 20, 30, []);
FOOT.push({ ...MILL_POS, r: 6 });
const elsHouses = layoutVillage(siteById.elsmere, 7, []);
const briHouses = layoutVillage(siteById.brindle, 3, [MILL_POS]);
const WELLS = [spotNear(siteById.elsmere, 5, 11, FOOT), spotNear(siteById.brindle, 5, 11, [...FOOT, { ...MILL_POS, r: 8 }])];
WELLS.forEach(w => FOOT.push({ ...w, r: 2.6 }));
const BASKETS = [elsHouses[1], briHouses[1] || briHouses[0]].map(h => {
  const fx = h.x + Math.sin(h.rot) * (h.d / 2 + 1.6) + Math.cos(h.rot) * 2.2, fz = h.z + Math.cos(h.rot) * (h.d / 2 + 1.6) - Math.sin(h.rot) * 2.2;
  return { x: fx, z: fz, rot: h.rot, site: h.site, day: -1 };
});
// Hollow Rock opens toward the valley centre
const HOLLOW = siteById.hollow; HOLLOW.open = Math.atan2(cxz(HOLLOW.z) - HOLLOW.x, 0);
const OLD = siteById.oldtree;

/* ============================ points of interest (layout only; meshes & lore in 75_life.js) ============================ */
const routeCum = [0]; for (let i = 1; i < route.length; i++) routeCum.push(routeCum[i - 1] + dist2(route[i - 1][0], route[i - 1][1], route[i][0], route[i][1]));
function routeAt(t) {
  const L = clamp(t, 0, 1) * routeCum[routeCum.length - 1]; let i = routeCum.findIndex(c => c >= L); i = clamp(i, 1, route.length - 1);
  const a = route[i - 1], b = route[i], f = (L - routeCum[i - 1]) / ((routeCum[i] - routeCum[i - 1]) || 1);
  return { x: lerp(a[0], b[0], f), z: lerp(a[1], b[1], f), dx: b[0] - a[0], dz: b[1] - a[1] };
}
const POI_DEF = [
  { id: 'cairn', t: 0.035, off: 30, side: 1, r: 3 }, { id: 'milestone', t: 0.1, off: 4, side: -1, r: 1.5, minPath: 2.5 },
  { id: 'camp', t: 0.17, off: 55, side: -1, r: 4 }, { id: 'listening', t: 0.3, off: 70, side: 1, r: 3, high: true },
  { id: 'statue', t: 0.36, off: 50, side: -1, r: 5 }, { id: 'spring', t: 0.49, off: 45, side: -1, r: 4 },
  { id: 'bench', t: 0.55, off: 60, side: 1, r: 6, high: true }, { id: 'grave', t: 0.6, off: 32, side: -1, r: 3 },
  { id: 'shepherd', t: 0.645, off: 70, side: -1, r: 6 }, { id: 'chimes', t: 0.71, off: 55, side: 1, r: 4 },
  { id: 'chapel', t: 0.79, off: 48, side: -1, r: 8, maxSlope: 0.45 }, { id: 'staff', t: 0.9, off: 22, side: 1, r: 2, maxSlope: 0.85 },
];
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
for (const d of POI_DEF) {
  const s0 = d.maxSlope ?? 0.33;
  const best = poiSearch(d, d.side, s0) || poiSearch(d, -d.side, s0) || poiSearch(d, d.side, s0 + 0.2) || poiSearch(d, -d.side, s0 + 0.2);
  if (!best) { console.warn('no spot for', d.id); continue; }
  POIS.push({ ...d, ...best });
  FOOT.push({ x: best.x, z: best.z, r: d.r });
}
POIS.push({ id: 'paintings', x: HOLLOW.x, z: HOLLOW.z, r: 2, rot: 0, inside: true });
