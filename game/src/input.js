// Keyboard and mouse together: arrows or WASD drive, Shift drifts,
// E / Space / click uses the held item, holding the mouse steers the
// kart toward the pointer so the game is playable mouse-only too.

export class InputState {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pointer = { x: 640, y: 300, down: false, seen: false };
    this.itemPressed = false;
    this.pausePressed = false;
    this.confirmPressed = false;
    this.restartPressed = false;
    this.mutePressed = false;
    this.touch = { left: false, right: false, gas: false };

    window.addEventListener("keydown", (event) => {
      const code = event.code;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(code)) {
        event.preventDefault();
      }
      if (!event.repeat) {
        if (code === "KeyE" || code === "Space" || code === "KeyJ") this.itemPressed = true;
        if (code === "KeyP" || code === "Escape") this.pausePressed = true;
        if (code === "Enter") this.confirmPressed = true;
        if (code === "KeyR") this.restartPressed = true;
        if (code === "KeyM") this.mutePressed = true;
      }
      this.keys.add(code);
    });
    window.addEventListener("keyup", (event) => this.keys.delete(event.code));
    window.addEventListener("blur", () => this.keys.clear());

    const toCanvas = (event) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (event.clientX - rect.left) * (canvas.width / rect.width),
        y: (event.clientY - rect.top) * (canvas.height / rect.height),
      };
    };
    canvas.addEventListener("pointermove", (event) => {
      const p = toCanvas(event);
      this.pointer.x = p.x;
      this.pointer.y = p.y;
      this.pointer.seen = true;
    });
    canvas.addEventListener("pointerdown", (event) => {
      const p = toCanvas(event);
      this.pointer.x = p.x;
      this.pointer.y = p.y;
      this.pointer.down = true;
      this.pointer.seen = true;
      this.clickedAt = { x: p.x, y: p.y };
    });
    window.addEventListener("pointerup", () => { this.pointer.down = false; });

    const bindTouch = (id, on, off) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("pointerdown", (e) => { e.preventDefault(); on(); });
      el.addEventListener("pointerup", off);
      el.addEventListener("pointerleave", off);
    };
    bindTouch("touch-left", () => { this.touch.left = true; }, () => { this.touch.left = false; });
    bindTouch("touch-right", () => { this.touch.right = true; }, () => { this.touch.right = false; });
    bindTouch("touch-gas", () => { this.touch.gas = true; }, () => { this.touch.gas = false; });
    bindTouch("touch-item", () => { this.itemPressed = true; }, () => {});
  }

  takeClick() {
    const click = this.clickedAt || null;
    this.clickedAt = null;
    return click;
  }

  driveControls(playerScreenAngle) {
    const k = this.keys;
    let steer = 0;
    if (k.has("ArrowLeft") || k.has("KeyA") || this.touch.left) steer -= 1;
    if (k.has("ArrowRight") || k.has("KeyD") || this.touch.right) steer += 1;
    let throttle = 0;
    if (k.has("ArrowUp") || k.has("KeyW") || this.touch.gas) throttle += 1;
    if (k.has("ArrowDown") || k.has("KeyS")) throttle -= 0.75;
    const drift = k.has("ShiftLeft") || k.has("ShiftRight") || k.has("KeyK");
    if (this.pointer.down && steer === 0) {
      // Mouse steering: aim the nose at the pointer, throttle held open.
      const dx = this.pointer.x - 640;
      const dy = this.pointer.y - 390;
      if (Math.hypot(dx, dy) > 46) {
        let diff = Math.atan2(dy, dx) - playerScreenAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        steer = Math.max(-1, Math.min(1, diff * 1.7));
        throttle = Math.max(throttle, 0.92);
      }
    }
    return { steer, throttle, drift };
  }

  consumeFlags() {
    const flags = {
      item: this.itemPressed,
      pause: this.pausePressed,
      confirm: this.confirmPressed,
      restart: this.restartPressed,
      mute: this.mutePressed,
    };
    this.itemPressed = false;
    this.pausePressed = false;
    this.confirmPressed = false;
    this.restartPressed = false;
    this.mutePressed = false;
    return flags;
  }
}
