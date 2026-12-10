
/* ============================ soft blob geometry & materials ============================ */
function blobGeo({ count, spread, rad, detail = 1, stretchY = 1, lift = 0, flatBottom = 0, lump = 0.25 }) {
  const parts = [];
  for (let i = 0; i < count; i++) {
    const r = rad * (0.65 + rand() * 0.5), a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * spread;
    const g = new THREE.IcosahedronGeometry(r, detail); g.deleteAttribute('uv');
    g.translate(Math.cos(a) * d, (rand() - 0.35) * spread * 0.7, Math.sin(a) * d); parts.push(g);
  }
  const g = parts.length > 1 ? mergeGeometries(parts) : parts[0]; g.scale(1, stretchY, 1); g.computeBoundingBox();
  const c = new THREE.Vector3(); g.boundingBox.getCenter(c);
  const ry = (g.boundingBox.max.y - g.boundingBox.min.y) / 2;
  const p = g.attributes.position, n = g.attributes.normal, col = [], v = new THREE.Vector3(), sc = new THREE.Vector3(1, 1 / stretchY, 1);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    if (flatBottom && v.y < c.y) v.y = c.y - (c.y - v.y) * flatBottom;
    const dir = v.clone().sub(c).multiply(sc).normalize();
    v.addScaledVector(dir, noise(v.x * 0.7 + 3, v.z * 0.7 + v.y * 0.5) * lump);
    p.setXYZ(i, v.x, v.y + lift, v.z); n.setXYZ(i, dir.x, dir.y, dir.z);
    const k = 0.62 + 0.38 * smooth(-ry, ry * 0.8, v.y - c.y); col.push(k, k, k);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}
const swayMat = (opts, amount = 0.035) => {
  const m = new THREE.MeshToonMaterial({ gradientMap: gradTex, vertexColors: true, ...opts });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uWind = U.uWind; sh.uniforms.uWindStr = U.uWindStr; sh.uniforms.uGust = U.uGust;
    sh.vertexShader = 'uniform float uTime, uWindStr; uniform vec2 uWind, uGust;\n' + GUST_GLSL + sh.vertexShader.replace('#include <project_vertex>', /* glsl */`
      vec4 mvPosition = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition; vec3 ip = instanceMatrix[3].xyz;
      #else
        vec3 ip = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      #endif
      mvPosition = modelMatrix * mvPosition;
      float hgt = max(mvPosition.y - ip.y - 2.0, 0.0);
      float sw = gustField(ip.xz, uGust, uWind) * 1.1 + sin(uTime * 2.9 + ip.z * 0.11) * 0.2 + 0.25;   // trees bend as a gust passes
      mvPosition.xz += normalize(uWind) * sw * hgt * ${amount.toFixed(3)} * uWindStr * 1.6;
      mvPosition = viewMatrix * mvPosition;
      gl_Position = projectionMatrix * mvPosition;`);
    patchToon(sh);
  };
  return m;
};
const leafMat = swayMat({});
const barkMat = new THREE.MeshToonMaterial({ color: 0x6e5038, gradientMap: gradTex });
const stoneMat = new THREE.MeshToonMaterial({ gradientMap: gradTex, vertexColors: true });
const toonCache = new Map();
const toon = (c) => { if (!toonCache.has(c)) toonCache.set(c, new THREE.MeshToonMaterial({ color: c, gradientMap: gradTex })); return toonCache.get(c); };
const winMat = new THREE.MeshToonMaterial({ color: 0x3b3a45, gradientMap: gradTex, emissive: 0xffb45e, emissiveIntensity: 0 });
const dummy = new THREE.Object3D(), tmpC = new THREE.Color();
function shadowed(o) { o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; }
const pick = (arr, k) => tmpC.set(arr[Math.floor(k * arr.length) % arr.length]).offsetHSL((k * 7 % 1 - .5) * 0.02, 0, (k * 13 % 1 - .5) * 0.06).clone();

/* ============================ vegetation meshes (chunked, two levels of detail) ============================ */
const CH = 250, chunks = new Map();
function chunkOf(x, z) {
  const cx = Math.floor((x - X0) / CH), cz = Math.floor((z - Z0) / CH), k = cx + ',' + cz;
  if (!chunks.has(k)) chunks.set(k, { x: X0 + (cx + 0.5) * CH, z: Z0 + (cz + 0.5) * CH, near: [], far: [], bush: [] });
  return chunks.get(k);
}
function makeInst(geo, mat, items, place, colorFn, shadow = true) {
  const m = new THREE.InstancedMesh(geo, mat, items.length); m.castShadow = shadow; m.receiveShadow = true;
  items.forEach((it, i) => { place(it, dummy); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); if (colorFn) m.setColorAt(i, colorFn(it)); });
  m.computeBoundingSphere(); scene.add(m); return m;
}
function byChunk(items, fn) { const g = new Map(); for (const it of items) { const c = chunkOf(it.x, it.z); if (!g.has(c)) g.set(c, []); g.get(c).push(it); } g.forEach((arr, c) => fn(c, arr)); }
const place = (it, d) => { d.position.set(it.x, it.h - 0.2, it.z); d.rotation.set(0, it.rot, 0); d.scale.setScalar(it.s); };
const trunkGeo = new THREE.CylinderGeometry(0.22, 0.42, 5, 6, 1, true); trunkGeo.translate(0, 2.3, 0);
makeInst(trunkGeo, barkMat, Object.keys(veg).filter(k => VEG_TYPES[k].trunk).flatMap(k => veg[k]), place);
// near and far meshes per chunk (far = null: a small plant, shown only within 420 m)
const vegChunks = (arr, near, far, mat, color) => byChunk(arr, (c, a) => {
  if (!far) return c.bush.push(makeInst(near, mat, a, place, color));
  c.near.push(makeInst(near, mat, a, place, color)); c.far.push(makeInst(far, mat, a, place, color, false));
});
const vcol = (g, f) => { const p = g.attributes.position, col = []; for (let i = 0; i < p.count; i++) { const k = f(p.getX(i), p.getY(i), p.getZ(i)); col.push(k, k, k); } g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g; };
const tube = (r0, r1, len, seg) => { const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, true); g.deleteAttribute('uv'); g.translate(0, len / 2, 0); return g; };
const along = (g, from, dir) => { g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize())); g.translate(from.x, from.y, from.z); return g; };
// a palm: a leaning, curving trunk with darker rings, and a crown of drooping fronds (v = how far it leans)
const palmLean = v => 0.9 + v * 0.8, palmTop = v => new THREE.Vector3(palmLean(v), 7.6, 0);
function palmTrunk(v, seg) {
  const parts = [], n = 7, pt = t => new THREE.Vector3(palmLean(v) * t * t, 7.6 * t, 0);
  for (let i = 0; i < n; i++) { const a = pt(i / n), b = pt((i + 1) / n), d = b.clone().sub(a); parts.push(along(tube(0.3 - i * 0.022, 0.3 - (i + 1) * 0.022, d.length() + 0.05, seg), a, d)); }
  return vcol(mergeGeometries(parts), (x, y) => 0.78 + 0.22 * Math.abs(Math.sin(y * 4.2)));
}
function palmCrown(v, fronds, seg) {
  const parts = [], top = palmTop(v);
  for (let i = 0; i < fronds; i++) {
    const a = i / fronds * Math.PI * 2 + (i % 2) * 0.3, up = i % 3 === 0 ? 0.5 : 0.15, len = 3.2 + (i % 3) * 0.35, pos = [], idx = [];
    const cx = Math.cos(a), cz = Math.sin(a), px = -cz, pz = cx;
    for (let j = 0; j <= seg; j++) {   // a strip with a raised midrib, arching up and then drooping
      const t = j / seg, w = Math.sin(Math.PI * Math.min(1, t * 1.15)) * 0.55 + 0.04, d = t * len, y = up * d * 1.6 - d * d * 0.16;
      pos.push(d * cx - px * w, y - w * 0.3, d * cz - pz * w, d * cx, y + 0.06, d * cz, d * cx + px * w, y - w * 0.3, d * cz + pz * w);
      if (j) { const o = (j - 1) * 3; idx.push(o, o + 3, o + 1, o + 1, o + 3, o + 4, o + 1, o + 4, o + 2, o + 2, o + 4, o + 5); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    g.translate(top.x, top.y, top.z); parts.push(vcol(g.toNonIndexed(), (x, y) => 0.7 + 0.3 * smooth(top.y - 1.5, top.y + 0.6, y)));
  }
  const c = new THREE.IcosahedronGeometry(0.45, 1); c.deleteAttribute('uv'); c.translate(top.x, top.y - 0.1, top.z); parts.push(vcol(c, () => 0.6));
  return mergeGeometries(parts);
}
// a saguaro: a ribbed column with n arms that bend upward
function cactusGeo(n, seg) {
  const pill = (r, len) => { const g = new THREE.CapsuleGeometry(r, len, 3, seg); g.deleteAttribute('uv'); g.translate(0, len / 2, 0); return g; };
  const parts = [(g => g.translate(0, -0.2, 0))(pill(0.38, 3.6))];
  for (let i = 0; i < n; i++) {
    const a = i * 2.3 + 0.4, y = 1.3 + i * 0.55, out = 0.62 + (i % 2) * 0.12, h = 1.0 + ((i + 1) % 3) * 0.35, cx = Math.cos(a), cz = Math.sin(a);
    const elbow = new THREE.CapsuleGeometry(0.24, out, 3, seg); elbow.deleteAttribute('uv'); elbow.rotateZ(Math.PI / 2); elbow.rotateY(-a); elbow.translate(cx * out / 2, y, cz * out / 2);
    parts.push(elbow, pill(0.25, h).translate(cx * out, y, cz * out));
  }
  const g = mergeGeometries(parts), p = g.attributes.position;   // ribs: the radius ripples ten times around
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = 1 + 0.07 * Math.cos(Math.atan2(z, x) * 10); p.setX(i, x * k); p.setZ(i, z * k); }
  g.computeVertexNormals(); return vcol(g, (x, y, z) => 0.8 + 0.2 * Math.cos(Math.atan2(z, x) * 10));
}
// a dead tree: a bare trunk forking into thinning branches (v = variant; hash1, not rand())
function deadGeo(v, seg) {
  const parts = [], rnd = k => hash1(k * 12.9898 + v * 78.233);
  const grow = (from, dir, len, r, depth, k) => {
    parts.push(along(tube(r, r * 0.62, len, seg), from, dir));
    if (depth === 0) return;
    const end = from.clone().addScaledVector(dir, len * 0.97), n = depth > 1 && rnd(k) > 0.6 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd(k + i) * 1.2 + k, tilt = 0.45 + rnd(k + i + 7) * 0.45;
      const d = new THREE.Vector3(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)).add(dir.clone().multiplyScalar(0.6)).normalize();
      grow(end, d, len * (0.6 + rnd(k + i + 3) * 0.15), r * 0.62, depth - 1, k * 3 + i + 1);
    }
  };
  grow(new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(0.08 * (v - 0.5), 1, 0).normalize(), 2.6 + v * 0.6, 0.24, 3, 1);
  return vcol(mergeGeometries(parts), (x, y) => 0.75 + 0.25 * smooth(0, 4, y));
}
const ROUND_COLS = ['#5d9446', '#4f853f', '#6c9e4a', '#58833c', '#62904a'], GOLD_COLS = ['#c9a646', '#d28c46', '#b9a24a'];
const leafColor = it => it.c < 0.07 ? pick(GOLD_COLS, it.c * 14) : pick(ROUND_COLS, it.c);
const poplarColor = it => pick(['#3f6c43', '#4a7a47', '#45703e'], it.c);
const bushColor = it => pick(['#5a8c45', '#6c9a4c', '#4f7f40'], it.c);
const frondMat = swayMat({ side: THREE.DoubleSide });
// the meshes of each vegetation type (VEG_TYPES is in 20_bake.js). build(items) makes its geometry only if the world grows the type: keep the rand() order.
// anchor(item) = the local point its forage hangs around (default the foot of the plant)
let roundNear;   // also the lone tree of a valley discovery
VEG_TYPES.round.build = arr => {
  roundNear = [0, 1].map(v => blobGeo({ count: 7 + v * 2, spread: 2.5, rad: 2.35, detail: 2, lift: 4.9, flatBottom: 0.55, lump: 0.32 }));
  const roundFar = blobGeo({ count: 3, spread: 2.0, rad: 2.8, detail: 1, lift: 4.9, flatBottom: 0.55, lump: 0.2 });
  byChunk(arr, (c, arr) => {
    for (let v = 0; v < 2; v++) { const sub = arr.filter(t => t.v === v); if (sub.length) c.near.push(makeInst(roundNear[v], leafMat, sub, place, leafColor)); }
    c.far.push(makeInst(roundFar, leafMat, arr, place, leafColor, false));
  });
};
VEG_TYPES.poplar.build = arr => vegChunks(arr, blobGeo({ count: 6, spread: 1.0, rad: 1.5, detail: 2, stretchY: 2.2, lift: 6.2, lump: 0.22 }), blobGeo({ count: 2, spread: 0.6, rad: 1.7, detail: 1, stretchY: 2.4, lift: 6.2, lump: 0.1 }), leafMat, poplarColor);
VEG_TYPES.bush.build = arr => vegChunks(arr, blobGeo({ count: 4, spread: 1.1, rad: 1.0, detail: 2, lift: 0.5, flatBottom: 0.4, lump: 0.15 }), null, leafMat, bushColor);
VEG_TYPES.rock.build = arr => makeInst(blobGeo({ count: 1, spread: 0, rad: 1, detail: 2, flatBottom: 0.35, lump: 0.22 }), stoneMat, arr,
  (it, d) => { d.position.set(it.x, it.h - 0.25 * it.s, it.z); d.rotation.set(0, it.rot, 0); d.scale.set(it.s * 1.3, it.s * 0.9, it.s); },
  it => pick(['#a39e92', '#958f84', '#aaa596'], it.c));
VEG_TYPES.palm.build = arr => {
  const trunkC = it => pick(['#8a7258', '#7d6a55', '#94795c'], it.c), frondC = it => pick(['#5f8a3c', '#6f9443', '#557f3a', '#7a9245'], it.c);
  for (let v = 0; v < 2; v++) {
    const sub = arr.filter(t => t.v === v); if (!sub.length) continue;
    vegChunks(sub, palmTrunk(v, 7), palmTrunk(v, 4), leafMat, trunkC); vegChunks(sub, palmCrown(v, 11, 6), palmCrown(v, 7, 3), frondMat, frondC);
  }
};
VEG_TYPES.palm.anchor = it => palmTop(it.v);
VEG_TYPES.cactus.build = arr => {
  const col = it => pick(['#5d8a4a', '#4f7d46', '#6a9250'], it.c), arms = it => Math.floor(it.rot / (Math.PI * 2) * 3) % 3;
  for (let n = 0; n < 3; n++) { const sub = arr.filter(t => arms(t) === n); if (sub.length) vegChunks(sub, cactusGeo(n + 1, 10), cactusGeo(n + 1, 6), stoneMat, col); }
};
VEG_TYPES.cactus.anchor = () => new THREE.Vector3(0, 3.3, 0);
VEG_TYPES.scrub.build = arr => vegChunks(arr, blobGeo({ count: 7, spread: 1.0, rad: 0.6, detail: 1, stretchY: 0.8, lift: 0.4, flatBottom: 0.5, lump: 0.25 }), null, leafMat,
  it => pick(['#8f9a62', '#9c9466', '#7f8a5a', '#a8a070'], it.c));
VEG_TYPES.deadtree.build = arr => {
  const col = it => pick(['#a39a8c', '#968b7c', '#ada393'], it.c);
  for (let v = 0; v < 2; v++) { const sub = arr.filter(t => t.v === v); if (sub.length) vegChunks(sub, deadGeo(v, 6), deadGeo(v, 4), stoneMat, col); }
};
for (const k in veg) if (veg[k].length) VEG_TYPES[k].build(veg[k]);
function updateChunks() {
  for (const c of chunks.values()) {
    const d = dist2(player.pos.x, player.pos.z, c.x, c.z) - CH * 0.7, near = d < Q.near;
    for (const m of c.near) m.visible = near; for (const m of c.far) m.visible = !near; for (const m of c.bush) m.visible = d < 420;
  }
}

// Forage on its host plants (WORLD.forage): one instanced mesh of fruit per kind, fruit.count per plant, around the host's anchor
const FORAGE_HOSTS = [], ZERO = new THREE.Matrix4().makeScale(0, 0, 0), fruitAt = new THREE.Vector3();
for (const f of FORAGE) {
  const F = f.fruit, hosts = (veg[f.host] || []).filter(b => b.forage === f), anchor = VEG_TYPES[f.host]?.anchor;
  f.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(F.size, 1), new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: gradTex, emissive: F.emissive ?? 0x330000 }), hosts.length * F.count);
  let k = 0;
  for (const b of hosts) {
    const o = anchor ? fruitAt.copy(anchor(b)).multiplyScalar(b.s).applyAxisAngle(THREE.Object3D.DEFAULT_UP, b.rot) : fruitAt.set(0, 0, 0);
    b.fruitIdx = k; b.fruitMats = [];
    for (let j = 0; j < F.count; j++) {
      const a = rand() * Math.PI * 2, y = F.y[0] + rand() * F.y[1], r = F.r[0] - (y - F.y[0]) * F.r[1];
      dummy.position.set(b.x + o.x + Math.cos(a) * r * b.s, b.h + (o.y + y) * b.s, b.z + o.z + Math.sin(a) * r * b.s); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
      f.mesh.setMatrixAt(k, dummy.matrix); b.fruitMats.push(dummy.matrix.clone());
      let q = rand(), ci = 0; while (ci < F.colors.length - 1 && (q -= F.colors[ci][1]) >= 0) ci++;   // colors: [[colour, share], ...]
      f.mesh.setColorAt(k, tmpC.set(F.colors[ci][0])); k++;
    }
    FORAGE_HOSTS.push(b);
  }
  f.mesh.computeBoundingSphere(); scene.add(f.mesh);
}
const berryBushes = FORAGE_HOSTS;   // the old name, for the tests
function setFruit(b, on) { const m = b.forage.mesh; for (let j = 0; j < b.forage.fruit.count; j++) m.setMatrixAt(b.fruitIdx + j, on ? b.fruitMats[j] : ZERO); m.instanceMatrix.needsUpdate = true; }

// Firewood
const woodGeo = mergeGeometries([0, 1, 2].map(i => { const g = new THREE.CylinderGeometry(0.07, 0.09, 1.3 - i * 0.2, 5); g.rotateZ(Math.PI / 2); g.rotateY(i * 0.9); g.translate(0, 0.08 + i * 0.05, 0); return g; }));
const woodMesh = makeInst(woodGeo, toon(0x8a6644), WOOD, (it, d) => { d.position.set(it.x, it.h, it.z); d.rotation.set(0, it.rot, 0); d.scale.setScalar(1); });
WOOD.forEach((w, i) => { woodMesh.getMatrixAt(i, dummy.matrix); w.mat = dummy.matrix.clone(); });
function setWood(w, i, on) { woodMesh.setMatrixAt(i, on ? w.mat : ZERO); woodMesh.instanceMatrix.needsUpdate = true; }
