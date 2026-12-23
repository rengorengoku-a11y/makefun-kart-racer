// audio.js — every sound is a WebAudio oscillator; there are no assets.
// Engine hum tracks player speed, and each game event gets a short blip
// with its own pitch shape so swaps, pickups and boosts read by ear too.

export function createAudio() {
  let ctx = null, engineOsc = null, engineGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 900;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    return true;
  }

  function tone(freq, dur, type = 'square', vol = 0.12, slideTo = null, delay = 0) {
    if (muted || !ensure()) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    get muted() { return muted; },
    /** Continuous engine note; call every frame with speed 0..650. */
    engine(speed, racing) {
      if (!ctx || muted) return;
      const target = racing ? 0.028 + Math.min(0.05, Math.abs(speed) / 9000) : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(55 + Math.abs(speed) * 0.34, ctx.currentTime, 0.05);
    },
    pickup() { tone(880, 0.12, 'square', 0.1, 1320); },
    boost() { tone(300, 0.4, 'sawtooth', 0.1, 980); },
    fire() { tone(1200, 0.22, 'square', 0.09, 420); },
    hit() { tone(220, 0.35, 'triangle', 0.16, 60); tone(90, 0.3, 'sine', 0.18, 45); },
    swap() { tone(620, 0.14, 'square', 0.11, 930); tone(930, 0.16, 'square', 0.11, 620, 0.1); },
    blocked() { tone(520, 0.18, 'sine', 0.13, 780); },
    count(final) { tone(final ? 990 : 440, final ? 0.5 : 0.18, 'square', 0.14); },
    lap() { tone(660, 0.14, 'square', 0.11); tone(880, 0.2, 'square', 0.11, null, 0.12); },
    finish(win) {
      [523, 659, 784, 1046].forEach((f, i) => tone(win ? f : f / 1.5, 0.32, 'triangle', 0.14, null, i * 0.16));
    },
    click() { tone(700, 0.07, 'square', 0.08); },
  };
}
