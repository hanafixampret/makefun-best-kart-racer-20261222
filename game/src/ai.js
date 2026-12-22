// Rival drivers: each follows the racing line with a personal offset,
// brakes for the tight corners, drifts the long ones, sometimes takes
// the plank shortcut, and fires items when the moment looks right.

import { pointAt, sampleAt, SHORTCUT } from "./track.js";
import { forwardSpeed } from "./kart.js";

function angleDifference(a, b) {
  let diff = a - b;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function aiControls(kart, racers, raceTime, rand) {
  const speed = forwardSpeed(kart);
  const lookAhead = 16 + Math.max(0, speed) * 0.055;
  const wobble = Math.sin(raceTime * 0.35 + kart.aiWobble) * 26;
  let target = pointAt(kart.trackIndex + lookAhead, kart.aiOffset + wobble);

  // The brave ones dive for the plank shortcut across the hairpin.
  const nearShortcutEntry = kart.trackIndex > 228 && kart.trackIndex < 262;
  if (nearShortcutEntry && kart.id % 3 === 1) {
    target = { x: SHORTCUT.x2, y: SHORTCUT.y2 };
  }

  // Steer around hazards and slower karts directly ahead.
  for (const other of racers) {
    if (other.id === kart.id) continue;
    const dx = other.x - kart.x;
    const dy = other.y - kart.y;
    const ahead = dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle);
    const side = dx * -Math.sin(kart.angle) + dy * Math.cos(kart.angle);
    if (ahead > 10 && ahead < 120 && Math.abs(side) < 44) {
      target = {
        x: target.x - Math.sin(kart.angle) * Math.sign(side || 1) * -70,
        y: target.y + Math.cos(kart.angle) * Math.sign(side || 1) * -70,
      };
    }
  }

  const desired = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = angleDifference(desired, kart.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.1));

  // Brake by corner severity ahead; the best drivers brake latest.
  const corner = Math.max(
    sampleAt(kart.trackIndex + 22).curve,
    sampleAt(kart.trackIndex + 38).curve,
  );
  const cornerSpeed = 520 - corner * 620 * (1.06 - kart.skill);
  let throttle = 1;
  if (speed > cornerSpeed && Math.abs(diff) > 0.32) throttle = 0.25;
  if (Math.abs(diff) > 1.15) throttle = -0.4;
  if (kart.offroad) throttle = 1;

  // Drift the sweeping bends for the mini-turbo, like a player would.
  const drift = corner > 0.34 && corner < 0.85 && speed > 248 && Math.abs(steer) > 0.45;

  return { steer, throttle, drift };
}

export function aiWantsItem(kart, racers, dt, rand) {
  if (!kart.item || kart.finished || kart.spinTime > 0) return false;
  kart.aiItemDelay -= dt;
  if (kart.aiItemDelay > 0) return false;
  const ahead = racers.some((other) =>
    other.id !== kart.id &&
    other.progress > kart.progress &&
    other.progress - kart.progress < 90);
  const behind = racers.some((other) =>
    other.id !== kart.id &&
    kart.progress > other.progress &&
    kart.progress - other.progress < 55);
  let use = false;
  if (kart.item === "comet") use = ahead;
  else if (kart.item === "peel" || kart.item === "slick") use = behind || rand() < 0.25;
  else if (kart.item === "shield") use = true;
  else use = rand() < 0.8;
  if (use) kart.aiItemDelay = 2.5 + rand() * 4;
  return use;
}
