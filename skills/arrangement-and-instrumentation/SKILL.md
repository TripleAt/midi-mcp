---
name: arrangement-and-instrumentation
description: Assigns parts to instruments, keeps registers and density balanced, and chooses doublings and panning. Use when a sketch needs instruments, sounds thin or muddy, or when asked to orchestrate, arrange, or "make it sound fuller".
---
## Important

- Every part needs a role: bass, harmony, melody, counter, percussion.
- Keep one octave between the bass and the lowest harmony note.
- Do not double a line at the unison unless you want it louder.
- Leave the middle register for the melody.
- Check the GM program ranges before writing notes.

## Full topic map

- [references/gm-ranges.md](references/gm-ranges.md) — practical ranges and GM program numbers
- [../harmony-and-voicing/SKILL.md](../harmony-and-voicing/SKILL.md) — the voices to distribute
- [../counterpoint/SKILL.md](../counterpoint/SKILL.md) — a second line
- [../../doc/samples.md](../../doc/samples.md) — which programs the WAV renderer voices

## 0. Fix the frame

| Decision | Default |
|---|---|
| Ensemble | 4–5 parts |
| Register split | bass 36–48, harmony 48–64, melody 64–84 |
| Pan | bass and drums centre, harmony slightly left, lead slightly right |

## 1. Assign roles

| Role | Typical instrument (GM) |
|---|---|
| bass | 32–39 |
| harmony / pad | 46 harp, 48–51 strings, 88–95 pad |
| comping / stabs | 7 clavinet, 4–5 electric piano |
| melody | 72–79 flute/whistle, 40–43 strings, 80–87 lead |
| counter | 40–43 strings, 64–71 reed |
| percussion | channel 10 |

## 2. Balance

- Low: one instrument only. Two low parts fight.
- Middle: melody plus one comping instrument.
- High: doublings, shimmer, percussion.
- If it sounds muddy, remove a part before adding EQ.

## 3. Doubling

| Interval | Effect |
|---|---|
| octave | thicker, same colour |
| unison | louder, risk of phase |
| 3rd / 6th | harmony, needs key awareness |
| 5th | hollow, use sparingly |

Double the melody at the octave only in the peak section.

## 4. Write it with midi-mcp

- One track per role, named (`Bass`, `Pad`, `Lead`).
- Use `add_track` / `set_track_props` to set `name`, `channel`, `instrument`.
- Keep percussion on channel 9 (index 9) so it plays as drums.
- Pan is applied by the WAV renderer per channel: 0 centre, 1 centre, 2 left, 3 right.

## 5. Check

- [ ] each part has exactly one role
- [ ] bass and harmony are at least an octave apart
- [ ] no more than two parts in the same register
- [ ] melody is the highest sustained line in the peak
- [ ] percussion uses valid GM numbers (see `rhythm-and-groove`)

## Final report

List: track name, GM program, channel, register, role, and what doubles what.

## See Also

- `rhythm-and-groove` — percussion numbers
- `midi-production` — track setup and save
