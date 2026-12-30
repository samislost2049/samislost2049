/**
 * Damped spring physics solvers for natural secondary motion:
 * head inertia, hair curls, flyaway strands, headphones, sleeves, and pendant.
 */

export class Spring1D {
  constructor(value = 0, stiffness = 0.08, damping = 0.80) {
    this.value = value;
    this.target = value;
    this.velocity = 0;
    this.stiffness = stiffness;
    this.damping = damping;
  }

  setTarget(target) {
    this.target = target;
  }

  impulse(force) {
    this.velocity += force;
  }

  step(dtScale = 1) {
    const k = Math.min(0.45, this.stiffness * dtScale);
    const d = Math.pow(this.damping, dtScale);
    this.velocity += (this.target - this.value) * k;
    this.velocity *= d;
    this.value += this.velocity;
    return this.value;
  }

  snap(value = 0) {
    this.value = value;
    this.target = value;
    this.velocity = 0;
  }
}

export class Spring2D {
  constructor(x = 0, y = 0, stiffness = 0.08, damping = 0.80) {
    this.x = new Spring1D(x, stiffness, damping);
    this.y = new Spring1D(y, stiffness, damping);
  }

  setTarget(x, y) {
    this.x.setTarget(x);
    this.y.setTarget(y);
  }

  impulse(fx, fy) {
    this.x.impulse(fx);
    this.y.impulse(fy);
  }

  step(dtScale = 1) {
    return {
      x: this.x.step(dtScale),
      y: this.y.step(dtScale),
    };
  }

  snap(x = 0, y = 0) {
    this.x.snap(x);
    this.y.snap(y);
  }
}

/**
 * Multi-channel rig physics container.
 * Different stiffness/damping values produce realistic follow-through delays.
 */
export class CharacterPhysics {
  constructor() {
    this.eyes = new Spring2D(0, 0, 0.22, 0.72);
    this.head = new Spring2D(0, 0, 0.075, 0.82);
    this.headRoll = new Spring1D(0, 0.065, 0.83);
    this.shoulder = new Spring2D(0, 0, 0.055, 0.84);

    // Delayed secondary motion for hair groups
    this.hairLeft = new Spring2D(0, 0, 0.042, 0.86);
    this.hairRight = new Spring2D(0, 0, 0.038, 0.87);
    this.hairBangs = new Spring2D(0, 0, 0.062, 0.83);

    // Accessories
    this.glassesOffsetY = new Spring1D(0, 0.14, 0.76);
    this.glassesGlint = new Spring1D(0, 0.06, 0.85);
    this.headphones = new Spring1D(0, 0.07, 0.82);
    this.necklace = new Spring1D(0, 0.035, 0.88);
    this.laptopGlow = new Spring1D(0, 0.09, 0.80);

    // Eyelids & expression channels (0..1)
    this.blinkLeft = new Spring1D(0, 0.34, 0.65);
    this.blinkRight = new Spring1D(0, 0.34, 0.65);
    this.smile = new Spring1D(0, 0.09, 0.80);
    this.smirk = new Spring1D(0, 0.09, 0.80);
    this.browLift = new Spring1D(0, 0.09, 0.80);
    this.blush = new Spring1D(0, 0.06, 0.85);
    this.mouthOpen = new Spring1D(0, 0.12, 0.78);
    this.drowsy = new Spring1D(0, 0.04, 0.88);
    this.focus = new Spring1D(0, 0.08, 0.84);
  }

  step(dtScale = 1, strength = 1) {
    const s = Math.max(0, strength);
    return {
      eyes: this.eyes.step(dtScale),
      head: this.head.step(dtScale),
      headRoll: this.headRoll.step(dtScale),
      shoulder: this.shoulder.step(dtScale),
      hairLeft: this.hairLeft.step(dtScale),
      hairRight: this.hairRight.step(dtScale),
      hairBangs: this.hairBangs.step(dtScale),
      glassesOffsetY: this.glassesOffsetY.step(dtScale),
      glassesGlint: this.glassesGlint.step(dtScale),
      headphones: this.headphones.step(dtScale),
      necklace: this.necklace.step(dtScale),
      laptopGlow: this.laptopGlow.step(dtScale),
      blinkLeft: clamp01(this.blinkLeft.step(dtScale)),
      blinkRight: clamp01(this.blinkRight.step(dtScale)),
      smile: this.smile.step(dtScale),
      smirk: this.smirk.step(dtScale),
      browLift: this.browLift.step(dtScale),
      blush: clamp01(this.blush.step(dtScale)),
      mouthOpen: clamp01(this.mouthOpen.step(dtScale)),
      drowsy: clamp01(this.drowsy.step(dtScale)),
      focus: clamp01(this.focus.step(dtScale)),
      strength: s,
    };
  }

  reset() {
    this.eyes.snap(0, 0);
    this.head.snap(0, 0);
    this.headRoll.snap(0);
    this.shoulder.snap(0, 0);
    this.hairLeft.snap(0, 0);
    this.hairRight.snap(0, 0);
    this.hairBangs.snap(0, 0);
    this.glassesOffsetY.snap(0);
    this.glassesGlint.snap(0);
    this.headphones.snap(0);
    this.necklace.snap(0);
    this.laptopGlow.snap(0);
    this.blinkLeft.snap(0);
    this.blinkRight.snap(0);
    this.smile.snap(0);
    this.smirk.snap(0);
    this.browLift.snap(0);
    this.blush.snap(0);
    this.mouthOpen.snap(0);
    this.drowsy.snap(0);
    this.focus.snap(0);
  }
}

export function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

export function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
