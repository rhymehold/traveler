
/* ============================ camp in the wild ============================ */
// Make camp (3 firewood) → a tent and a fire appear → cook a meal, warm up, sleep → in the morning the camp is packed away.
// A camp is shelter, not safety: it does not save the game, and a storm still gets through.
const camp = { on: false, x: 0, z: 0, asked: false, group: new THREE.Group() };
{
  const g = camp.group, cloth = toon('#d8c69c'), dark = toon('#5a4a35');
  const sh = new THREE.Shape(); sh.moveTo(-1.25, 0); sh.lineTo(1.25, 0); sh.lineTo(0, 1.55); sh.lineTo(-1.25, 0);
  const tg = new THREE.ExtrudeGeometry(sh, { depth: 2.4, bevelEnabled: false }); tg.translate(0, 0, -1.2);
  const tent = new THREE.Mesh(tg, cloth); g.add(tent);
  const door = new THREE.Mesh(new THREE.ShapeGeometry((() => { const d = new THREE.Shape(); d.moveTo(-0.5, 0); d.lineTo(0.5, 0); d.lineTo(0, 1.1); d.lineTo(-0.5, 0); return d; })()), dark);
  door.position.z = 1.205; g.add(door);
  for (const z of [-1.3, 1.3]) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.75, 5), toon('#6e5038')); pole.position.set(0, 0.85, z); g.add(pole); }
  for (const [x, z, a] of [[-1.9, 1.7, 0.6], [1.9, 1.7, -0.6], [-1.9, -1.7, -0.6], [1.9, -1.7, 0.6]]) {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.4, 4), toon('#e8e0cc')); rope.position.set(x * 0.72, 0.5, z * 0.85); rope.rotation.set(0, 0, x > 0 ? -1.0 : 1.0); rope.rotation.y = a; g.add(rope);
  }
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.9, 10), toon('#9c5340')); roll.rotation.z = Math.PI / 2; roll.position.set(1.7, 0.2, 1.4); g.add(roll);
  const pack = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 6), toon('#7a6a4a')); pack.scale.set(1, 1.1, 0.7); pack.position.set(-1.7, 0.36, 1.5); g.add(pack);
  const log = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 1.4, 8), toon('#6e5038')); log.rotation.set(0, 0.3, Math.PI / 2); log.position.set(-1.2, 0.2, 3.9); g.add(log);
  g.visible = false; scene.add(shadowed(g));
}
function fadeThen(text, fn, hold = 1500) {
  state.sleeping = true; fadeEl.textContent = text; fadeEl.style.opacity = 1;
  setTimeout(() => { fn(); fadeEl.style.opacity = 0; state.sleeping = false; }, hold);
}
function makeCamp() {
  if (camp.on) return toast('Your camp is already set up.');
  if (siteHere()) return toast('This is already a safe place. You can rest here.');
  if (state.inv.wood < TUNING.camp.wood) return toast('You need three pieces of firewood to make camp.');
  const fx = player.pos.x - Math.sin(player.yaw) * 2.5, fz = player.pos.z - Math.cos(player.yaw) * 2.5;
  if (pondAt(fx, fz, 1.4) || pondAt(player.pos.x, player.pos.z, 1.2)) return toast('Too close to the water.');
  if (slopeAt(fx, fz) > 0.38) return toast('The ground here is too steep for a camp.');
  fadeThen('You make camp…', () => {
    state.inv.wood -= TUNING.camp.wood; state.gameMin += TUNING.camp.setupMinutes;
    placeCamp(fx, fz, player.yaw, state.gameMin + TUNING.camp.fireHours * 60); sfx('fire');
    toast(W.rain > 0.5 ? (snowF > 0.5 ? 'The fire struggles in the snow, but it catches. Your tent is up.' : 'The fire struggles in the rain, but it catches. Your tent is up.') : 'The fire crackles and your tent is up.');
    hint('camp', `Cook a meal at the fire${ctl('cook')}, then rest${ctl('rest')}. A camp keeps you warm, but only safe places remember your journey.`);
  });
}
function placeCamp(fx, fz, ang, until) {
  camp.on = true; camp.x = fx; camp.z = fz; camp.asked = false;
  // the fire sits between you and the tent; the tent faces the fire
  fire.on = state.gameMin < until; fire.x = fx; fire.z = fz; fire.until = until;
  fire.group.position.set(fx, groundAt(fx, fz), fz); fire.group.visible = true; fire.flames.forEach(f => f.visible = fire.on);
  const tx = fx - Math.sin(ang) * 3.6, tz = fz - Math.cos(ang) * 3.6;
  camp.group.position.set(tx, groundAt(tx, tz) - 0.05, tz); camp.group.rotation.y = ang; camp.group.visible = true;
}
function restoreCamp(c) { placeCamp(c.x, c.z, c.yaw, c.until); }
function packCamp(msg) {
  camp.on = false; camp.group.visible = false; fire.on = false; fire.group.visible = false; fire.light.intensity = 0;
  if (msg) toast(msg);
}
function cookMeal() {
  const n = state.needs, v = state.inv, F = TUNING.food, ate = {}; let need = 100 - n.food, bread = 0;
  while (need > 4) {
    const f = FORAGE.find(f => v[f.id] > 0);
    if (v.bread > 0 && (need >= F.bread || !f)) { v.bread--; bread++; n.food = Math.min(100, n.food + F.cookedBread); }
    else if (f) { v[f.id]--; ate[f.id] = (ate[f.id] || 0) + 1; n.food = Math.min(100, n.food + f.cookedFood); if (f.water) n.water = Math.min(100, n.water + f.water); }
    else break;
    need = 100 - n.food;
  }
  if (!bread && !Object.keys(ate).length) return toast('You have nothing to cook.');
  n.warmth = Math.max(n.warmth, Math.min(TUNING.warmth.comfort[1], n.warmth + F.cookWarmth));   // a hot meal warms you, but never past comfort sfx('fire');
  const what = [bread ? `${bread === 1 ? 'a loaf' : bread + ' loaves'}` : '', ...FORAGE.map(f => ate[f.id] ? `${ate[f.id]} ${f.name[ate[f.id] === 1 ? 0 : 1]}` : '')].filter(Boolean).join(' and ');
  toast(`You warm ${what} over the fire and eat slowly. Hot food goes further than cold.`);
}
interactables.push({
  get x() { return fire.x; }, get z() { return fire.z; }, r: 0.9,
  avail: () => camp.on && fire.on && state.needs.food < 95 && (state.inv.bread > 0 || FORAGE.some(f => state.inv[f.id] > 0)),
  label: 'cook a meal at the fire', act: cookMeal,
});
const leaveCamp = { label: 'pack up your camp and travel on', act: () => packCamp('You pack up your camp and travel on.') };
function campInteract() {
  if (!camp.on) return null;
  const d = dist2(player.pos.x, player.pos.z, camp.x, camp.z);
  const C = TUNING.camp;
  if (d < C.askDistance - 4) { camp.asked = false; return null; }
  if (d > C.packDistance) { packCamp('You go back for your things, pack up your camp, and travel on.'); return null; }
  if (d > C.askDistance && !camp.asked) { camp.asked = true; toast('Your camp is behind you. Pack up and travel on — or turn back.'); }
  return d > C.askDistance ? leaveCamp : null;
}

/* ============================ follow the path (optional) ============================ */
const follow = { on: false, dir: 1, idx: 0, site: null };
function nearestRouteIdx(x, z, around = -1, win = 40) {
  let best = 0, bd = 1e9; const a = around < 0 ? 0 : Math.max(0, around - win), b = around < 0 ? route.length : Math.min(route.length, around + win);
  for (let i = a; i < b; i++) { const d = dist2(route[i][0], route[i][1], x, z); if (d < bd) { bd = d; best = i; } }
  return best;
}
const canFollow = () => !player.fly && pathDist(player.pos.x, player.pos.z) < 3.5;
function toggleFollow() {
  if (follow.on) return stopFollow('You walk on your own again.');
  if (!canFollow()) return toast('Step onto the path to follow it.');
  follow.idx = nearestRouteIdx(player.pos.x, player.pos.z);
  const i = Math.min(follow.idx + 1, route.length - 1), j = Math.max(follow.idx - 1, 0);
  const dx = route[i][0] - route[j][0], dz = route[i][1] - route[j][1];
  follow.dir = (-Math.sin(player.yaw) * dx - Math.cos(player.yaw) * dz) >= 0 ? 1 : -1;
  follow.site = siteHere()?.id || null; follow.on = true;
  toast(WORLD.text.follow[follow.dir > 0 ? 0 : 1]);
}
function stopFollow(msg) { follow.on = false; if (msg) toast(msg); }
function followWish(out) {
  follow.idx = nearestRouteIdx(player.pos.x, player.pos.z, follow.idx);
  if (pathDist(player.pos.x, player.pos.z) > 6) return stopFollow('You have left the path.');
  const s = siteHere();
  if (s && s.id !== follow.site) return stopFollow(`You arrive at ${s.name}.`);
  if (!s) follow.site = null;
  const k = clamp(follow.idx + follow.dir * 3, 0, route.length - 1);
  if (k === follow.idx) return stopFollow('The path ends here.');
  out.set(route[k][0] - player.pos.x, 0, route[k][1] - player.pos.z);
  if (out.lengthSq() > 1e-4) out.normalize();
}
