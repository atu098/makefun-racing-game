// track.js — the Aurora Ring circuit: a hand-designed closed loop, its geometry,
// and everything that draws the world (grass, kerbs, asphalt, start line, scenery).
//
// The centre line is a Catmull-Rom spline through the control points below, sampled
// every few pixels. Every other system (car physics, AI, lap timing, the minimap)
// works in "track distance": metres along that sampled centre line.

export const ROAD_HALF_WIDTH = 58;

// Control points of the loop, in world pixels. Start/finish sits on the long
// bottom straight; the lap runs counter-clockwise from there.
const CONTROL_POINTS = [
  [1000, 1470], [1650, 1430], [2050, 1300], [2280, 980],
  [2240, 640], [1960, 430], [1500, 380], [1080, 430],
  [760, 300], [470, 430], [430, 760], [560, 1020],
  [330, 1180], [420, 1420],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildCentreLine() {
  const pts = [];
  const n = CONTROL_POINTS.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL_POINTS[(i - 1 + n) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    const steps = 26;
    for (let s = 0; s < steps; s++) pts.push(catmullRom(p0, p1, p2, p3, s / steps));
  }
  // Resample to near-even spacing and record cumulative distance + heading + bend.
  const samples = [{ x: pts[0][0], y: pts[0][1], dist: 0 }];
  let dist = 0;
  for (let i = 1; i <= pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i % pts.length];
    dist += Math.hypot(b[0] - a[0], b[1] - a[1]);
    samples.push({ x: b[0], y: b[1], dist });
  }
  const totalLength = dist;
  const count = samples.length;
  for (let i = 0; i < count; i++) {
    const prev = samples[(i - 1 + count) % count];
    const next = samples[(i + 1) % count];
    const s = samples[i];
    s.heading = Math.atan2(next.y - prev.y, next.x - prev.x);
    let bend = next.heading - prev.heading;
    while (bend > Math.PI) bend -= Math.PI * 2;
    while (bend < -Math.PI) bend += Math.PI * 2;
    s.bend = bend;
  }
  samples.pop(); // last sample duplicates the first
  return { samples, totalLength };
}

export const track = buildCentreLine();
export const SAMPLE_COUNT = track.samples.length;

// World bounds, for the camera and the minimap.
export const WORLD = { minX: 60, minY: 60, maxX: 2540, maxY: 1740 };

/** Point on the centre line at a track distance, plus its heading. Wraps around. */
export function pointAt(distance) {
  const L = track.totalLength;
  let d = distance % L;
  if (d < 0) d += L;
  const samples = track.samples;
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].dist <= d) lo = mid; else hi = mid - 1;
  }
  const a = samples[lo];
  const b = samples[(lo + 1) % samples.length];
  const segLen = (b.dist - a.dist + L) % L || 1;
  const t = ((d - a.dist + L) % L) / segLen;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    heading: a.heading,
    index: lo,
  };
}

/** Sharpest bend within the stretch of track ahead of a distance (AI braking). */
export function bendAhead(distance, lookahead) {
  const a = pointAt(distance);
  let sharpest = 0;
  const steps = 10;
  for (let i = 1; i <= steps; i++) {
    const p = pointAt(distance + (lookahead * i) / steps);
    const bend = Math.abs(track.samples[p.index].bend);
    if (bend > sharpest) sharpest = bend;
  }
  return sharpest;
}

/**
 * Project a world position onto the track: returns the nearest centre-line
 * distance, the signed sideways offset (positive = right of travel) and how far
 * the position is from the centre line.
 */
export function projectToTrack(x, y, nearIndex) {
  const samples = track.samples;
  let best = -1;
  let bestSq = Infinity;
  const window = 40;
  const search = (i) => {
    const s = samples[(i + samples.length) % samples.length];
    const dx = x - s.x;
    const dy = y - s.y;
    const q = dx * dx + dy * dy;
    if (q < bestSq) { bestSq = q; best = (i + samples.length) % samples.length; }
  };
  if (nearIndex === undefined) {
    for (let i = 0; i < samples.length; i += 4) search(i);
    for (let i = best - 4; i <= best + 4; i++) search(i);
  } else {
    for (let i = nearIndex - window; i <= nearIndex + window; i++) search(i);
  }
  const s = samples[best];
  const sideX = -Math.sin(s.heading);
  const sideY = Math.cos(s.heading);
  const offset = (x - s.x) * sideX + (y - s.y) * sideY;
  return { distance: s.dist, offset, gap: Math.sqrt(bestSq), index: best };
}

// --- drawing ---------------------------------------------------------------

function strokePath(ctx, width, style) {
  ctx.beginPath();
  const samples = track.samples;
  ctx.moveTo(samples[0].x, samples[0].y);
  for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i].x, samples[i].y);
  ctx.closePath();
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

function drawStartLine(ctx) {
  const p = pointAt(0);
  const sideX = -Math.sin(p.heading);
  const sideY = Math.cos(p.heading);
  const cell = ROAD_HALF_WIDTH / 4;
  for (let row = 0; row < 2; row++) {
    for (let i = -4; i < 4; i++) {
      const along = (row - 1) * cell;
      const cx = p.x + Math.cos(p.heading) * along + sideX * (i + 0.5) * cell;
      const cy = p.y + Math.sin(p.heading) * along + sideY * (i + 0.5) * cell;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(p.heading);
      ctx.fillStyle = (i + row) % 2 === 0 ? '#f4f4f4' : '#151515';
      ctx.fillRect(-cell / 2, -cell / 2, cell, cell);
      ctx.restore();
    }
  }
}

function drawScenery(ctx) {
  // Sunset water along the west edge and a grandstand by the start straight:
  // simple flat shapes that make the place recognisable at a glance.
  ctx.fillStyle = '#2b6ea6';
  ctx.fillRect(WORLD.minX - 260, WORLD.minY - 200, 300, WORLD.maxY - WORLD.minY + 400);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  for (let y = 140; y < 1700; y += 90) ctx.fillRect(WORLD.minX - 230, y, 120, 10);
  ctx.save();
  ctx.translate(1050, 1620);
  ctx.fillStyle = '#5a4632';
  ctx.fillRect(-330, -46, 660, 92);
  ctx.fillStyle = '#c94f38';
  ctx.fillRect(-330, -46, 660, 16);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (let r = 0; r < 4; r++) for (let c = 0; c < 30; c++) ctx.fillRect(-315 + c * 21, -22 + r * 17, 9, 9);
  ctx.restore();
  ctx.fillStyle = '#3f7a3a';
  const trees = [[620, 860], [880, 700], [1330, 640], [1780, 760], [2050, 1080], [1420, 1080], [980, 1150], [700, 1250]];
  for (const [x, y] of trees) {
    ctx.beginPath();
    ctx.arc(x, y, 34, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Draw the whole world (called with the camera transform already applied). */
export function drawTrack(ctx) {
  ctx.fillStyle = '#4d8a43';
  ctx.fillRect(WORLD.minX - 320, WORLD.minY - 260, WORLD.maxX - WORLD.minX + 640, WORLD.maxY - WORLD.minY + 520);
  drawScenery(ctx);
  strokePath(ctx, ROAD_HALF_WIDTH * 2 + 26, '#d8d3c3'); // kerb bed
  strokePath(ctx, ROAD_HALF_WIDTH * 2 + 26, 'rgba(201,79,56,0.9)');
  strokePath(ctx, ROAD_HALF_WIDTH * 2 + 14, '#e8e4da');
  strokePath(ctx, ROAD_HALF_WIDTH * 2, '#3d3f45'); // asphalt
  // Centre dashes
  ctx.save();
  ctx.setLineDash([36, 44]);
  ctx.beginPath();
  const samples = track.samples;
  ctx.moveTo(samples[0].x, samples[0].y);
  for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i].x, samples[i].y);
  ctx.closePath();
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.stroke();
  ctx.restore();
  drawStartLine(ctx);
}

/** Minimap: the whole loop as a line, with a dot per car. */
export function drawMinimap(ctx, x, y, w, cars, playerCar) {
  const h = (w * (WORLD.maxY - WORLD.minY)) / (WORLD.maxX - WORLD.minX);
  ctx.save();
  ctx.fillStyle = 'rgba(10,14,18,0.55)';
  ctx.fillRect(x - 8, y - 8, w + 16, h + 16);
  const sx = (wx) => x + ((wx - WORLD.minX) / (WORLD.maxX - WORLD.minX)) * w;
  const sy = (wy) => y + ((wy - WORLD.minY) / (WORLD.maxY - WORLD.minY)) * h;
  ctx.beginPath();
  const samples = track.samples;
  ctx.moveTo(sx(samples[0].x), sy(samples[0].y));
  for (let i = 4; i < samples.length; i += 4) ctx.lineTo(sx(samples[i].x), sy(samples[i].y));
  ctx.closePath();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#cfd6dd';
  ctx.stroke();
  for (const car of cars) {
    ctx.beginPath();
    ctx.arc(sx(car.x), sy(car.y), car === playerCar ? 4.5 : 3.2, 0, Math.PI * 2);
    ctx.fillStyle = car.colour;
    ctx.fill();
    if (car === playerCar) { ctx.lineWidth = 1.6; ctx.strokeStyle = '#fff'; ctx.stroke(); }
  }
  ctx.restore();
}
