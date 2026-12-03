#!/usr/bin/env node
// Reports sustained semitone clashes and low-register crowding in a MIDI file.
// Findings are advisory; --strict turns them into a non-zero exit for a gate.
import { promises as fs } from "node:fs";
import path from "node:path";
import midiPkg from "@tonejs/midi";
import { analyze, formatFindings } from "./check/dissonance.mjs";

const { Midi } = midiPkg;

const USAGE =
  "Usage: node main/tools/check-dissonance.mjs <in.mid> [--min-ticks <ticks>] [--low-limit 60] [--low-third-limit 48] [--max-findings 200] [--monophonic <track>] [--strict] [--json]";

const fail = (message) => {
  console.error(`Error: ${message}`);
  process.exit(2);
};

const positionals = [];
const options = {};
let json = false;
let strict = false;

const readNumber = (name, raw) => {
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) fail(`${name} needs a number`);
  return value;
};

const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === "--json") {
    json = true;
  } else if (arg === "--strict") {
    strict = true;
  } else if (arg === "--monophonic") {
    const value = args[i + 1];
    if (value === undefined || value.startsWith("--")) fail(`${arg} requires a track name`);
    (options.monophonic ??= []).push(value);
    i += 1;
  } else if (arg === "--min-ticks" || arg === "--low-limit" || arg === "--low-third-limit" || arg === "--max-findings") {
    const value = args[i + 1];
    if (value === undefined || value.startsWith("--")) fail(`${arg} requires a value`);
    if (arg === "--min-ticks") options.minOverlapTicks = readNumber(arg, value);
    else if (arg === "--low-limit") options.lowLimit = readNumber(arg, value);
    else if (arg === "--low-third-limit") options.lowThirdLimit = readNumber(arg, value);
    else options.maxFindings = readNumber(arg, value);
    i += 1;
  } else if (arg.startsWith("--")) {
    fail(`unknown option ${arg}`);
  } else {
    positionals.push(arg);
  }
}

if (positionals.length === 0) {
  console.error(USAGE);
  process.exit(2);
}

try {
  const inputPath = path.resolve(positionals[0]);
  const midi = new Midi(await fs.readFile(inputPath));
  const { findings, truncated } = analyze(midi, options);

  if (json) {
    console.log(JSON.stringify({ input: inputPath, count: findings.length, truncated, findings }));
  } else {
    for (const line of formatFindings(findings)) console.log(line);
    const note = truncated ? " (limit reached; raise --max-findings)" : "";
    console.log(`${findings.length} finding(s)${note}`);
  }
  // Findings are a judgement call, so they are reported but not fatal unless
  // the caller asks for a gate.
  process.exitCode = strict && findings.length > 0 ? 1 : 0;
} catch (error) {
  console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(2);
}
