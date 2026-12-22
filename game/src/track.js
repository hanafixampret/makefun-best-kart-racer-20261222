// Sunpetal Circuit geometry: a closed spline, its roadside dressing,
// item rows, boost pads and the plank shortcut across the lagoon hairpin.

export const WORLD = { width: 3000, height: 2100 };
export const ROAD_HALF = 104;
export const TOTAL_LAPS = 3;

// Control points are laid out clockwise from the start straight (bottom).
// The shape mixes a fast opening sweeper, a lagoon hairpin, a lantern
// esses section and a long final bend back onto the start straight.
const CONTROL_POINTS = [
  [760, 1640], [1240, 1690], [1740, 1640], [2180, 1500],
  [2440, 1220], [2380, 920], [2100, 760], [1960, 500],
  [2140, 300], [1880, 190], [1500, 250], [1240, 430],
  [900, 360], [640, 520], [700, 820], [520, 1080],
  [560, 1380],
];

export function seededRandom(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrackSamples() {
  const samples = [];
  const perSegment = 42;
  for (let i = 0; i < CONTROL_POINTS.length; i++) {
    const p0 = CONTROL_POINTS[(i - 1 + CONTROL_POINTS.length) % CONTROL_POINTS.length];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % CONTROL_POINTS.length];
    const p3 = CONTROL_POINTS[(i + 2) % CONTROL_POINTS.length];
    for (let j = 0; j < perSegment; j++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, j / perSegment);
      samples.push({ x, y, tx: 1, ty: 0, nx: 0, ny: 1, curve: 0, dist: 0 });
    }
  }
  let length = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    const prev = samples[(i - 1 + samples.length) % samples.length];
    let tx = b.x - prev.x;
    let ty = b.y - prev.y;
    const m = Math.hypot(tx, ty) || 1;
    tx /= m; ty /= m;
    a.tx = tx; a.ty = ty; a.nx = -ty; a.ny = tx;
    a.dist = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  for (let i = 0; i < samples.length; i++) {
    const ahead = samples[(i + 14) % samples.length];
    const here = samples[i];
    here.curve = Math.abs(Math.atan2(
      here.tx * ahead.ty - here.ty * ahead.tx,
      here.tx * ahead.tx + here.ty * ahead.ty,
    ));
  }
  return { samples, length };
}

export const TRACK = buildTrackSamples();
export const SAMPLES = TRACK.samples;
export const TRACK_LENGTH = TRACK.length;

export function sampleAt(index) {
  const n = SAMPLES.length;
  return SAMPLES[((Math.round(index) % n) + n) % n];
}

export function pointAt(index, lateral = 0) {
  const s = sampleAt(index);
  return { x: s.x + s.nx * lateral, y: s.y + s.ny * lateral, angle: Math.atan2(s.ty, s.tx) };
}

// Nearest centreline sample near a kart's last known index. The window is
// wide enough for the shortcut jump but narrow enough to stay unambiguous
// where the circuit folds back near itself.
export function locateOnTrack(x, y, hintIndex) {
  const n = SAMPLES.length;
  let best = hintIndex;
  let bestDist2 = Infinity;
  for (let offset = -70; offset <= 90; offset++) {
    const i = (((hintIndex + offset) % n) + n) % n;
    const s = SAMPLES[i];
    const dx = x - s.x;
    const dy = y - s.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDist2) { bestDist2 = d2; best = i; }
  }
  const s = SAMPLES[best];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { index: best, lateral, distance: Math.sqrt(bestDist2), sample: s };
}

export function progressDelta(previousIndex, nextIndex) {
  const n = SAMPLES.length;
  let delta = nextIndex - previousIndex;
  if (delta > n / 2) delta -= n;
  if (delta < -n / 2) delta += n;
  return delta;
}

// The plank shortcut: a straight causeway that cuts the lagoon hairpin.
// Riding it is legal, narrow, and lined with boost pads at both ends.
export const SHORTCUT = (() => {
  const from = pointAt(252, 0);
  const to = pointAt(338, 0);
  return { x1: from.x, y1: from.y, x2: to.x, y2: to.y, halfWidth: 46 };
})();

export function distanceToShortcut(x, y) {
  const { x1, y1, x2, y2 } = SHORTCUT;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = ((x - x1) * dx + (y - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const px = x1 + dx * t;
  const py = y1 + dy * t;
  return Math.hypot(x - px, y - py);
}

export function surfaceAt(x, y, located) {
  if (distanceToShortcut(x, y) < SHORTCUT.halfWidth) return "plank";
  if (Math.abs(located.lateral) <= ROAD_HALF) return "road";
  if (Math.abs(located.lateral) <= ROAD_HALF + 26) return "kerb";
  return "grass";
}

// Item rows: five boxes fanned across the road at chosen progress points.
export const ITEM_ROWS = [58, 150, 286, 402, 520, 648].map((index) => ({
  index,
  boxes: [-64, -32, 0, 32, 64].map((lateral) => {
    const p = pointAt(index, lateral);
    return { x: p.x, y: p.y, taken: 0, phase: (index + lateral) * 0.37 };
  }),
}));

export const BOOST_PADS = [96, 244, 356, 470, 596].flatMap((index) =>
  [-42, 42].map((lateral) => ({ index, lateral, ...pointAt(index, lateral) })),
);

export function resetItemBoxes() {
  for (const row of ITEM_ROWS) for (const box of row.boxes) box.taken = 0;
}

// Deterministic roadside dressing, kept clear of the racing surface.
export function buildDecorations() {
  const rand = seededRandom(20261222);
  const trees = [];
  const flowers = [];
  const rocks = [];
  const lanterns = [];
  const tents = [];
  let guard = 0;
  while (trees.length < 240 && guard++ < 6000) {
    const x = 60 + rand() * (WORLD.width - 120);
    const y = 60 + rand() * (WORLD.height - 120);
    let clear = true;
    for (let i = 0; i < SAMPLES.length; i += 6) {
      const s = SAMPLES[i];
      if ((x - s.x) ** 2 + (y - s.y) ** 2 < (ROAD_HALF + 78) ** 2) { clear = false; break; }
    }
    if (clear && distanceToShortcut(x, y) > 110) {
      trees.push({ x, y, r: 26 + rand() * 30, hue: rand(), blossom: rand() < 0.24 });
    }
  }
  for (let i = 0; i < 900; i++) {
    flowers.push({
      x: rand() * WORLD.width,
      y: rand() * WORLD.height,
      r: 2 + rand() * 3.4,
      color: ["#ffd94d", "#ff8fb2", "#ffffff", "#c39bff"][Math.floor(rand() * 4)],
    });
  }
  for (let i = 0; i < 70; i++) {
    rocks.push({ x: rand() * WORLD.width, y: rand() * WORLD.height, r: 8 + rand() * 20, a: rand() * 6.28 });
  }
  for (let i = 0; i < SAMPLES.length; i += 26) {
    const side = (i / 26) % 2 === 0 ? 1 : -1;
    const p = pointAt(i, side * (ROAD_HALF + 34));
    lanterns.push({ x: p.x, y: p.y, phase: rand() * 6.28 });
  }
  const start = pointAt(0, 0);
  for (let i = 0; i < 7; i++) {
    tents.push({
      x: start.x - 260 + i * 92,
      y: start.y + 215 + (i % 2) * 36,
      color: ["#e8546d", "#f2a541", "#3fa7a0", "#5b7fd4", "#9b5de5"][i % 5],
    });
  }
  return { trees, flowers, rocks, lanterns, tents };
}

export const DECOR = buildDecorations();
