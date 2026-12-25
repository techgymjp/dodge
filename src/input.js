// 指1本の入力。押した瞬間に press、はじいたら swipe を1回だけ送る。
export function bindInput(el, h) {
  let id = null, pts = [], done = false;
  const add = e => { pts.push([e.clientX, e.clientY, e.timeStamp]); while (pts.length > 2 && e.timeStamp - pts[0][2] > 130) pts.shift(); };
  const check = (e, up) => {
    if (done || !pts.length) return;
    const dx = e.clientX - pts[0][0], dy = e.clientY - pts[0][1], need = h.aiming() && !up ? 42 : 20;
    if (Math.hypot(dx, dy) >= need && h.swipe(dx, dy, e.timeStamp)) done = true;
  };
  el.addEventListener('pointerdown', e => {
    if (id !== null || e.button > 0) return;
    e.preventDefault(); id = e.pointerId; pts = []; done = false; add(e);
    try { el.setPointerCapture(id); } catch {}
    h.press(e.timeStamp);
  });
  el.addEventListener('pointermove', e => { if (e.pointerId === id) { add(e); check(e, false); } });
  const end = e => { if (e.pointerId === id) { if (e.type === 'pointerup') { add(e); check(e, true); } id = null; } };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('contextmenu', e => e.preventDefault());
  el.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
  addEventListener('keydown', e => {
    if (e.repeat || !h.active()) return;
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'ArrowRight') h.dodge(k === 'ArrowLeft' ? -1 : 1);
    else if (k === ' ') h.press(e.timeStamp);
    else if (k === 'ArrowUp') h.throwKey();
    else return;
    e.preventDefault();
  });
  // 受けた直後は、押したままの指をそのまま相手へはじけば投げられる
  return { rearm() { pts = pts.slice(-1); done = false; } };
}
