
/* ============================ game state ============================ */
const SAVE_KEY = 'traveler.save.v1';
const RATE = +(params.get('rate') ?? 0.5);            // game minutes per real second: 1 real minute = 30 game minutes
const state = { gameMin: 7.5 * 60, needs: { food: 75, water: 85, warmth: 80 }, inv: { bread: 1, berries: 0, wood: 0, skin: 100 },
  faint: 0, dist: 0, found: [], over: false, done: false, lastSite: 'elsmere', seen: {}, sleeping: false, started: false };
if (params.has('t')) state.gameMin = +params.get('t') * 60;
const EYE = 1.65, keys = {};
const player = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0.04, onGround: true, jumpQ: false, fly: false, speed: 0 };
function placeAtSite(id) {
  const s = siteById[id];
  // stand on the path just north of the site, facing onward
  let best = route[0], bd = 1e9; for (const p of route) { const d = dist2(p[0], p[1], s.x, s.z); if (d < bd && p[1] <= s.z) { bd = d; best = p; } }
  const i = route.indexOf(best), nxt = route[Math.min(route.length - 1, i + 3)];
  player.pos.set(best[0], groundAt(best[0], best[1]), best[1]);
  player.yaw = Math.atan2(-(nxt[0] - best[0]), -(nxt[1] - best[1]));
}
placeAtSite('elsmere');
if (params.has('x')) { player.pos.set(+params.get('x'), 0, +params.get('z')); player.pos.y = groundAt(player.pos.x, player.pos.z); }
if (params.has('yaw')) player.yaw = +params.get('yaw');
if (params.has('pitch')) player.pitch = +params.get('pitch');
if (params.has('y')) { player.fly = true; player.pos.y += +params.get('y'); }
// Two kinds of save:
//  - the journey save (SAVE_KEY): written only when resting at a safe place; "Continue from …"
//  - the interruption save (SUSPEND_KEY): written when the app is hidden or closed, used once to resume exactly where you were.
//    It is cleared as soon as the game is visible again or a real save is written, so it can never act as a checkpoint.
const SUSPEND_KEY = 'traveler.suspend.v1';
const readKey = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const dropKey = k => { try { localStorage.removeItem(k); } catch { } };
const save = readKey(SAVE_KEY), suspended = readKey(SUSPEND_KEY);
function snapshot() {
  return { v: 1, gameMin: state.gameMin, needs: state.needs, inv: state.inv, dist: state.dist, site: state.lastSite, found: state.found,
    seen: state.seen, baskets: BASKETS.map(b => b.day), pilgrim: pilgrim.done || pilgrim.greeted };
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
  Object.assign(state.needs, s.needs); Object.assign(state.inv, s.inv); state.gameMin = s.gameMin; state.dist = s.dist; state.lastSite = s.site; state.found = s.found || [];
  state.seen = s.seen || {};
  const today = Math.floor(state.gameMin / 1440);
  BASKETS.forEach((b, i) => { b.day = s.baskets?.[i] ?? -1; b.loaves.forEach(l => l.visible = b.day !== today); });
  if (s.pilgrim) { pilgrim.done = true; pilgrim.g.visible = false; }
  if (state.found.includes('cairn') && poi.cairn) addCairnStone(poi.cairn, 0.26);
  placeAtSite(s.site);
  if (s.pos) { player.pos.set(s.pos.x, s.pos.y, s.pos.z); player.yaw = s.pos.yaw; player.pitch = s.pos.pitch; state.faint = s.faint || 0; }
  if (s.camp) restoreCamp(s.camp);
  updateWeather(0, 0, true);
}

/* ============================ UI ============================ */
const $ = id => document.getElementById(id);
const overlay = $('overlay'), card = $('card'), hud = $('hud'), invEl = $('inv'), promptEl = $('prompt'), toastEl = $('toast'), fadeEl = $('fade');
let toastQ = [], toastT = 0;
function toast(msg) { if (!toastQ.includes(msg)) toastQ.push(msg); }
function hint(id, msg) { if (state.seen[id]) return; state.seen[id] = true; toast(msg); }
function updateToast(dt) {
  toastT -= dt;
  if (toastT <= 0 && toastQ.length) { toastEl.textContent = toastQ.shift(); toastEl.style.opacity = 1; toastT = 6.5; }
  else if (toastT <= 1 && toastEl.style.opacity !== '0') toastEl.style.opacity = 0;
}
const CONTROLS = TOUCH ? `<table>
  <tr><td>left thumb</td><td>walk (push far for longer strides)</td></tr><tr><td>right thumb</td><td>look around</td></tr>
  <tr><td>buttons</td><td>gather, eat, drink, make camp, rest</td></tr><tr><td>on the path</td><td>“follow the path” lets you just walk and look</td></tr>
  <tr><td>✦ · ❙❙</td><td>map & journal · pause</td></tr><tr><td>controller</td><td>also works: sticks to walk & look, A act, B bag, X eat, Y drink</td></tr></table>` : `<table>
  <tr><td>W A S D · mouse</td><td>walk · look around</td></tr><tr><td>Shift</td><td>longer strides (tiring)</td></tr>
  <tr><td>E</td><td>gather · drink · take · cook</td></tr><tr><td>1 · 2</td><td>eat · drink from waterskin</td></tr>
  <tr><td>C</td><td>make camp (3 firewood)</td></tr><tr><td>R</td><td>rest at a safe place or your camp</td></tr>
  <tr><td>F</td><td>follow the path (when on it)</td></tr>
  <tr><td>B · M</td><td>bag · map & journal</td></tr><tr><td>G · H · N</td><td>grass density · hide text · sound</td></tr></table>`;
function qualityRow() { return `<div class="q">picture quality: ${['low', 'medium', 'high'].map(q => `<a data-q="${q}" class="${q === QUALITY || (!QS && q === 'high') ? 'on' : ''}">${q}</a>`).join('·')}<br><span style="font-size:.9em">(changing it reloads from your last rest)</span></div>`; }
function bindQuality() { card.querySelectorAll('[data-q]').forEach(a => a.onclick = () => { try { localStorage.setItem('traveler.quality', a.dataset.q); } catch { } location.reload(); }); }
function showCard(html) { card.innerHTML = html; overlay.style.display = 'flex'; overlay.style.opacity = 1; overlay.style.pointerEvents = 'auto'; }
function hideCard() { overlay.style.opacity = 0; overlay.style.pointerEvents = 'none'; }
function lock() {
  if (pad.on) { state.paused = false; return; }
  if (!TOUCH) return renderer.domElement.requestPointerLock();
  state.paused = false;
  try { const r = document.documentElement.requestFullscreen?.(); r?.catch?.(() => { }); screen.orientation?.lock?.('landscape').catch(() => { }); } catch { }
}
function pauseCard() {
  if (TOUCH || pad.on) state.paused = true;
  showCard(`<h2>Resting a moment</h2><div class="sub">${timeLabel()}</div>${CONTROLS}<button id="b-res">Continue walking</button>${qualityRow()}`);
  $('b-res').onclick = () => { lock(); hideCard(); }; bindQuality();
}
function titleCard() {
  const cont = suspended ? `<button id="b-cont">Resume where you left off</button>` : save ? `<button id="b-cont">Continue from ${siteById[save.site].name}</button>` : '';
  showCard(`<h1>TRAVELER</h1><div class="sub">a pilgrimage to the Shrine of the Four Winds</div>
    <p style="font-style:italic;color:#6a5f4a">The shrine sits on the mountain at the far end of the valley.<br>Walk there. Eat, drink, keep warm, and rest where it is safe.</p>
    ${CONTROLS}<div>${cont}<button id="b-new" class="${cont ? 'alt' : ''}">${cont ? 'Begin anew' : 'Begin the journey'}</button></div>${qualityRow()}`);
  bindQuality();
  if (suspended) $('b-cont').onclick = () => { loadSave(suspended); dropKey(SUSPEND_KEY); begin('resume'); };
  else if (save) $('b-cont').onclick = () => { loadSave(save); begin(); };
  $('b-new').onclick = () => { dropKey(SAVE_KEY); dropKey(SUSPEND_KEY); begin(true); };
}
function begin(fresh) {
  state.started = true; startAudio(); lock(); hideCard();
  if (fresh === 'resume') toast('You pick up where you left off.');
  else if (fresh) {
    toast('Day 1. You leave Elsmere at first light.');
    toast('The Shrine of the Four Winds waits on the mountain far to the north.');
    toast(TOUCH ? 'Follow the path. The ✦ button opens your map.' : 'Follow the path. Press M to look at your map.');
  } else toast(`You set out again from ${siteById[state.lastSite].name}.`);
}
document.addEventListener('pointerlockchange', () => {
  if (TOUCH || document.pointerLockElement || !state.started || state.over || state.done || state.sleeping) return;
  pauseCard();
});
const needEls = ['food', 'water', 'warmth'].map(n => ({ n, el: $('n-' + n), fill: $('n-' + n).querySelector('.fill') }));
let hudOn = true;
function updateHud(promptText) {
  const show = hudOn && state.started && !state.over && !state.done;
  for (const e of [hud, invEl, $('needs'), promptEl]) e.style.opacity = show ? 1 : 0;
  hud.innerHTML = timeLabel() + (siteHere() ? `<br><span style="opacity:.75">${capital(siteHere().name)} · a safe place</span>` : '');
  for (const { n, el, fill } of needEls) { fill.style.width = state.needs[n] + '%'; el.classList.toggle('low', state.needs[n] < 22); }
  const sk = Math.round(state.inv.skin / 25);
  invEl.innerHTML = `bread ${state.inv.bread} · berries ${state.inv.berries} · firewood ${state.inv.wood}<br>waterskin ${'●'.repeat(sk)}${'○'.repeat(4 - sk)}<br><span style="opacity:.6;font-size:12px">${(state.dist / 1000).toFixed(2)} km walked</span>`;
  promptEl.innerHTML = promptText || '';
}
const capital = s => s[0].toUpperCase() + s.slice(1);

/* ============================ map ============================ */
const mapCanvas = $('map'), mapWrap = $('mapwrap'), MS = 2;
mapCanvas.width = NX * MS; mapCanvas.height = NZ * MS;
const mapBase = document.createElement('canvas'); mapBase.width = NX; mapBase.height = NZ;
{
  const ctx = mapBase.getContext('2d'), img = ctx.createImageData(NX, NZ), parch = [236, 226, 200];
  for (let i = 0; i < NX * NZ; i++) {
    const shade = 0.78 + 0.45 * (NRM[i * 3] * -0.5 + NRM[i * 3 + 1] * 0.6 + NRM[i * 3 + 2] * -0.4);
    for (let c = 0; c < 3; c++) img.data[i * 4 + c] = clamp(lerp(colorData[i * 4 + c], parch[c], 0.45) * shade, 0, 255);
    img.data[i * 4 + 3] = 255;
  }
  for (const p of PONDS) for (let z = -p.r; z <= p.r; z += 1) for (let x = -p.r; x <= p.r; x += 1) if (x * x + z * z < p.r * p.r * 0.85) {
    const ix = Math.round((p.x + x - X0) / CELL), iz = Math.round((p.z + z - Z0) / CELL), i = iz * NX + ix; img.data.set([120, 160, 170], i * 4);
  }
  ctx.putImageData(img, 0, 0);
}
function drawMap() {
  const ctx = mapCanvas.getContext('2d'), tx = x => (x - X0) / CELL * MS, tz = z => (z - Z0) / CELL * MS;
  ctx.imageSmoothingEnabled = true; ctx.drawImage(mapBase, 0, 0, mapCanvas.width, mapCanvas.height);
  ctx.strokeStyle = 'rgba(110,80,50,.85)'; ctx.lineWidth = 3; ctx.setLineDash([8, 7]); ctx.beginPath();
  route.forEach(([x, z], i) => i ? ctx.lineTo(tx(x), tz(z)) : ctx.moveTo(tx(x), tz(z))); ctx.stroke(); ctx.setLineDash([]);
  ctx.font = 'italic 26px Palatino Linotype, Palatino, Georgia, serif'; ctx.textBaseline = 'middle';
  for (const s of SITES) {
    ctx.fillStyle = s.kind === 'goal' ? '#a34a35' : '#4a5a48'; ctx.beginPath(); ctx.arc(tx(s.x), tz(s.z), s.kind === 'goal' ? 11 : 8, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fbf6e9'; ctx.lineWidth = 2; ctx.stroke();
    const label = capital(s.name), right = tx(s.x) < mapCanvas.width * 0.55;
    ctx.textAlign = right ? 'left' : 'right'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(251,246,233,.85)';
    ctx.strokeText(label, tx(s.x) + (right ? 16 : -16), tz(s.z)); ctx.fillStyle = '#3d3a33'; ctx.fillText(label, tx(s.x) + (right ? 16 : -16), tz(s.z));
  }
  drawFoundPois(ctx, tx, tz);
  ctx.save(); ctx.translate(tx(player.pos.x), tz(player.pos.z)); ctx.rotate(-player.yaw);
  ctx.fillStyle = '#a34a35'; ctx.strokeStyle = '#fbf6e9'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(10, 10); ctx.lineTo(0, 5); ctx.lineTo(-10, 10); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  ctx.font = 'italic 30px Palatino Linotype, Palatino, Georgia, serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#5a4a35';
  ctx.fillText('N ↑', mapCanvas.width / 2, 34);
}

/* ============================ interaction ============================ */
const siteHere = () => SITES.find(s => dist2(player.pos.x, player.pos.z, s.x, s.z) < s.r);
const interactables = [];
for (const b of berryBushes) interactables.push({ x: b.x, z: b.z, r: 1.2 * b.s, avail: () => b.has, label: 'gather berries',
  act: () => { if (state.inv.berries >= 12) return toast('Your pouch cannot hold more berries.'); const n = Math.min(4 + Math.floor(Math.random() * 3), 12 - state.inv.berries);
    state.inv.berries += n; b.has = false; b.regrow = state.gameMin + 1440; setBerries(b, false); sfx('pick'); hint('eat', 'Press 1 to eat when you are hungry.'); } });
WOOD.forEach((w, i) => interactables.push({ x: w.x, z: w.z, r: 0.6, avail: () => w.has, label: 'gather firewood',
  act: () => { if (state.inv.wood >= 6) return toast('You cannot carry more firewood.'); state.inv.wood++; w.has = false; w.regrow = state.gameMin + 1440; setWood(w, i, false); sfx('pick');
    if (state.inv.wood === 3) hint('fire', TOUCH ? 'With three pieces of firewood you can make camp in the wild.' : 'With three pieces of firewood you can make camp in the wild (C).'); } }));
WELLS.forEach(w => interactables.push({ x: w.x, z: w.z, r: 1.4, avail: () => true, label: 'drink from the well and fill your waterskin',
  act: () => { state.needs.water = 100; state.inv.skin = 100; sfx('water'); toast('Cold, clear water. Your waterskin is full.'); } }));
BASKETS.forEach(b => interactables.push({ x: b.x, z: b.z, r: 0.9, avail: () => b.day !== Math.floor(state.gameMin / 1440), label: 'take the bread left out for pilgrims',
  act: () => { if (state.inv.bread >= 4) return toast('You already carry all the bread you need.'); state.inv.bread = Math.min(4, state.inv.bread + 2); b.day = Math.floor(state.gameMin / 1440);
    b.loaves.forEach(l => l.visible = false); sfx('pick'); toast('Someone has left bread out for passing pilgrims. You take two loaves.'); } }));
interactables.push({ x: BELL_POS.x, z: BELL_POS.z, r: 2.2, avail: () => !state.done, label: 'ring the bell', act: () => finish() });
function findInteract() {
  const ci = campInteract(); if (ci) return ci;
  let best = null, bd = 2.6;
  for (const it of interactables) { const d = dist2(player.pos.x, player.pos.z, it.x, it.z) - it.r; if (d < bd && it.avail()) { bd = d; best = it; } }
  if (!best) { const p = pondAt(player.pos.x, player.pos.z, 1.35); if (p) best = { label: 'drink from the pond and fill your waterskin', act: () => { state.needs.water = 100; state.inv.skin = 100; sfx('water'); toast('You kneel by the water and drink. Your waterskin is full.'); } }; }
  return best;
}
function eat() {
  const n = state.needs, v = state.inv;
  if (n.food > 96) return toast('You are not hungry.');
  if (v.bread > 0 && (n.food <= 70 || v.berries === 0)) { v.bread--; n.food = Math.min(100, n.food + 30); toast('You eat some bread.'); }
  else if (v.berries > 0) { const k = Math.min(v.berries, Math.ceil((100 - n.food) / 7)); v.berries -= k; n.food = Math.min(100, n.food + k * 7); toast(`You eat ${k} ${k === 1 ? 'berry' : 'berries'}.`); }
  else return toast('You have nothing to eat.');
  sfx('pick');
}
function drink() {
  if (state.inv.skin < 25) return toast('Your waterskin is empty.');
  if (state.needs.water > 96) return toast('You are not thirsty.');
  state.inv.skin -= 25; state.needs.water = Math.min(100, state.needs.water + 28); sfx('water');
}
function rest() {
  const site = siteHere(), atCamp = !site && camp.on && dist2(player.pos.x, player.pos.z, camp.x, camp.z) < 8;
  if (!site && !atCamp) return toast(camp.on ? 'Go back to your camp to rest.' : 'There is no shelter here. Rest at a safe place, or make camp.');
  const s = site || { id: null, name: 'your camp' };
  const day = Math.floor(state.gameMin / 1440), hour = (state.gameMin % 1440) / 60;
  const long = hour >= 16 || hour < 5;
  const target = long ? (hour >= 16 ? (day + 1) * 1440 + 390 : day * 1440 + 390) : state.gameMin + 120;
  const hrs = (target - state.gameMin) / 60;
  state.sleeping = true; fadeEl.textContent = long ? `You sleep at ${s.name}…` : `You rest a while at ${s.name}…`; fadeEl.style.opacity = 1;
  setTimeout(() => {
    state.gameMin = target;
    state.needs.food = Math.max(8, state.needs.food - hrs * 4.5 * 0.35);
    state.needs.water = Math.max(8, state.needs.water - hrs * 7 * 0.35);
    state.needs.warmth = Math.max(state.needs.warmth, 78); state.faint = 0;
    let woke = long ? `Day ${Math.floor(state.gameMin / 1440) + 1}. You wake rested.` : 'You feel rested.';
    if (atCamp) {   // a night in the wild is not a night at the inn
      const storm = W.rain > 0.6 && W.wind > 1.5, wet = W.rain > 0.4;
      if (storm) { state.needs.warmth = 42; state.needs.food -= 6; woke = 'The storm tore at the tent all night. You slept badly.'; }
      else if (wet) { state.needs.warmth = 62; woke = 'Rain drummed on the tent all night, but you kept mostly dry.'; }
      packCamp(); woke += ' You pack up your camp.';
    } else { state.lastSite = s.id; writeSave(); }
    updateWeather(0, 0, true);
    if (fire.on && state.gameMin > fire.until) { fire.on = false; fire.group.visible = false; }
    respawnThings(); fadeEl.style.opacity = 0; state.sleeping = false;
    toast(woke);
  }, 2200);
}
function respawnThings() {
  for (const b of berryBushes) if (!b.has && b.regrow <= state.gameMin) { b.has = true; setBerries(b, true); }
  WOOD.forEach((w, i) => { if (!w.has && w.regrow <= state.gameMin) { w.has = true; setWood(w, i, true); } });
  BASKETS.forEach(b => { if (b.day !== Math.floor(state.gameMin / 1440)) b.loaves.forEach(l => l.visible = true); });
}
function endCard(html) { state.started = true; if (TOUCH || pad.on) state.paused = true; if (!TOUCH) document.exitPointerLock(); setTimeout(() => showCard(html), 400); }
function gameOver(cause) {
  state.over = true; dropKey(SAVE_KEY); dropKey(SUSPEND_KEY);
  const msg = { warmth: 'The cold crept in, and you could not shake it.', water: 'You could not find water in time.', food: 'Hunger took the last of your strength.' }[cause];
  fadeEl.textContent = ''; fadeEl.style.opacity = 0.85;
  endCard(`<h2>Your journey ends here</h2><div class="sub">${msg}</div><p>Day ${Math.floor(state.gameMin / 1440) + 1} · ${(state.dist / 1000).toFixed(1)} km walked</p><button id="b-again">Begin anew</button>`);
  setTimeout(() => { $('b-again').onclick = () => location.reload(); }, 500);
}
function finish() {
  state.done = true; sfx('bell'); dropKey(SAVE_KEY); dropKey(SUSPEND_KEY);
  setTimeout(() => endCard(`<h2>The bell's voice carries on the wind</h2><div class="sub">You have reached the Shrine of the Four Winds.</div>
    <p>Day ${Math.floor(state.gameMin / 1440) + 1} · ${(state.dist / 1000).toFixed(1)} km walked · ${state.found.length} of ${POIS.length} discoveries</p><button id="b-stay">Stay a while</button><button id="b-again" class="alt">Begin a new journey</button>`), 2500);
  setTimeout(() => { $('b-again').onclick = () => location.reload(); $('b-stay').onclick = () => { lock(); hideCard(); }; }, 3200);
}

/* ============================ input ============================ */
const pad = { on: false, last: [], focus: 0 };
const active = () => !!document.pointerLockElement || PREVIEW || ((TOUCH || pad.on) && state.started && !state.paused);
const keyName = k => pad.on ? ({ E: 'A', R: 'RB', F: '▲', C: 'LB', B: 'B', M: 'View' }[k] || k) : k;
/* ---- the bag ---- */
const bagEl = $('bag'); let bagOpen = false;
function toggleBag() {
  if (mapOpen) toggleMap();
  bagOpen = !bagOpen; bagEl.style.display = bagOpen ? 'flex' : 'none'; if (bagOpen) renderBag();
}
function renderBag() {
  const v = state.inv, sk = Math.round(v.skin / 25), row = (name, n, desc) => `<div class="item"><div class="iname">${name}<span>${n}</span></div><div class="idesc">${desc}</div></div>`;
  bagEl.querySelector('.bagbody').innerHTML =
    row('Bread', v.bread ? `${v.bread} ${v.bread === 1 ? 'loaf' : 'loaves'}` : 'none', 'Plain and filling. Warmed over a campfire it goes much further.') +
    row('Berries', v.berries || 'none', 'Gathered along the way. A handful keeps you going; cooked, they do more.') +
    row('Firewood', `${v.wood} of 6`, 'Three pieces are enough to make camp for a night.') +
    row('Waterskin', `${'●'.repeat(sk)}${'○'.repeat(4 - sk)}`, 'Four good sips. Fill it at any well, spring or pond.') +
    row('Journal', `${state.found.length} of ${POIS.length}`, 'Things you found away from the path. Read them on the map.');
  bagEl.querySelector('.bagfoot').textContent = `${(state.dist / 1000).toFixed(2)} km walked · ` + (pad.on ? 'X eat · Y drink · B close' : TOUCH ? '' : '1 eat · 2 drink · B close');
}
const touchIn = { x: 0, y: 0, active: false, stride: false };
function toggleMap() { if (bagOpen) toggleBag(); mapOpen = !mapOpen; mapWrap.style.display = mapOpen ? 'flex' : 'none'; if (mapOpen) { drawMap(); updateJournal(); } }
document.addEventListener('mousemove', e => { if (!document.pointerLockElement || mapOpen) return;
  player.yaw -= e.movementX * 0.002; player.pitch = clamp(player.pitch - e.movementY * 0.002, -1.45, 1.45); });
let mapOpen = false, interactNow = null;
addEventListener('keydown', e => {
  keys[e.code] = true; if (e.repeat || !active() || state.sleeping) return;
  if (e.code === 'Space') { e.preventDefault(); player.jumpQ = true; }
  if (e.code === 'KeyM') toggleMap();
  if (e.code === 'KeyB') toggleBag();
  if (e.code === 'Digit1') { eat(); if (bagOpen) renderBag(); }
  if (e.code === 'Digit2') { drink(); if (bagOpen) renderBag(); }
  if (mapOpen || bagOpen) return;
  if (e.code === 'KeyE' && interactNow) interactNow.act();
  if (e.code === 'KeyC') makeCamp();
  if (e.code === 'KeyF') toggleFollow();
  if (e.code === 'KeyR') rest();
  if (e.code === 'KeyG') { grassLevel = (grassLevel + 1) % grassLevels.length; grass.instanceCount = grassLevels[grassLevel]; toast(`Grass: ${grassNames[grassLevel]}`); }
  if (e.code === 'KeyH') hudOn = !hudOn;
  if (e.code === 'KeyN' && audio) audio.muted = !audio.muted;
  if (DEBUG && e.code === 'KeyV') player.fly = !player.fly;
  if (DEBUG && e.code === 'KeyT') state.gameMin += 60;
});
addEventListener('keyup', e => { keys[e.code] = false; });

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
    const speed = (stride ? 3.0 : 1.9) * clamp(1 - uphill * 0.9, 0.5, 1) * (1 - state.faint * 0.45) * (wading ? 0.55 : 1);
    const accel = player.onGround ? 6 : 1.5;
    player.vel.x = lerp(player.vel.x, wish.x * speed, Math.min(1, accel * dt));
    player.vel.z = lerp(player.vel.z, wish.z * speed, Math.min(1, accel * dt));
    player.vel.y -= 22 * dt;
    if (player.jumpQ && player.onGround) { player.vel.y = 4.2; player.onGround = false; }
    player.jumpQ = false;
    const ox = player.pos.x, oz = player.pos.z;
    player.pos.x += player.vel.x * dt; player.pos.z += player.vel.z * dt;
    const step = Math.hypot(player.pos.x - ox, player.pos.z - oz), g1 = groundAt(player.pos.x, player.pos.z);
    if (step > 1e-5 && (g1 - g0) / step > 1.0 && g1 > player.pos.y + 0.25) { player.pos.x = ox; player.pos.z = oz; player.vel.x *= 0.3; player.vel.z *= 0.3; }
    collide(player.pos);
    player.pos.x = clamp(player.pos.x, X0 + 25, X0 + WX - 25); player.pos.z = clamp(player.pos.z, Z0 + 25, Z0 + WZ - 25);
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
  const n = state.needs, hrs = dtGame / 60, moving = player.speed > 0.3, strideF = moving && player.striding ? 1.35 : 1;
  const sunWarm = (1 - W.cover) * smooth(0.3, 0.7, sunElev);
  n.food = Math.max(0, n.food - hrs * (moving ? 4.5 : 3.0) * strideF);
  n.water = Math.max(0, n.water - hrs * (moving ? 7.0 : 4.5) * strideF * (1 + 0.3 * sunWarm));
  const s = siteHere(), alt = smooth(80, 250, player.pos.y) * 35;
  const pond = pondAt(player.pos.x, player.pos.z, 1.0), wet = pond && player.pos.y < pond.level - 0.3 ? 25 : 0;
  const weatherCold = 10 * W.cover + 32 * W.rain + 14 * Math.max(0, W.wind - 1);
  let target = lerp(30, 82, smooth(-0.1, 0.5, sunElev)) - alt - wet;
  target = s ? Math.max(target, 68) : target - weatherCold;
  const inTent = camp.on && dist2(player.pos.x, player.pos.z, camp.x, camp.z) < 5;
  if (inTent) target += weatherCold * 0.6;
  if (fire.on && dist2(player.pos.x, player.pos.z, fire.x, fire.z) < 7) target = 100 - (inTent ? 12 : 30) * W.rain - 10 * Math.max(0, W.wind - 1.3);
  const diff = target - n.warmth, rate = diff > 0 ? 22 : 12;
  n.warmth = clamp(n.warmth + Math.sign(diff) * Math.min(Math.abs(diff), rate * hrs), 0, 100);
  // gentle warnings
  const words = { food: ['You are getting hungry.', 'You feel weak with hunger.'], water: ['Your throat is dry.', 'You badly need water.'], warmth: ['You are getting cold.', 'You are shivering. Find shelter or light a fire.'] };
  for (const k of ['food', 'water', 'warmth']) {
    if (n[k] < 45 && k !== 'warmth') hint('h-' + k, k === 'food' ? 'You are getting hungry. Press 1 to eat.' : 'Your throat is dry. Press 2 to drink from your waterskin, or find water.');
    if (n[k] < 45 && k === 'warmth') hint('h-warm', 'You are getting cold. Shelter, a fire, or the sun will warm you.');
    if (n[k] < 22 && !warned[k + 1]) { warned[k + 1] = true; toast(words[k][0]); } if (n[k] > 35) warned[k + 1] = false;
    if (n[k] < 8 && !warned[k + 2]) { warned[k + 2] = true; toast(words[k][1]); } if (n[k] > 15) warned[k + 2] = false;
  }
  const empty = ['warmth', 'water', 'food'].find(k => n[k] <= 0);
  state.faint = clamp(state.faint + (empty ? dtReal / 150 : -dtReal / 40), 0, 1);
  if (empty && state.faint > 0.05) hint('faint-' + empty, 'Your vision swims. You cannot go on like this for long.');
  if (state.faint >= 1 && !state.over) gameOver(empty || 'warmth');
  if (fire.on && state.gameMin > fire.until) { fire.on = false; fire.light.intensity = 0; fire.flames.forEach(f => f.visible = false); toast('The campfire has burned down to embers.'); }
  const hour = (state.gameMin % 1440) / 60;
  if (hour > 18.6 && hour < 19) hint('dusk' + Math.floor(state.gameMin / 1440), 'Night is falling. It is best to spend it somewhere safe.');
  if (s && !state.seen['arr-' + s.id]) { state.seen['arr-' + s.id] = true; if (s.kind !== 'goal' && s.id !== 'elsmere') toast(`You reach ${s.name}. A safe place to rest (R).`); if (s.kind === 'goal') toast('The Shrine of the Four Winds. The bell waits.'); }
}

/* ============================ sound ============================ */
let audio = null;
function noiseBuf(ctx, secs, brown) {
  const len = ctx.sampleRate * secs, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0); let last = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w; }
  return buf;
}
function startAudio() {
  if (audio) return;
  try {
    const ctx = new AudioContext(), master = ctx.createGain(); master.connect(ctx.destination);
    const loop = (buf, type, freq) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; const g = ctx.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(master); s.start(); return { f, g }; };
    const brown = noiseBuf(ctx, 4, true), white = noiseBuf(ctx, 2, false);
    const wake = () => { if (ctx.state === 'suspended') ctx.resume(); };
    for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, wake, { passive: true });
    audio = { ctx, master, wind: loop(brown, 'lowpass', 500), rain: loop(white, 'highpass', 900), white, muted: false };
  } catch (e) { console.warn(e); }
}
function burst(freq, type, gain, dur, q = 1) {
  if (!audio || audio.muted) return;
  const { ctx } = audio, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = audio.white; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(gain, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  s.connect(f).connect(g).connect(audio.master); s.start(); s.stop(ctx.currentTime + dur + 0.05);
}
function footstep() {
  const onPath = pathDist(player.pos.x, player.pos.z) < 1.6;
  if (audio && !audio.muted && typeof buf !== 'undefined' && buf.step_grass1 && buf.step_gravel1) {
    const set = onPath ? ['step_gravel1', 'step_gravel2', 'step_gravel3', 'step_gravel4'] : ['step_grass1', 'step_grass2', 'step_grass3', 'step_grass4'];
    const pick = set[Math.floor(Math.random() * set.length)];
    playSample(pick, { gain: (onPath ? 0.5 : 0.42) * (player.striding ? 1.15 : 1) * (0.85 + Math.random() * 0.3), rate: 0.92 + Math.random() * 0.16, pan: (Math.random() - 0.5) * 0.15, lowpass: onPath ? 0 : 5000 });
    return;
  } burst(onPath ? 1400 : 600 + Math.random() * 200, onPath ? 'bandpass' : 'lowpass', onPath ? 0.05 : 0.04, 0.12, onPath ? 2 : 0.7); }
function thunder() { burst(160, 'lowpass', 0.5, 3.2, 0.5); setTimeout(() => burst(90, 'lowpass', 0.35, 2.5, 0.5), 250); }
function sfx(k) {
  if (!audio || audio.muted) return;
  if (k === 'pick') burst(2400, 'bandpass', 0.05, 0.15, 3);
  if (k === 'water') { for (let i = 0; i < 5; i++) setTimeout(() => burst(700 + Math.random() * 900, 'bandpass', 0.06, 0.12, 6), i * 90); }
  if (k === 'fire') burst(500, 'lowpass', 0.15, 1.2, 0.5);
  if (k === 'bell') {
    const { ctx } = audio;
    for (const [m, a] of [[1, 0.25], [2.76, 0.12], [5.4, 0.06], [0.5, 0.1]]) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 262 * m; o.connect(g).connect(audio.master);
      g.gain.setValueAtTime(a, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 7 / m + 1); o.start(); o.stop(ctx.currentTime + 9);
    }
  }
}
function updateAudio() {
  if (!audio) return;
  const t = audio.ctx.currentTime, s = siteHere(), sheltered = s && (s.id === 'hollow' || s.kind === 'village');
  const alt = clamp((player.pos.y - 40) / 200, 0, 1), gust = 0.5 + 0.5 * Math.sin(U.uTime.value * 0.37) * Math.sin(U.uTime.value * 0.11 + 1.3);
  audio.master.gain.setTargetAtTime(audio.muted ? 0 : 1, t, 0.3);
  audio.wind.g.gain.setTargetAtTime((0.03 + W.wind * (0.04 + gust * 0.05) + alt * 0.08) * (sheltered ? 0.5 : 1), t, 0.5);
  audio.wind.f.frequency.setTargetAtTime(300 + W.wind * 250 + gust * 300 + alt * 300, t, 0.6);
  audio.rain.g.gain.setTargetAtTime(W.rain * 0.06 * (s && s.id === 'hollow' ? 0.4 : 1), t, 0.5);
  if (fire.on && dist2(player.pos.x, player.pos.z, fire.x, fire.z) < 10 && Math.random() < 0.08) burst(3000 + Math.random() * 3000, 'highpass', 0.03, 0.03, 1);
}

