/**
 * Invisible anatomical hitbox manager mapped accurately onto the canvas illustration.
 * Fires hover, click, and double-click reactions with cooldowns and zero required buttons.
 */

import { HITBOXES } from "./config.js";

function hitTest(box, u, v) {
  if (box.shape === "rect") {
    return u >= box.x && u <= box.x + box.w && v >= box.y && v <= box.y + box.h;
  }
  if (box.shape === "ellipse") {
    const dx = (u - box.cx) / box.rx;
    const dy = (v - box.cy) / box.ry;
    return dx * dx + dy * dy <= 1.0;
  }
  return false;
}

export class InteractionManager {
  constructor(canvas, character, cooldowns = {}) {
    this.canvas = canvas;
    this.character = character;
    this.cooldowns = {
      hoverFace: 4200,
      hoverHair: 5000,
      hoverGlasses: 4800,
      hoverHeadphones: 5000,
      clickAction: 650,
      ...cooldowns,
    };
    this.lastFired = new Map();
    this.hoveredZone = null;

    this._onMove = this._onMove.bind(this);
    this._onClick = this._onClick.bind(this);
    this._onDblClick = this._onDblClick.bind(this);
    this._onLeave = this._onLeave.bind(this);

    canvas.addEventListener("pointermove", this._onMove, { passive: true });
    canvas.addEventListener("click", this._onClick);
    canvas.addEventListener("dblclick", this._onDblClick);
    canvas.addEventListener("pointerleave", this._onLeave);
  }

  destroy() {
    this.canvas.removeEventListener("pointermove", this._onMove);
    this.canvas.removeEventListener("click", this._onClick);
    this.canvas.removeEventListener("dblclick", this._onDblClick);
    this.canvas.removeEventListener("pointerleave", this._onLeave);
  }

  _toUV(e) {
    const rect = this.canvas.getBoundingClientRect();
    const u = (e.clientX - rect.left) / (rect.width || 1);
    const v = (e.clientY - rect.top) / (rect.height || 1);
    return { u, v };
  }

  _findZone(u, v) {
    for (const box of HITBOXES) {
      if (hitTest(box, u, v)) {
        return box.id === "hairRight" ? "hair" : box.id;
      }
    }
    return null;
  }

  _canFire(key, ms) {
    const now = performance.now();
    const prev = this.lastFired.get(key) ?? 0;
    if (now - prev < ms) return false;
    this.lastFired.set(key, now);
    return true;
  }

  _onMove(e) {
    const { u, v } = this._toUV(e);
    const zone = this._findZone(u, v);
    this.canvas.style.cursor = zone ? "pointer" : "default";

    if (zone === this.hoveredZone) return;
    this.hoveredZone = zone;
    if (!zone) return;

    if (zone === "face" && this._canFire("hoverFace", this.cooldowns.hoverFace)) {
      this.character.smile({ duration: 2200, intensity: 0.72 });
    } else if (zone === "hair" && this._canFire("hoverHair", this.cooldowns.hoverHair)) {
      this.character.flickHair({ subtle: true });
    } else if (zone === "glasses" && this._canFire("hoverGlasses", this.cooldowns.hoverGlasses)) {
      this.character.adjustGlasses();
    } else if (zone === "headphones" && this._canFire("hoverHeadphones", this.cooldowns.hoverHeadphones)) {
      this.character.putOnHeadphones({ adjustOnly: true });
    }
  }

  _onLeave() {
    this.hoveredZone = null;
    this.canvas.style.cursor = "default";
  }

  _onClick(e) {
    const { u, v } = this._toUV(e);
    const zone = this._findZone(u, v);
    if (!zone || !this._canFire("click", this.cooldowns.clickAction)) return;

    if (zone === "face") {
      Math.random() < 0.5 ? this.character.wink("right") : this.character.smile({ duration: 2600 });
    } else if (zone === "hair") {
      this.character.flickHair();
    } else if (zone === "glasses") {
      this.character.adjustGlasses();
    } else if (zone === "headphones") {
      this.character.putOnHeadphones();
    } else if (zone === "laptop") {
      this.character.isCoding ? this.character.stopCoding() : this.character.startCoding();
    }
  }

  _onDblClick() {
    this.character.setExpression("confident", { duration: 3000 });
  }
}
