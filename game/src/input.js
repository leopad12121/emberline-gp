// Keyboard + mouse input. Held keys give a steering/throttle state every frame; one-shot
// presses (confirm, pause, restart, mute, championship) are queued as bit flags and
// taken once by the loop, so a press between frames is never lost or double-counted.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;
export const ACTION_CHAMP = 16;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Enter', 'Space']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);
const CHAMP = new Set(['KeyC']);

export function createInput(target) {
  const held = new Set();
  let queued = 0;
  let onTap = null;
  function key(code, down) {
    if (down) {
      held.add(code);
      if (CONFIRM.has(code)) queued |= ACTION_CONFIRM;
      if (PAUSE.has(code)) queued |= ACTION_PAUSE;
      if (RESTART.has(code)) queued |= ACTION_RESTART;
      if (MUTE.has(code)) queued |= ACTION_MUTE;
      if (CHAMP.has(code)) queued |= ACTION_CHAMP;
    } else {
      held.delete(code);
    }
  }
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) key(e.code, true);
  });
  window.addEventListener('keyup', (e) => key(e.code, false));
  window.addEventListener('blur', () => held.clear());
  target.addEventListener('pointerdown', (e) => {
    if (onTap) onTap(e.clientX, e.clientY);
  });
  return {
    /** Current driving input from the held keys. */
    driving() {
      let steer = 0;
      for (const c of held) {
        if (LEFT.has(c)) steer -= 1;
        if (RIGHT.has(c)) steer += 1;
      }
      let throttle = 0;
      let brake = 0;
      for (const c of held) {
        if (UP.has(c)) throttle = 1;
        if (DOWN.has(c)) brake = 1;
      }
      return { steer, throttle, brake, handbrake: held.has('Space') };
    },
    takeActions() {
      const a = queued;
      queued = 0;
      return a;
    },
    setTap(fn) { onTap = fn; },
  };
}
