#!/usr/bin/env node
// Thin CLI over main/tools/render. All synthesis, mixing and encoding live in
// ./render; this file only parses arguments and prints the result.
import { renderMidiToWav } from "./render/index.mjs";

const USAGE = "Usage: node main/tools/render-wav.mjs <in.mid> [out.wav] [--config render.config.json]";

const args = process.argv.slice(2);
const configIndex = args.indexOf("--config");
const configPath = configIndex >= 0 ? args[configIndex + 1] : undefined;
const positional = args.filter(
  (_, index) => configIndex < 0 || (index !== configIndex && index !== configIndex + 1)
);

if (positional.length === 0) {
  console.error(USAGE);
  process.exit(1);
}

try {
  const result = await renderMidiToWav(positional[0], positional[1], { configPath });
  for (const warning of result.warnings) console.error(`warning: ${warning}`);
  console.log(JSON.stringify(result));
} catch (error) {
  console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
