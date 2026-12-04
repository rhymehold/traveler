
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
const ROUND_COLS = ['#5d9446', '#4f853f', '#6c9e4a', '#58833c', '#62904a'], GOLD_COLS = ['#c9a646', '#d28c46', '#b9a24a'];
const leafColor = it => it.c < 0.07 ? pick(GOLD_COLS, it.c * 14) : pick(ROUND_COLS, it.c);
const poplarColor = it => pick(['#3f6c43', '#4a7a47', '#45703e'], it.c);
const bushColor = it => pick(['#5a8c45', '#6c9a4c', '#4f7f40'], it.c);

const trunkGeo = new THREE.CylinderGeometry(0.22, 0.42, 5, 6, 1, true); trunkGeo.translate(0, 2.3, 0);
makeInst(trunkGeo, barkMat, [...veg.round, ...veg.poplar], place);
const roundNear = [0, 1].map(v => blobGeo({ count: 7 + v * 2, spread: 2.5, rad: 2.35, detail: 2, lift: 4.9, flatBottom: 0.55, lump: 0.32 }));
const roundFar = blobGeo({ count: 3, spread: 2.0, rad: 2.8, detail: 1, lift: 4.9, flatBottom: 0.55, lump: 0.2 });
const poplarNear = blobGeo({ count: 6, spread: 1.0, rad: 1.5, detail: 2, stretchY: 2.2, lift: 6.2, lump: 0.22 });
const poplarFar = blobGeo({ count: 2, spread: 0.6, rad: 1.7, detail: 1, stretchY: 2.4, lift: 6.2, lump: 0.1 });
const bushGeo = blobGeo({ count: 4, spread: 1.1, rad: 1.0, detail: 2, lift: 0.5, flatBottom: 0.4, lump: 0.15 });
byChunk(veg.round, (c, arr) => {
  for (let v = 0; v < 2; v++) { const sub = arr.filter(t => t.v === v); if (sub.length) c.near.push(makeInst(roundNear[v], leafMat, sub, place, leafColor)); }
  c.far.push(makeInst(roundFar, leafMat, arr, place, leafColor, false));
});
byChunk(veg.poplar, (c, arr) => { c.near.push(makeInst(poplarNear, leafMat, arr, place, poplarColor)); c.far.push(makeInst(poplarFar, leafMat, arr, place, poplarColor, false)); });
byChunk(veg.bush, (c, arr) => c.bush.push(makeInst(bushGeo, leafMat, arr, place, bushColor)));
makeInst(blobGeo({ count: 1, spread: 0, rad: 1, detail: 2, flatBottom: 0.35, lump: 0.22 }), stoneMat, veg.rock,
  (it, d) => { d.position.set(it.x, it.h - 0.25 * it.s, it.z); d.rotation.set(0, it.rot, 0); d.scale.set(it.s * 1.3, it.s * 0.9, it.s); },
  it => pick(['#a39e92', '#958f84', '#aaa596'], it.c));
function updateChunks() {
  for (const c of chunks.values()) {
    const d = dist2(player.pos.x, player.pos.z, c.x, c.z) - CH * 0.7, near = d < Q.near;
    for (const m of c.near) m.visible = near; for (const m of c.far) m.visible = !near; for (const m of c.bush) m.visible = d < 420;
  }
}

// Berries on bushes
const berryBushes = veg.bush.filter(b => b.berry);
const berryMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.11, 1), new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: gradTex, emissive: 0x330000 }), berryBushes.length * 7);
{
  let k = 0;
  for (const b of berryBushes) {
    b.berryIdx = k; b.berryMats = [];
    for (let j = 0; j < 7; j++) {
      const a = rand() * Math.PI * 2, y = 0.5 + rand() * 0.9, r = 1.05 - (y - 0.5) * 0.35;
      dummy.position.set(b.x + Math.cos(a) * r * b.s, b.h + y * b.s, b.z + Math.sin(a) * r * b.s); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
      berryMesh.setMatrixAt(k, dummy.matrix); b.berryMats.push(dummy.matrix.clone());
      berryMesh.setColorAt(k, tmpC.set(rand() < 0.75 ? '#c7334a' : '#6a3a8a')); k++;
    }
  }
  berryMesh.computeBoundingSphere(); scene.add(berryMesh);
}
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
function setBerries(b, on) { for (let j = 0; j < 7; j++) berryMesh.setMatrixAt(b.berryIdx + j, on ? b.berryMats[j] : ZERO); berryMesh.instanceMatrix.needsUpdate = true; }

// Firewood
const woodGeo = mergeGeometries([0, 1, 2].map(i => { const g = new THREE.CylinderGeometry(0.07, 0.09, 1.3 - i * 0.2, 5); g.rotateZ(Math.PI / 2); g.rotateY(i * 0.9); g.translate(0, 0.08 + i * 0.05, 0); return g; }));
const woodMesh = makeInst(woodGeo, toon(0x8a6644), WOOD, (it, d) => { d.position.set(it.x, it.h, it.z); d.rotation.set(0, it.rot, 0); d.scale.setScalar(1); });
WOOD.forEach((w, i) => { woodMesh.getMatrixAt(i, dummy.matrix); w.mat = dummy.matrix.clone(); });
function setWood(w, i, on) { woodMesh.setMatrixAt(i, on ? w.mat : ZERO); woodMesh.instanceMatrix.needsUpdate = true; }
