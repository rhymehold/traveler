
/* ============================ UI ============================ */
const $ = id => document.getElementById(id);
const overlay = $('overlay'), card = $('card'), hud = $('hud'), promptEl = $('prompt'), toastEl = $('toast'), fadeEl = $('fade');
let toastQ = [], toastT = 0;
function toast(msg) { if (!toastQ.includes(msg)) toastQ.push(msg); }
function hint(id, msg) { if (state.seen[id]) return; state.seen[id] = true; toast(msg); }
// What the body says about warmth, per world (WORLD.text.needs, any subset); the defaults are the valley's words. noon/night/shade hints are off unless a world sets them.
const NEED_TEXT = { cold: ['You are getting cold.', 'You are shivering. Find shelter or light a fire.'], coldHint: 'You are getting cold. Shelter, a fire, or the sun will warm you.',
  hot: ['You are getting too hot. Find shade.', 'The heat is overwhelming. Get out of the sun.'], hotHint: 'You are getting warm. Shade, or the cooler hours, will ease it.',
  dusk: 'Night is falling. It is best to spend it somewhere safe.', endCold: 'The cold crept in, and you could not shake it.', endHeat: 'The heat was too much for you.',
  noonHint: null, nightHint: null, shadeHint: null, ...WORLD.text.needs };
// How to do something, phrased for the controls in use: [keyboard, touch, controller]
const CTL = {
  eat: ['Press 1 to eat', 'Open your bag to eat', 'Press X to eat'],
  drink: ['Press 2 to drink from your waterskin', 'Open your bag to drink from your waterskin', 'Press Y to drink from your waterskin'],
  map: ['Press M to look at your map.', 'The ✦ button opens your map.', 'Press View to look at your map.'],
  follow: ['press F', 'tap “follow the path”', 'press ▲ on the D-pad'],
  rest: [' (R)', '', ' (RB)'], camp: [' (C)', '', ' (LB)'], cook: [' (E)', '', ' (A)'],
};
const ctl = a => CTL[a][pad.on ? 2 : TOUCH ? 1 : 0];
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
  const walked = journey.walked, marks = walked.length ? `<div class="walked">${[...new Set(walked)].filter(id => WORLDS[id]).map(id => `<span>✦ ${WORLDS[id].name}</span>`).join(' ')}</div>` : '';
  showCard(`<h1>TRAVELER</h1><div class="journey">Journey ${journey.number}</div>${marks}<div class="sub">${WORLD.text.subtitle}</div>
    <p style="font-style:italic;color:#6a5f4a">${WORLD.text.intro}</p>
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
    WORLD.text.setOut.forEach(t => toast(t));
    toast(`Follow the path. ${ctl('map')}`);
  } else toast(`You set out again from ${siteById[state.lastSite].name}.`);
}
document.addEventListener('pointerlockchange', () => {
  if (TOUCH || document.pointerLockElement || !state.started || state.over || state.done || state.sleeping) return;
  pauseCard();
});
const needEls = ['food', 'water', 'warmth'].map(n => ({ n, el: $('n-' + n), fill: $('n-' + n).querySelector('.fill') }));
const wMark = $('n-warmth').querySelector('.mark'), wFill = $('n-warmth').querySelector('.fill'), wZone = $('n-warmth').querySelector('.zone');
wZone.style.left = TUNING.warmth.comfort[0] + '%'; wZone.style.width = TUNING.warmth.comfort[1] - TUNING.warmth.comfort[0] + '%';
let hudOn = true;
function updateHud(promptText) {
  const show = hudOn && state.started && !state.over && !state.done;
  for (const e of [hud, $('needs'), promptEl]) e.style.opacity = show ? 1 : 0;
  hud.innerHTML = timeLabel() + (siteHere() ? `<br><span style="opacity:.75">${capital(siteHere().name)} · a safe place</span>` : '');
  for (const { n, el, fill } of needEls) if (n !== 'warmth') { fill.style.width = state.needs[n] + '%'; el.classList.toggle('low', state.needs[n] < 22); }
  // warmth: the marker sits in the comfort band when all is well; outside it a blue (cold) or red (heat) fill reaches from the band's edge to it
  const w = state.needs.warmth, [lo, hi] = TUNING.warmth.comfort, edge = w < lo ? lo : w > hi ? hi : w;
  wMark.style.left = w + '%'; wMark.style.background = w < lo ? '#9cc4ee' : w > hi ? '#ef7f5e' : '#fbf6e9';
  wFill.style.left = Math.min(w, edge) + '%'; wFill.style.width = Math.abs(w - edge) + '%'; wFill.style.background = w < lo ? '#7fb0e0' : '#e8775a';
  $('n-warmth').classList.toggle('low', w < 22 || w > 80);
  promptEl.innerHTML = promptText || '';
}
const capital = s => s[0].toUpperCase() + s.slice(1);

/* ============================ map ============================ */
const mapCanvas = $('map'), mapWrap = $('mapwrap'), MS = 2;
let mapOpen = false;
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
  const beyond = edgeOut(player.pos.x, player.pos.z) > 0, ax = beyond ? clamp(tx(player.pos.x), 22, mapCanvas.width - 22) : tx(player.pos.x), az = beyond ? clamp(tz(player.pos.z), 22, mapCanvas.height - 22) : tz(player.pos.z);
  if (beyond) {   // endless worlds: pinned to the edge, with a note
    const nx = clamp(ax, 190, mapCanvas.width - 190), nz = az + (az > mapCanvas.height / 2 ? -44 : 44);
    ctx.font = 'italic 26px Palatino Linotype, Palatino, Georgia, serif'; ctx.textAlign = 'center'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(251,246,233,.85)';
    ctx.strokeText('beyond the edge of your map', nx, nz); ctx.fillStyle = '#5a4a35'; ctx.fillText('beyond the edge of your map', nx, nz);
  }
  ctx.save(); ctx.translate(ax, az); ctx.rotate(-player.yaw);
  ctx.fillStyle = '#a34a35'; ctx.strokeStyle = '#fbf6e9'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(10, 10); ctx.lineTo(0, 5); ctx.lineTo(-10, 10); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  ctx.font = 'italic 30px Palatino Linotype, Palatino, Georgia, serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#5a4a35';
  ctx.fillText('N ↑', mapCanvas.width / 2, 34);
}

function toggleMap() { if (bagOpen) toggleBag(); mapOpen = !mapOpen; mapWrap.style.display = mapOpen ? 'flex' : 'none'; if (mapOpen) { drawMap(); updateJournal(); } }

/* ============================ the bag ============================ */
const bagEl = $('bag'); let bagOpen = false;
function toggleBag() {
  if (mapOpen) toggleMap();
  bagOpen = !bagOpen; bagEl.style.display = bagOpen ? 'flex' : 'none'; if (bagOpen) renderBag();
}
function renderBag() {
  const v = state.inv, sk = Math.round(v.skin / 25), row = (name, n, desc) => `<div class="item"><div class="iname">${name}<span>${n}</span></div><div class="idesc">${desc}</div></div>`;
  bagEl.querySelector('.bagbody').innerHTML =
    row('Bread', v.bread ? `${v.bread} ${v.bread === 1 ? 'loaf' : 'loaves'}` : 'none', 'Plain and filling. Warmed over a campfire it goes much further.') +
    FORAGE.map(f => row(f.title || f.name[1][0].toUpperCase() + f.name[1].slice(1), v[f.id] || 'none', f.desc || '')).join('') +
    row('Firewood', `${v.wood} of 6`, 'Three pieces are enough to make camp for a night.') +
    row('Waterskin', `${'●'.repeat(sk)}${'○'.repeat(4 - sk)}`, `Four good sips. ${WORLD.text.water || ''}`) +
    row('Journal', `${state.found.length} of ${POIS.length}`, 'Things you found away from the path. Read them on the map.');
  bagEl.querySelector('.bagfoot').textContent = `${(state.dist / 1000).toFixed(2)} km walked · ` + (pad.on ? 'X eat · Y drink · B close' : TOUCH ? '' : '1 eat · 2 drink · B close');
}

/* ============================ endings ============================ */
function endCard(html) { state.started = true; if (TOUCH || pad.on) state.paused = true; if (!TOUCH) document.exitPointerLock(); setTimeout(() => showCard(html), 400); }
function gameOver(cause) {
  state.over = true; dropKey(SAVE_KEY); dropKey(SUSPEND_KEY);
  const msg = { warmth: NEED_TEXT.endCold, heat: NEED_TEXT.endHeat, water: 'You could not find water in time.', food: 'Hunger took the last of your strength.' }[cause];
  fadeEl.textContent = ''; fadeEl.style.opacity = 0.85;
  endCard(`<h2>Your journey ends here</h2><div class="sub">${msg}</div><p>Day ${Math.floor(state.gameMin / 1440) + 1} · ${(state.dist / 1000).toFixed(1)} km walked</p><button id="b-again">Begin anew</button>`);
  setTimeout(() => { $('b-again').onclick = () => location.reload(); }, 500);
}
function finish() {
  state.done = true; sfx(WORLD.goal.sound); dropKey(SAVE_KEY); dropKey(SUSPEND_KEY);
  const walked = [...journey.walked, WORLD.id]; writeKey(WALKED_KEY, walked);
  const next = nextWorld(walked); writeKey(NEXT_KEY, next);
  const onward = next === WORLD.id ? `One day, perhaps, your feet will bring you back to ${WORLDS[next].name}.` : `Your next journey will take you to ${WORLDS[next].name}.`;
  setTimeout(() => endCard(`<h2>${WORLD.text.endTitle}</h2><div class="sub">${WORLD.text.endSub}</div>
    <p>Your journey is complete.<br>Day ${Math.floor(state.gameMin / 1440) + 1} · ${(state.dist / 1000).toFixed(1)} km walked · ${state.found.length} of ${POIS.length} discoveries</p>
    <p style="font-style:italic;color:#6a5f4a">${onward}</p><button id="b-stay">Stay a while</button><button id="b-again" class="alt">Begin the next journey</button>`), 2500);
  setTimeout(() => { $('b-again').onclick = () => location.reload(); $('b-stay').onclick = () => { lock(); hideCard(); }; }, 3200);
}

