#!/usr/bin/env node
// Thin CLI over main/tools/render. All synthesis, mixing and encoding live in
// ./render; this file only parses arguments and prints the result.
import { renderMidiToWav } from "./render/index.mjs";

const USAGE = "Usage: node main/tools/render-wav.mjs <in.mid> [out.wav] [--config render.config.json]";

const fail = (message) => {
  console.error(`Error: ${message}`);
  process.exit(1);
};

const positionals = [];
let configPath;
let sawConfig = false;

const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === "--config") {
    if (sawConfig) fail("--config may only be given once");
    sawConfig = true;
    const value = args[i + 1];
    if (!value || value.startsWith("--")) fail("--config requires a path");
    configPath = value;
    i += 1;
    continue;
  }
  positionals.push(arg);
}

if (positionals.length === 0) {
  console.error(USAGE);
  process.exit(1);
}

try {
  const result = await renderMidiToWav(positionals[0], positionals[1], { configPath });
  for (const warning of result.warnings) console.error(`warning: ${warning}`);
  console.log(JSON.stringify(result));
} catch (error) {
  if (Array.isArray(error?.warnings)) {
    for (const warning of error.warnings) console.error(`warning: ${warning}`);
  }
  console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
