// Rendering: the whole circuit is painted once onto an offscreen canvas
// (grass, lagoons, kerbs, grandstand, lanterns, blossom trees), then each
// frame blits the camera window and draws karts, items, particles and HUD.

import {
  BOOST_PADS, DECOR, ITEM_ROWS, ROAD_HALF, SAMPLES, SHORTCUT, WORLD,
  pointAt, seededRandom,
} from "./track.js";
import { ITEM_DEFS } from "./items.js";

export const VIEW = { width: 1280, height: 720 };
export const START_BUTTON = { x: 490, y: 512, w: 300, h: 64, label: "START RACE" };
export const HOW_BUTTON = { x: 490, y: 590, w: 300, h: 48, label: "HOW TO PLAY" };
export const AGAIN_BUTTON = { x: 490, y: 596, w: 300, h: 58, label: "RACE AGAIN" };

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export { roundRect };

function offsetPath(ctx, lateral) {
  ctx.beginPath();
  for (let i = 0; i <= SAMPLES.length; i++) {
    const s = SAMPLES[i % SAMPLES.length];
    const x = s.x + s.nx * lateral;
    const y = s.y + s.ny * lateral;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function paintLagoon(ctx, cx, cy, rx, ry, rand) {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx + 26, ry + 26, 0.2, 0, Math.PI * 2);
  ctx.fillStyle = "#e8d29a";
  ctx.fill();
  const water = ctx.createRadialGradient(cx - rx * 0.3, cy - ry * 0.3, 40, cx, cy, rx * 1.25);
  water.addColorStop(0, "#7fe3d4");
  water.addColorStop(0.55, "#35b6c9");
  water.addColorStop(1, "#1d7fa8");
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0.2, 0, Math.PI * 2);
  ctx.fillStyle = water;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.55)";
  ctx.lineWidth = 3;
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2;
    const rr = 0.25 + rand() * 0.65;
    const x = cx + Math.cos(a) * rx * rr;
    const y = cy + Math.sin(a) * ry * rr;
    ctx.beginPath();
    ctx.arc(x, y, 12 + rand() * 26, rand() * 3, rand() * 3 + 1.6);
    ctx.stroke();
  }
  ctx.restore();
}

function paintTree(ctx, tree) {
  ctx.save();
  ctx.fillStyle = "rgba(24,52,30,.28)";
  ctx.beginPath();
  ctx.ellipse(tree.x + 10, tree.y + 14, tree.r * 1.02, tree.r * 0.72, 0.4, 0, Math.PI * 2);
  ctx.fill();
  const greens = tree.blossom
    ? ["#e58bb1", "#f2a9c4", "#f7c8da"]
    : ["#2e7d46", "#3f9e57", "#57b96b"];
  for (let layer = 0; layer < 3; layer++) {
    ctx.fillStyle = greens[layer];
    const shrink = 1 - layer * 0.24;
    for (let blob = 0; blob < 5; blob++) {
      const a = blob * 1.256 + tree.hue * 4 + layer;
      const bx = tree.x + Math.cos(a) * tree.r * 0.34 * shrink;
      const by = tree.y + Math.sin(a) * tree.r * 0.3 * shrink - layer * 5;
      ctx.beginPath();
      ctx.arc(bx, by, tree.r * 0.52 * shrink, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = tree.blossom ? "#fff0f6" : "#8fe08a";
  ctx.beginPath();
  ctx.arc(tree.x - tree.r * 0.2, tree.y - tree.r * 0.34, tree.r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function paintGrandstand(ctx, rand) {
  const x = 830;
  const y = 1372;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.03);
  ctx.fillStyle = "rgba(20,40,26,.3)";
  roundRect(ctx, -6, 8, 470, 118, 12);
  ctx.fill();
  ctx.fillStyle = "#f4ead2";
  roundRect(ctx, 0, 0, 470, 118, 12);
  ctx.fill();
  for (let row = 0; row < 5; row++) {
    ctx.fillStyle = ["#d64550", "#e8e3d5", "#3fa7a0", "#e8e3d5", "#f2a541"][row];
    ctx.fillRect(10, 34 + row * 16, 450, 13);
    for (let seat = 0; seat < 46; seat++) {
      ctx.fillStyle = ["#27324a", "#ffffff", "#ffd94d", "#7a4a2b", "#ff8fb2"][Math.floor(rand() * 5)];
      ctx.beginPath();
      ctx.arc(18 + seat * 9.8 + rand() * 3, 40 + row * 16, 3.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = "#b3352f";
  roundRect(ctx, -8, -26, 486, 34, 10);
  ctx.fill();
  ctx.fillStyle = "#fff7dd";
  ctx.font = "900 21px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("SUNPETAL GRANDSTAND", 235, -3);
  ctx.restore();
}

function paintStartArch(ctx) {
  const s = SAMPLES[2];
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(Math.atan2(s.ty, s.tx));
  ctx.fillStyle = "rgba(20,40,26,.35)";
  ctx.fillRect(-16, -ROAD_HALF - 58, 40, 26);
  ctx.fillRect(-16, ROAD_HALF + 32, 40, 26);
  ctx.fillStyle = "#27324a";
  ctx.fillRect(-14, -ROAD_HALF - 62, 30, 30);
  ctx.fillRect(-14, ROAD_HALF + 32, 30, 30);
  const banner = ctx.createLinearGradient(0, -ROAD_HALF - 40, 0, ROAD_HALF + 40);
  banner.addColorStop(0, "#ff7847");
  banner.addColorStop(0.5, "#ffb347");
  banner.addColorStop(1, "#ff5d8f");
  ctx.fillStyle = banner;
  roundRect(ctx, -24, -ROAD_HALF - 46, 48, (ROAD_HALF + 46) * 2, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.85)";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.save();
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 34px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.shadowColor = "rgba(90,20,40,.55)";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 3;
  ctx.fillText("SUNPETAL GP", 0, 12);
  ctx.restore();
  ctx.restore();
}

function paintShortcut(ctx) {
  const { x1, y1, x2, y2, halfWidth } = SHORTCUT;
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(20,50,60,.35)";
  ctx.lineWidth = halfWidth * 2 + 22;
  ctx.beginPath();
  ctx.moveTo(x1 + 8, y1 + 12);
  ctx.lineTo(x2 + 8, y2 + 12);
  ctx.stroke();
  ctx.strokeStyle = "#a9743f";
  ctx.lineWidth = halfWidth * 2;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const length = Math.hypot(x2 - x1, y2 - y1);
  ctx.translate(x1, y1);
  ctx.rotate(angle);
  for (let d = 0; d < length; d += 34) {
    ctx.fillStyle = (d / 34) % 2 ? "#bd8449" : "#9c6836";
    ctx.fillRect(d, -halfWidth + 4, 30, halfWidth * 2 - 8);
  }
  ctx.fillStyle = "#6e4a26";
  ctx.fillRect(0, -halfWidth - 4, length, 9);
  ctx.fillRect(0, halfWidth - 5, length, 9);
  ctx.fillStyle = "#ffe95e";
  ctx.font = "900 30px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.save();
  ctx.translate(length / 2, 0);
  ctx.fillText("SHORTCUT", 0, 10);
  ctx.restore();
  ctx.restore();
}

export function paintWorld() {
  const canvas = document.createElement("canvas");
  canvas.width = WORLD.width;
  canvas.height = WORLD.height;
  const ctx = canvas.getContext("2d");
  const rand = seededRandom(987654);

  const grass = ctx.createLinearGradient(0, 0, WORLD.width, WORLD.height);
  grass.addColorStop(0, "#8fce62");
  grass.addColorStop(0.5, "#6fba52");
  grass.addColorStop(1, "#5aa84e");
  ctx.fillStyle = grass;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  // Mowing stripes.
  ctx.save();
  ctx.globalAlpha = 0.09;
  for (let x = -WORLD.height; x < WORLD.width; x += 190) {
    ctx.fillStyle = (x / 190) % 2 ? "#ffffff" : "#1d5c2e";
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 95, 0);
    ctx.lineTo(x + 95 + WORLD.height * 0.4, WORLD.height);
    ctx.lineTo(x + WORLD.height * 0.4, WORLD.height);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = rand() < 0.5 ? "rgba(255,255,210,.10)" : "rgba(24,80,36,.12)";
    ctx.beginPath();
    ctx.ellipse(rand() * WORLD.width, rand() * WORLD.height, 40 + rand() * 130, 24 + rand() * 70, rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  paintLagoon(ctx, 1360, 960, 350, 250, rand);
  paintLagoon(ctx, 2470, 520, 215, 265, rand);
  // Island in the inner lagoon with a tiny lighthouse.
  ctx.fillStyle = "#79c25e";
  ctx.beginPath();
  ctx.ellipse(1360, 960, 118, 84, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f4ead2";
  ctx.fillRect(1346, 892, 28, 62);
  ctx.fillStyle = "#d64550";
  ctx.fillRect(1346, 910, 28, 13);
  ctx.fillRect(1346, 934, 28, 13);
  ctx.beginPath();
  ctx.arc(1360, 888, 15, 0, Math.PI * 2);
  ctx.fillStyle = "#ffe95e";
  ctx.fill();

  for (const flower of DECOR.flowers) {
    ctx.fillStyle = flower.color;
    ctx.beginPath();
    ctx.arc(flower.x, flower.y, flower.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const rock of DECOR.rocks) {
    ctx.save();
    ctx.translate(rock.x, rock.y);
    ctx.rotate(rock.a);
    ctx.fillStyle = "#9aa3a8";
    ctx.beginPath();
    ctx.ellipse(0, 0, rock.r, rock.r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#c3ccd1";
    ctx.beginPath();
    ctx.ellipse(-rock.r * 0.25, -rock.r * 0.22, rock.r * 0.5, rock.r * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  paintShortcut(ctx);

  // Road: sand shoulder, alternating kerbs, asphalt, edge lines, dashes.
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  offsetPath(ctx, 0);
  ctx.strokeStyle = "#e2cf9e";
  ctx.lineWidth = (ROAD_HALF + 24) * 2;
  ctx.stroke();
  for (let i = 0; i < SAMPLES.length; i += 4) {
    const a = SAMPLES[i];
    const b = SAMPLES[(i + 4) % SAMPLES.length];
    ctx.strokeStyle = (i / 4) % 2 ? "#f2ede0" : "#d64550";
    ctx.lineWidth = (ROAD_HALF + 13) * 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  offsetPath(ctx, 0);
  ctx.strokeStyle = "#3d434f";
  ctx.lineWidth = ROAD_HALF * 2;
  ctx.stroke();
  for (let i = 0; i < 2400; i++) {
    const s = SAMPLES[Math.floor(rand() * SAMPLES.length)];
    const lateral = (rand() * 2 - 1) * (ROAD_HALF - 10);
    ctx.fillStyle = rand() < 0.5 ? "rgba(255,255,255,.07)" : "rgba(0,0,0,.13)";
    ctx.fillRect(s.x + s.nx * lateral, s.y + s.ny * lateral, 4 + rand() * 7, 3 + rand() * 4);
  }
  for (const side of [-1, 1]) {
    offsetPath(ctx, side * (ROAD_HALF - 9));
    ctx.strokeStyle = "rgba(255,255,255,.88)";
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(255,226,130,.85)";
  ctx.lineWidth = 6;
  ctx.setLineDash([30, 34]);
  offsetPath(ctx, 0);
  ctx.stroke();
  ctx.setLineDash([]);

  // Boost pads: glowing orange chevrons.
  for (const pad of BOOST_PADS) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    ctx.fillStyle = "rgba(255,140,40,.30)";
    roundRect(ctx, -34, -30, 68, 60, 10);
    ctx.fill();
    ctx.fillStyle = "#ff9a2e";
    for (let c = 0; c < 3; c++) {
      ctx.beginPath();
      ctx.moveTo(-24 + c * 20, -22);
      ctx.lineTo(-6 + c * 20, 0);
      ctx.lineTo(-24 + c * 20, 22);
      ctx.lineTo(-14 + c * 20, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Start / finish checkerboard and grid slots.
  const start = SAMPLES[0];
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(Math.atan2(start.ty, start.tx));
  const cell = 26;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 8; col++) {
      ctx.fillStyle = (row + col) % 2 ? "#171a21" : "#ffffff";
      ctx.fillRect(-cell + row * cell, -ROAD_HALF + col * cell, cell, cell);
    }
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(255,255,255,.75)";
  ctx.lineWidth = 4;
  for (let slot = 0; slot < 8; slot++) {
    const row = Math.floor(slot / 2);
    const lane = slot % 2 === 0 ? -44 : 44;
    const p = pointAt(-26 - row * 17, lane);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.strokeRect(-30, -24, 60, 48);
    ctx.restore();
  }

  paintGrandstand(ctx, rand);
  for (const tent of DECOR.tents) {
    ctx.save();
    ctx.translate(tent.x, tent.y);
    ctx.fillStyle = "rgba(20,40,26,.28)";
    ctx.beginPath();
    ctx.ellipse(6, 26, 44, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = tent.color;
    ctx.beginPath();
    ctx.moveTo(-44, 24);
    ctx.lineTo(0, -34);
    ctx.lineTo(44, 24);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.9)";
    ctx.beginPath();
    ctx.moveTo(-15, 24);
    ctx.lineTo(0, -34);
    ctx.lineTo(15, 24);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  for (const tree of DECOR.trees) paintTree(ctx, tree);
  paintStartArch(ctx);
  return canvas;
}

function drawWheel(ctx, x, y, turn, spin) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.fillStyle = "#171a21";
  roundRect(ctx, -11, -7, 22, 14, 5);
  ctx.fill();
  ctx.fillStyle = "#e8e3d5";
  ctx.beginPath();
  ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#8b93a1";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(Math.cos(spin) * 6, Math.sin(spin) * 6);
  ctx.lineTo(-Math.cos(spin) * 6, -Math.sin(spin) * 6);
  ctx.stroke();
  ctx.restore();
}

export function drawKart(ctx, kart, time) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Soft shadow and player marker ring.
  ctx.fillStyle = "rgba(15,30,20,.34)";
  ctx.beginPath();
  ctx.ellipse(5, 10, 34, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  if (kart.isPlayer) {
    ctx.strokeStyle = `rgba(255,233,94,${0.65 + Math.sin(time * 6) * 0.25})`;
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, 46, time * 1.6, time * 1.6 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (kart.starTime > 0) {
    const glow = ctx.createRadialGradient(0, 0, 8, 0, 0, 62);
    glow.addColorStop(0, "rgba(255,240,130,.75)");
    glow.addColorStop(1, "rgba(255,240,130,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 62, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.rotate(kart.angle + kart.spinAngle);
  const squash = 1 - kart.squash * 0.14;
  ctx.scale(2 - squash > 1.14 ? 1.14 : 1 / squash, squash);
  const steerVisual = kart.drifting ? kart.driftSide * 0.5 : 0;
  drawWheel(ctx, 19, -21, steerVisual, kart.wheelSpin);
  drawWheel(ctx, 19, 21, steerVisual, kart.wheelSpin);
  drawWheel(ctx, -19, -22, 0, kart.wheelSpin);
  drawWheel(ctx, -19, 22, 0, kart.wheelSpin);
  // Spoiler and exhausts.
  ctx.fillStyle = kart.trim;
  roundRect(ctx, -34, -24, 10, 48, 4);
  ctx.fill();
  ctx.fillStyle = "#c8ced6";
  ctx.fillRect(-30, -13, 8, 6);
  ctx.fillRect(-30, 7, 8, 6);
  // Body: nose cone, side pods, cockpit.
  ctx.fillStyle = kart.color;
  ctx.beginPath();
  ctx.moveTo(36, 0);
  ctx.quadraticCurveTo(30, -15, 12, -17);
  ctx.lineTo(-16, -19);
  ctx.quadraticCurveTo(-28, -18, -28, -8);
  ctx.lineTo(-28, 8);
  ctx.quadraticCurveTo(-28, 18, -16, 19);
  ctx.lineTo(12, 17);
  ctx.quadraticCurveTo(30, 15, 36, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(20,24,32,.4)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = kart.trim;
  ctx.beginPath();
  ctx.moveTo(34, 0);
  ctx.quadraticCurveTo(22, -7, 6, -7);
  ctx.lineTo(6, 7);
  ctx.quadraticCurveTo(22, 7, 34, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.92)";
  ctx.beginPath();
  ctx.arc(17, 0, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#20242c";
  ctx.font = "900 11px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(kart.id + 1), 17, 4);
  // Driver: suit, arms to the wheel, helmet with stripe and visor.
  ctx.fillStyle = kart.trim;
  ctx.beginPath();
  ctx.ellipse(-8, 0, 13, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = kart.trim;
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-6, -9);
  ctx.lineTo(5, -7);
  ctx.moveTo(-6, 9);
  ctx.lineTo(5, 7);
  ctx.stroke();
  ctx.strokeStyle = "#20242c";
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.arc(7, 0, 7, -1.2, 1.2);
  ctx.stroke();
  ctx.fillStyle = kart.helmet;
  ctx.beginPath();
  ctx.arc(-9, 0, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(20,24,32,.35)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = kart.color;
  ctx.fillRect(-19, -3.4, 20, 6.8);
  ctx.fillStyle = "#20242c";
  ctx.beginPath();
  ctx.ellipse(-2.5, 0, 4.6, 7.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Name plate and status icons stay upright above the kart.
  ctx.save();
  ctx.translate(kart.x, kart.y - 48);
  ctx.font = "800 14px 'Trebuchet MS', sans-serif";
  const label = kart.isPlayer ? "YOU" : kart.name.toUpperCase();
  const w = ctx.measureText(label).width + 18;
  ctx.fillStyle = kart.isPlayer ? "rgba(255,207,63,.94)" : "rgba(24,32,44,.78)";
  roundRect(ctx, -w / 2, -13, w, 22, 11);
  ctx.fill();
  ctx.fillStyle = kart.color;
  ctx.beginPath();
  ctx.arc(-w / 2 + 11, -2, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = kart.isPlayer ? "#20242c" : "#ffffff";
  ctx.textAlign = "center";
  ctx.fillText(label, 6, 3);
  if (kart.shield) {
    ctx.strokeStyle = "rgba(123,224,195,.9)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 48, 42, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (kart.spinTime > 0) {
    ctx.fillStyle = "#ffe95e";
    ctx.font = "900 19px 'Trebuchet MS', sans-serif";
    for (let i = 0; i < 3; i++) {
      const a = time * 7 + i * 2.09;
      ctx.fillText("★", Math.cos(a) * 26, 34 + Math.sin(a) * 9);
    }
  }
  ctx.restore();
}

export function drawItemBoxes(ctx, time) {
  for (const row of ITEM_ROWS) {
    for (const box of row.boxes) {
      if (box.taken > 0) continue;
      const bob = Math.sin(time * 3.2 + box.phase) * 5;
      ctx.save();
      ctx.translate(box.x, box.y + bob);
      ctx.fillStyle = "rgba(15,30,20,.30)";
      ctx.beginPath();
      ctx.ellipse(3, 24 - bob, 20, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
      glow.addColorStop(0, "rgba(140,230,255,.55)");
      glow.addColorStop(1, "rgba(140,230,255,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.rotate(Math.sin(time * 2.2 + box.phase) * 0.35);
      const face = ctx.createLinearGradient(-20, -20, 20, 20);
      face.addColorStop(0, "#b8f1ff");
      face.addColorStop(0.5, "#54c8ff");
      face.addColorStop(1, "#7a5cff");
      ctx.fillStyle = face;
      roundRect(ctx, -21, -21, 42, 42, 9);
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3.4;
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 30px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("?", 0, 11);
      ctx.restore();
    }
  }
}

export function drawHazards(ctx, hazards, time) {
  for (const hazard of hazards) {
    ctx.save();
    ctx.translate(hazard.x, hazard.y);
    if (hazard.kind === "slick") {
      ctx.fillStyle = "rgba(70,40,120,.82)";
      ctx.beginPath();
      ctx.ellipse(0, 0, hazard.radius, hazard.radius * 0.72, hazard.wobble * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(190,150,255,.55)";
      ctx.beginPath();
      ctx.ellipse(-12, -8, 17, 8, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = "900 20px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#e9dcff";
      ctx.fillText("◆", 0, 7);
    } else {
      ctx.rotate(Math.sin(hazard.wobble) * 0.25);
      ctx.fillStyle = "rgba(15,30,20,.28)";
      ctx.beginPath();
      ctx.ellipse(3, 9, 20, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffd94d";
      ctx.lineWidth = 8;
      ctx.lineCap = "round";
      for (const a of [-0.9, -0.3, 0.35, 0.95]) {
        ctx.beginPath();
        ctx.moveTo(0, 2);
        ctx.quadraticCurveTo(Math.sin(a) * 20, -12, Math.sin(a) * 30, -4 + Math.abs(a) * 12);
        ctx.stroke();
      }
      ctx.fillStyle = "#e8b93c";
      ctx.beginPath();
      ctx.arc(0, 3, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function drawProjectiles(ctx, projectiles, time) {
  for (const shot of projectiles) {
    ctx.save();
    ctx.translate(shot.x, shot.y);
    const angle = Math.atan2(shot.vy, shot.vx);
    ctx.rotate(angle);
    const trail = ctx.createLinearGradient(-64, 0, 0, 0);
    trail.addColorStop(0, "rgba(84,200,255,0)");
    trail.addColorStop(1, "rgba(84,200,255,.75)");
    ctx.fillStyle = trail;
    ctx.beginPath();
    ctx.moveTo(-68, 0);
    ctx.lineTo(-8, -11);
    ctx.lineTo(-8, 11);
    ctx.closePath();
    ctx.fill();
    ctx.rotate(shot.spin);
    ctx.fillStyle = "#54c8ff";
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 9 : 19;
      const a = (i / 10) * Math.PI * 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function drawParticles(ctx, particles) {
  for (const p of particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    if (p.shape === "star") {
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.font = `900 ${p.size * 2.2}px 'Trebuchet MS', sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("★", 0, p.size * 0.8);
    } else if (p.shape === "confetti") {
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (p.grow ? 1.6 - alpha * 0.6 : 1), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "--:--.-";
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}

export function ordinal(n) {
  return ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"][n - 1] || `${n}th`;
}

function panel(ctx, x, y, w, h, fill = "rgba(20,32,42,.82)") {
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,.25)";
  roundRect(ctx, x + 3, y + 5, w, h, 16);
  ctx.fill();
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,247,221,.35)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawMinimap(ctx, racers, x, y, w, h) {
  panel(ctx, x, y, w, h, "rgba(18,42,34,.78)");
  const sx = (wx) => x + 16 + (wx / WORLD.width) * (w - 32);
  const sy = (wy) => y + 30 + (wy / WORLD.height) * (h - 44);
  ctx.fillStyle = "#fff7dd";
  ctx.font = "900 14px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("SUNPETAL CIRCUIT", x + 16, y + 21);
  ctx.strokeStyle = "rgba(255,255,255,.92)";
  ctx.lineWidth = 7;
  ctx.lineJoin = "round";
  ctx.beginPath();
  SAMPLES.forEach((s, i) => {
    if (i === 0) ctx.moveTo(sx(s.x), sy(s.y));
    else ctx.lineTo(sx(s.x), sy(s.y));
  });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = "#ffb347";
  ctx.lineWidth = 3;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(sx(SHORTCUT.x1), sy(SHORTCUT.y1));
  ctx.lineTo(sx(SHORTCUT.x2), sy(SHORTCUT.y2));
  ctx.stroke();
  ctx.setLineDash([]);
  const start = SAMPLES[0];
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(sx(start.x) - 5, sy(start.y) - 5, 10, 10);
  ctx.fillStyle = "#171a21";
  ctx.fillRect(sx(start.x), sy(start.y), 5, 5);
  ctx.fillRect(sx(start.x) - 5, sy(start.y) - 5, 5, 5);
  for (const racer of racers) {
    ctx.fillStyle = racer.color;
    ctx.strokeStyle = racer.isPlayer ? "#ffffff" : "rgba(20,24,32,.7)";
    ctx.lineWidth = racer.isPlayer ? 3 : 1.6;
    ctx.beginPath();
    ctx.arc(sx(racer.x), sy(racer.y), racer.isPlayer ? 7 : 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawSpeedometer(ctx, player, x, y) {
  const speed = Math.hypot(player.vx, player.vy);
  const kmh = Math.round(speed * 0.4);
  const ratio = Math.min(1, speed / 580);
  panel(ctx, x, y, 196, 118);
  ctx.save();
  ctx.translate(x + 98, y + 74);
  ctx.lineWidth = 13;
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(255,255,255,.18)";
  ctx.beginPath();
  ctx.arc(0, 0, 62, Math.PI * 0.82, Math.PI * 2.18);
  ctx.stroke();
  const arc = ctx.createLinearGradient(-62, 0, 62, 0);
  arc.addColorStop(0, "#2fd4a7");
  arc.addColorStop(0.65, "#ffd94d");
  arc.addColorStop(1, "#ff5d47");
  ctx.strokeStyle = arc;
  ctx.beginPath();
  ctx.arc(0, 0, 62, Math.PI * 0.82, Math.PI * (0.82 + 1.36 * ratio));
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 40px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(kmh), 0, 12);
  ctx.font = "800 13px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = "#cfe6d8";
  ctx.fillText(player.boostTime > 0 ? "BOOST!  km/h" : "km/h", 0, 34);
  ctx.restore();
}

function drawItemSlot(ctx, player, time) {
  const x = 22;
  const y = VIEW.height - 148;
  panel(ctx, x, y, 218, 126, player.item ? "rgba(38,44,84,.88)" : "rgba(20,32,42,.78)");
  ctx.fillStyle = "#cfe6d8";
  ctx.font = "900 13px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("ITEM  ·  E / SPACE / CLICK", x + 16, y + 24);
  if (!player.item) {
    ctx.strokeStyle = "rgba(255,255,255,.4)";
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 7]);
    roundRect(ctx, x + 66, y + 36, 72, 62, 14);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(255,255,255,.65)";
    ctx.font = "900 34px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("?", x + 102, y + 80);
    ctx.font = "700 14px 'Trebuchet MS', sans-serif";
    ctx.fillText("drive through a ? box", x + 109, y + 116);
    return;
  }
  const def = ITEM_DEFS[player.item];
  const pulse = 1 + Math.sin(time * 7) * 0.05;
  ctx.save();
  ctx.translate(x + 58, y + 72);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = def.color;
  roundRect(ctx, -34, -34, 68, 68, 16);
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 3.4;
  ctx.stroke();
  ctx.fillStyle = "#20242c";
  ctx.font = "900 32px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(def.icon, 0, 12);
  ctx.restore();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 19px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "left";
  const words = def.name.split(" ");
  ctx.fillText(words[0], x + 106, y + 62);
  ctx.fillText(words.slice(1).join(" "), x + 106, y + 86);
  if (player.itemCount > 1) {
    ctx.fillStyle = "#ffe95e";
    ctx.font = "900 17px 'Trebuchet MS', sans-serif";
    ctx.fillText(`× ${player.itemCount}`, x + 106, y + 110);
  }
}

export function drawHud(ctx, state) {
  const { racers, player, raceTime, totalLaps, banner, time } = state;
  // Position and lap, big enough to read at thumbnail size.
  panel(ctx, 22, 20, 252, 116);
  ctx.fillStyle = "#ffe95e";
  ctx.font = "900 58px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(ordinal(player.position), 42, 82);
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 22px 'Trebuchet MS', sans-serif";
  ctx.fillText(`/ ${racers.length}`, 150, 82);
  ctx.font = "900 25px 'Trebuchet MS', sans-serif";
  ctx.fillText(`LAP ${Math.min(player.lap, totalLaps)}/${totalLaps}`, 42, 120);
  ctx.fillStyle = "#cfe6d8";
  ctx.font = "800 17px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(formatTime(raceTime), 256, 120);

  // Live standings tower.
  panel(ctx, 22, 148, 196, 8 * 27 + 40);
  ctx.fillStyle = "#fff7dd";
  ctx.font = "900 14px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("STANDINGS", 38, 174);
  const ordered = [...racers].sort((a, b) => a.position - b.position);
  ordered.forEach((racer, i) => {
    const y = 198 + i * 27;
    if (racer.isPlayer) {
      ctx.fillStyle = "rgba(255,207,63,.28)";
      roundRect(ctx, 30, y - 18, 180, 24, 8);
      ctx.fill();
    }
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 16px 'Trebuchet MS', sans-serif";
    ctx.fillText(String(racer.position), 40, y);
    ctx.fillStyle = racer.color;
    ctx.beginPath();
    ctx.arc(66, y - 5, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = racer.isPlayer ? "#ffe95e" : "#ffffff";
    ctx.font = "800 16px 'Trebuchet MS', sans-serif";
    ctx.fillText(racer.isPlayer ? "YOU" : racer.name, 82, y);
    if (racer.finished) {
      ctx.fillStyle = "#2fd4a7";
      ctx.font = "900 12px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "right";
      ctx.fillText("FIN", 202, y);
      ctx.textAlign = "left";
    }
  });

  drawMinimap(ctx, racers, VIEW.width - 282, 20, 260, 196);
  drawSpeedometer(ctx, player, VIEW.width - 218, VIEW.height - 140);
  drawItemSlot(ctx, player, time);

  // Drift charge meter under the kart's screen position.
  if (player.drifting || player.driftTier > 0) {
    const colors = ["#b8c4cc", "#54c8ff", "#ff9a2e", "#ff5d8f"];
    const w = 190;
    const x = VIEW.width / 2 - w / 2;
    const y = VIEW.height - 64;
    panel(ctx, x - 12, y - 26, w + 24, 52, "rgba(20,32,42,.72)");
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 13px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(player.driftTier > 0 ? `DRIFT TURBO ×${player.driftTier} — RELEASE!` : "DRIFTING…", VIEW.width / 2, y - 8);
    ctx.fillStyle = "rgba(255,255,255,.2)";
    roundRect(ctx, x, y, w, 12, 6);
    ctx.fill();
    ctx.fillStyle = colors[player.driftTier];
    roundRect(ctx, x, y, w * Math.min(1, player.driftCharge / 1.7), 12, 6);
    ctx.fill();
  }

  if (banner && banner.until > time) {
    const remain = banner.until - time;
    ctx.save();
    ctx.globalAlpha = Math.min(1, remain * 2);
    ctx.translate(VIEW.width / 2, 128);
    const scale = 1 + Math.min(0.28, Math.max(0, remain - 2.2) * 0.35);
    ctx.scale(scale, scale);
    ctx.font = "900 54px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 9;
    ctx.strokeStyle = "rgba(24,32,44,.9)";
    ctx.strokeText(banner.text, 0, 0);
    ctx.fillStyle = banner.color || "#ffe95e";
    ctx.fillText(banner.text, 0, 0);
    ctx.restore();
  }
}

export function drawButton(ctx, button, hovered, primary = true) {
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,.3)";
  roundRect(ctx, button.x + 3, button.y + 6, button.w, button.h, 18);
  ctx.fill();
  const grad = ctx.createLinearGradient(button.x, button.y, button.x, button.y + button.h);
  if (primary) {
    grad.addColorStop(0, hovered ? "#ffd94d" : "#ffb347");
    grad.addColorStop(1, hovered ? "#ff9a2e" : "#ff7847");
  } else {
    grad.addColorStop(0, hovered ? "#35506b" : "#273c52");
    grad.addColorStop(1, hovered ? "#273c52" : "#1d2f42");
  }
  ctx.fillStyle = grad;
  roundRect(ctx, button.x, button.y, button.w, button.h, 18);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.85)";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = primary ? "#33200a" : "#ffffff";
  ctx.font = `900 ${button.h > 54 ? 27 : 21}px 'Trebuchet MS', sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(button.label, button.x + button.w / 2, button.y + button.h / 2 + 9);
  ctx.restore();
}

export function drawMenu(ctx, state) {
  const { pointer, showHow } = state;
  ctx.save();
  const shade = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  shade.addColorStop(0, "rgba(18,34,44,.42)");
  shade.addColorStop(0.55, "rgba(18,34,44,.10)");
  shade.addColorStop(1, "rgba(18,34,44,.48)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = "center";
  ctx.font = "900 86px 'Trebuchet MS', sans-serif";
  ctx.lineWidth = 13;
  ctx.strokeStyle = "rgba(24,32,44,.92)";
  ctx.strokeText("SUNPETAL KART", VIEW.width / 2, 116);
  const title = ctx.createLinearGradient(340, 40, 940, 130);
  title.addColorStop(0, "#ffe95e");
  title.addColorStop(0.55, "#ffb347");
  title.addColorStop(1, "#ff5d8f");
  ctx.fillStyle = title;
  ctx.fillText("SUNPETAL KART", VIEW.width / 2, 116);
  ctx.font = "900 40px 'Trebuchet MS', sans-serif";
  ctx.lineWidth = 8;
  ctx.strokeText("G R A N D   P R I X", VIEW.width / 2, 168);
  ctx.fillStyle = "#ffffff";
  ctx.fillText("G R A N D   P R I X", VIEW.width / 2, 168);
  ctx.font = "800 21px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = "#fff7dd";
  ctx.fillText("8 karts · 3 laps · items, drifts and a plank shortcut — cross the line first!", VIEW.width / 2, 206);

  if (showHow) {
    panel(ctx, 330, 232, 620, 258, "rgba(18,32,44,.92)");
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffe95e";
    ctx.font = "900 24px 'Trebuchet MS', sans-serif";
    ctx.fillText("HOW TO PLAY", 366, 274);
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 20px 'Trebuchet MS', sans-serif";
    const lines = [
      "Drive .........  W A S D or arrow keys (or hold mouse)",
      "Drift ..........  hold SHIFT while steering, release for turbo",
      "Use item .....  E, SPACE or click  ·  Pause: P  ·  Restart: R",
      "Grab ? boxes for Turbo Pepper, Comet Shells, Slip Peels,",
      "Lantern Oil, Bubble Shields and the Star Lantern.",
      "Trailing racers draw stronger items — comebacks are real.",
      "Find the plank SHORTCUT across the lagoon hairpin!",
    ];
    lines.forEach((line, i) => ctx.fillText(line, 366, 312 + i * 27));
  } else {
    panel(ctx, 392, 228, 496, 92, "rgba(18,32,44,.72)");
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 20px 'Trebuchet MS', sans-serif";
    ctx.fillText("WASD / arrows drive · SHIFT drift · E item", VIEW.width / 2, 266);
    ctx.fillStyle = "#cfe6d8";
    ctx.font = "700 18px 'Trebuchet MS', sans-serif";
    ctx.fillText("or hold the mouse to steer — click to fire your item", VIEW.width / 2, 296);
  }
  const inside = (b) => pointer.x >= b.x && pointer.x <= b.x + b.w && pointer.y >= b.y && pointer.y <= b.y + b.h;
  drawButton(ctx, START_BUTTON, inside(START_BUTTON), true);
  drawButton(ctx, HOW_BUTTON, inside(HOW_BUTTON), false);
  ctx.restore();
}

export function drawCountdown(ctx, value) {
  ctx.save();
  ctx.textAlign = "center";
  const label = value > 0 ? String(value) : "GO!";
  ctx.font = "900 170px 'Trebuchet MS', sans-serif";
  ctx.lineWidth = 20;
  ctx.strokeStyle = "rgba(24,32,44,.92)";
  ctx.strokeText(label, VIEW.width / 2, 400);
  ctx.fillStyle = value > 0 ? "#ffffff" : "#2fd4a7";
  ctx.fillText(label, VIEW.width / 2, 400);
  ctx.font = "900 26px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = "#fff7dd";
  ctx.fillText(value > 0 ? "hold W / ↑ to launch…" : "", VIEW.width / 2, 452);
  ctx.restore();
}

export function drawResults(ctx, state) {
  const { racers, player, pointer, bestLap } = state;
  ctx.save();
  ctx.fillStyle = "rgba(14,26,36,.55)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 330, 54, 620, 512, "rgba(18,32,44,.94)");
  ctx.textAlign = "center";
  ctx.font = "900 52px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = player.position === 1 ? "#ffe95e" : "#ffffff";
  ctx.fillText(player.position === 1 ? "★ YOU WIN! ★" : `FINISHED ${ordinal(player.position).toUpperCase()}`, VIEW.width / 2, 124);
  ctx.font = "800 20px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = "#cfe6d8";
  ctx.fillText(`Your time ${formatTime(player.finishTime)}   ·   Best lap ${formatTime(bestLap)}`, VIEW.width / 2, 158);
  const ordered = [...racers].sort((a, b) => a.position - b.position);
  ordered.forEach((racer, i) => {
    const y = 206 + i * 43;
    if (racer.isPlayer) {
      ctx.fillStyle = "rgba(255,207,63,.30)";
      roundRect(ctx, 366, y - 29, 548, 38, 12);
      ctx.fill();
    }
    ctx.textAlign = "left";
    ctx.fillStyle = i === 0 ? "#ffe95e" : "#ffffff";
    ctx.font = "900 25px 'Trebuchet MS', sans-serif";
    ctx.fillText(ordinal(racer.position), 392, y);
    ctx.fillStyle = racer.color;
    ctx.beginPath();
    ctx.arc(478, y - 8, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = racer.isPlayer ? "#ffe95e" : "#ffffff";
    ctx.font = "900 24px 'Trebuchet MS', sans-serif";
    ctx.fillText(racer.isPlayer ? "YOU" : racer.name, 508, y);
    ctx.textAlign = "right";
    ctx.fillStyle = "#cfe6d8";
    ctx.font = "800 21px 'Trebuchet MS', sans-serif";
    ctx.fillText(racer.finished ? formatTime(racer.finishTime) : "still racing", 892, y);
  });
  const inside = pointer.x >= AGAIN_BUTTON.x && pointer.x <= AGAIN_BUTTON.x + AGAIN_BUTTON.w &&
    pointer.y >= AGAIN_BUTTON.y && pointer.y <= AGAIN_BUTTON.y + AGAIN_BUTTON.h;
  drawButton(ctx, AGAIN_BUTTON, inside, true);
  ctx.restore();
}

export function drawPause(ctx) {
  ctx.save();
  ctx.fillStyle = "rgba(14,26,36,.58)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 440, 248, 400, 210, "rgba(18,32,44,.94)");
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 48px 'Trebuchet MS', sans-serif";
  ctx.fillText("PAUSED", VIEW.width / 2, 330);
  ctx.fillStyle = "#cfe6d8";
  ctx.font = "800 20px 'Trebuchet MS', sans-serif";
  ctx.fillText("P / Esc resume · R restart · M mute", VIEW.width / 2, 378);
  ctx.restore();
}
