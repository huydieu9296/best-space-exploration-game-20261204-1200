// input.js — keyboard and mouse, one job: remember what the player is
// holding, and which keys were just pressed this frame.

export function createInput(canvas) {
  const held = new Set();
  const pressedQueue = [];
  let click = null; // {x, y} in canvas pixels, consumed by the game loop

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) pressedQueue.push(e.code);
    held.add(e.code);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    click = { x: e.clientX - rect.left, y: e.clientY - rect.top };
  });

  return {
    held(code) { return held.has(code); },
    // True once, on the frame the key went down. Call it once per key per frame.
    pressed(code) {
      const i = pressedQueue.indexOf(code);
      if (i === -1) return false;
      pressedQueue.splice(i, 1);
      return true;
    },
    // True if the key went down this frame, whatever the code.
    anyPressed() { return pressedQueue.length > 0; },
    takeClick() {
      const c = click;
      click = null;
      return c;
    },
    endFrame() { pressedQueue.length = 0; },
  };
}
