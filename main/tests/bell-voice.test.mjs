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

test("glock partials fade so they stop sounding like a wrong pitch", () => {
  const samples = render("bell", 440);
  const fundamental = amplitudeAt(samples, 0.5, 440);
  const partial = amplitudeAt(samples, 0.5, 440 * 2.76);

  assert.ok(fundamental > 0, "the bell should still sound at 0.5s");
  // At 0.5s the inharmonic partial must be inaudible next to the fundamental.
  assert.ok(
    partial < fundamental * 0.01,
    `partial ${partial.toFixed(5)} should be far below fundamental ${fundamental.toFixed(5)}`
  );

  // The strike still has the metallic colour when the note begins.
  const strike = amplitudeAt(samples, 0.01, 440 * 2.76);
  assert.ok(strike > amplitudeAt(samples, 0.5, 440 * 2.76));
});
