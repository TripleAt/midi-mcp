import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import test from "node:test";
import midiPkg from "@tonejs/midi";
import { createMidiHandlers } from "../dist/core/midi-handlers.js";
import { MidiRepository } from "../dist/core/midi-repo.js";
import { auditSong } from "../tools/check/song.mjs";

const { Midi } = midiPkg;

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

const makeSong = async (t, tracks, chart, header = {}) => {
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
      ppq: header.ppq ?? 480,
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

const runWithoutChart = (midiPath, extra = []) =>
  spawnSync(process.execPath, [cli, midiPath, ...extra], { cwd: root, encoding: "utf8" });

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
  assert.ok(findings.some((f) => f.rule === "melody/hold" && f.severity === "error"));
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
  assert.ok(JSON.parse(result.stdout).findings.some((f) => f.rule === "melody/monophonic"));
});

test("a 7th chord voiced without its 7th is an error", async (t) => {
  const { midiPath, chartPath } = await makeSong(
    t,
    [{ name: "Lead", channel: 0, instrument: 81, events: [note(71, 0, 480)] }],
    { chords: { Bm7: [47, 54, 59, 62] }, bars: ["Bm7"] }
  );

  const result = run(midiPath, chartPath, ["--json"]);
  assert.equal(result.status, 1);
  const voicing = JSON.parse(result.stdout).findings.filter((f) => f.rule === "harmony/voicing");
  assert.equal(voicing.length, 1);
  assert.match(voicing[0].message, /7th \(A\)/);
});

test("an omitted fifth is still a chord tone", async (t) => {
  const { midiPath, chartPath } = await makeSong(
    t,
    [{ name: "Lead", channel: 0, instrument: 81, events: [note(72, 0, 480), note(67, 480, 480)] }],
    { chords: { C: [48, 52] }, bars: ["C", "C", "C", "C"] }
  );

  const result = run(midiPath, chartPath, ["--json"]);
  const findings = JSON.parse(result.stdout).findings;
  assert.equal(findings.filter((f) => f.rule === "melody/hold").length, 0);
});

test("the hold threshold follows the file's PPQ", async (t) => {
  const { midiPath, chartPath } = await makeSong(
    t,
    [{ name: "Lead", channel: 0, instrument: 81, events: [note(65, 0, 960)] }],
    { chords: { C: [48, 52, 55] }, bars: ["C"] },
    { ppq: 960 }
  );

  const result = run(midiPath, chartPath, ["--json"]);
  assert.ok(JSON.parse(result.stdout).findings.some((f) => f.rule === "melody/hold"));
});

test("a held note is checked against every chord it crosses", async (t) => {
  const { midiPath, chartPath } = await makeSong(
    t,
    [{ name: "Lead", channel: 0, instrument: 81, events: [note(72, BAR - 480, 960)] }],
    { chords: { C: [48, 52, 55], Bm7: [47, 54, 57, 62] }, bars: ["C", "Bm7", "C", "C"] }
  );

  const result = run(midiPath, chartPath, ["--json"]);
  const holds = JSON.parse(result.stdout).findings.filter((f) => f.rule === "melody/hold");
  assert.equal(holds.length, 1);
  assert.equal(holds[0].bar, 2);
  assert.match(holds[0].message, /Bm7/);
});

test("errors count from the full list even when findings are truncated", async (t) => {
  const { midiPath, chartPath } = await makeSong(
    t,
    [{ name: "Lead", channel: 0, instrument: 81, events: [
      note(72, 0, 480),
      note(67, BAR, 480),
      note(72, BAR * 2, 480),
      note(65, BAR * 3, 480),
    ] }],
    { chords: { C: [48, 52, 55] }, bars: ["C", "C", "C", "C"] }
  );

  const midi = new Midi(await fs.readFile(midiPath));
  const chart = JSON.parse(await fs.readFile(chartPath, "utf8"));
  const result = auditSong(midi, chart, { maxFindings: 1 });
  assert.equal(result.truncated, true);
  assert.ok(result.errors >= 1);
  assert.equal(result.findings.length, 1);
});

test("a #11 over a maj9 is an allowed tension", async (t) => {
  const { midiPath, chartPath } = await makeSong(
    t,
    [{ name: "Lead", channel: 0, instrument: 81, events: [note(72, 0, 480), note(66, 480, 480)] }],
    { chords: { Cmaj9: [48, 52, 55, 59, 62] }, bars: ["Cmaj9", "Cmaj9", "Cmaj9", "Cmaj9"] }
  );

  const result = run(midiPath, chartPath, ["--json"]);
  const findings = JSON.parse(result.stdout).findings;
  assert.equal(findings.filter((f) => f.rule === "melody/hold").length, 0);
});

test("a repeated note does not answer a leap", async (t) => {
  const { midiPath, chartPath } = await makeSong(
    t,
    [{ name: "Lead", channel: 0, instrument: 81, events: [
      note(60, 0, 240),
      note(69, 240, 240),
      note(69, 480, 240),
    ] }],
    C_MAJOR
  );

  const result = run(midiPath, chartPath, ["--json"]);
  assert.ok(JSON.parse(result.stdout).findings.some((f) => f.rule === "melody/leap"));
});

test("the climax window follows the phrase length, not two bars", async (t) => {
  const { midiPath, chartPath } = await makeSong(
    t,
    [{ name: "Lead", channel: 0, instrument: 81, events: [
      note(72, 0, 240),
      note(72, BAR, 240),
      note(72, BAR * 2, 240),
      note(72, BAR * 3, 240),
      note(72, BAR * 4, 240),
      note(76, BAR * 5 + 960, 240),
      note(72, BAR * 6, 240),
      note(72, BAR * 7, 240),
    ] }],
    { chords: { C: [48, 52, 55] }, bars: Array(8).fill("C") }
  );

  const result = run(midiPath, chartPath, ["--json", "--phrase-bars", "8"]);
  const findings = JSON.parse(result.stdout).findings;
  assert.equal(findings.filter((f) => f.rule === "melody/climax").length, 0);
});

test("an eight-bar climax window includes its exact boundary despite a trailing rest", async (t) => {
  const boundary = BAR * 8 * 2 / 3;
  for (const offset of [-1, 0]) {
    const { midiPath, chartPath } = await makeSong(t, [
      { name: "Lead", channel: 0, instrument: 81, events: [
        note(72, 0, 240),
        note(76, boundary + offset, 240),
        note(72, BAR * 7, 240),
      ] },
    ], { ...C_MAJOR, bars: Array(8).fill("C") });

    const result = run(midiPath, chartPath, ["--json", "--phrase-bars", "8"]);
    assert.equal(result.status, 0, result.stderr);
    const peaks = JSON.parse(result.stdout).findings.filter((f) => f.rule === "melody/climax");
    assert.deepEqual(peaks.map(({ bar, beat }) => [bar, beat]), offset < 0 ? [[6, 2]] : []);
  }
});

test("an eight-bar chart keeps all eight bars when the final bar is empty", async (t) => {
  const chart = { ...C_MAJOR, bars: Array(8).fill("C") };
  for (const lastTick of [BAR * 7 - 240, BAR * 7]) {
    const { midiPath, chartPath } = await makeSong(t, [
      { name: "Lead", channel: 0, instrument: 81, events: [
        note(72, 0, 240),
        note(76, 9600, 240),
        note(72, lastTick, 240),
      ] },
    ], chart);

    const result = run(midiPath, chartPath, ["--json", "--phrase-bars", "8"]);
    assert.equal(result.status, 0, result.stderr);
    const peaks = JSON.parse(result.stdout).findings.filter((f) => f.rule === "melody/climax");
    assert.deepEqual(peaks.map(({ bar, beat }) => [bar, beat]), [[6, 1]]);
  }
});

test("without a chart the song ends at the last note-off, not the bar", async (t) => {
  const { midiPath } = await makeSong(t, [
    { name: "Lead", channel: 0, instrument: 81, events: [note(72, 0, 1000), note(76, 1000, 440)] },
  ], C_MAJOR);

  const result = runWithoutChart(midiPath, ["--json"]);
  assert.equal(result.status, 0, result.stderr);
  const findings = JSON.parse(result.stdout).findings;
  assert.equal(findings.filter((f) => f.rule === "melody/climax").length, 0);
  assert.deepEqual(findings.map((f) => f.rule), ["melody/rest"]);
});

test("a note outside the chart does not change the in-chart melody findings", async (t) => {
  const chart = { ...C_MAJOR, bars: Array(4).fill("C") };
  const lead = {
    name: "Lead",
    channel: 0,
    instrument: 81,
    events: [note(72, 0, 6000), note(76, 6000, 1680)],
  };
  const melodyKey = (findings) =>
    findings.filter((f) => f.rule.startsWith("melody/")).map(({ rule, bar, beat }) => [rule, bar, beat]);

  const withoutDrum = await makeSong(t, [lead], chart);
  const before = JSON.parse(
    run(withoutDrum.midiPath, withoutDrum.chartPath, ["--json", "--phrase-bars", "8"]).stdout
  ).findings;

  const withDrum = await makeSong(
    t,
    [lead, { name: "Drums", channel: 9, instrument: 0, events: [note(36, 9000, 480)] }],
    chart
  );
  const after = JSON.parse(
    run(withDrum.midiPath, withDrum.chartPath, ["--json", "--phrase-bars", "8"]).stdout
  ).findings;

  assert.deepEqual(melodyKey(after), melodyKey(before));
  assert.ok(!before.some((f) => f.rule === "chart/length"));
  assert.ok(after.some((f) => f.rule === "chart/length" && f.bar === 5));
});

test("a MIDI that runs past the chart keeps the correct positions", async (t) => {
  const events = [note(72, 0, 240), note(77, 7680, 960), note(79, 7920, 480)];
  const tracks = [{ name: "Lead", channel: 0, instrument: 81, events }];

  const chart4 = await makeSong(t, tracks, { ...C_MAJOR, bars: Array(4).fill("C") });
  const four = JSON.parse(run(chart4.midiPath, chart4.chartPath, ["--json"]).stdout).findings;
  const mono4 = four.find((f) => f.rule === "melody/monophonic");
  assert.deepEqual([mono4.bar, mono4.beat], [5, 1]);
  assert.ok(four.some((f) => f.rule === "chart/length" && f.bar === 5));
  assert.ok(four.some((f) => f.rule === "melody/climax" && f.bar === 5));

  const chart5 = await makeSong(t, tracks, { ...C_MAJOR, bars: Array(5).fill("C") });
  const five = JSON.parse(run(chart5.midiPath, chart5.chartPath, ["--json"]).stdout).findings;
  assert.ok(five.some((f) => f.rule === "melody/hold" && f.bar === 5 && f.beat === 1));
  assert.ok(five.some((f) => f.rule === "melody/monophonic" && f.bar === 5 && f.beat === 1));
  assert.ok(!five.some((f) => f.rule === "chart/length"));
});

test("runs without a chart and skips only the harmony rules", async (t) => {
  const { midiPath } = await makeSong(t, [
    { name: "Lead", channel: 0, instrument: 81, events: [note(72, 0, 480), note(65, 480, 480)] },
  ], C_MAJOR);

  const result = runWithoutChart(midiPath);
  assert.notEqual(result.status, 2, result.stderr);
  assert.doesNotMatch(result.stderr, /--chart is required/);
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
  assert.match(result.stdout, /bar \d+ beat \d+\s+error\s+melody\/hold/);
  assert.match(result.stdout, /No files were changed/);
});
