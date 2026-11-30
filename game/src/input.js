// Keyboard and mouse input. Holds the set of keys currently down, the mouse position in
// page pixels, and one-shot event queues (action presses, build keys, clicks) that the
// game loop drains each frame, so a press is never lost between frames.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keysDown = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseInside = false;
    this.pendingActions = 0;
    this.pendingEat = 0;
    this.pendingBuildKeys = [];
    this.pendingClicks = [];
    this.pendingCancels = 0;
    this.pendingAny = 0;

    window.addEventListener('keydown', (event) => {
      const code = event.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) event.preventDefault();
      if (event.repeat) return;
      this.keysDown.add(code);
      this.pendingAny += 1;
      if (code === 'KeyE' || code === 'Space') this.pendingActions += 1;
      if (code === 'KeyF') this.pendingEat += 1;
      if (code === 'Digit1') this.pendingBuildKeys.push('campfire');
      if (code === 'Digit2') this.pendingBuildKeys.push('wall');
      if (code === 'Digit3') this.pendingBuildKeys.push('axe');
      if (code === 'Escape') this.pendingCancels += 1;
    });
    window.addEventListener('keyup', (event) => {
      this.keysDown.delete(event.code);
    });
    window.addEventListener('blur', () => this.keysDown.clear());

    canvas.addEventListener('mousemove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouseX = event.clientX - rect.left;
      this.mouseY = event.clientY - rect.top;
      this.mouseInside = true;
    });
    canvas.addEventListener('mouseleave', () => {
      this.mouseInside = false;
    });
    canvas.addEventListener('mousedown', (event) => {
      this.pendingAny += 1;
      if (event.button === 0) {
        const rect = canvas.getBoundingClientRect();
        this.pendingClicks.push({ x: event.clientX - rect.left, y: event.clientY - rect.top });
      }
      if (event.button === 2) this.pendingCancels += 1;
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  /** Movement direction from the keys currently held, as a unit-ish vector {x, y}. */
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) x -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) x += 1;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) y -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    return { x, y };
  }

  /** Drain the one-shot queues; the game loop calls this once per frame. */
  drain() {
    const drained = {
      actions: this.pendingActions,
      eats: this.pendingEat,
      buildKeys: this.pendingBuildKeys,
      clicks: this.pendingClicks,
      cancels: this.pendingCancels,
      any: this.pendingAny,
    };
    this.pendingActions = 0;
    this.pendingEat = 0;
    this.pendingBuildKeys = [];
    this.pendingClicks = [];
    this.pendingCancels = 0;
    this.pendingAny = 0;
    return drained;
  }
}
