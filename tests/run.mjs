// Traveler regression tests.
//   node run.mjs baseline   → record the current world layout and screenshots as the reference
//   node run.mjs            → compare against the reference and run all gameplay checks
//   node run.mjs logic      → gameplay checks only (fast-ish)
// Run ../build.sh first: the tests load the built game from ../docs.
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { ROOT, serve, launch, page, ready } from './lib.mjs';

const mode = process.argv[2] || 'check';
const BASE = join(ROOT, 'tests/baseline'), OUT = join(ROOT, 'tests/out');
mkdirSync(BASE, { recursive: true }); mkdirSync(OUT, { recursive: true });
const results = []; let failed = 0;
const ok = (name, cond, info = '') => { results.push([cond ? 'PASS' : 'FAIL', name, info]); if (!cond) failed++; console.log(cond ? '  ✓' : '  ✗', name, info ? `— ${info}` : ''); };

const srv = await serve(), browser = await launch();
const U = q => srv.url + '?' + q;

/* ---------- 1. world generation must be identical ---------- */
if (mode !== 'logic') {
  console.log('world');
  let layout = '';
  const p = await page(browser, U('preview&test&still=2&nohud&grass=4&q=low'), { onConsole: t => { if (t.startsWith('layout')) layout = t; } });
  await ready(p);
  const file = join(BASE, 'layout.json');
  if (mode === 'baseline') { writeFileSync(file, layout); ok('layout recorded', true); }
  else ok('world layout identical (sites, ponds, discoveries, vegetation, route)', layout === readFileSync(file, 'utf8'));
  ok('no errors while loading', p.errors.length === 0, p.errors.slice(0, 2).join(' | '));
  await p.close();
}

/* ---------- 2. rendering must be identical ---------- */
const VIEWS = {
  start: '', oldtree: 'x=102&z=672&yaw=0&pitch=0.15&t=11', hollow: 'x=212&z=-58&yaw=-1.5708&pitch=0.12&t=10',
  brindle: 'x=-150&z=-715&yaw=0.2&pitch=0.05&t=17.5', shrine: 'x=-25&z=-1246&yaw=0&pitch=0.1&t=16.8',
  aerial: 'x=0&z=900&y=260&yaw=0&pitch=-0.05&t=17.6', night: 't=23&weather=clear', storm: 'x=19&z=1250&yaw=0&pitch=0.15&t=14&weather=storm',
};
function diff(a, b) {
  const A = PNG.sync.read(a), B = PNG.sync.read(b); if (A.width !== B.width || A.height !== B.height) return { frac: 1, mean: 255 };
  let n = 0, sum = 0; for (let i = 0; i < A.data.length; i += 4) { const d = Math.max(Math.abs(A.data[i] - B.data[i]), Math.abs(A.data[i + 1] - B.data[i + 1]), Math.abs(A.data[i + 2] - B.data[i + 2])); sum += d; if (d > 8) n++; }
  return { frac: n / (A.width * A.height), mean: sum / (A.width * A.height) };
}
if (mode !== 'logic') {
  console.log('rendering');
  for (const [name, q] of Object.entries(VIEWS)) {
    const p = await page(browser, U(`preview&test&still=3&nohud&q=high&grass=2&${q}`));
    await ready(p); const png = await p.screenshot(); await p.close();
    writeFileSync(join(OUT, name + '.png'), png);
    const file = join(BASE, name + '.png');
    if (mode === 'baseline') { writeFileSync(file, png); ok(`view "${name}" recorded`, true); continue; }
    const d = diff(readFileSync(file), png);
    ok(`view "${name}" matches`, d.frac < 0.001 && d.mean < 0.3, `${(d.frac * 100).toFixed(3)}% pixels differ, mean ${d.mean.toFixed(3)}`);
  }
}

/* ---------- 3. gameplay ---------- */
if (mode !== 'baseline') {
  console.log('gameplay');
  const ev = (p, f, a) => p.evaluate(f, a);
  const settle = (f, timeout = 60000) => p.waitForFunction(f, null, { timeout, polling: 250 }).catch(() => {});
  let p = await page(browser, U('preview&nohud&grass=4&q=low'), { width: 480, height: 270 }); await ready(p);
  ok('the first journey is the valley', await ev(p, () => _game.world) === 'valley');
  let r = await ev(p, () => { const g = _game, b = g.berryBushes[0]; g.player.pos.set(b.x + 1.6, 0, b.z); const it = g.findInteract(); it.act(); return { lbl: it.label, berries: g.state.inv.berries }; });
  ok('gather berries', r.lbl === 'gather berries' && r.berries >= 4, JSON.stringify(r));
  r = await ev(p, () => { const g = _game; g.state.needs.food = 40; g.eat(); return { food: g.state.needs.food, bread: g.state.inv.bread }; });
  ok('eat bread', r.food === 70 && r.bread === 0, JSON.stringify(r));
  r = await ev(p, () => { const g = _game, f = g.berryBushes[0].forage, n = g.state.needs, v = g.state.inv, was = [n.food, n.water]; f.water = 3; v[f.id] = 4; n.food = 80; n.water = 50;
    g.eat(); delete f.water; const out = { food: n.food, water: n.water, left: v[f.id] }; [n.food, n.water] = was; return out; });
  ok('eat gathered food (generic forage, water if it has some)', r.food === 100 && r.water === 59 && r.left === 1, JSON.stringify(r));
  r = await ev(p, () => { const g = _game; g.state.needs.water = 40; g.drink(); return { water: g.state.needs.water, skin: g.state.inv.skin }; });
  ok('drink from waterskin', r.water === 68 && r.skin === 75, JSON.stringify(r));
  r = await ev(p, () => { const g = _game, w = g.WELLS[0]; g.player.pos.set(w.x + 2, 0, w.z); g.state.inv.skin = 0; const it = g.findInteract(); it.act(); return { skin: g.state.inv.skin }; });
  ok('fill at the well', r.skin === 100);
  r = await ev(p, () => { const g = _game, q = g.PONDS[0]; g.player.pos.set(q.x + q.r + 1, 0, q.z); g.state.inv.skin = 0; const it = g.findInteract(); it.act(); return { skin: g.state.inv.skin }; });
  ok('fill at a pond', r.skin === 100);
  r = await ev(p, () => { const g = _game; const out = g.POIS.map(q => { g.player.pos.set(q.x + 1.2, 0, q.z); const it = g.findInteract(); it && it.act(); return !!it; }); return { all: out.every(Boolean), found: g.state.found.length, n: g.POIS.length, bread: g.state.inv.bread, wood: g.state.inv.wood }; });
  ok('every discovery can be found', r.all && r.found === r.n && r.n === 13, JSON.stringify(r));
  ok('discovery rewards (loaf, firewood)', r.bread === 1 && r.wood === 2, JSON.stringify(r));
  await ev(p, () => { const g = _game; g.placeAtSite('oldtree'); g.state.gameMin = 20 * 60; g.rest(); });
  await settle(() => !_game.state.sleeping);
  r = await ev(p, () => { const g = _game; return { hour: (g.state.gameMin % 1440) / 60, last: g.state.lastSite, saved: !!localStorage.getItem('traveler.save.v2') }; });
  ok('rest at a safe place: sleep to 06:30 and save', r.hour >= 6.5 && r.hour < 6.6 && r.last === 'oldtree' && r.saved, JSON.stringify(r));
  r = await ev(p, () => { const s = JSON.parse(localStorage.getItem('traveler.save.v2') || '{}'); return { v: s.v, world: s.world, site: s.site, v1: !!localStorage.getItem('traveler.save.v1') }; });
  ok('the rest save records the world (v2, valley, no v1)', r.v === 2 && r.world === 'valley' && r.site === 'oldtree' && !r.v1, JSON.stringify(r));
  // camp
  await ev(p, () => { const g = _game; localStorage.clear(); g.player.pos.set(60, 30, 900); g.state.inv.wood = 0; g.makeCamp(); });
  r = await ev(p, () => _game.camp.on); ok('no camp without firewood', r === false);
  await ev(p, () => { const g = _game; g.state.inv.wood = 4; g.state.inv.berries = 6; g.state.inv.bread = 1; g.state.needs.food = 40; g.state.gameMin = 19 * 60; g.makeCamp(); });
  await settle(() => _game.camp.on && !_game.state.sleeping);
  r = await ev(p, () => { const g = _game; return { on: g.camp.on, wood: g.state.inv.wood, min: g.state.gameMin }; });
  ok('make camp (3 wood, 30 minutes)', r.on && r.wood === 1 && r.min >= 19.5 * 60 && r.min < 19.6 * 60, JSON.stringify(r));
  r = await ev(p, () => { const g = _game; g.player.pos.x = g.fire.x + 1.2; g.player.pos.z = g.fire.z; const it = g.findInteract(); const l = it && it.label; it && it.act(); return { l, food: g.state.needs.food, bread: g.state.inv.bread, berries: g.state.inv.berries }; });
  ok('cook a meal at the fire', r.l === 'cook a meal at the fire' && r.food === 100 && r.bread === 0 && r.berries === 4, JSON.stringify(r));
  r = await ev(p, () => { const g = _game, f = g.berryBushes[0].forage, n = g.state.needs, v = g.state.inv; f.water = 2; v[f.id] = 2; n.food = 60; n.water = 50;
    const it = g.findInteract(); it && it.act(); delete f.water; return { l: it && it.label, food: n.food, water: n.water, left: v[f.id] }; });
  ok('cook gathered food (generic forage, water if it has some)', r.l === 'cook a meal at the fire' && r.food === 80 && r.water === 54 && r.left === 0, JSON.stringify(r));
  r = await ev(p, () => { const g = _game; g.player.pos.x = g.camp.x + 30; const it = g.findInteract(); return it && it.label; });
  ok('walking away offers to pack up', r === 'pack up your camp and travel on', r);
  await ev(p, () => { const g = _game; g.player.pos.x = g.camp.x + 2; g.findInteract(); g.rest(); });
  await settle(() => !_game.state.sleeping);
  r = await ev(p, () => { const g = _game; return { on: g.camp.on, hour: (g.state.gameMin % 1440) / 60, saved: !!localStorage.getItem('traveler.save.v2') }; });
  ok('sleep at camp: morning, camp packed, no save', !r.on && r.hour >= 6.5 && r.hour < 6.6 && !r.saved, JSON.stringify(r));
  await ev(p, () => { const g = _game; g.state.inv.wood = 3; g.makeCamp(); });
  await settle(() => _game.camp.on && !_game.state.sleeping);
  r = await ev(p, () => { const g = _game; const was = g.camp.on; g.player.pos.x = g.camp.x + 50; g.findInteract(); return { was, now: g.camp.on }; });
  ok('camp packs itself up far away', r.was && !r.now, JSON.stringify(r));
  r = await ev(p, () => { const g = _game, q = g.route[200]; g.player.pos.set(q[0], 40, q[1]); g.player.yaw = Math.PI; g.toggleFollow(); return { on: g.follow.on, dir: g.follow.dir }; });
  ok('follow the path (facing south)', r.on && r.dir === -1, JSON.stringify(r));
  ok('no errors during gameplay checks', p.errors.length === 0, p.errors.slice(0, 2).join(' | '));
  await p.close();

  // pilgrim
  p = await page(browser, U('preview&nohud&grass=4&q=low&t=9'), { width: 320, height: 180 }); await ready(p);
  await ev(p, () => { const P = _game.pilgrim; P.active = true; P.t = 0.2; P.g.visible = true; });
  await p.waitForFunction(() => _game.pilgrim.g.position.lengthSq() > 1, null, { timeout: 120000 });
  await ev(p, () => { const g = _game, gp = g.pilgrim.g.position; let bi = 0, bd = 1e9; g.route.forEach((q, i) => { const d = Math.hypot(q[0] - gp.x, q[1] - gp.z); if (d < bd) { bd = d; bi = i; } });
    const q = g.route[Math.max(0, bi - 1)], dx = q[0] - gp.x, dz = q[1] - gp.z, l = Math.hypot(dx, dz); g.player.pos.set(gp.x + dx / l * 5 + 1.5, 30, gp.z + dz / l * 5); });
  await p.waitForTimeout(6000);
  r = await ev(p, () => { const g = _game, P = g.pilgrim, gp = P.g.position, dx = g.player.pos.x - gp.x, dz = g.player.pos.z - gp.z;
    return { greeted: P.greeted, waiting: P.wait > 0, facing: (Math.cos(P.g.rotation.y) * dx - Math.sin(P.g.rotation.y) * dz) / Math.hypot(dx, dz) }; });
  ok('pilgrim greets, stops and faces you', r.greeted && r.waiting && r.facing > 0.8, JSON.stringify(r));
  ok('no errors (pilgrim)', p.errors.length === 0, p.errors.slice(0, 2).join(' | '));
  await p.close();

  // cold at night on the exposed summit
  p = await page(browser, U('preview&nohud&grass=4&q=low&rate=120&t=23'), { width: 320, height: 180 }); await ready(p);
  await ev(p, () => { const g = _game, s = g.siteById.shrine; g.player.pos.set(s.x + 45, 300, s.z + 10); g.state.needs.warmth = 50; });
  await settle(() => _game.state.needs.warmth < 40, 90000);
  r = await ev(p, () => _game.state.needs.warmth);
  ok('warmth drains at night on the summit', r < 40, `warmth ${r.toFixed(1)}`);
  await p.close();

  // heat and shade: a clear noon with strong sun heats you past comfort; a tree's shadow keeps you cool; the fire never overheats you; heat can end the journey
  // (needs are stepped directly, a game minute at a time, so the checks do not depend on the frame rate)
  p = await page(browser, U('preview&nohud&grass=4&q=low&t=12&weather=clear'), { width: 320, height: 180 }); await ready(p);
  const at = (hour, w, mins = 120) => ev(p, ([hour, w, mins]) => { const g = _game; g.state.gameMin = Math.floor(g.state.gameMin / 1440) * 1440 + hour * 60; g.state.needs.warmth = w;
    for (let i = 0; i < mins; i++) { g.updateSky(); g.updateNeeds(1, 0.35); } return { w: g.state.needs.warmth, heatF: g.heatF, shade: g.shade, hi: g.TUNING.warmth.comfort[1], over: g.state.over }; }, [hour, w, mins]);
  await ev(p, () => { const g = _game; g.TUNING.warmth.sunHeat = 40;
    const q = g.route.find((q, i) => i > 60 && g.groundAt(q[0], q[1]) < 70 && !Object.values(g.siteById).some(s => Math.hypot(q[0] - s.x, q[1] - s.z) < s.r + 20) && g.shadeAt(q[0], q[1], g.groundAt(q[0], q[1]) + 1.2) === 0);
    g.player.pos.set(q[0], g.groundAt(q[0], q[1]), q[1]); });
  r = await at(12, 58);
  ok('a clear noon in open sun (strong sun heat) heats you above comfort', r.w > 70 && r.heatF > 0 && r.shade < 0.1, JSON.stringify(r));
  const open = r.w;
  r = await ev(p, () => { const g = _game; g.updateSky(); const s = g.sunDir, hl = Math.hypot(s.x, s.z); let best = null;
    for (const list of g.collGrid.values()) for (const c of list) if (!best && c.h > 5 && c.h < 12 && c.r < 0.7 && c.y < 70 && !Object.values(g.siteById).some(t => Math.hypot(c.x - t.x, c.z - t.z) < t.r + 20)) best = c;
    const x = best.x - s.x / hl * 1.6, z = best.z - s.z / hl * 1.6; g.player.pos.set(x, g.groundAt(x, z), z); return { shade: g.shadeAt(x, z, g.groundAt(x, z) + 1.2), tree: [Math.round(best.x), Math.round(best.z), best.h.toFixed(1)] }; });
  ok('standing in a tree\'s shadow is shade', r.shade > 0.5, JSON.stringify(r));
  r = await at(12, 58);
  ok('in the shade the same sun keeps you within comfort', r.shade > 0.5 && r.w <= r.hi && r.w < open, JSON.stringify({ ...r, open }));
  await ev(p, () => { const g = _game; g.state.gameMin = Math.floor(g.state.gameMin / 1440) * 1440 + 23 * 60; g.player.pos.x += 12; g.state.inv.wood = 3; g.makeCamp(); });
  await settle(() => _game.camp.on && !_game.state.sleeping);
  await ev(p, () => { const g = _game; g.player.pos.x = g.fire.x + 1.2; g.player.pos.z = g.fire.z; });
  r = await at(23, 30); const cold = r.w; r = await at(23, 64);
  ok('the fire warms you, but never above comfort', cold > 55 && cold <= r.hi && r.w <= r.hi, JSON.stringify({ ...r, cold }));
  await ev(p, () => { const g = _game; g.camp.on = false; g.fire.on = false; g.TUNING.warmth.sunHeat = 200; g.TUNING.faint.seconds = 2; g.player.pos.x += 30; });
  r = await at(12, 100, 20); await p.waitForFunction(() => /The heat was too much/.test(document.getElementById('card')?.textContent || ''), null, { timeout: 15000 }).catch(() => {});
  r = await ev(p, () => ({ over: _game.state.over, card: document.getElementById('card')?.textContent || '' }));
  ok('heat at 100 faints you and ends the journey', r.over && r.card.includes('The heat was too much for you.'), JSON.stringify({ over: r.over, card: r.card.slice(0, 80) }));
  ok('no errors (heat and shade)', p.errors.length === 0, p.errors.slice(0, 2).join(' | '));
  await ev(p, () => localStorage.clear()); await p.close();

  // journeys: choosing the next world, ringing the goal
  p = await page(browser, U('preview&nohud&grass=4&q=low'), { width: 320, height: 180 }); await ready(p);
  r = await ev(p, () => { const n = _game.nextWorld, V = ['valley', 'desert']; return { ids: _game.WORLD_IDS, first: n([], V), second: n(['valley'], V), r0: n(['valley', 'desert'], V, 0), r1: n(['valley', 'desert'], V, 0.99), replay: n(['valley', 'valley'], ['valley']) }; });
  ok('nextWorld: valley first, then an unwalked world, then any world', r.first === 'valley' && r.second === 'desert' && ['valley', 'desert'].includes(r.r0) && ['valley', 'desert'].includes(r.r1) && r.replay === 'valley' && r.ids.includes('valley'), JSON.stringify(r));
  r = await ev(p, () => { localStorage.clear(); const j = _game.journey; return { walked: j.walked, number: j.number }; });
  ok('a fresh journey is Journey 1 with nothing walked', r.walked.length === 0 && r.number === 1, JSON.stringify(r));
  r = await ev(p, () => { const g = _game; localStorage.setItem('traveler.save.v2', JSON.stringify({ v: 2, world: 'valley', site: 'oldtree' })); localStorage.setItem('traveler.suspend.v1', '{}'); g.finish();
    let next = null; try { next = JSON.parse(localStorage.getItem('traveler.next')); } catch {} return { walked: JSON.parse(localStorage.getItem('traveler.walked') || '[]'), next, ids: g.WORLD_IDS, save: !!localStorage.getItem('traveler.save.v2'), sus: !!localStorage.getItem('traveler.suspend.v1'), number: g.journey.number }; });
  ok('ringing the goal records the world, picks the next and clears the saves', r.walked.length === 1 && r.walked[0] === 'valley' && r.ids.includes(r.next) && !r.save && !r.sus && r.number === 2, JSON.stringify(r));
  await p.waitForFunction(() => /Your journey is complete/.test(document.getElementById('card')?.textContent || ''), null, { timeout: 15000 }).catch(() => {});
  r = await ev(p, () => document.getElementById('card')?.textContent || ''); ok('the end card says the journey is complete and names the next world', r.includes('Your journey is complete') && r.includes('the Long Sand'), r.slice(0, 120));
  ok('no errors (journeys)', p.errors.length === 0, p.errors.slice(0, 2).join(' | '));
  await ev(p, () => localStorage.clear()); await p.close();

  // controller, title → bag → map → pause (polled step by step)
  p = await page(browser, U('debug&q=low&grass=4'), { width: 1024, height: 640, init: () => {
    const gp = { id: 'test pad', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [gp]; window._pad = gp; } });
  await p.waitForSelector('#b-new', { timeout: 240000 }); await ev(p, () => localStorage.clear());
  const press = i => ev(p, i => { const g = _game; _pad.buttons[i].pressed = true; g.pollGamepad(0.016); _pad.buttons[i].pressed = false; g.pollGamepad(0.016);
    return { started: g.state.started, paused: g.state.paused, bag: g.bagOpen, map: document.getElementById('mapwrap').style.display }; }, i);
  r = await press(0); ok('controller A starts the journey', r.started && !r.paused, JSON.stringify(r));
  await p.waitForTimeout(1200);
  r = await press(1); ok('controller B opens the bag', r.bag);
  await ev(p, () => { _game.state.needs.food = 50; _game.state.inv.bread = 1; });
  await press(2); r = await ev(p, () => _game.state.needs.food); ok('controller X eats (in the bag)', r === 80, `food ${r}`);
  r = await press(1); ok('controller B closes the bag', !r.bag);
  r = await press(8); ok('controller View opens the map', r.map === 'flex');
  r = await press(0); ok('controller A closes the map', r.map === 'none');
  r = await press(9); ok('controller Start pauses', r.paused);
  r = await press(0); ok('controller A resumes', !r.paused);
  r = await ev(p, () => { const g = _game, y0 = g.player.yaw; _pad.axes[2] = 1; for (let i = 0; i < 30; i++) g.pollGamepad(0.033); _pad.axes[2] = 0; g.pollGamepad(0.033); return y0 - g.player.yaw; });
  ok('right stick turns the view', r > 2, r.toFixed(2));
  // interruption save → resume
  await ev(p, () => { const g = _game; g.player.pos.set(150, 30, 900); g.player.yaw = 1.2; g.state.inv.wood = 3; g.state.inv.berries = 5; g.makeCamp(); });
  await settle(() => _game.camp.on && !_game.state.sleeping);
  await ev(p, () => window.dispatchEvent(new Event('pagehide')));
  r = await ev(p, () => { try { return JSON.parse(localStorage.getItem('traveler.suspend.v1')); } catch { return null; } }); ok('closing the app writes the interruption save (in the valley)', !!r && r.world === 'valley', JSON.stringify(r)?.slice(0, 80));
  await settle(() => _game.samples.length >= 15, 90000);
  r = await ev(p, () => _game.samples.length); ok('all 15 recordings load', r === 15, `${r} loaded`);
  ok('no errors (controller, sound)', p.errors.length === 0, p.errors.slice(0, 2).join(' | '));
  await p.goto(U('debug&q=low&grass=4')); await p.waitForSelector('#b-cont', { timeout: 240000 });
  r = await p.textContent('#b-cont'); ok('title offers "Resume where you left off"', r === 'Resume where you left off', r);
  await p.click('#b-cont'); await p.waitForTimeout(1500);
  r = await ev(p, () => { const g = _game; return { x: Math.round(g.player.pos.x), z: Math.round(g.player.pos.z), camp: g.camp.on, berries: g.state.inv.berries, left: !!localStorage.getItem('traveler.suspend.v1') }; });
  ok('resume restores position, camp and inventory; the interruption save is used up', r.x === 150 && r.z === 900 && r.camp && r.berries === 5 && !r.left, JSON.stringify(r));
  await p.close();

  // old saves carry over; the title counts journeys
  p = await page(browser, U('debug&q=low&grass=4'), { width: 320, height: 180 }); await p.waitForSelector('#b-new', { timeout: 240000 });
  await ev(p, () => { localStorage.clear(); localStorage.setItem('traveler.save.v1', JSON.stringify({ v: 1, gameMin: 1800, needs: { food: 60, water: 60, warmth: 70 }, inv: { bread: 1, berries: 2, wood: 0, skin: 80 }, dist: 900, site: 'oldtree', found: [], seen: {}, baskets: [-1, -1], pilgrim: false })); });
  await p.goto(U('debug&q=low&grass=4')); await p.waitForSelector('#b-cont', { timeout: 240000 }).catch(() => {});
  r = await ev(p, () => { const s = JSON.parse(localStorage.getItem('traveler.save.v2') || '{}'); return { btn: document.getElementById('b-cont')?.textContent, v: s.v, world: s.world, site: s.site, v1: !!localStorage.getItem('traveler.save.v1') }; });
  ok('a v1 save migrates to v2 in the valley', r.btn === 'Continue from the Old Tree' && r.v === 2 && r.world === 'valley' && r.site === 'oldtree' && !r.v1, JSON.stringify(r));
  await ev(p, () => { localStorage.clear(); localStorage.setItem('traveler.walked', '["valley"]'); });
  await p.goto(U('debug&q=low&grass=4')); await p.waitForSelector('#b-new', { timeout: 240000 });
  r = await ev(p, () => ({ card: document.getElementById('card')?.textContent || '', walked: !!document.querySelector('#card .walked, .walked'), world: _game.world }));
  ok('the title shows "Journey 2" and the walked worlds', r.card.includes('Journey 2') && r.walked && r.world === 'desert', JSON.stringify({ ...r, card: r.card.slice(0, 120) }));
  ok('no errors (migration, title)', p.errors.length === 0, p.errors.slice(0, 2).join(' | '));
  await ev(p, () => localStorage.clear()); await p.close();
}

await browser.close(); srv.close();
writeFileSync(join(OUT, 'results.txt'), results.map(r => r.join('\t')).join('\n'));
console.log(failed ? `\n${failed} FAILED of ${results.length}` : `\nall ${results.length} passed`);
process.exit(failed ? 1 : 0);
