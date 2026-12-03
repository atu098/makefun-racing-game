// track.js — the Aurora Ring circuit: a closed centreline built from hand-placed
// control points, smoothed with a Catmull-Rom spline and sampled into short
// segments the physics and renderer can query. The shape is deliberate: a long
// bottom straight past the start line, a tight hairpin at the top left that
// rewards braking early, a fast sweep across the top and a kink on the right
// that punishes a greedy line.

const CONTROL_POINTS = [
  [330, 742], [560, 782], [820, 768], [1012, 668],
  [972, 500], [1096, 372], [1018, 214], [806, 238],
  [668, 128], [452, 148], [302, 268], [392, 402],
  [268, 520], [224, 648],
];

export const TRACK_WIDTH = 98;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

export function buildTrack() {
  const pts = CONTROL_POINTS.map(([x, y]) => ({ x, y }));
  const n = pts.length;
  const raw = [];
  const STEPS = 26;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i + n - 1) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < STEPS; s++) raw.push(catmullRom(p0, p1, p2, p3, s / STEPS));
  }
  // Resample evenly by arc length so progress maths stays honest in corners.
  const samples = [];
  let total = 0;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  const SPACING = 6;
  const count = Math.floor(total / SPACING);
  let cursor = 0;
  let segStart = raw[0];
  let segEnd = raw[1];
  let segLen = Math.hypot(segEnd.x - segStart.x, segEnd.y - segStart.y);
  let walked = 0;
  for (let i = 0; i < count; i++) {
    const target = i * SPACING;
    while (walked + segLen < target) {
      walked += segLen;
      cursor = (cursor + 1) % raw.length;
      segStart = raw[cursor];
      segEnd = raw[(cursor + 1) % raw.length];
      segLen = Math.hypot(segEnd.x - segStart.x, segEnd.y - segStart.y);
    }
    const f = segLen === 0 ? 0 : (target - walked) / segLen;
    samples.push({
      x: segStart.x + (segEnd.x - segStart.x) * f,
      y: segStart.y + (segEnd.y - segStart.y) * f,
      dist: target,
    });
  }
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  // Second pass, once every heading exists: curvature is how sharply the
  // heading changes over the next few samples.
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i];
    const ahead = samples[(i + 6) % samples.length];
    let turn = ahead.angle - a.angle;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    a.curvature = Math.abs(turn);
  }
  return { samples, length: count * SPACING, width: TRACK_WIDTH, spacing: SPACING };
}

// Find the sample nearest to (x, y), searching a window around the car's last
// known sample so a car can never "find" a shortcut across the infield.
export function nearestSample(track, x, y, hint) {
  const n = track.samples.length;
  const RANGE = 60;
  let best = hint;
  let bestD = Infinity;
  for (let k = -RANGE; k <= RANGE; k++) {
    const i = ((hint + k) % n + n) % n;
    const s = track.samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, distance: Math.sqrt(bestD) };
}

export function sampleAt(track, index) {
  const n = track.samples.length;
  return track.samples[((index % n) + n) % n];
}

// Lateral offset of a point from the centreline, signed: positive is left of
// the direction of travel.
export function lateralOffset(track, index, x, y) {
  const s = track.samples[index];
  const dx = x - s.x;
  const dy = y - s.y;
  return -Math.sin(s.angle) * dx + Math.cos(s.angle) * dy;
}
