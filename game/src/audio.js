// All sound is synthesized with WebAudio: an engine hum that follows the car's speed,
// a two-tone police siren, and short blips, thuds and gunshots. No audio files.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let sirenOsc = null;
  let sirenGain = null;
  let sirenOn = false;
  let sirenTimer = 0;
  let sirenHigh = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      ctx = new AudioContext();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 420;
      engineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      sirenOsc = ctx.createOscillator();
      sirenOsc.type = 'triangle';
      sirenOsc.frequency.value = 700;
      sirenGain = ctx.createGain();
      sirenGain.gain.value = 0;
      sirenOsc.connect(sirenGain);
      sirenGain.connect(ctx.destination);
      sirenOsc.start();
      return true;
    } catch {
      return false;
    }
  }

  /** A short tone. */
  function tone(freq, seconds, type, volume, when = 0) {
    if (!ensure() || !ctx) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  /** A burst of filtered noise: a gunshot, a crash, a thud. */
  function noise(seconds, volume, cutoff) {
    if (!ensure() || !ctx) return;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();
  }

  return {
    /** Call from a user gesture so the browser lets sound start. */
    unlock() {
      ensure();
    },
    /** Engine hum follows speed (0..1) and whether the player is in a car. */
    setEngine(ratio, inCar) {
      if (!ctx || !engineOsc || !engineGain) return;
      const target = inCar ? 0.05 + ratio * 0.075 : 0;
      engineOsc.frequency.setTargetAtTime(52 + ratio * 135, ctx.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
    },
    /** The siren wails while the player is wanted; call every frame. */
    setSiren(wanted, dt) {
      if (!ctx || !sirenOsc || !sirenGain) return;
      const want = wanted > 0;
      if (want && !sirenOn) {
        sirenOn = true;
        sirenTimer = 0;
        sirenHigh = true;
      } else if (!want && sirenOn) {
        sirenOn = false;
        sirenGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
        return;
      }
      if (!sirenOn) return;
      sirenTimer += dt;
      if (sirenTimer > 0.55) {
        sirenTimer = 0;
        sirenHigh = !sirenHigh;
        sirenOsc.frequency.setTargetAtTime(sirenHigh ? 880 : 660, ctx.currentTime, 0.05);
      }
      sirenGain.gain.setTargetAtTime(0.028, ctx.currentTime, 0.1);
    },
    blip() {
      tone(880, 0.12, 'sine', 0.16);
      tone(1320, 0.1, 'sine', 0.1, 0.08);
    },
    pickup() {
      tone(660, 0.09, 'sine', 0.16);
      tone(990, 0.14, 'sine', 0.16, 0.09);
    },
    gunshot() {
      noise(0.16, 0.5, 2400);
    },
    punch() {
      noise(0.09, 0.35, 700);
    },
    crash() {
      noise(0.25, 0.5, 500);
    },
    missionDone() {
      tone(523, 0.14, 'triangle', 0.18);
      tone(659, 0.14, 'triangle', 0.18, 0.13);
      tone(784, 0.26, 'triangle', 0.2, 0.26);
    },
    busted() {
      tone(220, 0.3, 'sawtooth', 0.16);
      tone(165, 0.5, 'sawtooth', 0.16, 0.28);
    },
  };
}
