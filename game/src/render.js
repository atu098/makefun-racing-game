// render.js — everything the player sees: the circuit and its scenery, the
// cars, the HUD (lap, position, speed, times), the minimap, and the title,
// countdown and results screens. The static circuit is painted once onto an
// offscreen canvas; cars and panels are drawn fresh each frame.

import { sampleAt } from './track.js';

export const VIEW_W = 1280;
export const VIEW_H = 960;

export function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

function tracePath(ctx, track) {
  const s = track.samples;
  ctx.beginPath();
  ctx.moveTo(s[0].x, s[0].y);
  for (let i = 3; i < s.length; i += 3) ctx.lineTo(s[i].x, s[i].y);
  ctx.closePath();
}

function paintCircuit(track) {
  const c = document.createElement('canvas');
  c.width = VIEW_W; c.height = VIEW_H;
  const ctx = c.getContext('2d');
  const rnd = seededRandom(20261203);
  // Sunset grass with mown stripes.
  ctx.fillStyle = '#4d7c43';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#527f47';
  for (let x = 0; x < VIEW_W; x += 128) ctx.fillRect(x, 0, 64, VIEW_H);
  // Scattered trees, kept clear of the asphalt.
  for (let i = 0; i < 90; i++) {
    const x = 30 + rnd() * (VIEW_W - 60);
    const y = 30 + rnd() * (VIEW_H - 60);
    let clear = true;
    for (let k = 0; k < track.samples.length; k += 7) {
      const s = track.samples[k];
      if ((s.x - x) ** 2 + (s.y - y) ** 2 < 92 * 92) { clear = false; break; }
    }
    if (!clear) continue;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(x + 5, y + 7, 17, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = rnd() > 0.5 ? '#2f5d33' : '#38693a';
    ctx.beginPath(); ctx.arc(x, y, 13 + rnd() * 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#47804a';
    ctx.beginPath(); ctx.arc(x - 4, y - 4, 7 + rnd() * 5, 0, Math.PI * 2); ctx.fill();
  }
  // Infield pond.
  ctx.fillStyle = '#7db8c9';
  ctx.beginPath(); ctx.ellipse(660, 470, 120, 74, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#93c9d8';
  ctx.beginPath(); ctx.ellipse(640, 456, 84, 48, 0.4, 0, Math.PI * 2); ctx.fill();
  // Sandy runoff, then kerbs, then asphalt.
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  tracePath(ctx, track);
  ctx.strokeStyle = '#cbb489'; ctx.lineWidth = track.width + 34; ctx.stroke();
  tracePath(ctx, track);
  ctx.strokeStyle = '#e8e4da'; ctx.lineWidth = track.width + 14; ctx.stroke();
  // Red kerb blocks on both edges, drawn as alternating segment strokes.
  const n = track.samples.length;
  for (let i = 0; i < n; i += 4) {
    if ((i / 4) % 2 === 0) continue;
    const a = track.samples[i];
    const b = track.samples[Math.min(i + 4, n - 1)];
    ctx.strokeStyle = '#d23b2e';
    ctx.lineWidth = track.width + 14;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  tracePath(ctx, track);
  ctx.strokeStyle = '#45454c'; ctx.lineWidth = track.width; ctx.stroke();
  tracePath(ctx, track);
  ctx.strokeStyle = '#4e4e57'; ctx.lineWidth = track.width - 14; ctx.stroke();
  // Dashed centre line.
  ctx.strokeStyle = 'rgba(240,240,230,0.5)';
  ctx.lineWidth = 3;
  ctx.setLineDash([16, 22]);
  tracePath(ctx, track);
  ctx.stroke();
  ctx.setLineDash([]);
  // Start / finish chequered line across the track at sample 0.
  const s0 = sampleAt(track, 0);
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.angle);
  const rows = 3, cols = 8, cellW = 9, cellH = track.width / cols;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      ctx.fillStyle = (r + col) % 2 === 0 ? '#f5f5f5' : '#17171c';
      ctx.fillRect(-cellW * rows / 2 + r * cellW, -track.width / 2 + col * cellH, cellW, cellH);
    }
  }
  ctx.restore();
  // Circuit name painted on the infield.
  ctx.save();
  ctx.translate(648, 640);
  ctx.rotate(-0.06);
  ctx.font = '700 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  ctx.fillText('AURORA RING', 0, 0);
  ctx.restore();
  // Grandstand by the start straight.
  ctx.fillStyle = '#8d8d96';
  ctx.fillRect(430, 838, 300, 30);
  ctx.fillStyle = '#6d6d76';
  for (let i = 0; i < 5; i++) ctx.fillRect(438 + i * 59, 844, 48, 6);
  ctx.fillStyle = '#e8b13c';
  ctx.fillRect(430, 830, 300, 8);
  return c;
}

function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(2, 4, 21, 12, 0, 0, Math.PI * 2); ctx.fill();
  // Wheels; the front pair turns with the steering.
  ctx.fillStyle = '#131316';
  const wy = 11;
  ctx.fillRect(-13, -wy - 3, 9, 6);
  ctx.fillRect(-13, wy - 3, 9, 6);
  ctx.save(); ctx.translate(12, -wy); ctx.rotate(car.steerVis * 0.4); ctx.fillRect(-4, -3, 9, 6); ctx.restore();
  ctx.save(); ctx.translate(12, wy); ctx.rotate(car.steerVis * 0.4); ctx.fillRect(-4, -3, 9, 6); ctx.restore();
  // Body by silhouette variant.
  ctx.fillStyle = car.color;
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (car.shape === 1) {
    ctx.moveTo(22, 0); ctx.lineTo(8, -10); ctx.lineTo(-16, -11); ctx.lineTo(-20, -6); ctx.lineTo(-20, 6); ctx.lineTo(-16, 11); ctx.lineTo(8, 10); ctx.closePath();
  } else if (car.shape === 2) {
    ctx.moveTo(19, -8); ctx.lineTo(20, 8); ctx.lineTo(-8, 12); ctx.lineTo(-19, 9); ctx.lineTo(-19, -9); ctx.lineTo(-8, -12); ctx.closePath();
  } else {
    ctx.moveTo(20, -7); ctx.lineTo(20, 7); ctx.lineTo(-6, 11); ctx.lineTo(-19, 10); ctx.lineTo(-19, -10); ctx.lineTo(-6, -11); ctx.closePath();
  }
  ctx.fill(); ctx.stroke();
  // Rear wing and cockpit.
  ctx.fillStyle = car.accent;
  ctx.fillRect(-21, -12, 5, 24);
  ctx.fillStyle = '#20242c';
  ctx.beginPath(); ctx.ellipse(0, 0, 8.5, 6.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(160,210,235,0.85)';
  ctx.beginPath(); ctx.ellipse(3.5, 0, 4.5, 4.6, 0, 0, Math.PI * 2); ctx.fill();
  // Nose stripe.
  ctx.fillStyle = car.accent;
  ctx.fillRect(10, -2.5, 10, 5);
  ctx.restore();
  if (car.isPlayer) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(car.x, car.y, 27, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  if (car.scrape > 0) {
    ctx.save();
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(car.x, car.y);
      ctx.lineTo(car.x + Math.cos(a) * 22, car.y + Math.sin(a) * 22);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(12,14,20,0.72)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawMinimap(ctx, track, cars) {
  const x = 1052, y = 18, w = 210, h = 158;
  panel(ctx, x, y, w, h);
  ctx.save();
  ctx.translate(x + 12, y + 10);
  const sx = (w - 24) / VIEW_W;
  const sy = (h - 20) / VIEW_H;
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  const s = track.samples;
  ctx.moveTo(s[0].x * sx, s[0].y * sy);
  for (let i = 4; i < s.length; i += 4) ctx.lineTo(s[i].x * sx, s[i].y * sy);
  ctx.closePath(); ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car.color;
    ctx.beginPath(); ctx.arc(car.x * sx, car.y * sy, car.isPlayer ? 5 : 4, 0, Math.PI * 2); ctx.fill();
    if (car.isPlayer) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.stroke(); }
  }
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('TRACK MAP', x + w - 10, y + h - 8);
}

function drawHUD(ctx, state) {
  const { player, standings, raceTime, totalLaps } = state;
  const pos = standings.indexOf(player) + 1;
  panel(ctx, 18, 18, 252, 118);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd23e';
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.fillText('AURORA RING GP', 34, 48);
  ctx.fillStyle = '#fff';
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap, totalLaps)} / ${totalLaps}`, 34, 84);
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillStyle = pos === 1 ? '#7be382' : '#dfe6ee';
  ctx.fillText(`POSITION ${pos} / ${standings.length}`, 34, 114);
  // Race clock.
  panel(ctx, 528, 18, 224, 56);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = '700 27px ui-monospace, monospace';
  ctx.fillText(formatTime(raceTime), 640, 55);
  // Lap times.
  panel(ctx, 18, 838, 252, 104);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText('LAST LAP', 34, 866);
  ctx.fillText('BEST LAP', 34, 908);
  ctx.fillStyle = '#fff';
  ctx.font = '700 21px ui-monospace, monospace';
  ctx.fillText(formatTime(player.lapTimes[player.lapTimes.length - 1] || 0), 118, 866);
  ctx.fillStyle = '#7be382';
  ctx.fillText(formatTime(player.bestLap || 0), 118, 908);
  // Speed readout.
  panel(ctx, 1046, 806, 216, 136);
  ctx.textAlign = 'center';
  const kmh = Math.round(Math.abs(player.speed) * 0.62);
  ctx.fillStyle = player.offroad ? '#ff9a5c' : '#fff';
  ctx.font = '800 58px system-ui, sans-serif';
  ctx.fillText(String(kmh), 1154, 876);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText(player.offroad ? 'OFF TRACK — SLOW!' : 'KM/H', 1154, 904);
  // Mini leaderboard.
  panel(ctx, 18, 150, 196, 8 + standings.length * 24);
  ctx.textAlign = 'left';
  standings.forEach((car, i) => {
    ctx.fillStyle = car.isPlayer ? '#ffd23e' : 'rgba(255,255,255,0.88)';
    ctx.font = `${car.isPlayer ? '700' : '500'} 15px system-ui, sans-serif`;
    ctx.fillText(`${i + 1}. ${car.name}`, 32, 176 + i * 24);
    ctx.fillStyle = car.color;
    ctx.fillRect(178, 164 + i * 24, 16, 10);
  });
  drawMinimap(ctx, state.track, state.cars);
}

function bigCentreText(ctx, text, sub, color) {
  ctx.textAlign = 'center';
  ctx.fillStyle = color || '#fff';
  ctx.font = '900 110px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 18;
  ctx.fillText(text, VIEW_W / 2, VIEW_H / 2 - 30);
  ctx.shadowBlur = 0;
  if (sub) {
    ctx.font = '600 26px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText(sub, VIEW_W / 2, VIEW_H / 2 + 26);
  }
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(10,10,18,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = '900 84px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 16;
  ctx.fillText('AURORA RING GP', VIEW_W / 2, 300);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff';
  ctx.font = '600 27px system-ui, sans-serif';
  ctx.fillText('Three laps. Six cars. One chequered flag.', VIEW_W / 2, 348);
  ctx.font = '500 21px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText('Drive: Arrow keys or WASD · Handbrake: Space · Pause: P', VIEW_W / 2, 420);
  ctx.fillText('Brake early for the hairpin — the grass is slow and the kerbs bite.', VIEW_W / 2, 454);
  ctx.fillStyle = '#7be382';
  ctx.font = '800 30px system-ui, sans-serif';
  if (Math.floor(state.blink * 2) % 2 === 0) ctx.fillText('PRESS ENTER OR CLICK TO START', VIEW_W / 2, 540);
}

function drawResults(ctx, state) {
  ctx.fillStyle = 'rgba(8,9,14,0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const x = 340, y = 218, w = 600, h = 470;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = '800 36px system-ui, sans-serif';
  ctx.fillText('RACE RESULTS', VIEW_W / 2, y + 58);
  const playerPos = state.standings.indexOf(state.player) + 1;
  ctx.fillStyle = '#fff';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText(playerPos === 1 ? 'You win the Aurora Ring GP!' : `You finished P${playerPos} — the ring keeps its secrets.`, VIEW_W / 2, y + 94);
  ctx.textAlign = 'left';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillText('POS', x + 30, y + 138);
  ctx.fillText('DRIVER', x + 86, y + 138);
  ctx.fillText('BEST LAP', x + 300, y + 138);
  ctx.fillText('TOTAL', x + 452, y + 138);
  state.standings.forEach((car, i) => {
    const ry = y + 172 + i * 42;
    if (car.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,62,0.16)';
      ctx.fillRect(x + 14, ry - 24, w - 28, 34);
    }
    ctx.fillStyle = car.isPlayer ? '#ffd23e' : '#fff';
    ctx.font = `${car.isPlayer ? '800' : '600'} 19px system-ui, sans-serif`;
    ctx.fillText(String(i + 1), x + 34, ry);
    ctx.fillStyle = car.color;
    ctx.fillRect(x + 62, ry - 14, 14, 10);
    ctx.fillStyle = car.isPlayer ? '#ffd23e' : '#fff';
    ctx.fillText(car.name, x + 86, ry);
    ctx.font = '600 17px ui-monospace, monospace';
    ctx.fillText(formatTime(car.bestLap || 0), x + 300, ry);
    ctx.fillText(car.finished ? formatTime(car.finishTime) : 'DNF', x + 452, ry);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7be382';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText('Press Enter or click to race again', VIEW_W / 2, y + h - 26);
}

export function createRenderer(track) {
  const circuit = paintCircuit(track);
  return {
    draw(ctx, state) {
      ctx.drawImage(circuit, 0, 0);
      // Draw the field back-to-front by position so the leader is on top.
      const ordered = [...state.cars].sort((a, b) => state.standings.indexOf(b) - state.standings.indexOf(a));
      for (const car of ordered) drawCar(ctx, car);
      drawHUD(ctx, state);
      if (state.mode === 'title') drawTitle(ctx, state);
      if (state.mode === 'countdown') {
        const num = Math.ceil(state.countdownT);
        bigCentreText(ctx, state.countdownT <= 0 ? 'GO!' : String(num), 'Aurora Ring GP — 3 laps', state.countdownT <= 0 ? '#7be382' : '#ffd23e');
      }
      if (state.flash && state.flash.until > state.now) {
        bigCentreText(ctx, state.flash.text, state.flash.sub || '', '#ffffff');
      }
      if (state.mode === 'paused') bigCentreText(ctx, 'PAUSED', 'Press P to resume', '#ffd23e');
      if (state.mode === 'finished') drawResults(ctx, state);
      if (state.muted) {
        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.font = '600 13px system-ui, sans-serif';
        ctx.fillText('SOUND OFF (M)', 1252, 952);
      }
    },
  };
}
