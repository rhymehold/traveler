// Traveler regression tests.
//   node run.mjs baseline   → record the current world layouts (valley, desert) and screenshots as the reference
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
  // the desert: the same layout line, plus where its pools, wells, discoveries, forage and firewood fell (all from the desert's own rand() sequence)
  layout = '';
  const d = await page(browser, U('world=desert&preview&test&still=2&nohud&grass=4&q=low'), { onConsole: t => { if (t.startsWith('layout')) layout = t; } });
  await ready(d);
  layout += '\n' + JSON.stringify(await d.evaluate(() => { const g = _game, R = v => Math.round(v * 10) / 10, hosts = {}; g.berryBushes.forEach(b => (hosts[b.forage.id] ||= []).push([R(b.x), R(b.z)]));
    return { world: g.world, ponds: g.PONDS.map(q => [R(q.x), R(q.z), q.r]), wells: g.WELLS.map(w => [R(w.x), R(w.z)]), pois: g.POIS.map(q => [q.id, R(q.x), R(q.z), R(q.rot ?? 0)]), hosts, wood: g.WOOD.map(w => [R(w.x), R(w.z)]),
      route: g.route.length, routeEnds: [g.route[0], g.route[g.route.length - 1]].map(q => q.map(R)), colliders: [...g.collGrid.values()].reduce((n, l) => n + l.length, 0) }; }));
  const dfile = join(BASE, 'layout_desert.json');
  if (mode === 'baseline') { writeFileSync(dfile, layout); ok('desert layout recorded', true); }
  else ok('desert layout identical (sites, pools, wells, discoveries, forage, firewood, route)', existsSync(dfile) && layout === readFileSync(dfile, 'utf8'));
  ok('no errors while loading the desert', d.errors.length === 0, d.errors.slice(0, 2).join(' | '));
  await d.close();
}

/* ---------- 2. rendering must be identical ---------- */
const VIEWS = {
  start: '', oldtree: 'x=102&z=672&yaw=0&pitch=0.15&t=11', hollow: 'x=212&z=-58&yaw=-1.5708&pitch=0.12&t=10',
  brindle: 'x=-150&z=-715&yaw=0.2&pitch=0.05&t=17.5', shrine: 'x=-25&z=-1246&yaw=0&pitch=0.1&t=16.8',
  aerial: 'x=0&z=900&y=260&yaw=0&pitch=-0.05&t=17.6', night: 't=23&weather=clear', storm: 'x=19&z=1250&yaw=0&pitch=0.15&t=14&weather=storm',
  // the desert. Each view stands off the path and avoids the hours of the first-time hints (noon 11–14, dusk 18.6–19, night after 19.6 and before 4),
  // whose toasts show even with nohud. The glare needs the sun on screen, so the corridor is mid-morning (at noon the sun is ~76° up).
  desert_oasis: 'world=desert&x=-12&z=1268&yaw=-1.35&pitch=0.05&t=6.2', desert_corridor: 'world=desert&x=104&z=600&yaw=-1.85&pitch=0.3&t=9.5&weather=clear',
  desert_mesas: 'world=desert&x=30&z=860&yaw=-1.4&pitch=0.06&t=18&weather=clear', desert_temple: 'world=desert&x=-31&z=-1182&yaw=0.3&pitch=0.2&t=16&weather=clear',
  desert_storm: 'world=desert&x=15&z=-200&yaw=0&pitch=0.05&t=14&weather=storm', desert_stars: 'world=desert&x=-40&z=1180&yaw=0.2&pitch=0.6&t=4.3&weather=clear',
  desert_beyond: 'world=desert&x=-900&z=600&y=12&yaw=-1.4&pitch=0&t=16.5&weather=clear',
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

  /* ---- the desert (?world=desert) ---- */
  // heat, shade, night cold and thirst (needs stepped directly, as above), water, forage, discoveries, the rest save, the endless sand, the goal
  p = await page(browser, U('world=desert&preview&nohud&grass=4&q=low&t=12&weather=clear'), { width: 320, height: 180 }); await ready(p);
  ok('?world=desert loads the desert', await ev(p, () => _game.world) === 'desert');
  const dat = (hour, w, mins = 120) => ev(p, ([hour, w, mins]) => { const g = _game; g.state.gameMin = Math.floor(g.state.gameMin / 1440) * 1440 + hour * 60; g.state.needs.warmth = w; g.state.needs.water = 100;
    for (let i = 0; i < mins; i++) { g.updateSky(); g.updateNeeds(1, 0.35); } const o = { w: +g.state.needs.warmth.toFixed(1), heatF: +g.heatF.toFixed(2), shade: +g.shade.toFixed(2), lo: g.TUNING.warmth.comfort[0], hi: g.TUNING.warmth.comfort[1], drank: +(100 - g.state.needs.water).toFixed(2) };
    g.state.needs.water = 100; return o; }, [hour, w, mins]);
  const openSun = () => ev(p, () => { const g = _game; g.updateSky();
    const q = g.route.find((q, i) => i > 60 && !Object.values(g.siteById).some(s => Math.hypot(q[0] - s.x, q[1] - s.z) < s.r + 20) && g.shadeAt(q[0], q[1], g.groundAt(q[0], q[1]) + 1.2) === 0);
    g.player.pos.set(q[0], g.groundAt(q[0], q[1]), q[1]); return q.map(Math.round); });
  let spot = await openSun(); r = await dat(12, 58); const dOpen = r;
  ok('desert: noon in the open sun heats you well above comfort', r.w > r.hi + 10 && r.heatF > 0 && r.shade < 0.1, JSON.stringify({ ...r, spot }));
  r = await ev(p, () => { const g = _game; g.updateSky(); const s = g.sunDir, hl = Math.hypot(s.x, s.z); let best = null;   // the noon shadow of something tall (a palm, a dead tree), out in the wild
    for (const list of g.collGrid.values()) for (const c of list) if (!best && c.h > 4 && !Object.values(g.siteById).some(t => Math.hypot(c.x - t.x, c.z - t.z) < t.r + 20)) {
      const x = c.x - s.x / hl * (c.r + 0.6), z = c.z - s.z / hl * (c.r + 0.6); if (g.shadeAt(x, z, g.groundAt(x, z) + 1.2) > 0.9) best = { c, x, z }; }
    if (!best) return { shade: 0 }; g.player.pos.set(best.x, g.groundAt(best.x, best.z), best.z); return { shade: g.shadeAt(best.x, best.z, g.groundAt(best.x, best.z) + 1.2), at: [Math.round(best.c.x), Math.round(best.c.z), +best.c.h.toFixed(1)] }; });
  ok('desert: a shadow out in the wild is deep shade', r.shade > 0.9, JSON.stringify(r));
  r = await dat(12, 58); ok('desert: in deep shade the same noon stays within comfort', r.shade > 0.9 && r.w <= r.hi && r.w < dOpen.w - 10, JSON.stringify({ ...r, open: dOpen.w }));
  r = await ev(p, () => { const g = _game, S = g.siteById.serai; g.player.pos.set(S.x, g.groundAt(S.x, S.z), S.z); return g.shadeAt(S.x, S.z, g.groundAt(S.x, S.z) + 1.2); });
  const seraiShade = r; r = await dat(12, 58);
  ok('desert: under the caravanserai\'s cover it is shade and stays within comfort', seraiShade === 1 && r.shade > 0.9 && r.w <= r.hi, JSON.stringify({ ...r, seraiShade }));
  await openSun(); r = await dat(1, 50, 240); ok('desert: at night in the open, warmth falls below comfort', r.w < r.lo, JSON.stringify(r));
  const hot = await dat(12, 90, 60), cool = await dat(8, 50, 60);
  ok('desert: heat drinks your water (noon in the sun vs the cool morning)', hot.heatF > 0.5 && hot.drank > cool.drank * 1.5, JSON.stringify({ hot: [hot.w, hot.drank], cool: [cool.w, cool.drank] }));
  r = await ev(p, () => { const g = _game, w = g.WELLS[0]; g.player.pos.set(w.x + 2, 0, w.z); g.state.inv.skin = 0; g.state.needs.water = 30; const it = g.findInteract(); it && it.act(); return { l: it && it.label, skin: g.state.inv.skin, water: g.state.needs.water }; });
  ok('desert: drink at the oasis well (water and waterskin full)', r.skin === 100 && r.water === 100, JSON.stringify(r));
  r = await ev(p, () => { const g = _game, q = g.PONDS[0]; g.player.pos.set(q.x + q.r + 1, 0, q.z); g.state.inv.skin = 0; g.state.needs.water = 30; const it = g.findInteract(); it && it.act(); return { l: it && it.label, skin: g.state.inv.skin, water: g.state.needs.water }; });
  ok('desert: drink at the oasis pool', r.skin === 100 && r.water === 100, JSON.stringify(r));
  r = await ev(p, () => { const g = _game, b = g.berryBushes.find(b => b.forage.id === 'pears' && b.has), v = g.state.inv, n = g.state.needs; g.player.pos.set(b.x + 0.4, 0, b.z); v.pears = 0; v.dates = 0; v.bread = 0;
    const it = g.findInteract(), l = it && it.label; it && it.act(); const got = v.pears; n.food = 50; n.water = 50; g.eat(); return { l, got, food: n.food, water: n.water, left: v.pears, has: b.has }; });
  ok('desert: pick cactus fruit, and eating it gives food and water', r.l === 'pick cactus fruit' && r.got >= 2 && r.got <= 3 && r.food === 50 + r.got * 6 && r.water === 50 + r.got * 5 && r.left === 0 && !r.has, JSON.stringify(r));
  r = await ev(p, () => { const g = _game, b = g.berryBushes.find(b => b.forage.id === 'dates' && b.has), v = g.state.inv; g.player.pos.set(b.x + 0.4, 0, b.z); v.dates = 0; const it = g.findInteract(), l = it && it.label; it && it.act(); return { l, got: v.dates }; });
  ok('desert: pick dates from an oasis palm', r.l === 'pick dates' && r.got >= 4 && r.got <= 7, JSON.stringify(r));
  r = await ev(p, () => { const g = _game, n = g.state.needs, v = g.state.inv, J = g.POIS.find(q => q.id === 'jars'); g.player.pos.set(J.x + 1.2, 0, J.z); n.water = 50; v.skin = 50;
    const it = g.findInteract(), l = typeof it.label === 'function' ? it.label() : it.label; it.act(); const a = [n.water, v.skin]; it.act(); return { l, a, b: [n.water, v.skin] }; });
  ok('desert: the sealed jar gives water once (+15 water, +15 skin)', r.l === 'look closer' && r.a[0] === 65 && r.a[1] === 65 && r.b[0] === 65 && r.b[1] === 65, JSON.stringify(r));
  r = await ev(p, () => { const g = _game, v = g.state.inv, B = g.POIS.find(q => q.id === 'bones'); v.pears = 0; g.player.pos.set(B.x + 1.2, 0, B.z); const it = g.findInteract(); it.act(); const a = v.pears; it.act(); return { a, b: v.pears }; });
  ok('desert: the cactus by the bones gives one fruit, once', r.a === 1 && r.b === 1, JSON.stringify(r));
  r = await ev(p, () => { const g = _game, m0 = g.state.gameMin, P = g.POIS.find(q => q.id === 'painting'); g.player.pos.set(P.x + 1.2, 0, P.z); g.findInteract().act(); return Math.round(g.state.gameMin - m0); });
  ok('desert: resting in the shade of the painted ledge passes 20 minutes', r === 20, `${r} min`);
  r = await ev(p, () => { const g = _game; const out = g.POIS.map(q => { g.player.pos.set(q.x + 1.2, 0, q.z); const it = g.findInteract(); it && it.act(); return !!it; }); return { all: out.every(Boolean), found: g.state.found.length, n: g.POIS.length }; });
  ok('desert: every discovery can be found', r.all && r.found === r.n && r.n === 8, JSON.stringify(r));
  await ev(p, () => { const g = _game; localStorage.clear(); g.placeAtSite('ilvesh'); g.state.gameMin = Math.floor(g.state.gameMin / 1440) * 1440 + 20 * 60; g.rest(); });
  await settle(() => !_game.state.sleeping);
  r = await ev(p, () => { const s = JSON.parse(localStorage.getItem('traveler.save.v2') || '{}'); return { v: s.v, world: s.world, site: s.site, hour: +((_game.state.gameMin % 1440) / 60).toFixed(2) }; });
  ok('desert: resting at the oasis of Ilvesh saves the journey in the desert', r.v === 2 && r.world === 'desert' && r.site === 'ilvesh' && r.hour >= 6.5 && r.hour < 6.6, JSON.stringify(r));
  // the endless sand: the ground is continuous across the bounds (no seam at the edge, no jumps along lines through it); walking and camping 2 km out
  r = await ev(p, () => { const g = _game, B = { x0: -600, z0: -1400, x1: 600, z1: 1400 }; let step = 0, at = null, seam = 0;
    const line = (x0, z0, x1, z1) => { let prev = null; for (let i = 0; i <= 800; i++) { const x = x0 + (x1 - x0) * i / 800, z = z0 + (z1 - z0) * i / 800, h = g.groundAt(x, z); if (prev !== null && Math.abs(h - prev) > step) { step = Math.abs(h - prev); at = [Math.round(x), Math.round(z)]; } prev = h; } };
    line(500, 37, 700, 37); line(-500, -201, -700, -201); line(13, 1300, 13, 1500); line(-71, -1300, -71, -1500); line(550, 1350, 650, 1450);
    for (let k = -1300; k <= 1300; k += 100) seam = Math.max(seam, Math.abs(g.groundAt(B.x1 - 0.01, k) - g.groundAt(B.x1 + 0.01, k)), Math.abs(g.groundAt(B.x0 + 0.01, k) - g.groundAt(B.x0 - 0.01, k)));
    for (let k = -500; k <= 500; k += 100) seam = Math.max(seam, Math.abs(g.groundAt(k, B.z1 - 0.01) - g.groundAt(k, B.z1 + 0.01)), Math.abs(g.groundAt(k, B.z0 + 0.01) - g.groundAt(k, B.z0 - 0.01)));
    return { step: +step.toFixed(3), at, seam: +seam.toFixed(4) }; });
  ok('desert: the ground is continuous across the bounds (largest 25 cm step, seam at the edge)', r.step < 0.6 && r.seam < 0.05, JSON.stringify(r));
  await ev(p, () => { const g = _game; g.player.pos.set(2600, g.groundAt(2600, 0), 0); g.player.yaw = -Math.PI / 2; window._m0 = g.state.gameMin;
    window._walk = setInterval(() => { const P = g.player.pos; P.x += 1.5; P.y = Math.max(P.y, g.groundAt(P.x, P.z)); }, 50); });
  await p.waitForTimeout(5000);
  r = await ev(p, () => { clearInterval(window._walk); const g = _game, P = g.player.pos; return { x: Math.round(P.x), y: +P.y.toFixed(2), gy: +g.groundAt(P.x, P.z).toFixed(2), out: Math.round(g.edgeOut(P.x, P.z)), ran: g.state.gameMin > window._m0 }; });
  ok('desert: walking 2 km beyond the bounds keeps running, on the sand', r.out > 1900 && r.y >= r.gy - 0.01 && r.ran, JSON.stringify(r));
  await ev(p, () => { const g = _game, P = g.player.pos, sl = (x, z) => Math.hypot(g.groundAt(x + 2, z) - g.groundAt(x - 2, z), g.groundAt(x, z + 2) - g.groundAt(x, z - 2)) / 4;
    for (let k = 0; k < 400; k++) { const x = P.x + k * 3, fx = x - Math.sin(g.player.yaw) * 2.5; if (sl(x, P.z) < 0.15 && sl(fx, P.z) < 0.15) { P.set(x, g.groundAt(x, P.z), P.z); break; } }
    g.state.inv.wood = 3; g.makeCamp(); });
  await settle(() => _game.camp.on && !_game.state.sleeping, 30000);
  r = await ev(p, () => { const g = _game; return { on: g.camp.on, wood: g.state.inv.wood, out: Math.round(g.edgeOut(g.camp.x, g.camp.z)) }; });
  ok('desert: make camp 2 km out in the endless sand', r.on && r.wood === 0 && r.out > 1900, JSON.stringify(r));
  await ev(p, () => { const g = _game; g.player.pos.x = g.camp.x + 60; g.findInteract(); });
  r = await ev(p, () => { const g = _game, it = g.interactables.find(i => i.label === 'pour your water into the spring'); if (!it) return {}; g.player.pos.set(it.x + it.r + 0.8, 0, it.z); const f = g.findInteract(); return { l: f && (typeof f.label === 'function' ? f.label() : f.label) }; });
  ok('desert: at the temple basin you can pour your water into the spring', r.l === 'pour your water into the spring', JSON.stringify(r));
  r = await ev(p, () => { localStorage.clear(); const g = _game; g.findInteract().act(); return { done: g.state.done, walked: JSON.parse(localStorage.getItem('traveler.walked') || '[]'), next: _game.nextWorld(['valley']) }; });
  await p.waitForFunction(() => /home again/.test(document.getElementById('card')?.textContent || ''), null, { timeout: 15000 }).catch(() => {});
  const dcard = await ev(p, () => document.getElementById('card')?.textContent || '');
  ok('desert: pouring it ends the journey, records the desert and shows its end card', r.done && r.walked.includes('desert') && dcard.includes('The water you carried is home again'), JSON.stringify(r) + ' ' + dcard.slice(0, 60));
  ok('nextWorld([\'valley\']) is the desert', r.next === 'desert', r.next);
  ok('no errors (desert gameplay)', p.errors.length === 0, p.errors.slice(0, 2).join(' | '));
  await ev(p, () => localStorage.clear()); await p.close();
  // the scripted sandstorm (day 2, 11:00): the weather word and its toast; then a day of hours without errors. Standing off the path in Tamaret, so no hint toast is queued first.
  p = await page(browser, U('world=desert&preview&nohud&grass=4&q=low&t=10.9&x=-20&z=1240'), { width: 320, height: 180 }); await ready(p);
  await ev(p, () => { _game.state.gameMin = 1440 + 11 * 60 + 1; });
  await p.waitForFunction(() => _game.wName === 'storm' && /sandstorm/.test(document.getElementById('hud')?.textContent || '') && /sandstorm/.test(document.getElementById('toast')?.textContent || ''), null, { timeout: 30000, polling: 250 }).catch(() => {});
  r = await ev(p, () => ({ w: _game.wName, hud: document.getElementById('hud').textContent, toast: document.getElementById('toast').textContent }));
  ok('desert: the storm is a sandstorm (weather word and toast)', r.w === 'storm' && /· sandstorm/.test(r.hud) && r.toast.includes('A sandstorm is coming'), JSON.stringify(r));
  for (const h of [0, 3, 6, 9, 12, 15, 18, 21]) { await ev(p, h => { const g = _game; g.state.gameMin = 2 * 1440 + h * 60; g.state.needs.food = g.state.needs.water = 90; g.state.needs.warmth = 50; }, h); await p.waitForTimeout(2500); }
  r = await ev(p, () => Math.floor(_game.state.gameMin / 60) % 24);
  ok('no errors in the desert through a day of hours and weathers', p.errors.length === 0 && r === 21, p.errors.slice(0, 2).join(' | ') || `ended at ${r}h`);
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
