---
name: midi-production
description: Turns a musical plan into midi-mcp calls — ticks, velocity, CC, pitch bend, saving and WAV rendering — and verifies the result. Use when actually writing, editing, saving or exporting MIDI with this repository.
---
## Important

- `ppq` 480 by default. 1 bar of 4/4 = 1920 ticks, quarter = 480, 8th = 240, 16th = 120.
- velocity is 0–1 in the API (written to MIDI as 1–127).
- Paths are relative to the project root; escaping it is rejected.
- `create_midi` writes a file and returns `filePath`; it does not create a session. Open it with `open_midi` to edit.
- `commit` compares bytes: unchanged content returns `noop`.
- Saving resolves same-pitch overlaps and can change note lengths; re-read the file before claiming success.
- Run `validate` and re-open the file at the end.

## Full topic map

- [references/tick-table.md](references/tick-table.md) — tick values per meter and note value
- [../../doc/tools.md](../../doc/tools.md) — every tool and its arguments
- [../../doc/architecture.md](../../doc/architecture.md) — sessions, save/restore, encoder behaviour
- [../../doc/samples.md](../../doc/samples.md) — WAV rendering and GM voices

## 0. Set up

1. `create_midi` with a composition, or `open_midi` an existing file.
2. `get_timeline` to confirm ppq, tempo and meter.
3. `get_tracks` to confirm track ids before inserting.

## 1. Write events

| Need | Tool |
|---|---|
| notes | `insert_notes` (or `notes_file` for large sets) |
| CC / pitch bend | `insert_controllers` |
| mixed | `insert_events` |
| copy between tracks | `copy_events` |

Values:

- velocity 0.6 passing, 0.7 normal, 0.85 accent, 0.2 ghost.
- CC value 0–1 normalized or 0–127 integer (both accepted).
- Pitch bend −1..1, stored as 14-bit.

## 2. Edit

| Goal | Tool |
|---|---|
| tighten timing | `quantize` (`grid`, `strength`, `swing`) |
| add feel | `humanize` (`timingMs`, `velocity`) |
| change key | `transpose` |
| fit a scale | `constrain_to_scale` |
| clean overlaps | `fix_overlaps` |
| join notes | `legato` |
| remove short notes | `trim_notes` |

## 3. Save

1. `validate` → fix any issue.
2. `commit` (or `save_as` to keep the original).
3. `close_midi`.
4. Re-open with `open_midi` and compare `get_events` with what you wrote.

`commit` returns `noop` when the encoded bytes match the last save. If you expected a write
and got `noop`, the session never changed.

## 4. Render

```bash
node main/tools/check-voicing.mjs chart.json
node main/tools/check-dissonance.mjs song.mid
node main/tools/render-wav.mjs song.mid song.wav
```

- `check-voicing` verifies that each chord symbol is actually voiced (7th, 9th, slash bass).
- `check-dissonance` lists sustained semitone clashes and low-register crowding before
  you listen; findings alone do not fail it unless you pass `--strict` (argument or read
  errors exit 2 either way).
- 44.1 kHz / 16-bit / stereo.
- Unsupported percussion prints a warning; an all-silent render exits 1.
- MP3 is not included (LGPL encoder).

## 5. Check

- [ ] ppq, tempo, meter confirmed
- [ ] track ids confirmed
- [ ] velocity accents present
- [ ] `validate` clean
- [ ] `check-voicing` clean (every chord symbol is voiced)
- [ ] `check-dissonance` clean or every finding explained
- [ ] file re-opened and events match
- [ ] WAV renders without warnings

## Final report

State: session id, path, ppq/tempo/meter, track list, event counts, and the render result
(seconds, peak, warnings).

## See Also

- `melody-writing`, `harmony-and-voicing`, `rhythm-and-groove` — what to write
- `form-and-structure` — how long
