
/* ============================ game controllers (Gamepad API) ============================ */
// Standard mapping (Xbox names; PlayStation: A=✕ B=○ X=□ Y=△):
//  left stick walk (push fully + hold LT/RT, or click L3, for longer strides) · right stick look
//  A act · B bag · X eat · Y drink · LB make camp · RB rest · D-pad ▲ follow the path · View/Select map · Menu/Start pause
// In menus: D-pad / left stick to choose, A to confirm, B to go back.
addEventListener('gamepadconnected', () => toast('A controller is connected.'));
addEventListener('gamepaddisconnected', () => { if (pad.on) { pad.on = false; document.body.classList.remove('pad'); if (state.started && !state.over && !state.done) pauseCard(); } });
let strideLatch = false, menuRepeat = 0;
function pollGamepad(dt) {
  const gp = [...(navigator.getGamepads?.() || [])].find(g => g && g.connected);
  if (!gp) return;
  const ax = i => { const v = gp.axes[i] || 0, d = 0.16; return Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d); };
  const held = i => !!gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5);
  const now = gp.buttons.map((_, i) => held(i));
  const press = i => now[i] && !pad.last[i];
  const anyInput = now.some(Boolean) || [0, 1, 2, 3].some(i => ax(i) !== 0);
  if (anyInput && !pad.on) { pad.on = true; document.body.classList.add('pad'); touchIn.active = false; }
  if (!pad.on) { pad.last = now; return; }

  const menuOpen = overlay.style.opacity !== '0' && overlay.style.pointerEvents !== 'none' && overlay.style.display !== 'none';
  if (menuOpen) {                                                // title / pause / end cards
    const btns = [...card.querySelectorAll('button')]; if (!btns.length) { pad.last = now; return; }
    pad.focus = clamp(pad.focus, 0, btns.length - 1);
    menuRepeat -= dt; const h = ax(0);
    let step = press(15) || press(13) ? 1 : press(14) || press(12) ? -1 : 0;
    if (!step && Math.abs(h) > 0.6 && menuRepeat <= 0) { step = Math.sign(h); menuRepeat = 0.3; } else if (Math.abs(h) < 0.3) menuRepeat = 0;
    pad.focus = (pad.focus + step + btns.length) % btns.length;
    btns.forEach((b, i) => b.classList.toggle('focus', i === pad.focus));
    if (press(0)) { btns[pad.focus].click(); pad.focus = 0; }
    if (press(9) && state.started && !state.over && !state.done) { lock(); hideCard(); }
    pad.last = now; return;
  }
  // look
  player.yaw -= ax(2) * 2.3 * dt; player.pitch = clamp(player.pitch - ax(3) * 1.7 * dt, -1.45, 1.45);
  // walk (only when the touch joystick isn't in use)
  const mx = ax(0), my = ax(1), mag = Math.min(1, Math.hypot(mx, my));
  if (press(10)) strideLatch = !strideLatch;
  if (mag === 0) strideLatch = false;
  touchIn.active = mag > 0; touchIn.x = mx; touchIn.y = -my;
  touchIn.stride = mag > 0.92 && (held(6) || held(7) || strideLatch);
  // buttons
  if (press(9)) { if (state.started && !state.over && !state.done) pauseCard(); }
  else if (press(8)) toggleMap();
  else if (mapOpen) { if (press(1) || press(0)) toggleMap(); }
  else if (bagOpen) { if (press(1)) toggleBag(); if (press(2)) { eat(); renderBag(); } if (press(3)) { drink(); renderBag(); } }
  else if (active() && !state.sleeping) {
    if (press(0) && interactNow) interactNow.act();
    if (press(1)) toggleBag();
    if (press(2)) eat();
    if (press(3)) drink();
    if (press(4)) makeCamp();
    if (press(5)) rest();
    if (press(12)) toggleFollow();
  }
  pad.last = now;
}
