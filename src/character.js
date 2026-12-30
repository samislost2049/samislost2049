/**
 * AnimeDeveloperCharacter — Public API for the interactive mouse-reactive 2.5D character rig.
 *
 * Embedding example:
 *   import { AnimeDeveloperCharacter } from "./src/character.js";
 *   const girl = new AnimeDeveloperCharacter({ container: "#anime-character" });
 *   await girl.load();
 */

import { DEFAULT_CONFIG } from "./config.js";
import { CharacterPhysics, clamp } from "./physics.js";
import { EXPRESSIONS } from "./expressions.js";
import { MouseTracker } from "./mouseTracking.js";
import { AnimationController, CharacterState } from "./animationController.js";
import { CharacterRenderer } from "./renderer.js";
import { InteractionManager } from "./interactions.js";

export { CharacterState } from "./animationController.js";
export { EXPRESSION_NAMES } from "./expressions.js";

export class AnimeDeveloperCharacter {
  constructor(options = {}) {
    this.config = {
      ...DEFAULT_CONFIG,
      ...options,
      cooldowns: { ...DEFAULT_CONFIG.cooldowns, ...(options.cooldowns || {}) },
    };

    const reducedPref = typeof window !== "undefined"
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedPref && options.reducedMotion === undefined) {
      this.config.reducedMotion = true;
    }

    this.container = typeof this.config.container === "string"
      ? document.querySelector(this.config.container)
      : this.config.container;

    if (!this.container) {
      throw new Error(`AnimeDeveloperCharacter: container "${this.config.container}" not found.`);
    }

    this.physics = new CharacterPhysics();
    this.controller = new AnimationController((next, prev) => {
      this._emit("stateChange", { from: prev, to: next });
    });
    this.listeners = new Map();

    this.currentExpression = "neutral";
    this.overrideLook = null; // { x, y, until }
    this.blinkLock = false;
    this.nextBlinkAt = performance.now() + 2600;
    this.rafId = null;
    this.lastFrameTime = performance.now();
    this.paused = false;
    this.fxEl = null;

    this._onVisibility = this._onVisibility.bind(this);
    this._onResize = this._onResize.bind(this);
    this._loop = this._loop.bind(this);
  }

  get state() {
    return this.controller.state;
  }

  get isCoding() {
    return this.controller.codingActive;
  }

  get isSleeping() {
    return this.controller.sleepingActive;
  }

  on(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event).add(fn);
    return () => this.listeners.get(event).delete(fn);
  }

  _emit(event, payload) {
    const set = this.listeners.get(event);
    if (set) set.forEach((fn) => fn(payload));
  }

  async load() {
    // Load manifest if available
    try {
      const res = await fetch(this.config.manifestUrl);
      if (res.ok) {
        this.manifest = await res.json();
        if (!this.config.artworkUrl && this.manifest.baseArtwork) {
          this.config.artworkUrl = this.manifest.baseArtwork;
        }
      }
    } catch {
      this.manifest = { mode: "shader-2.5d" };
    }

    // Load illustration
    const image = await new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Failed to load artwork at ${this.config.artworkUrl}`));
      img.src = this.config.artworkUrl;
    });

    // Build DOM host inside container
    this.container.classList.add("adc-host");
    this.container.innerHTML = "";

    this.canvas = document.createElement("canvas");
    this.canvas.className = "adc-canvas";
    this.canvas.setAttribute("role", "img");
    this.canvas.setAttribute("aria-label", "Interactive anime developer character");
    this.container.appendChild(this.canvas);

    this.fxEl = document.createElement("div");
    this.fxEl.className = "adc-fx";
    this.fxEl.setAttribute("aria-hidden", "true");
    this.container.appendChild(this.fxEl);

    this.renderer = new CharacterRenderer(this.canvas, image);
    this.tracker = new MouseTracker({
      enabled: this.config.mouseTracking,
      idleAfterMs: this.config.idleAfterMs,
      sleepAfterMs: this.config.sleepAfterMs,
    });
    this.interactions = new InteractionManager(this.canvas, this, this.config.cooldowns);

    this.tracker.on((type, payload) => {
      if (type === "scroll") {
        this.physics.head.impulse(0, payload.direction * 0.14);
        this.physics.hairLeft.impulse(0, -payload.direction * 0.25);
        this.physics.hairRight.impulse(0, -payload.direction * 0.22);
      } else if (type === "idle" && this.config.idleAnimation && !this.isCoding && !this.isSleeping) {
        this._randomIdleAction();
      } else if (type === "sleep" && this.config.idleAnimation && !this.isCoding) {
        this.sleep();
      } else if (type === "wake" && this.isSleeping) {
        this.controller.sleepingActive = false;
        this.setExpression("softSmile", { duration: 2200 });
        this.lookAt(this.tracker.x, this.tracker.y, { duration: 900 });
      }
    });

    this._onResize();
    window.addEventListener("resize", this._onResize);
    document.addEventListener("visibilitychange", this._onVisibility);

    this._applyExpression("neutral");
    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame(this._loop);

    this._emit("ready", { mode: this.renderer.mode });

    // Subtle introductory smile on load
    if (this.config.idleAnimation && !this.config.reducedMotion) {
      setTimeout(() => this.wave(), 650);
    }
    return this;
  }

  _onVisibility() {
    this.paused = document.hidden;
    if (!this.paused) this.lastFrameTime = performance.now();
  }

  _onResize() {
    if (!this.container || !this.renderer) return;
    const rect = this.container.getBoundingClientRect();
    const size = Math.max(120, Math.min(rect.width || 560, rect.height || rect.width || 560));
    this.renderer.resize(size, size);
  }

  _spawnSymbol(text, leftPct, topPct) {
    if (!this.fxEl || this.config.reducedMotion) return;
    const el = document.createElement("span");
    el.className = "adc-symbol";
    el.textContent = text;
    el.style.left = `${leftPct}%`;
    el.style.top = `${topPct}%`;
    this.fxEl.appendChild(el);
    setTimeout(() => el.remove(), 2200);
  }

  _applyExpression(name) {
    const preset = EXPRESSIONS[name] || EXPRESSIONS.neutral;
    this.currentExpression = name;
    this.physics.smile.setTarget(preset.smile);
    this.physics.smirk.setTarget(preset.smirk);
    this.physics.browLift.setTarget(preset.browLift);
    this.physics.blush.setTarget(preset.blush);
    this.physics.mouthOpen.setTarget(preset.mouthOpen);
    this.physics.drowsy.setTarget(preset.drowsy);
    if (!this.blinkLock) {
      this.physics.blinkLeft.setTarget(preset.blinkLeft);
      this.physics.blinkRight.setTarget(preset.blinkRight);
    }
    this._emit("expression", { name });
  }

  _speedMs(ms) {
    return ms / Math.max(0.25, this.config.animationSpeed);
  }

  async _randomIdleAction() {
    const roll = Math.random();
    if (roll < 0.35) {
      await this.blink({ double: Math.random() < 0.35 });
    } else if (roll < 0.62) {
      await this.smile({ duration: 2400, intensity: 0.6 });
    } else if (roll < 0.82) {
      await this.lookAt((Math.random() - 0.5) * 1.1, (Math.random() - 0.5) * 0.6, { duration: 1800 });
    } else {
      await this.flickHair({ subtle: true });
    }
  }

  // ==================== PUBLIC DEVELOPER API ====================

  setConfig(partial = {}) {
    Object.assign(this.config, partial);
    if (this.tracker && partial.mouseTracking !== undefined) {
      this.tracker.enabled = partial.mouseTracking;
    }
  }

  lookAt(x = 0, y = 0, { duration = 0 } = {}) {
    const nx = clamp(x, -1, 1);
    const ny = clamp(y, -1, 1);
    this.overrideLook = {
      x: nx,
      y: ny,
      until: duration > 0 ? performance.now() + this._speedMs(duration) : Infinity,
    };
    if (duration > 0) {
      return this.controller.wait(this._speedMs(duration)).then(() => {
        if (this.overrideLook && performance.now() >= this.overrideLook.until - 5) {
          this.overrideLook = null;
        }
      });
    }
    return Promise.resolve();
  }

  clearLookOverride() {
    this.overrideLook = null;
  }

  async blink({ double = false } = {}) {
    if (this.blinkLock) return;
    this.blinkLock = true;
    try {
      const base = EXPRESSIONS[this.currentExpression]?.blinkLeft ?? 0;
      const baseR = EXPRESSIONS[this.currentExpression]?.blinkRight ?? 0;
      this.physics.blinkLeft.setTarget(1);
      this.physics.blinkRight.setTarget(1);
      await this.controller.wait(this._speedMs(115));
      this.physics.blinkLeft.setTarget(base);
      this.physics.blinkRight.setTarget(baseR);
      if (double) {
        await this.controller.wait(this._speedMs(135));
        this.physics.blinkLeft.setTarget(1);
        this.physics.blinkRight.setTarget(1);
        await this.controller.wait(this._speedMs(110));
        this.physics.blinkLeft.setTarget(base);
        this.physics.blinkRight.setTarget(baseR);
      }
    } finally {
      this.blinkLock = false;
    }
  }

  async wink(side = "right", duration = 560) {
    if (this.blinkLock) return;
    this.blinkLock = true;
    try {
      this._applyExpression(side === "left" ? "winkLeft" : "winkRight");
      await this.controller.wait(this._speedMs(duration));
      this._applyExpression(this.isSleeping ? "sleepy" : "neutral");
    } finally {
      this.blinkLock = false;
    }
  }

  async setExpression(name = "neutral", { duration = 0 } = {}) {
    this._applyExpression(name);
    if (duration > 0) {
      await this.controller.wait(this._speedMs(duration));
      if (!this.isSleeping && this.currentExpression === name) {
        this._applyExpression(this.isCoding ? "thoughtful" : "neutral");
      }
    }
  }

  async smile({ duration = 2200 } = {}) {
    return this.controller.runAction(CharacterState.SMILING, async () => {
      this._applyExpression("softSmile");
      await this.controller.wait(this._speedMs(duration));
      if (!this.isSleeping) this._applyExpression(this.isCoding ? "thoughtful" : "neutral");
    });
  }

  /**
   * Approximated hair flick using delayed spring impulses on hair/bangs/head.
   * Full articulated hand raising requires separated PSD/Live2D arm layers.
   */
  async flickHair({ subtle = false } = {}) {
    return this.controller.runAction(CharacterState.HAIR_FLICK, async () => {
      const amp = subtle ? 0.65 : 1.15;
      this.physics.head.impulse(0.22 * amp, -0.08 * amp);
      this.physics.headRoll.impulse(0.32 * amp);
      this.physics.hairRight.impulse(0.95 * amp, -0.45 * amp);
      this.physics.hairLeft.impulse(0.55 * amp, -0.25 * amp);
      this.physics.hairBangs.impulse(0.65 * amp, -0.18 * amp);
      this.physics.necklace.impulse(0.35 * amp);
      await this.controller.wait(this._speedMs(260));
      this.physics.hairRight.impulse(-0.42 * amp, 0.20 * amp);
      await this.controller.wait(this._speedMs(520));
    });
  }

  /**
   * Subtle upward spectacles nudge + crisp lens reflection sweep + confident smile.
   */
  async adjustGlasses() {
    return this.controller.runAction(CharacterState.GLASSES, async () => {
      this.physics.glassesOffsetY.setTarget(1.0);
      this.physics.glassesGlint.impulse(2.8);
      this.physics.head.impulse(0, -0.08);
      this._applyExpression("confident");
      await this.controller.wait(this._speedMs(420));
      this.physics.glassesOffsetY.setTarget(0.0);
      await this.controller.wait(this._speedMs(1100));
      if (!this.isSleeping) this._applyExpression(this.isCoding ? "thoughtful" : "neutral");
    });
  }

  /**
   * Subtle headphone cup fit impulse + optional musical note cue.
   */
  async putOnHeadphones({ adjustOnly = false } = {}) {
    return this.controller.runAction(CharacterState.HEADPHONES, async () => {
      this.physics.headphones.impulse(1.6);
      this.physics.headRoll.impulse(-0.22);
      this.physics.hairLeft.impulse(0.45, 0.15);
      await this.controller.wait(this._speedMs(320));
      this.physics.headphones.impulse(-0.8);
      if (!adjustOnly) {
        this._spawnSymbol("♪", 26, 20);
        setTimeout(() => this._spawnSymbol("♫", 35, 14), 380);
      }
      await this.controller.wait(this._speedMs(680));
    });
  }

  async wave() {
    return this.controller.runAction(CharacterState.WAVING, async () => {
      this._applyExpression("softSmile");
      this.physics.headRoll.impulse(0.28);
      this.physics.shoulder.impulse(0.35, -0.2);
      await this.controller.wait(this._speedMs(320));
      this.physics.headRoll.impulse(-0.34);
      await this.controller.wait(this._speedMs(360));
      this.physics.headRoll.impulse(0.22);
      await this.controller.wait(this._speedMs(900));
      if (!this.isSleeping) this._applyExpression("neutral");
    });
  }

  async startCoding() {
    this.controller.codingActive = true;
    this.controller.sleepingActive = false;
    this.controller.setState(CharacterState.CODING, true);
    this._applyExpression("thoughtful");
    this.physics.laptopGlow.setTarget(1.0);
    await this.lookAt(0.75, 0.25, { duration: 1800 });
  }

  stopCoding() {
    this.controller.codingActive = false;
    this.physics.laptopGlow.setTarget(0.0);
    this._applyExpression("softSmile");
    setTimeout(() => {
      if (!this.isCoding && !this.isSleeping) this._applyExpression("neutral");
    }, 1200);
    this.controller.setState(CharacterState.IDLE, true);
  }

  async stretch() {
    return this.controller.runAction(CharacterState.STRETCHING, async () => {
      this._applyExpression("closedSmile");
      this.physics.shoulder.setTarget(0, -0.75);
      this.physics.head.setTarget(0, -0.35);
      await this.controller.wait(this._speedMs(900));
      this.physics.shoulder.setTarget(0, 0);
      this.physics.head.setTarget(0, 0);
      await this.controller.wait(this._speedMs(550));
      if (!this.isSleeping) this._applyExpression("neutral");
    });
  }

  async sleep() {
    this.controller.sleepingActive = true;
    this.controller.codingActive = false;
    this.controller.setState(CharacterState.SLEEPING, true);
    this._applyExpression("sleepy");
    this._spawnSymbol("z", 70, 18);
  }

  idle() {
    this.controller.cancelAll();
    this._applyExpression("neutral");
    this.physics.laptopGlow.setTarget(0);
  }

  reset() {
    this.controller.cancelAll();
    this.overrideLook = null;
    this.physics.reset();
    this._applyExpression("neutral");
  }

  destroy() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    window.removeEventListener("resize", this._onResize);
    document.removeEventListener("visibilitychange", this._onVisibility);
    this.tracker?.detach();
    this.interactions?.destroy();
    this.controller.cancelAll();
  }

  // ==================== MAIN RAF LOOP ====================

  _loop(now) {
    this.rafId = requestAnimationFrame(this._loop);
    if (this.paused) return;

    const rawDt = Math.min(48, Math.max(4, now - this.lastFrameTime));
    this.lastFrameTime = now;
    const dtScale = (rawDt / 16.667) * Math.max(0.25, this.config.animationSpeed);
    const t = now * 0.001;

    this.tracker.update(now);

    // Randomized natural blinking (independent of body actions!)
    if (!this.blinkLock && !this.isSleeping && this.config.idleAnimation && !this.config.reducedMotion) {
      if (now >= this.nextBlinkAt) {
        const dbl = Math.random() < 0.22;
        this.blink({ double: dbl });
        const freq = Math.max(0.3, this.config.idleFrequency);
        this.nextBlinkAt = now + (2800 + Math.random() * 3400) / freq;
      }
    }

    // Target gaze from override, coding mode, sleeping, or live cursor tracking
    let targetX = 0;
    let targetY = 0;

    if (this.overrideLook && now < this.overrideLook.until) {
      targetX = this.overrideLook.x;
      targetY = this.overrideLook.y;
    } else if (this.isSleeping) {
      targetX = 0.08;
      targetY = 0.42;
    } else if (this.isCoding) {
      targetX = 0.62 + Math.sin(t * 2.2) * 0.06;
      targetY = 0.22 + Math.cos(t * 3.1) * 0.04;
    } else if (this.config.mouseTracking && !this.config.reducedMotion) {
      targetX = this.tracker.x;
      targetY = this.tracker.y + this.tracker.scrollPulse * 0.25;
    }

    // Feed physics targets
    const p = this.physics;
    p.eyes.setTarget(targetX, targetY);
    p.head.setTarget(targetX * 0.85, targetY * 0.72);
    p.headRoll.setTarget(targetX * 0.42 + (this.isSleeping ? -0.35 : 0));
    p.shoulder.setTarget(targetX * 0.24, targetY * 0.14);

    // Delayed secondary hair & pendant motion following head velocity
    const drift = this.config.reducedMotion ? 0 : Math.sin(t * 0.85) * 0.14;
    p.hairLeft.setTarget(-targetX * 0.45 + drift, -targetY * 0.20 + Math.cos(t * 0.7) * 0.08);
    p.hairRight.setTarget(-targetX * 0.48 - drift, -targetY * 0.22 + Math.sin(t * 0.65) * 0.09);
    p.hairBangs.setTarget(-targetX * 0.28 + drift * 0.5, -targetY * 0.12);
    p.necklace.setTarget(-targetX * 0.35 + Math.sin(t * 1.1) * 0.10);
    p.headphones.setTarget(Math.sin(t * 1.2) * 0.08);

    // Subtle coding pulse on laptop
    if (this.isCoding) {
      p.laptopGlow.setTarget(0.75 + Math.sin(t * 4.5) * 0.2);
      if (Math.random() < 0.008) this.physics.shoulder.impulse((Math.random() - 0.5) * 0.12, 0.06);
    }

    // Sleepy floating z
    if (this.isSleeping && Math.random() < 0.005) {
      this._spawnSymbol("z", 68 + Math.random() * 6, 18);
    }

    const state = p.step(dtScale, this.config.physics ? this.config.physicsStrength : 0);
    state.breath = this.config.reducedMotion ? 0 : Math.sin(t * (this.isSleeping ? 1.05 : 1.55));

    this.renderer.render(state, this.config);
  }
}
