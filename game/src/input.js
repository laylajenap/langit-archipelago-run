// Keyboard and mouse input, reduced to one frame of pilot intent:
// throttle, pitch and bank targets, plus edge-triggered menu actions.
// Keyboard flies the plane; the mouse steers toward the pointer and clicks
// the menu buttons, so the game is playable both ways.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    // Pointer in canvas pixels, or null while the mouse is off the canvas.
    this.pointer = null;
    // True while the primary mouse button is held.
    this.pointerDown = false;
    // Edge-triggered actions, consumed once per frame by the game loop.
    this.pressed = new Set();
    this.clicked = null;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.key)) {
        e.preventDefault();
      }
      if (!e.repeat) this.pressed.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
      this.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    });
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.pointer = {
        x: ((e.clientX - r.left) / r.width) * canvas.width,
        y: ((e.clientY - r.top) / r.height) * canvas.height,
      };
    });
    canvas.addEventListener('pointerleave', () => {
      this.pointer = null;
    });
    canvas.addEventListener('pointerdown', (e) => {
      this.pointerDown = true;
      const r = canvas.getBoundingClientRect();
      this.clicked = {
        x: ((e.clientX - r.left) / r.width) * canvas.width,
        y: ((e.clientY - r.top) / r.height) * canvas.height,
      };
    });
    window.addEventListener('pointerup', () => {
      this.pointerDown = false;
    });
    // Losing the window must not leave a key stuck down.
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.pointerDown = false;
    });
  }

  down(...names) {
    return names.some((n) => this.keys.has(n));
  }

  /** True once for a key pressed since the last frame; clears on read. */
  wasPressed(...names) {
    for (const n of names) {
      if (this.pressed.has(n)) {
        this.pressed.delete(n);
        return true;
      }
    }
    return false;
  }

  /** Click position since the last frame, or null; clears on read. */
  takeClick() {
    const c = this.clicked;
    this.clicked = null;
    return c;
  }

  endFrame() {
    this.pressed.clear();
    this.clicked = null;
  }

  /**
   * Pilot intent for this frame: throttleDelta -1..1 (W/S raise and lower the
   * throttle), pitch -1..1 (ArrowUp climbs, ArrowDown descends), bank -1..1
   * (ArrowLeft/Right). With no keys held, the mouse pointer steers toward
   * where it points and holding the button boosts the throttle.
   */
  intent() {
    let throttleDelta = 0;
    let pitch = 0;
    let bank = 0;
    let mouseThrottle = null;
    if (this.down('w')) throttleDelta += 1;
    if (this.down('s')) throttleDelta -= 1;
    if (this.down('ArrowUp')) pitch += 1;
    if (this.down('ArrowDown')) pitch -= 1;
    if (this.down('ArrowLeft', 'a')) bank -= 1;
    if (this.down('ArrowRight', 'd')) bank += 1;
    // Mouse steering: pointer above/below centre pitches, left/right banks.
    // It only steers when no arrow key is held, so the two never fight.
    if (this.pointer && bank === 0 && pitch === 0 && throttleDelta === 0) {
      const dx = (this.pointer.x - 640) / 640;
      const dy = (this.pointer.y - 430) / 430;
      if (Math.abs(dx) > 0.08) bank = Math.max(-1, Math.min(1, dx * 1.4));
      if (Math.abs(dy) > 0.08) pitch = Math.max(-1, Math.min(1, -dy * 1.2));
      mouseThrottle = this.pointerDown ? 1 : 0.72;
    }
    return { throttleDelta, pitch, bank, mouseThrottle };
  }
}
