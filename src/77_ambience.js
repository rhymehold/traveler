
/* ============================ recorded sounds (CC0, see assets/audio/SOURCES.md) ============================ */
// Real recordings for birds, crickets, the owl and footsteps. The values are each file's measured loudness (RMS),
// used to level them against each other. If they can't be loaded (e.g. traveler.html opened from disk), the synthesized versions play instead.
const SND_BASE = 'assets/audio/';
const SND = { birds_forest: 0.0351, birds_chaffinch: 0.0521, birds_blackbird: 0.0575, birds_chiffchaff: 0.065, birds_dawn: 0.0525, crickets: 0.0717, owl: 0.0898,
  step_grass1: 0.1212, step_grass2: 0.0649, step_grass3: 0.0725, step_grass4: 0.0696, step_gravel1: 0.0323, step_gravel2: 0.0548, step_gravel3: 0.0497, step_gravel4: 0.0521 };
const buf = {};
let samplesRequested = false;
function loadSamples() {
  if (samplesRequested || !audio || location.protocol === 'file:') return; samplesRequested = true;
  for (const n of Object.keys(SND)) fetch(SND_BASE + n + '.mp3').then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status))
    .then(a => audio.ctx.decodeAudioData(a)).then(b => { buf[n] = b; }).catch(() => { });
}
const BIRD_BEDS = ['birds_forest', 'birds_chaffinch', 'birds_blackbird', 'birds_chiffchaff'];
const haveBirds = () => BIRD_BEDS.some(n => buf[n]);
function playSample(name, { gain = 1, rate = 1, pan = 0, lowpass = 0, fadeIn = 0, out } = {}) {
  const ctx = audio.ctx, src = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(), t = ctx.currentTime + 0.01;
  src.buffer = buf[name]; src.playbackRate.value = rate; p.pan.value = pan;
  const level = gain * 0.05 / SND[name];
  if (fadeIn) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + fadeIn); } else g.gain.value = level;
  let node = src; if (lowpass) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lowpass; src.connect(f); node = f; }
  node.connect(g).connect(p).connect(out || amb.bus); src.start(t);
  return src;
}
// Long recordings are laid end to end with a few seconds of overlap, so there is never a loop seam.
function bedLayer(bus) { return { bus, next: 0, last: '' }; }
function runBed(layer, names, dawnName) {
  const t = audio.ctx.currentTime; if (t < layer.next) return;
  let pool = names.filter(n => buf[n] && n !== layer.last); if (!pool.length) pool = names.filter(n => buf[n]); if (!pool.length) return;
  let name = pool[Math.floor(Math.random() * pool.length)];
  if (dawnName && buf[dawnName] && Math.random() < 0.6) name = dawnName;
  const rate = 0.97 + Math.random() * 0.06;
  playSample(name, { gain: 0.85 + Math.random() * 0.3, rate, pan: (Math.random() * 2 - 1) * 0.5, fadeIn: 1.5, out: layer.bus });
  layer.last = name; layer.next = t + buf[name].duration / rate - 3.5;
}

/* ============================ ambient sound (synthesized) ============================ */
function panFor(x, z) {   // stereo position of a world point relative to where the player is looking
  const dx = x - player.pos.x, dz = z - player.pos.z, rx = -Math.cos(player.yaw), rz = Math.sin(player.yaw);
  return clamp(-(dx * rx + dz * rz) / (Math.hypot(dx, dz) + 1e-3), -1, 1) * 0.85;
}
const distGain = (d, ref = 12) => 1 / (1 + (d / ref) * (d / ref));
const amb = {
  ready: false,
  init() {
    if (this.ready || !audio) return; this.ready = true;
    const ctx = audio.ctx;
    this.bus = ctx.createGain(); this.bus.connect(audio.master);
    // water lapping: brown noise through a slowly wandering bandpass
    const src = ctx.createBufferSource(); src.buffer = noiseBuf(ctx, 5, true); src.loop = true;
    this.lapF = ctx.createBiquadFilter(); this.lapF.type = 'bandpass'; this.lapF.frequency.value = 420; this.lapF.Q.value = 0.9;
    this.lapG = ctx.createGain(); this.lapG.gain.value = 0; src.connect(this.lapF).connect(this.lapG).connect(this.bus); src.start();
    // crickets: a high tone gated by two rhythms
    const osc = ctx.createOscillator(); osc.frequency.value = 4350;
    const pulse = ctx.createGain(); pulse.gain.value = 0.5; const lfo = ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 27; const lfoG = ctx.createGain(); lfoG.gain.value = 0.5; lfo.connect(lfoG).connect(pulse.gain);
    const chirp = ctx.createGain(); chirp.gain.value = 0.5; const lfo2 = ctx.createOscillator(); lfo2.type = 'square'; lfo2.frequency.value = 1.3; const lfo2G = ctx.createGain(); lfo2G.gain.value = 0.5; lfo2.connect(lfo2G).connect(chirp.gain);
    this.crickG = ctx.createGain(); this.crickG.gain.value = 0;
    osc.connect(pulse).connect(chirp).connect(this.crickG).connect(this.bus); osc.start(); lfo.start(); lfo2.start();
    // the Listening Stone's hum
    this.humG = ctx.createGain(); this.humG.gain.value = 0; this.humG.connect(this.bus);
    // buses for the recorded beds
    this.birdG = ctx.createGain(); this.birdG.gain.value = 0; this.birdG.connect(this.bus); this.birdBed = bedLayer(this.birdG);
    this.crickBedG = ctx.createGain(); this.crickBedG.gain.value = 0; this.crickBedG.connect(this.bus); this.crickBed = bedLayer(this.crickBedG);
    loadSamples();
    for (const [f, a] of [[98, 0.6], [147, 0.3], [196, 0.12]]) { const o = ctx.createOscillator(); o.frequency.value = f; const g = ctx.createGain(); g.gain.value = a; o.connect(g).connect(this.humG); o.start(); }
  },
  voice(pan, gain, lowpass) {   // a short-lived output chain: gain → (lowpass) → pan → bus
    const ctx = audio.ctx, g = ctx.createGain(), p = ctx.createStereoPanner(); p.pan.value = pan; g.gain.value = 0;
    if (lowpass) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lowpass; g.connect(f).connect(p); } else g.connect(p);
    p.connect(this.bus); return g;
  },
  tone(out, t0, dur, f0, f1, peak, type = 'sine') {
    const ctx = audio.ctx, o = ctx.createOscillator(), e = ctx.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(Math.max(f1, 20), t0 + dur);
    e.gain.setValueAtTime(0.0001, t0); e.gain.exponentialRampToValueAtTime(peak, t0 + Math.min(0.015, dur * 0.3)); e.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(e).connect(out); o.start(t0); o.stop(t0 + dur + 0.02);
  },
  bird() {
    if (!this.ready || audio.muted) return;
    const ctx = audio.ctx, far = Math.random(), out = this.voice((Math.random() * 2 - 1) * 0.9, 0, far > 0.6 ? 2500 : 0), t = ctx.currentTime + 0.02;
    out.gain.value = 0.05 * (1 - far * 0.75); const kind = Math.floor(Math.random() * 5);
    if (kind === 0) { const n = 2 + Math.floor(Math.random() * 3), f = 3000 + Math.random() * 1200; for (let i = 0; i < n; i++) this.tone(out, t + i * 0.13, 0.07, f, f * 1.25, 0.8); }
    else if (kind === 1) { const f = 2600 + Math.random() * 800; for (let i = 0; i < 10; i++) this.tone(out, t + i * 0.055, 0.04, i % 2 ? f : f * 1.18, f * 1.1, 0.6); }
    else if (kind === 2) { const f = 1700 + Math.random() * 500; this.tone(out, t, 0.28, f, f * 0.85, 0.7); this.tone(out, t + 0.34, 0.3, f * 1.12, f * 0.9, 0.6); }
    else if (kind === 3) { const f = 380 + Math.random() * 60; out.gain.value *= 0.8; for (let i = 0; i < 3; i++) this.tone(out, t + i * 0.42 + (i > 1 ? 0.15 : 0), 0.32, f * (i === 1 ? 1.06 : 1), f * 0.96, 0.7); }
    else { let tt = t; for (let i = 0; i < 6; i++) { const f = 2200 + Math.random() * 2200, d = 0.05 + Math.random() * 0.09; this.tone(out, tt, d, f, f * (0.8 + Math.random() * 0.5), 0.6); tt += d + 0.02; } }
  },
  owl() {
    if (!this.ready || audio.muted) return;
    if (buf.owl) { playSample('owl', { gain: 0.5, pan: (Math.random() * 2 - 1) * 0.8, lowpass: 2400, rate: 0.96 + Math.random() * 0.08 }); return; }
    const out = this.voice((Math.random() * 2 - 1) * 0.8, 0, 900), t = audio.ctx.currentTime + 0.02; out.gain.value = 0.07;
    this.tone(out, t, 0.45, 390, 360, 0.8); this.tone(out, t + 0.75, 0.2, 380, 370, 0.6); this.tone(out, t + 1.0, 0.55, 385, 340, 0.7);
  },
  plip(d, pan, k = 1) {
    if (!this.ready || audio.muted) return; const g = distGain(d, 10) * k; if (g < 0.02) return;
    const out = this.voice(pan, 0), t = audio.ctx.currentTime + 0.01, f = 500 + Math.random() * 500; out.gain.value = 0.06 * g;
    this.tone(out, t, 0.09, f, f * 2.4, 0.8); if (k > 1) burst(900, 'bandpass', 0.025 * g, 0.25, 1.5);
  },
  chime(d, pan) {
    if (!this.ready || audio.muted) return; const g = distGain(d, 14); if (g < 0.03) return;
    const out = this.voice(pan, 0), t = audio.ctx.currentTime + 0.01, f = [880, 988, 1175, 1319, 1568, 1760][Math.floor(Math.random() * 6)]; out.gain.value = 0.05 * g;
    this.tone(out, t, 2.4, f, f * 0.998, 0.6); this.tone(out, t, 1.4, f * 2.76, f * 2.75, 0.18);
  },
  baa(d, pan) {
    if (!this.ready || audio.muted) return; const g = distGain(d, 12); if (g < 0.04) return;
    const ctx = audio.ctx, out = this.voice(pan, 0, 1800), t = ctx.currentTime + 0.02, o = ctx.createOscillator(), e = ctx.createGain(), vib = ctx.createOscillator(), vg = ctx.createGain();
    out.gain.value = 0.06 * g; o.type = 'sawtooth'; const f = 260 + Math.random() * 90; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 0.9, t + 0.7);
    vib.frequency.value = 7; vg.gain.value = f * 0.05; vib.connect(vg).connect(o.frequency);
    const form = ctx.createBiquadFilter(); form.type = 'bandpass'; form.frequency.value = 900; form.Q.value = 2;
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(0.9, t + 0.06); e.gain.setValueAtTime(0.9, t + 0.45); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
    o.connect(form).connect(e).connect(out); o.start(t); vib.start(t); o.stop(t + 0.8); vib.stop(t + 0.8);
  },
  tinkle(d, pan) {
    if (!this.ready || audio.muted) return; const g = distGain(d, 10); if (g < 0.04) return;
    const out = this.voice(pan, 0), t = audio.ctx.currentTime; out.gain.value = 0.025 * g; const f = 1450 + Math.random() * 200;
    this.tone(out, t, 0.35, f, f, 0.7); this.tone(out, t + 0.12, 0.3, f * 1.02, f, 0.5);
  },
  flutter(d, pan) {
    if (!this.ready || audio.muted) return; const g = distGain(d, 15);
    for (let i = 0; i < 14; i++) setTimeout(() => burst(500 + Math.random() * 400, 'bandpass', 0.05 * g, 0.05, 1.2), i * 45 + Math.random() * 30);
  },
};
// how many trees are around a spot (birds live where the trees are)
const TREE_CELL = 30, treeGrid = new Map();
for (const t of [...veg.round, ...veg.poplar, ...veg.bush]) { const k = Math.floor(t.x / TREE_CELL) + ',' + Math.floor(t.z / TREE_CELL); treeGrid.set(k, (treeGrid.get(k) || 0) + 1); }
function treeDensity(x, z) { let n = 0; const cx = Math.floor(x / TREE_CELL), cz = Math.floor(z / TREE_CELL); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) n += treeGrid.get((cx + i) + ',' + (cz + j)) || 0; return clamp(n / 25, 0, 1); }
const waterSpots = [...PONDS.map(p => ({ x: p.x, z: p.z, r: p.r, k: 1 })), ...WELLS.map(w => ({ ...w, r: 1, k: 0.35 })), ...(poi.spring ? [{ x: poi.spring.x, z: poi.spring.z, r: 1, k: 0.7 }] : [])];
let plipT = 1, owlT = 30, chimeT = 1, lifeT = 0, idleHintT = 240;
function updateAmbience(dt) {
  if (!audio) return; amb.init(); if (!amb.ready) return;
  const t = audio.ctx.currentTime, hour = (state.gameMin % 1440) / 60, px = player.pos.x, pz = player.pos.z;
  const dens = treeDensity(px, pz), high = 1 - smooth(150, 230, player.pos.y), calm = 1 - smooth(1.2, 1.9, W.wind);
  // birds by day, with a dawn chorus
  const day = smooth(-0.04, 0.12, sunElev), dawn = hour > 5 && hour < 8.5 ? 2.4 : 1;
  const rate = 0.45 * day * (0.15 + dens * 1.1) * (1 - W.rain) * calm * high * dawn;
  if (haveBirds()) {
    const level = clamp(1.1 * day * (0.25 + dens * 0.9) * (1 - W.rain) * calm * high * (dawn > 1 ? 1.25 : 1), 0, 1.2);
    amb.birdG.gain.setTargetAtTime(audio.muted ? 0 : level, t, 2.5);
    if (level > 0.02) runBed(amb.birdBed, BIRD_BEDS, dawn > 1 ? 'birds_dawn' : null);
  } else if (Math.random() < rate * dt) amb.bird();
  owlT -= dt; if (owlT < 0) { owlT = 35 + Math.random() * 70; if (nightF > 0.7 && dens > 0.2 && W.rain < 0.3) amb.owl(); }
  const crick = nightF * (1 - W.rain) * calm * high * (1 - dens * 0.4);
  if (buf.crickets) {
    amb.crickG.gain.setTargetAtTime(0, t, 0.5);
    amb.crickBedG.gain.setTargetAtTime(audio.muted ? 0 : 0.7 * crick, t, 2);
    if (crick > 0.02) runBed(amb.crickBed, ['crickets']);
  } else amb.crickG.gain.setTargetAtTime(0.006 * crick, t, 1.5);
  // water nearby
  let wd = 1e9, ws = null; for (const s of waterSpots) { const d = Math.max(0, dist2(px, pz, s.x, s.z) - s.r); if (d / s.k < wd) { wd = d / s.k; ws = s; } }
  const wg = ws ? distGain(wd, 9) * ws.k : 0;
  amb.lapG.gain.setTargetAtTime(0.11 * wg * (0.7 + 0.3 * Math.sin(U.uTime.value * 0.8)), t, 0.4);
  amb.lapF.frequency.setTargetAtTime(380 + 120 * Math.sin(U.uTime.value * 0.37), t, 0.5);
  plipT -= dt; if (plipT < 0 && ws) { plipT = 0.8 + Math.random() * 2.2; amb.plip(wd, panFor(ws.x, ws.z)); }
  // chimes and the singing stone
  if (poi.chimes) { chimeT -= dt * (0.4 + W.wind); if (chimeT < 0) { chimeT = 0.4 + Math.random() * 1.6; amb.chime(dist2(px, pz, poi.chimes.x, poi.chimes.z), panFor(poi.chimes.x, poi.chimes.z)); } }
  if (poi.listening) { const d = dist2(px, pz, poi.listening.x, poi.listening.z); amb.humG.gain.setTargetAtTime(0.05 * smooth(0.95, 1.5, W.wind) * distGain(d, 25), t, 0.8); }
  if (state.started && (idleHintT -= dt) < 0) { idleHintT = 1e9; hint('offpath', 'There are things to find away from the path, if you have the time.'); }
}
function updateLife(dt, dtGame, running) {
  if ((lifeT -= dt) < 0) { lifeT = 0.5; const rp = routeProgress(); playerT = rp.t; }
  updateLore(dt); updateSheep(dt); updatePilgrim(running ? dt : 0); updateBirds(dt); updateRings(dt);
  updateShootingStar(dt); updateRainbow(); updateSmoke();
  for (const h of poiAnim) { h.rotation.x = Math.sin(U.uTime.value * (1.3 + W.wind) + h.id) * 0.25 * W.wind; h.rotation.z = Math.cos(U.uTime.value * 1.1 + h.id * 0.7) * 0.15 * W.wind; }
  if (poi.paintings) poi.paintings.mat.opacity = 0.85;
  updateAmbience(dt);
}
