// cars.js — the six-car field: factory, arcade physics, opponent driving and
// car-to-car contact. Every driver has its own pace, grip and favourite line,
// so the field spreads out on the straights and bunches up at the hairpin.

import { nearestSample, sampleAt, lateralOffset, TRACK_WIDTH } from './track.js';

export const DRIVERS = [
  { name: 'YOU', color: '#ffd23e', accent: '#1c1c22', topSpeed: 342, accel: 218, grip: 3.1, shape: 0 },
  { name: 'VESK', color: '#e8483f', accent: '#ffffff', topSpeed: 336, accel: 205, grip: 2.9, shape: 1 },
  { name: 'MIRA', color: '#3fa7e8', accent: '#10222e', topSpeed: 330, accel: 212, grip: 3.0, shape: 2 },
  { name: 'OKON', color: '#58c96b', accent: '#0f2a14', topSpeed: 326, accel: 198, grip: 2.85, shape: 1 },
  { name: 'TALLIS', color: '#b678e8', accent: '#ffffff', topSpeed: 320, accel: 202, grip: 2.95, shape: 2 },
  { name: 'BRUNO', color: '#f2f2f0', accent: '#c22e2e', topSpeed: 314, accel: 190, grip: 2.8, shape: 0 },
];

export function makeCar(driver, gridSlot, track) {
  const back = 36 + Math.floor(gridSlot / 2) * 34;
  const lane = gridSlot % 2 === 0 ? -23 : 23;
  const startIdx = Math.round((track.length - back) / track.spacing);
  const s = sampleAt(track, startIdx);
  const x = s.x - Math.sin(s.angle) * lane;
  const y = s.y + Math.cos(s.angle) * lane;
  return {
    ...driver,
    isPlayer: gridSlot === 0,
    x, y, angle: s.angle, speed: 0,
    sampleIndex: startIdx,
    progSamples: -Math.round(back / track.spacing),
    lap: 1, lapTimes: [], lapStart: 0, sectorHalf: false,
    finished: false, finishTime: 0, offroad: false, scrape: 0,
    lanePhase: gridSlot * 1.7, laneBase: ((gridSlot * 37) % 44) - 22, steerVis: 0,
    bestLap: 0,
  };
}

function wrapDelta(delta, n) {
  let d = delta;
  while (d > n / 2) d -= n;
  while (d < -n / 2) d += n;
  return d;
}

// Advance a car's progress bookkeeping; returns true on the frame it crosses
// the start line to begin a new lap.
export function updateProgress(car, track) {
  const near = nearestSample(track, car.x, car.y, car.sampleIndex);
  const delta = wrapDelta(near.index - car.sampleIndex, track.samples.length);
  car.progSamples += delta;
  car.sampleIndex = near.index;
  car.lateral = lateralOffset(track, near.index, car.x, car.y);
  car.offroad = Math.abs(car.lateral) > track.width / 2 - 10;
  const n = track.samples.length;
  // Half-way checkpoint flag: stops a reversed or cut lap from counting.
  if (car.progSamples % n > n * 0.45 && car.progSamples % n < n * 0.6) car.sectorHalf = true;
  if (car.progSamples >= (car.lap) * n && car.sectorHalf) {
    car.sectorHalf = false;
    return true;
  }
  return false;
}

export function raceDistance(car, track) {
  return car.progSamples * track.spacing;
}

function stepPhysics(car, dt, throttle, brake, steer, handbrake) {
  const top = car.offroad ? Math.min(car.topSpeed, 128) : car.topSpeed;
  if (throttle > 0) car.speed += car.accel * throttle * dt;
  if (brake > 0) car.speed -= (car.speed > 4 ? 330 : 120) * brake * dt;
  const drag = car.offroad ? 0.55 : 0.22;
  car.speed -= car.speed * drag * dt;
  if (handbrake) car.speed -= car.speed * 0.65 * dt;
  if (car.speed > top) car.speed = Math.max(top, car.speed - 260 * dt);
  if (car.speed < -52) car.speed = -52;
  const grip = handbrake ? car.grip * 1.55 : car.grip;
  const speedFactor = Math.max(-1, Math.min(1, car.speed / 120));
  const turnAuthority = handbrake ? 1.12 : 0.85;
  car.angle += steer * grip * speedFactor * turnAuthority * dt * (Math.abs(car.speed) > 2 ? 1 : 0);
  car.steerVis = steer;
  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;
  if (car.x < 26) { car.x = 26; car.speed *= 0.7; }
  if (car.y < 26) { car.y = 26; car.speed *= 0.7; }
  if (car.x > 1254) { car.x = 1254; car.speed *= 0.7; }
  if (car.y > 934) { car.y = 934; car.speed *= 0.7; }
}

export function drivePlayer(car, input, dt) {
  stepPhysics(car, dt, input.throttle, input.brake, input.steer, input.handbrake);
}

export function driveAI(car, track, dt, playerDist) {
  const look = 5 + Math.floor(Math.abs(car.speed) / 22);
  const wander = Math.sin(car.progSamples * 0.011 + car.lanePhase) * 14;
  const targetIdx = car.sampleIndex + look;
  const t = sampleAt(track, targetIdx);
  const lane = car.laneBase + wander;
  const tx = t.x - Math.sin(t.angle) * lane;
  const ty = t.y + Math.cos(t.angle) * lane;
  let want = Math.atan2(ty - car.y, tx - car.x) - car.angle;
  while (want > Math.PI) want -= Math.PI * 2;
  while (want < -Math.PI) want += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, want * 2.4));
  // Slow for the corner ahead: read curvature a little further up the road.
  const ahead = sampleAt(track, car.sampleIndex + 16);
  const corner = Math.max(t.curvature, ahead.curvature);
  let targetSpeed = car.topSpeed * Math.max(0.38, 1 - corner * 2.6);
  // Gentle rubber-banding keeps the field honest but close.
  const myDist = raceDistance(car, track);
  if (myDist < playerDist - 260) targetSpeed *= 1.05;
  if (myDist > playerDist + 340) targetSpeed *= 0.96;
  const throttle = car.speed < targetSpeed ? 1 : 0;
  const brake = car.speed > targetSpeed + 26 ? 0.85 : 0;
  stepPhysics(car, dt, throttle, brake, steer, false);
}

export function collide(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const MIN = 30;
      if (d > 0.01 && d < MIN) {
        const push = (MIN - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const avg = (a.speed + b.speed) / 2;
        a.speed = Math.min(a.speed, avg * 1.02) * 0.985;
        b.speed = Math.min(b.speed, avg * 1.02) * 0.985;
        a.scrape = 0.18; b.scrape = 0.18;
      }
    }
  }
}

export { TRACK_WIDTH };
