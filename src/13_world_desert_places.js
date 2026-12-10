/* ============================ world: the desert — places and landmarks ============================ */
// Mud-brick houses and wells (engine hooks WORLD.house / WORLD.well, called from 50_places.js just before buildPlaces), the Old Caravanserai,
// the Temple of Aveth, the cairns along the way and reeds round the pools. No rand() here: variation comes from hash1, so the desert's
// sequence (discoveries, life) doesn't move when these change. Parts are merged into one mesh per material (few draw calls).
{
  const D = WORLDS.desert;
  const hs = (x, z, k = 0) => hash1(x * 0.731 + z * 1.317 + k * 17.1);   // a stable 0..1 per place
  /* ---- the kit: each part is moved into world space and merged with the others of its material when built ---- */
  const KIT = new Map();
  const frame = (x, y, z, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
  function part(mat, geo, F, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, col) {
    const g = geo.index ? geo.toNonIndexed() : geo; g.deleteAttribute('uv'); g.clearGroups();
    if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); g.translate(x, y, z); if (F) g.applyMatrix4(F);
    if (col) { tmpC.set(col); const c = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < c.length; i += 3) { c[i] = tmpC.r; c[i + 1] = tmpC.g; c[i + 2] = tmpC.b; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
    if (!KIT.has(mat)) KIT.set(mat, []); KIT.get(mat).push(g); return g;
  }
  const buildKit = () => { KIT.forEach((gs, mat) => { const m = new THREE.Mesh(mergeGeometries(gs), mat); scene.add(shadowed(m)); }); KIT.clear(); };
  // hand-made walls: push vertices about by a world-space noise (same position, same push, so seams stay closed)
  const lumpy = (g, a) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(i, x + noise(x * 0.9 + y * 0.7, z * 0.9 - y * 0.5) * a, y, z + noise(z * 0.9 + 3.1, x * 0.9 + y * 0.6) * a); } return g; };
  const box = (w, h, d, sx = 1, sy = 1, sz = 1) => new THREE.BoxGeometry(w, h, d, sx, sy, sz);
  const cyl = (r0, r1, h, n = 8) => new THREE.CylinderGeometry(r1, r0, h, n);
  const dsCache = new Map(), toonDS = c => { if (!dsCache.has(c)) dsCache.set(c, new THREE.MeshToonMaterial({ color: c, gradientMap: gradTex, side: THREE.DoubleSide })); return dsCache.get(c); };
  const ring = (rIn, rOut, h, n = 16) => new THREE.LatheGeometry([[rIn, 0], [rIn, h], [rIn + 0.08, h + 0.1], [rOut - 0.08, h + 0.1], [rOut, h], [rOut + 0.06, 0]].map(([x, y]) => new THREE.Vector2(x, y)), n);
  const jar = (s) => new THREE.LatheGeometry([[0.001, 0], [0.18, 0.02], [0.3, 0.22], [0.33, 0.42], [0.24, 0.66], [0.12, 0.76], [0.13, 0.86], [0.001, 0.86]].map(([x, y]) => new THREE.Vector2(x * s, y * s)), 9);
  const archShape = (w, h, holes) => {   // a wall face w × h with round-topped openings [cx, width, springing height]
    const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.lineTo(-w / 2, 0);
    for (const [cx, ow, oh] of holes) { const p = new THREE.Path(), r = ow / 2; p.moveTo(cx - r, 0); p.lineTo(cx - r, oh); p.absarc(cx, oh, r, Math.PI, 0, true); p.lineTo(cx + r, 0); p.lineTo(cx - r, 0); s.holes.push(p); }
    return s;
  };
  const extrude = (shape, depth) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 8 }); g.translate(0, 0, -depth / 2); return g; };
  // red sandstone boulders, coloured per vertex (for the stone material)
  const redRock = (sd, k = 0) => { const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, col = [];
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + noise(x * 1.7 + sd, z * 1.7 + y * 1.3) * 0.35; p.setXYZ(i, x * n, y * n, z * n);
      tmpC.set('#a8654a').lerp(new THREE.Color('#c88a62'), clamp(noise(x * 2 + sd, y * 3) + 0.5 + k, 0, 1)).lerp(new THREE.Color('#7e4a38'), smooth(0.2, -0.8, y) * 0.5); col.push(tmpC.r, tmpC.g, tmpC.b); }
    g.computeVertexNormals(); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g; };
  const flatStone = (sd) => { const g = new THREE.DodecahedronGeometry(1, 0), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setXYZ(i, x * (1 + noise(x * 2 + sd, z * 2) * 0.25), p.getY(i), z); } g.computeVertexNormals(); return g; };
  const STONES = ['#b09078', '#9a7a64', '#c0a084', '#8c6e5c', '#a88a6c'];
  const PLASTER = ['#d9a877', '#e2b88e', '#cf9a74', '#e6c49c', '#d6a283', '#dcae8c'];
  const CLOTH = ['#c4614a', '#e8dcc2', '#5d7a8a', '#b8863a', '#a8443a', '#d9b068'];
  const WOOD = '#6a4c34', VIGA = '#5a3f2c', DARK = '#2a1e18', CLAY = '#b5653e';

  /* ---- oasis houses: flat roofs and parapets, vigas, small dark openings, a wind tower or an upper room, a cloth awning ---- */
  // (77_life.js puts chimney smoke at local (0.28 w, +6.1, -0.12 d): the upper room's chimney pot or the wind tower sits there)
  D.house = h => {
    const w = h.w, d = h.d, H = 3.5, y0 = minGround(h.x, h.z, Math.max(w, d) * 0.5) - 0.15, F = frame(h.x, y0, h.z, h.rot);
    const wm = toon(PLASTER[Math.floor(hs(h.x, h.z) * PLASTER.length)]), two = hs(h.x, h.z, 1) < 0.5, wood = toon(WOOD), dark = toon(DARK), vg = toon(VIGA);
    lumpy(part(wm, box(w, H + 1, d, 4, 2, 3), F, 0, H / 2 - 0.5), 0.07); lumpy(part(toon('#a87a58'), box(w + 0.12, 0.95, d + 0.12, 4, 1, 3), F, 0, -0.05, 0), 0.07);
    for (const s of [-1, 1]) { lumpy(part(wm, box(w, 0.5, 0.3, 4), F, 0, H + 0.25, s * (d / 2 - 0.15)), 0.05); lumpy(part(wm, box(0.3, 0.5, d - 0.6, 1, 1, 3), F, s * (w / 2 - 0.15), H + 0.25, 0), 0.05); }
    for (let x = -w / 2 + 0.55; x < w / 2 - 0.3; x += 0.85) for (const s of [-1, 1]) part(vg, cyl(0.08, 0.08, 0.6, 5), F, x, H - 0.35, s * (d / 2 + 0.2), 0, Math.PI / 2);
    part(dark, box(1.0, 1.95, 0.1), F, -0.2, 0.97, d / 2 + 0.03); part(wood, box(1.5, 0.16, 0.3), F, -0.2, 2.05, d / 2 + 0.06);
    for (const sx of [-1, 1]) part(winMat, box(0.5, 0.5, 0.1), F, -0.2 + sx * w * 0.32, 2.15, d / 2 + 0.03);
    part(winMat, box(0.1, 0.5, 0.5), F, w / 2 + 0.03, 2.1, 0); part(winMat, box(0.1, 0.4, 0.4), F, -w / 2 - 0.03, 2.3, -d * 0.2); part(winMat, box(0.4, 0.4, 0.1), F, -w * 0.25, 2.2, -d / 2 - 0.03);
    const cx = w * 0.28, cz = -d * 0.12;
    if (two) {   // an upper room at the back, over the hearth
      const w2 = w * 0.48, d2 = d * 0.62, ux = w / 2 - w2 / 2, uz = -d / 2 + d2 / 2;
      lumpy(part(wm, box(w2, 2.7, d2, 2, 1, 2), F, ux, H + 1.1, uz), 0.06);
      for (const s of [-1, 1]) { part(wm, box(w2, 0.35, 0.25), F, ux, H + 2.55, uz + s * (d2 / 2 - 0.12)); part(wm, box(0.25, 0.35, d2), F, ux + s * (w2 / 2 - 0.12), H + 2.55, uz); }
      for (let x = ux - w2 / 2 + 0.5; x < ux + w2 / 2 - 0.2; x += 0.85) part(vg, cyl(0.07, 0.07, 0.5, 5), F, x, H + 2.1, uz + d2 / 2 + 0.15, 0, Math.PI / 2);
      part(winMat, box(0.45, 0.55, 0.1), F, ux, H + 1.3, uz + d2 / 2 + 0.03);
      part(toon(CLAY), cyl(0.3, 0.22, 0.6, 7), F, cx, H + 2.7, cz);
    } else {      // a wind tower over the hearth, and a reed-mat shade on the roof terrace
      lumpy(part(wm, box(1.0, 6.4 - H + 0.1, 1.0, 1, 2, 1), F, cx, (6.4 + H - 0.1) / 2, cz), 0.04);
      for (const [sx, sz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) part(dark, box(sz ? 0.32 : 0.06, 0.8, sz ? 0.06 : 0.32), F, cx + sx * 0.51, 5.8, cz + sz * 0.51);
      part(wm, box(1.25, 0.15, 1.25), F, cx, 6.45, cz);
      const mx = -w * 0.22, mz = 0;
      for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) part(wood, cyl(0.05, 0.05, 1.8, 5), F, mx + px * 1.0, H + 0.9, mz + pz * 0.8);
      part(toon('#c9a86a'), box(2.3, 0.07, 1.9), F, mx, H + 1.82, mz);
      for (const s of [0, 1]) part(wood, cyl(0.045, 0.045, H + 0.8, 4), F, -w / 2 - 0.25, (H + 0.8) / 2 - 0.1, d * 0.15 + s * 0.5, 0, 0, -0.12);   // a ladder up the side
      for (let k = 0; k < 5; k++) part(wood, cyl(0.03, 0.03, 0.5, 4), F, -w / 2 - 0.2 - k * 0.05 + 0.1, 0.5 + k * 0.85, d * 0.15 + 0.25, 0, Math.PI / 2);
    }
    const ca = Math.cos(h.rot), sa = Math.sin(h.rot), wx = (lx, lz) => [h.x + ca * lx + sa * lz, h.z - sa * lx + ca * lz];
    if (h.role === 'bakery' || hs(h.x, h.z, 2) < 0.6) {   // an awning on three poles over the door (and the bread table)
      const x1 = -1.2, x2 = 3.0, zf = d / 2 + 2.6;
      part(toonDS(CLOTH[Math.floor(hs(h.x, h.z, 3) * CLOTH.length)]), box(x2 - x1 + 0.5, 0.04, 2.8), F, (x1 + x2) / 2, 2.42, d / 2 + 1.3, 0, 0.12);
      for (const px of [x1, (x1 + x2) / 2, x2]) { part(wood, cyl(0.06, 0.07, 2.3, 5), F, px, 1.15, zf); const [x, z] = wx(px, zf); addCollider(x, z, 0.08, 4.6); }
    }
    if (h.role === 'inn') {   // a rug over the parapet and a lamp by the door
      part(toon('#a8443a'), box(1.6, 1.4, 0.05), F, w * 0.25, H - 0.4, d / 2 + 0.05); part(toon('#d9b068'), box(1.6, 0.12, 0.06), F, w * 0.25, H - 0.85, d / 2 + 0.06);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), glowMat.clone()), [lx, lz] = wx(-1.1, d / 2 + 0.3);
      lamp.position.set(lx, y0 + 2.3, lz); scene.add(lamp); lanterns.push(lamp);
    }
    if (h.role === 'bakery') {   // a domed clay oven by the wall
      const ox = -w / 2 - 1.1, oz = d / 2 - 0.9, dome = new THREE.SphereGeometry(0.9, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2); dome.scale(1, 0.9, 1);
      part(toon('#b98a5e'), dome, F, ox, 0.1, oz); part(dark, box(0.45, 0.4, 0.1), F, ox, 0.35, oz + 0.84);
      const [x, z] = wx(ox, oz); addCollider(x, z, 0.9, 0.9);
    }
    for (const s of [-1, 0, 1]) addCollider(h.x + ca * s * w * 0.3, h.z - sa * s * w * 0.3, d / 2 + 0.2, two && s > 0 ? H + 2.7 : H + 0.5);
  };

  /* ---- oasis wells: a low mud-brick ring under a wooden frame, a pulley, a rope and a leather bucket; a trough beside ---- */
  D.well = w => {
    const F = frame(w.x, groundAt(w.x, w.z) - 0.2, w.z, hs(w.x, w.z) * 6), wood = toon(WOOD);
    lumpy(part(toonDS('#c79a6c'), ring(0.95, 1.35, 1.0), F), 0.05);
    part(toon('#2f5f6e'), new THREE.CircleGeometry(0.96, 14).rotateX(-Math.PI / 2), F, 0, 0.55);
    for (const s of [-1, 1]) part(wood, cyl(0.1, 0.08, 2.7, 6), F, s * 1.15, 1.35, 0);
    part(wood, cyl(0.07, 0.07, 2.6, 6), F, 0, 2.55, 0, 0, 0, Math.PI / 2);
    part(toon('#4e3626'), cyl(0.24, 0.24, 0.08, 10), F, 0, 2.35, 0, 0, 0, Math.PI / 2);
    part(toon('#c9b08a'), cyl(0.015, 0.015, 1.05, 3), F, 0.24, 1.8, 0);
    part(toon('#7a5236'), cyl(0.15, 0.21, 0.32, 8), F, 0.24, 1.15, 0);
    lumpy(part(toon('#b98d64'), box(1.7, 0.45, 0.65), F, 0, 0.2, 2.0), 0.04); part(toon('#3a6f7c'), box(1.4, 0.02, 0.4), F, 0, 0.44, 2.0);
    addCollider(w.x, w.z, 1.45, 2.8);
  };

  /* ---- landmarks ---- */
  D.buildPlaces = function (site) {
    const anim = [];
    // ---- reeds and stones round the oasis pools
    for (const p of PONDS) for (let i = 0; i < 52; i++) {
      const a = i / 52 * Math.PI * 2 + hs(p.x, i) * 0.12, r = p.r * (1.0 + hs(p.z, i, 1) * 0.25), x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, y = groundAt(x, z);
      if (pathDist(x, z) < 3.5 || FOOT.some(f => dist2(x, z, f.x, f.z) < f.r) || y > p.level + 1.2 || y < p.level - 0.5) continue;
      if (hs(x, z, 4) < 0.22) { const s = 0.3 + hs(x, z, 5) * 0.4, g = flatStone(i); g.scale(s, s * 0.45, s * 0.8); part(stoneMat, g, null, x, y + 0.05, z, a, 0, 0, STONES[i % 5]); continue; }
      const n = 4 + Math.floor(hs(x, z, 6) * 4);
      for (let k = 0; k < n; k++) { const ka = k * 2.4 + i, kr = 0.2 + hs(i, k) * 0.35, hgt = 1.1 + hs(k, i, 7) * 1.0, c = hs(i, k, 8) < 0.3 ? '#a59a5c' : '#6f8446';
        part(stoneMat, new THREE.ConeGeometry(0.05, hgt, 3).translate(0, hgt / 2, 0), null, x + Math.cos(ka) * kr, y - 0.1, z + Math.sin(ka) * kr, ka, Math.sin(ka) * 0.12, Math.cos(ka) * 0.12, c); }
    }

    // ---- cairns along the way, with now and then a post hung with a rag
    const rags = [], LEN = routeCum[routeCum.length - 1];
    for (let s = 45, n = 0; s < LEN - 30; s += 62 + hash1(s * 0.37) * 26) {
      const p = routeAt(s / LEN), l = Math.hypot(p.dx, p.dz) || 1, side = hash1(s * 1.7) < 0.5 ? -1 : 1, off = 3.6 + hash1(s * 2.3) * 1.6;
      const x = p.x - p.dz / l * off * side, z = p.z + p.dx / l * off * side, y = groundAt(x, z);
      if (SITES.some(q => dist2(x, z, q.x, q.z) < q.flat + 6) || PONDS.some(q => dist2(x, z, q.x, q.z) < q.r * 1.8) || FOOT.some(f => dist2(x, z, f.x, f.z) < f.r + 2) || pathDist(x, z) < 2.8 || slopeAt(x, z) > 0.45) continue;
      if (++n % 6 === 0) {
        part(toon('#857058'), cyl(0.12, 0.08, 2.5, 6), null, x, y + 1.1, z, 0, 0, (hash1(s) - 0.5) * 0.1);
        for (let k = 0; k < 4; k++) { const a = k * 1.7 + s, g = flatStone(k + s); g.scale(0.25, 0.15, 0.2); part(stoneMat, g, null, x + Math.cos(a) * 0.35, y + 0.08, z + Math.sin(a) * 0.35, a, 0, 0, STONES[k % 5]); }
        const rag = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.7, 0.17).translate(0, -0.35, 0), toonDS(['#c4614a', '#5d7a9a', '#e0c9a0'][n % 3])); rag.rotation.order = 'YXZ';
        rag.position.set(x, y + 2.15, z); rag.castShadow = true; scene.add(rag); rags.push(rag); addCollider(x, z, 0.3, 2.4); continue;
      }
      let yy = y - 0.1; const k0 = 4 + Math.floor(hash1(s * 3.1) * 3);
      for (let k = 0; k < k0; k++) { const r = (0.62 - k * 0.09) * (0.9 + hash1(s + k) * 0.25), t = r * 0.42, g = flatStone(s + k); g.scale(r, t, r * 0.85);
        part(stoneMat, g, null, x + (hash1(s * 5 + k) - 0.5) * 0.12, yy + t * 0.8, z + (hash1(s * 7 + k) - 0.5) * 0.12, hash1(s + k * 3) * 6, 0, 0, STONES[(k + n) % 5]); yy += t * 1.5; }
      for (let k = 0; k < 3; k++) { const a = k * 2.1 + s, g = flatStone(k * 9 + s); g.scale(0.18, 0.1, 0.15); part(stoneMat, g, null, x + Math.cos(a) * 0.9, y + 0.02, z + Math.sin(a) * 0.9, a, 0, 0, STONES[(k + 2) % 5]); }
      addCollider(x, z, 0.65, yy - y + 0.2);
    }

    // ---- the Old Caravanserai: a ruined courtyard, a gate toward the way you came, an arcade to sleep under, a dry cistern
    let cisternWater;
    {
      const S = site.serai, L = 10.5;
      let ci = 0, cd = 1e9; route.forEach((p, i) => { const d = dist2(p[0], p[1], S.x, S.z); if (d < cd) { cd = d; ci = i; } });
      const walk = dir => { let i = ci; while (route[i + dir] && dist2(route[i][0], route[i][1], S.x, S.z) < 28) i += dir; return route[i]; };
      const pin = walk(-1), pout = walk(1), ry = Math.atan2(pin[0] - S.x, pin[1] - S.z), ao = Math.atan2(pout[0] - S.x, pout[1] - S.z) - ry;
      const y0 = minGround(S.x, S.z, L) - 0.3, F = frame(S.x, y0, S.z, ry), ca = Math.cos(ry), sa = Math.sin(ry), wx = (lx, lz) => [S.x + ca * lx + sa * lz, S.z - sa * lx + ca * lz];
      const ex = Math.sin(ao), ez = Math.cos(ao), et = L / Math.max(Math.abs(ex), Math.abs(ez)), bx = ex * et, bz = ez * et;   // where the way out breaks through the wall
      const side = bx > 0 ? -1 : 1, mud = toon('#bb8b62'), mud2 = toon('#ae7f5a'), stone = toon('#a88a6c');
      // walls: a continuous broken skyline, low where the way breaks through; the arcade's back wall stands whole
      const hW = (nx, nz, u) => { const k = nx * 3 + nz * 7, lx = nx ? nx * L : u, lz = nz ? nz * L : u;
        if (nx === side) return 4.9 + noise(u * 0.5, 3) * 0.4;
        let h = (3.0 + noise(u * 0.16 + k, k * 1.3) * 3.6 + noise(u * 0.7 + k, 7) * 0.5) * smooth(2.0, 7, dist2(lx, lz, bx, bz));
        if (nz === 1) h = lerp(h, 5.6, smooth(5, 2.8, Math.abs(u)));
        return clamp(lerp(h, 5, smooth(L - 3, L, Math.abs(u)) * 0.5), 0.35, 5.4); };
      for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) for (let u = -L + 0.875; u < L; u += 1.75) {
        const lx = nx ? nx * L : u, lz = nz ? nz * L : u, db = dist2(lx, lz, bx, bz);
        if (nz === 1 && Math.abs(u) < 2.6) continue;            // the gate
        if (db < 2.6 && nx !== side) continue;                  // the breach
        const g = box(1.78, 1, 1.2, 2, 2, 1); g.translate(0, 0.5, 0); if (nx) g.rotateY(Math.PI / 2); g.translate(lx, -0.4, lz);
        const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.4) p.setY(i, -0.4 + (p.getY(i) + 0.4) * hW(nx, nz, nx ? p.getZ(i) : p.getX(i)));
        lumpy(part(hs(lx, lz, 1) < 0.5 ? mud : mud2, g, F), 0.1);
        const h = hW(nx, nz, u), [x, z] = wx(lx, lz); addCollider(x, z, 0.95, h);
        if (h < 2.2 && hs(lx, lz, 2) < 0.7) for (let k = 0; k < 4; k++) { const g = flatStone(k + lx); g.scale(0.35, 0.25, 0.3);   // fallen bricks
          part(stoneMat, g, F, lx + (hs(k, lz) - 0.5) * 2.4 + (nx ? -nx * 1.3 : 0), 0.3, lz + (hs(lx, k) - 0.5) * 2.4 + (nz ? -nz * 1.3 : 0), k, 0, 0, '#a97c58'); }
      }
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {   // corner towers, one fallen
        const h = (sx === -side && sz === -1) ? 2.4 : 5.8 + hs(sx, sz) * 0.8;
        lumpy(part(mud, cyl(1.7, 1.45, h + 0.5, 10), F, sx * L, h / 2 + 0.05, sz * L), 0.08); const [x, z] = wx(sx * L, sz * L); addCollider(x, z, 1.7, h);
      }
      // the gate: an arched gateway, taller than the walls
      lumpy(part(mud, extrude(archShape(5.6, 6.6, [[0, 2.8, 3.0]]), 1.7), F, 0, -0.3, L), 0.06);
      part(mud2, box(6.0, 0.35, 2.0), F, 0, 6.45, L); for (const s of [-1, 1]) { const [x, z] = wx(s * 2.15, L); addCollider(x, z, 0.75, 6.5); }
      // the arcade along one side: arches, a flat roof back to the wall, a rug and the ashes of someone's fire
      const ax = side * (L - 4.2), al = 2 * L - 2.6, holes = []; for (let k = 0; k < 5; k++) holes.push([-al / 2 + al / 5 * (k + 0.5), 2.5, 2.4]);
      lumpy(part(mud, extrude(archShape(al, 4.6, holes), 0.7).rotateY(Math.PI / 2), F, ax, -0.3, 0), 0.05);
      part(mud2, box(4.6, 0.4, al), F, side * (L - 2.1), 4.45, 0); part(mud, box(0.5, 0.3, al), F, ax, 4.8, 0);
      for (let k = 0; k <= 5; k++) { const [x, z] = wx(ax, -al / 2 + al / 5 * k); addCollider(x, z, 0.4, 4.6); }
      part(toon('#9a4a3a'), box(1.2, 0.03, 2.2), F, side * (L - 2.0), 0.32, -1.5); part(toon('#d9b068'), box(1.0, 0.035, 2.0), F, side * (L - 2.0), 0.33, -1.5);
      for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2, g = flatStone(k * 3); g.scale(0.22, 0.14, 0.2); part(stoneMat, g, F, side * (L - 2.4) + Math.cos(a) * 0.6, 0.38, 2.4 + Math.sin(a) * 0.6, a, 0, 0, '#8c7a6a'); }
      part(toon('#3a3430'), new THREE.CircleGeometry(0.45, 8).rotateX(-Math.PI / 2), F, side * (L - 2.4), 0.33, 2.4);
      // the dry cistern, off the middle of the way; after rain, a little water lies in it
      const cx = -side * 3.6, cz = 1.2, [wcx, wcz] = wx(cx, cz);
      lumpy(part(toonDS('#b49a7a'), ring(1.9, 2.4, 0.75, 18), F, cx, 0.2, cz), 0.06);
      part(toon('#3e3026'), new THREE.CircleGeometry(1.92, 18).rotateX(-Math.PI / 2), F, cx, 0.42, cz);
      cisternWater = new THREE.Mesh(new THREE.CircleGeometry(1.9, 18).rotateX(-Math.PI / 2), toon('#3f7f8e')); cisternWater.position.set(wcx, y0 + 0.5, wcz); cisternWater.visible = false; scene.add(cisternWater);
      addCollider(wcx, wcz, 2.4, 0.9);
    }

    // ---- the Temple of Aveth: a facade cut into the back of the cliff's recess, at the head of the canyon, the spring running out over the steps into a basin, a stele on the cliff top
    let goal, water, ripples = [];
    {
      const ax = cxz(-1250), fz = -1236, T = site.temple, ry = Math.atan2(T.x - ax, T.z - fz) * 0.5, y0 = T.h - 0.4;   // the front face, where the recess's back wall begins to rise; on the canyon floor
      const F = frame(ax, y0, fz, ry), ca = Math.cos(ry), sa = Math.sin(ry), wx = (lx, lz) => [ax + ca * lx + sa * lz, fz - sa * lx + ca * lz];
      const face = toon('#d6a385'), pale = toon('#e6c3a2'), relief = toon('#b07a5a'), dark = new THREE.MeshBasicMaterial({ color: 0x0a0605 });
      part(face, box(23, 1.0, 9), F, 0, 0.2, 2.6);                                                 // the terrace
      // the facade: a doorway into the dark, four pillars, an entablature, an upper storey with the hawk, a stepped crown
      const fs = new THREE.Shape(); fs.moveTo(-13, 0); fs.lineTo(13, 0); fs.lineTo(13, 19); fs.lineTo(9, 19); fs.lineTo(9, 23); fs.lineTo(4, 23); fs.lineTo(4, 27); fs.lineTo(-4, 27); fs.lineTo(-4, 23); fs.lineTo(-9, 23); fs.lineTo(-9, 19); fs.lineTo(-13, 19); fs.lineTo(-13, 0);
      const door = new THREE.Path(); door.moveTo(-2, 1.6); door.lineTo(2, 1.6); door.lineTo(2, 9.2); door.lineTo(-2, 9.2); door.lineTo(-2, 1.6); fs.holes.push(door);
      part(face, extrude(fs, 4), F, 0, 0, -2);
      const inner = new THREE.Mesh(box(4.2, 8, 0.4), dark), [ix, iz] = wx(0, -0.75); inner.position.set(ix, y0 + 5.4, iz); inner.rotation.y = ry; scene.add(inner);   // shallow: the recess wall rises right behind the facade
      for (const s of [-1, 1]) part(dark, box(0.3, 7.6, 0.8), F, s * 2.05, 5.4, -0.4);                 // the doorway's dark sides
      part(dark, box(4.1, 0.3, 0.8), F, 0, 9.05, -0.4);
      part(pale, box(5.2, 0.8, 0.6), F, 0, 9.8, 0.25);                                              // lintel
      for (const px of [-8.2, -3.6, 3.6, 8.2]) {
        part(pale, cyl(0.8, 0.72, 9.6, 12), F, px, 5.6, 1.4); part(pale, box(2.1, 0.6, 2.1), F, px, 10.7, 1.4); part(pale, box(2.0, 0.6, 2.0), F, px, 1.1, 1.4);
        const [x, z] = wx(px, 1.4); addCollider(x, z, 0.95, 11);
      }
      part(pale, box(20, 1.5, 2.8), F, 0, 11.75, 0.6); part(relief, box(20.4, 0.35, 3.0), F, 0, 12.6, 0.6);
      for (let k = -9; k <= 9; k++) part(relief, box(0.5, 0.5, 0.2), F, k * 1.05, 11.75, 2.05);         // a band of carved drops along the beam
      const hw = new THREE.Shape(), HW = [[0, 1.3], [0.55, 0.5], [2.4, 1.5], [4.3, 2.4], [5.6, 2.3], [4.6, 1.3], [3.4, 0.5], [1.1, -0.2], [0.75, -1.6], [0, -1.15], [-0.75, -1.6], [-1.1, -0.2], [-3.4, 0.5], [-4.6, 1.3], [-5.6, 2.3], [-4.3, 2.4], [-2.4, 1.5], [-0.55, 0.5]];
      hw.moveTo(...HW[0]); for (const p of HW.slice(1)) hw.lineTo(...p); hw.lineTo(...HW[0]);
      part(relief, extrude(hw, 0.4), F, 0, 16.4, 0.1);                                               // the hawk that led the first pilgrims
      for (const s of [-1, 1]) { part(pale, box(1.6, 5.5, 0.8), F, s * 7.6, 15.9, 0.2); part(relief, box(2.2, 0.5, 1.1), F, s * 7.6, 18.9, 0.2); }
      part(pale, box(8.6, 0.6, 1.2), F, 0, 23.1, 0.0); part(pale, box(3.4, 3.2, 1.6), F, 0, 25.0, 0.0); part(relief, cyl(0.9, 0.5, 1.4, 8), F, 0, 27.4, -0.3);
      // a few boulders fallen from the recess walls, at the corners of the terrace
      [[-12.5, 1.0, 4, 2.4, 1.8, 2.2], [12, 0.8, 5, 1.9, 1.5, 2], [-10.5, 0.5, 8.5, 1.1, 0.8, 1]].forEach(([x, y, z, sx, sy, sz], i) => {
        const g = redRock(i * 4.7, 0.1); g.scale(sx, sy, sz); part(stoneMat, g, F, x, y, z, i); const [cx, cz] = wx(x, z); addCollider(cx, cz, sx * 0.9, sy * 2); });
      for (let x = -13; x <= 13; x += 2.2) { const [cx, cz] = wx(x, -0.5); if (Math.abs(x) > 2.4) addCollider(cx, cz, 1.2, 20); }
      // steps up to the door, the spring running down them in a channel, and the basin
      for (let k = 0; k < 4; k++) part(pale, box(5.6, 0.4, 0.7), F, 0, 0.9 + k * 0.4 - 0.2, 4.3 - k * 0.7);
      water = new THREE.MeshToonMaterial({ color: 0x3f8fa0, gradientMap: gradTex, emissive: 0x0a3440, emissiveIntensity: 0.6 });
      const ch = box(0.7, 0.06, 4.6); ch.rotateX(-0.31); part(water, ch, F, 0, 1.25, 2.9); part(water, box(0.7, 0.06, 5.8), F, 0, 0.75, 7.6);
      for (const s of [-1, 1]) part(pale, box(0.25, 0.3, 5.8), F, s * 0.48, 0.7, 7.6);
      const bz = 13.2, [gx, gz] = wx(0, bz);
      lumpy(part(toonDS('#d8b892'), ring(2.8, 3.3, 0.8, 22), F, 0, 0.0, bz), 0.04);
      part(water, new THREE.CircleGeometry(2.85, 22).rotateX(-Math.PI / 2), F, 0, 0.78, bz);
      for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe8f4f0, transparent: true, depthWrite: false }));
        const [rx, rz] = wx(0, bz - 1.4); m.position.set(rx, y0 + 0.8, rz); scene.add(m); ripples.push(m); }
      addCollider(gx, gz, 3.3, 0.9);
      // votive jars: on the terrace, along the steps and round the basin; one sealed
      const JAR = [[-5.5, 0.7, 4.6], [-6.4, 0.7, 5.6], [5.8, 0.7, 4.9], [6.6, 0.7, 4.0], [-11, 0.7, 3.5], [11.4, 0.7, 5.2], [-3.4, 0, bz + 1.4], [3.6, 0, bz - 0.8], [3.0, 0, bz + 2.6], [-2.6, 0, bz - 2.5]];
      JAR.forEach(([x, y, z], i) => part(toonDS(i === 2 ? '#d9cbb0' : i % 3 ? CLAY : '#c98b5a'), jar(0.9 + hs(x, z) * 0.6), F, x, y, z));
      part(toon('#efe6d0'), cyl(0.14, 0.14, 0.06, 8), F, 5.8, 0.7 + 0.86 * (0.9 + hs(5.8, 4.9) * 0.6) + 0.02, 4.9);   // the wax cap
      for (const s of [-1, 1]) {   // lamps either side of the door, lit at night
        part(pale, cyl(0.3, 0.4, 1.4, 8), F, s * 5.6, 1.4, 3.2);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), glowMat.clone()), [lx, lz] = wx(s * 5.6, 3.2); lamp.position.set(lx, y0 + 2.35, lz); scene.add(lamp); lanterns.push(lamp);
      }
      // the stele on the cliff top above the notch: pale stone with a bronze cap that catches the sun, seen from far across the sand
      const sz = -1254, sy = minGround(ax, sz, 4) - 0.6, SF = frame(ax, sy, sz, Math.PI / 4);   // on the cliff top, just behind the recess
      part(pale, box(8, 3, 8), SF, 0, 1.0, 0); part(pale, box(6, 1.5, 6), SF, 0, 3.2, 0); part(toon('#efe0c4'), cyl(4.2, 2.6, 46, 4), SF, 0, 26.95, 0);
      part(new THREE.MeshToonMaterial({ color: 0xd2a650, gradientMap: gradTex, emissive: 0x4a3008, emissiveIntensity: 0.6 }), new THREE.ConeGeometry(2.6, 4.2, 4), SF, 0, 52.05, 0);
      goal = { x: gx, z: gz, r: 3.3 };
    }
    buildKit();
    return {
      animate(dt, t) {
        const wd = U.uWind.value, yaw = Math.atan2(wd.x, wd.y), lift = 0.25 + W.wind * 0.45;
        rags.forEach((r, i) => r.rotation.set(-(lift + Math.sin(t * (2.2 + W.wind * 2) + i * 1.7) * 0.15), yaw + Math.sin(t * 1.3 + i) * 0.2, 0));
        ripples.forEach((m, i) => { const f = (t * 0.35 + i / 3) % 1; m.scale.setScalar(0.3 + f * 1.0); m.material.opacity = (1 - f) * 0.45 * (1 - U.uNight.value * 0.8); });
        water.emissiveIntensity = 0.55 + Math.sin(t * 1.7) * 0.08;
        cisternWater.visible = U.uWet.value > 0.25;
      },
      goal,
    };
  };
}
