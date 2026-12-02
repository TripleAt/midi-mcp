import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import path from "node:path";
import test from "node:test";
import midiPkg from "@tonejs/midi";
import { createMidiHandlers } from "../dist/core/midi-handlers.js";
import { MidiRepository } from "../dist/core/midi-repo.js";

const { Midi } = midiPkg;

let counter = 0;
const tmpPath = (label) =>
  `tmp/behavior-${label}-${process.pid}-${Date.now()}-${counter++}.mid`;

const parse = (response) => JSON.parse(response.content[0].text);

const createSession = async (t, composition, label = "session") => {
  const repo = new MidiRepository();
  const handlers = createMidiHandlers(repo);
  const relativePath = tmpPath(label);
  const absolutePath = path.resolve(relativePath);
  t.after(() => fs.rm(absolutePath, { force: true }));

  await handlers.createMidi({ projectId: "default", outputPath: relativePath, composition });
  const { midiId } = parse(
    await handlers.openMidi({ projectId: "default", relativePath }),
  );
  return { repo, handlers, midiId, relativePath, absolutePath, midi: () => repo.midiStore.get(midiId).midi };
};

const baseComposition = (events) => ({
  ppq: 480,
  tempos: [{ ticks: 0, bpm: 120 }],
  timeSignatures: [{ ticks: 0, numerator: 4, denominator: 4 }],
  tracks: [{ name: "Lead", events }],
});

test("set_timeline updates the requested ticks and keeps the rest", async (t) => {
  const session = await createSession(
    t,
    baseComposition([{ type: "note", noteNumber: 60, ticks: 0, durationTicks: 240 }]),
    "timeline",
  );

  await session.handlers.setTimeline({
    midiId: session.midiId,
    changes: [
      { type: "tempo", ticks: 1920, bpm: 90 },
      { type: "time_signature", ticks: 1920, numerator: 3, denominator: 4 },
    ],
  });

  let header = session.midi().header;
  assert.deepEqual(
    header.tempos.map((tempo) => [tempo.ticks, tempo.bpm]),
    [[0, 120], [1920, 90]],
    "the tempo at tick 0 must survive a later tempo change",
  );
  assert.deepEqual(
    header.timeSignatures.map((ts) => [ts.ticks, ...ts.timeSignature]),
    [[0, 4, 4], [1920, 3, 4]],
  );

  await session.handlers.setTimeline({
    midiId: session.midiId,
    changes: [{ type: "tempo", ticks: 1920, bpm: 100 }],
  });

  header = session.midi().header;
  assert.deepEqual(
    header.tempos.map((tempo) => [tempo.ticks, tempo.bpm]),
    [[0, 120], [1920, 100]],
    "a change at an existing tick replaces it instead of duplicating it",
  );
});

test("fix_overlaps remove drops chained overlaps instead of leaving some behind", async (t) => {
  const session = await createSession(t, baseComposition([]), "overlaps-remove");

  await session.handlers.insertNotes({
    midiId: session.midiId,
    trackId: 0,
    notes: [
      { noteNumber: 60, ticks: 0, durationTicks: 100, velocity: 0.8 },
      { noteNumber: 60, ticks: 50, durationTicks: 10, velocity: 0.8 },
      { noteNumber: 60, ticks: 70, durationTicks: 10, velocity: 0.8 },
    ],
  });

  await session.handlers.fixOverlaps({ midiId: session.midiId, trackId: 0, mode: "remove" });

  const notes = session.midi().tracks[0].notes;
  assert.equal(notes.length, 1, "only the earliest note may survive");
  assert.equal(notes[0].ticks, 0);
});

test("fix_overlaps trim leaves no overlaps", async (t) => {
  const session = await createSession(t, baseComposition([]), "overlaps-trim");

  await session.handlers.insertNotes({
    midiId: session.midiId,
    trackId: 0,
    notes: [
      { noteNumber: 62, ticks: 0, durationTicks: 100, velocity: 0.8 },
      { noteNumber: 62, ticks: 50, durationTicks: 150, velocity: 0.8 },
      { noteNumber: 62, ticks: 200, durationTicks: 100, velocity: 0.8 },
    ],
  });

  await session.handlers.fixOverlaps({ midiId: session.midiId, trackId: 0, mode: "trim" });

  const notes = session.midi().tracks[0].notes.sort((a, b) => a.ticks - b.ticks);
  assert.equal(notes.length, 3);
  for (let i = 0; i < notes.length - 1; i++) {
    assert.ok(
      notes[i].ticks + notes[i].durationTicks <= notes[i + 1].ticks,
      `notes ${i} and ${i + 1} still overlap`,
    );
  }
});

test("insert_notes treats an integer duration as ticks", async (t) => {
  const session = await createSession(t, baseComposition([]), "duration-ticks");

  await session.handlers.insertNotes({
    midiId: session.midiId,
    trackId: 0,
    notes: [
      { noteNumber: 64, ticks: 0, duration: 4 },
      { noteNumber: 65, time: 0, durationSeconds: 0.5 },
    ],
  });

  const notes = session.midi().tracks[0].notes;
  const fourTicks = notes.find((note) => note.midi === 64);
  const halfSecond = notes.find((note) => note.midi === 65);

  assert.equal(fourTicks.durationTicks, 4, "duration: 4 is four ticks, not four seconds");
  assert.equal(halfSecond.durationTicks, 480, "durationSeconds stays second-based");
});

test("close_midi reports an unknown midiId instead of silently succeeding", async (t) => {
  const repo = new MidiRepository();
  const handlers = createMidiHandlers(repo);

  await assert.rejects(handlers.closeMidi({ midiId: "midi_missing" }), /midiId not found/);
});

test("constrain_to_scale keeps notes inside 0..127 and in the scale", async (t) => {
  const session = await createSession(
    t,
    baseComposition([
      { type: "note", noteNumber: 0, ticks: 0, durationTicks: 120, velocity: 0.8 },
      { type: "note", noteNumber: 5, ticks: 120, durationTicks: 120, velocity: 0.8 },
    ]),
    "scale-bounds",
  );

  await session.handlers.constrainToScale({
    midiId: session.midiId,
    trackId: 0,
    key: "D",
    scale: "major",
    strategy: "nearest",
  });

  // D major = {1, 2, 4, 6, 7, 9, 11}
  const allowed = new Set([1, 2, 4, 6, 7, 9, 11]);
  for (const note of session.midi().tracks[0].notes) {
    assert.ok(note.midi >= 0 && note.midi <= 127, `midi out of range: ${note.midi}`);
    assert.ok(allowed.has(note.midi % 12), `midi not in D major: ${note.midi}`);
  }
});

test("create_midi writes an empty composition into a nested directory", async (t) => {
  const dir = `tmp/behavior-nested-${process.pid}-${Date.now()}`;
  const relativePath = `${dir}/empty.mid`;
  const handlers = createMidiHandlers(new MidiRepository());
  t.after(() => fs.rm(path.resolve(dir), { recursive: true, force: true }));

  const result = parse(
    await handlers.createMidi({
      projectId: "default",
      outputPath: relativePath,
      composition: { ppq: 500 },
    }),
  );

  assert.equal(result.filePath, path.resolve(relativePath));
  const written = await fs.readFile(result.filePath);
  assert.ok(written.length > 0);
});

test("create_midi validates composition_file content like an inline composition", async (t) => {
  const handlers = createMidiHandlers(new MidiRepository());
  const inputRelativePath = `tmp/behavior-invalid-${process.pid}-${Date.now()}.json`;
  const inputAbsolutePath = path.resolve(inputRelativePath);
  const outputRelativePath = `tmp/behavior-invalid-out-${process.pid}-${Date.now()}.mid`;
  t.after(() => fs.rm(inputAbsolutePath, { force: true }));
  t.after(() => fs.rm(path.resolve(outputRelativePath), { force: true }));

  const invalidCompositions = [
    { ppq: 480, tempos: [{ ticks: 0, bpm: 0 }] },
    { ppq: 480, tracks: [{ events: [{ type: "note", noteNumber: 60, durationTicks: 240 }] }] },
  ];

  for (const composition of invalidCompositions) {
    await fs.writeFile(inputAbsolutePath, JSON.stringify(composition));
    await assert.rejects(
      handlers.createMidi({
        projectId: "default",
        composition_file: inputRelativePath,
        outputPath: outputRelativePath,
      }),
    );
  }
});

test("create_midi converts time-based note events from composition_file", async (t) => {
  const handlers = createMidiHandlers(new MidiRepository());
  const inputRelativePath = `tmp/behavior-time-${process.pid}-${Date.now()}.json`;
  const inputAbsolutePath = path.resolve(inputRelativePath);
  const outputRelativePath = `tmp/behavior-time-out-${process.pid}-${Date.now()}.mid`;
  const outputAbsolutePath = path.resolve(outputRelativePath);
  t.after(() => fs.rm(inputAbsolutePath, { force: true }));
  t.after(() => fs.rm(outputAbsolutePath, { force: true }));

  await fs.writeFile(
    inputAbsolutePath,
    JSON.stringify({
      ppq: 480,
      tempos: [{ ticks: 0, bpm: 120 }],
      tracks: [
        {
          name: "Time based",
          events: [{ type: "note", noteNumber: 60, time: 0, durationSeconds: 0.5 }],
        },
      ],
    }),
  );

  await handlers.createMidi({
    projectId: "default",
    composition_file: inputRelativePath,
    outputPath: outputRelativePath,
  });

  const written = new Midi(await fs.readFile(outputAbsolutePath));
  const note = written.tracks[0].notes[0];
  assert.equal(note.midi, 60);
  assert.ok(
    Math.abs(note.durationTicks - 480) <= 1,
    `expected ~480 ticks for 0.5s at 120bpm, got ${note.durationTicks}`,
  );
});
