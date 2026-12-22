// Items that create comebacks: leaders mostly draw defence, racers at the
// back draw the big swings. Every item reads by shape and colour at speed.

export const ITEM_DEFS = {
  turbo:  { name: "Turbo Pepper", icon: "▲", color: "#ff7847", blurb: "Instant boost" },
  triple: { name: "Triple Turbo", icon: "▲▲", color: "#ffb347", blurb: "Three boosts" },
  comet:  { name: "Comet Shell", icon: "●", color: "#54c8ff", blurb: "Homes to the kart ahead" },
  peel:   { name: "Slip Peel", icon: "◐", color: "#ffd94d", blurb: "Drop behind you" },
  slick:  { name: "Lantern Oil", icon: "◆", color: "#9b5de5", blurb: "Wide spin slick" },
  star:   { name: "Star Lantern", icon: "★", color: "#ffe95e", blurb: "Fast and untouchable" },
  shield: { name: "Bubble Shield", icon: "◎", color: "#7be0c3", blurb: "Blocks one hit" },
};

const TABLES = {
  front: [["peel", 30], ["shield", 26], ["turbo", 22], ["slick", 12], ["comet", 10]],
  mid:   [["turbo", 26], ["comet", 24], ["peel", 16], ["shield", 14], ["triple", 12], ["slick", 8]],
  back:  [["triple", 26], ["star", 24], ["comet", 24], ["turbo", 16], ["shield", 10]],
};

export function rollItem(position, fieldSize, rand) {
  const band = position <= 2 ? "front" : position >= fieldSize - 1 ? "back" : "mid";
  const table = TABLES[band];
  const total = table.reduce((sum, [, w]) => sum + w, 0);
  let pick = rand() * total;
  for (const [key, weight] of table) {
    pick -= weight;
    if (pick <= 0) return key;
  }
  return "turbo";
}

export function makeProjectile(owner, target) {
  const speed = 780;
  return {
    kind: "comet",
    owner: owner.id,
    target: target ? target.id : -1,
    x: owner.x + Math.cos(owner.angle) * 44,
    y: owner.y + Math.sin(owner.angle) * 44,
    vx: Math.cos(owner.angle) * speed,
    vy: Math.sin(owner.angle) * speed,
    life: 6,
    spin: 0,
  };
}

export function makeHazard(owner, kind) {
  const back = kind === "slick" ? 52 : 46;
  return {
    kind,
    owner: owner.id,
    x: owner.x - Math.cos(owner.angle) * back,
    y: owner.y - Math.sin(owner.angle) * back,
    radius: kind === "slick" ? 40 : 26,
    life: kind === "slick" ? 22 : 30,
    armTime: 0.9,
    wobble: Math.random() * 6.28,
  };
}

export function updateProjectiles(projectiles, racers, dt, onHit) {
  for (const shot of projectiles) {
    shot.life -= dt;
    shot.spin += dt * 14;
    const target = racers.find((r) => r.id === shot.target && !r.finished);
    if (target) {
      const desired = Math.atan2(target.y - shot.y, target.x - shot.x);
      const current = Math.atan2(shot.vy, shot.vx);
      let turn = desired - current;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      const speed = Math.min(980, Math.hypot(shot.vx, shot.vy) + 260 * dt);
      const next = current + Math.max(-2.6 * dt, Math.min(2.6 * dt, turn));
      shot.vx = Math.cos(next) * speed;
      shot.vy = Math.sin(next) * speed;
    }
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    for (const racer of racers) {
      if (racer.id === shot.owner || racer.finished) continue;
      if (Math.hypot(racer.x - shot.x, racer.y - shot.y) < 38) {
        shot.life = 0;
        onHit(racer, shot);
        break;
      }
    }
  }
  return projectiles.filter((shot) => shot.life > 0);
}

export function updateHazards(hazards, racers, dt, onHit) {
  for (const hazard of hazards) {
    hazard.life -= dt;
    hazard.armTime -= dt;
    hazard.wobble += dt * 3;
    if (hazard.armTime > 0) continue;
    for (const racer of racers) {
      if (racer.finished) continue;
      if (Math.hypot(racer.x - hazard.x, racer.y - hazard.y) < hazard.radius + 20) {
        hazard.life = 0;
        onHit(racer, hazard);
        break;
      }
    }
  }
  return hazards.filter((hazard) => hazard.life > 0);
}
