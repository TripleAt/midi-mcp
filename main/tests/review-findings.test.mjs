import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import test from "node:test";
import midiPkg from "@tonejs/midi";
import midiFile from "midi-file";
import { createMidiHandlers } from "../dist/core/midi-handlers.js";
import { MidiRepository } from "../dist/core/midi-repo.js";

const { Midi } = midiPkg;
const { parseMidi } = midiFile;
const root = process.cwd();

let counter = 0;
const tmpPath = (label) =>
  `tmp/review-${label}-${process.pid}-${Date.now()}-${counter++}.mid`;
const parse = (response) => JSON.parse(response.content[0].text);

const baseComposition = (events, tempos = [{ ticks: 0, bpm: 120 }]) => ({
  ppq: 480,
  tempos,
  timeSignatures: [{ ticks: 0, numerator: 4, denominator: 4 }],
  tracks: [{ name: "Lead", channel: 0, events }],
});

const createSession = async (t, composition, label, shared) => {
  const repo = shared?.repo ?? new MidiRepository();
  const handlers = shared?.handlers ?? createMidiHandlers(repo);
  const relativePath = tmpPath(label);
  const absolutePath = path.resolve(relativePath);
  t.after(() => fs.rm(absolutePath, { force: true }));
  await handlers.createMidi({ projectId: "default", outputPath: relativePath, composition });
  const { midiId } = parse(await handlers.openMidi({ projectId: "default", relativePath }));
  return {
    repo,
    handlers,
    midiId,
    relativePath,
    absolutePath,
    midi: () => repo.midiStore.get(midiId).midi,
  };
};

test("revert marks the session dirty so commit writes the restored content", async (t) => {
  const session = await createSession(
    t,
    baseComposition([{ type: "note", noteNumber: 60, ticks: 0, durationTicks: 240, velocity: 0.8 }]),
    "revert",
  );

  const backupId = parse(await session.handlers.backup({ midiId: session.midiId })).backupId;
  await session.handlers.transpose({ midiId: session.midiId, trackId: 0, semitones: 12 });
  assert.equal((await session.handlers.commit({ midiId: session.midiId })).content[0].text, "ok");

  await session.handlers.revert({ midiId: session.midiId });
  assert.equal(
    (await session.handlers.commit({ midiId: session.midiId })).content[0].text,
    "ok",
    "commit after revert must not noop",
  );

  const onDisk = new Midi(await fs.readFile(session.absolutePath));
  assert.equal(onDisk.tracks[0].notes[0].midi, 60);
  assert.ok(backupId);
});

test("seconds durations are converted against the tempo at the note", async (t) => {
  const session = await createSession(
    t,
    baseComposition([], [
      { ticks: 0, bpm: 120 },
      { ticks: 960, bpm: 60 },
    ]),
    "tempo",
  );

  // 0.25s..1.25s: 240..960 ticks at 120bpm, then 120 ticks at 60bpm -> 840.
  await session.handlers.insertNotes({
    midiId: session.midiId,
    trackId: 0,
    notes: [{ noteNumber: 60, time: 0.25, durationSeconds: 1 }],
  });

  const note = session.midi().tracks[0].notes[0];
  assert.equal(note.ticks, 240);
  assert.equal(note.durationTicks, 840);
});

test("CC 127 and pitch bend survive a save round trip", async (t) => {
  const session = await createSession(t, baseComposition([]), "controllers");

  await session.handlers.insertControllers({
    midiId: session.midiId,
    trackId: 0,
    events: [
      { type: "cc", number: 127, value: 1, ticks: 0 },
      { type: "pitchbend", value: 0.5, ticks: 10 },
    ],
  });
  assert.equal((await session.handlers.commit({ midiId: session.midiId })).content[0].text, "ok");

  const bytes = await fs.readFile(session.absolutePath);
  const parsed = parseMidi(new Uint8Array(bytes));
  const events = parsed.tracks.flatMap((track) => track);

  const cc = events.find((event) => event.type === "controller" && event.controllerType === 127);
  assert.ok(cc, "CC 127 must be written");
  assert.equal(cc.value, 127);

  const bend = events.find((event) => event.type === "pitchBend");
  assert.ok(bend, "pitch bend must be written");
  assert.equal(bend.value, 4096);

  const reopened = new Midi(bytes);
  const bendBack = reopened.tracks[0].pitchBends[0];
  assert.ok(Math.abs(bendBack.value - 0.5) < 0.001, `pitch bend read back as ${bendBack.value}`);
});

test("legato keeps notes that start together at the same length", async (t) => {
  const session = await createSession(
    t,
    baseComposition([
      { type: "note", noteNumber: 60, ticks: 0, durationTicks: 120, velocity: 0.8 },
      { type: "note", noteNumber: 64, ticks: 0, durationTicks: 120, velocity: 0.8 },
      { type: "note", noteNumber: 67, ticks: 0, durationTicks: 120, velocity: 0.8 },
      { type: "note", noteNumber: 72, ticks: 480, durationTicks: 120, velocity: 0.8 },
    ]),
    "legato",
  );

  await session.handlers.legato({ midiId: session.midiId, trackId: 0, gapTicks: 0 });

  const notes = session.midi().tracks[0].notes;
  for (const note of notes.filter((n) => n.ticks === 0)) {
    assert.equal(note.durationTicks, 480, `note ${note.midi} collapsed to ${note.durationTicks}`);
  }
  assert.equal(notes.find((n) => n.ticks === 480).durationTicks, 120);
});

test("notes_file goes through the same note validation as inline notes", async (t) => {
  const session = await createSession(t, baseComposition([]), "notes-file");
  const relativeNotes = `tmp/review-notes-${process.pid}-${Date.now()}.json`;
  const absoluteNotes = path.resolve(relativeNotes);
  t.after(() => fs.rm(absoluteNotes, { force: true }));

  await fs.writeFile(
    absoluteNotes,
    JSON.stringify([{ ticks: 0, durationTicks: 120, velocity: 0.8 }]),
  );
  await assert.rejects(
    session.handlers.insertNotes({
      midiId: session.midiId,
      trackId: 0,
      notes_file: relativeNotes,
    }),
    /notes_file\[0\]/,
  );

  await fs.writeFile(
    absoluteNotes,
    JSON.stringify([{ noteNumber: 60, ticks: 0, durationTicks: 120, velocity: 0.8 }]),
  );
  await session.handlers.insertNotes({
    midiId: session.midiId,
    trackId: 0,
    notes_file: relativeNotes,
  });
  assert.equal(session.midi().tracks[0].notes.length, 1);
});

test("a symlink inside the project root cannot point outside of it", async (t) => {
  const base = path.resolve(root, "tmp", `review-link-${process.pid}-${Date.now()}`);
  const outside = path.resolve(root, "tmp", `review-outside-${process.pid}-${Date.now()}`);
  await fs.mkdir(base, { recursive: true });
  await fs.mkdir(outside, { recursive: true });
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  t.after(() => fs.rm(outside, { recursive: true, force: true }));

  await fs.copyFile(path.join(root, "sample", "orchestral_jingle_10s.mid"), path.join(outside, "secret.mid"));
  try {
    await fs.symlink(outside, path.join(base, "link"), "junction");
  } catch {
    t.skip("symlink creation is not permitted on this system");
    return;
  }

  const repo = new MidiRepository();
  repo.projects.set("default", base);
  const handlers = createMidiHandlers(repo);

  await assert.rejects(
    handlers.openMidi({ projectId: "default", relativePath: "link/secret.mid" }),
    /Path escapes project root/,
  );
});

test("diff detects a pitch change even when the note count is the same", async (t) => {
  const repo = new MidiRepository();
  const handlers = createMidiHandlers(repo);
  const shared = { repo, handlers };
  const before = await createSession(
    t,
    baseComposition([{ type: "note", noteNumber: 60, ticks: 0, durationTicks: 240, velocity: 0.8 }]),
    "diff-a",
    shared,
  );
  const after = await createSession(
    t,
    baseComposition([{ type: "note", noteNumber: 62, ticks: 0, durationTicks: 240, velocity: 0.8 }]),
    "diff-b",
    shared,
  );

  const diff = parse(
    await handlers.diff({ midiIdA: before.midiId, midiIdB: after.midiId }),
  );

  assert.equal(diff.notesA, diff.notesB);
  assert.equal(diff.identical, false);
  assert.equal(diff.added, 1);
  assert.equal(diff.removed, 1);
});

const render = (midiPath, wavPath) =>
  spawnSync(process.execPath, [path.join(root, "main", "tools", "render-wav.mjs"), midiPath, wavPath], {
    cwd: root,
    encoding: "utf8",
  });

const wavPeak = async (file) => {
  const buffer = await fs.readFile(file);
  const bytes = buffer.readUInt32LE(40);
  let peak = 0;
  for (let i = 0; i < bytes / 2; i++) {
    peak = Math.max(peak, Math.abs(buffer.readInt16LE(44 + i * 2)));
  }
  return peak;
};

test("render-wav plays hand claps instead of writing silence", async (t) => {
  const dir = path.resolve(root, "tmp", `review-clap-${process.pid}-${Date.now()}`);
  await fs.mkdir(dir, { recursive: true });
  t.after(() => fs.rm(dir, { recursive: true, force: true }));

  const midiPath = path.join(dir, "clap.mid");
  const wavPath = path.join(dir, "clap.wav");
  const handlers = createMidiHandlers(new MidiRepository());
  await handlers.createMidi({
    projectId: "default",
    outputPath: midiPath,
    composition: {
      ppq: 480,
      tempos: [{ ticks: 0, bpm: 120 }],
      tracks: [
        {
          name: "Clap",
          channel: 9,
          events: [{ type: "note", noteNumber: 39, ticks: 0, durationTicks: 120, velocity: 0.9 }],
        },
      ],
    },
  });

  const result = render(midiPath, wavPath);
  assert.equal(result.status, 0, result.stderr);
  assert.ok((await wavPeak(wavPath)) > 1000, "hand clap must produce audio");
});

test("render-wav warns about percussion it cannot voice", async (t) => {
  const dir = path.resolve(root, "tmp", `review-drum-${process.pid}-${Date.now()}`);
  await fs.mkdir(dir, { recursive: true });
  t.after(() => fs.rm(dir, { recursive: true, force: true }));

  const midiPath = path.join(dir, "bongo.mid");
  const wavPath = path.join(dir, "bongo.wav");
  const handlers = createMidiHandlers(new MidiRepository());
  await handlers.createMidi({
    projectId: "default",
    outputPath: midiPath,
    composition: {
      ppq: 480,
      tempos: [{ ticks: 0, bpm: 120 }],
      tracks: [
        {
          name: "Bongo",
          channel: 9,
          events: [{ type: "note", noteNumber: 61, ticks: 0, durationTicks: 120, velocity: 0.9 }],
        },
      ],
    },
  });

  const result = render(midiPath, wavPath);
  assert.match(result.stderr, /no voice for percussion note\(s\): 61/);
  assert.match(result.stderr, /silent/);
  assert.equal(result.status, 1);
});
