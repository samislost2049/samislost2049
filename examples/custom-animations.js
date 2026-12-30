/**
 * Example animation sequences using the AnimeDeveloperCharacter API.
 */
import { AnimeDeveloperCharacter } from "../src/character.js";

export async function runIntroSequence(girl) {
  await girl.wave();
  await girl.flickHair();
  await girl.adjustGlasses();
  await girl.smile({ duration: 1800 });
  await girl.startCoding();
}

export async function runParallelDemo(girl) {
  await Promise.all([
    girl.lookAt(0.45, -0.15, { duration: 1600 }),
    girl.smile({ duration: 1600 }),
    girl.blink({ double: true }),
  ]);
}

export async function mountIntoPortfolio(selector = "#anime-character") {
  const girl = new AnimeDeveloperCharacter({
    container: selector,
    mouseTracking: true,
    idleAnimation: true,
    physics: true,
    eyeSensitivity: 1.0,
    headSensitivity: 1.0,
    physicsStrength: 1.0,
  });

  await girl.load();
  return girl;
}
