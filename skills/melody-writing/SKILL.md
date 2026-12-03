---
name: melody-writing
description: Builds a melody from a short motif, shapes phrases with contour and climax, and lands on a cadence. Use when asked to write a melody, hook, lead line, or counter-melody for a MIDI track.
---
## Important

- Decide the key, mode, tempo and phrase length before writing a single note.
- One motif per section. Do not introduce a second idea until the first is developed.
- The climax appears once, in the last third of the phrase.
- After any leap of a 6th or more, move back by step in the opposite direction.
- A note in the key can still clash with the chord: check the sounding interval, not just the scale.
- Write to MIDI ticks, not to a piano roll: 16th = 120, 8th = 240, quarter = 480 at `ppq` 480.
- Verify with `validate` and re-read the file with `open_midi` before claiming it is done.

## Full topic map

Read these before writing:

- [../../doc/tools.md](../../doc/tools.md) — `insert_notes`, `get_events`, `validate`
- [../harmony-and-voicing/SKILL.md](../harmony-and-voicing/SKILL.md) — the chords the melody sits on
- [../rhythm-and-groove/SKILL.md](../rhythm-and-groove/SKILL.md) — the groove the melody plays against
- [../midi-production/SKILL.md](../midi-production/SKILL.md) — tick and velocity conventions

## 0. Fix the frame

| Decision | Default |
|---|---|
| Key / mode | given by the project; otherwise major |
| Phrase | 4 or 8 bars |
| Meter | 4/4 |
| Range | one octave plus a 3rd, centred on the staff |

State the frame in one line before writing. If the user gave a style, read the matching
`style-*` skill first and take its key, tempo and meter.

## 1. Motif

Write 2–5 notes with one rhythmic idea and one contour idea.

- Keep the interval set small: mostly steps, at most one leap.
- Give the motif a rhythm that survives repetition (e.g. eighth–eighth–quarter).
- Do not start on the tonic every time; starting on the 3rd or 5th is stronger.

Report the motif (notes and ticks) before extending it.

**WAIT for the user to approve the motif** when the request is open-ended.

## 2. Development

Extend to a phrase using at least two of:

| Device | Effect |
|---|---|
| repetition | anchors the ear |
| sequence (up/down a 2nd or 3rd) | builds motion |
| inversion | answers the first half |
| augmentation / diminution | changes weight |
| fragmentation | tightens before the cadence |

Rules:

- The second half must differ from the first, or the phrase sounds like a loop.
- Put the climax at roughly 2/3 of the phrase.
- Leave at least one eighth rest in the phrase.

## 3. Cadence

Land on a chord tone and let the harmony finish the sentence:

- Authentic: leading tone or 3rd → tonic over V–I.
- Half: end on the 5th over V, leave it open.
- Deceptive: V → vi when the next section should not feel final.

## 4. Write it with midi-mcp

```json
{"midiId":"midi_123","trackId":0,"notes":[
  {"noteNumber":69,"ticks":0,"durationTicks":240,"velocity":0.85},
  {"noteNumber":71,"ticks":240,"durationTicks":240,"velocity":0.7},
  {"noteNumber":69,"ticks":480,"durationTicks":240,"velocity":0.75},
  {"noteNumber":66,"ticks":720,"durationTicks":480,"velocity":0.7}
]}
```

- Accent downbeats at 0.85, other notes at 0.7, passing notes at 0.6.
- Keep notes inside the key; use `constrain_to_scale` only as a safety net, not as a composer.
- If two notes of the same pitch touch, that is fine; if they overlap, the save path trims them.
- A melody is one line: end each note before the next begins. Two different pitches
  sounding at once read as an accidental dyad, and a semitone apart it is a minor
  2nd. A long note written over the next onset bleeds into it unless you trim it.

## 5. Check

- [ ] one motif, developed, not a medley
- [ ] climax appears once, in the last third
- [ ] leaps are answered by steps
- [ ] phrase ends on a cadence
- [ ] notes held for an eighth or more are chord tones or approved tensions against the
      chord of that bar, not merely in the key
- [ ] no note overlaps the next one in the same melody (monophonic line)
- [ ] `node main/tools/check-dissonance.mjs <in.mid>` reports no unexplained clash
- [ ] `validate` reports no issues

## Final report

State: key/mode, tempo, phrase length, the motif (notes + ticks), the cadence used, and the
`midiId`/path written. List anything intentionally left open (e.g. a half cadence for a repeat).

## See Also

- `harmony-and-voicing` — chords under the melody
- `counterpoint` — a second line against this melody
- `style-celtic`, `style-funk` — idiom-specific phrasing
