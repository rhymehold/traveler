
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

/* ============================ needs ============================ */
const warned = {};
function updateNeeds(dtGame, dtReal) {
  if (!state.started && !PREVIEW) return;
  const T = TUNING, Wm = T.warmth;
  const n = state.needs, hrs = dtGame / 60, moving = player.speed > 0.3, strideF = moving && player.striding ? T.strideCost : 1;
  const sunWarm = (1 - W.cover) * smooth(0.3, 0.7, sunElev);
  n.food = Math.max(0, n.food - hrs * (moving ? T.hunger.walking : T.hunger.still) * strideF);
  n.water = Math.max(0, n.water - hrs * (moving ? T.thirst.walking : T.thirst.still) * strideF * (1 + T.thirst.hotSun * sunWarm));
  // warmth drifts toward a target set by the sun, altitude, getting wet, the weather, shelter and fire
  const s = siteHere(), alt = smooth(80, 250, player.pos.y) * Wm.altitude;
  const pond = pondAt(player.pos.x, player.pos.z, 1.0), wet = pond && player.pos.y < pond.level - 0.3 ? Wm.wading : 0;
  const weatherCold = Wm.cloud * W.cover + Wm.rain * W.rain + Wm.wind * Math.max(0, W.wind - 1);
  let target = lerp(Wm.night, Wm.day, smooth(-0.1, 0.5, sunElev)) - alt - wet;
  target = s ? Math.max(target, Wm.shelter) : target - weatherCold;
  const inTent = camp.on && dist2(player.pos.x, player.pos.z, camp.x, camp.z) < T.camp.tentRadius;
  if (inTent) target += weatherCold * Wm.tentShield;
  if (fire.on && dist2(player.pos.x, player.pos.z, fire.x, fire.z) < T.camp.fireRadius) target = 100 - (inTent ? Wm.fireRainInTent : Wm.fireRain) * W.rain - Wm.fireWind * Math.max(0, W.wind - 1.3);
  const diff = target - n.warmth, rate = diff > 0 ? Wm.warmUp : Wm.coolDown;
  n.warmth = clamp(n.warmth + Math.sign(diff) * Math.min(Math.abs(diff), rate * hrs), 0, 100);
  // gentle warnings
  const words = { food: ['You are getting hungry.', 'You feel weak with hunger.'], water: ['Your throat is dry.', 'You badly need water.'], warmth: ['You are getting cold.', 'You are shivering. Find shelter or light a fire.'] };
  for (const k of ['food', 'water', 'warmth']) {
    if (n[k] < 45 && k !== 'warmth') hint('h-' + k, k === 'food' ? `You are getting hungry. ${ctl('eat')}.` : `Your throat is dry. ${ctl('drink')}, or find water.`);
    if (n[k] < 45 && k === 'warmth') hint('h-warm', 'You are getting cold. Shelter, a fire, or the sun will warm you.');
    if (n[k] < 22 && !warned[k + 1]) { warned[k + 1] = true; toast(words[k][0]); } if (n[k] > 35) warned[k + 1] = false;
    if (n[k] < 8 && !warned[k + 2]) { warned[k + 2] = true; toast(words[k][1]); } if (n[k] > 15) warned[k + 2] = false;
  }
  const empty = ['warmth', 'water', 'food'].find(k => n[k] <= 0);
  state.faint = clamp(state.faint + (empty ? dtReal / T.faint.seconds : -dtReal / T.faint.recover), 0, 1);
  if (empty && state.faint > 0.05) hint('faint-' + empty, 'Your vision swims. You cannot go on like this for long.');
  if (state.faint >= 1 && !state.over) gameOver(empty || 'warmth');
  if (fire.on && state.gameMin > fire.until) { fire.on = false; fire.light.intensity = 0; fire.flames.forEach(f => f.visible = false); toast('The campfire has burned down to embers.'); }
  const hour = (state.gameMin % 1440) / 60;
  if (hour > 18.6 && hour < 19) hint('dusk' + Math.floor(state.gameMin / 1440), 'Night is falling. It is best to spend it somewhere safe.');
  if (s && !state.seen['arr-' + s.id]) { state.seen['arr-' + s.id] = true; if (s.kind !== 'goal' && s.id !== WORLD.start) toast(`You reach ${s.name}. A safe place to rest${ctl('rest')}.`); if (s.kind === 'goal') toast(WORLD.text.arriveGoal); }
}

