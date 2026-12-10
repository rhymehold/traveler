
/* ============================ places ============================ */
const lanterns = [];   // emissive meshes that glow at night
const glowMat = new THREE.MeshBasicMaterial({ color: 0xffd08a });
function minGround(x, z, r) { let m = 1e9; for (let a = 0; a < 6.28; a += 0.8) m = Math.min(m, groundAt(x + Math.cos(a) * r, z + Math.sin(a) * r)); return Math.min(m, groundAt(x, z)); }

function cottage(h) {
  const g = new THREE.Group(), y = minGround(h.x, h.z, Math.max(h.w, h.d) * 0.5) - 0.15;
  g.position.set(h.x, y, h.z); g.rotation.y = h.rot;
  const walls = new THREE.Mesh(new THREE.BoxGeometry(h.w, 4.4, h.d), toon(h.wall)); walls.position.y = 1.0; g.add(walls);
  const sh = new THREE.Shape(); const half = h.d / 2 + 0.5; sh.moveTo(-half, 0); sh.lineTo(half, 0); sh.lineTo(0, 2.7); sh.lineTo(-half, 0);
  const rg = new THREE.ExtrudeGeometry(sh, { depth: h.w + 0.8, bevelEnabled: false }); rg.translate(0, 0, -(h.w + 0.8) / 2); rg.rotateY(Math.PI / 2);
  const roof = new THREE.Mesh(rg, toon(h.roof)); roof.position.y = 3.2; g.add(roof);
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.2, 0.7), toon('#8f7f6c')); chim.position.set(h.w * 0.28, 4.9, -h.d * 0.12); g.add(chim);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.0, 0.12), toon('#5a4030')); door.position.set(0, 1.0, h.d / 2 + 0.02); g.add(door);
  for (const sx of [-1, 1]) { const wdw = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.1), winMat); wdw.position.set(sx * h.w * 0.3, 1.9, h.d / 2 + 0.03); g.add(wdw); }
  const sw = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 0.8), winMat); sw.position.set(h.w / 2 + 0.03, 1.9, 0); g.add(sw);
  if (h.role === 'inn') {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.3), toon('#5a4030')); post.position.set(0.9, 2.8, h.d / 2 + 0.6); g.add(post);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.6, 0.9), toon('#c9a646')); sign.position.set(0.9, 2.4, h.d / 2 + 0.9); g.add(sign);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), glowMat.clone()); lamp.position.set(-0.9, 2.5, h.d / 2 + 0.3); g.add(lamp); lanterns.push(lamp);
  }
  scene.add(shadowed(g));
  const ca = Math.cos(h.rot), sa = Math.sin(h.rot);
  for (const s of [-1, 0, 1]) addCollider(h.x + ca * s * h.w * 0.3, h.z - sa * s * h.w * 0.3, h.d / 2 + 0.2, 6);
}
HOUSES.forEach(WORLD.house || cottage);   // a world may build its own houses (same fields: x, z, rot, w, d, wall, roof, role, site)

function well(w) {
  const g = new THREE.Group(); g.position.set(w.x, groundAt(w.x, w.z) - 0.2, w.z);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.3, 1.0, 14, 1, true), toon('#a9a08c')); ring.position.y = 0.5; ring.material.side = THREE.DoubleSide;
  const water = new THREE.Mesh(new THREE.CircleGeometry(1.1, 14).rotateX(-Math.PI / 2), toon('#3d6f8a')); water.position.y = 0.3;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.7, 1.1, 4), toon('#9c5340')); roof.position.y = 2.9; roof.rotation.y = Math.PI / 4;
  g.add(ring, water, roof);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.4, 0.15), toon('#6e5038')); p.position.set(s * 1.1, 1.4, 0); g.add(p); }
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.3, 8), toon('#8a6644')); bucket.position.set(0.5, 1.15, 0.6); g.add(bucket);
  scene.add(shadowed(g)); addCollider(w.x, w.z, 1.3, 3.4);
}
WELLS.forEach(WORLD.well || well);
function basket(b) {
  const g = new THREE.Group(); g.position.set(b.x, groundAt(b.x, b.z) - 0.05, b.z); g.rotation.y = b.rot;
  const table = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.8), toon('#8a6644')); table.position.y = 0.85; g.add(table);
  for (const [sx, sz] of [[-.6, -.3], [.6, -.3], [-.6, .3], [.6, .3]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 0.08), toon('#6e5038')); l.position.set(sx, 0.42, sz); g.add(l); }
  const bk = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.3, 0.3, 10), toon('#b89b5e')); bk.position.set(-0.2, 1.04, 0); g.add(bk);
  b.loaves = [];
  for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), toon('#c98b4a')); l.scale.set(1.4, 0.8, 1); l.position.set(-0.32 + i * 0.13, 1.22, (i - 1) * 0.1); g.add(l); b.loaves.push(l); }
  scene.add(shadowed(g)); addCollider(b.x, b.z, 0.7, 1.2);
}
BASKETS.forEach(basket);

// ---- shared stone shapes (also used by discoveries)
function menhir(w, h, d, sd) {
  const g = new THREE.BoxGeometry(1, 1, 1, 2, 5, 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = 1 - 0.32 * (y + 0.5), j = noise(p.getX(i) * 3 + y * 5, p.getZ(i) * 3 + sd) * 0.2;
    p.setXYZ(i, p.getX(i) * k + j, y + (y > 0.45 ? noise(p.getX(i) * 4, p.getZ(i) * 4) * 0.15 : 0), p.getZ(i) * k + j);
  }
  g.computeVertexNormals(); g.translate(0, 0.5, 0); g.scale(w, h, d);
  const col = []; for (let i = 0; i < p.count; i++) { const t = p.getY(i) / h, moss = smooth(0.7, 1.0, t + noise(p.getX(i) * 2, p.getZ(i) * 2 + sd) * 0.4) + smooth(0.12, 0, t) * 0.5;
    tmpC.set('#a99f8a').lerp(new THREE.Color('#78944f'), clamp(moss, 0, 1) * 0.8); col.push(tmpC.r, tmpC.g, tmpC.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return new THREE.Mesh(g, stoneMat);
}

function rockGeo(sd, mossK = 0.6) {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + noise(v.x * 1.7 + sd, v.z * 1.7 + v.y * 1.3) * 0.35; p.setXYZ(i, v.x * k, v.y * k, v.z * k); }
  g.computeVertexNormals();
  const col = []; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = g.attributes.normal.getY(i);
    tmpC.set('#9d968a').lerp(new THREE.Color('#857f76'), clamp(noise(v.x * 3 + sd, v.z * 3) + 0.5, 0, 1)).lerp(new THREE.Color('#6f8a4c'), smooth(0.55, 0.9, n) * mossK); col.push(tmpC.r, tmpC.g, tmpC.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

// ---- the world's own landmarks (Old Tree, windmill, shrine, …)
const LANDMARKS = WORLD.buildPlaces(siteById, SPOTS) || {};

/* ============================ ponds ============================ */
const waterU = { uDeep: { value: new THREE.Color(0x2b5f8e) }, uShallow: { value: new THREE.Color(0x5ec4bd) }, uFoam: { value: new THREE.Color(0xf5f1e4) },
  uSkyRef: { value: new THREE.Color() }, uLight: { value: new THREE.Color() } };
for (const p of PONDS) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(p.r * 1.3, 40).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    fog: true, transparent: true, depthWrite: false, uniforms: withFog({ ...U, ...waterU, uLevel: { value: p.level } }),
    vertexShader: `#include <fog_pars_vertex>
      varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: GLSL + /* glsl */`
      #include <common>
      #include <fog_pars_fragment>
      uniform float uTime, uLevel, uRain; uniform vec2 uWind; uniform vec3 uDeep, uShallow, uFoam, uSkyRef, uLight, uSunDir, uSun; varying vec3 vW;
      void main() {
        float depth = uLevel - hAt(vW.xz); if (depth < -0.05) discard;
        vec2 q = vW.xz * 0.25;
        float n1 = vnoise(q + uTime * 0.12), n2 = vnoise(q * 2.7 - uTime * 0.18 + 3.0), rip = n1 * 0.6 + n2 * 0.4;
        vec3 c = mix(uShallow, uDeep, smoothstep(0.0, 3.0, depth + (rip - 0.5) * 0.5));
        vec3 V = normalize(cameraPosition - vW);
        vec3 Nn = normalize(vec3((n1 - 0.5) * 0.35, 1.0, (n2 - 0.5) * 0.35));
        c = mix(c, uSkyRef, pow(1.0 - max(dot(V, Nn), 0.0), 3.0) * 0.55) * uLight;
        float spec = smoothstep(0.988, 0.996, dot(reflect(-V, Nn), uSunDir));
        float drops = uRain * smoothstep(0.93, 0.99, vnoise(vW.xz * 3.0 + floor(uTime * 6.0) * 7.3));
        float foam = max(smoothstep(0.35, 0.05, depth + (rip - 0.5) * 0.2), drops);
        c = mix(c, uFoam * uLight * 1.1, foam) + uSun * spec * 1.4 * cloudLight(vW.xz, uTime, uWind);
        gl_FragColor = vec4(c, max(mix(0.6, 0.95, smoothstep(0.0, 1.5, depth)), foam));
        #include <fog_fragment>
      }` }));
  m.position.set(p.x, p.level, p.z); scene.add(m);
}

/* ============================ campfire ============================ */
const fire = { group: new THREE.Group(), on: false, until: 0, x: 0, z: 0, flames: [] };
{
  const g = fire.group;
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), toon('#8f897e')); s.position.set(Math.cos(a) * 0.75, 0.1, Math.sin(a) * 0.75); g.add(s); }
  for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.0, 6), toon('#6e5038')); l.rotation.set(Math.PI / 2 - 0.4, i * 2.1, 0); l.position.y = 0.25; g.add(l); }
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.28 - i * 0.06, 0.9 - i * 0.15, 7), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB([3.2, 3.0, 2.6][i], [1.3, 1.9, 2.4][i], [0.35, 0.5, 1.2][i]), transparent: true, opacity: 0.9, depthWrite: false }));
    f.position.y = 0.5; g.add(f); fire.flames.push(f);
  }
  fire.light = new THREE.PointLight(0xffa050, 0, 16, 1.6); fire.light.position.y = 1.0; g.add(fire.light);
  g.visible = false; scene.add(g);
}
