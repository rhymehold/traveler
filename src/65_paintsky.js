
/* ============================ painted sky ============================ */
// 1) A brushed sky dome with painted high cloud that thickens into overcast with the weather.
// 2) Three matte-painted mountain ranges (generated on a canvas) at different distances: they slide past each other as you walk.
// 3) A ring of painted cloud banks on the horizon, revealed by cloud cover.
// All of it is greyscale "paint" coloured live from the time-of-day / weather palette.

const paintSkyU = { ...skyU, uTime: U.uTime, uWind: U.uWind, uRain: U.uRain, uCloudLit: cloudU.uLit, uCloudShade: cloudU.uShade, uSunDirLit: U.uSunDir, uStars: { value: 0 }, uStarGain: { value: WORLD.sky.stars ?? 1 } };   // sky.stars: how bright a world's stars are
sky.material = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, uniforms: paintSkyU,
  vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: NOISE_GLSL + /* glsl */`
    uniform vec3 uTop, uHor, uSunCol, uSunPos, uMoonPos, uCloudLit, uCloudShade; uniform float uNight, uCover, uTime, uRain, uStars, uStarGain; uniform vec2 uWind; varying vec3 vP;
    // painted stars: soft dabs of light on a 3D grid of cells around the dome (one chance per cell), two layers (many faint, few bright)
    vec3 starLayer(vec3 d, float K, float p, float size, float gain) {
      vec3 g = d * K, id = floor(g);
      float r = hash(id.xy + id.z * 17.13 + K);
      if (r > p) return vec3(0.0);
      vec3 jit = 0.32 + 0.36 * vec3(hash(id.xy + 3.1 + id.z), hash(id.yz + 7.7 + id.x), hash(id.zx + 1.3 + id.y));
      float a = length(g - id - jit) / K, k = r / p, rad = size * (0.6 + 0.8 * k * k);
      float core = smoothstep(rad, rad * 0.2, a), halo = exp(-a * a / (rad * rad * 2.5)) * 0.22 * smoothstep(rad * 1.8, rad * 0.6, a);   // stays inside its cell
      float tw = 0.82 + 0.18 * sin(uTime * (0.7 + 2.0 * k) + k * 40.0);
      vec3 tint = mix(vec3(1.0, 0.9, 0.76), vec3(0.78, 0.86, 1.0), hash(id.zy + 5.3));
      return tint * (core + halo) * gain * (0.45 + 0.55 * k) * tw;
    }
    void main() {
      vec3 d = normalize(vP); float h = d.y;
      vec2 sp = d.xz / (abs(h) + 0.22);
      vec2 w = normalize(uWind);
      vec2 q = vec2(dot(sp, w), dot(sp, vec2(-w.y, w.x)));
      // brushed gradient: the band edges wander like strokes of a wide brush
      float stroke = vfbm(q * vec2(0.35, 2.2) + 4.0);
      float hw = h + (stroke - 0.5) * 0.07;
      vec3 mid = mix(uHor, uTop, 0.5);
      vec3 c = mix(uHor, mid, smoothstep(-0.03, 0.2, hw));
      c = mix(c, uTop, smoothstep(0.16, 0.62, hw));
      c += uSunCol * 0.06 * exp(-abs(h) * 12.0) * (1.0 - uNight) * (1.0 - uCover * 0.6);
      c = mix(c, uHor * 0.92, smoothstep(0.0, -0.2, h));
      c *= 0.975 + 0.05 * vfbm(q * vec2(3.0, 22.0));                       // fine brush grain
      // sun & moon
      float s = max(dot(d, normalize(uSunPos)), 0.0);
      float m = max(dot(d, normalize(uMoonPos)), 0.0);
      // painted high cloud, drifting with the wind
      vec2 cq = q * 0.32 - vec2(uTime * 0.006, 0.0);
      float ci = vfbm(cq * vec2(1.0, 3.2)) * 0.75 + vfbm(cq * vec2(2.6, 7.0) + 9.0) * 0.35;
      float thr = mix(0.78, 0.42, uCover);
      ci = smoothstep(thr, thr + 0.18, ci) * smoothstep(0.03, 0.3, h);
      float glow = pow(s, 4.0) * (1.0 - uNight);
      vec3 cc = mix(uCloudShade, uCloudLit, 0.55 + 0.45 * smoothstep(0.4, 0.8, vfbm(cq * vec2(1.2, 3.0) + 2.0))) + uSunCol * glow * 0.35;
      // overcast sheet for heavy weather
      float ov = smoothstep(0.62, 1.0, uCover) * smoothstep(-0.08, 0.15, h) * (0.65 + 0.35 * vfbm(cq * 0.6 + 3.0));
      float sunVis = (1.0 - ci * 0.85) * (1.0 - ov * 0.95);
      c += uSunCol * (pow(s, 6.0) * 0.26 + pow(s, 48.0) * 0.4) * (1.0 - uNight) * (1.0 - uCover * 0.8);
      c += uSunCol * smoothstep(0.9993, 0.9996, s) * 3.0 * sunVis;
      c += vec3(0.85, 0.9, 1.0) * (smoothstep(0.9994, 0.9996, m) * 1.4 + pow(m, 30.0) * 0.08) * uNight * sunVis;
      // night sky: a faint painted milky band and the stars, fading toward the horizon, hidden by the painted cloud and overcast
      float nightSky = uStars * uStarGain * smoothstep(0.02, 0.3, h) * (1.0 - ci) * (1.0 - ov);
      vec3 mwAxis = normalize(vec3(0.35, 0.45, -0.82));
      float band = exp(-pow(dot(d, mwAxis), 2.0) / 0.018) * smoothstep(0.35, 0.8, vfbm(sp * 1.7 + 11.0) * 0.6 + vfbm(sp * 6.0) * 0.5);
      c += vec3(0.55, 0.6, 0.75) * band * 0.06 * nightSky;
      c += (starLayer(d, 90.0, 0.055, 0.0014, 1.15) + starLayer(d, 48.0, 0.035, 0.0025, 1.6)) * nightSky;
      c = mix(c, cc, ci * 0.72);
      c = mix(c, mix(uCloudShade, uCloudLit, 0.35) * (1.0 - uRain * 0.25), ov * 0.8);
      gl_FragColor = vec4(c, 1.0);
    }`,
});

/* --- generated matte paintings --- */
function paintRange({ w = Q.paint, h = Q.paint / 8, seed, base, amp, freq = 2.2, snowLine = 0.62, strokes = Math.round(9000 * Q.strokes * Q.paint / 4096), soft = 0, style, mark }) {
  if (style === 'mesa') return paintMesas({ w, h, seed, base, amp, freq, strokes, soft, mark });
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'), k = w / 4096;
  const prof = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    const a = x / w * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    const v = clamp(fbm(ca * freq + seed, sa * freq - seed, 6) * 1.3 + 0.45, 0, 1.25);
    const ridge = 1 - Math.abs(noise(ca * freq * 2.6 + seed * 2, sa * freq * 2.6));
    prof[x] = base + amp * Math.pow(v, 1.7) + ridge * ridge * 0.05;
  }
  const top = x => h * (1 - prof[(x % w + w) % w]);
  c.beginPath(); c.moveTo(0, h); for (let x = 0; x < w; x += 2) c.lineTo(x, top(x)); c.lineTo(w, top(w - 1)); c.lineTo(w, h); c.closePath();
  const g = c.createLinearGradient(0, h * (1 - base - amp), 0, h); g.addColorStop(0, 'rgb(175,175,175)'); g.addColorStop(1, 'rgb(70,70,70)');
  c.fillStyle = g; c.fill();
  c.globalCompositeOperation = 'source-atop'; c.lineCap = 'round';
  for (let i = 0; i < strokes; i++) {                                      // brush strokes that follow the slopes
    const x = Math.random() * w, ty = top(x), y = ty + Math.pow(Math.random(), 1.6) * (h - ty);
    const slope = (prof[Math.floor(x + 6) % w] - prof[Math.floor(x - 6 + w) % w]) * h / 12;
    const lit = clamp(0.5 + slope * 0.9, 0, 1), depth = (y - ty) / (h - ty + 1);
    let v = lerp(lit * 120 + 85, 70, depth * 0.8) + (Math.random() - .5) * 30;
    const snowy = prof[Math.floor(x)] > snowLine && depth < 0.18 + (prof[Math.floor(x)] - snowLine) * 1.5 && Math.random() < 0.85;
    if (snowy) v = 232 + Math.random() * 20;
    v = clamp(v, 40, snowy ? 252 : 205);
    const len = (6 + Math.random() * (soft ? 60 : 34)) * k, ang = Math.atan(-slope) * 0.8 + (Math.random() - .5) * 0.5 + (depth > 0.5 ? 1.2 : 0);
    c.strokeStyle = `rgba(${v | 0},${v | 0},${v | 0},${soft ? 0.12 : 0.28})`; c.lineWidth = ((snowy ? 2 : 2.5) + Math.random() * (soft ? 9 : 5)) * k;
    c.beginPath(); c.moveTo(x - Math.cos(ang) * len / 2, y - Math.sin(ang) * len / 2); c.lineTo(x + Math.cos(ang) * len / 2, y + Math.sin(ang) * len / 2); c.stroke();
  }
  c.strokeStyle = 'rgba(215,215,215,0.5)'; c.lineWidth = 1.5; c.beginPath();        // a lit ridge line
  for (let x = 0; x < w; x += 3) { const y = top(x) + 1.5; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
  return cv;
}
// style 'mesa': mesas and buttes on a low plain, flat-topped with sheer walls over scree aprons, painted in horizontal strata.
// mark = u (0–1 round the ring) of a broad, tall cliff band: a landmark to steer by (0.75 faces −z before any turning).
// The blocks come from a hash of the seed, so only the strokes use Math.random.
function paintMesas({ w, h, seed, base, amp, freq, strokes, soft, mark }) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'), k = w / 4096;
  const blocks = [], N = Math.round(12 * freq), prof = new Float32Array(w), edge = new Float32Array(w);
  for (let i = 0; i < N; i++) {   // some mesas carry a narrower, taller tier (cap: sheer all round, no apron)
    const b = { u: hash1(seed * 1.7 + i * 3.1), hw: 0.002 + 0.018 * hash1(seed * 2.3 + i * 5.7) ** 2, ht: 0.2 + 0.6 * hash1(seed * 3.9 + i * 1.9) }; blocks.push(b);
    if (hash1(seed * 5.3 + i * 2.9) > 0.55) blocks.push({ u: b.u + (hash1(seed + i * 7.7) - 0.5) * b.hw, hw: b.hw * (0.25 + 0.3 * hash1(seed * 1.1 + i)), ht: b.ht * 1.3 + 0.1, cap: 1 });
  }
  if (mark != null) blocks.push({ u: mark, hw: 0.024, ht: 1.05, cleft: 0.0022 }, { u: mark - 0.009, hw: 0.011, ht: 1.3, cap: 1 }, { u: mark + 0.012, hw: 0.007, ht: 1.22, cap: 1 },
    { u: mark - 0.036, hw: 0.005, ht: 0.85 }, { u: mark + 0.034, hw: 0.008, ht: 0.7 });
  const plain = base, CW = 0.0009;
  for (let x = 0; x < w; x++) {
    const u = x / w, a = u * Math.PI * 2;
    let p = plain + 0.025 * Math.max(0, fbm(Math.cos(a) * 3 + seed, Math.sin(a) * 3, 4) + 0.2), e = 0;
    for (const b of blocks) {
      const du = Math.abs(((u - b.u) % 1 + 1.5) % 1 - 0.5), d = du - b.hw, tw = b.hw * 0.9 + 0.012;
      if (d > tw || (b.cap && d > CW)) continue;
      let top = base + amp * b.ht + 0.006 * noise(x * 0.02 + b.u * 50, seed);
      if (b.cleft && du < b.cleft) top = lerp(plain, top, 0.5 + 0.5 * (du / b.cleft) ** 4);   // a cleft through the cliff, like the temple's
      const v = d <= 0 ? top : d < CW ? lerp(top, plain + (top - plain) * 0.7, d / CW) : lerp(plain, plain + (top - plain) * 0.7, (1 - Math.min(1, (d - CW) / tw)) ** 2);
      if (v > p) { p = v; e = d <= 0 ? 0 : d < CW ? 1 : 2; }
    }
    prof[x] = p; edge[x] = e;
  }
  const top = x => h * (1 - prof[(x % w + w) % w]);
  c.beginPath(); c.moveTo(0, h); for (let x = 0; x < w; x++) c.lineTo(x, top(x)); c.lineTo(w, top(w - 1)); c.lineTo(w, h); c.closePath();
  const g = c.createLinearGradient(0, h * (1 - base - amp), 0, h); g.addColorStop(0, 'rgb(170,170,170)'); g.addColorStop(1, 'rgb(80,80,80)');
  c.fillStyle = g; c.fill();
  c.globalCompositeOperation = 'source-atop'; c.lineCap = 'round';
  for (let i = 0; i < strokes; i++) {
    const x = Math.random() * w, ty = top(x), y = ty + Math.pow(Math.random(), 1.4) * (h - ty), xi = Math.floor(x), depth = (y - ty) / (h - ty + 1);
    const scree = edge[xi] === 2, band = Math.sin(y / h * 150 + noise(x * 0.004, seed) * 3) * 0.5 + Math.sin(y / h * 61 + seed) * 0.5;   // strata
    const side = (prof[(xi + 5) % w] - prof[(xi - 5 + w) % w]) * h;                       // which way the ground falls: walls catch the light on one side
    let v = lerp(150, 85, depth * 0.9) + (scree ? 12 : band * 20) + clamp(side * 2, -30, 30) + (Math.random() - .5) * 26;
    v = clamp(v, 45, 210);
    const len = (8 + Math.random() * (soft ? 60 : 40)) * k, ang = scree ? Math.atan(-side / 10) * 0.6 + (Math.random() - .5) * 0.4 : (Math.random() - .5) * 0.12;
    c.strokeStyle = `rgba(${v | 0},${v | 0},${v | 0},${soft ? 0.12 : 0.26})`; c.lineWidth = (2 + Math.random() * (soft ? 8 : 4)) * k;
    c.beginPath(); c.moveTo(x - Math.cos(ang) * len / 2, y - Math.sin(ang) * len / 2); c.lineTo(x + Math.cos(ang) * len / 2, y + Math.sin(ang) * len / 2); c.stroke();
  }
  c.strokeStyle = 'rgba(220,220,220,0.55)'; c.lineWidth = 1.5; c.beginPath();        // the lit rim of the caprock
  for (let x = 0; x < w; x += 2) { const y = top(x) + 1.2; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
  return cv;
}
function paintBanks({ w = Q.paint, h = Q.paint / 16, seed }) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d');
  const k = w / 4096;
  // R = density (how much cover is needed before this bit shows), G = light (lit tops)
  c.fillStyle = 'rgba(0,0,0,0)'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600 * Q.paint / 4096; i++) {
    const x = Math.random() * w, a = x / w * Math.PI * 2, dens = clamp(fbm(Math.cos(a) * 3 + seed, Math.sin(a) * 3, 4) * 1.6 + 0.5, 0, 1);
    const top = h * (0.85 - dens * 0.6 * Math.random()), r = (8 + Math.random() * 34 * (0.5 + dens)) * k, y = top + r * 0.4 + Math.random() * (h - top) * 0.6;
    const lightV = clamp(1 - (y - top) / (h * 0.5), 0.2, 1);
    const gr = c.createRadialGradient(x, y, 0, x, y, r);
    const col = `${Math.round(dens * 255)},${Math.round(lightV * 255)},0`;
    gr.addColorStop(0, `rgba(${col},0.55)`); gr.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = gr; c.beginPath(); c.ellipse(x, y, r * 1.6, r, 0, 0, Math.PI * 2); c.fill();
  }
  return cv;
}
const paintU = { uRidge: { value: new THREE.Color() }, uBody: { value: new THREE.Color() }, uSnowC: { value: new THREE.Color() }, uBankOff: { value: 0 } };
function texOf(cv) { const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace; return t; }
function ringGeo(rx, rz, y0, y1, segN = 256) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segN; i++) { const a = i / segN * Math.PI * 2; pos.push(Math.cos(a) * rx, y0, Math.sin(a) * rz, Math.cos(a) * rx, y1, Math.sin(a) * rz); uv.push(i / segN, 0, i / segN, 1); }
  for (let i = 0; i < segN; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
const RANGE_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const painted = [];
WORLD.sky.ranges.forEach(L => {
  const tex = texOf(paintRange({ seed: L.seed, base: L.base, amp: L.amp, freq: L.freq, soft: L.soft, snowLine: 0.55 + L.base, style: L.style, mark: L.mark?.u }));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, defines: L.style === 'mesa' ? { MESA: 1 } : {},
    uniforms: { ...rangeU, ...paintU, uTex: { value: tex }, uHazeAmt: { value: L.haze }, uRainA: U.uRain, uNightA: U.uNight, uMarkU: { value: L.mark?.u ?? -1 } },
    vertexShader: RANGE_VS,
    fragmentShader: /* glsl */`
      uniform sampler2D uTex; uniform vec3 uHaze, uRidge, uBody, uSnowC; uniform float uHazeAmt, uVis, uRainA, uNightA, uMarkU; varying vec2 vUv;
      void main() {
        vec4 t = texture2D(uTex, vUv); if (t.a < 0.02) discard;
        float v = t.r, snow = smoothstep(0.86, 0.95, v);
        vec3 c = mix(uBody, uRidge, smoothstep(0.25, 0.8, v));
        c = mix(c, uSnowC, snow);
        #ifdef MESA
          float mk = (1.0 - smoothstep(0.03, 0.05, abs(fract(vUv.x - uMarkU + 0.5) - 0.5))) * step(0.0, uMarkU);   // the landmark cliffs: a deeper red
          c = mix(uRidge * mix(vec3(0.85, 0.5, 0.38), vec3(0.7, 0.34, 0.28), mk), uRidge * mix(vec3(1.22, 0.84, 0.6), vec3(1.2, 0.66, 0.48), mk), smoothstep(0.25, 0.8, v));   // warm red and ochre rock, lit from the horizon
        #endif
        float haze = clamp(uHazeAmt + (1.0 - vUv.y) * 0.25 + uRainA * 0.3, 0.0, 0.97);
        c = mix(c, uHaze, haze);
        gl_FragColor = vec4(c, t.a * uVis);
      }` });
  const mesh = new THREE.Mesh(ringGeo(L.rx, L.rz, -200, L.y1), m); mesh.renderOrder = L.order; mesh.frustumCulled = false; scene.add(mesh); painted.push(mesh);
  if (L.mark?.x != null) mesh.userData.mark = { a: L.mark.u * Math.PI * 2, x: L.mark.x, z: L.mark.z, R: (L.rx + L.rz) / 2 };
});
{
  const B = WORLD.sky.banks, tex = texOf(paintBanks({ seed: B.seed }));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { ...rangeU, ...paintU, uTex: { value: tex }, uCover: skyU.uCover, uLit: cloudU.uLit, uShade: cloudU.uShade },
    vertexShader: RANGE_VS,
    fragmentShader: /* glsl */`
      uniform sampler2D uTex; uniform vec3 uHaze, uLit, uShade; uniform float uVis, uCover, uBankOff; varying vec2 vUv;
      void main() {
        vec4 t = texture2D(uTex, vec2(vUv.x + uBankOff, vUv.y));
        float dens = t.r, show = smoothstep(1.05 - uCover, 1.25 - uCover, dens) * smoothstep(0.0, 0.25, t.a);
        if (show < 0.01) discard;
        vec3 c = mix(uShade, uLit, t.g);
        c = mix(c, uHaze, 0.45);
        gl_FragColor = vec4(c, show * min(t.a * 2.2, 1.0) * uVis);
      }` });
  const mesh = new THREE.Mesh(ringGeo(B.rx, B.rz, B.y0, B.y1), m); mesh.renderOrder = -1.3; mesh.frustumCulled = false; scene.add(mesh); painted.push(mesh);
}
const _pc = new THREE.Color();
function updatePaintSky(dt) {
  const day = smooth(-0.1, 0.35, sunElev);
  paintU.uRidge.value.copy(env.hor).lerp(env.sun, 0.35).multiplyScalar(0.45 + 0.5 * day).lerp(_pc.set(0x55607a), nightF * 0.5);
  paintU.uBody.value.copy(env.top).lerp(_pc.set(0x46566e), 0.55).multiplyScalar(1 - nightF * 0.65);
  paintU.uSnowC.value.copy(env.sun).lerp(_pc.set(0xffffff), 0.55).multiplyScalar(0.35 + 0.65 * day).lerp(_pc.set(0x6a7aa8), nightF * 0.8);
  paintU.uBankOff.value += dt * 0.0004 * W.wind;
  if (ENDLESS) {   // endless worlds: the ranges and banks keep partial parallax near the world, but come along (at most RING_LAG behind) when you wander off
    const RING_LAG = 450, ox = camera.position.x * 0.15, oz = camera.position.z * 0.15, k = Math.min(1, RING_LAG / (Math.hypot(ox, oz) || 1));
    for (const m of painted) m.position.set(camera.position.x - ox * k, 0, camera.position.z - oz * k);
  }
  for (const m of painted) {   // a landmark band (range.mark with x, z) turns so it stands behind the real place, seen from where you are
    const M = m.userData.mark; if (!M) continue;
    const ex = camera.position.x, ez = camera.position.z, dl = Math.hypot(M.x - ex, M.z - ez) || 1, ux = (M.x - ex) / dl, uz = (M.z - ez) / dl;
    const fx = ex - m.position.x, fz = ez - m.position.z, b = fx * ux + fz * uz, t = -b + Math.sqrt(Math.max(0, b * b - (fx * fx + fz * fz - M.R * M.R)));
    m.rotation.y = M.a - Math.atan2(fz + uz * t, fx + ux * t);
  }
}
// sky.motes = { day, glades }: how much of the drifting daytime motes (60_weather.js) a world shows (in the hard desert light full ones read as stars by day),
// and glades: false keeps the night's fireflies to the shores of the ponds
{ const M = WORLD.sky.motes; if (M) {
  if (M.day != null) moteMat.vertexShader = moteMat.vertexShader.replace('vA = edge * blink', `vA = mix(${M.day.toFixed(3)}, 1.0, uNight) * edge * blink`);
  if (M.glades === false) moteMat.vertexShader = moteMat.vertexShader.replace('float k = smoothstep(0.74, 0.8, vnoise(p * 0.011 + 31.0));', 'float k = 0.0;');
} }
