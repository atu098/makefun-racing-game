// main.js — boots Aurora Ring GP: owns the canvas, the camera, the HUD and
// the frame loop, and wires the track, cars, race and input together.
//
// Screenshot scenes: opening the page with ?scene=grid|race|finish|results
// sets up that exact moment of a race and holds it (the game's own photo
// mode), so the screenshots in the entry are real frames of this code.

import { drawTrack, drawMinimap, pointAt, track } from './track.js';
import { drawCar, drawSkids } from './car.js';
import { Race, TOTAL_LAPS, formatTime } from './race.js';
import { initInput, readControls, restartPressed } from './input.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const hud = {
  pos: document.getElementById('hud-pos'),
  lap: document.getElementById('hud-lap'),
  speed: document.getElementById('hud-speed'),
  times: document.getElementById('hud-times'),
  banner: document.getElementById('banner'),
  title: document.getElementById('title-screen'),
  results: document.getElementById('results-screen'),
  resultsBody: document.getElementById('results-body'),
};

const race = new Race();
let started = false;
let finishBannerT = 0;
let lastTs = 0;

const params = new URLSearchParams(location.search);
const scene = params.get('scene');
if (scene) setupScene(scene);
else showTitle();

function showTitle() {
  hud.title.classList.remove('hidden');
}

function startRace() {
  race.reset();
  started = true;
  finishBannerT = 0;
  hud.title.classList.add('hidden');
  hud.results.classList.add('hidden');
}

function setupScene(name) {
  started = true;
  hud.title.classList.add('hidden');
  const L = track.totalLength;
  if (name === 'grid') {
    race.state = 'countdown';
    race.countdownT = 2.6;
  } else if (name === 'race') {
    race.state = 'running';
    race.raceTime = 96.4;
    const dist = L * 0.36;
    race.player.placeAt(dist, -14);
    race.player.speed = 296;
    race.player.lap = 1;
    race.player.progress = L + dist;
    race.player.bestLapTime = 81.3;
    race.player.lastLapTime = 81.3;
    race.cars[1].placeAt(dist + 150, 18);
    race.cars[1].speed = 288;
    race.cars[1].lap = 1;
    race.cars[1].progress = L + dist + 150;
    race.cars[2].placeAt(dist - 120, 22);
    race.cars[2].speed = 302;
    race.cars[2].lap = 1;
    race.cars[2].progress = L + dist - 120;
    race.cars[3].placeAt(L * 0.78, -10);
    race.cars[3].lap = 1;
    race.cars[3].progress = L + L * 0.78;
    race.cars[4].placeAt(L * 0.12, 8);
    race.cars[4].lap = 1;
    race.cars[4].progress = L + L * 0.12;
    race.cars[5].placeAt(dist - 320, -24);
    race.cars[5].lap = 1;
    race.cars[5].progress = L + dist - 320;
    race.positions = [race.cars[3], race.cars[1], race.player, race.cars[2], race.cars[5], race.cars[4]];
  } else if (name === 'finish' || name === 'results') {
    race.state = 'finished';
    race.raceTime = 251.7;
    race.player.placeAt(L - 6, -6);
    race.player.speed = 238;
    race.player.lap = TOTAL_LAPS;
    race.player.progress = L * TOTAL_LAPS - 6;
    race.player.finished = true;
    race.player.finishTime = 251.7;
    race.player.bestLapTime = 81.3;
    const others = [
      [race.cars[3], 247.9, L * 0.42, -16],
      [race.cars[1], 254.8, L - 210, 14],
      [race.cars[2], 259.3, L - 420, -20],
      [race.cars[4], null, L * 0.81, 10],
      [race.cars[5], null, L * 0.63, -8],
    ];
    for (const [car, time, dist, lane] of others) {
      car.placeAt(dist, lane);
      car.lap = TOTAL_LAPS - (time === null ? 1 : 0);
      car.progress = time === null ? L * (TOTAL_LAPS - 1) + dist : L * TOTAL_LAPS + dist;
      car.finished = time !== null;
      car.finishTime = time;
      car.bestLapTime = 82.6;
    }
    race.positions = [race.cars[3], race.player, race.cars[1], race.cars[2], race.cars[4], race.cars[5]];
    finishBannerT = name === 'finish' ? 99 : 0;
    if (name === 'results') showResults();
  }
}

function showResults() {
  const rows = race.results().map((r) => {
    const cls = r.isPlayer ? ' class="you"' : '';
    const time = r.time === null ? `lap ${TOTAL_LAPS}` : formatTime(r.time);
    return `<tr${cls}><td>${r.place}</td><td><span class="dot" style="background:${r.colour}"></span>${r.name}</td><td>${time}</td><td>${formatTime(r.bestLap)}</td></tr>`;
  }).join('');
  hud.resultsBody.innerHTML = rows;
  hud.results.classList.remove('hidden');
}

function resize() {
  canvas.width = innerWidth;
  canvas.height = innerHeight;
}
addEventListener('resize', resize);
resize();

initInput();
document.getElementById('start-btn').addEventListener('click', startRace);
addEventListener('keydown', (e) => {
  if (!started && (e.key === 'Enter' || e.key === ' ')) startRace();
});

function cameraFor(car) {
  const look = 0.42;
  const cx = car.x + car.vx * look;
  const cy = car.y + car.vy * look;
  return { x: cx - canvas.width / 2, y: cy - canvas.height / 2 };
}

function draw() {
  const cam = cameraFor(race.player);
  ctx.fillStyle = '#4d8a43';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  drawTrack(ctx);
  drawSkids(ctx, race.skids);
  const sorted = [...race.cars].sort((a, b) => a.y - b.y);
  for (const car of sorted) drawCar(ctx, car);
  ctx.restore();
  drawMinimap(ctx, canvas.width - 218, 16, 200, race.cars, race.player);
}

function updateHud() {
  const p = race.player;
  hud.pos.textContent = started ? `P${race.playerPosition()} / ${race.cars.length}` : '—';
  hud.lap.textContent = `LAP ${Math.min(p.lap + 1, TOTAL_LAPS)} / ${TOTAL_LAPS}`;
  hud.speed.innerHTML = `${Math.round(Math.abs(p.speed) * 0.6)}<small> km/h</small>`;
  hud.times.textContent = started
    ? `TIME ${formatTime(race.raceTime)} · LAST ${formatTime(p.lastLapTime)} · BEST ${formatTime(p.bestLapTime)}`
    : '';
  if (race.state === 'countdown' && started) hud.banner.textContent = race.countdownText;
  else if (race.goT > 0) hud.banner.textContent = 'GO!';
  else if (finishBannerT > 0) hud.banner.textContent = '🏁 FINISH!';
  else if (race.state === 'running' && p.lap === TOTAL_LAPS - 1 && race.raceTime % 4 < 2.4) hud.banner.textContent = 'FINAL LAP';
  else hud.banner.textContent = '';
}

function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min((ts - lastTs) / 1000 || 0, 1 / 30);
  lastTs = ts;
  if (started && !scene) {
    const wasFinished = race.state === 'finished';
    race.step(dt, readControls());
    if (!wasFinished && race.state === 'finished') finishBannerT = 1.5;
    if (finishBannerT > 0) {
      finishBannerT -= dt;
      if (finishBannerT <= 0) showResults();
    }
    if (race.state === 'finished' && restartPressed()) startRace();
  }
  draw();
  updateHud();
}
requestAnimationFrame(frame);
