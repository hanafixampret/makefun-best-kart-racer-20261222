// Sunpetal Kart Grand Prix: eight karts, three laps around a lagoon
// circuit, comeback items, drift turbos and a plank shortcut. This file
// owns the race state machine; track, kart, ai, items, input, audio and
// render each do one job of their own.

import { BOOST_PADS, DECOR, ITEM_ROWS, SAMPLES, TOTAL_LAPS, resetItemBoxes, seededRandom } from "./track.js";
import { applyBoost, forwardSpeed, makeRacers, resolveKartCollisions, spinOut, stepKart } from "./kart.js";
import { aiControls, aiWantsItem } from "./ai.js";
import { makeHazard, makeProjectile, rollItem, updateHazards, updateProjectiles } from "./items.js";
import { InputState } from "./input.js";
import { KartAudio } from "./audio.js";
import {
  AGAIN_BUTTON, HOW_BUTTON, START_BUTTON, VIEW, drawButton, drawCountdown,
  drawHazards, drawHud, drawItemBoxes, drawKart, drawMenu, drawParticles,
  drawPause, drawProjectiles, drawResults, paintWorld,
} from "./render.js";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const input = new InputState(canvas);
const audio = new KartAudio();
const worldImage = paintWorld();

const query = new URLSearchParams(location.search);
const shotMode = query.get("shot");
let rand = seededRandom(shotMode ? 424242 : (Date.now() % 2147483647));

const state = {
  phase: "menu",
  showHow: false,
  paused: false,
  racers: makeRacers(),
  projectiles: [],
  hazards: [],
  particles: [],
  confetti: [],
  raceTime: 0,
  time: 0,
  countdown: 0,
  lastCountBeep: 4,
  banner: null,
  camera: { x: 980, y: 1500, scale: 0.8 },
  finishOrder: 0,
  resultsAt: 0,
};
state.player = state.racers[0];

function showBanner(text, color = "#ffe95e", seconds = 2.4) {
  state.banner = { text, color, until: state.time + seconds };
}

function resetRace() {
  state.racers = makeRacers();
  state.player = state.racers[0];
  state.projectiles = [];
  state.hazards = [];
  state.particles = [];
  state.confetti = [];
  state.raceTime = 0;
  state.finishOrder = 0;
  state.paused = false;
  resetItemBoxes();
  for (const pad of BOOST_PADS) pad.cooldowns = {};
  snapCameraToPlayer();
}

function startCountdown() {
  resetRace();
  state.phase = "countdown";
  state.countdown = 3.4;
  state.lastCountBeep = 4;
  audio.ensureStarted();
  audio.click();
}

function snapCameraToPlayer() {
  state.camera.x = state.player.x + 130;
  state.camera.y = state.player.y - 40;
  state.camera.scale = 0.92;
}

function spawnParticles(x, y, options) {
  const count = options.count || 10;
  for (let i = 0; i < count; i++) {
    const angle = rand() * Math.PI * 2;
    const speed = (options.speed || 120) * (0.35 + rand() * 0.85);
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * speed + (options.vx || 0),
      vy: Math.sin(angle) * speed + (options.vy || 0),
      life: 0,
      maxLife: (options.life || 0.7) * (0.6 + rand() * 0.7),
      size: (options.size || 5) * (0.6 + rand() * 0.9),
      color: options.colors[Math.floor(rand() * options.colors.length)],
      shape: options.shape || "dot",
      grow: options.grow || false,
      rotation: rand() * Math.PI * 2,
      spin: (rand() - 0.5) * 12,
    });
  }
  if (state.particles.length > 900) state.particles.splice(0, state.particles.length - 900);
}

function updateParticles(dt) {
  for (const p of state.particles) {
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.exp(-2.2 * dt);
    p.vy *= Math.exp(-2.2 * dt);
    p.rotation += p.spin * dt;
  }
  state.particles = state.particles.filter((p) => p.life < p.maxLife);
}

function updatePositions() {
  const ordered = [...state.racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  ordered.forEach((racer, i) => { racer.position = i + 1; });
}

function useItem(kart) {
  if (!kart.item || kart.spinTime > 0 || kart.finished) return;
  const item = kart.item;
  if (item === "turbo" || item === "triple") {
    applyBoost(kart, 1.15);
    spawnParticles(kart.x, kart.y, { count: 22, colors: ["#ff9a2e", "#ffd94d", "#ff5d47"], speed: 190, life: 0.55, size: 7 });
    if (kart.isPlayer) audio.boost();
    kart.itemCount -= 1;
    if (kart.itemCount <= 0) kart.item = null;
    return;
  }
  kart.item = null;
  kart.itemCount = 0;
  if (item === "comet") {
    const target = state.racers
      .filter((r) => r.id !== kart.id && !r.finished && r.progress > kart.progress)
      .sort((a, b) => a.progress - b.progress)[0] || null;
    state.projectiles.push(makeProjectile(kart, target));
    if (kart.isPlayer) { audio.tone(520, 0.3, "sawtooth", 0.09, 1180); showBanner("COMET AWAY!", "#54c8ff", 1.2); }
  } else if (item === "peel" || item === "slick") {
    state.hazards.push(makeHazard(kart, item));
    if (kart.isPlayer) audio.tone(340, 0.18, "triangle", 0.12, 190);
  } else if (item === "star") {
    kart.starTime = 6.5;
    spawnParticles(kart.x, kart.y, { count: 30, colors: ["#ffe95e", "#ffffff", "#ffb347"], shape: "star", speed: 220, life: 0.9, size: 7 });
    if (kart.isPlayer) { audio.fanfare(); showBanner("★ STAR LANTERN ★", "#ffe95e", 1.8); }
  } else if (item === "shield") {
    kart.shield = true;
    if (kart.isPlayer) audio.tone(880, 0.25, "sine", 0.13, 1320);
  }
}

function hitRacer(racer, sourceKind) {
  const result = spinOut(racer);
  if (result === "shielded") {
    spawnParticles(racer.x, racer.y, { count: 18, colors: ["#7be0c3", "#ffffff"], speed: 200, life: 0.6, size: 6 });
    if (racer.isPlayer) { audio.shieldPop(); showBanner("SHIELD SAVED YOU!", "#7be0c3", 1.5); }
  } else if (result === "spun") {
    spawnParticles(racer.x, racer.y, { count: 24, colors: ["#ffe95e", "#ffffff", "#ff8fb2"], shape: "star", speed: 240, life: 0.8, size: 7 });
    if (racer.isPlayer) { audio.hit(); showBanner(sourceKind === "comet" ? "COMET HIT!" : "YOU SPUN OUT!", "#ff8fb2", 1.6); }
  }
}

function checkPickupsAndPads(dt) {
  for (const row of ITEM_ROWS) {
    for (const box of row.boxes) {
      if (box.taken > 0) { box.taken -= dt; continue; }
      for (const kart of state.racers) {
        if (kart.finished || kart.item) continue;
        if (Math.hypot(kart.x - box.x, kart.y - box.y) < 42) {
          box.taken = 6;
          kart.item = rollItem(kart.position, state.racers.length, rand);
          kart.itemCount = kart.item === "triple" ? 3 : 1;
          spawnParticles(box.x, box.y, { count: 16, colors: ["#54c8ff", "#ffffff", "#c39bff"], speed: 170, life: 0.6, size: 6 });
          if (kart.isPlayer) { audio.itemPickup(); }
          break;
        }
      }
    }
  }
  for (const pad of BOOST_PADS) {
    pad.cooldowns = pad.cooldowns || {};
    for (const kart of state.racers) {
      if (kart.finished) continue;
      if ((pad.cooldowns[kart.id] || 0) > state.raceTime) continue;
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 46) {
        pad.cooldowns[kart.id] = state.raceTime + 2.5;
        applyBoost(kart, 0.95);
        spawnParticles(kart.x, kart.y, { count: 14, colors: ["#ff9a2e", "#ffd94d"], speed: 180, life: 0.5, size: 6 });
        if (kart.isPlayer) audio.boost();
      }
    }
  }
}

function checkLapAndFinish(kart) {
  const lapLength = SAMPLES.length;
  const completedLaps = Math.floor(kart.progress / lapLength);
  if (completedLaps >= TOTAL_LAPS && !kart.finished) {
    kart.finished = true;
    kart.finishTime = state.raceTime;
    kart.lapTimes.push(state.raceTime - kart.lapStart);
    state.finishOrder += 1;
    spawnParticles(kart.x, kart.y, { count: 42, colors: ["#ffe95e", "#ff5d8f", "#54c8ff", "#2fd4a7"], shape: "confetti", speed: 300, life: 1.2, size: 9 });
    if (kart.isPlayer) {
      state.phase = "results";
      state.resultsAt = state.time;
      audio.fanfare();
      launchConfetti();
    } else if (state.phase === "racing") {
      showBanner(`${kart.name.toUpperCase()} FINISHED!`, "#ffffff", 1.6);
    }
    return;
  }
  const newLap = Math.min(TOTAL_LAPS, completedLaps + 1);
  if (newLap > kart.lap && kart.progress > 0) {
    kart.lapTimes.push(state.raceTime - kart.lapStart);
    kart.lapStart = state.raceTime;
    kart.lap = newLap;
    if (kart.isPlayer && state.phase === "racing") {
      audio.lap();
      showBanner(newLap === TOTAL_LAPS ? "FINAL LAP!" : `LAP ${newLap}`, newLap === TOTAL_LAPS ? "#ff8fb2" : "#ffffff", 2.0);
    }
  }
}

function launchConfetti() {
  const colors = ["#ffe95e", "#ff5d8f", "#54c8ff", "#2fd4a7", "#ff9a2e", "#c39bff"];
  for (let i = 0; i < 170; i++) {
    state.confetti.push({
      x: rand() * VIEW.width,
      y: -30 - rand() * 320,
      vx: (rand() - 0.5) * 70,
      vy: 90 + rand() * 150,
      size: 7 + rand() * 8,
      color: colors[Math.floor(rand() * colors.length)],
      rotation: rand() * Math.PI * 2,
      spin: (rand() - 0.5) * 9,
    });
  }
}

function emitKartEffects(kart, dt) {
  const speed = forwardSpeed(kart);
  const backX = kart.x - Math.cos(kart.angle) * 30;
  const backY = kart.y - Math.sin(kart.angle) * 30;
  if ((kart.boostTime > 0 || kart.starTime > 0) && speed > 200) {
    spawnParticles(backX, backY, {
      count: 3,
      colors: kart.starTime > 0 ? ["#ffe95e", "#ffffff"] : ["#ff9a2e", "#ffd94d", "#ff5d47"],
      shape: kart.starTime > 0 ? "star" : "dot",
      speed: 60, life: 0.42, size: 8, grow: true,
      vx: -kart.vx * 0.55, vy: -kart.vy * 0.55,
    });
  }
  if (kart.drifting && speed > 220) {
    const tierColors = [["#d8e2e8"], ["#54c8ff", "#ffffff"], ["#ff9a2e", "#ffd94d"], ["#ff5d8f", "#ffe95e"]];
    spawnParticles(backX, backY, {
      count: 3, colors: tierColors[kart.driftTier], speed: 150, life: 0.4, size: 5,
      vx: -kart.vx * 0.3, vy: -kart.vy * 0.3,
    });
    if (rand() < 0.5) {
      spawnParticles(kart.x, kart.y, { count: 1, colors: ["rgba(255,255,255,.8)"], speed: 30, life: 0.8, size: 11, grow: true });
    }
  }
  if (kart.offroad && speed > 180 && rand() < 0.65) {
    spawnParticles(backX, backY, { count: 2, colors: ["#8a6b42", "#6fba52", "#c9b078"], speed: 130, life: 0.65, size: 6 });
  }
}

function simulate(dt, playerControls) {
  state.raceTime += dt;
  const events = [];
  for (const kart of state.racers) {
    let controls;
    if (kart.isPlayer && playerControls) controls = playerControls;
    else if (kart.finished) controls = aiControls(kart, state.racers, state.raceTime, rand);
    else if (kart.isPlayer) controls = { steer: 0, throttle: 0, drift: false };
    else controls = aiControls(kart, state.racers, state.raceTime, rand);
    if (!kart.isPlayer && aiWantsItem(kart, state.racers, dt, rand)) useItem(kart);
    // Gentle rubber-banding keeps the pack (and the comebacks) alive:
    // rivals far behind the player find a little pace, runaway leaders
    // ease off a touch. Items still decide the close finishes.
    if (!kart.isPlayer) {
      const gap = state.player.progress - kart.progress;
      kart.catchUp = gap > 170 ? 1.07 : gap < -300 ? 0.965 : 1;
    }
    stepKart(kart, controls, dt, events);
    emitKartEffects(kart, dt);
    checkLapAndFinish(kart);
  }
  resolveKartCollisions(state.racers);
  // Star Lantern contact spins rivals exactly once.
  for (const kart of state.racers) {
    if (kart.starTime <= 0) continue;
    for (const other of state.racers) {
      if (other.id !== kart.id && Math.hypot(other.x - kart.x, other.y - kart.y) < 52) {
        hitRacer(other, "star");
      }
    }
  }
  checkPickupsAndPads(dt);
  state.projectiles = updateProjectiles(state.projectiles, state.racers, dt,
    (racer) => hitRacer(racer, "comet"));
  state.hazards = updateHazards(state.hazards, state.racers, dt,
    (racer, hazard) => hitRacer(racer, hazard.kind));
  updatePositions();
  for (const event of events) {
    if (!event.kart.isPlayer) continue;
    if (event.type === "driftTier") audio.driftTier(event.tier);
    if (event.type === "miniTurbo") {
      audio.boost();
      showBanner(`MINI-TURBO ×${event.tier}!`, "#54c8ff", 1.1);
    }
  }
  updateParticles(dt);
}

function updateCamera(dt) {
  const player = state.player;
  let targetX;
  let targetY;
  let targetScale;
  if (state.phase === "menu") {
    targetX = 905 + Math.sin(state.time * 0.16) * 46;
    targetY = 1496;
    targetScale = 0.8;
  } else {
    const speed = Math.hypot(player.vx, player.vy);
    targetX = player.x + player.vx * 0.34;
    targetY = player.y + player.vy * 0.34;
    targetScale = 0.94 - Math.min(1, speed / 700) * 0.13;
  }
  const ease = state.phase === "menu" ? 1 : 1 - Math.exp(-4.2 * dt);
  state.camera.x += (targetX - state.camera.x) * ease;
  state.camera.y += (targetY - state.camera.y) * ease;
  state.camera.scale += (targetScale - state.camera.scale) * (1 - Math.exp(-2.4 * dt));
}

function drawLanternGlows() {
  for (const lantern of DECOR.lanterns) {
    const flicker = 0.72 + Math.sin(state.time * 5 + lantern.phase) * 0.28;
    const glow = ctx.createRadialGradient(lantern.x, lantern.y, 2, lantern.x, lantern.y, 44);
    glow.addColorStop(0, `rgba(255,214,110,${0.5 * flicker})`);
    glow.addColorStop(1, "rgba(255,214,110,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lantern.x, lantern.y, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff3b0";
    ctx.beginPath();
    ctx.arc(lantern.x, lantern.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#8a5a2b";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function drawFrame() {
  const cam = state.camera;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#5aa84e";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.setTransform(cam.scale, 0, 0, cam.scale,
    VIEW.width / 2 - cam.x * cam.scale,
    VIEW.height / 2 - cam.y * cam.scale);
  ctx.drawImage(worldImage, 0, 0);
  drawLanternGlows();
  drawHazards(ctx, state.hazards, state.time);
  drawItemBoxes(ctx, state.time);
  drawParticles(ctx, state.particles);
  const sorted = [...state.racers].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, state.time);
  drawProjectiles(ctx, state.projectiles, state.time);
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  // Warm sunset vignette and boost speed lines.
  const vignette = ctx.createRadialGradient(640, 360, 330, 640, 360, 780);
  vignette.addColorStop(0, "rgba(255,190,92,0)");
  vignette.addColorStop(1, "rgba(58,32,52,.30)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const player = state.player;
  if ((player.boostTime > 0 || player.starTime > 0) && state.phase === "racing") {
    ctx.strokeStyle = "rgba(255,255,255,.4)";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    for (let i = 0; i < 14; i++) {
      const side = i % 2 ? 1 : -1;
      const y = 60 + ((i * 173 + state.time * 900) % 600);
      const x = side > 0 ? VIEW.width - 30 - (i % 4) * 26 : 30 + (i % 4) * 26;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - side * 74, y + 16);
      ctx.stroke();
    }
  }

  if (state.phase === "menu") {
    drawMenu(ctx, { pointer: input.pointer, showHow: state.showHow });
  } else {
    drawHud(ctx, {
      racers: state.racers,
      player: state.player,
      raceTime: state.raceTime,
      totalLaps: TOTAL_LAPS,
      banner: state.banner,
      time: state.time,
    });
    if (state.phase === "countdown") {
      drawCountdown(ctx, Math.ceil(state.countdown - 0.4));
    }
    if (state.phase === "results") {
      const bestLap = state.player.lapTimes.length ? Math.min(...state.player.lapTimes) : 0;
      drawResults(ctx, { racers: state.racers, player: state.player, pointer: input.pointer, bestLap });
      for (const piece of state.confetti) {
        ctx.save();
        ctx.translate(piece.x, piece.y);
        ctx.rotate(piece.rotation);
        ctx.fillStyle = piece.color;
        ctx.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
        ctx.restore();
      }
    }
    if (state.paused) drawPause(ctx);
  }
}

function insideButton(click, button) {
  return click && click.x >= button.x && click.x <= button.x + button.w &&
    click.y >= button.y && click.y <= button.y + button.h;
}

function handleMetaInput() {
  const flags = input.consumeFlags();
  const click = input.takeClick();
  if (flags.mute) {
    audio.muted = !audio.muted;
    if (state.phase === "racing") showBanner(audio.muted ? "SOUND OFF" : "SOUND ON", "#ffffff", 1.1);
  }
  if (state.phase === "menu") {
    if (insideButton(click, START_BUTTON) || flags.confirm) startCountdown();
    else if (insideButton(click, HOW_BUTTON)) { state.showHow = !state.showHow; audio.ensureStarted(); audio.click(); }
    return flags;
  }
  if (state.phase === "results") {
    if (insideButton(click, AGAIN_BUTTON) || flags.confirm || flags.restart) startCountdown();
    return flags;
  }
  if (flags.pause && (state.phase === "racing" || state.phase === "countdown")) {
    state.paused = !state.paused;
  }
  if (flags.restart) startCountdown();
  if (state.phase === "racing" && !state.paused && (flags.item || click)) useItem(state.player);
  return flags;
}

let lastTimestamp = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  if (shotFrozen) { drawFrame(); return; }
  state.time += dt;
  handleMetaInput();

  if (!state.paused) {
    if (state.phase === "countdown") {
      state.countdown -= dt;
      const beep = Math.ceil(state.countdown - 0.4);
      if (beep !== state.lastCountBeep && beep >= 0) {
        state.lastCountBeep = beep;
        audio.countBeep(beep === 0);
      }
      // Karts rev on the grid; a held throttle makes the launch jump.
      for (const kart of state.racers) {
        kart.squash = Math.max(kart.squash, 0.16 + Math.sin(state.time * 22 + kart.id) * 0.1);
      }
      updateParticles(dt);
      if (state.countdown <= 0.4) {
        state.phase = "racing";
        state.raceTime = 0;
        for (const kart of state.racers) kart.lapStart = 0;
        showBanner("GO!", "#2fd4a7", 1.1);
        const controls = input.driveControls(state.player.angle);
        if (controls.throttle > 0) {
          applyBoost(state.player, 0.7);
          showBanner("ROCKET START!", "#2fd4a7", 1.3);
        }
      }
    } else if (state.phase === "racing") {
      const controls = input.driveControls(state.player.angle);
      const steps = 2;
      for (let i = 0; i < steps; i++) simulate(dt / steps, controls);
      if (forwardSpeed(state.player) < -40) showBanner("WRONG WAY!", "#ff5d47", 0.4);
    } else if (state.phase === "results") {
      // Rivals keep racing behind the results panel.
      simulate(dt, aiControls(state.player, state.racers, state.raceTime, rand));
      for (const piece of state.confetti) {
        piece.x += piece.vx * dt + Math.sin(state.time * 3 + piece.rotation) * 26 * dt;
        piece.y += piece.vy * dt;
        piece.rotation += piece.spin * dt;
        if (piece.y > VIEW.height + 30) { piece.y = -24; piece.x = rand() * VIEW.width; }
      }
    } else {
      updateParticles(dt);
    }
  }
  updateCamera(dt);
  const player = state.player;
  audio.setEngine(
    Math.min(1, Math.abs(forwardSpeed(player)) / 560),
    player.boostTime > 0,
    state.phase === "racing" && !state.paused,
  );
  drawFrame();
}

// Deterministic screenshot poses (?shot=grid|race|item|finish): the real
// simulation is fast-forwarded with an autopilot, then the frame freezes.
let shotFrozen = false;
function poseForScreenshot(mode) {
  if (mode === "grid") {
    state.phase = "menu";
    state.time = 2.2;
    updatePositions();
    updateCamera(1);
    shotFrozen = true;
    return;
  }
  resetRace();
  state.phase = "racing";
  const step = 1 / 60;
  const drive = (seconds, helpPlayer, slowStart = 0) => {
    const steps = Math.round(seconds / step);
    for (let i = 0; i < steps && state.phase === "racing"; i++) {
      if (helpPlayer && i % 240 === 0) applyBoost(state.player, 1.0);
      const controls = aiControls(state.player, state.racers, state.raceTime, rand);
      if (i < slowStart * 60) controls.throttle *= 0.55;
      simulate(step, controls);
      state.time += step;
    }
  };
  if (mode === "race") {
    drive(19.2, false, 5);
    state.player.item = "comet";
    state.player.itemCount = 1;
    showBanner(`LAP ${state.player.lap}`, "#ffffff", 30);
  } else if (mode === "item") {
    drive(10.5, false);
    state.player.item = "star";
    state.player.itemCount = 1;
    state.player.starTime = 5;
    applyBoost(state.player, 1.2);
    const target = state.racers.filter((r) => r.id !== 0 && r.progress > state.player.progress)
      .sort((a, b) => a.progress - b.progress)[0];
    state.projectiles.push(makeProjectile(state.racers[2], state.racers[1]));
    if (target) state.hazards.push(makeHazard(target, "peel"));
    showBanner("★ STAR LANTERN ★", "#ffe95e", 30);
  } else if (mode === "finish") {
    drive(120, true);
    if (state.phase !== "results") {
      state.player.finished = true;
      state.player.finishTime = state.raceTime;
      state.phase = "results";
      launchConfetti();
    }
    for (let i = 0; i < 90; i++) {
      for (const piece of state.confetti) {
        piece.y += piece.vy / 60;
        piece.rotation += piece.spin / 60;
      }
    }
  }
  updatePositions();
  snapCameraToPlayer();
  updateCamera(1);
  shotFrozen = true;
}

if (shotMode) poseForScreenshot(shotMode);
requestAnimationFrame(frame);
