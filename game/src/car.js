// car.js — one racing car: arcade physics (throttle, brake, steering, grip and
// drift), the AI driver that follows the racing line, and the drawing of each
// car's distinct silhouette.

import { pointAt, bendAhead, projectToTrack, ROAD_HALF_WIDTH } from './track.js';

export const CAR_LENGTH = 44;
export const CAR_WIDTH = 22;

// The field: name, paint, and how the car behaves. The player's car is first.
export const CAR_DEFS = [
  { name: 'YOU', colour: '#ffb400', trim: '#20242a', topSpeed: 452, accel: 268, grip: 8.6 },
  { name: 'VEX', colour: '#d8443c', trim: '#f2f2f2', topSpeed: 446, accel: 258, grip: 8.2 },
  { name: 'MIO', colour: '#3f8fdd', trim: '#20242a', topSpeed: 458, accel: 252, grip: 8.9 },
  { name: 'KOBALT', colour: '#31435c', trim: '#9fd8ff', topSpeed: 440, accel: 264, grip: 8.0 },
  { name: 'PIPPA', colour: '#58b368', trim: '#20242a', topSpeed: 450, accel: 248, grip: 8.7 },
  { name: 'ORSO', colour: '#e8e4da', trim: '#c94f38', topSpeed: 443, accel: 260, grip: 8.1 },
];

const GRASS_TOP_SPEED = 150;

export class Car {
  constructor(def, isPlayer) {
    this.def = def;
    this.name = def.name;
    this.colour = def.colour;
    this.isPlayer = isPlayer;
    this.x = 0;
    this.y = 0;
    this.angle = 0;
    this.speed = 0;
    this.vx = 0;
    this.vy = 0;
    this.steer = 0;
    this.drifting = false;
    this.offTrack = false;
    this.trackIndex = 0;
    this.distance = 0; // centre-line distance of the car's nose projection
    this.lateral = 0;
    this.aiSkill = 0.94 + Math.random() * 0.09; // per-race variation for AI pace
    this.aiLane = (Math.random() * 2 - 1) * ROAD_HALF_WIDTH * 0.45;
  }

  placeAt(distance, lateral) {
    const p = pointAt(distance);
    const sideX = -Math.sin(p.heading);
    const sideY = Math.cos(p.heading);
    this.x = p.x + sideX * lateral;
    this.y = p.y + sideY * lateral;
    this.angle = p.heading;
    this.vx = 0;
    this.vy = 0;
    this.speed = 0;
    const proj = projectToTrack(this.x, this.y);
    this.trackIndex = proj.index;
    this.distance = proj.distance;
    this.lateral = proj.offset;
  }

  /**
   * Advance the car. `controls` is {throttle: 0..1, brake: 0..1, steer: -1..1, handbrake: bool}.
   * Skid marks are appended to `skids` while the rear tyres slide.
   */
  step(dt, controls, skids) {
    const proj = projectToTrack(this.x, this.y, this.trackIndex);
    this.trackIndex = proj.index;
    this.distance = proj.distance;
    this.lateral = proj.offset;
    this.offTrack = Math.abs(proj.offset) > ROAD_HALF_WIDTH - 6;

    const topSpeed = this.offTrack ? GRASS_TOP_SPEED : this.def.topSpeed;
    if (controls.throttle > 0) this.speed += this.def.accel * controls.throttle * dt;
    if (controls.brake > 0) {
      if (this.speed > 12) this.speed -= 430 * controls.brake * dt;
      else this.speed -= 120 * controls.brake * dt; // reverse away from trouble
    }
    this.speed -= this.speed * (this.offTrack ? 0.55 : 0.22) * dt; // drag
    if (this.speed > topSpeed) this.speed = Math.max(topSpeed, this.speed - 320 * dt);
    if (this.speed < -70) this.speed = -70;

    // Steering bites harder at speed, up to a point; drifting loosens the rear.
    const steerAuthority = Math.min(Math.abs(this.speed) / 120, 1) * (this.speed < 0 ? -1 : 1);
    this.steer += (controls.steer - this.steer) * Math.min(1, dt * 10);
    const yawRate = this.steer * 2.35 * steerAuthority;
    this.angle += yawRate * dt * Math.min(Math.abs(this.speed) / 160 + 0.25, 1.15);

    // Split velocity into forward and sideways parts; grip kills the sideways
    // part, unless the handbrake is out or the car is already sliding hard.
    const fx = Math.cos(this.angle);
    const fy = Math.sin(this.angle);
    const forwardX = fx * this.speed;
    const forwardY = fy * this.speed;
    let sideX = this.vx - fx * (this.vx * fx + this.vy * fy);
    let sideY = this.vy - fy * (this.vx * fx + this.vy * fy);
    const sideSpeed = Math.hypot(sideX, sideY);
    const grip = controls.handbrake ? 1.6 : this.def.grip;
    const keep = Math.max(0, 1 - grip * dt);
    sideX *= keep;
    sideY *= keep;
    this.drifting = sideSpeed > 55 || (controls.handbrake && Math.abs(this.speed) > 90);
    this.vx = forwardX + sideX;
    this.vy = forwardY + sideY;
    // Keep the scalar speed in step with the forward component.
    this.speed = this.vx * fx + this.vy * fy;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    if (this.drifting && skids && Math.abs(this.speed) > 60) {
      const bx = this.x - fx * CAR_LENGTH * 0.36;
      const by = this.y - fy * CAR_LENGTH * 0.36;
      const px = -fy;
      const py = fx;
      skids.push({ x1: bx + px * 8, y1: by + py * 8, x2: bx - px * 8, y2: by - py * 8, life: 1 });
      if (skids.length > 900) skids.splice(0, skids.length - 900);
    }
  }

  /** Simple circle collision: push apart and trade a little speed. */
  collideWith(other) {
    const dx = other.x - this.x;
    const dy = other.y - this.y;
    const d = Math.hypot(dx, dy);
    const min = CAR_LENGTH * 0.82;
    if (d === 0 || d >= min) return;
    const push = (min - d) / 2;
    const nx = dx / d;
    const ny = dy / d;
    this.x -= nx * push;
    this.y -= ny * push;
    other.x += nx * push;
    other.y += ny * push;
    const bump = 0.82;
    this.vx *= bump;
    this.vy *= bump;
    other.vx *= bump;
    other.vy *= bump;
    this.speed *= bump;
    other.speed *= bump;
  }

  /**
   * The AI driver: aim at a point ahead on the racing line, brake for the bend
   * that is coming, and lift off when the car in front is too close.
   */
  aiControls(carsAhead) {
    const speedNow = Math.abs(this.speed);
    const look = 46 + speedNow * 0.55;
    const target = pointAt(this.distance + look);
    const sideX = -Math.sin(target.heading);
    const sideY = Math.cos(target.heading);
    const tx = target.x + sideX * this.aiLane;
    const ty = target.y + sideY * this.aiLane;
    let desired = Math.atan2(ty - this.y, tx - this.x) - this.angle;
    while (desired > Math.PI) desired -= Math.PI * 2;
    while (desired < -Math.PI) desired += Math.PI * 2;
    const steer = Math.max(-1, Math.min(1, desired * 2.4));

    const bend = bendAhead(this.distance, 190 + speedNow * 0.7);
    const cornerSpeed = this.def.topSpeed * Math.max(0.34, 1 - bend * 5.2) * this.aiSkill;
    let throttle = 1;
    let brake = 0;
    if (speedNow > cornerSpeed + 26) { throttle = 0; brake = 0.85; }
    else if (speedNow > cornerSpeed) throttle = 0.15;

    for (const other of carsAhead) {
      if (other === this) continue;
      const gap = Math.hypot(other.x - this.x, other.y - this.y);
      if (gap < 74 && Math.abs(other.lateral - this.lateral) < 26 && speedNow > Math.abs(other.speed)) {
        throttle = 0;
        if (gap < 46) brake = 0.6;
      }
    }
    return { throttle, brake, steer, handbrake: false };
  }
}

export function drawSkids(ctx, skids) {
  ctx.save();
  ctx.strokeStyle = 'rgba(20,20,22,0.35)';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  for (const s of skids) {
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
  }
  ctx.stroke();
  ctx.restore();
}

/** Draw one car: a rounded silhouette with a stripe, windscreen and lit tyres. */
export function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  roundRect(ctx, -CAR_LENGTH / 2 + 3, -CAR_WIDTH / 2 + 4, CAR_LENGTH, CAR_WIDTH, 7);
  ctx.fill();
  ctx.fillStyle = car.colour;
  roundRect(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 7);
  ctx.fill();
  ctx.fillStyle = car.def.trim;
  ctx.fillRect(-CAR_LENGTH * 0.28, -3.2, CAR_LENGTH * 0.56, 6.4); // centre stripe
  ctx.fillStyle = '#18222e';
  roundRect(ctx, -2, -CAR_WIDTH / 2 + 4.5, 13, CAR_WIDTH - 9, 3.5); // windscreen
  ctx.fill();
  roundRect(ctx, -13, -CAR_WIDTH / 2 + 5.5, 7, CAR_WIDTH - 11, 3); // rear window
  ctx.fill();
  ctx.fillStyle = '#101216';
  for (const [wx, wy] of [[-CAR_LENGTH / 2 + 7, -CAR_WIDTH / 2 - 1.5], [CAR_LENGTH / 2 - 7, -CAR_WIDTH / 2 - 1.5], [-CAR_LENGTH / 2 + 7, CAR_WIDTH / 2 - 2.5], [CAR_LENGTH / 2 - 7, CAR_WIDTH / 2 - 2.5]]) {
    ctx.fillRect(wx - 4.5, wy, 9, 4);
  }
  if (car.isPlayer) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.6;
    roundRect(ctx, -CAR_LENGTH / 2 - 2.5, -CAR_WIDTH / 2 - 2.5, CAR_LENGTH + 5, CAR_WIDTH + 5, 9);
    ctx.stroke();
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
