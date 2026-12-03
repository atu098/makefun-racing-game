// input.js — keyboard, mouse and touch controls. Arrows / WASD drive, Space is
// the handbrake, Enter starts or restarts, P pauses. On-screen pedals appear
// for touch: left half steers by tilt of the touch, right side is the throttle.

export function createInput(onAction) {
  const keys = new Set();
  const touch = { throttle: 0, brake: 0, steer: 0, active: false };

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat && (e.code === 'Enter' || e.code === 'Space')) onAction('start');
    if (!e.repeat && e.code === 'KeyR') onAction('restart');
    if (!e.repeat && e.code === 'KeyP') onAction('pause');
    if (!e.repeat && e.code === 'KeyM') onAction('mute');
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
  window.addEventListener('mousedown', () => onAction('start'));

  const canvas = document.getElementById('game');
  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    onAction('start');
    touch.active = true;
    readTouch(e);
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => { e.preventDefault(); readTouch(e); }, { passive: false });
  canvas.addEventListener('touchend', (e) => {
    e.preventDefault();
    if (e.touches.length === 0) { touch.throttle = 0; touch.brake = 0; touch.steer = 0; touch.active = false; }
  }, { passive: false });

  function readTouch(e) {
    const w = window.innerWidth;
    touch.throttle = 0; touch.brake = 0; touch.steer = 0;
    for (const t of e.touches) {
      if (t.clientX > w * 0.62) touch.throttle = 1;
      else if (t.clientX < w * 0.24) touch.brake = 1;
      else touch.steer = t.clientX < w * 0.43 ? -1 : 1;
    }
  }

  return {
    read() {
      let throttle = 0, brake = 0, steer = 0;
      if (keys.has('ArrowUp') || keys.has('KeyW')) throttle = 1;
      if (keys.has('ArrowDown') || keys.has('KeyS')) brake = 1;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) steer = -1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) steer = 1;
      if (touch.active) {
        throttle = Math.max(throttle, touch.throttle);
        brake = Math.max(brake, touch.brake);
        if (touch.steer !== 0) steer = touch.steer;
      }
      return {
        throttle, brake, steer,
        handbrake: keys.has('Space'),
        touch: touch.active,
      };
    },
  };
}
