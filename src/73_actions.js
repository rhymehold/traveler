
/* ============================ interaction ============================ */
const siteHere = () => SITES.find(s => dist2(player.pos.x, player.pos.z, s.x, s.z) < s.r);
const interactables = [];
for (const b of FORAGE_HOSTS) { const f = b.forage; interactables.push({ x: b.x, z: b.z, r: (f.reach ?? 1.2) * b.s, avail: () => b.has, label: f.label,
  act: () => { const v = state.inv; if (v[f.id] >= f.carry) return toast(`Your pouch cannot hold more ${f.name[1]}.`); const n = Math.min(f.perPick[0] + Math.floor(Math.random() * (f.perPick[1] - f.perPick[0] + 1)), f.carry - v[f.id]);
    v[f.id] += n; b.has = false; b.regrow = state.gameMin + 1440 * f.regrowDays; setFruit(b, false); sfx('pick'); hint('eat', `${ctl('eat')} when you are hungry.`); } }); }
WOOD.forEach((w, i) => interactables.push({ x: w.x, z: w.z, r: 0.6, avail: () => w.has, label: 'gather firewood',
  act: () => { if (state.inv.wood >= TUNING.carry.wood) return toast('You cannot carry more firewood.'); state.inv.wood++; w.has = false; w.regrow = state.gameMin + 1440; setWood(w, i, false); sfx('pick');
    if (state.inv.wood === TUNING.camp.wood) hint('fire', `With three pieces of firewood you can make camp in the wild${ctl('camp')}.`); } }));
WELLS.forEach(w => interactables.push({ x: w.x, z: w.z, r: 1.4, avail: () => true, label: 'drink from the well and fill your waterskin',
  act: () => { state.needs.water = 100; state.inv.skin = 100; sfx('water'); toast('Cold, clear water. Your waterskin is full.'); } }));
BASKETS.forEach(b => interactables.push({ x: b.x, z: b.z, r: 0.9, avail: () => b.day !== Math.floor(state.gameMin / 1440), label: 'take the bread left out for pilgrims',
  act: () => { if (state.inv.bread >= TUNING.carry.bread) return toast('You already carry all the bread you need.'); state.inv.bread = Math.min(TUNING.carry.bread, state.inv.bread + 2); b.day = Math.floor(state.gameMin / 1440);
    b.loaves.forEach(l => l.visible = false); sfx('pick'); toast('Someone has left bread out for passing pilgrims. You take two loaves.'); } }));
const GOAL = { ...LANDMARKS.goal, ...WORLD.goal };   // where the journey ends: position from the landmark, words from the world
interactables.push({ x: GOAL.x, z: GOAL.z, r: GOAL.r, avail: () => !state.done, label: GOAL.label, act: () => finish() });
function findInteract() {
  const ci = campInteract(); if (ci) return ci;
  let best = null, bd = 2.6;
  for (const it of interactables) { const d = dist2(player.pos.x, player.pos.z, it.x, it.z) - it.r; if (d < bd && it.avail()) { bd = d; best = it; } }
  if (!best) { const p = pondAt(player.pos.x, player.pos.z, 1.35); if (p) best = { label: WORLD.text.pond || 'drink from the pond and fill your waterskin', act: () => { state.needs.water = 100; state.inv.skin = 100; sfx('water'); toast('You kneel by the water and drink. Your waterskin is full.'); } }; }
  return best;
}
function eat() {
  const n = state.needs, v = state.inv;
  if (n.food > 96) return toast('You are not hungry.');
  const F = TUNING.food;
  const f = FORAGE.find(f => v[f.id] > 0);   // gathered food, in the world's order
  if (v.bread > 0 && (n.food <= 100 - F.bread || !f)) { v.bread--; n.food = Math.min(100, n.food + F.bread); toast('You eat some bread.'); }
  else if (f) {
    const k = Math.min(v[f.id], Math.ceil((100 - n.food) / f.food)); v[f.id] -= k; n.food = Math.min(100, n.food + k * f.food);
    if (f.water) n.water = Math.min(100, n.water + k * f.water);
    toast(`You eat ${k} ${f.name[k === 1 ? 0 : 1]}.`);
  }
  else return toast('You have nothing to eat.');
  sfx('pick');
}
function drink() {
  const S = TUNING.water;
  if (state.inv.skin < S.sip) return toast('Your waterskin is empty.');
  if (state.needs.water > 96) return toast('You are not thirsty.');
  state.inv.skin -= S.sip; state.needs.water = Math.min(100, state.needs.water + S.sipGain); sfx('water');
}
function rest() {
  const site = siteHere(), atCamp = !site && camp.on && dist2(player.pos.x, player.pos.z, camp.x, camp.z) < TUNING.camp.restRadius;
  if (!site && !atCamp) return toast(camp.on ? 'Go back to your camp to rest.' : 'There is no shelter here. Rest at a safe place, or make camp.');
  const s = site || { id: null, name: 'your camp' };
  const R = TUNING.rest, day = Math.floor(state.gameMin / 1440), hour = (state.gameMin % 1440) / 60, wake = R.wakeHour * 60;
  const long = hour >= R.sleepAfterHour || hour < 5;         // evening or night: sleep until morning; otherwise a short rest
  const target = long ? (hour >= R.sleepAfterHour ? (day + 1) * 1440 + wake : day * 1440 + wake) : state.gameMin + R.napHours * 60;
  const hrs = (target - state.gameMin) / 60;
  state.sleeping = true; fadeEl.textContent = long ? `You sleep at ${s.name}…` : `You rest a while at ${s.name}…`; fadeEl.style.opacity = 1;
  setTimeout(() => {
    state.gameMin = target;
    state.needs.food = Math.max(R.needsFloor, state.needs.food - hrs * TUNING.hunger.walking * R.needsFactor);
    state.needs.water = Math.max(R.needsFloor, state.needs.water - hrs * TUNING.thirst.walking * R.needsFactor);
    state.needs.warmth = clamp(Math.max(state.needs.warmth, R.warmthAfter), ...TUNING.warmth.comfort); state.faint = 0;
    let woke = long ? `Day ${Math.floor(state.gameMin / 1440) + 1}. You wake rested.` : 'You feel rested.';
    if (atCamp) {   // a night in the wild is not a night at the inn
      const storm = (W.rain > 0.6 || W.dust > 0.6) && W.wind > 1.5, wet = W.rain > 0.4;
      if (storm) { state.needs.warmth = R.campStormWarmth; state.needs.food -= R.campStormFood; woke = 'The storm tore at the tent all night. You slept badly.'; }
      else if (wet) { state.needs.warmth = R.campRainWarmth; woke = 'Rain drummed on the tent all night, but you kept mostly dry.'; }
      packCamp(); woke += ' You pack up your camp.';
    } else { state.lastSite = s.id; writeSave(); }
    updateWeather(0, 0, true);
    if (fire.on && state.gameMin > fire.until) { fire.on = false; fire.group.visible = false; }
    respawnThings(); fadeEl.style.opacity = 0; state.sleeping = false;
    toast(woke);
  }, 2200);
}
function respawnThings() {
  for (const b of FORAGE_HOSTS) if (!b.has && b.regrow <= state.gameMin) { b.has = true; setFruit(b, true); }
  WOOD.forEach((w, i) => { if (!w.has && w.regrow <= state.gameMin) { w.has = true; setWood(w, i, true); } });
  BASKETS.forEach(b => { if (b.day !== Math.floor(state.gameMin / 1440)) b.loaves.forEach(l => l.visible = true); });
}
