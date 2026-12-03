// Voice implementations, grouped by family. Each entry is a factory that
// receives the render context and returns a voice function:
//   (freq, start, duration, velocity, pan) => void
// Add a new sound here only when no existing family fits; ordinary instruments
// should be mapped in voices.mjs (or overridden via render.config.json).

export const createVoices = ({ SR, frames, write }) => {
  const period = (freq) => (2 * Math.PI * freq) / SR;

  // --- percussion ---------------------------------------------------------
  const voiceKick = (start, velocity, pan) => {
    const begin = Math.floor(start * SR);
    const length = Math.ceil(0.4 * SR);
    let phase = 0;
    let previous = 0;
    for (let i = 0; i < length; i++) {
      const t = i / SR;
      phase += period(48 + 130 * Math.exp(-t * 28));
      const click = ((Math.random() * 2 - 1) - previous) * Math.exp(-t * 420);
      previous = Math.random() * 2 - 1;
      write(begin + i, (Math.sin(phase) * Math.exp(-t * 10) * 0.85 + click * 0.22) * velocity, pan);
    }
  };

  const voiceSnare = (start, velocity, pan) => {
    const begin = Math.floor(start * SR);
    const length = Math.ceil(0.3 * SR);
    let previous = 0;
    for (let i = 0; i < length; i++) {
      const t = i / SR;
      const noise = Math.random() * 2 - 1;
      const high = noise - previous * 0.35;
      previous = noise;
      const env = Math.exp(-t * 24);
      const tone = Math.sin(2 * Math.PI * 186 * t) * Math.exp(-t * 42) * 0.4;
      write(begin + i, (high * 0.75 + tone) * env * velocity * 0.4, pan);
    }
  };

  const voiceHat = (start, velocity, pan, open) => {
    const begin = Math.floor(start * SR);
    const length = Math.ceil((open ? 0.35 : 0.09) * SR);
    let previous = 0;
    for (let i = 0; i < length; i++) {
      const t = i / SR;
      const noise = Math.random() * 2 - 1;
      const high = noise - previous;
      previous = noise;
      write(begin + i, high * Math.exp(-t * (open ? 14 : 70)) * velocity * 0.16, pan);
    }
  };

  const voiceCrash = (start, velocity, pan) => {
    const begin = Math.floor(start * SR);
    const length = Math.ceil(1.6 * SR);
    let previous = 0;
    for (let i = 0; i < length; i++) {
      const t = i / SR;
      const noise = Math.random() * 2 - 1;
      const high = noise - previous * 0.2;
      previous = noise;
      write(begin + i, high * Math.exp(-t * 2.6) * velocity * 0.14, pan);
    }
  };

  const voiceClap = (start, velocity, pan) => {
    const begin = Math.floor(start * SR);
    const length = Math.ceil(0.25 * SR);
    let previous = 0;
    for (let i = 0; i < length; i++) {
      const t = i / SR;
      const noise = Math.random() * 2 - 1;
      const band = noise - previous * 0.6;
      previous = noise;
      const burst =
        Math.exp(-t * 60) +
        0.6 * Math.exp(-Math.max(0, t - 0.012) * 90) +
        0.4 * Math.exp(-Math.max(0, t - 0.026) * 120);
      write(begin + i, band * burst * velocity * 0.22, pan);
    }
  };

  const voiceShaker = (start, velocity, pan) => {
    const begin = Math.floor(start * SR);
    const length = Math.ceil(0.12 * SR);
    let previous = 0;
    for (let i = 0; i < length; i++) {
      const t = i / SR;
      const noise = Math.random() * 2 - 1;
      const high = noise - previous;
      previous = noise;
      write(begin + i, high * Math.exp(-t * 45) * velocity * 0.1, pan);
    }
  };

  const voiceBlip = (freq, start, velocity, pan) => {
    const begin = Math.floor(start * SR);
    const length = Math.ceil(0.12 * SR);
    let phase = 0;
    for (let i = 0; i < length; i++) {
      const t = i / SR;
      phase += period(freq);
      const env = Math.exp(-t * 55);
      write(begin + i, (Math.sin(phase) + 0.4 * Math.sin(phase * 2.7)) * env * velocity * 0.16, pan);
    }
  };

  const voiceTambourine = (start, velocity, pan) => {
    const begin = Math.floor(start * SR);
    const length = Math.ceil(0.4 * SR);
    let previous = 0;
    for (let i = 0; i < length; i++) {
      const t = i / SR;
      const noise = Math.random() * 2 - 1;
      const high = noise - previous * 0.1;
      previous = noise;
      const shimmer = 0.5 + 0.5 * Math.sin(2 * Math.PI * 42 * t);
      write(begin + i, high * Math.exp(-t * 9) * shimmer * velocity * 0.1, pan);
    }
  };

  const voiceTom = (freq, start, velocity, pan) => {
    const begin = Math.floor(start * SR);
    const length = Math.ceil(0.35 * SR);
    let phase = 0;
    for (let i = 0; i < length; i++) {
      const t = i / SR;
      phase += period(freq * (1 + 0.25 * Math.exp(-t * 25)));
      const release = Math.max(0, Math.min(1, (0.35 - t) / 0.05));
      write(begin + i, Math.sin(phase) * Math.exp(-t * 9) * velocity * 0.35 * release, pan);
    }
  };

  // --- pitched families ---------------------------------------------------
  const voicePiano = (freq, start, duration, velocity, pan) => {
    const begin = Math.floor(start * SR);
    const length = Math.ceil((duration + 1.2) * SR);
    let p1 = 0;
    let p2 = 0;
    let p3 = 0;
    for (let i = 0; i < length; i++) {
      const t = i / SR;
      p1 += period(freq);
      p2 += period(freq * 2.002);
      p3 += period(freq * 3.01);
      const bright = Math.exp(-t * 9);
      const body = Math.exp(-t * 2.4);
      const release = t <= duration ? 1 : Math.max(0, 1 - (t - duration) / 1.2);
      const env = Math.min(1, t / 0.004) * release;
      const s =
        Math.sin(p1) * body +
        0.35 * Math.sin(p2) * (0.4 * body + 0.6 * bright) +
        0.12 * Math.sin(p3) * bright;
      write(begin + i, s * env * velocity * 0.3, pan);
    }
  };

  const voiceBell = (freq, start, duration, velocity, pan) => {
    const begin = Math.floor(start * SR);
    const length = Math.ceil((duration + 0.8) * SR);
    let phase = 0;
    for (let i = 0; i < length; i++) {
      const t = i / SR;
      phase += period(freq);
      const release = t <= duration ? 1 : Math.max(0, 1 - (t - duration) / 0.8);
      const attack = Math.min(1, t / 0.002);
      // Music-box / celesta tine: harmonic partials only. Inharmonic partials
      // (a glockenspiel's 2.76x and 5.4x) read as a xylophone, which is not
      // the colour this track wants; the upper harmonics die first.
      const body = Math.sin(phase) * Math.exp(-t * 3.2);
      const octave = 0.28 * Math.sin(phase * 2) * Math.exp(-t * 7);
      const twelfth = 0.1 * Math.sin(phase * 3) * Math.exp(-t * 12);
      const plink = 0.05 * Math.sin(phase * 4) * Math.exp(-t * 20);
      write(begin + i, (body + octave + twelfth + plink) * attack * release * velocity * 0.18, pan);
    }
  };

  const voiceGuitar = (freq, start, duration, velocity, pan) => {
    const begin = Math.floor(start * SR);
    const size = Math.max(2, Math.round(SR / freq));
    const line = new Float32Array(size);
    let smoothed = 0;
    for (let i = 0; i < size; i++) {
      smoothed = 0.1 * smoothed + 0.9 * (Math.random() * 2 - 1);
      line[i] = smoothed;
    }
    const length = Math.min(Math.ceil((duration + 0.35) * SR), frames);
    let index = 0;
    let previous = 0;
    for (let i = 0; i < length; i++) {
      const current = line[index];
      const next = line[(index + 1) % size];
      line[index] = (current * 0.88 + next * 0.12) * 0.988;
      index = (index + 1) % size;
      const bright = current - previous * 0.4;
      previous = current;
      const t = i / SR;
      const release = t <= duration ? 1 : Math.max(0, 1 - (t - duration) / 0.35);
      const env = Math.min(1, t / 0.002) * Math.exp(-t * 5) * release;
      write(begin + i, bright * env * velocity * 0.42, pan);
    }
  };

  const voiceBass = (freq, start, duration, velocity, pan) => {
    const begin = Math.floor(start * SR);
    const length = Math.ceil((duration + 0.12) * SR);
    let phase = 0;
    let previous = 0;
    for (let i = 0; i < length; i++) {
      const t = i / SR;
      phase += period(freq * (1 + 0.07 * Math.exp(-t * 45)));
      const s =
        Math.sin(phase) +
        0.6 * Math.sin(2 * phase) +
        0.3 * Math.sin(3 * phase) +
        0.14 * Math.sin(4 * phase);
      const noise = Math.random() * 2 - 1;
      const click = (noise - previous) * Math.exp(-t * 220) * 0.12;
      previous = noise;
      const env = Math.min(1, t / 0.004) * Math.exp(-t * 5.5);
      write(begin + i, (s * 0.45 + click) * env * velocity * 0.5, pan);
    }
  };

  const voiceSub = (freq, start, duration, velocity, pan) => {
    const begin = Math.floor(start * SR);
    const length = Math.ceil((duration + 0.3) * SR);
    let phase = 0;
    for (let i = 0; i < length; i++) {
      const t = i / SR;
      phase += period(freq * (1 + 0.05 * Math.exp(-t * 30)));
      const release = t <= duration ? 1 : Math.max(0, 1 - (t - duration) / 0.3);
      const env = Math.min(1, t / 0.005) * Math.exp(-t * 1.6) * release;
      const s = Math.sin(phase) + 0.15 * Math.sin(2 * phase);
      write(begin + i, s * env * velocity * 0.5, pan);
    }
  };

  const voicePluck = (freq, start, duration, velocity, pan, opts) => {
    const { brightness, loop, damping, decay, decayRate, gain } = opts;
    const begin = Math.floor(start * SR);
    const size = Math.max(2, Math.round(SR / freq));
    const line = new Float32Array(size);
    let smoothed = 0;
    for (let i = 0; i < size; i++) {
      smoothed = (1 - brightness) * smoothed + brightness * (Math.random() * 2 - 1);
      line[i] = smoothed;
    }
    const length = Math.min(Math.ceil((duration + decay) * SR), frames);
    let index = 0;
    let previous = 0;
    for (let i = 0; i < length; i++) {
      const current = line[index];
      const next = line[(index + 1) % size];
      line[index] = (current * loop + next * (1 - loop)) * damping;
      index = (index + 1) % size;
      const bright = current - previous * 0.5;
      previous = current;
      const t = i / SR;
      const env = Math.min(1, t / 0.002) * Math.exp(-t * decayRate);
      write(begin + i, bright * env * velocity * gain, pan);
    }
  };

  const voiceClav = (freq, start, duration, velocity, pan) =>
    voicePluck(freq, start, duration, velocity, pan, {
      brightness: 0.85, loop: 0.86, damping: 0.984, decay: 0.35, decayRate: 7, gain: 0.5,
    });

  const voiceHarp = (freq, start, duration, velocity, pan) =>
    voicePluck(freq, start, duration, velocity, pan, {
      brightness: 0.78, loop: 0.72, damping: 0.9993, decay: 0.9, decayRate: 1.1, gain: 0.5,
    });

  const voiceFlute = (freq, start, duration, velocity, pan) => {
    const begin = Math.floor(start * SR);
    const length = Math.ceil((duration + 0.25) * SR);
    let phase = 0;
    for (let i = 0; i < length; i++) {
      const t = i / SR;
      const env = Math.min(1, t / 0.045) * Math.exp(-t * 0.35);
      const vib = 1 + 0.0035 * Math.sin(2 * Math.PI * 5.1 * t) * Math.min(1, t / 0.18);
      phase += period(freq * vib);
      const breath = (Math.random() * 2 - 1) * 0.012;
      const s =
        Math.sin(phase) +
        0.38 * Math.sin(2 * phase) +
        0.18 * Math.sin(3 * phase) +
        0.09 * Math.sin(4 * phase) +
        0.04 * Math.sin(6 * phase);
      write(begin + i, (s * env + breath) * velocity * 0.3, pan);
    }
  };

  const voiceBowed = (freq, start, duration, velocity, pan) => {
    const begin = Math.floor(start * SR);
    const length = Math.ceil((duration + 0.2) * SR);
    let phase = 0;
    for (let i = 0; i < length; i++) {
      const t = i / SR;
      const env = Math.min(1, t / 0.09) * Math.exp(-t * 0.5);
      const vib = 1 + 0.004 * Math.sin(2 * Math.PI * 5.6 * t) * Math.min(1, t / 0.2);
      phase += period(freq * vib);
      let s = 0;
      for (let h = 1; h <= 8; h++) s += Math.sin(phase * h) / h;
      write(begin + i, s * env * velocity * 0.09, pan);
    }
  };

  const voiceStrings = (freq, start, duration, velocity, pan) => {
    const begin = Math.floor(start * SR);
    const length = Math.ceil((duration + 0.35) * SR);
    const detune = [0.996, 1, 1.004];
    const phases = detune.map(() => 0);
    for (let i = 0; i < length; i++) {
      const t = i / SR;
      const vib = 1 + 0.003 * Math.sin(2 * Math.PI * 5 * t) * Math.min(1, t / 0.25);
      let s = 0;
      for (let v = 0; v < phases.length; v++) {
        phases[v] += period(freq * detune[v] * vib);
        for (let h = 1; h <= 6; h++) s += Math.sin(phases[v] * h) / h;
      }
      const release = t <= duration ? 1 : Math.max(0, 1 - (t - duration) / 0.35);
      const env = Math.min(1, t / 0.12) * Math.exp(-t * 0.25) * release;
      write(begin + i, (s / 3) * env * velocity * 0.12, pan);
    }
  };

  const voiceBrass = (freq, start, duration, velocity, pan) => {
    const begin = Math.floor(start * SR);
    const length = Math.ceil((duration + 0.18) * SR);
    const phases = [0, 0, 0];
    const detune = [1, 1.004, 0.996];
    for (let i = 0; i < length; i++) {
      const t = i / SR;
      const vib = 1 + 0.0022 * Math.sin(2 * Math.PI * 5.1 * t) * Math.min(1, t / 0.2);
      let sample = 0;
      for (let v = 0; v < 3; v++) {
        phases[v] += period(freq * detune[v] * vib);
        for (let h = 1; h <= 9; h++) sample += Math.sin(phases[v] * h) / h;
      }
      sample /= 3;
      const env = Math.min(1, t / 0.025) * (0.6 + 0.4 * Math.exp(-t * 3));
      write(begin + i, sample * env * velocity * 0.11, pan);
    }
  };

  const voiceReed = (freq, start, duration, velocity, pan) => {
    const begin = Math.floor(start * SR);
    const length = Math.ceil((duration + 0.2) * SR);
    let phase = 0;
    for (let i = 0; i < length; i++) {
      const t = i / SR;
      const env = Math.min(1, t / 0.04) * Math.exp(-t * 0.6);
      const vib = 1 + 0.003 * Math.sin(2 * Math.PI * 5 * t) * Math.min(1, t / 0.15);
      phase += period(freq * vib);
      const s =
        Math.sin(phase) +
        0.5 * Math.sin(3 * phase) +
        0.3 * Math.sin(5 * phase) +
        0.15 * Math.sin(7 * phase);
      write(begin + i, s * env * velocity * 0.12, pan);
    }
  };

  const voiceSupersaw = (freq, start, duration, velocity, pan) => {
    const begin = Math.floor(start * SR);
    const length = Math.ceil((duration + 0.25) * SR);
    const detune = [0.994, 0.998, 1, 1.002, 1.006];
    const phases = detune.map(() => 0);
    let low = 0;
    const lowA = Math.exp((-2 * Math.PI * 4200) / SR);
    for (let i = 0; i < length; i++) {
      const t = i / SR;
      const vib = 1 + 0.0018 * Math.sin(2 * Math.PI * 5.3 * t);
      let s = 0;
      for (let v = 0; v < phases.length; v++) {
        phases[v] += period(freq * detune[v] * vib);
        for (let h = 1; h <= 7; h++) s += Math.sin(phases[v] * h) / h;
      }
      s /= phases.length;
      low += (1 - lowA) * (s - low);
      const release = t <= duration ? 1 : Math.max(0, 1 - (t - duration) / 0.25);
      const env = Math.min(1, t / 0.03) * (0.75 + 0.25 * Math.exp(-t * 1.2)) * release;
      write(begin + i, low * env * velocity * 0.16, pan);
    }
  };

  const voicePad = (freq, start, duration, velocity, pan) => {
    const begin = Math.floor(start * SR);
    const length = Math.ceil((duration + 0.6) * SR);
    let phase = 0;
    for (let i = 0; i < length; i++) {
      const t = i / SR;
      const env = Math.min(1, t / 0.35) * Math.exp(-t * 0.5);
      phase += period(freq);
      const s = Math.sin(phase) + 0.4 * Math.sin(phase * 2.003) + 0.2 * Math.sin(phase * 3.007);
      write(begin + i, s * env * velocity * 0.07, pan);
    }
  };

  const voiceOrgan = (freq, start, duration, velocity, pan) => {
    const begin = Math.floor(start * SR);
    const length = Math.ceil((duration + 0.15) * SR);
    let phase = 0;
    for (let i = 0; i < length; i++) {
      const t = i / SR;
      const env = Math.min(1, t / 0.01) * Math.exp(-t * 0.6);
      phase += period(freq);
      const s =
        Math.sin(phase) +
        0.6 * Math.sin(2 * phase) +
        0.4 * Math.sin(3 * phase) +
        0.25 * Math.sin(4 * phase);
      write(begin + i, s * env * velocity * 0.1, pan);
    }
  };

  return {
    bass: voiceBass,
    bell: voiceBell,
    blip: voiceBlip,
    bowed: voiceBowed,
    brass: voiceBrass,
    clap: voiceClap,
    clav: voiceClav,
    crash: voiceCrash,
    flute: voiceFlute,
    guitar: voiceGuitar,
    harp: voiceHarp,
    hat: voiceHat,
    kick: voiceKick,
    organ: voiceOrgan,
    pad: voicePad,
    piano: voicePiano,
    pluck: (freq, start, duration, velocity, pan) =>
      voicePluck(freq, start, duration, velocity, pan, {
        brightness: 0.6, loop: 0.75, damping: 0.9975, decay: 0.6, decayRate: 2, gain: 0.4,
      }),
    reed: voiceReed,
    shaker: voiceShaker,
    snare: voiceSnare,
    strings: voiceStrings,
    sub: voiceSub,
    supersaw: voiceSupersaw,
    tambourine: voiceTambourine,
    tom: voiceTom,
  };
};
