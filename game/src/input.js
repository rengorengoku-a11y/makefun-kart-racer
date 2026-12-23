// input.js — keyboard driving plus mouse steering and button clicks.
// Arrows/WASD drive, Shift drifts, Space fires the item, P pauses,
// R restarts, M mutes, 1-3 pick a track on the menu. Holding the mouse
// on the canvas steers toward the pointer for mouse-only players.

export function createInput(canvas) {
  const keys = new Set();
  const input = {
    keys, mouse: { x: 640, y: 360, down: false, clicked: null },
    pressed: new Set(),
    /** Current driving input for the player kart. */
    drive() {
      const left = keys.has('ArrowLeft') || keys.has('KeyA');
      const right = keys.has('ArrowRight') || keys.has('KeyD');
      const up = keys.has('ArrowUp') || keys.has('KeyW');
      const down = keys.has('ArrowDown') || keys.has('KeyS');
      let steer = (right ? 1 : 0) - (left ? 1 : 0);
      let throttle = up ? 1 : down ? -1 : 0;
      if (this.mouse.down && steer === 0) {
        // Mouse steering: horizontal offset from centre steers, upper half
        // of the screen is throttle, lower half brakes.
        steer = Math.max(-1, Math.min(1, (this.mouse.x - 640) / 260));
        throttle = this.mouse.y < 520 ? 1 : -1;
      }
      return {
        steer, throttle,
        drift: keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyK'),
        item: keys.has('Space') || keys.has('KeyJ'),
      };
    },
    /** True once per physical press (for pause / restart / menu keys). */
    wasPressed(code) {
      if (!this.pressed.has(code)) return false;
      this.pressed.delete(code);
      return true;
    },
    takeClick() { const c = this.mouse.clicked; this.mouse.clicked = null; return c; },
  };
  window.addEventListener('keydown', e => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) input.pressed.add(e.code);
    keys.add(e.code);
  });
  window.addEventListener('keyup', e => keys.delete(e.code));
  const toCanvas = e => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (canvas.width / r.width),
             y: (e.clientY - r.top) * (canvas.height / r.height) };
  };
  canvas.addEventListener('pointermove', e => Object.assign(input.mouse, toCanvas(e)));
  canvas.addEventListener('pointerdown', e => {
    Object.assign(input.mouse, toCanvas(e));
    input.mouse.down = true;
    input.mouse.clicked = { ...input.mouse };
  });
  window.addEventListener('pointerup', () => { input.mouse.down = false; });
  return input;
}
