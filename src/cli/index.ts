#!/usr/bin/env node
import { createMidiFile, inspectMidiFile, validateMidiFile } from "./commands.js";

const USAGE = `midi-cli - MIDI file utilities without the MCP layer

Usage:
  midi-cli create --composition <file.json> --output <file.mid> [--project <dir>]
  midi-cli inspect <file.mid> [--project <dir>]
  midi-cli validate <file.mid> [--project <dir>]
  midi-cli --help

Options:
  --composition  JSON composition (same shape as create_midi.composition)
  --output       output MIDI path, relative to the project root
  --project      project root (defaults to the current directory)
`;

type ParsedArgs = {
  command?: string;
  positional: string[];
  flags: Record<string, string>;
};

const parseArgs = (argv: string[]): ParsedArgs => {
  const positional: string[] = [];
  const flags: Record<string, string> = {};
  let command: string | undefined;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      flags.help = "true";
      continue;
    }
    if (arg.startsWith("--")) {
      const name = arg.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) {
        flags[name] = "true";
      } else {
        flags[name] = next;
        i += 1;
      }
      continue;
    }
    if (!command) command = arg;
    else positional.push(arg);
  }

  return { command, positional, flags };
};

const main = async () => {
  const { command, positional, flags } = parseArgs(process.argv.slice(2));
  if (!command || flags.help) {
    console.log(USAGE);
    return;
  }

  if (flags.project) {
    process.chdir(flags.project);
  }

  switch (command) {
    case "create": {
      console.log(await createMidiFile(flags.composition, flags.output));
      return;
    }
    case "inspect": {
      console.log(JSON.stringify(await inspectMidiFile(positional[0]), null, 2));
      return;
    }
    case "validate": {
      const issues = await validateMidiFile(positional[0]);
      console.log(JSON.stringify(issues, null, 2));
      if (issues.length > 0) process.exitCode = 1;
      return;
    }
    default:
      throw new Error(`unknown command: ${command}`);
  }
};

main().catch((error) => {
  console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
