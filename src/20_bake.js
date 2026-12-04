
/* ============================ vegetation placement ============================ */
const keepOut = [...SITES.map(s => ({ x: s.x, z: s.z, r: s.id === 'oldtree' ? 20 : s.flat * 0.8 })), ...FOOT.map(f => ({ ...f, r: f.r + 3 }))];
const forestAt = (x, z) => fbm(x * 0.008 + 300, z * 0.008 - 120, 4);
const veg = { round: [], poplar: [], bush: [], rock: [] };
const taken = new Set();
for (let i = 0; i < 170000; i++) {
  const x = X0 + 15 + rand() * (WX - 30), z = Z0 + 15 + rand() * (WZ - 30), h = groundAt(x, z), s = slopeAt(x, z);
  if (h > 172 || s > 0.75) continue;
  if (PONDS.some(p => dist2(x, z, p.x, p.z) < p.r * 1.45)) continue;
  if (keepOut.some(k => dist2(x, z, k.x, k.z) < k.r)) continue;
  const key = Math.floor(x / 3.4) + ',' + Math.floor(z / 3.4); if (taken.has(key)) continue;
  const f = forestAt(x, z), r = rand(), wall = Math.abs(x - cxz(z)) > 210;
  let type = null;
  if (f > 0.1) { if (r < 0.06) type = (wall || s > 0.32 || rand() < 0.15) ? 'poplar' : 'round'; else if (r < 0.08) type = 'bush'; }
  else if (f > 0.02) { if (r < 0.012) type = 'bush'; else if (r < 0.016) type = 'round'; }
  else if (r < 0.0016) type = wall ? 'poplar' : 'round';
  else if (r < 0.0042) type = 'rock';
  else if (r < 0.0062 && !wall) type = 'bush';
  if (!type) continue;
  if (pathDist(x, z) < (type === 'bush' ? 2.6 : type === 'rock' ? 2.2 : 4.2)) continue;
  taken.add(key);
  const sc = type === 'bush' ? 0.75 + rand() * 0.6 : type === 'rock' ? 0.5 + rand() * 1.2 : 0.75 + rand() * 0.6;
  const it = { x, z, h, s: sc, rot: rand() * Math.PI * 2, c: rand(), v: Math.floor(rand() * 2) };
  if (type === 'bush') { it.berry = rand() < 0.45; it.has = it.berry; }
  veg[type].push(it);
  if (type === 'round' || type === 'poplar') addCollider(x, z, 0.45 * sc);
  if (type === 'rock' && sc > 0.9) addCollider(x, z, sc * 0.9);
}
// Fallen branches for firewood, near trees
const WOOD = [];
for (const t of veg.round) {
  if (rand() > 0.22) continue;
  const a = rand() * Math.PI * 2, d = 2.4 + rand() * 2.5, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
  if (pathDist(x, z) < 1.5 || PONDS.some(p => dist2(x, z, p.x, p.z) < p.r * 1.3)) continue;
  WOOD.push({ x, z, h: groundAt(x, z), rot: rand() * Math.PI, has: true });
}

/* ============================ baked ground colour, tallness, normals ============================ */
const P = {
  sand: [0.86, 0.80, 0.63], wet: [0.55, 0.52, 0.42], sage: [0.47, 0.63, 0.35], yg: [0.62, 0.74, 0.35],
  deep: [0.32, 0.52, 0.30], ochre: [0.82, 0.71, 0.38], dry: [0.68, 0.66, 0.42], rock: [0.60, 0.57, 0.52],
  rockD: [0.46, 0.44, 0.43], snow: [0.84, 0.85, 0.88], dirt: [0.66, 0.55, 0.40], yard: [0.60, 0.58, 0.40], snowPath: [0.72, 0.70, 0.66],
};
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const AO = new Float32Array(NX * NZ);
function splatAO(x, z, r, k) {
  const cx = (x - X0) / CELL, cz = (z - Z0) / CELL, rc = r / CELL;
  for (let iz = Math.max(0, Math.floor(cz - rc)); iz <= Math.min(NZ - 1, Math.ceil(cz + rc)); iz++)
    for (let ix = Math.max(0, Math.floor(cx - rc)); ix <= Math.min(NX - 1, Math.ceil(cx + rc)); ix++) {
      const d = Math.hypot(ix - cx, iz - cz) / rc; if (d < 1) AO[iz * NX + ix] = Math.max(AO[iz * NX + ix], Math.pow(1 - d, 1.4) * k);
    }
}
veg.round.forEach(t => splatAO(t.x, t.z, 4.2 * t.s, 0.5));
veg.poplar.forEach(t => splatAO(t.x, t.z, 2.4 * t.s, 0.4));
veg.bush.forEach(t => splatAO(t.x, t.z, 1.8 * t.s, 0.3));
HOUSES.forEach(h => splatAO(h.x, h.z, Math.max(h.w, h.d) * 0.85, 0.35));
splatAO(OLD.x, OLD.z, 20, 0.45); splatAO(HOLLOW.x, HOLLOW.z, 10, 0.5);

const NRM = new Float32Array(NX * NZ * 3);
const colorData = new Uint8Array(NX * NZ * 4), normalData = new Uint8Array(NX * NZ * 4);
// what the ground is made of, for close-up detail in the terrain shader: R rock · G snow · B trodden path · A village yard
const matData = new Uint8Array(NX * NZ * 4);
const villages = SITES.filter(s => s.kind === 'village');
for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) {
  const i = iz * NX + ix, x = X0 + ix * CELL, z = Z0 + iz * CELL, h = H[i];
  const hl = H[iz * NX + Math.max(0, ix - 1)], hr = H[iz * NX + Math.min(NX - 1, ix + 1)];
  const hd = H[Math.max(0, iz - 1) * NX + ix], hu = H[Math.min(NZ - 1, iz + 1) * NX + ix];
  let nx = hl - hr, ny = 2 * CELL, nz = hd - hu; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
  NRM.set([nx, ny, nz], i * 3);
  normalData.set([(nx * 0.5 + 0.5) * 255, (ny * 0.5 + 0.5) * 255, (nz * 0.5 + 0.5) * 255, 255], i * 4);
  const slope = Math.hypot(hr - hl, hu - hd) / (2 * CELL);

  const n1 = clamp(fbm(x * 0.006, z * 0.006, 3) * 1.6 + 0.5, 0, 1), n2 = noise(x * 0.09, z * 0.09);
  let c = mix3(P.sage, P.yg, smooth(0.3, 0.75, n1)), tall = 0.62 + n1 * 0.15;
  const o = smooth(0.12, 0.3, fbm(x * 0.0095 + 40, z * 0.0095 - 20, 3));
  c = mix3(c, P.ochre, o * 0.85); tall = lerp(tall, 1.0, o);
  const f = smooth(0.04, 0.2, forestAt(x, z));
  c = mix3(c, P.deep, f * 0.75); tall = lerp(tall, 0.45, f);
  c = mix3(c, P.dry, smooth(110, 170, h) * 0.6); tall *= 1 - smooth(140, 200, h) * 0.6;
  const rk = clamp(smooth(0.8, 1.2, slope + n2 * 0.1) + smooth(190, 220, h + n2 * 12) * 0.8, 0, 1);
  c = mix3(c, mix3(P.rock, P.rockD, clamp(n2 + 0.5, 0, 1)), rk); tall *= 1 - rk;
  let mR = rk, mG = 0, mB = 0, mA = 0;
  const sn = smooth(222, 236, h + n2 * 10) * (1 - smooth(0.95, 1.4, slope));
  c = mix3(c, P.snow, sn); tall *= 1 - sn; mG = sn; mR *= 1 - sn;
  for (const v of villages) { const yd = dist2(x, z, v.x, v.z) / v.flat; if (yd < 0.85) { const y = 1 - smooth(0.4, 0.85, yd); c = mix3(c, P.yard, y * 0.55); tall *= 1 - y * 0.8; mA = Math.max(mA, y); } }
  for (const ft of FOOT) { const d = dist2(x, z, ft.x, ft.z); if (d < ft.r + 2) { const k = smooth(ft.r + 2, ft.r, d); c = mix3(c, P.dirt, k * 0.7); tall *= 1 - k; mB = Math.max(mB, k * 0.8); } }
  for (const p of PONDS) {
    const d = dist2(x, z, p.x, p.z) / p.r; if (d > 1.5) continue;
    const shore = smooth(1.45, 1.0, d + n2 * 0.08); c = mix3(c, d < 0.98 ? P.wet : P.sand, shore * 0.85); tall *= 1 - shore; mB *= 1 - shore; mA *= 1 - shore;
  }
  if (Math.abs(x - HOLLOW.x) < 20 && Math.abs(z - HOLLOW.z) < 20) { const k = smooth(12, 6, dist2(x, z, HOLLOW.x, HOLLOW.z)); c = mix3(c, P.rockD, k * 0.5); tall *= 1 - k; mR = Math.max(mR, k * 0.6); }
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
