// Track geometry: a closed Catmull-Rom centreline sampled into a dense polyline, with
// per-sample curvature, distance, braking zones and boost pads derived from it. The
// start/finish line is placed in the middle of the longest low-curvature stretch so
// every race starts on a straight. All of it is deterministic from the track definition.
import { createRandom } from './random.js';

const SAMPLES = 720;

/** Catmull-Rom interpolation of four control points at t in [0,1). */
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function normAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

export function buildTrack(def, seed) {
  // World scale: the control points are authored large and shrunk here so a lap
  // runs about a minute — an arcade lap, not an endurance stint. A track may carry
  // its own extra scale (the twisty mountain loop runs shorter than the coast road).
  const SCALE = 0.5 * (def.scale || 1);
  const pts = def.points.map((p) => [p[0] * SCALE, p[1] * SCALE]);
  const n = pts.length;
  const raw = [];
  const perSeg = Math.max(8, Math.floor(SAMPLES / n));
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let j = 0; j < perSeg; j += 1) raw.push(catmull(p0, p1, p2, p3, j / perSeg));
  }
  // Resample to exactly SAMPLES evenly-spaced points so distance along the track is
  // uniform and lap progress is a simple sample index.
  const cum = [0];
  for (let i = 1; i <= raw.length; i += 1) {
    const a = raw[i - 1];
    const b = raw[i % raw.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[raw.length];
  const stepLen = total / SAMPLES;
  const samples = [];
  let seg = 0;
  for (let i = 0; i < SAMPLES; i += 1) {
    const d = i * stepLen;
    while (seg < raw.length - 1 && cum[seg + 1] < d) seg += 1;
    const a = raw[seg];
    const b = raw[(seg + 1) % raw.length];
    const span = Math.max(1e-6, cum[seg + 1] - cum[seg]);
    const t = (d - cum[seg]) / span;
    samples.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, dist: d });
  }
  // Tangent angle and curvature (radians per metre) at each sample.
  for (let i = 0; i < SAMPLES; i += 1) {
    const a = samples[(i - 1 + SAMPLES) % SAMPLES];
    const b = samples[(i + 1) % SAMPLES];
    samples[i].angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  for (let i = 0; i < SAMPLES; i += 1) {
    const a = samples[(i - 2 + SAMPLES) % SAMPLES].angle;
    const b = samples[(i + 2) % SAMPLES].angle;
    samples[i].curve = Math.abs(normAngle(b - a)) / (4 * stepLen);
  }
  // Longest low-curvature run = the main straight; rotate samples so index 0 sits in
  // its middle (the start/finish line).
  let bestStart = 0;
  let bestLen = 0;
  for (let i = 0; i < SAMPLES; i += 1) {
    let len = 0;
    while (len < SAMPLES && samples[(i + len) % SAMPLES].curve < 0.00045) len += 1;
    if (len > bestLen) { bestLen = len; bestStart = i; }
  }
  const startIndex = (bestStart + Math.floor(bestLen / 2)) % SAMPLES;
  const ordered = [];
  for (let i = 0; i < SAMPLES; i += 1) {
    const s = samples[(startIndex + i) % SAMPLES];
    ordered.push({ x: s.x, y: s.y, angle: s.angle, curve: s.curve, dist: i * stepLen });
  }
  // Braking zones: where the corner ahead is sharp, mark the approach as a braking
  // zone (chevrons on the asphalt, a braking board at its start). Only genuinely
  // sharp corners earn one — a short lookahead keeps the chevrons off the sweepers.
  const brake = new Array(SAMPLES).fill(false);
  for (let i = 0; i < SAMPLES; i += 1) {
    let maxCurve = 0;
    for (let k = 0; k < 45; k += 1) maxCurve = Math.max(maxCurve, ordered[(i + k) % SAMPLES].curve);
    if (maxCurve > 0.0022) brake[i] = true;
  }
  // Boost pads on the main straight and on the longest following straight.
  const pads = [0.04, 0.46].map((f) => Math.floor(f * SAMPLES));
  // Seeded scenery: trees, rocks, containers and cranes placed off the road.
  const rng = createRandom(seed);
  const scenery = [];
  let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
  for (const s of ordered) {
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
  }
  const kinds = def.night
    ? ['container', 'container', 'container', 'light', 'light', 'crane']
    : ['tree', 'tree', 'rock', 'tree'];
  const attempts = def.night ? 150 : 260;
  for (let i = 0; i < attempts; i += 1) {
    const x = minX - 260 + rng() * (maxX - minX + 520);
    const y = minY - 260 + rng() * (maxY - minY + 520);
    const near = nearestIndex(ordered, x, y, 0);
    const d = Math.hypot(ordered[near].x - x, ordered[near].y - y);
    if (d < def.roadWidth / 2 + 60) continue;
    scenery.push({ x, y, kind: kinds[Math.floor(rng() * kinds.length)], s: 0.7 + rng() * 0.9, r: rng() * Math.PI * 2 });
  }
  // Soft ground patches so the infield is not one flat colour.
  for (let i = 0; i < 26; i += 1) {
    const x = minX - 200 + rng() * (maxX - minX + 400);
    const y = minY - 200 + rng() * (maxY - minY + 400);
    const near = nearestIndex(ordered, x, y, 0);
    const d = Math.hypot(ordered[near].x - x, ordered[near].y - y);
    if (d < def.roadWidth / 2 + 120) continue;
    scenery.push({ x, y, kind: 'patch', s: 0.8 + rng() * 1.4, r: 0 });
  }
  return {
    def, samples: ordered, length: total, stepLen, brake, pads,
    scenery, bounds: { minX: minX - 320, maxX: maxX + 320, minY: minY - 320, maxY: maxY + 320 },
  };
}

/** Full scan (used once for scenery and as a fallback). */
export function nearestIndex(samples, x, y, hint) {
  let best = hint;
  let bestD = Infinity;
  for (let i = 0; i < samples.length; i += 1) {
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

/**
 * Local search around the car's last known sample: the centreline moves slowly
 * relative to the car, so a +/-40 window is exact in practice and O(1). Falls back
 * to a full scan if the window's best sits on its edge (the car left the track area).
 */
export function nearestIndexLocal(track, x, y, hint) {
  const samples = track.samples;
  const n = samples.length;
  let best = hint;
  let bestD = Infinity;
  for (let k = -40; k <= 40; k += 1) {
    const i = (hint + k + n) % n;
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  if (best === (hint - 40 + n) % n || best === (hint + 40) % n) {
    return nearestIndex(samples, x, y, best);
  }
  return best;
}

/** Lateral offset from the centreline at sample `i`, in metres (+ = left of travel). */
export function lateralOffset(track, i, x, y) {
  const s = track.samples[i];
  const dx = x - s.x;
  const dy = y - s.y;
  const nx = -Math.sin(s.angle);
  const ny = Math.cos(s.angle);
  return dx * nx + dy * ny;
}

/** Speed a car should carry through the corner `lookAhead` metres ahead of sample `i`. */
export function cornerSpeed(track, i, lookAhead, grip) {
  let maxCurve = 0;
  const steps = Math.max(1, Math.floor(lookAhead / track.stepLen));
  for (let k = 0; k <= steps; k += 1) maxCurve = Math.max(maxCurve, track.samples[(i + k) % track.samples.length].curve);
  if (maxCurve < 0.0005) return 70;
  // v = sqrt(lateral grip / curvature): tighter corner, slower.
  return Math.min(70, Math.sqrt((11 * grip) / maxCurve));
}
