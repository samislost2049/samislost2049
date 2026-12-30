/**
 * Priority-based animation state machine with independent facial, eye, and body channels.
 * Supports async sequencing (await girl.flickHair()), cooldowns, blinking during actions,
 * and clean return-to-idle transitions.
 */

export const CharacterState = {
  IDLE: "idle",
  TRACKING: "tracking",
  BLINKING: "blinking",
  HAIR_FLICK: "hairFlick",
  SMILING: "smiling",
  HEADPHONES: "headphones",
  GLASSES: "glasses",
  WAVING: "waving",
  CODING: "coding",
  STRETCHING: "stretching",
  SLEEPING: "sleeping",
};

const PRIORITY = {
  [CharacterState.IDLE]: 0,
  [CharacterState.TRACKING]: 1,
  [CharacterState.BLINKING]: 1,
  [CharacterState.SMILING]: 2,
  [CharacterState.CODING]: 3,
  [CharacterState.SLEEPING]: 3,
  [CharacterState.HAIR_FLICK]: 4,
  [CharacterState.GLASSES]: 4,
  [CharacterState.HEADPHONES]: 4,
  [CharacterState.WAVING]: 5,
  [CharacterState.STRETCHING]: 5,
};

export class AnimationController {
  constructor(onStateChange) {
    this.state = CharacterState.IDLE;
    this.onStateChange = onStateChange || (() => {});
    this.activeToken = 0;
    this.listeners = new Map();
    this.codingActive = false;
    this.sleepingActive = false;
    this.timers = new Set();
  }

  on(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event).add(fn);
    return () => this.listeners.get(event).delete(fn);
  }

  emit(event, payload) {
    const set = this.listeners.get(event);
    if (set) set.forEach((fn) => fn(payload));
  }

  wait(ms) {
    return new Promise((resolve) => {
      const id = setTimeout(() => {
        this.timers.delete(id);
        resolve();
      }, ms);
      this.timers.add(id);
    });
  }

  setState(next, force = false) {
    if (next === this.state) return true;
    const currP = PRIORITY[this.state] ?? 0;
    const nextP = PRIORITY[next] ?? 0;
    if (!force && nextP < currP) return false;
    const prev = this.state;
    this.state = next;
    this.onStateChange(next, prev);
    this.emit("stateChange", { from: prev, to: next });
    return true;
  }

  /**
   * Runs a body-channel action with priority checking and clean return-to-idle.
   */
  async runAction(stateName, fn, { force = false } = {}) {
    if (!this.setState(stateName, force)) return false;
    const token = ++this.activeToken;
    const isCurrent = () => this.activeToken === token;
    try {
      await fn(isCurrent);
    } finally {
      if (isCurrent()) {
        if (this.codingActive) this.setState(CharacterState.CODING, true);
        else if (this.sleepingActive) this.setState(CharacterState.SLEEPING, true);
        else this.setState(CharacterState.IDLE, true);
      }
    }
    return true;
  }

  cancelAll() {
    this.activeToken++;
    this.timers.forEach((id) => clearTimeout(id));
    this.timers.clear();
    this.codingActive = false;
    this.sleepingActive = false;
    this.setState(CharacterState.IDLE, true);
  }
}
