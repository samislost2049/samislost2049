/**
 * Viewport-wide pointer, touch, scroll, and inactivity tracker.
 */

export class MouseTracker {
  constructor(options = {}) {
    this.idleAfterMs = options.idleAfterMs ?? 10000;
    this.sleepAfterMs = options.sleepAfterMs ?? 30000;
    this.enabled = options.enabled ?? true;

    this.x = 0; // normalized -1..1
    this.y = 0; // normalized -1..1
    this.clientX = window.innerWidth * 0.5;
    this.clientY = window.innerHeight * 0.5;
    this.active = false;
    this.lastActivity = performance.now();
    this.idleLevel = "active"; // "active" | "idle" | "sleep"
    this.lastScrollY = window.scrollY || 0;
    this.scrollPulse = 0;

    this.listeners = new Set();

    this._onPointerMove = this._onPointerMove.bind(this);
    this._onTouchMove = this._onTouchMove.bind(this);
    this._onPointerLeave = this._onPointerLeave.bind(this);
    this._onScroll = this._onScroll.bind(this);
    this._onKeyDown = this._onKeyDown.bind(this);

    this.attach();
  }

  attach() {
    window.addEventListener("pointermove", this._onPointerMove, { passive: true });
    window.addEventListener("touchmove", this._onTouchMove, { passive: true });
    window.addEventListener("pointerleave", this._onPointerLeave);
    window.addEventListener("scroll", this._onScroll, { passive: true });
    window.addEventListener("keydown", this._onKeyDown, { passive: true });
  }

  detach() {
    window.removeEventListener("pointermove", this._onPointerMove);
    window.removeEventListener("touchmove", this._onTouchMove);
    window.removeEventListener("pointerleave", this._onPointerLeave);
    window.removeEventListener("scroll", this._onScroll);
    window.removeEventListener("keydown", this._onKeyDown);
  }

  on(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit(type, payload) {
    this.listeners.forEach((fn) => fn(type, payload));
  }

  _markActive() {
    const prev = this.idleLevel;
    this.lastActivity = performance.now();
    this.idleLevel = "active";
    if (prev !== "active") {
      this._emit("wake", { from: prev });
    }
  }

  _onPointerMove(e) {
    this.clientX = e.clientX;
    this.clientY = e.clientY;
    this.active = true;
    this._markActive();
    if (!this.enabled) return;
    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    this.x = Math.max(-1, Math.min(1, (e.clientX / vw - 0.5) * 2));
    this.y = Math.max(-1, Math.min(1, (e.clientY / vh - 0.5) * 2));
  }

  _onTouchMove(e) {
    if (!e.touches || !e.touches.length) return;
    const t = e.touches[0];
    this._onPointerMove({ clientX: t.clientX, clientY: t.clientY });
  }

  _onPointerLeave() {
    this.active = false;
  }

  _onScroll() {
    const nowY = window.scrollY || 0;
    const delta = nowY - this.lastScrollY;
    this.lastScrollY = nowY;
    this._markActive();
    if (Math.abs(delta) > 2) {
      this.scrollPulse = Math.max(-1, Math.min(1, delta / 120));
      this._emit("scroll", { direction: delta > 0 ? 1 : -1, delta });
    }
  }

  _onKeyDown() {
    this._markActive();
  }

  update(now = performance.now()) {
    this.scrollPulse *= 0.9;
    const elapsed = now - this.lastActivity;
    if (elapsed >= this.sleepAfterMs && this.idleLevel !== "sleep") {
      this.idleLevel = "sleep";
      this._emit("sleep", { elapsed });
    } else if (elapsed >= this.idleAfterMs && this.idleLevel === "active") {
      this.idleLevel = "idle";
      this._emit("idle", { elapsed });
    }
  }
}
