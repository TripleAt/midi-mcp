import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import test from "node:test";
import { createMidiHandlers } from "../dist/core/midi-handlers.js";
import { MidiRepository } from "../dist/core/midi-repo.js";

const root = process.cwd();
const renderer = path.join(root, "main", "tools", "render-wav.mjs");

const readWav = async (file) => {
  const buffer = await fs.readFile(file);
  return {
    riff: buffer.toString("ascii", 0, 4),
    wave: buffer.toString("ascii", 8, 12),
    channels: buffer.readUInt16LE(22),
    sampleRate: buffer.readUInt32LE(24),
    bits: buffer.readUInt16LE(34),
    dataBytes: buffer.readUInt32LE(40),
    buffer,
  };
};

test("render-wav writes a stereo 16-bit WAV from a MIDI file", async (t) => {
  const dir = path.resolve(root, "tmp", `render-${process.pid}-${Date.now()}`);
  await fs.mkdir(dir, { recursive: true });
  t.after(() => fs.rm(dir, { recursive: true, force: true }));

  const midiPath = path.join(dir, "in.mid");
  const wavPath = path.join(dir, "out.wav");

  const handlers = createMidiHandlers(new MidiRepository());
  await handlers.createMidi({
    projectId: "default",
    outputPath: midiPath,
    composition: {
      ppq: 480,
      tempos: [{ ticks: 0, bpm: 120 }],
      tracks: [
        {
          name: "Render",
          channel: 0,
          instrument: 73,
          events: [
            { type: "note", noteNumber: 72, ticks: 0, durationTicks: 480, velocity: 0.8 },
            { type: "note", noteNumber: 76, ticks: 480, durationTicks: 480, velocity: 0.7 },
          ],
        },
      ],
    },
  });

  const result = spawnSync(process.execPath, [renderer, midiPath, wavPath], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);

  const wav = await readWav(wavPath);
  assert.equal(wav.riff, "RIFF");
  assert.equal(wav.wave, "WAVE");
  assert.equal(wav.channels, 2);
  assert.equal(wav.sampleRate, 44100);
  assert.equal(wav.bits, 16);

  const seconds = wav.dataBytes / 4 / wav.sampleRate;
  assert.ok(seconds > 2, `expected a tail longer than 2s, got ${seconds}`);
  assert.ok(seconds < 5, `expected a short render, got ${seconds}`);

  let peak = 0;
  for (let i = 0; i < wav.dataBytes / 2; i++) {
    peak = Math.max(peak, Math.abs(wav.buffer.readInt16LE(44 + i * 2)));
  }
  assert.ok(peak > 1000, "rendered audio must not be silent");
});

test("render-wav rejects a missing input file", async () => {
  const result = spawnSync(process.execPath, [renderer], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Usage: node main\/tools\/render-wav\.mjs/);
});
