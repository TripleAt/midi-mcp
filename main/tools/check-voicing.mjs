#!/usr/bin/env node
// Checks that every chord symbol in a chart is actually voiced by its notes.
// Findings are advisory; --strict turns them into a non-zero exit.
import { promises as fs } from "node:fs";
import path from "node:path";
import { auditChart, formatFindings } from "./check/voicing.mjs";

const USAGE =
  "Usage: node main/tools/check-voicing.mjs <chart.json> [--strict] [--json]";

const fail = (message) => {
  console.error(`Error: ${message}`);
  process.exit(2);
};

const positionals = [];
let json = false;
let strict = false;
for (const arg of process.argv.slice(2)) {
  if (arg === "--json") json = true;
  else if (arg === "--strict") strict = true;
  else if (arg.startsWith("--")) fail(`unknown option ${arg}`);
  else positionals.push(arg);
}

if (positionals.length === 0) {
  console.error(USAGE);
  process.exit(2);
}

try {
  const chartPath = path.resolve(positionals[0]);
  const chart = JSON.parse((await fs.readFile(chartPath, "utf8")).replace(/^\uFEFF/, ""));
  if (!Array.isArray(chart?.chords)) fail(`${chartPath} has no "chords" array`);

  const findings = auditChart(chart);
  if (json) {
    console.log(JSON.stringify({ input: chartPath, count: findings.length, findings }));
  } else {
    for (const line of formatFindings(findings)) console.log(line);
    console.log(`${findings.length} finding(s)`);
  }
  process.exitCode = strict && findings.length > 0 ? 1 : 0;
} catch (error) {
  console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(2);
}
