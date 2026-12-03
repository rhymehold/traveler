
/* ============================ input ============================ */
const pad = { on: false, last: [], focus: 0 };
const active = () => !!document.pointerLockElement || PREVIEW || ((TOUCH || pad.on) && state.started && !state.paused);
const keyName = k => pad.on ? ({ E: 'A', R: 'RB', F: '▲', C: 'LB', B: 'B', M: 'View' }[k] || k) : k;
const touchIn = { x: 0, y: 0, active: false, stride: false };
document.addEventListener('mousemove', e => { if (!document.pointerLockElement || mapOpen) return;
  player.yaw -= e.movementX * 0.002; player.pitch = clamp(player.pitch - e.movementY * 0.002, -1.45, 1.45); });
let interactNow = null;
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

