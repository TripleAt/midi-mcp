---
name: counterpoint
description: Writes a second or third independent line against a melody, keeping consonant intervals on strong beats and handling dissonance by preparation and resolution. Use when asked for a counter-melody, harmony line, duet, or inner voice.
---
## Important

- The added line must stand on its own; if it only doubles the melody, it is not counterpoint.
- Prefer contrary and oblique motion. Parallel motion in 5ths or octaves is a fault.
- Consonance on strong beats, dissonance as a passing or suspension figure.
- Do not cross voices; keep each line in its own register.
- Do not let both lines leap at the same time in the same direction.

## Full topic map

- [../melody-writing/SKILL.md](../melody-writing/SKILL.md) — the given line
- [../harmony-and-voicing/SKILL.md](../harmony-and-voicing/SKILL.md) — the chords both lines imply
- [../../doc/tools.md](../../doc/tools.md) — `insert_notes`, `get_events`, `diff`

## 0. Fix the frame

| Decision | Default |
|---|---|
| Voices | 2 (melody + counter) |
| Register | counter a 3rd to a 6th below, or an octave below |
| Rhythm | complementary — when one moves, the other holds |
| Strong beats | consonance (3rd, 5th, 6th, octave) |

## 1. Start and end

- Begin on a perfect consonance (unison, 5th, octave).
- End on the tonic or 3rd of the final chord.
- Do not start both lines on the same pitch unless the unison is intentional.

## 2. Motion rules

| Motion | Use |
|---|---|
| contrary | preferred; keeps lines independent |
| oblique (one holds) | good under a moving line |
| similar (same direction, different interval) | fine if not 5ths/8ves |
| parallel 5ths / 8ves | avoid |

Additional rules:

- After a leap, move by step in the opposite direction.
- Do not repeat the same rhythm as the melody for more than a bar.
- Keep at least a 3rd between the voices except at cadences.

## 3. Dissonance

| Figure | Handling |
|---|---|
| passing tone | step in, step out, on a weak beat |
| neighbour | step away and back |
| suspension | prepared on a weak beat, held over the strong beat, resolved down by step |
| anticipation | the next chord tone arrives early |

## 4. Write it with midi-mcp

- Put the counter line on its own track so it can be muted, transposed or diffed.
- Use the same tick grid as the melody.
- Check interval by interval with `get_events` on both tracks.

```json
{"midiId":"midi_123","trackId":2,"notes":[
  {"noteNumber":64,"ticks":0,"durationTicks":480,"velocity":0.65},
  {"noteNumber":62,"ticks":480,"durationTicks":240,"velocity":0.6},
  {"noteNumber":60,"ticks":720,"durationTicks":480,"velocity":0.6}
]}
```

To test alternatives, keep two independent sessions: `save_as` a copy, `close_midi` the
working session, then `open_midi` both files to get two `midiId`s, and compare them with
`diff` (`added`/`removed` show which events changed). `save_as` alone re-points the same
session, so it does not give you a second one.

## 5. Check

- [ ] contrary or oblique motion dominates
- [ ] no parallel 5ths or octaves
- [ ] strong beats consonant
- [ ] dissonances prepared and resolved
- [ ] registers do not cross
- [ ] the line still makes sense with the melody muted

## Final report

State: interval scheme, motion types used, where suspensions occur, and the track id of the
counter line.

## See Also

- `harmony-and-voicing` — the chords that make the intervals consonant
- `arrangement-and-instrumentation` — which instrument should play the counter line
