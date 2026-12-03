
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
};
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
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float ramp(float x) { return 0.32 + 0.68 * smoothstep(0.47, 0.60, x); }
`;
const withFog = u => ({ ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...u });

/* ============================ sky, stars, far ranges ============================ */
const skyU = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() },
  uSunPos: { value: new THREE.Vector3() }, uMoonPos: { value: new THREE.Vector3() }, uNight: U.uNight, uCover: { value: 0 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(5200, 48, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, uniforms: skyU,
  vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform vec3 uTop, uHor, uSunCol, uSunPos, uMoonPos; uniform float uNight, uCover; varying vec3 vP;
    void main() {
      vec3 d = normalize(vP); float h = d.y;
      vec3 c = mix(uHor, uTop, smoothstep(-0.02, 0.55, h));
      c = mix(c, uHor * 0.92, smoothstep(0.0, -0.2, h));
      float s = max(dot(d, normalize(uSunPos)), 0.0), vis = (1.0 - uNight) * (1.0 - uCover * 0.85);
      c += uSunCol * (pow(s, 6.0) * 0.28 + pow(s, 48.0) * 0.4) * vis;
      c += uSunCol * smoothstep(0.9993, 0.9996, s) * 3.0 * (1.0 - uCover * 0.95);
      float m = max(dot(d, normalize(uMoonPos)), 0.0);
      c += vec3(0.85, 0.9, 1.0) * (smoothstep(0.9994, 0.9996, m) * 1.4 + pow(m, 30.0) * 0.08) * uNight * (1.0 - uCover * 0.9);
      gl_FragColor = vec4(c, 1.0);
    }`
}));
sky.renderOrder = -2; sky.frustumCulled = false; scene.add(sky);
const starGeo = new THREE.BufferGeometry();
{ const p = []; for (let i = 0; i < 1800; i++) { const v = new THREE.Vector3(rand() - .5, rand() * .9 + .03, rand() - .5).normalize().multiplyScalar(5000); p.push(v.x, v.y, v.z); } starGeo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); }
const starMat = new THREE.PointsMaterial({ color: 0xfff8e8, size: 1.6, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false });
const stars = new THREE.Points(starGeo, starMat); stars.renderOrder = -1; scene.add(stars);

const rangeU = { uHaze: { value: new THREE.Color() }, uTint: { value: new THREE.Color() }, uVis: { value: 1 } };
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
      uniform sampler2D uColor, uNormal; uniform float uTime, uRadius, uWindStr, uRain; uniform vec3 uPlayer, uSunDir, uSun, uAmbient; uniform vec2 uWind;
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
        float gust = vnoise(world * 0.03 - wd * uTime * (0.6 + 0.5 * uWindStr));
        gust = smoothstep(0.3, 0.95, gust) * (0.65 + 0.35 * sin(dot(world, wd) * 0.07 - uTime * (1.0 + uWindStr)));
        float flutter = sin(uTime * (2.5 + 2.0 * uWindStr) + r * 40.0 + world.x * 0.6) * 0.5;
        vec2 bend = wd * (0.12 + 0.75 * gust) * uWindStr + vec2(-wd.y, wd.x) * flutter * 0.14 * uWindStr;
        bend = bend / max(1.0, length(bend) / 1.4);
        float bt = t * t;
        p.xz += bend * bt * h; p.y -= dot(bend, bend) * bt * h * 0.32;
        vec2 dp = world - uPlayer.xz; float dl = length(dp);
        float push = (1.0 - smoothstep(0.3, 1.4, dl)) * step(uPlayer.y - ground, 2.2);
        p.xz += dp / max(dl, 0.001) * push * t * h * 0.9; p.y -= push * t * h * 0.45;
        vec3 base = gc.rgb * (1.0 - uRain * 0.18);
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
        vColor = col * (uAmbient + uSun * lit) + base * uSun * trans * 0.9;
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
