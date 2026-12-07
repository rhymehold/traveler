import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const params = new URLSearchParams(location.search);
const PREVIEW = params.has('preview'), DEBUG = params.has('debug'), TEST = params.has('test');
// ?test makes runs repeatable for the regression tests: seeded Math.random and a fixed frame time (see 90_start.js)
if (TEST) { let s = 98765; Math.random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }
await new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));

/* ============================ noise & helpers ============================ */
let seed = 1;   // set from the world in 14_world.js, before the first rand() call
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const perm = new Uint8Array(512);
const GX = [1, -1, 1, -1, 1, -1, 0, 0], GZ = [1, 1, -1, -1, 0, 0, 1, -1];
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
function noise(x, y) {
  const fx = Math.floor(x), fy = Math.floor(y), X = fx & 255, Y = fy & 255; x -= fx; y -= fy;
  const u = fade(x), v = fade(y), a = perm[X] + Y, b = perm[X + 1] + Y;
  const g = (h, dx, dy) => { h &= 7; return GX[h] * dx + GZ[h] * dy; };
  return lerp(lerp(g(perm[a], x, y), g(perm[b], x - 1, y), u), lerp(g(perm[a + 1], x, y - 1), g(perm[b + 1], x - 1, y - 1), u), v);
}
function fbm(x, y, oct = 5) { let s = 0, a = 1, f = 1, n = 0; for (let i = 0; i < oct; i++) { s += a * noise(x * f + i * 17.3, y * f - i * 9.1); n += a; a *= 0.5; f *= 2.03; } return s / n; }
const hash1 = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/* ============================ worlds ============================ */
// Each journey's world registers itself here (12_world_*.js); 14_world.js picks one and generates it.
const WORLDS = {};
