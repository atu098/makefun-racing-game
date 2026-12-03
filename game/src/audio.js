// audio.js — tiny synthesized sound: an engine hum whose pitch follows the
// player's speed, countdown beeps and a finish chime. No audio files, created
// with WebAudio only after the player's first key press or click.

export function createAudio() {
  let ctx = null;
  let engine = null;
  let gain = null;
  let muted = false;

  function ensure() {
    if (ctx || muted) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engine = ctx.createOscillator();
      gain = ctx.createGain();
      engine.type = 'sawtooth';
      engine.frequency.value = 55;
      gain.gain.value = 0.0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engine.connect(filter).connect(gain).connect(ctx.destination);
      engine.start();
    } catch {
      ctx = null;
    }
  }

  function beep(freq, when, dur) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'square';
    o.frequency.value = freq;
    g.gain.value = 0.06;
    o.connect(g).connect(ctx.destination);
    o.start(ctx.currentTime + when);
    o.stop(ctx.currentTime + when + dur);
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    setEngine(speedRatio) {
      if (!ctx || muted) return;
      engine.frequency.value = 52 + Math.abs(speedRatio) * 165;
      gain.gain.value = 0.012 + Math.abs(speedRatio) * 0.03;
    },
    stopEngine() { if (gain) gain.gain.value = 0; },
    countBeep(final) { beep(final ? 880 : 440, 0, final ? 0.34 : 0.16); },
    lapChime() { beep(660, 0, 0.1); beep(990, 0.11, 0.16); },
    finishChime() { beep(523, 0, 0.14); beep(659, 0.15, 0.14); beep(784, 0.3, 0.14); beep(1046, 0.45, 0.3); },
    toggleMute() {
      muted = !muted;
      if (muted) this.stopEngine();
      return muted;
    },
  };
}
