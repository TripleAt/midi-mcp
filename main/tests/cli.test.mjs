import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import test from "node:test";
import midiPkg from "@tonejs/midi";
import { createMidiHandlers } from "../dist/core/midi-handlers.js";
import { MidiRepository } from "../dist/core/midi-repo.js";

const { Midi } = midiPkg;
const root = process.cwd();
const cli = path.join(root, "main", "dist", "cli", "index.js");

const run = (args, cwd = root) =>
  spawnSync(process.execPath, [cli, ...args], { cwd, encoding: "utf8" });

const composition = {
  ppq: 480,
  tempos: [{ ticks: 0, bpm: 120 }],
  timeSignatures: [{ ticks: 0, numerator: 6, denominator: 8 }],
  tracks: [
    {
      name: "Cli",
      channel: 0,
      instrument: 73,
      events: [
        { type: "note", noteNumber: 62, ticks: 0, durationTicks: 240, velocity: 0.8 },
        { type: "note", noteNumber: 66, ticks: 240, durationTicks: 240, velocity: 0.7 },
      ],
    },
  ],
};

const makeProject = async (t, label) => {
  const dir = path.resolve(root, "tmp", `cli-${label}-${process.pid}-${Date.now()}`);
  await fs.mkdir(dir, { recursive: true });
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(path.join(dir, "composition.json"), JSON.stringify(composition, null, 2));
  return dir;
};

test("cli create writes a MIDI file from a composition", async (t) => {
  const dir = await makeProject(t, "create");

  const result = run(["create", "--composition", "composition.json", "--output", "out.mid"], dir);
  assert.equal(result.status, 0, result.stderr);

  const written = JSON.parse(result.stdout.trim());
  assert.equal(written.filePath, path.join(dir, "out.mid"));

  const midi = new Midi(await fs.readFile(path.join(dir, "out.mid")));
  assert.equal(midi.header.ppq, 480);
  assert.equal(midi.tracks[0].notes.length, 2);
  assert.deepEqual(
    midi.tracks[0].notes.map((note) => note.midi),
    [62, 66],
  );
});

test("cli create matches the shared handler byte for byte", async (t) => {
  const dir = await makeProject(t, "parity");
  const cliResult = run(["create", "--composition", "composition.json", "--output", "cli.mid"], dir);
  assert.equal(cliResult.status, 0, cliResult.stderr);

  const handlers = createMidiHandlers(new MidiRepository());
  const handlerOutput = path.join(dir, "handler.mid");
  await handlers.createMidi({
    projectId: "default",
    composition_file: path.join(dir, "composition.json"),
    outputPath: handlerOutput,
  });

  const cliBytes = await fs.readFile(path.join(dir, "cli.mid"));
  const handlerBytes = await fs.readFile(handlerOutput);
  assert.ok(cliBytes.equals(handlerBytes), "CLI and MCP handler must produce identical MIDI bytes");
});

test("cli inspect reports timeline and tracks", async (t) => {
  const dir = await makeProject(t, "inspect");
  assert.equal(
    run(["create", "--composition", "composition.json", "--output", "out.mid"], dir).status,
    0,
  );

  const result = run(["inspect", "out.mid"], dir);
  assert.equal(result.status, 0, result.stderr);

  const info = JSON.parse(result.stdout);
  assert.equal(info.ppq, 480);
  assert.equal(info.tempos[0].bpm, 120);
  assert.deepEqual(info.timeSignatures[0].timeSignature, [6, 8]);
  assert.equal(info.tracks.length, 1);
  assert.equal(info.tracks[0].name, "Cli");
  assert.equal(info.tracks[0].noteCount, 2);
});

test("cli validate exits 0 for a clean file and 1 for problems", async (t) => {
  const dir = await makeProject(t, "validate");
  assert.equal(
    run(["create", "--composition", "composition.json", "--output", "out.mid"], dir).status,
    0,
  );

  const clean = run(["validate", "out.mid"], dir);
  assert.equal(clean.status, 0, clean.stderr);
  assert.deepEqual(JSON.parse(clean.stdout), []);

  const missing = run(["validate", "missing.mid"], dir);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /ENOENT|no such file/i);
});

test("cli rejects unknown commands and missing options", async () => {
  const unknown = run(["dance"]);
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /unknown command: dance/);

  const missing = run(["create", "--output", "x.mid"]);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /--composition is required/);

  const help = run(["--help"]);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /midi-cli create/);
});
