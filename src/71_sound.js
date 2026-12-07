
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
  const alt = clamp((player.pos.y - 40) / 200, 0, 1), gust = gustAt(player.pos.x, player.pos.z);   // the same gusts that roll through the grass
  audio.master.gain.setTargetAtTime(audio.muted ? 0 : 1, t, 0.3);
  audio.wind.g.gain.setTargetAtTime((0.03 + W.wind * (0.04 + gust * 0.05) + alt * 0.08) * (sheltered ? 0.5 : 1), t, 0.5);
  audio.wind.f.frequency.setTargetAtTime(300 + W.wind * 250 + gust * 300 + alt * 300, t, 0.6);
  audio.rain.g.gain.setTargetAtTime(W.rain * (1 - 0.9 * snowF) * 0.06 * (s && s.id === 'hollow' ? 0.4 : 1), t, 0.5);
  if (fire.on && dist2(player.pos.x, player.pos.z, fire.x, fire.z) < 10 && Math.random() < 0.08) burst(3000 + Math.random() * 3000, 'highpass', 0.03, 0.03, 1);
}

