
/* ============================ quality ============================ */
const TOUCH = matchMedia('(pointer: coarse)').matches || params.has('touch');
const QUALITY = params.get('q') || (() => { try { return localStorage.getItem('traveler.quality'); } catch { return null; } })() || (TOUCH ? 'low' : 'high');
const QS = ({
  low: { pr: 0.85, shadow: 1024, grass: 3, bloom: false, near: 170, fps: 30, paint: 2048, strokes: 0.45, soft: false },
  medium: { pr: 1.0, shadow: 1536, grass: 2, bloom: true, near: 210, fps: 60, paint: 4096, strokes: 0.8, soft: true },
  high: { pr: 1.5, shadow: 2048, grass: 1, bloom: true, near: 240, fps: 60, paint: 4096, strokes: 1, soft: true },
})[QUALITY] || null;
const Q = QS || { pr: 1.5, shadow: 2048, grass: 1, bloom: true, near: 240, fps: 60, paint: 4096, strokes: 1, soft: true };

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
const GLSL = /* glsl */`
uniform sampler2D uHeight;
const vec2 WO = vec2(${X0.toFixed(1)}, ${Z0.toFixed(1)}); const float WC = ${CELL.toFixed(3)}; const vec2 WN = vec2(${NX.toFixed(1)}, ${NZ.toFixed(1)});
float hAt(vec2 p) {
  vec2 f = clamp((p - WO) / WC, vec2(0.0), WN - 1.001);
  ivec2 i = ivec2(floor(f)); vec2 t = fract(f);
  float a = texelFetch(uHeight, i, 0).r, b = texelFetch(uHeight, i + ivec2(1, 0), 0).r;
  float c = texelFetch(uHeight, i + ivec2(0, 1), 0).r, d = texelFetch(uHeight, i + ivec2(1, 1), 0).r;
  return mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
}
vec2 uvAt(vec2 p) { return ((p - WO) / WC + 0.5) / WN; }
${NOISE_GLSL}
float ramp(float x) { return 0.32 + 0.68 * smoothstep(0.47, 0.60, x); }
${GUST_GLSL}
${CLOUD_GLSL}
`;
const withFog = u => ({ ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uMist: U.uMist, uMistCol: U.uMistCol, ...u });

/* ============================ atmosphere: mist in the fog, cloud shadows & wetness on every painted surface ============================ */
// Valley mist pools in the low ground: every fogged shader gets it through three's fog chunks.
// The valley floor rises from ~14 m in the south to ~52 m in the north (same rise as baseHeight).
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth; varying vec3 vFogWorld;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogDepth = - mvPosition.z;\nvFogWorld = transpose(mat3(viewMatrix)) * (mvPosition.xyz - viewMatrix[3].xyz);\n#endif';
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\nuniform vec3 fogColor; uniform float fogNear; uniform float fogFar; uniform float uMist; uniform vec3 uMistCol;\nvarying float vFogDepth; varying vec3 vFogWorld;\n#endif';
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
  float floorY = 14.0 + clamp((400.0 - vFogWorld.z) / 1700.0, 0.0, 1.0) * 38.0;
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

/* ============================ sky, stars, far ranges ============================ */
const skyU = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() },
  uSunPos: { value: new THREE.Vector3() }, uMoonPos: { value: new THREE.Vector3() }, uNight: U.uNight, uCover: { value: 0 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(5200, 48, 24));   // its painted material is set in 65_paintsky.js
sky.renderOrder = -2; sky.frustumCulled = false; scene.add(sky);
const starGeo = new THREE.BufferGeometry();
{ const p = []; for (let i = 0; i < 1800; i++) { const v = new THREE.Vector3(rand() - .5, rand() * .9 + .03, rand() - .5).normalize().multiplyScalar(5000); p.push(v.x, v.y, v.z); } starGeo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); }
const starMat = new THREE.PointsMaterial({ color: 0xfff8e8, size: 1.6, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false });
const stars = new THREE.Points(starGeo, starMat); stars.renderOrder = -1; scene.add(stars);

const rangeU = { uHaze: { value: new THREE.Color() }, uVis: { value: 1 } };
// (the distant painted ranges live in 65_paintsky.js)

/* ============================ lights ============================ */
const hemi = new THREE.HemisphereLight(0xffffff, 0x666644, 1.5); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.castShadow = true; sun.shadow.mapSize.set(Q.shadow, Q.shadow);
Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, near: 1, far: 600 });
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06;
scene.add(sun, sun.target);

/* ============================ terrain (tiles share the baked textures) ============================ */
{
  const TILE = 80, mat = new THREE.MeshToonMaterial({ map: colorTex, gradientMap: gradTex });
  mat.onBeforeCompile = sh => {   // puddles: on bare ground (paths, yards; grass tallness is in the map's alpha) reflect the sky after rain
    patchToon(sh); sh.uniforms.uSkyRef = waterU.uSkyRef; sh.uniforms.uRain = U.uRain;
    sh.vertexShader = 'varying float vUpN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vUpN = normal.y;');   // the terrain mesh is in world space
    sh.fragmentShader = 'uniform vec3 uSkyRef; uniform float uRain;\nvarying float vUpN;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\n  float bareG = 1.0 - smoothstep(0.06, 0.3, diffuseColor.a); diffuseColor.a = 1.0;')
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
  outgoingLight = mix(outgoingLight, refl, puddle * 0.92);`);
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
        float tall = gc.a;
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
