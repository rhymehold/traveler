
/* ============================ loop ============================ */
function onResize() {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  grade.uniforms.uRes.value.set(innerWidth, innerHeight);
  moteU.uPx.value = innerHeight * renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(34)));
}
addEventListener('resize', onResize); onResize();
updateWeather(0, 0, true);
const clock = new THREE.Clock();
const STILL = params.has('still') ? +params.get('still') || 3 : 0;
let frameN = 0, chunkT = 0, hudT = 0, respawnT = 0, lastFrame = 0, testT = 0;
function frame(now = performance.now()) {
  if (STILL && ++frameN > STILL) { window._ready = true; return; }
  requestAnimationFrame(frame);
  if (Q.fps < 60 && now - lastFrame < 1000 / Q.fps - 4) return;
  lastFrame = now;
  const dt = TEST ? 1 / 30 : Math.min(clock.getDelta(), 0.05), t = TEST ? (testT += 1 / 30) : clock.elapsedTime;
  pollGamepad(dt);
  const running = active() && !state.over && !state.sleeping && !mapOpen && !bagOpen && (state.started || PREVIEW);
  const dtGame = running ? dt * RATE : 0;
  state.gameMin += dtGame;
  U.uTime.value = t; grade.uniforms.uTime.value = t;
  U.uGust.value.x += dt * (0.9 + 0.5 * W.wind); U.uGust.value.y += dt * (1.4 + 0.6 * W.wind);   // gust waves travel faster in stronger wind
  updatePlayer(running ? dt : 0);
  updateWeather(dtGame, running ? dt : 0);
  updateSky(); updatePaintSky(dt); updateFx();
  if (running) updateNeeds(dtGame, dt);
  U.uPlayer.value.copy(player.pos);
  // rain turns to snow on the upper mountain (sleet in between); say so once when you climb into it while it falls
  snowF = smooth(WORLD.snowLine[0], WORLD.snowLine[1], player.pos.y);
  const shelterK = siteHere()?.cover ? 0.15 : 1;   // under a rock overhang
  rainU.uRainVis.value = W.rain * (1 - snowF) * shelterK; snowU.uSnowVis.value = W.rain * snowF * shelterK;
  if (W.rain > 0.3 && running) { if (!snowSaid && snowF > 0.6) { snowSaid = true; toast(WORLD.text.snow[0]); } else if (snowSaid && snowF < 0.3) { snowSaid = false; toast(WORLD.text.snow[1]); } }
  sky.position.copy(camera.position);
  if ((chunkT -= dt) <= 0) { chunkT = 0.3; updateChunks(); }
  if ((respawnT -= dt) <= 0) { respawnT = 5; respawnThings(); }
  LANDMARKS.animate?.(dt, t);
  for (const c of clouds) { c.position.x += WIND.x * dt * 3 * W.wind; c.position.z += WIND.y * dt * 3 * W.wind; if (ENDLESS) { const dx = c.position.x - camera.position.x, dz = c.position.z - camera.position.z; c.position.x -= Math.round(dx / 5000) * 5000; c.position.z -= Math.round(dz / 5000) * 5000; } else { if (c.position.x > 2500) c.position.x -= 5000; if (c.position.z < -2500) c.position.z += 5000; } }
  if (fire.on) { const f = 0.85 + Math.sin(t * 17) * 0.08 + Math.sin(t * 29) * 0.06; fire.flames.forEach((m, i) => { m.scale.set(1, f + i * 0.05, 1); m.rotation.y = t * (1 + i); }); fire.light.intensity = 18 * f; }
  grade.uniforms.uFaint.value = state.faint; grade.uniforms.uCold.value = smooth(30, 0, state.needs.warmth) * 0.8;
  updateAudio(); updateToast(dt);
  updateLife(dt, dtGame, running);
  interactNow = running ? findInteract() : null;
  if ((hudT -= dt) <= 0 || interactNow) {
    hudT = 0.2;
    let p = interactNow ? `<b>${keyName('E')}</b>${typeof interactNow.label === 'function' ? interactNow.label() : interactNow.label}` : '';
    if (!interactNow && siteHere() && siteHere().kind !== 'goal') p = `<b>${keyName('R')}</b>rest at ${siteHere().name}`;
    else if (!interactNow && camp.on && dist2(player.pos.x, player.pos.z, camp.x, camp.z) < TUNING.camp.restRadius) p = `<b>${keyName('R')}</b>rest at your camp`;
    else if (!interactNow && follow.on) p = `<span style="opacity:.7">following the path · move to take over</span>`;
    if (running && canFollow() && !follow.on) hint('follow', `On the path, ${ctl('follow')} to let your feet follow it while you look around.`);
    updateHud(p); updateTouchUI();
  }
  if (mapOpen && (frameN++ % 10 === 0)) drawMap();
  composer.render();
}
if (PREVIEW) { overlay.style.display = 'none'; hudOn = !params.has('nohud'); state.started = true;
  console.log('layout', JSON.stringify({ sites: SITES.map(s => [s.id, Math.round(s.x), Math.round(s.z), Math.round(s.h)]), ponds: PONDS.length, pois: POIS.map(p => [p.id, Math.round(p.x), Math.round(p.z)]), veg: Object.fromEntries(Object.entries(veg).map(([k, v]) => [k, v.length])), wood: WOOD.length, routeLen: Math.round(routeLen), chunks: chunks.size })); }
else titleCard();
if (PREVIEW || DEBUG) window._game = { world: WORLD.id, WORLD_IDS, nextWorld, journey, finish, state, player, interactables, findInteract, eat, drink, rest, makeCamp, camp, follow, toggleFollow, route, pollGamepad, ctl, get samples() { return Object.keys(buf); }, footstep, amb, get bagOpen() { return bagOpen; }, W, siteById, PONDS, WELLS, berryBushes, WOOD, fire, placeAtSite, POIS, sheep, pilgrim, get playerT() { return playerT; }, get wName() { return wName; }, TUNING, shadeAt, groundAt, sunDir, updateNeeds, updateSky, get shade() { return shade; }, get heatF() { return heatF; }, collGrid, edgeOut };
frame();
if (!STILL) window._ready = true;
