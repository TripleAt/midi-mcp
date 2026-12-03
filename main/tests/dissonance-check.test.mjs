import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import test from "node:test";
import { createMidiHandlers } from "../dist/core/midi-handlers.js";
import { MidiRepository } from "../dist/core/midi-repo.js";

const root = process.cwd();
const checker = path.join(root, "main", "tools", "check-dissonance.mjs");

const makeMidi = async (t, tracks, header = {}) => {
  const dir = path.resolve(root, "tmp", `dissonance-${process.pid}-${Date.now()}-${Math.random()}`);
  await fs.mkdir(dir, { recursive: true });
  t.after(() => fs.rm(dir, { recursive: true, force: true }));

  const midiPath = path.join(dir, "in.mid");
  const handlers = createMidiHandlers(new MidiRepository());
  await handlers.createMidi({
    projectId: "default",
    outputPath: midiPath,
    composition: {
      ppq: header.ppq ?? 480,
      tempos: [{ ticks: 0, bpm: 120 }],
      timeSignatures: header.timeSignatures,
      tracks,
    },
  });
  return midiPath;
};

const run = (args) =>
  spawnSync(process.execPath, [checker, ...args], { cwd: root, encoding: "utf8" });

const note = (noteNumber, ticks, durationTicks) => ({
  type: "note",
  noteNumber,
  ticks,
  durationTicks,
  velocity: 0.7,
});

test("flags a held semitone clash between two tracks", async (t) => {
  const midiPath = await makeMidi(t, [
    {
      name: "Chords",
      channel: 0,
      instrument: 0,
      events: [note(62, 0, 1920), note(66, 0, 1920)],
    },
    { name: "Lead", channel: 1, instrument: 73, events: [note(63, 0, 960)] },
  ]);

  const result = run([midiPath, "--strict"]);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stdout, /clash/);
  assert.match(result.stdout, /Lead D#4/);
  assert.match(result.stdout, /1 finding/);
});

test("reports nothing for consonances", async (t) => {
  const midiPath = await makeMidi(t, [
    { name: "Chords", channel: 0, instrument: 0, events: [note(62, 0, 1920), note(66, 0, 1920)] },
    { name: "Lead", channel: 1, instrument: 73, events: [note(69, 0, 1920)] },
  ]);

  const result = run([midiPath]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /0 finding/);
});

test("flags crowded intervals below C4", async (t) => {
  const midiPath = await makeMidi(t, [
    {
      name: "Chords",
      channel: 0,
      instrument: 0,
      events: [note(48, 0, 1920), note(50, 0, 1920), note(55, 0, 1920)],
    },
  ]);

  const result = run([midiPath, "--strict"]);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stdout, /low/);
  assert.match(result.stdout, /Chords C3 \+ Chords D3/);
  // C3 + G3 is a perfect fifth, which is fine in the low register.
  assert.doesNotMatch(result.stdout, /C3 \+ Chords G3/);
});

test("short overlaps are passing tones, not clashes", async (t) => {
  const midiPath = await makeMidi(t, [
    { name: "Chords", channel: 0, instrument: 0, events: [note(62, 0, 1920)] },
    { name: "Lead", channel: 1, instrument: 73, events: [note(63, 480, 240)] },
  ]);

  assert.equal(run([midiPath, "--strict"]).status, 1);

  const raised = run([midiPath, "--min-ticks", "480", "--strict"]);
  assert.equal(raised.status, 0, raised.stderr);
  assert.match(raised.stdout, /0 finding/);
});

test("flags a minor 9th between upper voices but not a 7th chord colour", async (t) => {
  const upper = await makeMidi(t, [
    { name: "Chords", channel: 0, instrument: 0, events: [note(62, 0, 1920)] },
    { name: "Lead", channel: 1, instrument: 73, events: [note(75, 0, 960)] },
  ]);
  const upperRun = run([upper, "--strict"]);
  assert.equal(upperRun.status, 1, upperRun.stderr);
  assert.match(upperRun.stdout, /clash/);

  // G#2 under A3 is the 7th of a maj7 chord in the bass, not a clash.
  const bass = await makeMidi(t, [
    { name: "Chords", channel: 0, instrument: 0, events: [note(57, 0, 1920)] },
    { name: "Bass", channel: 2, instrument: 33, events: [note(44, 0, 1920)] },
  ]);
  const bassRun = run([bass, "--strict"]);
  assert.equal(bassRun.status, 0, bassRun.stdout);
});

test("the default threshold is an eighth note at the file's PPQ", async (t) => {
  const sixth = await makeMidi(
    t,
    [
      { name: "Chords", channel: 0, instrument: 0, events: [note(62, 0, 1920)] },
      { name: "Lead", channel: 1, instrument: 73, events: [note(63, 0, 240)] },
    ],
    { ppq: 960 }
  );
  assert.equal(run([sixth, "--strict"]).status, 0);

  const eighth = await makeMidi(
    t,
    [
      { name: "Chords", channel: 0, instrument: 0, events: [note(62, 0, 1920)] },
      { name: "Lead", channel: 1, instrument: 73, events: [note(63, 0, 480)] },
    ],
    { ppq: 960 }
  );
  assert.equal(run([eighth, "--strict"]).status, 1);
});

test("locates findings after a time-signature change", async (t) => {
  const midiPath = await makeMidi(
    t,
    [
      { name: "Chords", channel: 0, instrument: 0, events: [note(62, 3360, 480)] },
      { name: "Lead", channel: 1, instrument: 73, events: [note(63, 3360, 480)] },
    ],
    {
      timeSignatures: [
        { ticks: 0, numerator: 4, denominator: 4 },
        { ticks: 1920, numerator: 3, denominator: 4 },
      ],
    }
  );

  const result = run([midiPath, "--json", "--strict"]);
  assert.equal(result.status, 1, result.stderr);
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.findings[0].bar, 3);
  assert.equal(payload.findings[0].beat, 1);
  assert.equal(payload.findings[0].start, 3360);
});

test("says when the finding limit cut the scan short", async (t) => {
  const midiPath = await makeMidi(t, [
    { name: "Chords", channel: 0, instrument: 0, events: [note(62, 0, 1920), note(64, 1920, 1920)] },
    {
      name: "Lead",
      channel: 1,
      instrument: 73,
      events: [note(63, 0, 960), note(65, 1920, 960)],
    },
  ]);

  const result = run([midiPath, "--max-findings", "1", "--json"]);
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.count, 1);
  assert.equal(payload.truncated, true);

  const text = run([midiPath, "--max-findings", "1"]);
  assert.match(text.stdout, /limit reached/);
});

test("the finding limit keeps the earliest clashes", async (t) => {
  const midiPath = await makeMidi(t, [
    {
      name: "Chords",
      channel: 0,
      instrument: 0,
      events: [note(60, 0, 10000), note(70, 480, 480), note(61, 4800, 480)],
    },
    { name: "Lead", channel: 1, instrument: 73, events: [note(71, 480, 480), note(62, 4800, 480)] },
  ]);

  const result = run([midiPath, "--max-findings", "1", "--json"]);
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.count, 1);
  assert.equal(payload.truncated, true);
  assert.equal(payload.findings[0].start, 480);
});

test("a monophonic track flags consonant self-overlaps too", async (t) => {
  const midiPath = await makeMidi(t, [
    { name: "Lead", channel: 0, instrument: 81, events: [note(72, 0, 480), note(76, 240, 480)] },
  ]);

  // C + E is consonant, so the interval rules alone report nothing.
  assert.equal(run([midiPath, "--strict"]).status, 0);

  const flagged = run([midiPath, "--monophonic", "Lead", "--strict"]);
  assert.equal(flagged.status, 1, flagged.stderr);
  assert.match(flagged.stdout, /overlap/);
  assert.match(flagged.stdout, /Lead C5 \+ Lead E5/);
});

test("emits JSON for scripts", async (t) => {
  const midiPath = await makeMidi(t, [
    { name: "Chords", channel: 0, instrument: 0, events: [note(62, 0, 1920)] },
    { name: "Lead", channel: 1, instrument: 73, events: [note(63, 0, 960)] },
  ]);

  const result = run([midiPath, "--json", "--strict"]);
  assert.equal(result.status, 1);
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.count, 1);
  assert.deepEqual(payload.findings[0].notes, [62, 63]);
  assert.equal(payload.findings[0].kind, "clash");
});
