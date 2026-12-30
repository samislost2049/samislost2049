/**
 * Core configuration & calibrated landmarks for the 1254x1254 reference illustration.
 * Coordinates are normalized (0..1) with (0, 0) at top-left.
 */

export const DEFAULT_CONFIG = {
  container: "#anime-character",
  manifestUrl: "./assets/character/manifest.json",
  artworkUrl: "./assets/character/base/portrait.jpg",
  mouseTracking: true,
  idleAnimation: true,
  physics: true,
  reducedMotion: false,

  // Sensitivities & tuning
  eyeSensitivity: 1.0,
  headSensitivity: 1.0,
  physicsStrength: 1.0,
  expressionIntensity: 1.0,
  animationSpeed: 1.0,
  idleFrequency: 1.0,
  characterScale: 1.0,
  positionX: 0,
  positionY: 0,

  // Interaction cooldowns (ms)
  cooldowns: {
    hoverFace: 4200,
    hoverHair: 5000,
    hoverGlasses: 4800,
    hoverHeadphones: 5000,
    clickAction: 650,
  },

  // Idle timers (ms)
  idleAfterMs: 10000,
  sleepAfterMs: 30000,
};

export const LANDMARKS = {
  headPivot: [0.560, 0.295],
  leftEye: [0.528, 0.273],
  rightEye: [0.642, 0.258],
  leftEyeSize: [0.040, 0.021],
  rightEyeSize: [0.032, 0.019],
  leftPupil: [0.545, 0.276],
  rightPupil: [0.652, 0.261],
  leftBrow: [0.534, 0.228],
  rightBrow: [0.635, 0.214],
  glassesLeft: [0.536, 0.295],
  glassesRight: [0.654, 0.278],
  glassesLeftSize: [0.056, 0.048],
  glassesRightSize: [0.050, 0.044],
  glassesBridge: [0.602, 0.278],
  nose: [0.614, 0.328],
  mouth: [0.612, 0.378],
  leftCheek: [0.520, 0.352],
  rightCheek: [0.654, 0.332],
  headphoneCup: [0.328, 0.332],
  hand: [0.678, 0.388],
  necklace: [0.512, 0.672],
  laptop: [0.888, 0.355],
  hairLeft: [0.260, 0.560],
  hairRight: [0.795, 0.540],
  torsoPivot: [0.480, 0.720],
};

/**
 * Invisible anatomical hit areas aligned to the illustration (normalized 0..1).
 */
export const HITBOXES = [
  { id: "glasses", shape: "rect", x: 0.485, y: 0.232, w: 0.215, h: 0.095 },
  { id: "headphones", shape: "ellipse", cx: 0.330, cy: 0.330, rx: 0.075, ry: 0.100 },
  { id: "laptop", shape: "rect", x: 0.785, y: 0.275, w: 0.205, h: 0.155 },
  { id: "face", shape: "ellipse", cx: 0.585, cy: 0.305, rx: 0.115, ry: 0.145 },
  { id: "hair", shape: "ellipse", cx: 0.295, cy: 0.540, rx: 0.145, ry: 0.240 },
  { id: "hairRight", shape: "ellipse", cx: 0.785, cy: 0.500, rx: 0.115, ry: 0.200 },
];
