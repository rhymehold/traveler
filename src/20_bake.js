
/* ============================ vegetation placement ============================ */
const keepOut = [...SITES.map(s => ({ x: s.x, z: s.z, r: s.clear ?? s.flat * 0.8 })), ...FOOT.map(f => ({ ...f, r: f.r + 3 }))];
const forestAt = WORLD.forest, VEG = WORLD.vegetation, FORAGE = WORLD.forage || [];
// Vegetation types: how each is placed (40_props.js adds its meshes). scale = [min, range] (a world may override per type in vegetation.scale);
// pathGap = clearance from the path; collider(scale) = radius or 0; height(scale) = how tall it stands, for shade; ao = [radius, strength] of baked shade, × scale; trunk = shares the round-tree trunk mesh
const VEG_TYPES = {
  round: { scale: [0.75, 0.6], pathGap: 4.2, collider: sc => 0.45 * sc, height: sc => 8 * sc, ao: [4.2, 0.5], trunk: true },
  poplar: { scale: [0.75, 0.6], pathGap: 4.2, collider: sc => 0.45 * sc, height: sc => 9 * sc, ao: [2.4, 0.4], trunk: true },
  bush: { scale: [0.75, 0.6], pathGap: 2.6, ao: [1.8, 0.3] },
  rock: { scale: [0.5, 1.2], pathGap: 2.2, collider: sc => sc > 0.9 ? sc * 0.9 : 0, height: sc => 1.5 * sc },
  palm: { scale: [0.8, 0.45], pathGap: 3.6, collider: sc => 0.3 * sc, height: sc => 8 * sc, ao: [2.6, 0.35] },
  cactus: { scale: [0.7, 0.6], pathGap: 2.6, collider: sc => 0.4 * sc, height: sc => 4 * sc, ao: [1.2, 0.25] },
  scrub: { scale: [0.6, 0.7], pathGap: 2.0, ao: [1.1, 0.2] },
  deadtree: { scale: [0.7, 0.6], pathGap: 3.6, collider: sc => 0.3 * sc, height: sc => 6 * sc, ao: [1.6, 0.2] },
};
// one list per type: the valley's four always exist (other code reads them), then the world's own (vegetation.types)
const veg = Object.fromEntries([...new Set(['round', 'poplar', 'bush', 'rock', ...(VEG.types || [])])].map(k => [k, []]));
const forageOn = Object.fromEntries([...FORAGE].reverse().map(f => [f.host, f]));   // the forage a host type carries (one per type)
const taken = new Set();
for (let i = 0; i < VEG.tries; i++) {
  const x = X0 + 15 + rand() * (WX - 30), z = Z0 + 15 + rand() * (WZ - 30), h = groundAt(x, z), s = slopeAt(x, z);
  if (h > VEG.maxH || s > VEG.maxSlope) continue;
  if (PONDS.some(p => dist2(x, z, p.x, p.z) < p.r * 1.45)) continue;
  if (keepOut.some(k => dist2(x, z, k.x, k.z) < k.r)) continue;
  const key = Math.floor(x / 3.4) + ',' + Math.floor(z / 3.4); if (taken.has(key)) continue;
  const type = VEG.pick(x, z, s);
  if (!type) continue;
  const T = VEG_TYPES[type]; if (!T) throw new Error('unknown vegetation type ' + type);
  if (pathDist(x, z) < T.pathGap) continue;
  taken.add(key);
  const [s0, sr] = VEG.scale?.[type] || T.scale, sc = s0 + rand() * sr;
  const it = { x, z, h, s: sc, rot: rand() * Math.PI * 2, c: rand(), v: Math.floor(rand() * 2) };
  const fo = forageOn[type]; if (fo) { it.forage = rand() < (typeof fo.chance === 'function' ? fo.chance(x, z) : fo.chance) ? fo : null; it.has = !!it.forage; }   // one rand() per host plant
  (veg[type] ||= []).push(it);
  const cr = T.collider?.(sc); if (cr) addCollider(x, z, cr, T.height?.(sc) || 0);   // height casts shade (shadeAt)
}
// Fallen branches for firewood, near trees (vegetation.woodFrom: the types that drop it)
const WOOD = [];
for (const t of (VEG.woodFrom || ['round']).flatMap(k => veg[k] || [])) {
  if (rand() > 0.22) continue;
  const a = rand() * Math.PI * 2, d = 2.4 + rand() * 2.5, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
  if (pathDist(x, z) < 1.5 || PONDS.some(p => dist2(x, z, p.x, p.z) < p.r * 1.3)) continue;
  WOOD.push({ x, z, h: groundAt(x, z), rot: rand() * Math.PI, has: true });
}

/* ============================ baked ground colour, tallness, normals ============================ */
const P = WORLD.palette;
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const AO = new Float32Array(NX * NZ);
function splatAO(x, z, r, k) {
  const cx = (x - X0) / CELL, cz = (z - Z0) / CELL, rc = r / CELL;
  for (let iz = Math.max(0, Math.floor(cz - rc)); iz <= Math.min(NZ - 1, Math.ceil(cz + rc)); iz++)
    for (let ix = Math.max(0, Math.floor(cx - rc)); ix <= Math.min(NX - 1, Math.ceil(cx + rc)); ix++) {
      const d = Math.hypot(ix - cx, iz - cz) / rc; if (d < 1) AO[iz * NX + ix] = Math.max(AO[iz * NX + ix], Math.pow(1 - d, 1.4) * k);
    }
}
for (const k in veg) { const a = VEG_TYPES[k].ao; if (a) veg[k].forEach(t => splatAO(t.x, t.z, a[0] * t.s, a[1])); }
HOUSES.forEach(h => splatAO(h.x, h.z, Math.max(h.w, h.d) * 0.85, 0.35));
for (const s of SITES) if (s.ao) splatAO(s.x, s.z, s.ao.r, s.ao.k);

const NRM = new Float32Array(NX * NZ * 3);
const colorData = new Uint8Array(NX * NZ * 4), normalData = new Uint8Array(NX * NZ * 4);
// what the ground is made of, for close-up detail in the terrain shader: R rock · G snow · B trodden path · A village yard
const matData = new Uint8Array(NX * NZ * 4);
const villages = SITES.filter(s => s.kind === 'village'), rockFloors = SITES.filter(s => s.rockFloor);   // sheltered sites with a bare rock floor
for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) {
  const i = iz * NX + ix, x = X0 + ix * CELL, z = Z0 + iz * CELL, h = H[i];
  const hl = H[iz * NX + Math.max(0, ix - 1)], hr = H[iz * NX + Math.min(NX - 1, ix + 1)];
  const hd = H[Math.max(0, iz - 1) * NX + ix], hu = H[Math.min(NZ - 1, iz + 1) * NX + ix];
  let nx = hl - hr, ny = 2 * CELL, nz = hd - hu; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
  NRM.set([nx, ny, nz], i * 3);
  normalData.set([(nx * 0.5 + 0.5) * 255, (ny * 0.5 + 0.5) * 255, (nz * 0.5 + 0.5) * 255, 255], i * 4);
  const slope = Math.hypot(hr - hl, hu - hd) / (2 * CELL);

  const n2 = noise(x * 0.09, z * 0.09);
  let { c, tall, rk: mR, sn, pebbles = 0 } = WORLD.ground(x, z, h, slope, n2), mG = sn, mB = pebbles, mA = 0;   // pebbles: a world's own stony ground (path detail)
  for (const v of villages) { const yd = dist2(x, z, v.x, v.z) / v.flat; if (yd < 0.85) { const y = 1 - smooth(0.4, 0.85, yd); c = mix3(c, P.yard, y * 0.55); tall *= 1 - y * 0.8; mA = Math.max(mA, y); } }
  for (const ft of FOOT) { const d = dist2(x, z, ft.x, ft.z); if (d < ft.r + 2) { const k = smooth(ft.r + 2, ft.r, d); c = mix3(c, P.dirt, k * 0.7); tall *= 1 - k; mB = Math.max(mB, k * 0.8); } }
  for (const p of PONDS) {
    const d = dist2(x, z, p.x, p.z) / p.r; if (d > 1.5) continue;
    const shore = smooth(1.45, 1.0, d + n2 * 0.08); c = mix3(c, d < 0.98 ? P.wet : P.sand, shore * 0.85); tall *= 1 - shore; mB *= 1 - shore; mA *= 1 - shore;
  }
  for (const s of rockFloors) { const d = dist2(x, z, s.x, s.z); if (d < s.rockFloor[0]) { const k = smooth(s.rockFloor[0], s.rockFloor[1], d); c = mix3(c, P.rockD, k * 0.5); tall *= 1 - k; mR = Math.max(mR, k * 0.6); } }
  const pd = pathDist(x, z);
  if (pd < 3) { const pw = 1 - smooth(0.9, 2.0, pd + n2 * 0.6); c = mix3(c, sn > 0.5 ? P.snowPath : P.dirt, pw * 0.85); tall *= 1 - pw * 0.95; mB = Math.max(mB, pw); mR *= 1 - pw; }
  const mott = 0.95 + 0.1 * (noise(x * 0.35, z * 0.35) * 0.5 + 0.5), ao = 1 - AO[i];
  matData.set([mR * 255, mG * 255, mB * 255, mA * 255], i * 4);
  colorData.set([clamp(c[0] * mott * ao, 0, 1) * 255, clamp(c[1] * mott * ao, 0, 1) * 255, clamp(c[2] * mott * ao, 0, 1) * 255, clamp(tall, 0, 1) * 255], i * 4);
}
const heightTex = new THREE.DataTexture(H, NX, NZ, THREE.RedFormat, THREE.FloatType); heightTex.needsUpdate = true;
const colorTex = new THREE.DataTexture(colorData, NX, NZ, THREE.RGBAFormat);
Object.assign(colorTex, { colorSpace: THREE.SRGBColorSpace, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
const matTex = new THREE.DataTexture(matData, NX, NZ, THREE.RGBAFormat);
Object.assign(matTex, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true });
const normalTex = new THREE.DataTexture(normalData, NX, NZ, THREE.RGBAFormat);
Object.assign(normalTex, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true });
const ramp = x => 0.32 + 0.68 * smooth(0.47, 0.60, x);
const gradData = new Uint8Array(64); for (let i = 0; i < 64; i++) gradData[i] = ramp(i / 63) * 255;
const gradTex = new THREE.DataTexture(gradData, 64, 1, THREE.RedFormat);
Object.assign(gradTex, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true });
