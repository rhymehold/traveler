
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
  fog: true, transparent: true, depthWrite: false, uniforms: withFog({ ...U, ...moteU, uR: { value: MOTE_R } }),
  vertexShader: GLSL + /* glsl */`
    #include <fog_pars_vertex>
    uniform float uTime, uR, uNight, uPx, uRain, uWindStr; uniform vec3 uPlayer, uSun, uAmbient; uniform vec2 uWind;
    attribute vec4 aSeed; varying float vA; varying vec3 vC;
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
      vA = edge * blink * max(mix(step(ph, 0.25), step(ph, 0.7), uNight), bf) * (1.0 - uRain);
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

/* ============================ post-processing ============================ */
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.38, 0.6, 0.9); bloomPass.enabled = Q.bloom; composer.addPass(bloomPass);
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(innerWidth, innerHeight) }, uFaint: { value: 0 }, uCold: { value: 0 }, uFlash: { value: 0 } },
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
composer.addPass(grade);
composer.addPass(new OutputPass());

/* ============================ time of day & weather ============================ */
const KEYS = [
  { e: -1.0, top: 0x070b1e, hor: 0x1b2647, sun: 0x8aa0d0, si: 0.6, sky: 0x34467a, gnd: 0x161b28, hi: 1.3, cl: 0x4c5678, cs: 0x232a44 },
  { e: -0.18, top: 0x070b1e, hor: 0x1b2647, sun: 0x8aa0d0, si: 0.6, sky: 0x34467a, gnd: 0x161b28, hi: 1.3, cl: 0x4c5678, cs: 0x232a44 },
  { e: -0.02, top: 0x2c3a70, hor: 0xc9826c, sun: 0xff8a50, si: 0.0, sky: 0x6a6496, gnd: 0x3a3038, hi: 1.2, cl: 0xe89a84, cs: 0x5a5a88 },
  { e: 0.08, top: 0x4a6cb0, hor: 0xf5b47a, sun: 0xffa262, si: 2.0, sky: 0x9a9cc8, gnd: 0x5a4a3a, hi: 1.35, cl: 0xffd2a4, cs: 0x8a88b8 },
  { e: 0.3, top: 0x5a8ed4, hor: 0xf3dcb4, sun: 0xffdaa8, si: 3.0, sky: 0xb0c8ea, gnd: 0x6a6440, hi: 1.5, cl: 0xfff3e0, cs: 0x9ca6cc },
  { e: 0.65, top: 0x4b88d6, hor: 0xcfe4f0, sun: 0xfff4e2, si: 3.2, sky: 0xbcd6f2, gnd: 0x6b6a45, hi: 1.6, cl: 0xffffff, cs: 0xa8b4d4 },
  { e: 1.0, top: 0x4b88d6, hor: 0xcfe4f0, sun: 0xfff4e2, si: 3.2, sky: 0xbcd6f2, gnd: 0x6b6a45, hi: 1.6, cl: 0xffffff, cs: 0xa8b4d4 },
];
const WEATHER = {
  clear: { cover: 0.15, rain: 0, wind: 0.6, fog: 1.0, mist: 0 },
  cloudy: { cover: 0.65, rain: 0, wind: 0.95, fog: 0.5, mist: 0 },
  rain: { cover: 0.95, rain: 0.65, wind: 1.1, fog: 0.13, mist: 0.15 },
  storm: { cover: 1.0, rain: 1.0, wind: 2.1, fog: 0.08, mist: 0 },
  mist: { cover: 0.45, rain: 0, wind: 0.25, fog: 0.3, mist: 0.88 },     // mist lies in the valley; the ridges rise out of it
};
const WEATHER_MSG = {
  clear: 'The clouds part. The valley opens up around you.',
  cloudy: 'Clouds drift in over the ridge, and the wind freshens.',
  rain: 'The first drops of rain. It will be cold out in the open.',
  snow: 'Snow begins to fall, soft and silent. It will be cold out in the open.',
  blizzard: 'The wind rises and the snow thickens. Find shelter.',
  storm: 'The wind is rising hard. A storm is coming — find shelter.',
  mist: 'A soft mist has settled over the valley.',
};
// A gentle script for the first two days, then the weather finds its own way.
const SCRIPT = [[0, 'clear'], [10.5 * 60, 'cloudy'], [13 * 60, 'rain'], [15.3 * 60, 'cloudy'], [17 * 60, 'clear'], [1440 + 4.5 * 60, 'mist'], [1440 + 9 * 60, 'clear'], [1440 + 14 * 60, 'cloudy'], [1440 + 16 * 60, 'storm'], [1440 + 18.5 * 60, 'rain'], [1440 + 20 * 60, 'cloudy']];
const SCRIPT_END = 1440 * 2;
function weatherAt(min) {
  if (params.get('weather')) return params.get('weather');
  if (min < SCRIPT_END) { let w = 'clear'; for (const [t, n] of SCRIPT) if (min >= t) w = n; return w; }
  const period = Math.floor((min - SCRIPT_END) / 240), r = hash1(period), hour = (min % 1440) / 60;
  if (hour > 4 && hour < 9 && hash1(period + 0.5) < 0.3) return 'mist';
  return r < 0.4 ? 'clear' : r < 0.7 ? 'cloudy' : r < 0.88 ? 'rain' : 'storm';
}
const W = { ...WEATHER.clear }; let wName = 'clear', wetness = 0;
const cA = new THREE.Color(), cB = new THREE.Color();
const env = { top: new THREE.Color(), hor: new THREE.Color(), sun: new THREE.Color(), sky: new THREE.Color(), gnd: new THREE.Color(), cl: new THREE.Color(), cs: new THREE.Color(), si: 0, hi: 0 };
const sunDir = new THREE.Vector3(), lightDir = new THREE.Vector3();
let flash = 0, nextFlash = 5, sunElev = 0, nightF = 0;
function updateWeather(dtGame, dtReal, snap = false) {
  const n = weatherAt(state.gameMin);
  if (n !== wName) { wName = n; if (!snap) toast(WEATHER_MSG[snowF > 0.5 ? { rain: 'snow', storm: 'blizzard' }[n] || n : n]); }
  const k = snap ? 1 : 1 - Math.exp(-dtGame / 35);
  for (const f of ['cover', 'rain', 'wind', 'fog', 'mist']) W[f] += (WEATHER[n][f] - W[f]) * k;
  // the ground gets wet in rain (about half an hour) and dries afterwards (an hour or two, faster in sun and wind)
  if (snap) wetness = params.has('wet') ? +params.get('wet') : W.rain > 0.2 ? 0.9 : 0;
  else wetness = clamp(wetness + dtGame / 60 * (W.rain * (1 - snowF) > 0.15 ? 2.5 * W.rain * (1 - snowF) : -(0.45 + 0.6 * (1 - W.cover) * Math.max(0, sunElev) + 0.25 * W.wind)), 0, 1);
  if (W.rain > 0.8 && W.wind > 1.6) { nextFlash -= dtReal; if (nextFlash < 0) { flash = 1; nextFlash = 8 + Math.random() * 14; setTimeout(thunder, 900 + Math.random() * 2200); } }
  flash = Math.max(0, flash - dtReal * 3.5);
}
function updateSky() {
  const tod = (state.gameMin % 1440) / 1440, ang = (tod - 0.25) * Math.PI * 2;
  sunDir.set(Math.cos(ang), Math.sin(ang), 0.35).normalize();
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
  waterU.uLight.value.copy(env.sky).multiplyScalar(env.hi / Math.PI * 0.75).add(cA.copy(env.sun).multiplyScalar(env.si / Math.PI * 0.55));
  waterU.uSkyRef.value.copy(env.hor).lerp(env.top, 0.4);
  cloudU.uLit.value.copy(env.cl); cloudU.uShade.value.copy(env.cs); cloudU.uHaze.value.copy(env.hor);
  rangeU.uHaze.value.copy(env.hor);
  rangeU.uVis.value = smooth(0.1, 0.6, W.fog);
  rainU.uRainCol.value.copy(env.hor).lerp(cA.setRGB(0.8, 0.85, 0.9), 0.4);
  starMat.opacity = smooth(0.3, 1, nightF) * (1 - W.cover * 0.9);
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
  const wx = { clear: 'clear skies', cloudy: 'clouded', rain: snowF > 0.5 ? 'snow' : 'rain', storm: snowF > 0.5 ? 'blizzard' : 'storm', mist: 'mist' }[wName];
  return `Day ${Math.floor(state.gameMin / 1440) + 1} · ${name} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} · ${wx}`;
}
