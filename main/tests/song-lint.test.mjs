import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import test from "node:test";
import { createMidiHandlers } from "../dist/core/midi-handlers.js";
import { MidiRepository } from "../dist/core/midi-repo.js";

const root = process.cwd();
const cli = path.join(root, "main", "tools", "check-song.mjs");
const BAR = 1920;
const note = (noteNumber, ticks, durationTicks, velocity = 0.7) => ({
  type: "note",
  noteNumber,
  ticks,
  durationTicks,
  velocity,
});

const makeSong = async (t, tracks, chart) => {
  const dir = path.resolve(root, "tmp", `song-lint-${process.pid}-${Date.now()}-${Math.random()}`);
  await fs.mkdir(dir, { recursive: true });
  t.after(() => fs.rm(dir, { recursive: true, force: true }));

  const midiPath = path.join(dir, "song.mid");
  const chartPath = path.join(dir, "chart.json");
  const handlers = createMidiHandlers(new MidiRepository());
  await handlers.createMidi({
    projectId: "default",
    outputPath: midiPath,
    composition: {
      ppq: 480,
      tempos: [{ ticks: 0, bpm: 120 }],
      tracks,
    },
  });
  await fs.writeFile(chartPath, JSON.stringify(chart));
  return { midiPath, chartPath };
};

const run = (midiPath, chartPath, extra = []) =>
  spawnSync(process.execPath, [cli, midiPath, "--chart", chartPath, ...extra], {
    cwd: root,
    encoding: "utf8",
  });

const C_MAJOR = { chords: { C: [48, 52, 55] }, bars: ["C", "C", "C", "C"] };

test("a song that follows the phrasing rules has no findings", async (t) => {
  const { midiPath, chartPath } = await makeSong(
    t,
    [{ name: "Lead", channel: 0, instrument: 81, events: [
      note(64, 0, 480),
      note(67, BAR, 480),
      note(72, BAR * 2, 480),
      note(76, BAR * 3, 480),
    ] }],
    C_MAJOR
  );

  const result = run(midiPath, chartPath, ["--json"]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).findings, []);
});

test("a held 11th over a major chord is an error", async (t) => {
  const { midiPath, chartPath } = await makeSong(
    t,
    [{ name: "Lead", channel: 0, instrument: 81, events: [
      note(72, 0, 480),
      note(65, 480, 480),
    ] }],
    C_MAJOR
  );

  const result = run(midiPath, chartPath, ["--json"]);
  assert.equal(result.status, 1);
  const findings = JSON.parse(result.stdout).findings;
  assert.ok(findings.some((f) => f.rule === "hold" && f.severity === "error"));
});

test("a melody that overlaps itself is an error", async (t) => {
  const { midiPath, chartPath } = await makeSong(
    t,
    [{ name: "Lead", channel: 0, instrument: 81, events: [
      note(72, 0, 960),
      note(76, 480, 480),
    ] }],
    C_MAJOR
  );

  const result = run(midiPath, chartPath, ["--json"]);
  assert.equal(result.status, 1);
  assert.ok(JSON.parse(result.stdout).findings.some((f) => f.rule === "monophonic"));
});

test("a 7th chord voiced without its 7th is an error", async (t) => {
  const { midiPath, chartPath } = await makeSong(
    t,
    [{ name: "Lead", channel: 0, instrument: 81, events: [note(71, 0, 480)] }],
    { chords: { Bm7: [47, 54, 59, 62] }, bars: ["Bm7"] }
  );

  const result = run(midiPath, chartPath, ["--json"]);
  assert.equal(result.status, 1);
  const voicing = JSON.parse(result.stdout).findings.filter((f) => f.rule === "voicing");
  assert.equal(voicing.length, 1);
  assert.match(voicing[0].message, /7th \(A\)/);
});

test("the text report looks like a compiler and says nothing was changed", async (t) => {
  const { midiPath, chartPath } = await makeSong(
    t,
    [{ name: "Lead", channel: 0, instrument: 81, events: [
      note(72, 0, 480),
      note(65, 480, 480),
    ] }],
    C_MAJOR
  );

  const result = run(midiPath, chartPath);
  assert.match(result.stdout, /bar \d+ beat \d+\s+error\s+hold/);
  assert.match(result.stdout, /No files were changed/);
});
