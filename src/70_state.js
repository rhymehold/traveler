
/* ============================ tuning ============================ */
// Every number that shapes how the journey feels, in one place. Needs run 0–100; rates are per game hour.
const TUNING_DEFAULT = {
  clock: { minutesPerSecond: 0.5, startHour: 7.5 },           // 1 real minute = 30 game minutes; a day lasts 48 real minutes
  walk: { speed: 1.9, stride: 3.0, eye: 1.65, jump: 4.2,      // metres per second
    uphillSlow: 0.9, minUphillFactor: 0.5, faintSlow: 0.45, wading: 0.55 },
  start: { food: 75, water: 85, warmth: 58, bread: 1 },
  hunger: { walking: 4.5, still: 3.0 }, thirst: { walking: 7.0, still: 4.5, hotSun: 0.3 }, strideCost: 1.35,
  // Warmth: 0 = the cold kills you, 100 = the heat does; comfort is the band in between. The body drifts toward a target:
  // night↔day air by sun height, minus chill (altitude, wading, cloud/rain/wind; by day the first `dayBuffer` of it is absorbed by the mild air),
  // plus `sunHeat` in clear midday sun when not in shade (shade cools a little more). Shelters and the fire pull you toward comfort.
  warmth: { comfort: [35, 65], night: 30, day: 60, dayBuffer: 22, altitude: 35, wading: 25, cloud: 10, rain: 32, wind: 14,
    sunHeat: 8, shadeCool: 2, shelter: 55, tentShield: 0.6, fire: 62, fireRain: 9, fireRainInTent: 4, fireWind: 4,
    warmUp: 22, coolDown: 12, heatUp: 6, heatThirst: 2 },
  faint: { seconds: 150, recover: 40 },                       // real seconds with an empty need before the journey ends
  food: { bread: 30, cookedBread: 42, cookWarmth: 6 },            // gathered food (berries, fruit) is set per world in WORLD.forage
  water: { sip: 25, sipGain: 28 },
  carry: { wood: 6, bread: 4 },
  rest: { napHours: 2, sleepAfterHour: 16, wakeHour: 6.5, needsFactor: 0.35, needsFloor: 8, warmthAfter: 58,
    campStormWarmth: 42, campStormFood: 6, campRainWarmth: 50 },
  camp: { wood: 3, setupMinutes: 30, fireHours: 14, fireRadius: 7, tentRadius: 5, restRadius: 8, askDistance: 22, packDistance: 45 },
};
// a world can override any of these (WORLD.tuning, same shape, only the numbers that differ)
const mergeDeep = (a, b) => { for (const k in b || {}) a[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? mergeDeep({ ...a[k] }, b[k]) : b[k]; return a; };
const TUNING = mergeDeep(structuredClone(TUNING_DEFAULT), WORLD.tuning);

/* ============================ game state ============================ */
const RATE = +(params.get('rate') ?? TUNING.clock.minutesPerSecond);   // game minutes per real second
const state = { gameMin: TUNING.clock.startHour * 60, needs: { food: TUNING.start.food, water: TUNING.start.water, warmth: TUNING.start.warmth },
  inv: { bread: TUNING.start.bread, ...Object.fromEntries(FORAGE.map(f => [f.id, 0])), wood: 0, skin: 100 },   // gathered food is keyed by its WORLD.forage id
  faint: 0, dist: 0, found: [], over: false, done: false, lastSite: WORLD.start, seen: {}, sleeping: false, started: false };
if (params.has('t')) state.gameMin = +params.get('t') * 60;
const EYE = TUNING.walk.eye, keys = {};
const player = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0.04, onGround: true, jumpQ: false, fly: false, speed: 0 };
function placeAtSite(id) {
  const s = siteById[id];
  // stand on the path just north of the site, facing onward
  let best = route[0], bd = 1e9; for (const p of route) { const d = dist2(p[0], p[1], s.x, s.z); if (d < bd && p[1] <= s.z) { bd = d; best = p; } }
  const i = route.indexOf(best), nxt = route[Math.min(route.length - 1, i + 3)];
  player.pos.set(best[0], groundAt(best[0], best[1]), best[1]);
  player.yaw = Math.atan2(-(nxt[0] - best[0]), -(nxt[1] - best[1]));
}
placeAtSite(WORLD.start);
if (params.has('x')) { player.pos.set(+params.get('x'), 0, +params.get('z')); player.pos.y = groundAt(player.pos.x, player.pos.z); }
if (params.has('yaw')) player.yaw = +params.get('yaw');
if (params.has('pitch')) player.pitch = +params.get('pitch');
if (params.has('y')) { player.fly = true; player.pos.y += +params.get('y'); }
// Two kinds of save:
//  - the journey save (SAVE_KEY): written only when resting at a safe place; "Continue from …"
//  - the interruption save (SUSPEND_KEY): written when the app is hidden or closed, used once to resume exactly where you were.
//    It is cleared as soon as the game is visible again or a real save is written, so it can never act as a checkpoint.
// saves of another world (e.g. a ?world= debug visit) are left alone and not offered
const ofThisWorld = s => s && (s.world || 'valley') === WORLD.id ? s : null;
const save = ofThisWorld(readKey(SAVE_KEY)), suspended = ofThisWorld(readKey(SUSPEND_KEY));
function snapshot() {
  return { v: 2, world: WORLD.id, gameMin: state.gameMin, needs: state.needs, inv: state.inv, dist: state.dist, site: state.lastSite, found: state.found,
    seen: state.seen, baskets: BASKETS.map(b => b.day), pilgrim: pilgrim.done || pilgrim.greeted, heat: 1,
    forage: FORAGE_HOSTS.map(b => b.has ? 0 : b.regrow), wood: WOOD.map(w => w.has ? 0 : w.regrow) };   // picked plants stay picked across a reload
}
function writeSave() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot())); } catch { } dropKey(SUSPEND_KEY); }
function writeSuspend() {
  if (PREVIEW || !state.started || state.over || state.done || state.sleeping) return;
  const s = snapshot();
  s.pos = { x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: player.yaw, pitch: player.pitch }; s.faint = state.faint;
  s.camp = camp.on ? { x: camp.x, z: camp.z, yaw: camp.group.rotation.y, until: fire.until } : null;
  try { localStorage.setItem(SUSPEND_KEY, JSON.stringify(s)); } catch { }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { writeSuspend(); if (TOUCH && state.started && !state.over && !state.done && !state.paused) pauseCard(); }
  else if (state.started) dropKey(SUSPEND_KEY);
});
addEventListener('pagehide', writeSuspend);
function loadSave(s) {
  Object.assign(state.needs, s.needs); if (!s.heat) state.needs.warmth = Math.min(state.needs.warmth, TUNING.warmth.comfort[1]);   // older saves stored warmth on the cold-only scale
  Object.assign(state.inv, s.inv); state.gameMin = s.gameMin; state.dist = s.dist; state.lastSite = s.site; state.found = s.found || [];
  state.seen = s.seen || {};
  const today = Math.floor(state.gameMin / 1440);
  BASKETS.forEach((b, i) => { b.day = s.baskets?.[i] ?? -1; b.loaves.forEach(l => l.visible = b.day !== today); });
  if (s.forage?.length === FORAGE_HOSTS.length) FORAGE_HOSTS.forEach((b, i) => { if (s.forage[i]) { b.has = false; b.regrow = s.forage[i]; setFruit(b, false); } });
  if (s.wood?.length === WOOD.length) WOOD.forEach((w, i) => { if (s.wood[i]) { w.has = false; w.regrow = s.wood[i]; setWood(w, i, false); } });
  if (s.pilgrim) { pilgrim.done = true; pilgrim.g.visible = false; }
  WORLD.discoveries.restore?.(state.found, poi);
  placeAtSite(s.site);
  if (s.pos) { player.pos.set(s.pos.x, s.pos.y, s.pos.z); player.yaw = s.pos.yaw; player.pitch = s.pos.pitch; state.faint = s.faint || 0; }
  if (s.camp) restoreCamp(s.camp);
  updateWeather(0, 0, true);
}

