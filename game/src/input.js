// input.js — keyboard and pointer controls, read as one controls object.
// Arrows / WASD drive, Space is the handbrake, and the on-screen pedals and
// wheel buttons (for mice and touchscreens) feed the same state.

const keys = new Set();
const touch = { throttle: 0, brake: 0, steer: 0, handbrake: false };

export function initInput() {
  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    keys.add(e.key.toLowerCase());
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

  const bindHold = (id, on, off) => {
    const el = document.getElementById(id);
    if (!el) return;
    const start = (e) => { e.preventDefault(); on(); };
    const end = (e) => { e.preventDefault(); off(); };
    el.addEventListener('pointerdown', start);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointerleave', end);
    el.addEventListener('pointercancel', end);
  };
  bindHold('btn-gas', () => { touch.throttle = 1; }, () => { touch.throttle = 0; });
  bindHold('btn-brake', () => { touch.brake = 1; }, () => { touch.brake = 0; });
  bindHold('btn-left', () => { touch.steer = -1; }, () => { if (touch.steer < 0) touch.steer = 0; });
  bindHold('btn-right', () => { touch.steer = 1; }, () => { if (touch.steer > 0) touch.steer = 0; });
}

export function readControls() {
  let steer = 0;
  if (keys.has('arrowleft') || keys.has('a')) steer -= 1;
  if (keys.has('arrowright') || keys.has('d')) steer += 1;
  if (touch.steer !== 0) steer = touch.steer;
  return {
    throttle: keys.has('arrowup') || keys.has('w') ? 1 : touch.throttle,
    brake: keys.has('arrowdown') || keys.has('s') ? 1 : touch.brake,
    steer,
    handbrake: keys.has(' ') || touch.handbrake,
  };
}

export function restartPressed() {
  return keys.has('r') || keys.has('enter');
}
