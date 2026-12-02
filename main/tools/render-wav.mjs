#!/usr/bin/env node
// Render a .mid file to a stereo 16-bit WAV without any external synth.
// Usage: node main/tools/render-wav.mjs <in.mid> [out.wav]
// Only @tonejs/midi (MIT) is required; no audio libraries, no ffmpeg.

import { promises as fs } from "node:fs";
import path from "node:path";
import midiPkg from "@tonejs/midi";

const { Midi } = midiPkg;
const SR = 44100;

const [inputArg, outputArg] = process.argv.slice(2);
if (!inputArg) {
  console.error("Usage: node main/tools/render-wav.mjs <in.mid> [out.wav]");
  process.exit(1);
}
const inputPath = path.resolve(inputArg);
const outputPath = outputArg
  ? path.resolve(outputArg)
  : inputPath.replace(/\.midi?$/i, "") + ".wav";

const midi = new Midi(await fs.readFile(inputPath));
const tailSeconds = 2;
const totalSeconds = midi.duration + tailSeconds;
const frames = Math.ceil(totalSeconds * SR);
const left = new Float32Array(frames);
const right = new Float32Array(frames);

const period = (freq) => (2 * Math.PI * freq) / SR;
const gains = (pan) => {
  const t = ((pan + 1) * Math.PI) / 4;
  return [Math.cos(t) * Math.SQRT2, Math.sin(t) * Math.SQRT2];
};
const write = (index, value, pan) => {
  if (index < 0 || index >= frames) return;
  const [gl, gr] = gains(pan);
  left[index] += value * gl;
  right[index] += value * gr;
};

// --- percussion ------------------------------------------------------------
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
    const env = Math.exp(-t * 10);
    write(begin + i, (Math.sin(phase) * env * 0.85 + click * 0.22) * velocity, pan);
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
    // three quick bursts stacked like a room full of hands
    const burst = Math.exp(-t * 60) + 0.6 * Math.exp(-Math.max(0, t - 0.012) * 90) + 0.4 * Math.exp(-Math.max(0, t - 0.026) * 120);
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

// --- modern voices ---------------------------------------------------------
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

const voiceGlock = (freq, start, duration, velocity, pan) => {
  const begin = Math.floor(start * SR);
  const length = Math.ceil((duration + 0.6) * SR);
  let phase = 0;
  for (let i = 0; i < length; i++) {
    const t = i / SR;
    phase += period(freq);
    const release = t <= duration ? 1 : Math.max(0, 1 - (t - duration) / 0.6);
    const env = Math.min(1, t / 0.002) * Math.exp(-t * 6) * release;
    const s = Math.sin(phase) + 0.5 * Math.sin(phase * 2.76) + 0.2 * Math.sin(phase * 5.4);
    write(begin + i, s * env * velocity * 0.16, pan);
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

// --- pitched voices --------------------------------------------------------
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

const voicePluck = (freq, start, duration, velocity, pan, opts) => {
  const { brightness, loop, decay, decayRate, gain } = opts;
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
    line[index] = (current * loop + next * (1 - loop)) * opts.damping;
    index = (index + 1) % size;
    const bright = current - previous * 0.5;
    previous = current;
    const t = i / SR;
    const env = Math.min(1, t / 0.002) * Math.exp(-t * decayRate);
    write(begin + i, bright * env * velocity * gain, pan);
  }
};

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

const voiceBowed = (freq, start, duration, velocity, pan, gain = 0.09) => {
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
    write(begin + i, s * env * velocity * gain, pan);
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

const voiceSaw = (freq, start, duration, velocity, pan) => {
  const begin = Math.floor(start * SR);
  const length = Math.ceil((duration + 0.15) * SR);
  let phase = 0;
  for (let i = 0; i < length; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.01) * Math.exp(-t * 2.5);
    phase += period(freq);
    let s = 0;
    for (let h = 1; h <= 7; h++) s += Math.sin(phase * h) / h;
    write(begin + i, s * env * velocity * 0.09, pan);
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

const pans = { 0: 0.5, 1: 0.5, 2: 0.4, 3: 0.62, 4: 0.5, 9: 0.5 };
const unsupportedPercussion = new Set();

for (const track of midi.tracks) {
  const channel = track.channel;
  const program = track.instrument?.number ?? 0;
  const pan = pans[channel] ?? 0.5;

  for (const note of track.notes) {
    const start = midi.header.ticksToSeconds(note.ticks);
    const duration = Math.max(0.05, note.duration);
    const velocity = note.velocity;
    const freq = 440 * Math.pow(2, (note.midi - 69) / 12);

    if (channel === 9) {
      if (note.midi === 35 || note.midi === 36) voiceKick(start, velocity, pan);
      else if ([37, 38, 40].includes(note.midi)) voiceSnare(start, velocity, pan);
      else if (note.midi === 39) voiceClap(start, velocity, pan);
      else if ([42, 44].includes(note.midi)) voiceHat(start, velocity, 0.56, false);
      else if (note.midi === 46) voiceHat(start, velocity, 0.56, true);
      else if ([49, 51, 52, 55, 57].includes(note.midi)) voiceCrash(start, velocity, pan);
      else if ([41, 43, 45, 47].includes(note.midi)) {
        const tomFreq = { 41: 90, 43: 110, 45: 130, 47: 150 }[note.midi] || 110;
        voiceTom(tomFreq, start, velocity, pan);
      }
      else if ([70, 82, 73].includes(note.midi)) voiceShaker(start, velocity, pan);
      else if ([75, 76, 77].includes(note.midi)) voiceBlip(1200, start, velocity, pan);
      else if (note.midi === 54) voiceTambourine(start, velocity, pan);
      else unsupportedPercussion.add(note.midi);
      continue;
    }

    if (program <= 5) {
      voicePiano(freq, start, duration, velocity, pan);
    } else if (program >= 8 && program <= 15) {
      voiceGlock(freq, start, duration, velocity, pan);
    } else if (program >= 24 && program <= 31) {
      voiceGuitar(freq, start, duration, velocity, pan);
    } else if (program === 39) {
      voiceSub(freq, start, duration, velocity, pan);
    } else if (program === 7) {
      voicePluck(freq, start, duration, velocity, pan, {
        brightness: 0.85, loop: 0.86, damping: 0.984, decay: 0.35, decayRate: 7, gain: 0.5,
      });
    } else if (program === 46) {
      voicePluck(freq, start, duration, velocity, pan, {
        brightness: 0.78, loop: 0.72, damping: 0.9993, decay: 0.9, decayRate: 1.1, gain: 0.5,
      });
    } else if (program >= 32 && program <= 39) {
      voiceBass(freq, start, duration, velocity, pan);
    } else if (program >= 40 && program <= 43) {
      voiceBowed(freq, start, duration, velocity, pan);
    } else if (program >= 48 && program <= 51) {
      voiceStrings(freq, start, duration, velocity, pan);
    } else if (program === 61 || (program >= 56 && program <= 63)) {
      voiceBrass(freq, start, duration, velocity, pan);
    } else if (program >= 64 && program <= 71) {
      voiceReed(freq, start, duration, velocity, pan);
    } else if (program >= 72 && program <= 79) {
      voiceFlute(freq, start, duration, velocity, pan);
    } else if (program >= 80 && program <= 87) {
      voiceSupersaw(freq, start, duration, velocity, pan);
    } else if (program >= 88 && program <= 95) {
      voicePad(freq, start, duration, velocity, pan);
    } else {
      voicePluck(freq, start, duration, velocity, pan, {
        brightness: 0.6, loop: 0.75, damping: 0.9975, decay: 0.6, decayRate: 2, gain: 0.4,
      });
    }
  }
}

// --- reverb ----------------------------------------------------------------
const reverb = (input, offsets, feedback, damping) => {
  const output = new Float32Array(input.length);
  for (const offset of offsets) {
    const line = new Float32Array(Math.round(SR * offset));
    let index = 0;
    let store = 0;
    for (let i = 0; i < input.length; i++) {
      const delayed = line[index];
      store = delayed * (1 - damping) + store * damping;
      line[index] = input[i] + store * feedback;
      output[i] += delayed;
      index = (index + 1) % line.length;
    }
  }
  return output;
};

const wetL = reverb(left, [0.0173, 0.0231, 0.0289], 0.7, 0.25);
const wetR = reverb(right, [0.0187, 0.0247, 0.0301], 0.7, 0.25);

// --- master + wav ----------------------------------------------------------
const outL = new Float32Array(frames);
const outR = new Float32Array(frames);
let peak = 0;
let shelfL = 0;
let shelfR = 0;
for (let i = 0; i < frames; i++) {
  const dryL = left[i] * 0.88 + wetL[i] * 0.12;
  const dryR = right[i] * 0.88 + wetR[i] * 0.12;
  shelfL = 0.93 * shelfL + 0.07 * dryL;
  shelfR = 0.93 * shelfR + 0.07 * dryR;
  const l = Math.tanh((dryL + 0.45 * (dryL - shelfL)) * 1.15);
  const r = Math.tanh((dryR + 0.45 * (dryR - shelfR)) * 1.15);
  outL[i] = l;
  outR[i] = r;
  peak = Math.max(peak, Math.abs(l), Math.abs(r));
}
const gain = peak > 0 ? 0.9 / peak : 1;

if (peak === 0) {
  console.error(
    "Error: the rendered WAV is silent. The MIDI may use instruments or percussion notes this renderer has no voice for."
  );
  process.exitCode = 1;
}

const warnings = [];
if (unsupportedPercussion.size > 0) {
  const notes = [...unsupportedPercussion].sort((a, b) => a - b).join(", ");
  warnings.push(`no voice for percussion note(s): ${notes}`);
  console.error(`warning: no voice for percussion note(s): ${notes}`);
}

const fadeStart = Math.floor((totalSeconds - 1.8) * SR);
const buffer = Buffer.alloc(44 + frames * 4);
buffer.write("RIFF", 0);
buffer.writeUInt32LE(36 + frames * 4, 4);
buffer.write("WAVE", 8);
buffer.write("fmt ", 12);
buffer.writeUInt32LE(16, 16);
buffer.writeUInt16LE(1, 20);
buffer.writeUInt16LE(2, 22);
buffer.writeUInt32LE(SR, 24);
buffer.writeUInt32LE(SR * 4, 28);
buffer.writeUInt16LE(4, 32);
buffer.writeUInt16LE(16, 34);
buffer.write("data", 36);
buffer.writeUInt32LE(frames * 4, 40);

for (let i = 0; i < frames; i++) {
  const fade = i < fadeStart ? 1 : Math.max(0, 1 - (i - fadeStart) / (frames - fadeStart));
  const l = outL[i] * gain * fade;
  const r = outR[i] * gain * fade;
  buffer.writeInt16LE(Math.round(Math.max(-1, Math.min(1, l)) * 32767), 44 + i * 4);
  buffer.writeInt16LE(Math.round(Math.max(-1, Math.min(1, r)) * 32767), 46 + i * 4);
}

await fs.writeFile(outputPath, buffer);
console.log(
  JSON.stringify({
    input: inputPath,
    output: outputPath,
    seconds: +totalSeconds.toFixed(1),
    bytes: buffer.length,
    peak: +peak.toFixed(3),
    warnings,
  })
);
