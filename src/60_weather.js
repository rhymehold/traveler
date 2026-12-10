// Debug only (?test or ?debug, plus ?fx=1): try the desert effects in any world: full glare and shimmer, and a sandstorm weather type.
if ((TEST || DEBUG) && params.get('fx') === '1') {
  WORLD.sky.glare = WORLD.sky.shimmer = 1;
  WORLD.weather.types.sandstorm ??= { cover: 0.25, rain: 0, wind: 2.2, fog: 0.1, mist: 0.35, dust: 1 };
  WORLD.weather.msg.sandstorm ??= 'The wind lifts the sand. The world closes in around you.';
  WORLD.weather.words = { sandstorm: 'sandstorm', ...WORLD.weather.words };
}

/* ============================ clouds ============================ */
const cloudU = { uLit: { value: new THREE.Color() }, uShade: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() }, uSunDir: U.uSunDir, uVis: rangeU.uVis };
const cloudMat = new THREE.ShaderMaterial({
  uniforms: cloudU,
  vertexShader: `varying vec3 vN, vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */`
    uniform vec3 uLit, uShade, uHaze, uSunDir; uniform float uVis; varying vec3 vN, vW;
    void main() {
      vec3 n = normalize(vN);
      vec3 c = mix(uShade, uLit, smoothstep(0.38, 0.62, dot(n, uSunDir) * 0.5 + 0.5));
      c += uLit * pow(1.0 - abs(dot(n, normalize(cameraPosition - vW))), 3.0) * 0.25;
      c = mix(c, uHaze, clamp(smoothstep(900.0, 3500.0, length(vW.xz - cameraPosition.xz)) * 0.75 + (1.0 - uVis) * 0.85, 0.0, 1.0));
      gl_FragColor = vec4(c, 1.0);
    }`,
});
const clouds = [];
for (let i = 0; i < 44; i++) {
  const geo = blobGeo({ count: 12 + Math.floor(rand() * 10), spread: 45 + rand() * 30, rad: 20 + rand() * 10, detail: 2, flatBottom: 0.18, lump: 2.5 });
  geo.deleteAttribute('color');
  const c = new THREE.Mesh(geo, cloudMat);
  c.position.set((rand() - .5) * 5000, 300 + rand() * 160, (rand() - .5) * 5000);
  c.userData = { base: new THREE.Vector3(1.3 + rand() * 0.9, 1.0 + rand() * 0.7, 1.3 + rand() * 0.9), rank: i / 44 };
  scene.add(c); clouds.push(c);
}

/* ============================ seeds & fireflies, rain ============================ */
const MOTE_R = 40, MOTES = 900, moteU = { uPx: { value: 1 } };
const moteMat = new THREE.ShaderMaterial({
  fog: true, transparent: true, depthWrite: false, uniforms: withFog({ ...U, ...moteU, uR: { value: MOTE_R }, uPonds: { value: (PONDS.length ? PONDS : [{ x: 1e5, z: 1e5, r: 1 }]).map(p => new THREE.Vector3(p.x, p.z, p.r)) } }),
  vertexShader: GLSL + /* glsl */`
    #include <fog_pars_vertex>
    uniform float uTime, uR, uNight, uPx, uRain, uWindStr; uniform vec3 uPlayer, uSun, uAmbient; uniform vec2 uWind;
    attribute vec4 aSeed; varying float vA; varying vec3 vC;
    uniform vec3 uPonds[${Math.max(1, PONDS.length)}];
    // fireflies keep to a few places: the shores of ponds and some sheltered meadow glades
    float glade(vec2 p) {
      float k = smoothstep(0.74, 0.8, vnoise(p * 0.011 + 31.0));
      for (int i = 0; i < ${Math.max(1, PONDS.length)}; i++) k = max(k, smoothstep(uPonds[i].z + 28.0, uPonds[i].z + 6.0, distance(p, uPonds[i].xy)));
      return k;
    }
    void main() {
      float ph = aSeed.w;
      vec2 drift = uWind * uTime * (0.8 + ph * 1.2) * (0.5 + uWindStr) + vec2(sin(uTime * 0.31 + ph * 20.0), cos(uTime * 0.27 + ph * 13.0)) * 3.0;
      vec2 world = uPlayer.xz + mod(aSeed.xy + drift - uPlayer.xz + uR, 2.0 * uR) - uR;
      float g = hAt(world);
      float y = mix(g + 0.8 + aSeed.z * 13.0 + sin(uTime * 0.8 + ph * 30.0) * 0.8, g + 0.4 + aSeed.z * 3.0 + sin(uTime * 1.3 + ph * 30.0) * 0.4, uNight);
      float bf = step(0.25, ph) * step(ph, 0.31) * (1.0 - uNight) * (1.0 - smoothstep(1.0, 1.5, uWindStr));
      y = mix(y, g + 0.45 + aSeed.z * 1.3 + abs(sin(uTime * 2.1 + ph * 70.0)) * 0.45, bf);
      vec4 mvPosition = viewMatrix * vec4(world.x, y, world.y, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      float edge = 1.0 - smoothstep(uR * 0.6, uR, length(world - uPlayer.xz));
      float blink = mix(1.0, smoothstep(0.2, 1.0, sin(uTime * (1.5 + ph * 2.5) + ph * 50.0)), uNight);
      vA = edge * blink * max(mix(step(ph, 0.25), step(ph, 0.065) * glade(world), uNight), bf) * (1.0 - uRain);
      vC = mix(vec3(1.0, 0.97, 0.9) * (uAmbient + uSun * 0.9), vec3(2.6, 2.3, 0.9), uNight);
      float k = fract(ph * 97.3);
      vec3 bcol = k < 0.4 ? vec3(0.98, 0.95, 0.8) : k < 0.7 ? vec3(0.98, 0.72, 0.25) : vec3(0.55, 0.68, 0.98);
      vC = mix(vC, bcol * (uAmbient + uSun) * 0.6, bf);
      gl_PointSize = max(mix(mix(0.13, 0.22, uNight), 0.16 * (0.4 + 0.6 * abs(sin(uTime * 13.0 + ph * 99.0))), bf) * uPx / -mvPosition.z, 1.5);
      #include <fog_vertex>
    }`,
  fragmentShader: `#include <common>
    #include <fog_pars_fragment>
    varying float vA; varying vec3 vC;
    void main() { float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)) * vA; if (a < 0.01) discard; gl_FragColor = vec4(vC, a);
    #include <fog_fragment>
    }`,
});
{
  const g = new THREE.BufferGeometry(), a = new Float32Array(MOTES * 4);
  for (let i = 0; i < MOTES; i++) a.set([(rand() * 2 - 1) * MOTE_R, (rand() * 2 - 1) * MOTE_R, rand(), rand()], i * 4);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOTES * 3), 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(a, 4));
  const pts = new THREE.Points(g, moteMat); pts.frustumCulled = false; scene.add(pts);
}
const RAIN_N = 5000, RAIN_R = 24;
const rainU = { uRainVis: { value: 0 }, uRainCol: { value: new THREE.Color() } };
{
  const g = new THREE.BufferGeometry(), a = new Float32Array(RAIN_N * 2 * 4);
  for (let i = 0; i < RAIN_N; i++) { const x = (rand() * 2 - 1) * RAIN_R, z = (rand() * 2 - 1) * RAIN_R, ph = rand(); a.set([x, z, ph, 0, x, z, ph, 1], i * 8); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RAIN_N * 6), 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(a, 4));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, ...rainU },
    vertexShader: GLSL + /* glsl */`
      uniform float uTime, uRainVis, uWindStr; uniform vec2 uWind; attribute vec4 aSeed; varying float vA;
      void main() {
        vec2 slant = normalize(uWind) * uWindStr * 0.35;
        float fall = mod(aSeed.z * 26.0 - uTime * 14.0, 26.0);
        vec2 world = cameraPosition.xz + mod(aSeed.xy + slant * (26.0 - fall) - cameraPosition.xz + ${RAIN_R.toFixed(1)}, ${(2 * RAIN_R).toFixed(1)}) - ${RAIN_R.toFixed(1)};
        vec3 p = vec3(world.x, cameraPosition.y - 9.0 + fall, world.y);
        if (aSeed.w > 0.5) { p.y += 0.75; p.xz -= slant * 0.75; }
        vA = uRainVis * step(fract(aSeed.z * 7.13), uRainVis) * (1.0 - smoothstep(${(RAIN_R * 0.6).toFixed(1)}, ${RAIN_R.toFixed(1)}, length(world - cameraPosition.xz)));
        if (p.y < hAt(world)) vA = 0.0;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `uniform vec3 uRainCol; varying float vA; void main(){ if (vA < 0.01) discard; gl_FragColor = vec4(uRainCol, vA * 0.5); }` });
  const rain = new THREE.LineSegments(g, m); rain.frustumCulled = false; scene.add(rain);
}
// Above the snow line the same weather falls as snow: slow, drifting flakes (seeded by hash so the world's rand() sequence is untouched).
const SNOW_N = 3500, SNOW_R = 20, snowU = { uSnowVis: { value: 0 } };
let snowF = 0, snowSaid = false;          // 0 = rain, 1 = snow (from the player's altitude)
{
  const g = new THREE.BufferGeometry(), a = new Float32Array(SNOW_N * 4);
  for (let i = 0; i < SNOW_N; i++) a.set([(hash1(i * 1.37) * 2 - 1) * SNOW_R, (hash1(i * 2.91 + 5) * 2 - 1) * SNOW_R, hash1(i * 0.73 + 9), hash1(i * 4.13 + 2)], i * 4);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SNOW_N * 3), 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(a, 4));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, ...rainU, ...snowU, ...moteU },
    vertexShader: GLSL + /* glsl */`
      uniform float uTime, uSnowVis, uWindStr, uPx; uniform vec2 uWind; attribute vec4 aSeed; varying float vA;
      void main() {
        float speed = 0.9 + aSeed.w * 0.8, t = uTime * speed;
        float fall = mod(aSeed.z * 16.0 - t, 16.0);
        vec2 drift = normalize(uWind) * uWindStr * (16.0 - fall) * 0.9
                   + vec2(sin(uTime * 0.9 + aSeed.w * 40.0), cos(uTime * 0.7 + aSeed.z * 30.0)) * 0.35;
        vec2 world = cameraPosition.xz + mod(aSeed.xy + drift - cameraPosition.xz + ${SNOW_R.toFixed(1)}, ${(2 * SNOW_R).toFixed(1)}) - ${SNOW_R.toFixed(1)};
        vec3 p = vec3(world.x, cameraPosition.y - 6.0 + fall, world.y);
        vA = uSnowVis * step(fract(aSeed.z * 7.13), 0.25 + 0.75 * uSnowVis) * (1.0 - smoothstep(${(SNOW_R * 0.55).toFixed(1)}, ${SNOW_R.toFixed(1)}, length(world - cameraPosition.xz)));
        if (p.y < hAt(world)) vA = 0.0;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max((0.05 + 0.04 * aSeed.w) * uPx / -mv.z, 1.2);
      }`,
    fragmentShader: `uniform vec3 uRainCol; varying float vA;
      void main(){ float a = smoothstep(0.5, 0.15, length(gl_PointCoord - 0.5)) * vA; if (a < 0.01) discard; gl_FragColor = vec4(mix(uRainCol, vec3(1.0), 0.6), a * 0.9); }` });
  const snow = new THREE.Points(g, m); snow.frustumCulled = false; scene.add(snow);
}
// Dust and sand in the wind (weather types with a 'dust' field): fast streaks low over the ground, and slow soft puffs. Seeded by hash, and only built if the world has dust.
const DUST_N = 2600, PUFF_N = 700, DUST_R = 22, dustU = { uDustVis: { value: 0 }, uDustCol: { value: new THREE.Color() } };
const DUST_MESHES = [], HAS_DUST = Object.values(WORLD.weather.types).some(w => w.dust > 0), DUST_COL = new THREE.Color(WORLD.weather.dustCol ?? 0xc9a26a);
if (HAS_DUST) {
  const g = new THREE.BufferGeometry(), a = new Float32Array(DUST_N * 2 * 4);
  for (let i = 0; i < DUST_N; i++) { const x = (hash1(i * 3.17 + 21) * 2 - 1) * DUST_R, z = (hash1(i * 1.91 + 47) * 2 - 1) * DUST_R, ph = hash1(i * 5.03 + 13); a.set([x, z, ph, 0, x, z, ph, 1], i * 8); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DUST_N * 6), 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(a, 4));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, ...dustU },
    vertexShader: GLSL + /* glsl */`
      uniform float uTime, uDustVis, uWindStr; uniform vec2 uWind; attribute vec4 aSeed; varying float vA;
      void main() {
        vec2 dir = normalize(uWind), side = vec2(-dir.y, dir.x);
        float speed = (7.0 + aSeed.z * 9.0) * (0.4 + uWindStr * 0.5), len = 0.5 + 0.9 * fract(aSeed.z * 13.7);
        vec2 world = cameraPosition.xz + mod(aSeed.xy + dir * uTime * speed + side * sin(uTime * 0.7 + aSeed.z * 40.0) * 0.6 - cameraPosition.xz + ${DUST_R.toFixed(1)}, ${(2 * DUST_R).toFixed(1)}) - ${DUST_R.toFixed(1)};
        float g = hAt(world), hy = pow(fract(aSeed.z * 7.31), 2.2);
        vec3 p = vec3(world.x, g + 0.1 + hy * 5.0 + sin(uTime * 1.3 + aSeed.z * 60.0) * 0.15, world.y);
        if (aSeed.w > 0.5) { p.xz -= dir * len; p.y -= 0.05; }
        vA = uDustVis * step(fract(aSeed.z * 3.71), uDustVis) * (1.0 - smoothstep(${(DUST_R * 0.5).toFixed(1)}, ${DUST_R.toFixed(1)}, length(world - cameraPosition.xz))) * (1.0 - hy * 0.6) * (aSeed.w > 0.5 ? 0.0 : 1.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `uniform vec3 uDustCol; varying float vA; void main(){ if (vA < 0.005) discard; gl_FragColor = vec4(uDustCol * 1.15, vA * 0.55); }` });
  const streaks = new THREE.LineSegments(g, m); streaks.frustumCulled = false; scene.add(streaks); DUST_MESHES.push(streaks);
  const pg = new THREE.BufferGeometry(), pa = new Float32Array(PUFF_N * 4);
  for (let i = 0; i < PUFF_N; i++) pa.set([(hash1(i * 2.37 + 71) * 2 - 1) * 30, (hash1(i * 4.71 + 3) * 2 - 1) * 30, hash1(i * 1.13 + 29), hash1(i * 6.29 + 17)], i * 4);
  pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PUFF_N * 3), 3)); pg.setAttribute('aSeed', new THREE.BufferAttribute(pa, 4));
  const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, ...dustU, ...moteU },
    vertexShader: GLSL + /* glsl */`
      uniform float uTime, uDustVis, uWindStr, uPx; uniform vec2 uWind; attribute vec4 aSeed; varying float vA;
      void main() {
        vec2 dir = normalize(uWind);
        vec2 world = cameraPosition.xz + mod(aSeed.xy + dir * uTime * (3.0 + aSeed.w * 4.0) * (0.4 + uWindStr * 0.5) - cameraPosition.xz + 30.0, 60.0) - 30.0;
        float d = length(world - cameraPosition.xz);
        vec3 p = vec3(world.x, hAt(world) + 0.3 + aSeed.z * aSeed.z * 7.0 + sin(uTime * 0.6 + aSeed.w * 30.0) * 0.4, world.y);
        vA = uDustVis * step(aSeed.w, 0.2 + 0.8 * uDustVis) * smoothstep(2.0, 6.0, d) * (1.0 - smoothstep(18.0, 30.0, d));
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = min((2.0 + 3.0 * aSeed.z) * uPx / -mv.z, 220.0);
      }`,
    fragmentShader: `uniform vec3 uDustCol; varying float vA;
      void main(){ float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, r); a *= a * vA * 0.24; if (a < 0.003) discard; gl_FragColor = vec4(uDustCol, a); }` });
  const puffs = new THREE.Points(pg, pm); puffs.frustumCulled = false; scene.add(puffs); DUST_MESHES.push(puffs);
}

/* ============================ post-processing ============================ */
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
// Desert sun effects (per world, both off for the valley, whose passes and shader text stay unchanged):
// heat shimmer, a slow wobble in a band just below the horizon; its own pass before bloom, or folded into the grade pass on low quality
const SHIMMER = WORLD.sky?.shimmer > 0, GLARE = WORLD.sky?.glare > 0;
const fxU = { uShim: { value: 0 }, uHorY: { value: 0.5 }, uAspect: { value: 1 }, uSunUv: { value: new THREE.Vector2() }, uGlare: { value: 0 }, uGlareCol: { value: new THREE.Color() } };
const SHIMMER_GLSL = /* glsl */`
    uniform float uShim, uHorY, uAspect;
    vec2 shimmer(vec2 uv) {
      float b = uHorY - uv.y, w = smoothstep(0.34, 0.015, b) * smoothstep(-0.012, 0.006, b) * uShim;
      if (w < 0.0005) return uv;
      float f = 1.0 / (0.03 + max(b, 0.0)), x = uv.x * uAspect;   // finer and faster ripples near the horizon (further away)
      float n = sin(x * 140.0 + sin(uv.y * f * 9.0 - uTime * 1.6) * 2.2 + uTime * 0.35) * 0.6 + sin(x * 61.0 - uv.y * f * 5.0 + uTime * 1.1) * 0.4;
      float m = sin(uv.y * f * 13.0 - uTime * 2.3 + sin(x * 37.0 + uTime * 0.5) * 1.8);
      return uv + vec2(n * 0.0011, m * 0.0016) * w;
    }`;
let shimmerPass = null;
if (SHIMMER && Q.shimmerPass) {
  shimmerPass = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, ...fxU },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; varying vec2 vUv;${SHIMMER_GLSL}
    void main() { gl_FragColor = texture2D(tDiffuse, shimmer(vUv)); }` });
  shimmerPass.uniforms.uShim = fxU.uShim; shimmerPass.uniforms.uHorY = fxU.uHorY; shimmerPass.uniforms.uAspect = fxU.uAspect;
  composer.addPass(shimmerPass);
}
// sun glare: a soft glow at the sun and a few faint ghosts toward (and past) the screen centre, hidden where the scene in front of the sun is dark
const GLARE_GLSL = /* glsl */`
      if (uGlare > 0.001) {
        vec2 sp = uSunUv, o = vec2(0.006 / uAspect, 0.006), as = vec2(uAspect, 1.0);
        vec4 t5 = vec4(dot(texture2D(tDiffuse, sp + o).rgb, vec3(0.299, 0.587, 0.114)), dot(texture2D(tDiffuse, sp - o).rgb, vec3(0.299, 0.587, 0.114)),
                       dot(texture2D(tDiffuse, sp + vec2(o.x, -o.y)).rgb, vec3(0.299, 0.587, 0.114)), dot(texture2D(tDiffuse, sp - vec2(o.x, -o.y)).rgb, vec3(0.299, 0.587, 0.114)));
        float vis = smoothstep(0.62, 0.86, (dot(t5, vec4(0.25)) + dot(texture2D(tDiffuse, sp).rgb, vec3(0.299, 0.587, 0.114))) * 0.5) * uGlare;
        float r = length((vUv - sp) * as);
        vec3 gl = uGlareCol * (exp(-r * 9.0) * 0.32 + exp(-r * 2.6) * 0.1);
        vec2 ax = vec2(0.5) - sp;
        for (int i = 0; i < 4; i++) {
          float k = i == 0 ? 0.5 : i == 1 ? 1.2 : i == 2 ? 1.5 : 2.0, s = i == 0 ? 0.045 : i == 1 ? 0.085 : i == 2 ? 0.03 : 0.13;
          vec2 q = abs((vUv - sp - ax * k) * as); float hx = max(q.x * 0.866 + q.y * 0.5, q.y);   // soft hexagon
          vec3 tint = i == 0 ? vec3(1.0, 0.78, 0.45) : i == 1 ? vec3(0.55, 0.8, 0.75) : i == 2 ? vec3(1.0, 0.6, 0.4) : vec3(0.7, 0.75, 1.0);
          gl += tint * smoothstep(s, s * 0.62, hx) * (0.12 + 0.12 * smoothstep(s * 0.35, s * 0.85, hx)) * (i == 3 ? 0.7 : 1.0);
        }
        c = 1.0 - (1.0 - c) * (1.0 - clamp(gl * vis, 0.0, 1.0));
      }`;
const bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.38, 0.6, 0.9); bloomPass.enabled = Q.bloom; composer.addPass(bloomPass);
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(innerWidth, innerHeight) }, uFaint: { value: 0 }, uCold: { value: 0 }, uFlash: { value: 0 }, ...(SHIMMER || GLARE ? fxU : {}) },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTime, uFaint, uCold, uFlash; uniform vec2 uRes; varying vec2 vUv;
    vec3 soft(vec3 c) { vec3 k = max(c - 0.72, 0.0); return min(c, 0.72) + 0.28 * (1.0 - exp(-k / 0.28)); }
    void main() {
      vec3 c = soft(texture2D(tDiffuse, vUv).rgb + uFlash * 0.5);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c *= mix(vec3(0.88, 0.94, 1.12), vec3(1.0), smoothstep(0.0, 0.32, l));
      c *= mix(vec3(1.0), vec3(1.06, 1.01, 0.91), smoothstep(0.4, 0.95, l));
      c = max(mix(vec3(l), c, 1.1 - uFaint * 0.8 - uCold * 0.35), 0.0);
      c *= mix(vec3(1.0), vec3(0.86, 0.93, 1.12), uCold);
      c = c * 0.965 + vec3(0.010, 0.012, 0.022);
      vec2 d = vUv - 0.5; c *= 1.0 - dot(d, d) * (0.5 + uFaint * 2.2);
      float g = fract(sin(dot(vUv * uRes + fract(uTime) * 91.0, vec2(12.9898, 78.233))) * 43758.5453);
      c += (g - 0.5) * 0.018;
      gl_FragColor = vec4(c, 1.0);
    }`,
});
if (SHIMMER || GLARE) {   // the valley never gets here, so its grade shader stays exactly as written above
  let fs = grade.material.fragmentShader;
  if (SHIMMER && !Q.shimmerPass) fs = fs.replace('varying vec2 vUv;', 'varying vec2 vUv;' + SHIMMER_GLSL).replace('texture2D(tDiffuse, vUv).rgb + uFlash', 'texture2D(tDiffuse, shimmer(vUv)).rgb + uFlash');
  else fs = fs.replace('varying vec2 vUv;', 'varying vec2 vUv; uniform float uAspect;');
  if (GLARE) fs = fs.replace('uniform vec2 uRes;', 'uniform vec2 uRes, uSunUv; uniform float uGlare; uniform vec3 uGlareCol;').replace(' + uFlash * 0.5);\n', ' + uFlash * 0.5);\n' + GLARE_GLSL + '\n');
  grade.material.fragmentShader = fs; for (const k in fxU) grade.uniforms[k] = fxU[k];
}
composer.addPass(grade);
composer.addPass(new OutputPass());

/* ============================ time of day & weather ============================ */
const KEYS = WORLD.sky.keys;   // sky colours by sun elevation
const WEATHER = WORLD.weather.types;
const WEATHER_MSG = WORLD.weather.msg;
const SCRIPT = WORLD.weather.script, SCRIPT_END = WORLD.weather.scriptEnd;   // a gentle script for the first days, then the world's own mix
function weatherAt(min) {
  if (params.get('weather')) return params.get('weather');
  if (min < SCRIPT_END) { let w = 'clear'; for (const [t, n] of SCRIPT) if (min >= t) w = n; return w; }
  const period = Math.floor((min - SCRIPT_END) / 240), r = hash1(period), hour = (min % 1440) / 60;
  return WORLD.weather.random(r, hour, period);
}
const W = { dust: 0, ...WEATHER.clear }; let wName = 'clear', wetness = 0;
const cA = new THREE.Color(), cB = new THREE.Color();
const env = { top: new THREE.Color(), hor: new THREE.Color(), sun: new THREE.Color(), sky: new THREE.Color(), gnd: new THREE.Color(), cl: new THREE.Color(), cs: new THREE.Color(), si: 0, hi: 0 };
const sunDir = new THREE.Vector3(), lightDir = new THREE.Vector3();
let flash = 0, nextFlash = 5, sunElev = 0, nightF = 0;
function updateWeather(dtGame, dtReal, snap = false) {
  const n = weatherAt(state.gameMin);
  if (n !== wName) { wName = n; if (!snap && WEATHER_MSG[n]) toast(WEATHER_MSG[snowF > 0.5 ? { rain: 'snow', storm: 'blizzard' }[n] || n : n]); }
  const k = snap ? 1 : 1 - Math.exp(-dtGame / 35);
  for (const f of ['cover', 'rain', 'wind', 'fog', 'mist', 'dust']) W[f] += ((WEATHER[n][f] ?? 0) - W[f]) * k;
  // the ground gets wet in rain (about half an hour) and dries afterwards (an hour or two, faster in sun and wind)
  if (snap) wetness = params.has('wet') ? +params.get('wet') : W.rain > 0.2 ? 0.9 : 0;
  else wetness = clamp(wetness + dtGame / 60 * (W.rain * (1 - snowF) > 0.15 ? 2.5 * W.rain * (1 - snowF) : -(0.45 + 0.6 * (1 - W.cover) * Math.max(0, sunElev) + 0.25 * W.wind)), 0, 1);
  if (W.rain > 0.8 && W.wind > 1.6) { nextFlash -= dtReal; if (nextFlash < 0) { flash = 1; nextFlash = 8 + Math.random() * 14; setTimeout(thunder, 900 + Math.random() * 2200); } }
  flash = Math.max(0, flash - dtReal * 3.5);
}
function updateSky() {
  const tod = (state.gameMin % 1440) / 1440, ang = (tod - 0.25) * Math.PI * 2;
  sunDir.set(Math.cos(ang), Math.sin(ang), WORLD.sun?.tilt ?? 0.35).normalize();
  const e = sunElev = sunDir.y;
  let k = 0; while (k < KEYS.length - 2 && KEYS[k + 1].e < e) k++;
  const A = KEYS[k], B = KEYS[k + 1], t = clamp((e - A.e) / (B.e - A.e), 0, 1);
  for (const f of ['top', 'hor', 'sun', 'sky', 'gnd', 'cl', 'cs']) env[f].copy(cA.set(A[f])).lerp(cB.set(B[f]), t);
  env.si = lerp(A.si, B.si, t); env.hi = lerp(A.hi, B.hi, t);
  // weather greys and darkens everything
  const grey = W.cover * 0.5 + W.rain * 0.35;
  for (const f of ['top', 'hor', 'cl']) { const l = env[f].r * 0.3 + env[f].g * 0.55 + env[f].b * 0.15; env[f].lerp(cA.setRGB(l * 0.92, l * 0.95, l * 1.02), clamp(grey, 0, 0.85)); }
  env.top.multiplyScalar(1 - W.rain * 0.3); env.hor.multiplyScalar(1 - W.rain * 0.25);
  env.cl.multiplyScalar(1 - W.rain * 0.4); env.cs.lerp(cA.setRGB(0.25, 0.27, 0.32), W.rain * 0.6);
  env.si *= (1 - 0.7 * smooth(0.25, 1.0, W.cover)) * (1 - 0.3 * W.rain); env.hi *= 1 - 0.25 * W.rain;
  if (W.dust > 0.001) {   // blowing sand turns the sky, the haze and the distance ochre and dims the sun
    const l = env.hor.r * 0.3 + env.hor.g * 0.55 + env.hor.b * 0.15; cB.copy(DUST_COL).multiplyScalar(0.25 + l);
    for (const f of ['top', 'hor', 'cl', 'cs']) env[f].lerp(cB, W.dust * 0.85);
    env.si *= 1 - 0.55 * W.dust; env.sky.lerp(cB, W.dust * 0.4);
  }
  nightF = 1 - smooth(-0.15, 0.02, e);
  lightDir.copy(sunDir); if (e <= -0.02) lightDir.negate();
  skyU.uTop.value.copy(env.top); skyU.uHor.value.copy(env.hor); skyU.uSunCol.value.copy(env.sun); skyU.uCover.value = W.cover;
  skyU.uSunPos.value.copy(sunDir); skyU.uMoonPos.value.copy(sunDir).negate();
  scene.fog.color.copy(env.hor); scene.fog.far = 4500 * W.fog; scene.fog.near = scene.fog.far * 0.025;
  sun.color.copy(env.sun); sun.intensity = env.si;
  hemi.color.copy(env.sky); hemi.groundColor.copy(env.gnd); hemi.intensity = env.hi + flash * 2.5;
  sun.position.copy(player.pos).addScaledVector(lightDir, 250); sun.target.position.copy(player.pos);
  U.uSunDir.value.copy(lightDir); U.uNight.value = nightF;
  U.uSun.value.copy(env.sun).multiplyScalar(env.si / Math.PI);
  U.uAmbient.value.copy(env.sky).multiplyScalar((env.hi + flash * 2) / Math.PI);
  U.uWindStr.value = W.wind; U.uRain.value = W.rain; U.uWet.value = wetness;
  // cloud shadows: crisp patches under broken cloud, none under full overcast (the light is already flat) or at night
  U.uCloudShadow.value = 0.6 * smooth(-0.02, 0.15, e) * smooth(0.05, 0.3, W.cover) * (1 - smooth(0.82, 1.0, W.cover));
  U.uCloudThr.value = lerp(0.82, 0.52, clamp(W.cover / 0.8, 0, 1));
  // valley mist: from the weather, on calm mornings at dawn, and a little after rain
  const hourNow = (state.gameMin % 1440) / 60, dawnMist = 0.42 * smooth(4.5, 5.8, hourNow) * (1 - smooth(7.0, 9.0, hourNow)) * (1 - smooth(0.7, 1.2, W.wind));
  U.uMist.value = clamp(Math.max(W.mist, dawnMist, 0.22 * wetness), 0, 0.92);
  U.uMistCol.value.copy(env.hor).lerp(env.sun, 0.22 * smooth(0, 0.3, e)).multiplyScalar(1.04);
  if (HAS_DUST) dustU.uDustCol.value.copy(env.hor).lerp(cA.copy(DUST_COL).multiply(env.sun).multiplyScalar(0.25 + 0.3 * env.si), 0.5);
  waterU.uLight.value.copy(env.sky).multiplyScalar(env.hi / Math.PI * 0.75).add(cA.copy(env.sun).multiplyScalar(env.si / Math.PI * 0.55));
  waterU.uSkyRef.value.copy(env.hor).lerp(env.top, 0.4);
  cloudU.uLit.value.copy(env.cl); cloudU.uShade.value.copy(env.cs); cloudU.uHaze.value.copy(env.hor);
  rangeU.uHaze.value.copy(env.hor);
  rangeU.uVis.value = smooth(0.1, 0.6, W.fog);
  rainU.uRainCol.value.copy(env.hor).lerp(cA.setRGB(0.8, 0.85, 0.9), 0.4);
  paintSkyU.uStars.value = smooth(0.3, 1, nightF) * (1 - W.cover * 0.9);
  moteMat.blending = nightF > 0.5 ? THREE.AdditiveBlending : THREE.NormalBlending;
  winMat.emissiveIntensity = Math.max(nightF * 1.6, W.rain * 0.5);
  const lampOn = Math.max(nightF, W.rain * 0.4);
  for (const l of lanterns) l.material.color.setRGB(lerp(0.55, 3.2, lampOn), lerp(0.45, 2.3, lampOn), lerp(0.3, 1.0, lampOn));
  grade.uniforms.uFlash.value = flash;
  for (const c of clouds) { const s = smooth(c.userData.rank - 0.12, c.userData.rank + 0.1, W.cover * 1.08); c.scale.copy(c.userData.base).multiplyScalar(Math.max(s, 0.001)); c.visible = s > 0.01; }
}
function timeLabel() {
  const m = state.gameMin % 1440, hrs = m / 60, hh = Math.floor(hrs), mm = Math.floor(m % 60);
  const name = hrs < 5 ? 'night' : hrs < 7 ? 'dawn' : hrs < 11 ? 'morning' : hrs < 14 ? 'midday' : hrs < 16.5 ? 'afternoon' : hrs < 18.3 ? 'evening' : hrs < 19.5 ? 'dusk' : 'night';
  const wx = WORLD.weather.words?.[wName] || { clear: 'clear skies', cloudy: 'clouded', rain: snowF > 0.5 ? 'snow' : 'rain', storm: snowF > 0.5 ? 'blizzard' : 'storm', mist: 'mist' }[wName] || wName;
  return `Day ${Math.floor(state.gameMin / 1440) + 1} · ${name} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} · ${wx}`;
}
// per frame: the sun's place on screen (glare), the horizon line and the heat (shimmer), and how much dust is in the air
const _sv = new THREE.Vector3(), _sq = new THREE.Quaternion();
function updateFx() {
  if (HAS_DUST) { dustU.uDustVis.value = W.dust * (siteHere()?.cover ? 0.3 : 1); for (const m of DUST_MESHES) m.visible = dustU.uDustVis.value > 0.003; }   // calm air: skip the dust entirely
  if (SAND) updateSand();
  if (!SHIMMER && !GLARE) return;
  const tf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), clear = (1 - W.cover) * (1 - W.rain) * (1 - W.dust);
  fxU.uAspect.value = camera.aspect;
  if (SHIMMER) {
    const heat = clamp(heatF, 0, 1);
    fxU.uHorY.value = 0.5 - 0.5 * Math.tan(player.pitch) / tf;
    fxU.uShim.value = WORLD.sky.shimmer * (0.35 + heat) * smooth(0.05, 0.5, sunElev) * clear;
    if (shimmerPass) { shimmerPass.enabled = fxU.uShim.value > 0.0005; shimmerPass.uniforms.uTime.value = U.uTime.value; }
  }
  if (GLARE) {
    _sv.copy(sunDir).applyQuaternion(_sq.copy(camera.quaternion).invert());
    let g = 0;
    if (_sv.z < -0.05) {
      const x = _sv.x / -_sv.z / (tf * camera.aspect), y = _sv.y / -_sv.z / tf;
      fxU.uSunUv.value.set(x * 0.5 + 0.5, y * 0.5 + 0.5);
      g = WORLD.sky.glare * smooth(-0.01, 0.08, sunElev) * clear * smooth(1.15, 0.95, Math.max(Math.abs(x), Math.abs(y)));
    }
    fxU.uGlare.value = g; fxU.uGlareCol.value.copy(env.sun).lerp(cA.setRGB(1, 0.95, 0.85), 0.3);
  }
}
