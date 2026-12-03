import assert from "node:assert/strict";
import test from "node:test";
import { createVoices } from "../tools/render/voices.mjs";

const SR = 44100;

const render = (voiceName, freq, duration = 1) => {
  const frames = SR * 3;
  const samples = new Float32Array(frames);
  const voices = createVoices({
    SR,
    frames,
    write: (index, value) => {
      if (index >= 0 && index < frames) samples[index] += value;
    },
  });
  voices[voiceName](freq, 0, duration, 1, 0);
  return samples;
};

// Goertzel: amplitude at one frequency over a Hann-windowed block.
const amplitudeAt = (samples, startSeconds, freq) => {
  const n = 8192;
  const start = Math.floor(startSeconds * SR);
  let re = 0;
  let im = 0;
  for (let i = 0; i < n; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    const sample = samples[start + i] * w;
    const c = (-2 * Math.PI * freq * i) / SR;
    re += sample * Math.cos(c);
    im += sample * Math.sin(c);
  }
  return (2 * Math.sqrt(re * re + im * im)) / n;
};

test("the bell is a music-box tone, not a xylophone", () => {
  const samples = render("bell", 440);
  const fundamental = amplitudeAt(samples, 0.05, 440);

  // Harmonic octave gives the music-box body.
  const octave = amplitudeAt(samples, 0.05, 880);
  assert.ok(octave > fundamental * 0.1, `octave ${octave} vs ${fundamental}`);

  // The glockenspiel's inharmonic 2.76x must be absent at any point. Compare
  // against the fundamental at the same instant: it decays, so a fixed baseline
  // would let a partial through late in the note.
  for (const time of [0.05, 0.2, 0.5]) {
    const fundamentalAtTime = amplitudeAt(samples, time, 440);
    const partial = amplitudeAt(samples, time, 440 * 2.76);
    assert.ok(
      partial < fundamentalAtTime * 0.01,
      `2.76x at ${time}s is ${partial}, expected far below ${fundamentalAtTime}`
    );
  }
});
