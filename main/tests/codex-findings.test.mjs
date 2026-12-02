import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import path from "node:path";
import test from "node:test";
import midiPkg from "@tonejs/midi";
import midiFile from "midi-file";
import { createMidiHandlers } from "../dist/core/midi-handlers.js";
import { MidiRepository } from "../dist/core/midi-repo.js";

const { Midi } = midiPkg;
const { parseMidi, writeMidi } = midiFile;
const root = process.cwd();

let counter = 0;
const tmpPath = (label) =>
  `tmp/codex-${label}-${process.pid}-${Date.now()}-${counter++}.mid`;
const parse = (response) => JSON.parse(response.content[0].text);

const createSession = async (t, composition, label, shared) => {
  const repo = shared?.repo ?? new MidiRepository();
  const handlers = shared?.handlers ?? createMidiHandlers(repo);
  const relativePath = tmpPath(label);
  const absolutePath = path.resolve(relativePath);
  t.after(() => fs.rm(absolutePath, { force: true }));
  await handlers.createMidi({ projectId: "default", outputPath: relativePath, composition });
  const { midiId } = parse(await handlers.openMidi({ projectId: "default", relativePath }));
  return { repo, handlers, midiId, relativePath, absolutePath, midi: () => repo.midiStore.get(midiId).midi };
};

const absoluteTimes = (events) => {
  let time = 0;
  return events.map((event) => {
    time += event.deltaTime;
    return { ...event, absoluteTime: time };
  });
};

test("the conductor End of Track comes after later tempo changes", async (t) => {
  const session = await createSession(
    t,
    {
      ppq: 480,
      tempos: [
        { ticks: 0, bpm: 120 },
        { ticks: 960, bpm: 60 },
      ],
      timeSignatures: [{ ticks: 0, numerator: 4, denominator: 4 }],
      tracks: [{ name: "Lead", events: [{ type: "note", noteNumber: 60, ticks: 0, durationTicks: 240, velocity: 0.8 }] }],
    },
    "conductor",
  );

  const bytes = await fs.readFile(session.absolutePath);
  const conductor = absoluteTimes(parseMidi(new Uint8Array(bytes)).tracks[0]);

  assert.equal(conductor.at(-1).type, "endOfTrack");
  assert.equal(conductor.at(-1).absoluteTime, 960);
  const tempo = conductor.find((event) => event.type === "setTempo" && event.absoluteTime === 960);
  assert.ok(tempo, "the tempo change at tick 960 must be inside the track");
});

test("saving keeps header key signatures and text meta", async (t) => {
  // Build the source with midi-file so it has a real key-signature event
  // (@tonejs/midi's own writer drops the key field on read-back).
  const sourceBytes = writeMidi({
    header: { format: 1, numTracks: 2, ticksPerBeat: 480 },
    tracks: [
      [
        { deltaTime: 0, meta: true, type: "setTempo", microsecondsPerBeat: 500000 },
        { deltaTime: 0, meta: true, type: "keySignature", key: 1, scale: 0 },
        { deltaTime: 480, meta: true, type: "marker", text: "Verse" },
        { deltaTime: 0, meta: true, type: "endOfTrack" },
      ],
      [
        { deltaTime: 0, meta: true, type: "trackName", text: "Lead" },
        { deltaTime: 0, type: "noteOn", channel: 0, noteNumber: 60, velocity: 100 },
        { deltaTime: 240, type: "noteOff", channel: 0, noteNumber: 60, velocity: 0 },
        { deltaTime: 0, meta: true, type: "endOfTrack" },
      ],
    ],
  });

  const relativePath = tmpPath("meta");
  const absolutePath = path.resolve(relativePath);
  t.after(() => fs.rm(absolutePath, { force: true }));
  await fs.writeFile(absolutePath, Buffer.from(sourceBytes));

  const handlers = createMidiHandlers(new MidiRepository());
  const { midiId } = parse(await handlers.openMidi({ projectId: "default", relativePath }));

  const opened = new Midi(await fs.readFile(absolutePath));
  assert.equal(opened.header.keySignatures[0]?.key, "G", "fixture must parse as G major");

  await handlers.insertNotes({
    midiId,
    trackId: 0,
    notes: [{ noteNumber: 64, ticks: 240, durationTicks: 240, velocity: 0.8 }],
  });
  assert.equal((await handlers.commit({ midiId })).content[0].text, "ok");

  const saved = new Midi(await fs.readFile(absolutePath));
  assert.equal(saved.header.keySignatures.length, 1);
  assert.equal(saved.header.keySignatures[0].key, "G");
  assert.equal(saved.header.keySignatures[0].scale, "major");
  assert.ok(
    saved.header.meta.some((event) => event.type === "marker" && event.text === "Verse"),
    "marker meta must survive a save",
  );
});

test("diff keeps pitch bend differences at 14-bit resolution", async (t) => {
  const repo = new MidiRepository();
  const handlers = createMidiHandlers(repo);
  const shared = { repo, handlers };
  const a = await createSession(t, { ppq: 480, tempos: [{ ticks: 0, bpm: 120 }], tracks: [{ name: "A", events: [] }] }, "bend-a", shared);
  const b = await createSession(t, { ppq: 480, tempos: [{ ticks: 0, bpm: 120 }], tracks: [{ name: "B", events: [] }] }, "bend-b", shared);

  await handlers.insertControllers({
    midiId: a.midiId,
    trackId: 0,
    events: [{ type: "pitchbend", value: 0.5, ticks: 0 }],
  });
  await handlers.insertControllers({
    midiId: b.midiId,
    trackId: 0,
    events: [{ type: "pitchbend", value: 0.5 + 1 / 8192, ticks: 0 }],
  });

  const diff = parse(await handlers.diff({ midiIdA: a.midiId, midiIdB: b.midiId }));
  assert.equal(diff.identical, false);
  assert.equal(diff.added, 1);
  assert.equal(diff.removed, 1);
});

test("diff treats the clamped maximum bend as identical", async (t) => {
  const repo = new MidiRepository();
  const handlers = createMidiHandlers(repo);
  const shared = { repo, handlers };
  const a = await createSession(t, { ppq: 480, tempos: [{ ticks: 0, bpm: 120 }], tracks: [{ name: "A", events: [] }] }, "bend-max-a", shared);
  const b = await createSession(t, { ppq: 480, tempos: [{ ticks: 0, bpm: 120 }], tracks: [{ name: "B", events: [] }] }, "bend-max-b", shared);

  await handlers.insertControllers({
    midiId: a.midiId,
    trackId: 0,
    events: [{ type: "pitchbend", value: 1, ticks: 0 }],
  });
  await handlers.insertControllers({
    midiId: b.midiId,
    trackId: 0,
    events: [{ type: "pitchbend", value: 8191 / 8192, ticks: 0 }],
  });

  const diff = parse(await handlers.diff({ midiIdA: a.midiId, midiIdB: b.midiId }));
  assert.equal(diff.identical, true);
});
