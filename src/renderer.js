/**
 * High-DPI WebGL 2.5D character deformation shader + graceful Canvas2D fallback.
 *
 * Uses the actual high-resolution illustrated portrait (never geometric SVG substitutes)
 * and applies smooth landmark-calibrated UV warps for:
 *  - Continuous eye & pupil tracking clamped inside eye contours
 *  - Natural skin-toned upper/lower eyelid blink & wink with lash curve
 *  - Subtle 2.5D head yaw / pitch / roll & shoulder breathing
 *  - Soft smile / smirk / brow / cheek lift / blush bloom
 *  - Spectacles lens specular reflection sweep & slight upward nudge
 *  - Delayed spring-driven left/right hair & bangs sway
 *  - Subtle necklace swing & laptop screen glow
 *  - Clean feathered vignette so dark backdrop blends seamlessly
 */

import { LANDMARKS } from "./config.js";

const VERT_SRC = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const FRAG_SRC = `
  precision highp float;
  varying vec2 v_uv;

  uniform sampler2D u_tex;
  uniform vec2 u_eye;          // pupil tracking (-1..1)
  uniform vec2 u_head;         // head yaw/pitch (-1..1)
  uniform float u_headRoll;    // head roll (radians)
  uniform vec2 u_shoulder;     // shoulder shift
  uniform vec2 u_hairL;        // left hair spring
  uniform vec2 u_hairR;        // right hair spring
  uniform vec2 u_hairBangs;    // bangs secondary motion
  uniform float u_glassesY;    // upward glasses nudge
  uniform float u_glint;       // lens reflection sweep (-1..1)
  uniform float u_headphones;  // subtle cup bounce
  uniform float u_necklace;    // pendant sway
  uniform float u_laptopGlow;  // laptop screen glow (0..1)
  uniform float u_blinkL;      // 0 open .. 1 closed
  uniform float u_blinkR;      // 0 open .. 1 closed
  uniform float u_smile;       // smile amount
  uniform float u_smirk;       // asymmetric smirk
  uniform float u_browLift;    // eyebrow lift (-1..1)
  uniform float u_blush;       // rosy blush intensity
  uniform float u_mouthOpen;   // slight mouth parting
  uniform float u_breath;      // breathing phase (-1..1)
  uniform float u_scale;       // character zoom
  uniform vec2 u_posOffset;    // position offset

  // Smooth Gaussian falloff around a normalized point
  float gauss(vec2 p, vec2 c, vec2 r) {
    vec2 d = (p - c) / r;
    return exp(-dot(d, d));
  }

  float ellipseMask(vec2 p, vec2 c, vec2 r, float feather) {
    float d = length((p - c) / r);
    return 1.0 - smoothstep(1.0 - feather, 1.0 + feather, d);
  }

  vec2 rotateAround(vec2 p, vec2 pivot, float a) {
    float s = sin(a);
    float c = cos(a);
    p -= pivot;
    return vec2(p.x * c - p.y * s, p.x * s + p.y * c) + pivot;
  }

  void main() {
    // Base framing + zoom/position
    vec2 uv = (v_uv - 0.5) / max(0.5, u_scale) + 0.5 - u_posOffset;

    // Gentle breathing anchored near bottom
    float breathWeight = smoothstep(1.0, 0.28, uv.y) * smoothstep(0.05, 0.95, 1.0 - abs(uv.x - 0.52) * 1.15);
    uv.y += u_breath * 0.0045 * breathWeight;
    uv.x += (uv.x - 0.50) * (-u_breath * 0.004 * breathWeight);

    // Shoulder subtle shift
    float shoulderMask = gauss(uv, vec2(0.48, 0.72), vec2(0.42, 0.22));
    uv -= u_shoulder * vec2(0.006, 0.004) * shoulderMask;

    // Head pivot rotation + subtle 2.5D head translation
    vec2 headPivot = vec2(${LANDMARKS.headPivot[0].toFixed(3)}, ${LANDMARKS.headPivot[1].toFixed(3)});
    float headMask = gauss(uv, headPivot, vec2(0.185, 0.205));
    float upperMask = gauss(uv, vec2(0.53, 0.24), vec2(0.28, 0.25));
    uv = rotateAround(uv, headPivot, -u_headRoll * 0.075 * upperMask);
    uv -= u_head * vec2(0.014, 0.010) * headMask;

    // Slight nose/face perspective shift for convincing 2.5D depth
    float faceCenterMask = gauss(uv, vec2(${LANDMARKS.nose[0].toFixed(3)}, ${LANDMARKS.nose[1].toFixed(3)}), vec2(0.095, 0.095));
    uv -= u_head * vec2(0.0065, 0.0045) * faceCenterMask;

    // Hair delayed spring physics (left mass, right mass, crown bangs)
    float hairLMask = gauss(uv, vec2(${LANDMARKS.hairLeft[0].toFixed(3)}, ${LANDMARKS.hairLeft[1].toFixed(3)}), vec2(0.18, 0.30))
                    * (1.0 - gauss(uv, vec2(0.58, 0.30), vec2(0.14, 0.14)));
    float hairRMask = gauss(uv, vec2(${LANDMARKS.hairRight[0].toFixed(3)}, ${LANDMARKS.hairRight[1].toFixed(3)}), vec2(0.16, 0.28))
                    * (1.0 - gauss(uv, vec2(0.58, 0.30), vec2(0.14, 0.14)));
    float bangsMask = gauss(uv, vec2(0.51, 0.19), vec2(0.14, 0.11));
    uv -= u_hairL * vec2(0.018, 0.010) * hairLMask;
    uv -= u_hairR * vec2(0.016, 0.010) * hairRMask;
    uv -= u_hairBangs * vec2(0.010, 0.006) * bangsMask;

    // Headphones subtle inertia
    float cupMask = ellipseMask(uv, vec2(${LANDMARKS.headphoneCup[0].toFixed(3)}, ${LANDMARKS.headphoneCup[1].toFixed(3)}), vec2(0.075, 0.098), 0.22);
    uv.y -= u_headphones * 0.007 * cupMask;

    // Pendant necklace subtle pendulum sway
    float neckMask = gauss(uv, vec2(${LANDMARKS.necklace[0].toFixed(3)}, ${LANDMARKS.necklace[1].toFixed(3)}), vec2(0.042, 0.045));
    uv.x -= u_necklace * 0.010 * neckMask;

    // Glasses slight upward push during adjustGlasses()
    float gL = ellipseMask(uv, vec2(${LANDMARKS.glassesLeft[0].toFixed(3)}, ${LANDMARKS.glassesLeft[1].toFixed(3)}), vec2(${LANDMARKS.glassesLeftSize[0].toFixed(3)}, ${LANDMARKS.glassesLeftSize[1].toFixed(3)}), 0.18);
    float gR = ellipseMask(uv, vec2(${LANDMARKS.glassesRight[0].toFixed(3)}, ${LANDMARKS.glassesRight[1].toFixed(3)}), vec2(${LANDMARKS.glassesRightSize[0].toFixed(3)}, ${LANDMARKS.glassesRightSize[1].toFixed(3)}), 0.18);
    float glassesRim = max(gL, gR) - 0.55 * (gL * 0.8 + gR * 0.8);
    uv.y += u_glassesY * 0.009 * clamp(max(gL, gR), 0.0, 1.0);

    // Eyebrow lift/relax
    float bLMask = gauss(uv, vec2(${LANDMARKS.leftBrow[0].toFixed(3)}, ${LANDMARKS.leftBrow[1].toFixed(3)}), vec2(0.052, 0.022));
    float bRMask = gauss(uv, vec2(${LANDMARKS.rightBrow[0].toFixed(3)}, ${LANDMARKS.rightBrow[1].toFixed(3)}), vec2(0.044, 0.020));
    uv.y += u_browLift * 0.0065 * (bLMask + bRMask);

    // Mouth smile / smirk corner warp + subtle lip parting
    vec2 mouthC = vec2(${LANDMARKS.mouth[0].toFixed(3)}, ${LANDMARKS.mouth[1].toFixed(3)});
    float cornerL = gauss(uv, mouthC + vec2(-0.036, 0.004), vec2(0.024, 0.020));
    float cornerR = gauss(uv, mouthC + vec2(0.036, -0.002), vec2(0.024, 0.020));
    float cheekL = gauss(uv, vec2(${LANDMARKS.leftCheek[0].toFixed(3)}, ${LANDMARKS.leftCheek[1].toFixed(3)}), vec2(0.050, 0.038));
    float cheekR = gauss(uv, vec2(${LANDMARKS.rightCheek[0].toFixed(3)}, ${LANDMARKS.rightCheek[1].toFixed(3)}), vec2(0.044, 0.034));
    uv.y += (u_smile * 0.0055 + u_smirk * 0.002) * cornerL;
    uv.y += (u_smile * 0.0055 + u_smirk * 0.007) * cornerR;
    uv.y += u_smile * 0.0022 * (cheekL + cheekR);

    float lowerLip = gauss(uv, mouthC + vec2(0.0, 0.011), vec2(0.028, 0.012));
    uv.y -= u_mouthOpen * 0.0055 * lowerLip;

    // Clamped eye/pupil tracking inside eye apertures
    vec2 eyeL = vec2(${LANDMARKS.leftEye[0].toFixed(3)}, ${LANDMARKS.leftEye[1].toFixed(3)});
    vec2 eyeR = vec2(${LANDMARKS.rightEye[0].toFixed(3)}, ${LANDMARKS.rightEye[1].toFixed(3)});
    vec2 eyeLSize = vec2(${LANDMARKS.leftEyeSize[0].toFixed(3)}, ${LANDMARKS.leftEyeSize[1].toFixed(3)});
    vec2 eyeRSize = vec2(${LANDMARKS.rightEyeSize[0].toFixed(3)}, ${LANDMARKS.rightEyeSize[1].toFixed(3)});

    float pupilLMask = ellipseMask(uv, vec2(${LANDMARKS.leftPupil[0].toFixed(3)}, ${LANDMARKS.leftPupil[1].toFixed(3)}), vec2(0.020, 0.014), 0.35)
                     * ellipseMask(uv, eyeL, eyeLSize, 0.18);
    float pupilRMask = ellipseMask(uv, vec2(${LANDMARKS.rightPupil[0].toFixed(3)}, ${LANDMARKS.rightPupil[1].toFixed(3)}), vec2(0.016, 0.013), 0.35)
                     * ellipseMask(uv, eyeR, eyeRSize, 0.18);

    vec2 eyeShift = u_eye * vec2(0.0095, 0.0055);
    vec2 sampleUV = clamp(uv - eyeShift * (pupilLMask + pupilRMask), vec2(0.002), vec2(0.998));

    vec4 col = texture2D(u_tex, sampleUV);

    // Subtle soft warm rosy blush bloom on cheeks during smile / shy / hover
    float blushZone = clamp(cheekL + cheekR, 0.0, 1.0);
    col.rgb = mix(col.rgb, col.rgb + vec3(0.14, 0.025, 0.055), blushZone * u_blush * 0.42);

    // Natural skin-toned eyelid blinking & winking with dark upper lash curve
    float lidL = ellipseMask(uv, eyeL, eyeLSize * vec2(1.06, 1.08), 0.16);
    float lidR = ellipseMask(uv, eyeR, eyeRSize * vec2(1.06, 1.08), 0.16);
    vec3 skinTone = vec3(0.76, 0.57, 0.47);
    vec3 lashColor = vec3(0.09, 0.07, 0.08);

    // Left eye lid wipe (top-down closing curve)
    float localLY = (uv.y - (eyeL.y - eyeLSize.y)) / (eyeLSize.y * 2.0);
    float curveL = pow((uv.x - eyeL.x) / eyeLSize.x, 2.0) * 0.14;
    float coverL = lidL * smoothstep(u_blinkL * 1.18 - curveL, u_blinkL * 1.18 - curveL - 0.12, localLY);
    float lashL = lidL * u_blinkL * exp(-pow((localLY - (u_blinkL * 1.04 - curveL)) * 8.5, 2.0));
    col.rgb = mix(col.rgb, skinTone * (0.94 + 0.08 * localLY), clamp(coverL * u_blinkL, 0.0, 1.0));
    col.rgb = mix(col.rgb, lashColor, clamp(lashL * 0.92, 0.0, 1.0));

    // Right eye lid wipe
    float localRY = (uv.y - (eyeR.y - eyeRSize.y)) / (eyeRSize.y * 2.0);
    float curveR = pow((uv.x - eyeR.x) / eyeRSize.x, 2.0) * 0.14;
    float coverR = lidR * smoothstep(u_blinkR * 1.18 - curveR, u_blinkR * 1.18 - curveR - 0.12, localRY);
    float lashR = lidR * u_blinkR * exp(-pow((localRY - (u_blinkR * 1.04 - curveR)) * 8.5, 2.0));
    col.rgb = mix(col.rgb, skinTone * (0.92 + 0.08 * localRY), clamp(coverR * u_blinkR, 0.0, 1.0));
    col.rgb = mix(col.rgb, lashColor, clamp(lashR * 0.92, 0.0, 1.0));

    // Dynamic diagonal specular glass glint sweeping across ONLY spectacles lenses
    float lensMask = clamp(gL + gR, 0.0, 1.0);
    float diag = (uv.x - 0.59) * 1.1 + (uv.y - 0.28) * 0.65 - (u_head.x * 0.04 + u_glint * 0.14);
    float streak1 = exp(-pow(diag * 34.0, 2.0)) * 0.24;
    float streak2 = exp(-pow((diag + 0.032) * 52.0, 2.0)) * 0.11;
    col.rgb += vec3(0.96, 0.93, 0.98) * (streak1 + streak2) * lensMask;

    // Subtle laptop coding screen glow
    float laptopMask = gauss(uv, vec2(${LANDMARKS.laptop[0].toFixed(3)}, ${LANDMARKS.laptop[1].toFixed(3)}), vec2(0.085, 0.065));
    col.rgb += vec3(0.84, 0.60, 0.72) * laptopMask * u_laptopGlow * 0.30;

    // Soft radial vignette so dark edges dissolve cleanly into transparent dark background
    float edgeFade = smoothstep(0.0, 0.08, v_uv.x) * smoothstep(1.0, 0.92, v_uv.x)
                   * smoothstep(0.0, 0.08, v_uv.y) * smoothstep(1.0, 0.94, v_uv.y);
    float bgLum = dot(col.rgb, vec3(0.299, 0.587, 0.114));
    gl_FragColor = vec4(col.rgb, edgeFade * (0.98 + bgLum * 0.02));
  }
`;

function compileShader(gl, type, source) {
  const s = gl.createShader(type);
  gl.shaderSource(s, source);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(s);
    gl.deleteShader(s);
    throw new Error(`Shader compile error: ${info}`);
  }
  return s;
}

export class CharacterRenderer {
  constructor(canvas, image) {
    this.canvas = canvas;
    this.image = image;
    this.mode = "webgl";
    this.gl = null;
    this.ctx2d = null;
    this.uniforms = {};
    this._init();
  }

  _init() {
    try {
      const gl = this.canvas.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: false });
      if (!gl) throw new Error("WebGL unavailable");
      this.gl = gl;

      const prog = gl.createProgram();
      gl.attachShader(prog, compileShader(gl, gl.VERTEX_SHADER, VERT_SRC));
      gl.attachShader(prog, compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(prog));
      }
      gl.useProgram(prog);

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, "a_pos");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.image);

      const names = [
        "u_eye", "u_head", "u_headRoll", "u_shoulder",
        "u_hairL", "u_hairR", "u_hairBangs",
        "u_glassesY", "u_glint", "u_headphones", "u_necklace", "u_laptopGlow",
        "u_blinkL", "u_blinkR", "u_smile", "u_smirk", "u_browLift",
        "u_blush", "u_mouthOpen", "u_breath", "u_scale", "u_posOffset",
      ];
      names.forEach((n) => {
        this.uniforms[n] = gl.getUniformLocation(prog, n);
      });
    } catch (err) {
      console.warn("[AnimeDeveloperCharacter] Falling back to Canvas2D:", err.message);
      this.mode = "canvas2d";
      this.ctx2d = this.canvas.getContext("2d");
    }
  }

  resize(cssWidth, cssHeight) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(cssWidth * dpr));
    const h = Math.max(1, Math.round(cssHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    if (this.gl) this.gl.viewport(0, 0, w, h);
  }

  render(p, cfg = {}) {
    if (this.mode === "webgl" && this.gl) {
      const gl = this.gl;
      const u = this.uniforms;
      const s = p.strength;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(u.u_eye, p.eyes.x * cfg.eyeSensitivity, p.eyes.y * cfg.eyeSensitivity);
      gl.uniform2f(u.u_head, p.head.x * cfg.headSensitivity, p.head.y * cfg.headSensitivity);
      gl.uniform1f(u.u_headRoll, p.headRoll * cfg.headSensitivity);
      gl.uniform2f(u.u_shoulder, p.shoulder.x * s, p.shoulder.y * s);
      gl.uniform2f(u.u_hairL, p.hairLeft.x * s, p.hairLeft.y * s);
      gl.uniform2f(u.u_hairR, p.hairRight.x * s, p.hairRight.y * s);
      gl.uniform2f(u.u_hairBangs, p.hairBangs.x * s, p.hairBangs.y * s);
      gl.uniform1f(u.u_glassesY, p.glassesOffsetY);
      gl.uniform1f(u.u_glint, p.glassesGlint);
      gl.uniform1f(u.u_headphones, p.headphones * s);
      gl.uniform1f(u.u_necklace, p.necklace * s);
      gl.uniform1f(u.u_laptopGlow, p.laptopGlow);
      gl.uniform1f(u.u_blinkL, p.blinkLeft);
      gl.uniform1f(u.u_blinkR, p.blinkRight);
      gl.uniform1f(u.u_smile, p.smile * cfg.expressionIntensity);
      gl.uniform1f(u.u_smirk, p.smirk * cfg.expressionIntensity);
      gl.uniform1f(u.u_browLift, p.browLift * cfg.expressionIntensity);
      gl.uniform1f(u.u_blush, p.blush * cfg.expressionIntensity);
      gl.uniform1f(u.u_mouthOpen, p.mouthOpen * cfg.expressionIntensity);
      gl.uniform1f(u.u_breath, p.breath || 0);
      gl.uniform1f(u.u_scale, cfg.characterScale || 1);
      gl.uniform2f(u.u_posOffset, cfg.positionX || 0, cfg.positionY || 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return;
    }

    // Graceful Canvas2D fallback (preserves crisp illustration + subtle tilt/breathing)
    if (this.ctx2d) {
      const ctx = this.ctx2d;
      const w = this.canvas.width;
      const h = this.canvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w / 2 + p.head.x * 8, h / 2 + p.head.y * 6 + (p.breath || 0) * 3);
      ctx.rotate(p.headRoll * 0.04);
      const scale = cfg.characterScale || 1;
      ctx.drawImage(this.image, (-w * scale) / 2, (-h * scale) / 2, w * scale, h * scale);
      ctx.restore();
    }
  }
}
