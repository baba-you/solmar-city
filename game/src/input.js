// Keyboard and mouse input. Held keys give movement and steering; one-shot presses
// (start, pause, enter a car, open the log) are queued as bit flags and taken once by
// the loop, so a press between two frames is never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_ENTER = 4;
export const ACTION_LOG = 8;
export const ACTION_NEXT_MISSION = 16;
export const ACTION_TRIAL = 32;
export const ACTION_PUNCH = 64;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const ENTER = new Set(['KeyE']);
const LOG = new Set(['KeyM']);
const NEXT_MISSION = new Set(['KeyN']);
const TRIAL = new Set(['KeyT']);
const PUNCH = new Set(['Space']);

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let mouseX = 0;
  let mouseY = 0;
  let mouseDown = false;
  let mouseClicked = false;
  let digits = [];

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(event.code);
    if (CONFIRM.has(event.code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(event.code)) actions |= ACTION_PAUSE;
    else if (ENTER.has(event.code)) actions |= ACTION_ENTER;
    else if (LOG.has(event.code)) actions |= ACTION_LOG;
    else if (NEXT_MISSION.has(event.code)) actions |= ACTION_NEXT_MISSION;
    else if (TRIAL.has(event.code)) actions |= ACTION_TRIAL;
    else if (PUNCH.has(event.code)) actions |= ACTION_PUNCH;
    else if (/^Digit[1-9]$/.test(event.code)) digits.push(Number(event.code.slice(5)));
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code) || PUNCH.has(event.code)) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    keys.clear();
    mouseDown = false;
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    mouseY = ((event.clientY - rect.top) / rect.height) * canvas.height;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    mouseDown = true;
    mouseClicked = true;
  });
  window.addEventListener('mouseup', () => {
    mouseDown = false;
  });

  function held(set) {
    for (const code of set) if (keys.has(code)) return true;
    return false;
  }

  return {
    /** -1/0/1 on each axis from the held movement keys. */
    moveX() {
      return (held(RIGHT) ? 1 : 0) - (held(LEFT) ? 1 : 0);
    },
    moveY() {
      return (held(DOWN) ? 1 : 0) - (held(UP) ? 1 : 0);
    },
    up() {
      return held(UP);
    },
    down() {
      return held(DOWN);
    },
    left() {
      return held(LEFT);
    },
    right() {
      return held(RIGHT);
    },
    /** Mouse position in canvas pixels. */
    mouse() {
      return { x: mouseX, y: mouseY };
    },
    /** True while the left button is held (for shooting). */
    mouseDown() {
      return mouseDown;
    },
    /** True once after a click; cleared by takeActions. */
    takeClick() {
      const clicked = mouseClicked;
      mouseClicked = false;
      return clicked;
    },
    /** The one-shot key presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Digit keys pressed since the last call, as numbers. */
    takeDigits() {
      const taken = digits;
      digits = [];
      return taken;
    },
    /** Build a synthetic input (used by the screenshot autopilot). */
    setSynthetic(next) {
      keys.clear();
      if (next.up) keys.add('KeyW');
      if (next.down) keys.add('KeyS');
      if (next.left) keys.add('KeyA');
      if (next.right) keys.add('KeyD');
      mouseX = next.mouseX ?? mouseX;
      mouseY = next.mouseY ?? mouseY;
      mouseDown = !!next.mouseDown;
    },
  };
}
