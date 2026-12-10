
/* ============================ player movement ============================ */
const fwd = new THREE.Vector3(), right = new THREE.Vector3(), wish = new THREE.Vector3();
let bobT = 0, lastStep = 0;
function updatePlayer(dt) {
  fwd.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)); right.set(-fwd.z, 0, fwd.x);
  wish.set(0, 0, 0);
  if (!mapOpen && !bagOpen && !state.sleeping) {
    if (keys.KeyW || keys.ArrowUp) wish.add(fwd); if (keys.KeyS || keys.ArrowDown) wish.sub(fwd);
    if (keys.KeyD || keys.ArrowRight) wish.add(right); if (keys.KeyA || keys.ArrowLeft) wish.sub(right);
  }
  if (touchIn.active && !mapOpen && !bagOpen && !state.sleeping) wish.addScaledVector(fwd, touchIn.y).addScaledVector(right, touchIn.x);
  const manual = wish.lengthSq() > 0.01;
  if (manual && follow.on) stopFollow();
  if (!manual && follow.on && !mapOpen && !state.sleeping) followWish(wish);
  if (wish.lengthSq() > 1) wish.normalize();
  const stride = keys.ShiftLeft || keys.ShiftRight || (touchIn.active && touchIn.stride);
  player.striding = stride;
  if (player.fly) {
    const look = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(player.pitch, player.yaw, 0, 'YXZ'));
    const mv = new THREE.Vector3(); if (keys.KeyW) mv.add(look); if (keys.KeyS) mv.sub(look); if (keys.KeyD) mv.add(right); if (keys.KeyA) mv.sub(right);
    if (keys.Space) mv.y += 1; if (keys.KeyC) mv.y -= 1; if (mv.lengthSq()) mv.normalize();
    player.pos.addScaledVector(mv, (stride ? 120 : 30) * dt); player.pos.y = Math.max(player.pos.y, groundAt(player.pos.x, player.pos.z) + 0.3);
  } else {
    const g0 = groundAt(player.pos.x, player.pos.z);
    const pond = pondAt(player.pos.x, player.pos.z, 1.3), wading = pond && g0 < pond.level - 0.4;
    const uphill = wish.lengthSq() ? Math.max(0, groundAt(player.pos.x + wish.x * 1.5, player.pos.z + wish.z * 1.5) - g0) / 1.5 : 0;
    const T = TUNING.walk;
    const speed = (stride ? T.stride : T.speed) * clamp(1 - uphill * T.uphillSlow, T.minUphillFactor, 1) * (1 - state.faint * T.faintSlow) * (wading ? T.wading : 1);
    const accel = player.onGround ? 6 : 1.5;
    player.vel.x = lerp(player.vel.x, wish.x * speed, Math.min(1, accel * dt));
    player.vel.z = lerp(player.vel.z, wish.z * speed, Math.min(1, accel * dt));
    player.vel.y -= 22 * dt;
    if (player.jumpQ && player.onGround) { player.vel.y = TUNING.walk.jump; player.onGround = false; }
    player.jumpQ = false;
    const ox = player.pos.x, oz = player.pos.z;
    player.pos.x += player.vel.x * dt; player.pos.z += player.vel.z * dt;
    const step = Math.hypot(player.pos.x - ox, player.pos.z - oz), g1 = groundAt(player.pos.x, player.pos.z);
    if (step > 1e-5 && (g1 - g0) / step > 1.0 && g1 > player.pos.y + 0.25) { player.pos.x = ox; player.pos.z = oz; player.vel.x *= 0.3; player.vel.z *= 0.3; }
    collide(player.pos);
    if (!ENDLESS) { player.pos.x = clamp(player.pos.x, X0 + 25, X0 + WX - 25); player.pos.z = clamp(player.pos.z, Z0 + 25, Z0 + WZ - 25); }   // endless worlds have no wall
    player.pos.y += player.vel.y * dt;
    const g = groundAt(player.pos.x, player.pos.z);
    if (player.pos.y <= g) { player.pos.y = g; player.vel.y = Math.max(0, player.vel.y); player.onGround = true; } else player.onGround = player.pos.y - g < 0.05;
    if (pond && player.pos.y < pond.level - 1.15) { player.pos.y = pond.level - 1.15; player.vel.y = Math.max(0, player.vel.y); player.onGround = true; }
    const moved = Math.hypot(player.pos.x - ox, player.pos.z - oz); state.dist += moved; player.speed = moved / Math.max(dt, 1e-4);
  }
  const moving = !player.fly && player.onGround && player.speed > 0.3;
  if (moving) { bobT += dt * player.speed * 3.3; const st = Math.floor(bobT / Math.PI); if (st !== lastStep) { lastStep = st; footstep(); } }
  camera.position.set(player.pos.x, player.pos.y + EYE + (moving ? Math.abs(Math.sin(bobT)) * 0.045 - 0.02 : 0), player.pos.z);
  camera.rotation.set(player.pitch, player.yaw, moving ? Math.sin(bobT * 0.5) * 0.004 : 0, 'YXZ');
}

/* ============================ shade ============================ */
// How much the sun is hidden at a point (0–1): a few steps toward the sun against the collider columns (radius max(r, 0.3 h)), then a short march over the terrain
// (ridges, canyon walls, dunes). A rock overhang (site.cover) shades fully, the tent mostly. No shade without sun.
const SHADE_NEAR = [1, 2.5, 5, 9], SHADE_FAR = [4, 10, 22, 45];
function shadeAt(x, z, y) {
  if (sunElev <= 0.02) return 0;
  if (SITES.some(s => s.cover && dist2(x, z, s.x, s.z) < s.r)) return 1;
  const hl = Math.hypot(sunDir.x, sunDir.z), dx = sunDir.x / hl, dz = sunDir.z / hl, k = sunDir.y / hl;
  for (const d of SHADE_NEAR) { const px = x + dx * d, pz = z + dz * d, py = y + d * k;
    for (const c of collGrid.get(Math.floor(px / COLL) + ',' + Math.floor(pz / COLL)) || []) if (c.h && py < c.y + c.h && dist2(px, pz, c.x, c.z) < Math.max(c.r, 0.3 * c.h)) return 1; }
  for (const d of SHADE_FAR) if (groundAt(x + dx * d, z + dz * d) > y + d * k) return 1;
  return camp.on && dist2(x, z, camp.x, camp.z) < TUNING.camp.tentRadius ? 0.8 : 0;
}

/* ============================ needs ============================ */
const warned = {};
let heatF = 0, shade = 0, shadeRaw = 0, shadeT = 0;   // heatF: how overheated you are (0–1), read by the shimmer; shade is smoothed, sampled every 0.3 s
function updateNeeds(dtGame, dtReal) {
  if (!state.started && !PREVIEW) return;
  const T = TUNING, Wm = T.warmth, [lo, hi] = Wm.comfort;
  const n = state.needs, hrs = dtGame / 60, moving = player.speed > 0.3, strideF = moving && player.striding ? T.strideCost : 1;
  if ((shadeT -= dtReal) <= 0) { shadeT = 0.3; shadeRaw = shadeAt(player.pos.x, player.pos.z, player.pos.y + 1.2); }
  shade += (shadeRaw - shade) * Math.min(1, dtReal * 1.5);
  const sunWarm = (1 - W.cover) * (1 - 0.6 * W.dust) * smooth(0.3, 0.7, sunElev) * (1 - shade), midSun = (1 - W.cover) * (1 - 0.6 * W.dust) * smooth(0.4, 0.95, sunElev);
  n.food = Math.max(0, n.food - hrs * (moving ? T.hunger.walking : T.hunger.still) * strideF);
  n.water = Math.max(0, n.water - hrs * (moving ? T.thirst.walking : T.thirst.still) * strideF * (1 + T.thirst.hotSun * sunWarm) * (1 + Wm.heatThirst * heatF));
  // warmth drifts toward a target: the air (night↔day), less the chill of altitude, wading and weather, plus the midday sun unless you are in shade;
  // shelters and the fire pull you toward comfort
  const s = siteHere(), pond = pondAt(player.pos.x, player.pos.z, 1.0), wet = pond && player.pos.y < pond.level - 0.3 ? Wm.wading : 0;
  const inTent = camp.on && dist2(player.pos.x, player.pos.z, camp.x, camp.z) < T.camp.tentRadius;
  const weatherCold = Wm.cloud * W.cover + Wm.rain * W.rain + Wm.wind * Math.max(0, W.wind - 1), dayF = smooth(-0.1, 0.5, sunElev);
  const chill = smooth(80, 250, player.pos.y) * Wm.altitude + wet + (s ? 0 : weatherCold * (inTent ? 1 - Wm.tentShield : 1));
  let target = lerp(Wm.night, Wm.day, dayF) - Math.max(0, chill - Wm.dayBuffer * dayF) + midSun * (Wm.sunHeat * (1 - shade) - Wm.shadeCool * shade);
  if (s) target = clamp(target, Wm.shelter, hi);
  if (fire.on && dist2(player.pos.x, player.pos.z, fire.x, fire.z) < T.camp.fireRadius) target = Math.max(target, Math.min(hi, Wm.fire - (inTent ? Wm.fireRainInTent : Wm.fireRain) * W.rain - Wm.fireWind * Math.max(0, W.wind - 1.3)));
  // warming into heat is slow; shedding heat is as quick as warming up
  const diff = target - n.warmth, rate = diff > 0 ? (n.warmth >= hi ? Wm.heatUp : Wm.warmUp) : (n.warmth > hi ? Wm.warmUp : Wm.coolDown);
  n.warmth = clamp(n.warmth + Math.sign(diff) * Math.min(Math.abs(diff), rate * hrs), 0, 100);
  heatF = clamp((n.warmth - hi) / (100 - hi), 0, 1);
  // gentle warnings
  const words = { food: ['You are getting hungry.', 'You feel weak with hunger.'], water: ['Your throat is dry.', 'You badly need water.'], warmth: NEED_TEXT.cold };
  for (const k of ['food', 'water', 'warmth']) {
    if (n[k] < 45 && k !== 'warmth') hint('h-' + k, k === 'food' ? `You are getting hungry. ${ctl('eat')}.` : `Your throat is dry. ${ctl('drink')}, or find water.`);
    if (n[k] < lo + 5 && k === 'warmth') hint('h-warm', NEED_TEXT.coldHint);
    if (n[k] < 22 && !warned[k + 1]) { warned[k + 1] = true; toast(words[k][0]); } if (n[k] > 35) warned[k + 1] = false;
    if (n[k] < 8 && !warned[k + 2]) { warned[k + 2] = true; toast(words[k][1]); } if (n[k] > 15) warned[k + 2] = false;
  }
  if (n.warmth > hi + 7) hint('h-heat', NEED_TEXT.hotHint);
  if (n.warmth > 80 && !warned.heat1) { warned.heat1 = true; toast(NEED_TEXT.hot[0]); } if (n.warmth < 74) warned.heat1 = false;
  if (n.warmth > 93 && !warned.heat2) { warned.heat2 = true; toast(NEED_TEXT.hot[1]); } if (n.warmth < 86) warned.heat2 = false;
  const empty = n.warmth >= 100 ? 'heat' : ['warmth', 'water', 'food'].find(k => n[k] <= 0);
  state.faint = clamp(state.faint + (empty ? dtReal / T.faint.seconds : -dtReal / T.faint.recover), 0, 1);
  if (empty && state.faint > 0.05) hint('faint-' + empty, 'Your vision swims. You cannot go on like this for long.');
  if (state.faint >= 1 && !state.over) gameOver(empty || 'warmth');
  if (fire.on && state.gameMin > fire.until) { fire.on = false; fire.light.intensity = 0; fire.flames.forEach(f => f.visible = false); toast('The campfire has burned down to embers.'); }
  const hour = (state.gameMin % 1440) / 60;
  // first-time hints a world may set (NEED_TEXT): the high sun, the first night, the first real shade while too hot
  if (NEED_TEXT.noonHint && hour > 11 && hour < 14 && midSun > 0.5 && !s) hint('h-noon', NEED_TEXT.noonHint);
  if (NEED_TEXT.nightHint && (hour > 19.6 || hour < 4)) hint('h-night', NEED_TEXT.nightHint);
  if (NEED_TEXT.shadeHint && shadeRaw > 0.5 && n.warmth > hi && midSun > 0.3) hint('h-shade', NEED_TEXT.shadeHint);
  if (hour > 18.6 && hour < 19) hint('dusk' + Math.floor(state.gameMin / 1440), NEED_TEXT.dusk);
  if (s && !state.seen['arr-' + s.id]) { state.seen['arr-' + s.id] = true; if (s.kind !== 'goal' && s.id !== WORLD.start) toast(`${WORLD.text.arrive?.[s.id] || `You reach ${s.name}. A safe place to rest`}${ctl('rest')}.`); if (s.kind === 'goal') toast(WORLD.text.arriveGoal); }
}

