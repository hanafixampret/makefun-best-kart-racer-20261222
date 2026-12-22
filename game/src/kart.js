// Kart physics with intent: grip you can feel, a drift that charges in
// three visible tiers, grass that slows you, and hits that spin you once.

import { locateOnTrack, pointAt, progressDelta, SAMPLES, surfaceAt } from "./track.js";

export const RACER_DEFS = [
  { name: "You", color: "#ffcf3f", trim: "#20242c", helmet: "#ff5d47", skill: 1.0 },
  { name: "Pippa", color: "#ff5d8f", trim: "#ffffff", helmet: "#ffe3ee", skill: 0.965 },
  { name: "Bram", color: "#3fa7ff", trim: "#0d2c4d", helmet: "#dff2ff", skill: 0.95 },
  { name: "Noor", color: "#2fd4a7", trim: "#083b30", helmet: "#fff3b0", skill: 0.975 },
  { name: "Tiko", color: "#ff8a3d", trim: "#4d2400", helmet: "#2b2b3a", skill: 0.935 },
  { name: "Veda", color: "#9b5de5", trim: "#f3e8ff", helmet: "#ffd94d", skill: 0.955 },
  { name: "Oskar", color: "#54c84f", trim: "#123d10", helmet: "#ffffff", skill: 0.925 },
  { name: "Mina", color: "#f4f1e6", trim: "#d64550", helmet: "#3fa7ff", skill: 0.985 },
];

const BASE_TOP_SPEED = 392;

export function makeRacers() {
  return RACER_DEFS.map((def, id) => {
    // Two-by-four starting grid behind the line, pole on the inside.
    const row = Math.floor(id / 2);
    const lane = id % 2 === 0 ? -44 : 44;
    const spot = pointAt(-26 - row * 17, lane);
    return {
      id,
      ...def,
      isPlayer: id === 0,
      x: spot.x,
      y: spot.y,
      angle: spot.angle,
      vx: 0,
      vy: 0,
      trackIndex: ((-26 - row * 17) % SAMPLES.length + SAMPLES.length) % SAMPLES.length,
      progress: -26 - row * 17,
      lap: 1,
      position: id + 1,
      item: null,
      itemCount: 0,
      boostTime: 0,
      starTime: 0,
      shield: false,
      spinTime: 0,
      spinAngle: 0,
      driftCharge: 0,
      driftTier: 0,
      drifting: false,
      driftSide: 0,
      offroad: false,
      surface: "road",
      finished: false,
      finishTime: 0,
      lapStart: 0,
      lapTimes: [],
      bestLap: 0,
      aiOffset: (id - 3.5) * 13,
      aiWobble: id * 1.71,
      aiItemDelay: 2 + id,
      wheelSpin: 0,
      squash: 0,
    };
  });
}

export function kartSpeed(kart) {
  return Math.hypot(kart.vx, kart.vy);
}

export function forwardSpeed(kart) {
  return kart.vx * Math.cos(kart.angle) + kart.vy * Math.sin(kart.angle);
}

export function applyBoost(kart, seconds) {
  kart.boostTime = Math.max(kart.boostTime, seconds);
}

export function spinOut(kart) {
  if (kart.starTime > 0 || kart.spinTime > 0) return "immune";
  if (kart.shield) {
    kart.shield = false;
    return "shielded";
  }
  kart.spinTime = 1.15;
  kart.driftCharge = 0;
  kart.driftTier = 0;
  kart.drifting = false;
  return "spun";
}

// controls: { steer -1..1, throttle -1..1, drift bool }
export function stepKart(kart, controls, dt, events) {
  const located = locateOnTrack(kart.x, kart.y, kart.trackIndex);
  const delta = progressDelta(kart.trackIndex, located.index);
  kart.trackIndex = located.index;
  kart.progress += delta;
  kart.surface = surfaceAt(kart.x, kart.y, located);
  kart.offroad = kart.surface === "grass";

  const fx = Math.cos(kart.angle);
  const fy = Math.sin(kart.angle);
  let fSpeed = kart.vx * fx + kart.vy * fy;
  let lSpeed = kart.vx * -fy + kart.vy * fx;

  kart.boostTime = Math.max(0, kart.boostTime - dt);
  kart.starTime = Math.max(0, kart.starTime - dt);

  if (kart.spinTime > 0) {
    kart.spinTime -= dt;
    kart.spinAngle += dt * 13;
    fSpeed *= Math.max(0, 1 - 3.4 * dt);
    lSpeed *= Math.max(0, 1 - 3.4 * dt);
    if (kart.spinTime <= 0) kart.spinAngle = 0;
  } else {
    const boosting = kart.boostTime > 0 || kart.starTime > 0;
    let topSpeed = BASE_TOP_SPEED * kart.skill * (kart.catchUp || 1);
    if (kart.boostTime > 0) topSpeed *= 1.42;
    if (kart.starTime > 0) topSpeed *= 1.24;
    if (kart.offroad && !boosting) topSpeed *= 0.52;
    if (kart.surface === "plank") topSpeed *= 1.04;

    const throttle = controls.throttle;
    if (throttle > 0) {
      const pull = (boosting ? 560 : 385) * throttle;
      fSpeed += pull * dt * Math.max(0.12, 1 - fSpeed / (topSpeed * 1.25));
    } else if (throttle < 0) {
      fSpeed += 460 * throttle * dt;
    }
    // Rolling drag, much heavier on grass so cutting corners costs time
    // unless the shortcut planks or a boost carry you through.
    const drag = kart.offroad && !boosting ? 1.55 : 0.34;
    fSpeed -= fSpeed * drag * dt * (throttle > 0 ? 0.35 : 1);
    if (fSpeed > topSpeed) fSpeed -= (fSpeed - topSpeed) * Math.min(1, 2.4 * dt);
    fSpeed = Math.max(-150, fSpeed);

    // Drift: hold the button while steering at speed. Charge builds in
    // tiers; releasing pays out a mini-turbo sized by the tier reached.
    const wantDrift = controls.drift && Math.abs(controls.steer) > 0.25 && fSpeed > 215;
    if (wantDrift && !kart.drifting) {
      kart.drifting = true;
      kart.driftSide = Math.sign(controls.steer);
      kart.driftCharge = 0;
    }
    if (kart.drifting) {
      if (!controls.drift || fSpeed < 130) {
        if (kart.driftTier >= 1) {
          applyBoost(kart, 0.55 + kart.driftTier * 0.5);
          events.push({ type: "miniTurbo", kart, tier: kart.driftTier });
        }
        kart.drifting = false;
        kart.driftCharge = 0;
        kart.driftTier = 0;
      } else {
        kart.driftCharge += dt * (0.75 + Math.abs(controls.steer) * 0.55);
        const tier = kart.driftCharge > 1.7 ? 3 : kart.driftCharge > 1.0 ? 2 : kart.driftCharge > 0.45 ? 1 : 0;
        if (tier > kart.driftTier) {
          kart.driftTier = tier;
          events.push({ type: "driftTier", kart, tier });
        }
      }
    }

    const speedRatio = Math.min(1, Math.abs(fSpeed) / BASE_TOP_SPEED);
    const steerRate = (kart.drifting ? 3.05 : 2.35) * (0.35 + speedRatio * 0.85);
    const steerInput = kart.drifting
      ? kart.driftSide * (0.72 + controls.steer * kart.driftSide * 0.45)
      : controls.steer;
    kart.angle += steerInput * steerRate * dt * (fSpeed < 0 ? -1 : 1);

    // Lateral grip: low while drifting so the kart slides wide and the
    // racing line matters; high otherwise so it tracks where it points.
    const grip = kart.drifting ? 2.1 : 9.5;
    lSpeed *= Math.exp(-grip * dt);
  }

  const nfx = Math.cos(kart.angle);
  const nfy = Math.sin(kart.angle);
  kart.vx = nfx * fSpeed + -nfy * lSpeed;
  kart.vy = nfy * fSpeed + nfx * lSpeed;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.wheelSpin += fSpeed * dt * 0.09;
  kart.squash = Math.max(0, kart.squash - dt * 5);
  return located;
}

export function resolveKartCollisions(racers) {
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i];
      const b = racers[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = 46;
      if (dist > 0.01 && dist < minDist) {
        const push = (minDist - dist) / 2;
        const ux = dx / dist;
        const uy = dy / dist;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
        const bump = 46;
        a.vx -= ux * bump;
        a.vy -= uy * bump;
        b.vx += ux * bump;
        b.vy += uy * bump;
        a.squash = Math.max(a.squash, 0.5);
        b.squash = Math.max(b.squash, 0.5);
      }
    }
  }
}
