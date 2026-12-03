#!/usr/bin/env node
// Skill linter for a finished song. Prints warnings and errors in the style of
// a compiler; it never edits. Use --json to feed the list to another step.
import { promises as fs } from "node:fs";
import path from "node:path";
import midiPkg from "@tonejs/midi";
import { auditSong } from "./check/song.mjs";

const { Midi } = midiPkg;

const USAGE =
  "Usage: node main/tools/check-song.mjs <in.mid> --chart <chart.json> [--melody Lead] [--phrase-bars 4] [--max-findings 300] [--json] [--strict]";

const fail = (message) => {
  console.error(`Error: ${message}`);
  process.exit(2);
};

const positionals = [];
const options = {};
let json = false;
let strict = false;

const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === "--json") json = true;
  else if (arg === "--strict") strict = true;
  else if (arg === "--chart" || arg === "--melody" || arg === "--phrase-bars" || arg === "--max-findings") {
    const value = args[i + 1];
    if (value === undefined || value.startsWith("--")) fail(`${arg} requires a value`);
    if (arg === "--chart") options.chartPath = value;
    else if (arg === "--melody") options.melody = value;
    else if (arg === "--phrase-bars") {
      const bars = Number(value);
      if (!Number.isInteger(bars) || bars < 2) fail("--phrase-bars must be an integer >= 2");
      options.phraseBars = bars;
    } else {
      const max = Number(value);
      if (!Number.isInteger(max) || max < 1) fail("--max-findings must be an integer >= 1");
      options.maxFindings = max;
    }
    i += 1;
  } else if (arg.startsWith("--")) fail(`unknown option ${arg}`);
  else positionals.push(arg);
}

if (positionals.length === 0) {
  console.error(USAGE);
  process.exit(2);
}
if (!options.chartPath) fail("--chart is required (the per-bar chord chart)");

try {
  const inputPath = path.resolve(positionals[0]);
  const chartPath = path.resolve(options.chartPath);
  const midi = new Midi(await fs.readFile(inputPath));
  const chart = JSON.parse((await fs.readFile(chartPath, "utf8")).replace(/^\uFEFF/, ""));

  const { findings, truncated, total, errors, warnings } = auditSong(midi, chart, {
    melody: options.melody ?? "Lead",
    phraseBars: options.phraseBars ?? 4,
    maxFindings: options.maxFindings,
  });

  if (json) {
    console.log(
      JSON.stringify({ input: inputPath, chart: chartPath, errors, warnings, total, truncated, findings })
    );
  } else {
    console.log(inputPath);
    for (const f of findings) {
      const where = `bar ${f.bar} beat ${f.beat}`;
      console.log(`  ${where.padEnd(16)} ${f.severity.padEnd(7)} ${f.rule.padEnd(11)} ${f.message}`);
    }
    console.log(`\n${errors} error(s), ${warnings} warning(s)`);
    if (truncated) console.log(`(showing the first ${findings.length} of ${total}; raise --max-findings)`);
    if (total > 0) {
      console.log("No files were changed. Choose which warnings to fix.");
    }
  }

  process.exitCode = errors > 0 || (strict && total > 0) ? 1 : 0;
} catch (error) {
  console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(2);
}
