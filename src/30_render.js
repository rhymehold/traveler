
/* ============================ quality ============================ */
const TOUCH = matchMedia('(pointer: coarse)').matches || params.has('touch');
const QUALITY = params.get('q') || (() => { try { return localStorage.getItem('traveler.quality'); } catch { return null; } })() || (TOUCH ? 'low' : 'high');
const QS = ({
  low: { pr: 0.85, shadow: 1024, grass: 3, bloom: false, near: 170, fps: 30, paint: 2048, strokes: 0.45, soft: false, shimmerPass: false, sandShadow: false },
  medium: { pr: 1.0, shadow: 1536, grass: 2, bloom: true, near: 210, fps: 60, paint: 4096, strokes: 0.8, soft: true, shimmerPass: false },
  high: { pr: 1.5, shadow: 2048, grass: 1, bloom: true, near: 240, fps: 60, paint: 4096, strokes: 1, soft: true, shimmerPass: true },
})[QUALITY] || null;
const Q = QS || { pr: 1.5, shadow: 2048, grass: 1, bloom: true, near: 240, fps: 60, paint: 4096, strokes: 1, soft: true, shimmerPass: true };

/* ============================ renderer & shared uniforms ============================ */
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, Q.pr));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = Q.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfe4f0, 120, 4500);
const camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.1, 6500);

const WIND = new THREE.Vector2(1, -0.45).normalize();
const U = {
  uTime: { value: 0 }, uHeight: { value: heightTex }, uColor: { value: colorTex }, uNormal: { value: normalTex },
  uPlayer: { value: new THREE.Vector3() }, uWind: { value: WIND.clone() }, uWindStr: { value: 0.6 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSun: { value: new THREE.Color() }, uAmbient: { value: new THREE.Color() }, uNight: { value: 0 }, uRain: { value: 0 },
  // atmosphere: gust wave phases (integrated in the main loop), cloud shadows, wetness after rain, valley mist
  uGust: { value: new THREE.Vector2() }, uCloudShadow: { value: 0 }, uCloudThr: { value: 0.8 }, uWet: { value: 0 },
  uMist: { value: 0 }, uMistCol: { value: new THREE.Color() },
};
// Gusts: rolling waves of wind moving downwind. Shared by the grass, the trees and (in JS, gustAt) the wind sound,
// so a gust you see coming is one you hear. Phases are integrated over time so changing wind strength never jumps.
const GUST_GLSL = /* glsl */`
float gustField(vec2 p, vec2 phase, vec2 wind) {
  vec2 wd = normalize(wind); float a = dot(p, wd), b = dot(p, vec2(-wd.y, wd.x));
  float g = 0.5 + 0.3 * sin(a * 0.045 - phase.x + sin(b * 0.021) * 1.7) + 0.2 * sin(a * 0.083 + b * 0.031 - phase.y);
  return smoothstep(0.45, 0.95, g);
}
`;
function gustAt(x, z) {
  const a = x * WIND.x + z * WIND.y, b = -x * WIND.y + z * WIND.x, ph = U.uGust.value;
  return smooth(0.45, 0.95, 0.5 + 0.3 * Math.sin(a * 0.045 - ph.x + Math.sin(b * 0.021) * 1.7) + 0.2 * Math.sin(a * 0.083 + b * 0.031 - ph.y));
}
// Cloud shadows: large soft patches drifting with the wind (about the speed of the 3D clouds).
const CLOUD_GLSL = /* glsl */`
uniform float uCloudShadow, uCloudThr;
float cloudLight(vec2 p, float t, vec2 wind) {
  vec2 q = p * 0.0035 - normalize(wind) * t * 0.012;
  float n = vnoise(q) * 0.62 + vnoise(q * 2.3 + 7.0) * 0.38;
  return 1.0 - smoothstep(uCloudThr, uCloudThr + 0.14, n) * uCloudShadow;
}
`;
// value noise shared by every shader: hash → vnoise → vfbm (5 octaves)
const NOISE_GLSL = /* glsl */`
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float vfbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.3, 9.1); a *= 0.5; } return s; }
`;
// endless worlds: outside the grid the ground blends into the world's outerHeight (same as groundAt in 14_world.js)
const ENDLESS_GLSL = ENDLESS && `
${ENDLESS.glsl}
float edgeOut(vec2 p) { vec2 d = max(WO - p, p - WO - (WN - 1.0) * WC); return max(d.x, d.y); }
float hAt(vec2 p) { float e = edgeOut(p), g = gridH(p); return e <= 0.0 ? g : mix(g, outerHeight(p), smoothstep(0.0, ${EDGE_BAND.toFixed(3)}, e)); }`;
const GLSL = /* glsl */`
uniform sampler2D uHeight;
const vec2 WO = vec2(${X0.toFixed(1)}, ${Z0.toFixed(1)}); const float WC = ${CELL.toFixed(3)}; const vec2 WN = vec2(${NX.toFixed(1)}, ${NZ.toFixed(1)});
float ${ENDLESS ? 'gridH' : 'hAt'}(vec2 p) {
  vec2 f = clamp((p - WO) / WC, vec2(0.0), WN - 1.001);
  ivec2 i = ivec2(floor(f)); vec2 t = fract(f);
  float a = texelFetch(uHeight, i, 0).r, b = texelFetch(uHeight, i + ivec2(1, 0), 0).r;
  float c = texelFetch(uHeight, i + ivec2(0, 1), 0).r, d = texelFetch(uHeight, i + ivec2(1, 1), 0).r;
  return mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
}
vec2 uvAt(vec2 p) { return ((p - WO) / WC + 0.5) / WN; }
${NOISE_GLSL}
float ramp(float x) { return 0.32 + 0.68 * smoothstep(0.47, 0.60, x); }${ENDLESS ? ENDLESS_GLSL : ''}
${GUST_GLSL}
${CLOUD_GLSL}
`;
const withFog = u => ({ ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uMist: U.uMist, uMistCol: U.uMistCol, ...u });

/* ============================ atmosphere: mist in the fog, cloud shadows & wetness on every painted surface ============================ */
// Valley mist pools in the low ground: every fogged shader gets it through three's fog chunks.
// Where it pools is set by the world (WORLD.mistFloor).
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth; varying vec3 vFogWorld;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogDepth = - mvPosition.z;\nvFogWorld = transpose(mat3(viewMatrix)) * (mvPosition.xyz - viewMatrix[3].xyz);\n#endif';
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\nuniform vec3 fogColor; uniform float fogNear; uniform float fogFar; uniform float uMist; uniform vec3 uMistCol;\nvarying float vFogDepth; varying vec3 vFogWorld;\n#endif';
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
  float floorY = ${WORLD.mistFloor};
  float mist = uMist * (1.0 - smoothstep(2.0, 26.0, vFogWorld.y - floorY)) * (1.0 - exp(-vFogDepth / 55.0));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uMistCol, clamp(mist, 0.0, 0.93));
#endif`;
// Every MeshToonMaterial (terrain, trees, rocks, buildings…) is patched for cloud shadows and wetness.
function patchToon(sh) {
  for (const k of ['uTime', 'uWind', 'uGust', 'uCloudShadow', 'uCloudThr', 'uWet', 'uMist', 'uMistCol']) sh.uniforms[k] = U[k];
  sh.vertexShader = 'varying vec2 vCloudW;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    vec4 cloudW = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      cloudW = instanceMatrix * cloudW;
    #endif
    vCloudW = (modelMatrix * cloudW).xz;`);
  sh.fragmentShader = 'uniform float uTime, uWet; uniform vec2 uWind;\nvarying vec2 vCloudW;\n' + NOISE_GLSL + CLOUD_GLSL + sh.fragmentShader
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.directDiffuse *= cloudLight(vCloudW, uTime, uWind);')
    .replace('#include <opaque_fragment>', 'outgoingLight *= mix(1.0, 0.8, uWet);\n#include <opaque_fragment>');
}
THREE.MeshToonMaterial.prototype.onBeforeCompile = patchToon;

/* ============================ sky, far ranges ============================ */
const skyU = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() },
  uSunPos: { value: new THREE.Vector3() }, uMoonPos: { value: new THREE.Vector3() }, uNight: U.uNight, uCover: { value: 0 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(5200, 48, 24));   // its painted material is set in 65_paintsky.js
sky.renderOrder = -2; sky.frustumCulled = false; scene.add(sky);
// Stars are painted into the sky dome (65_paintsky.js). They used to be 1800 points made from the world's rand() sequence;
// those numbers are still drawn so everything generated after this point stays the same.
for (let i = 0; i < 1800 * 3; i++) rand();

const rangeU = { uHaze: { value: new THREE.Color() }, uVis: { value: 1 } };
// (the distant painted ranges live in 65_paintsky.js)

/* ============================ lights ============================ */
const hemi = new THREE.HemisphereLight(0xffffff, 0x666644, 1.5); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.castShadow = true; sun.shadow.mapSize.set(Q.shadow, Q.shadow);
Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, near: 1, far: 600 });
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06;
scene.add(sun, sun.target);

// Close-up ground detail, painted in world space from the baked material weights (R rock · G snow · B path · A yard).
// Broad shapes (rock plates, drifts, damp patches) stay at any distance; fine grain, pebbles and glints fade out by ~60 m.
const GROUND_GLSL = /* glsl */`
vec2 vRel;                                // offset from the nearest cell point (set by vor)
vec3 vor(vec2 p) {                        // nearest and second-nearest cell distance, and the nearest cell's id
  vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), o = vec2(hash(i + g), hash(i + g + 19.7)), r = f - g - o;
    float d = length(r);
    if (d < d1) { d2 = d1; d1 = d; id = hash(i + g + 7.3); vRel = r; } else if (d < d2) d2 = d;
  }
  return vec3(d1, d2, id);
}
float gSparkle = 0.0;
vec3 groundDetail(vec3 col, vec4 m, vec3 wp, vec3 wn, vec3 viewDir, float fade) {
  vec2 p = wp.xz;
  // trodden earth (paths, yards): dusty and damp patches, grain, pebbles with a little shadow
  float earth = max(m.b, m.a) * (1.0 - m.g);
  if (earth > 0.02) {
    float pn = vnoise(p * 0.33 + 5.0);
    vec3 e = col * (1.0 + step(0.64, pn) * 0.09 - step(pn, 0.34) * 0.1);
    float mn = vnoise(p * 1.3 + 2.0) * 0.7 + vnoise(p * 4.0) * 0.3;                   // crisp mid-size scuffs
    e *= 1.0 + (step(0.62, mn) * 0.07 - step(mn, 0.36) * 0.06) * (0.4 + 0.6 * fade);
    e *= 1.0 + (vnoise(p * 9.0) - 0.5) * 0.16 * fade;
    vec2 gp = mat2(0.8, -0.6, 0.6, 0.8) * p * 16.0;                                // grit (rotated so no grid shows)
    float gh = vnoise(gp) * 0.6 + vnoise(gp * 2.3 + 1.0) * 0.4;
    e *= 1.0 + (smoothstep(0.7, 0.74, gh) * 0.14 - smoothstep(0.3, 0.26, gh) * 0.12) * fade;
    if (fade > 0.0) {                     // pebbles: irregular, lit on the sun side, casting a small shadow away from it
      vec2 pq = p * 3.0 + (vec2(vnoise(p * 7.0), vnoise(p * 7.0 + 4.0)) - 0.5) * 0.35;
      vec3 v = vor(pq);
      vec2 rel = vRel, sd = normalize(uSunDir.xz + vec2(1e-4)) * (0.35 + 0.65 * (1.0 - clamp(uSunDir.y, 0.0, 1.0)));
      float r = 0.06 + 0.12 * fract(v.z * 7.0) * fract(v.z * 7.0), has = step(0.4, v.z) * fade;
      rel *= vec2(1.0, 0.75 + 0.5 * fract(v.z * 3.0));
      float peb = smoothstep(r, r - 0.025, length(rel)) * has;
      float shade = smoothstep(r, r - 0.02, length(rel + sd * 0.05)) * has * (1.0 - peb);
      e *= 1.0 - shade * 0.45;
      float lit = clamp(dot(rel / r, sd) * 0.5 + 0.5, 0.0, 1.0);
      vec3 stone = col * vec3(0.97, 1.0, 1.05) * (0.92 + 0.25 * fract(v.z * 13.0)) * (0.88 + 0.28 * lit);
      e = mix(e, stone, peb * 0.9);
    }
    // yards: worn tufts of grass between the trodden earth
    vec3 t = vor(p * 0.8 + 3.0);
    float tuft = smoothstep(0.42, 0.3, t.x + vnoise(p * 4.0) * 0.12) * step(0.62, t.z) * m.a * (1.0 - m.b);
    e = mix(e, col * vec3(0.72, 0.95, 0.6), tuft * 0.8);
    col = mix(col, e, earth);
  }
  // rock: chiselled plates with dark seams, faint strata and lichen; steep faces are painted on the face, not from above
  if (m.r > 0.02) {
    bool flat_ = abs(wn.y) > 0.8;
    vec2 q = flat_ ? p : vec2(abs(wn.x) > abs(wn.z) ? wp.z : wp.x, wp.y);
    vec3 v = vor(flat_ ? q * 0.16 : q * vec2(0.07, 0.24) + vec2(0.0, vnoise(q * 0.08) * 1.5));   // faces split into long, layered slabs
    float e = v.y - v.x, fw = fwidth(e);
    float seam = (1.0 - smoothstep(0.018, 0.018 + fw * 1.5, e)) * (1.0 - smoothstep(0.08, 0.2, fw));
    seam *= smoothstep(0.42, 0.58, vnoise(q * 0.3 + 7.0));                                     // seams come and go
    float strata = step(0.55, fract(wp.y * 0.3 + vnoise(p * 0.04) * 2.5)) * 0.07;
    float facet = 0.84 + 0.3 * v.z + dot(normalize(vRel + 1e-4), normalize(uSunDir.xz + 1e-4)) * 0.06;   // plates catch the light differently
    vec3 rc = col * (facet - strata) * (1.0 - seam * 0.3);
    rc *= 1.0 + (vnoise(q * 3.0) - 0.5) * 0.16 * fade;
    float lichen = smoothstep(0.8, 0.83, vnoise(q * 3.5 + v.z * 9.0)) * step(0.55, vnoise(q * 0.4 + 2.0)) * smoothstep(0.3, 0.7, wn.y) * fade;
    rc = mix(rc, rc * vec3(1.08, 1.06, 0.7), lichen * 0.6);
    col = mix(col, rc, m.r);
  }
  // snow: wind ripples across the wind, broad drifts, and the odd glint of sun
  col = mix(col, col * (0.93 + 0.09 * vnoise(p * 3.0)), m.g * m.b);   // trodden snow on the path: packed and uneven
  float sn = m.g * (1.0 - m.b);
  if (sn > 0.02) {
    vec2 wd = normalize(uWind + vec2(1e-4)), pp = vec2(dot(p, wd), dot(p, vec2(-wd.y, wd.x)));
    float ph = pp.x * 3.2 + vnoise(pp * vec2(0.4, 0.2)) * 9.0, fw = fwidth(ph);
    float rip = smoothstep(0.2, 0.75, sin(ph)) * (1.0 - smoothstep(0.6, 1.6, fw)) * smoothstep(0.25, 0.5, vnoise(p * 0.3 + 9.0));
    float ph2 = pp.x * 0.9 + vnoise(pp * vec2(0.12, 0.06)) * 6.0;
    rip = max(rip, smoothstep(0.5, 0.95, sin(ph2)) * 0.7);
    vec3 sc = col * (0.95 + 0.07 * step(0.5, vnoise(p * 0.1))) * (1.0 + (vnoise(p * 6.0) - 0.5) * 0.06 * fade);
    sc = mix(sc, sc * vec3(0.8, 0.87, 1.0), rip * 0.6);
    col = mix(col, sc, sn);
    vec2 gc = floor(p * 6.0); float g = hash(gc + floor(dot(viewDir, vec3(13.0, 7.0, 11.0))));
    gSparkle = step(0.994, g) * sn * fade;
  }
  return col;
}
`;

/* ============================ terrain (tiles share the baked textures) ============================ */
{
  const TILE = 80, mat = new THREE.MeshToonMaterial({ map: colorTex, gradientMap: gradTex });
  mat.onBeforeCompile = sh => {   // puddles: on bare ground (paths, yards; grass tallness is in the map's alpha) reflect the sky after rain
    patchToon(sh); sh.uniforms.uSkyRef = waterU.uSkyRef; sh.uniforms.uRain = U.uRain; sh.uniforms.uMatTex = { value: matTex }; sh.uniforms.uSunDir = U.uSunDir;
    sh.vertexShader = 'varying float vUpN; varying vec3 vWPos, vWN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vUpN = normal.y; vWPos = position; vWN = normal;');   // the terrain mesh is in world space
    sh.fragmentShader = 'uniform vec3 uSkyRef, uSunDir; uniform float uRain; uniform sampler2D uMatTex;\nvarying float vUpN; varying vec3 vWPos, vWN;\n' + sh.fragmentShader
      .replace('void main() {', GROUND_GLSL + 'void main() {')
      .replace('#include <map_fragment>', `#include <map_fragment>
  float bareG = 1.0 - smoothstep(0.06, 0.3, diffuseColor.a); diffuseColor.a = 1.0;
  diffuseColor.rgb = groundDetail(diffuseColor.rgb, texture2D(uMatTex, vMapUv), vWPos, normalize(vWN), normalize(vWPos - cameraPosition), 1.0 - smoothstep(22.0, 60.0, length(vViewPosition)));`)
      .replace('outgoingLight *= mix(1.0, 0.8, uWet);', `outgoingLight *= mix(1.0, 0.8, uWet);
  // puddles: rounded pools on flat bare ground, with a dark soaked rim, a view-dependent surface and rain rings
  float pn = vnoise(vCloudW * 0.42) * 0.75 + vnoise(vCloudW * 1.3 + 3.0) * 0.25;
  float area = bareG * smoothstep(0.97, 0.995, vUpN) * smoothstep(0.3, 0.85, uWet);
  float puddle = smoothstep(0.69, 0.71, pn) * area;
  float rim = (smoothstep(0.63, 0.69, pn) - smoothstep(0.69, 0.71, pn)) * area;
  outgoingLight *= 1.0 - rim * 0.4;
  float fres = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);   // looking down: dark water; along the ground: the sky
  vec3 refl = mix(outgoingLight * 0.32, uSkyRef * 1.05, 0.2 + 0.8 * fres);
  vec2 rc = vCloudW * 2.6, cid = floor(rc), cf = fract(rc) - 0.5, co = vec2(hash(cid + 1.7), hash(cid + 3.1)) - 0.5;
  float rph = fract(uTime * 0.8 + hash(cid)), rd = length(cf - co * 0.5);
  refl += uSkyRef * 0.5 * uRain * (1.0 - rph) * smoothstep(0.07, 0.0, abs(rd - rph * 0.4));
  outgoingLight = mix(outgoingLight, refl, puddle * 0.92);
  outgoingLight += gSparkle * (1.0 - uWet) * uSkyRef * 1.6;`);
  };
  for (let tz = 0; tz < NZ - 1; tz += TILE) for (let tx = 0; tx < NX - 1; tx += TILE) {
    const w = Math.min(TILE, NX - 1 - tx), hg = Math.min(TILE, NZ - 1 - tz), vc = (w + 1) * (hg + 1);
    const pos = new Float32Array(vc * 3), nor = new Float32Array(vc * 3), uv = new Float32Array(vc * 2), idx = [];
    for (let j = 0; j <= hg; j++) for (let i = 0; i <= w; i++) {
      const ix = tx + i, iz = tz + j, k = iz * NX + ix, v = j * (w + 1) + i;
      pos.set([X0 + ix * CELL, H[k], Z0 + iz * CELL], v * 3); nor.set([NRM[k * 3], NRM[k * 3 + 1], NRM[k * 3 + 2]], v * 3);
      uv.set([(ix + 0.5) / NX, (iz + 0.5) / NZ], v * 2);
    }
    for (let j = 0; j < hg; j++) for (let i = 0; i < w; i++) { const a = j * (w + 1) + i, b = a + 1, c = a + w + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = true; scene.add(m);
  }
}

/* ============================ grass ============================ */
const GRASS_R = 34, grassLevels = [160000, 110000, 55000, 30000, 0], grassNames = ['lush', 'full', 'light', 'sparse', 'off']; let grassLevel = +(params.get('grass') ?? Q.grass);
const grass = (() => {
  const base = [], idx = [], SEGS = 4, MAX = grassLevels[0];
  for (let k = 0; k < SEGS; k++) { const t = k / SEGS, w = Math.pow(1 - t, 0.75) * 0.5; base.push(-w, t, 0, w, t, 0); }
  base.push(0, 1, 0);
  for (let k = 0; k < SEGS - 1; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  idx.push((SEGS - 1) * 2, (SEGS - 1) * 2 + 1, SEGS * 2);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(base, 3)); g.setIndex(idx);
  const off = new Float32Array(MAX * 3);
  for (let i = 0; i < MAX; i++) { off[i * 3] = (rand() * 2 - 1) * GRASS_R; off[i * 3 + 1] = (rand() * 2 - 1) * GRASS_R; off[i * 3 + 2] = rand(); }
  g.setAttribute('aOffset', new THREE.InstancedBufferAttribute(off, 3));
  g.instanceCount = grassLevels[grassLevel];
  const m = new THREE.ShaderMaterial({
    fog: true, side: THREE.DoubleSide, uniforms: withFog({ ...U, uRadius: { value: GRASS_R } }),
    vertexShader: GLSL + /* glsl */`
      #include <fog_pars_vertex>
      uniform sampler2D uColor, uNormal; uniform float uTime, uRadius, uWindStr, uRain, uWet; uniform vec3 uPlayer, uSunDir, uSun, uAmbient; uniform vec2 uWind, uGust;
      attribute vec3 aOffset; varying vec3 vColor;
      void main() {
        vec2 world = uPlayer.xz + mod(aOffset.xy - uPlayer.xz + uRadius, 2.0 * uRadius) - uRadius;
        float r = aOffset.z;
        vec4 gc = texture(uColor, uvAt(world));
        float dist = length(world - uPlayer.xz);
        float fadeOut = 1.0 - smoothstep(uRadius * 0.55, uRadius * 0.97, dist);
        float tall = gc.a${ENDLESS ? ' * step(edgeOut(world), 0.0)' : ''};
        float h = (0.3 + 0.85 * tall) * (0.65 + 0.7 * r) * fadeOut * step(0.12, tall);
        float t = position.y;
        float ang = r * 6.2831 * 7.0; vec2 side = vec2(cos(ang), sin(ang));
        float w = 0.12 * (0.8 + 0.5 * fract(r * 13.7));
        float ground = hAt(world);
        vec3 p = vec3(world.x + side.x * position.x * w, ground - 0.1 + t * h, world.y + side.y * position.x * w);
        vec2 wd = normalize(uWind);
        float gust = gustField(world, uGust, uWind) * (0.75 + 0.25 * vnoise(world * 0.05));
        float flutter = sin(uTime * (2.5 + 2.0 * uWindStr) + r * 40.0 + world.x * 0.6) * 0.5;
        vec2 bend = wd * (0.12 + 0.75 * gust) * uWindStr + vec2(-wd.y, wd.x) * flutter * 0.14 * uWindStr;
        bend = bend / max(1.0, length(bend) / 1.4);
        float bt = t * t;
        p.xz += bend * bt * h; p.y -= dot(bend, bend) * bt * h * 0.32;
        vec2 dp = world - uPlayer.xz; float dl = length(dp);
        float push = (1.0 - smoothstep(0.3, 1.4, dl)) * step(uPlayer.y - ground, 2.2);
        p.xz += dp / max(dl, 0.001) * push * t * h * 0.9; p.y -= push * t * h * 0.45;
        vec3 base = gc.rgb * mix(1.0, 0.8, uWet);
        vec3 col = mix(base * 0.62, base * 1.2 + vec3(0.02, 0.025, 0.0), t);
        col += vec3(0.09, 0.10, 0.05) * gust * t * min(uWindStr, 1.2);
        col *= 0.9 + 0.2 * fract(r * 31.1);
        float fl = fract(r * 91.7);
        if (fl > 0.972 && t > 0.99 && tall < 0.9) { float k = fract(r * 517.3);
          col = k < 0.35 ? vec3(0.95, 0.9, 0.78) : k < 0.6 ? vec3(0.93, 0.74, 0.3) : k < 0.8 ? vec3(0.9, 0.55, 0.58) : vec3(0.66, 0.58, 0.9); }
        vec3 n = texture(uNormal, uvAt(world)).xyz * 2.0 - 1.0;
        float lit = ramp(dot(normalize(n), uSunDir) * 0.5 + 0.5);
        vec3 V = normalize(p - cameraPosition);
        float trans = pow(max(dot(V, uSunDir), 0.0), 5.0) * t * lit;
        float cl = cloudLight(world, uTime, uWind);
        vColor = col * (uAmbient + uSun * lit * cl) + base * uSun * trans * 0.9 * cl;
        vec4 mvPosition = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <fog_pars_fragment>
      varying vec3 vColor;
      void main() { gl_FragColor = vec4(vColor, 1.0);
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; scene.add(mesh);
  return g;
})();
