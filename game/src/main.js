// main.js — Aurora Ring GP's race control: the state machine (title,
// countdown, racing, finishing, results), the game loop, lap and timing
// bookkeeping, and the deterministic ?shot= scenes used to take the entry's
// screenshots in a real browser.

import { buildTrack, sampleAt } from './track.js';
import { DRIVERS, makeCar, drivePlayer, driveAI, updateProgress, raceDistance, collide } from './cars.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, VIEW_W, VIEW_H } from './render.js';

const TOTAL_LAPS = 3;
const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

const track = buildTrack();
const renderer = createRenderer(track);
const audio = createAudio();

const state = {
  mode: 'title',
  track,
  totalLaps: TOTAL_LAPS,
  cars: [],
  player: null,
  standings: [],
  raceTime: 0,
  countdownT: 0,
  lastCount: 4,
  now: 0,
  flash: null,
  frozen: false,
  muted: false,
  finishWait: 0,
};

function resetField() {
  state.cars = DRIVERS.map((d, i) => makeCar(d, i, track));
  state.player = state.cars[0];
  state.raceTime = 0;
  state.finishWait = 0;
  state.flash = null;
  sortStandings();
}

function sortStandings() {
  state.standings = [...state.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return raceDistance(b, track) - raceDistance(a, track);
  });
}

function flash(text, sub, seconds) {
  state.flash = { text, sub, until: state.now + seconds };
}

function startCountdown() {
  resetField();
  state.mode = 'countdown';
  state.countdownT = 3.4;
  state.lastCount = 4;
  audio.unlock();
}

function onAction(action) {
  audio.unlock();
  if (action === 'start') {
    if (state.mode === 'title' || state.mode === 'finished') startCountdown();
  } else if (action === 'restart') {
    if (state.mode === 'racing' || state.mode === 'paused' || state.mode === 'finished') startCountdown();
  } else if (action === 'pause') {
    if (state.mode === 'racing') state.mode = 'paused';
    else if (state.mode === 'paused') state.mode = 'racing';
  } else if (action === 'mute') {
    state.muted = audio.toggleMute();
  }
}

const input = createInput(onAction);

function handleLapCross(car) {
  const lapTime = state.raceTime - car.lapStart;
  if (car.lap >= 1 && lapTime > 5) {
    car.lapTimes.push(lapTime);
    if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
  }
  car.lapStart = state.raceTime;
  if (car.lapTimes.length >= TOTAL_LAPS) {
    car.finished = true;
    car.finishTime = state.raceTime;
    if (car.isPlayer) {
      audio.finishChime();
      state.mode = 'finishing';
      state.finishWait = 0;
      flash('FINISH!', 'The field is still coming in…', 2.2);
    }
  } else {
    car.lap += 1;
    if (car.isPlayer) {
      audio.lapChime();
      flash(car.lap === TOTAL_LAPS ? 'FINAL LAP' : `LAP ${car.lap}`, '', 1.4);
    }
  }
}

function stepRace(dt) {
  state.raceTime += dt;
  const playerDist = raceDistance(state.player, track);
  for (const car of state.cars) {
    if (car.finished) { car.speed *= 0.98; continue; }
    if (car.isPlayer && state.mode === 'racing') drivePlayer(car, input.read(), dt);
    else driveAI(car, track, dt, playerDist);
  }
  collide(state.cars);
  for (const car of state.cars) {
    if (car.scrape > 0) car.scrape -= dt;
    if (!car.finished && updateProgress(car, track)) handleLapCross(car);
  }
  sortStandings();
  audio.setEngine(state.player.speed / state.player.topSpeed);
}

let lastTs = 0;
function frame(ts) {
  const now = ts / 1000;
  let dt = Math.min(0.033, now - (lastTs || now));
  lastTs = now;
  state.now = now;
  state.blink = now;

  if (!state.frozen) {
    if (state.mode === 'countdown') {
      state.countdownT -= dt;
      const c = Math.ceil(state.countdownT);
      if (c < state.lastCount && c >= 0) {
        state.lastCount = c;
        audio.countBeep(c === 0);
      }
      if (state.countdownT <= -0.7) {
        state.mode = 'racing';
        for (const car of state.cars) car.lapStart = 0;
        state.raceTime = 0;
      }
    } else if (state.mode === 'racing') {
      stepRace(dt);
    } else if (state.mode === 'finishing') {
      // Player is home; run the clock on until the whole field finishes.
      for (let k = 0; k < 3; k++) stepRace(dt);
      state.finishWait += dt;
      if (state.cars.every((c) => c.finished) || state.finishWait > 14) {
        state.mode = 'finished';
        audio.stopEngine();
        sortStandings();
      }
    }
  }

  renderer.draw(ctx, state);
  requestAnimationFrame(frame);
}

// ---- deterministic screenshot scenes (?shot=grid|race|finish|results) ----

function placeCar(car, progSamples, lane, speed) {
  const n = track.samples.length;
  const idx = ((progSamples % n) + n) % n;
  const s = sampleAt(track, idx);
  car.sampleIndex = idx;
  car.progSamples = progSamples;
  car.x = s.x - Math.sin(s.angle) * lane;
  car.y = s.y + Math.cos(s.angle) * lane;
  car.angle = s.angle;
  car.speed = speed;
  car.lateral = lane;
}

function setupShot(kind) {
  resetField();
  state.frozen = true;
  const n = track.samples.length;
  const [you, vesk, mira, okon, tallis, bruno] = state.cars;
  if (kind === 'grid') {
    state.mode = 'countdown';
    state.countdownT = 2.6;
    state.raceTime = 0;
  } else if (kind === 'race') {
    state.mode = 'racing';
    state.raceTime = 51.284;
    placeCar(you, n + Math.floor(n * 0.52), -12, 268);
    placeCar(vesk, n + Math.floor(n * 0.565), 14, 276);
    placeCar(mira, n + Math.floor(n * 0.47), 20, 258);
    placeCar(okon, n + Math.floor(n * 0.40), -18, 244);
    placeCar(tallis, n + Math.floor(n * 0.335), 8, 236);
    placeCar(bruno, n + Math.floor(n * 0.26), -6, 224);
    for (const car of state.cars) {
      car.lap = 2;
      car.lapTimes = [39.812];
      car.bestLap = 39.812;
      car.lapStart = 39.812;
    }
    you.lapTimes = [38.947]; you.bestLap = 38.947;
    sortStandings();
  } else if (kind === 'finish') {
    state.mode = 'racing';
    state.raceTime = 116.530;
    placeCar(you, 3 * n - 26, -4, 302);
    placeCar(vesk, 3 * n - 120, 16, 288);
    placeCar(mira, 3 * n - 210, -16, 272);
    placeCar(okon, 2 * n + Math.floor(n * 0.86), 10, 240);
    placeCar(tallis, 2 * n + Math.floor(n * 0.79), -12, 231);
    placeCar(bruno, 2 * n + Math.floor(n * 0.71), 6, 219);
    for (const car of state.cars) {
      car.lap = 3;
      car.lapTimes = [38.947, 38.611];
      car.bestLap = 38.611;
      car.lapStart = 77.558;
    }
    sortStandings();
  } else if (kind === 'results') {
    state.mode = 'finished';
    state.raceTime = 121.4;
    const times = [115.209, 116.874, 118.305, 119.940, 120.618, 122.077];
    const bests = [37.904, 38.220, 38.611, 38.845, 39.102, 39.477];
    const order = [you, mira, vesk, okon, bruno, tallis];
    order.forEach((car, i) => {
      car.finished = true;
      car.finishTime = times[i];
      car.bestLap = bests[i];
      car.lapTimes = [bests[i] + 0.7, bests[i] + 0.3, bests[i]];
      car.lap = 3;
      placeCar(car, 3 * n + 30 + i * 22, (i % 2 === 0 ? -14 : 14), 120 - i * 9);
    });
    sortStandings();
  }
}

resetField();
const shotKind = new URLSearchParams(location.search).get('shot');
if (shotKind) setupShot(shotKind);
requestAnimationFrame(frame);
