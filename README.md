# MIDI MCP Server

jp: https://github.com/TripleAt/midi-mcp/blob/master/README_JP.md

MIDI file utilities exposed as an MCP (Model Context Protocol) server over stdio.

## Documentation
Detailed docs live in [`doc/`](doc/README.md):

- [architecture.md](doc/architecture.md) — layout, sessions, save/restore, MIDI encoding
- [tools.md](doc/tools.md) — all 36 MCP tools
- [cli.md](doc/cli.md) — `midi-cli` usage
- [development.md](doc/development.md) — build, tests, review workflow, folder rules
- [samples.md](doc/samples.md) — sample material and WAV rendering

## Skills
Composition skills live in [`skills/`](skills/README.md): melody, harmony, rhythm,
counterpoint, form, arrangement, MIDI production, and Celtic/funk style recipes.

## What it does
- Open, edit, and save MIDI files by path
- Query tracks, events, tempo/time-signature maps
- Apply transformations (quantize, humanize, transpose, constrain to scale, etc.)
- Create MIDI files from a JSON composition
- Export validation reports

## Install
```bash
npm install
```

## Build
```bash
npm run build
```

## Run (stdio MCP server)
```bash
node main/dist/mcp/index.js
```

## Run (CLI, no MCP layer)
The same core handlers are also exposed as a plain CLI:
```bash
node main/dist/cli/index.js create --composition song.json --output song.mid
node main/dist/cli/index.js inspect song.mid
node main/dist/cli/index.js validate song.mid
```
- `create` takes the same composition shape as the `create_midi` tool
- `--project <dir>` sets the project root (default: current directory)
- `validate` exits with status 1 when it finds issues

## Project layout
- `main/src/core/` shared MIDI logic (repository, handlers, schemas, utils)
- `main/src/mcp/` MCP server entry point and tool registration
- `main/src/cli/` command line entry point and commands
- `main/tools/` product tools (WAV renderer with a voice registry, dissonance checker, sample generator); not part of the build
- `main/tests/` node:test suites
- `sample/` sample material (not part of the package)
- `doc/` detailed documentation
- `skills/` music-writing skills (one directory per skill, Unity-style `SKILL.md`)

## Render to WAV
`main/tools/render-wav.mjs` turns a MIDI file into a stereo 16-bit WAV with a small
built-in synth (pluck, bass, flute, brass, reed, pad, drums). It needs no audio
library and no external binary:
```bash
node main/tools/render-wav.mjs song.mid song.wav
```
MP3 encoding is intentionally not included (it would pull in an LGPL encoder).

## Check for dissonance
`main/tools/check-dissonance.mjs` lists sustained semitone clashes between tracks and
crowded intervals in the low register, before you render (minor 9ths with the lower note
below C3 are skipped, so a maj7's 7th under its root is not reported):
```bash
node main/tools/check-dissonance.mjs song.mid
```
It reports by default and exits 1 with `--strict`; `--json` is available for scripts.

`main/tools/check-voicing.mjs` audits a chord chart against the voicings actually
written: each symbol's root, 3rd and named 7th/9th must sound, and a slash chord's
lowest note must be the named bass.
```bash
node main/tools/check-voicing.mjs chart.json
```

`main/tools/check-song.mjs` runs the whole skill lint (phrasing, holds, voicing,
intervals, register) and prints compiler-style warnings; it never edits:
```bash
node main/tools/check-song.mjs song.mid --chart song-chart.json
```

## Quick start
1. Start the server: `node main/dist/mcp/index.js`
2. Use an MCP client to call tools like `open_midi`, `get_tracks`, `insert_notes`, `commit`

## Tools overview
This server exposes MCP tools that operate on an in-memory MIDI session. Typical flow:
1. `open_midi` → get `midiId`
2. `get_tracks` → choose `trackId`
3. Edit with `insert_notes`, `insert_events`, `quantize`, etc.
4. `commit` or `save_as`

## insert_notes
Signature (TypeScript-ish):
```ts
insert_notes({
  midiId: string,
  trackId: number,
  notes?: Array<{
    midi?: number,
    noteNumber?: number,
    ticks?: number,
    time?: number,
    durationTicks?: number,
    duration?: number,
    durationSeconds?: number,
    velocity?: number
  }>,
  notes_file?: string
})
```

Rules:
- Provide either `notes` or `notes_file` (both allowed)
- Use either `midi` or `noteNumber` (not both)
- Provide either `ticks` or `time`
- Provide one of `durationTicks`, `duration`, or `durationSeconds`

Notes on time fields:
- Prefer `ticks` / `durationTicks` (clear and safe)
- `time` / `durationSeconds` are interpreted as seconds
- `duration` is interpreted as seconds when `time` is present or when it's a float

Large payloads:
- For large note sets, prefer `notes_file` (avoid MCP message size limits)
- `notes_file` is a path relative to the project root

Small examples:
```json
{"midiId":"midi_123","trackId":0,"notes":[{"noteNumber":60,"ticks":0,"durationTicks":240}]}
```
```json
{"midiId":"midi_123","trackId":0,"notes_file":"jingles/bass_30s.json"}
```

## insert_events
Signature (TypeScript-ish):
```ts
insert_events({
  midiId: string,
  trackId: number,
  events?: Array<
    | { type: "note", midi?: number, noteNumber?: number, ticks: number, durationTicks?: number, duration?: number, velocity?: number }
    | { type: "cc", number: number, value: number, ticks: number }
    | { type: "pitchbend", value: number, ticks: number }
  >,
  notes?: Array<{ midi?: number, noteNumber?: number, ticks: number, durationTicks?: number, duration?: number, velocity?: number }>,
  cc?: Array<{ number: number, value: number, ticks: number }>,
  pitchbends?: Array<{ value: number, ticks: number }>,
})
```

Rules:
- Provide at least one of: `events`, `notes`, `cc`, `pitchbends`
- You can mix `events` with the shortcut arrays; they are merged

Small examples:
```json
{"midiId":"midi_123","trackId":0,"events":[{"type":"note","noteNumber":60,"ticks":0,"duration":240}]}
```
```json
{"midiId":"midi_123","trackId":0,"notes":[{"midi":60,"ticks":0,"durationTicks":240}],"cc":[{"number":64,"value":1,"ticks":0}]}
```

## Libraries used
- @modelcontextprotocol/sdk (MCP server/transport)
- @tonejs/midi (MIDI read/write + manipulation)
- zod (input validation)

## Notes
- Paths are resolved relative to the registered project root.
- The server exposes tools such as `open_midi`, `get_tracks`, `quantize`, and more.

## License and usage notes
- This repository does not include a license file (without explicit permission, it should be treated as effectively All rights reserved).
- If you publish or share this, please include a link to the author: `https://x.com/OrotiYamatano`
- Each dependency is governed by its own license; check those terms when redistributing or publishing.
- Rights to MIDI files, audio sources, and musical works are managed separately. Be mindful of rights and permissions when using third‑party content.

## Samples
- WAV exported from Studio One: [orchestral_jingle_10s.wav](sample/orchestral_jingle_10s.wav)
- Generated prompt: 「オーケストラのジングル10秒」

<audio controls src="sample/orchestral_jingle_10s.wav"></audio>

