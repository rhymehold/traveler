
/* ============================ sheep ============================ */
const sheep = [];
{
  const woolGeo = blobGeo({ count: 5, spread: 0.45, rad: 0.42, detail: 1, lump: 0.08 }); woolGeo.scale(1.35, 0.95, 0.9);
  const wool = new THREE.MeshToonMaterial({ color: 0xefe8d8, gradientMap: gradTex, vertexColors: true }), dark = toon('#3b3530');
  const legGeo = new THREE.CylinderGeometry(0.06, 0.05, 0.5, 5); legGeo.translate(0, -0.25, 0);
  function flock(site, n, rMin, rMax) {
    const c = spotNear(site, rMin, rMax, FOOT.map(f => ({ ...f, r: f.r + 6 })));
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group(), body = new THREE.Mesh(woolGeo, wool); body.position.y = 0.75; g.add(body);
      const head = new THREE.Group(); head.position.set(0.62, 0.85, 0); const hm = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.3, 0.26), dark); hm.position.x = 0.12; head.add(hm);
      for (const s of [-1, 1]) { const ear = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.16), dark); ear.position.set(0.02, 0.1, s * 0.18); head.add(ear); }
      g.add(head);
      for (const [lx, lz] of [[0.35, 0.18], [0.35, -0.18], [-0.35, 0.18], [-0.35, -0.18]]) { const l = new THREE.Mesh(legGeo, dark); l.position.set(lx, 0.5, lz); g.add(l); }
      const x = c.x + (rand() - .5) * 12, z = c.z + (rand() - .5) * 12;
      g.position.set(x, groundAt(x, z), z); g.scale.setScalar(0.9 + rand() * 0.25);
      scene.add(shadowed(g));
      sheep.push({ g, head, home: c, tx: x, tz: z, wait: rand() * 8, graze: rand() * 6, phase: rand() * 10, baa: 10 + rand() * 30 });
    }
  }
  flock(siteById.elsmere, 5, siteById.elsmere.flat * 0.9, siteById.elsmere.flat * 1.4);
  flock(siteById.brindle, 7, siteById.brindle.flat * 0.9, siteById.brindle.flat * 1.5);
}
function updateSheep(dt) {
  for (const s of sheep) {
    const p = s.g.position, dx = s.tx - p.x, dz = s.tz - p.z, d = Math.hypot(dx, dz);
    const pd = dist2(p.x, p.z, player.pos.x, player.pos.z);
    if (pd < 3.5 && s.wait > -1) { const a = Math.atan2(p.z - player.pos.z, p.x - player.pos.x) + (Math.random() - .5); s.tx = p.x + Math.cos(a) * 7; s.tz = p.z + Math.sin(a) * 7; s.wait = -1; }
    if (d > 0.3) {
      const sp = s.wait < 0 ? 1.6 : 0.55; p.x += dx / d * sp * dt; p.z += dz / d * sp * dt; p.y = groundAt(p.x, p.z) + Math.abs(Math.sin((s.phase += dt * 9))) * 0.04;
      const want = Math.atan2(-dz, dx); let diff = want - s.g.rotation.y; diff = Math.atan2(Math.sin(diff), Math.cos(diff)); s.g.rotation.y += diff * Math.min(1, dt * 4);
      s.head.rotation.z = lerp(s.head.rotation.z, 0, dt * 3);
    } else {
      if (s.wait < 0) s.wait = 4 + Math.random() * 10;
      s.wait -= dt; s.graze += dt; s.head.rotation.z = lerp(s.head.rotation.z, Math.sin(s.graze * 0.7) > -0.3 ? -0.75 : 0, dt * 2);
      if (s.wait <= 0) { const a = Math.random() * 6.28, r = Math.random() * 14; s.tx = s.home.x + Math.cos(a) * r; s.tz = s.home.z + Math.sin(a) * r; if (pathDist(s.tx, s.tz) < 3) { s.tx = p.x; s.tz = p.z; } s.wait = 0.01; }
    }
    s.baa -= dt;
    if (s.baa < 0) { s.baa = 15 + Math.random() * 40; if (pd < 45 && nightF < 0.6) amb.baa(pd, panFor(p.x, p.z)); }
    if (d > 0.3 && Math.random() < dt * 0.25 && pd < 30) amb.tinkle(pd, panFor(p.x, p.z));
  }
}

/* ============================ the returning pilgrim ============================ */
const pilgrim = { g: new THREE.Group(), active: false, t: 0, greeted: false, done: false, bob: 0, wait: 0 };
{
  const g = pilgrim.g, cloak = toon('#5d6b80');
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.45, 10), cloak); body.position.y = 0.72; g.add(body);
  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), cloak); shoulders.scale.set(1.15, 0.7, 1); shoulders.position.y = 1.38; g.add(shoulders);
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), toon('#4a5568')); hood.position.set(-0.03, 1.66, 0); g.add(hood);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), toon('#d9b08c')); face.position.set(0.12, 1.63, 0); g.add(face);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.45, 0.4), toon('#7a6a4a')); pack.position.set(-0.3, 1.2, 0); g.add(pack);
  const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.9, 6), toon('#8a6644')); staff.position.set(0.25, 0.95, 0.32); staff.rotation.x = -0.08; g.add(staff);
  const r = rib(0.35, '#e0b964'); r.position.set(0.25, 1.88, 0.32); g.add(r); pilgrim.ribbon = r;
  g.visible = false; scene.add(shadowed(g));
}
let playerT = 0;   // player's progress along the route (0..1)
function routeProgress() {
  let best = 0, bd = 1e9; for (let i = 0; i < route.length; i += 2) { const d = dist2(route[i][0], route[i][1], player.pos.x, player.pos.z); if (d < bd) { bd = d; best = i; } }
  return { t: routeCum[best] / routeCum[routeCum.length - 1], d: bd };
}
function updatePilgrim(dt) {
  if (pilgrim.done) return;
  if (!pilgrim.active) {
    if (playerT > 0.08 && playerT < 0.3 && sunElev > 0.05 && W.rain < 0.3) { pilgrim.active = true; pilgrim.t = Math.min(0.46, playerT + 0.14); pilgrim.g.visible = true; }
    return;
  }
  const g0 = pilgrim.g.position, dNow = dist2(g0.x, g0.z, player.pos.x, player.pos.z);
  if (pilgrim.wait > 0) {                       // stopped for a word: face the player, wait while they are close
    pilgrim.wait -= dt; if (dNow < 6 && pilgrim.wait < 2) pilgrim.wait = Math.min(pilgrim.wait + dt, 2);
    const want = Math.atan2(-(player.pos.z - g0.z), player.pos.x - g0.x); let diff = want - pilgrim.g.rotation.y; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    pilgrim.g.rotation.y += diff * Math.min(1, dt * 3); pilgrim.g.position.y = groundAt(g0.x, g0.z);
    pilgrim.ribbon.rotation.x = Math.sin(U.uTime.value * 4) * 0.3 * W.wind;
    return;
  }
  pilgrim.t -= dt * 1.15 / routeCum[routeCum.length - 1];
  const p = routeAt(pilgrim.t), l = Math.hypot(p.dx, p.dz) || 1, sx = -p.dz / l, sz = p.dx / l;   // keep to the right of the path, walking south
  const x = p.x - sx * 1.4, z = p.z - sz * 1.4;
  pilgrim.bob += dt * 5.5;
  pilgrim.g.position.set(x, groundAt(x, z) + Math.abs(Math.sin(pilgrim.bob)) * 0.04, z);
  pilgrim.g.rotation.y = Math.atan2(p.dz, -p.dx);
  pilgrim.ribbon.rotation.x = Math.sin(U.uTime.value * 4) * 0.3 * W.wind;
  const d = dist2(x, z, player.pos.x, player.pos.z);
  if (d < 7 && !pilgrim.greeted) {
    pilgrim.greeted = true; pilgrim.wait = 14;
    toast('A pilgrim coming down the valley stops and nods to you.');
    toast('“The bell is still ringing in my ears. Go gently — and if Tes comes up the valley, don’t argue with him. Wait under rock.”');
  }
  if (pilgrim.t < 0.012) { pilgrim.done = true; pilgrim.g.visible = false; }
}

/* ============================ birds ============================ */
const birdMat = new THREE.MeshBasicMaterial({ color: 0x34343c, side: THREE.DoubleSide });
const wingGeo = new THREE.BufferGeometry(); wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.08, 0, 0, 0.1, 0.55, 0, 0.02], 3));
function makeBird(scale = 1) {
  const g = new THREE.Group(), l = new THREE.Mesh(wingGeo, birdMat), r = new THREE.Mesh(wingGeo, birdMat); r.scale.x = -1;
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.07, 5, 4), birdMat); body.scale.set(1, 0.8, 2.2);
  g.add(l, r, body); g.scale.setScalar(scale); g.userData = { l, r }; g.visible = false; scene.add(g); return g;
}
const flockBirds = Array.from({ length: 8 }, () => makeBird(1.1)), soarers = Array.from({ length: 3 }, () => makeBird(4));
let flockT = 25, flockLife = 0;
const flockVel = new THREE.Vector3();
function updateBirds(dt) {
  const t = U.uTime.value, day = sunElev > 0.02 && W.rain < 0.35 && W.wind < 1.6;
  // a flock bursting from a nearby tree
  flockT -= dt;
  if (flockT < 0 && day) {
    flockT = 35 + Math.random() * 60;
    let tree = null, bd = 32; for (const tr of veg.round) { const d = dist2(tr.x, tr.z, player.pos.x, player.pos.z); if (d < bd && d > 8) { bd = d; tree = tr; } }
    if (tree) {
      flockLife = 8; const away = new THREE.Vector3(tree.x - player.pos.x, 0, tree.z - player.pos.z).normalize();
      flockVel.set(away.x * 8, 4.5, away.z * 8);
      flockBirds.forEach((b, i) => { b.visible = true; b.position.set(tree.x + (Math.random() - .5) * 3, tree.h + 5.5 * tree.s + Math.random() * 1.5, tree.z + (Math.random() - .5) * 3); b.userData.ph = Math.random() * 6; b.userData.off = new THREE.Vector3((Math.random() - .5) * 3, (Math.random() - .5) * 2, (Math.random() - .5) * 3); });
      amb.flutter(bd, panFor(tree.x, tree.z));
    }
  }
  if (flockLife > 0) {
    flockLife -= dt;
    flockBirds.forEach(b => {
      b.position.addScaledVector(flockVel, dt).addScaledVector(b.userData.off, dt * 0.6);
      b.lookAt(b.position.clone().add(flockVel)); const f = Math.sin(t * 22 + b.userData.ph) * 0.9; b.userData.l.rotation.z = f; b.userData.r.rotation.z = -f;
      if (flockLife <= 0) b.visible = false;
    });
    flockVel.y *= 1 - dt * 0.3;
  }
  // a few big birds soaring high above the valley
  soarers.forEach((b, i) => {
    b.visible = day;
    if (!day) return;
    const a = t * (0.05 + i * 0.012) + i * 2.1, cx = player.pos.x + 60 + i * 40, cz = player.pos.z - 120 - i * 50, r = 50 + i * 15;
    b.position.set(cx + Math.cos(a) * r, groundAt(cx, cz) + 90 + i * 25 + Math.sin(a * 2) * 6, cz + Math.sin(a) * r);
    b.lookAt(b.position.x - Math.sin(a) * r, b.position.y, b.position.z + Math.cos(a) * r);
    b.rotation.z += 0.25;
    const flap = Math.sin(t * 0.4 + i) > 0.85 ? Math.sin(t * 9) * 0.5 : 0.08; b.userData.l.rotation.z = flap; b.userData.r.rotation.z = -flap;
  });
}

/* ============================ fish rings, shooting stars, rainbow, smoke ============================ */
const rings = Array.from({ length: 3 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe8f2f0, transparent: true, depthWrite: false })); m.visible = false; m.userData.life = 0; scene.add(m); return m; });
let ringT = 6;
function nearestPond(maxD) { let best = null, bd = maxD; for (const p of PONDS) { const d = dist2(p.x, p.z, player.pos.x, player.pos.z) - p.r; if (d < bd) { bd = d; best = p; } } return best ? { p: best, d: Math.max(0, bd) } : null; }
function updateRings(dt) {
  ringT -= dt; const np = nearestPond(60);
  if (ringT < 0 && np) {
    ringT = 6 + Math.random() * 14; const m = rings.find(r => r.userData.life <= 0);
    if (m) { const a = Math.random() * 6.28, r = Math.random() * np.p.r * 0.6; m.position.set(np.p.x + Math.cos(a) * r, np.p.level + 0.03, np.p.z + Math.sin(a) * r); m.userData.life = 2.4; m.visible = true; amb.plip(np.d, panFor(m.position.x, m.position.z), 1.6); }
  }
  for (const m of rings) if (m.userData.life > 0) { m.userData.life -= dt; const k = 1 - m.userData.life / 2.4; m.scale.setScalar(0.15 + k * 2.2); m.material.opacity = (1 - k) * 0.55; if (m.userData.life <= 0) m.visible = false; }
}
const starLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: new THREE.Color().setRGB(2.4, 2.3, 2.0), transparent: true, fog: false, depthWrite: false }));
starLine.frustumCulled = false; starLine.visible = false; scene.add(starLine);
let starT = 20, starLife = 0; const starA = new THREE.Vector3(), starV = new THREE.Vector3();
function updateShootingStar(dt) {
  starT -= dt;
  if (starT < 0 && nightF > 0.8 && W.cover < 0.5) {
    starT = 25 + Math.random() * 50; starLife = 0.9;
    const az = Math.random() * 6.28, el = 0.45 + Math.random() * 0.5;
    starA.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).multiplyScalar(2000);
    starV.set(Math.random() - .5, -0.35 - Math.random() * 0.3, Math.random() - .5).normalize().multiplyScalar(900);
  }
  if (starLife > 0) {
    starLife -= dt; const k = 1 - starLife / 0.9, head = starA.clone().addScaledVector(starV, k), tail = head.clone().addScaledVector(starV, -0.18);
    starLine.geometry.setFromPoints([tail.add(camera.position), head.add(camera.position)]); starLine.material.opacity = Math.sin(k * Math.PI);
    starLine.visible = starLife > 0;
  }
}
const rainbow = new THREE.Mesh(new THREE.RingGeometry(2060, 2160, 96, 1, 0, Math.PI), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 } },
  vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform float uA; varying vec2 vP;
    void main(){ float t = (length(vP) - 2060.0) / 100.0; vec3 c = 0.5 + 0.5 * cos(6.2831 * (t * 0.85 + vec3(0.0, 0.33, 0.67)));
      gl_FragColor = vec4(c * uA * sin(t * 3.1416) * 0.3 * smoothstep(0.0, 300.0, vP.y), 1.0); }` }));
rainbow.visible = false; rainbow.frustumCulled = false; scene.add(rainbow);
let rainbowUntil = -1, wasRaining = false;
function updateRainbow() {
  if (W.rain > 0.45) wasRaining = true;
  if (wasRaining && W.rain < 0.12) { wasRaining = false; if (snowF < 0.5 && sunElev > 0.05 && sunElev < 0.6) { rainbowUntil = state.gameMin + 35; toast('A rainbow arches over the valley.'); } }
  const a = rainbowUntil > state.gameMin ? Math.min(1, (rainbowUntil - state.gameMin) / 8, 1) : 0;
  rainbow.material.uniforms.uA.value = lerp(rainbow.material.uniforms.uA.value, a * (1 - W.cover * 0.4), 0.02);
  rainbow.visible = rainbow.material.uniforms.uA.value > 0.01;
  if (rainbow.visible) { const anti = sunDir.clone().negate(); rainbow.position.copy(camera.position).addScaledVector(anti, 2400); rainbow.up.set(0, 1, 0); rainbow.lookAt(camera.position); }
}
const SMOKE_PER = 14, chimneys = HOUSES.filter(() => rand() < 0.75).map(h => {
  const y = minGround(h.x, h.z, Math.max(h.w, h.d) * 0.5) - 0.15 + 6.1, lx = h.w * 0.28, lz = -h.d * 0.12, c = Math.cos(h.rot), s = Math.sin(h.rot);
  return [h.x + c * lx + s * lz, y, h.z - s * lx + c * lz];
});
const smokeU = { uSmoke: { value: 0 } };
{
  const g = new THREE.BufferGeometry(), base = [], ph = [];
  chimneys.forEach(c => { for (let i = 0; i < SMOKE_PER; i++) { base.push(...c); ph.push(i / SMOKE_PER + rand() * 0.05); } });
  g.setAttribute('position', new THREE.Float32BufferAttribute(base, 3)); g.setAttribute('aPh', new THREE.Float32BufferAttribute(ph, 1));
  const m = new THREE.ShaderMaterial({ fog: true, transparent: true, depthWrite: false, uniforms: withFog({ ...U, ...smokeU, ...moteU }),
    vertexShader: `#include <fog_pars_vertex>
      uniform float uTime, uWindStr, uSmoke, uPx; uniform vec2 uWind; uniform vec3 uAmbient, uSun; attribute float aPh; varying float vA; varying vec3 vC;
      void main() {
        float life = fract(uTime * 0.07 + aPh);
        vec3 p = position + vec3(normalize(uWind).x, 0.0, normalize(uWind).y) * life * life * (3.0 + 6.0 * uWindStr) + vec3(sin(life * 9.0 + aPh * 40.0) * 0.4, life * (8.0 - 3.0 * min(uWindStr, 1.5)), 0.0);
        vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition;
        vA = uSmoke * smoothstep(0.0, 0.08, life) * (1.0 - life) * 0.3;
        vC = vec3(0.86, 0.85, 0.84) * (uAmbient + uSun * 0.6);
        gl_PointSize = (0.7 + life * 3.2) * uPx / -mvPosition.z;
        #include <fog_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <fog_pars_fragment>
      varying float vA; varying vec3 vC; void main(){ float a = smoothstep(0.5, 0.15, length(gl_PointCoord - 0.5)) * vA; if (a < 0.005) discard; gl_FragColor = vec4(vC, a);
      #include <fog_fragment>
      }` });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts);
}
function updateSmoke() {
  const h = (state.gameMin % 1440) / 60, want = (h > 5.5 && h < 9.5) || h > 17 || h < 5.5 || W.rain > 0.3 ? 1 : 0.35;
  smokeU.uSmoke.value = lerp(smokeU.uSmoke.value, want, 0.01);
}
