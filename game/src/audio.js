// audio.js — every sound is a WebAudio oscillator, made here, no audio files.
// The engine hums while you thrust; scans chime; a relit beacon rings a chord.
export function createAudio() {
  const engine = {
    ctx: null,
    master: null,
    muted: false,
    humOsc: null,
    humGain: null,
    humOn: false,
  };

  function ensure() {
    if (engine.ctx) {
      if (engine.ctx.state === 'suspended') engine.ctx.resume().catch(() => {});
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      engine.ctx = new AC();
      engine.master = engine.ctx.createGain();
      engine.master.gain.value = 0.25;
      engine.master.connect(engine.ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (engine.muted || !ensure()) return;
    try {
      const t0 = engine.ctx.currentTime + when;
      const osc = engine.ctx.createOscillator();
      const gain = engine.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(engine.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    } catch {
      // Sound is garnish; a failed beep never breaks the game.
    }
  }

  engine.unlock = ensure;

  engine.toggleMute = function toggleMute() {
    engine.muted = !engine.muted;
    if (engine.master) engine.master.gain.value = engine.muted ? 0 : 0.25;
    if (engine.muted) engine.setHum(false);
    return engine.muted;
  };

  engine.setHum = function setHum(on) {
    if (engine.muted || !ensure()) return;
    try {
      if (on && !engine.humOn) {
        engine.humOsc = engine.ctx.createOscillator();
        engine.humGain = engine.ctx.createGain();
        engine.humOsc.type = 'sawtooth';
        engine.humOsc.frequency.value = 55;
        engine.humGain.gain.value = 0.05;
        const filter = engine.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 220;
        engine.humOsc.connect(filter);
        filter.connect(engine.humGain);
        engine.humGain.connect(engine.master);
        engine.humOsc.start();
        engine.humOn = true;
      } else if (!on && engine.humOn) {
        engine.humOsc.stop();
        engine.humOsc.disconnect();
        engine.humOn = false;
      }
    } catch {
      engine.humOn = false;
    }
  };

  engine.blip = function blip() { tone(880, 0.08, 'square', 0.12); };
  engine.scanStart = function scanStart() { tone(520, 0.12, 'sine', 0.15); tone(780, 0.12, 'sine', 0.12, 0.1); };
  engine.scanDone = function scanDone() { tone(660, 0.15, 'sine', 0.18); tone(990, 0.2, 'sine', 0.18, 0.12); tone(1320, 0.3, 'sine', 0.14, 0.24); };
  engine.beacon = function beacon() {
    tone(523, 0.9, 'sine', 0.16);
    tone(659, 0.9, 'sine', 0.14, 0.05);
    tone(784, 1.1, 'sine', 0.16, 0.1);
    tone(1046, 1.2, 'sine', 0.1, 0.15);
  };
  engine.dock = function dock() { tone(220, 0.15, 'triangle', 0.2); tone(330, 0.2, 'triangle', 0.16, 0.12); };
  engine.hit = function hit() { tone(140, 0.25, 'sawtooth', 0.22, 0, 70); };
  engine.alarm = function alarm() { tone(440, 0.2, 'square', 0.12); tone(440, 0.2, 'square', 0.12, 0.25); };
  engine.win = function win() {
    [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.7, 'sine', 0.15, i * 0.14));
  };
  engine.lose = function lose() {
    [392, 330, 262, 196].forEach((f, i) => tone(f, 0.6, 'triangle', 0.15, i * 0.2));
  };
  return engine;
}
