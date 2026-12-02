// race.js — the race itself: the grid, the countdown, lap and position
// tracking, timing, and the results. Rendering and input live elsewhere;
// this file owns the state machine every other part reads.

import { Car, CAR_DEFS } from './car.js';
import { track } from './track.js';

export const TOTAL_LAPS = 3;
const GRID_BACK = 30; // metres behind the start line for the front row

export class Race {
  constructor() {
    this.reset();
  }

  reset() {
    this.cars = CAR_DEFS.map((def, i) => new Car(def, i === 0));
    this.player = this.cars[0];
    // Two staggered rows behind the start line; the player starts fourth,
    // with a race to win rather than a procession to lead.
    const slots = [
      { back: GRID_BACK, lane: -26 },
      { back: GRID_BACK, lane: 26 },
      { back: GRID_BACK + 54, lane: -26 },
      { back: GRID_BACK + 54, lane: 26 },
      { back: GRID_BACK + 108, lane: -26 },
      { back: GRID_BACK + 108, lane: 26 },
    ];
    const order = [this.cars[1], this.cars[2], this.cars[3], this.player, this.cars[4], this.cars[5]];
    order.forEach((car, i) => {
      car.placeAt(track.totalLength - slots[i].back, slots[i].lane);
      car.lap = 0;
      car.progress = -slots[i].back; // race progress in metres, start line = 0
      car.lastDistance = car.distance;
      car.finished = false;
      car.finishTime = null;
      car.lapStart = 0;
      car.currentLapTime = 0;
      car.lastLapTime = null;
      car.bestLapTime = null;
    });
    this.state = 'countdown'; // countdown -> running -> finished
    this.countdownT = 3.0;
    this.goT = 0;
    this.raceTime = 0;
    this.skids = [];
    this.positions = order;
  }

  get countdownText() {
    if (this.state !== 'countdown') return '';
    const n = Math.ceil(this.countdownT);
    return n > 0 ? String(n) : 'GO!';
  }

  /** Total race distance a car has covered, unwrapped across laps. */
  updateProgress(car) {
    const L = track.totalLength;
    let delta = car.distance - car.lastDistance;
    if (delta < -L / 2) delta += L;
    if (delta > L / 2) delta -= L;
    car.progress += delta;
    car.lastDistance = car.distance;
    const lap = Math.floor(car.progress / L);
    if (lap > car.lap) {
      car.lap = lap;
      if (car.lap >= 1 && this.state === 'running') {
        car.lastLapTime = this.raceTime - car.lapStart;
        if (car.bestLapTime === null || car.lastLapTime < car.bestLapTime) car.bestLapTime = car.lastLapTime;
      }
      car.lapStart = this.raceTime;
      if (car.lap >= TOTAL_LAPS && !car.finished) {
        car.finished = true;
        car.finishTime = this.raceTime;
        if (car.isPlayer) this.state = 'finished';
      }
    }
    car.currentLapTime = this.raceTime - car.lapStart;
  }

  step(dt, playerControls) {
    if (this.state === 'countdown') {
      this.countdownT -= dt;
      if (this.countdownT <= 0) { this.state = 'running'; this.raceTime = 0; this.goT = 0.8; }
      return;
    }
    if (this.state === 'finished') return;
    if (this.goT > 0) this.goT -= dt;
    this.raceTime += dt;
    for (const car of this.cars) {
      const controls = car.isPlayer ? playerControls : car.aiControls(this.cars);
      car.step(dt, controls, this.skids);
    }
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) this.cars[i].collideWith(this.cars[j]);
    }
    for (const car of this.cars) this.updateProgress(car);
    this.positions = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    for (const s of this.skids) s.life -= dt * 0.05;
    this.skids = this.skids.filter((s) => s.life > 0);
  }

  playerPosition() {
    return this.positions.indexOf(this.player) + 1;
  }

  /** Rows for the results panel, in finishing order. */
  results() {
    return this.positions.map((car, i) => ({
      place: i + 1,
      name: car.name,
      colour: car.colour,
      isPlayer: car.isPlayer,
      time: car.finished ? car.finishTime : null,
      bestLap: car.bestLapTime,
    }));
  }
}

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined) return '—';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
