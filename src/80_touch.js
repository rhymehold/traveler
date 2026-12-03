
/* ============================ touch controls ============================ */
const T = { act: $('t-act'), follow: $('t-follow'), camp: $('t-camp'), rest: $('t-rest'), bag: $('t-bag'), map: $('t-map'), pause: $('t-pause') };
if (TOUCH) {
  document.body.classList.add('touch');
  const stick = $('stick'), knob = $('knob'), R = 60;
  let moveId = null, lookId = null, mx0 = 0, my0 = 0, lx = 0, ly = 0;
  const tpad = $('pad');
  addEventListener('touchstart', () => { if (pad.on) { pad.on = false; document.body.classList.remove('pad'); } }, { capture: true, passive: true });
  tpad.addEventListener('touchstart', e => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.clientX < innerWidth * 0.42 && moveId === null) {
        moveId = t.identifier; mx0 = t.clientX; my0 = t.clientY; stick.style.left = mx0 + 'px'; stick.style.top = my0 + 'px'; stick.style.display = 'block';
        knob.style.transform = 'translate(0,0)'; touchIn.active = true; touchIn.x = touchIn.y = 0;
      } else if (lookId === null) { lookId = t.identifier; lx = t.clientX; ly = t.clientY; }
    }
  }, { passive: false });
  tpad.addEventListener('touchmove', e => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === moveId) {
        let dx = t.clientX - mx0, dy = t.clientY - my0; const len = Math.hypot(dx, dy);
        touchIn.stride = len > R * 1.35;
        if (len > R) { dx *= R / len; dy *= R / len; }
        knob.style.transform = `translate(${dx}px,${dy}px)`;
        const k = Math.max(0, Math.hypot(dx, dy) - 6) / (R - 6);              // small dead zone
        const a = Math.atan2(dy, dx); touchIn.x = Math.cos(a) * k; touchIn.y = -Math.sin(a) * k;
      } else if (t.identifier === lookId && !mapOpen) {
        player.yaw -= (t.clientX - lx) * 0.0055; player.pitch = clamp(player.pitch - (t.clientY - ly) * 0.0045, -1.45, 1.45);
        lx = t.clientX; ly = t.clientY;
      }
    }
  }, { passive: false });
  const end = e => {
    for (const t of e.changedTouches) {
      if (t.identifier === moveId) { moveId = null; stick.style.display = 'none'; touchIn.active = false; touchIn.x = touchIn.y = 0; touchIn.stride = false; }
      if (t.identifier === lookId) lookId = null;
    }
  };
  tpad.addEventListener('touchend', end); tpad.addEventListener('touchcancel', end);
  const tap = (el, fn) => el.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); if (active() && !state.sleeping) fn(); }, { passive: false });
  tap(T.act, () => interactNow && interactNow.act());
  tap(T.bag, toggleBag); tap(T.camp, makeCamp); tap(T.rest, rest); tap(T.follow, toggleFollow);
  tap(T.map, toggleMap);
  T.pause.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); if (state.started && !state.over && !state.done) pauseCard(); }, { passive: false });
  mapWrap.addEventListener('touchstart', e => { e.preventDefault(); if (mapOpen) toggleMap(); }, { passive: false });
  const btap = (id, fn) => $(id).addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); fn(); renderBag(); }, { passive: false });
  btap('bag-eat', eat); btap('bag-drink', drink); btap('bag-close', () => bagOpen && toggleBag());
  bagEl.addEventListener('touchstart', e => { if (e.target === bagEl) { e.preventDefault(); toggleBag(); } }, { passive: false });
}
function updateTouchUI() {
  if (!TOUCH) return;
  const show = state.started && !state.over && !state.done && !state.paused;
  $('touch').style.display = show ? 'block' : 'none';
  if (!show) return;
  const lbl = interactNow ? (typeof interactNow.label === 'function' ? interactNow.label() : interactNow.label) : '';
  T.act.textContent = lbl; T.act.classList.toggle('hide', !lbl);
  const atCamp = camp.on && dist2(player.pos.x, player.pos.z, camp.x, camp.z) < TUNING.camp.restRadius;
  T.rest.classList.toggle('hide', !(siteHere() && siteHere().kind !== 'goal') && !atCamp);
  T.camp.classList.toggle('hide', camp.on || !!siteHere() || state.inv.wood < TUNING.camp.wood);
  T.follow.classList.toggle('hide', !follow.on && !canFollow());
  T.follow.classList.toggle('on', follow.on); T.follow.textContent = follow.on ? 'following the path · tap to stop' : 'follow the path';
}
