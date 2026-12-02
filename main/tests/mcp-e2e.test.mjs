import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import path from "node:path";
import test from "node:test";
import midiPkg from "@tonejs/midi";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const { Midi } = midiPkg;

const root = process.cwd();
const unique = `${process.pid}-${Date.now()}`;
const mainRelativePath = `tmp/e2e-main-${unique}.mid`;
const copyRelativePath = `tmp/e2e-copy-${unique}.mid`;
const mainAbsolutePath = path.resolve(root, mainRelativePath);
const copyAbsolutePath = path.resolve(root, copyRelativePath);
const cleanupTargets = [mainAbsolutePath, copyAbsolutePath];

const startServer = async () => {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(root, "main", "dist", "mcp", "index.js")],
    cwd: root,
    stderr: "pipe",
  });
  const stderrChunks = [];
  transport.stderr?.on("data", (chunk) => stderrChunks.push(chunk.toString()));

  const client = new Client({ name: "midi-e2e", version: "0.0.0" });
  await client.connect(transport);

  const call = async (name, args = {}) => {
    const response = await client.callTool({ name, arguments: args });
    const text = response.content?.[0]?.text ?? "";
    let data = text;
    try {
      data = JSON.parse(text);
    } catch {
      // Plain-text replies such as the "ok" acknowledgement are kept as-is.
    }
    return { isError: Boolean(response.isError), text, data };
  };

  const close = async () => {
    await client.close();
  };

  return { client, call, close, stderr: () => stderrChunks.join("") };
};

test("MCP server exposes the full tool set over stdio", async () => {
  const server = await startServer();
  try {
    const { tools } = await server.client.listTools();
    const names = tools.map((tool) => tool.name);

    assert.ok(names.length >= 36, `expected at least 36 tools, got ${names.length}`);
    for (const required of [
      "list_projects",
      "open_midi",
      "close_midi",
      "save_as",
      "commit",
      "backup",
      "restore",
      "get_timeline",
      "to_ticks",
      "to_bbt",
      "get_tracks",
      "add_track",
      "set_track_props",
      "get_events",
      "insert_events",
      "insert_notes",
      "insert_controllers",
      "quantize",
      "humanize",
      "transpose",
      "constrain_to_scale",
      "fix_overlaps",
      "legato",
      "trim_notes",
      "set_timeline",
      "validate",
      "diff",
      "export_report",
      "create_midi",
    ]) {
      assert.ok(names.includes(required), `missing tool: ${required}`);
    }

    const listed = await server.call("list_projects");
    assert.equal(listed.isError, false);
    assert.equal(listed.data[0].id, "default");

    assert.equal(server.stderr().trim(), "");
  } finally {
    await server.close();
  }
});

test("MCP server create/edit/save flow works end to end", async () => {
  const server = await startServer();
  try {
    const created = await server.call("create_midi", {
      projectId: "default",
      outputPath: mainRelativePath,
      composition: {
        ppq: 480,
        tempos: [{ ticks: 0, bpm: 120 }],
        timeSignatures: [{ ticks: 0, numerator: 4, denominator: 4 }],
        tracks: [
          {
            name: "Melody",
            channel: 0,
            instrument: 73,
            events: [
              { type: "note", noteNumber: 60, ticks: 0, durationTicks: 240, velocity: 0.9 },
              { type: "note", noteNumber: 64, ticks: 240, durationTicks: 240, velocity: 0.85 },
              { type: "note", noteNumber: 67, ticks: 480, durationTicks: 480, velocity: 0.8 },
            ],
          },
          {
            name: "Bass",
            channel: 1,
            instrument: 33,
            events: [{ type: "note", noteNumber: 36, ticks: 0, durationTicks: 960, velocity: 0.75 }],
          },
        ],
      },
    });
    assert.equal(created.isError, false);
    assert.equal(created.data.filePath, mainAbsolutePath);

    const opened = await server.call("open_midi", {
      projectId: "default",
      relativePath: mainRelativePath,
    });
    assert.equal(opened.isError, false);
    const midiId = opened.data.midiId;
    assert.ok(midiId);

    const timeline = await server.call("get_timeline", { midiId });
    assert.equal(timeline.data.ppq, 480);
    assert.equal(timeline.data.tempos[0].bpm, 120);

    const tracks = await server.call("get_tracks", { midiId });
    assert.deepEqual(
      tracks.data.map((track) => track.name),
      ["Melody", "Bass"],
    );
    assert.equal(tracks.data[0].noteCount, 3);

    assert.equal(
      (await server.call("insert_notes", {
        midiId,
        trackId: 0,
        notes: [
          { noteNumber: 62, ticks: 960, durationTicks: 240, velocity: 0.7 },
          { noteNumber: 65, ticks: 1200, durationTicks: 240, velocity: 0.7 },
        ],
      })).isError,
      false,
    );

    assert.equal(
      (await server.call("insert_events", {
        midiId,
        trackId: 0,
        cc: [{ number: 64, value: 1, ticks: 0 }],
        pitchbends: [{ value: 0.25, ticks: 240 }],
      })).isError,
      false,
    );

    for (const [tool, args] of [
      ["quantize", { midiId, trackId: 0, grid: "1/16", strength: 1 }],
      ["humanize", { midiId, trackId: 0, timingMs: 1, velocity: 0.05 }],
      ["transpose", { midiId, trackId: 0, semitones: 12 }],
      ["constrain_to_scale", { midiId, trackId: 0, key: "C", scale: "major", strategy: "nearest" }],
      ["legato", { midiId, trackId: 0, gapTicks: 0 }],
      ["fix_overlaps", { midiId, trackId: 0, mode: "trim" }],
      ["set_timeline", { midiId, changes: [{ type: "tempo", ticks: 1920, bpm: 90 }] }],
    ]) {
      const result = await server.call(tool, args);
      assert.equal(result.isError, false, `${tool} failed: ${result.text}`);
    }

    const ticks = await server.call("to_ticks", { midiId, bbt: { bar: 2, beat: 1, tick: 0 } });
    assert.equal(ticks.data.ticks, 1920);
    assert.deepEqual((await server.call("to_bbt", { midiId, ticks: 1920 })).data, {
      bar: 2,
      beat: 1,
      tick: 0,
    });

    const events = await server.call("get_events", { midiId, trackId: 0, limit: 500 });
    assert.equal(events.data.total, 7);
    assert.ok(events.data.events.some((event) => event.type === "cc"));
    assert.ok(events.data.events.some((event) => event.type === "pitchbend"));
    const notes = events.data.events.filter((event) => event.type === "note");
    assert.equal(notes.length, 5);
    const cMajor = new Set([0, 2, 4, 5, 7, 9, 11]);
    assert.ok(notes.every((note) => note.midi >= 0 && note.midi <= 127));
    assert.ok(
      notes.every((note) => cMajor.has(note.midi % 12)),
      `notes escaped C major: ${notes.map((note) => note.midi)}`,
    );

    assert.deepEqual((await server.call("validate", { midiId })).data, []);

    const backup = await server.call("backup", { midiId });
    assert.equal(backup.isError, false);
    const restored = await server.call("restore", { backupId: backup.data.backupId });
    assert.equal(restored.isError, false);
    assert.ok(restored.data.midiId);

    const saved = await server.call("save_as", { midiId, relativePath: copyRelativePath });
    assert.equal(saved.isError, false);
    assert.equal(saved.data.path, copyAbsolutePath);

    assert.equal(
      (await server.call("insert_notes", {
        midiId,
        trackId: 1,
        notes: [{ noteNumber: 48, ticks: 960, durationTicks: 240, velocity: 0.6 }],
      })).isError,
      false,
    );
    const commit = await server.call("commit", { midiId });
    assert.equal(commit.text, "ok");

    const report = await server.call("export_report", { midiId, format: "json" });
    assert.equal(report.isError, false);
    assert.deepEqual(JSON.parse(await fs.readFile(report.data.filePath, "utf8")), []);
    cleanupTargets.push(report.data.filePath);

    assert.equal((await server.call("close_midi", { midiId })).isError, false);

    // save_as re-binds the session to the copy, so later edits land there while
    // the originally created file keeps its initial content.
    const original = new Midi(await fs.readFile(mainAbsolutePath));
    assert.equal(original.header.ppq, 480);
    assert.equal(original.tracks[0].notes.length, 3);
    assert.equal(original.tracks[1].notes.length, 1);

    const edited = new Midi(await fs.readFile(copyAbsolutePath));
    assert.equal(edited.header.ppq, 480);
    assert.equal(edited.tracks[0].notes.length, 5);
    assert.equal(edited.tracks[1].notes.length, 2);
    // set_timeline upserts, so the tempo at tick 0 survives next to the new one.
    assert.equal(edited.header.tempos.length, 2);
    assert.equal(edited.header.tempos[0].ticks, 0);
    assert.equal(edited.header.tempos[1].ticks, 1920);
    assert.ok(Math.abs(edited.header.tempos[1].bpm - 90) < 0.01);

    assert.equal(server.stderr().trim(), "");
  } finally {
    await server.close();
  }
});

test("MCP server rejects paths outside the project root", async () => {
  const server = await startServer();
  try {
    const escaped = await server.call("open_midi", {
      projectId: "default",
      relativePath: "../escape.mid",
    });
    assert.equal(escaped.isError, true);
    assert.match(escaped.text, /escapes project root/);

    const missing = await server.call("get_tracks", { midiId: "midi_missing" });
    assert.equal(missing.isError, true);
    assert.match(missing.text, /midiId not found/);
  } finally {
    await server.close();
  }
});

test.after(async () => {
  for (const target of cleanupTargets) {
    await fs.rm(target, { recursive: true, force: true });
  }
});
