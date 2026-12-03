---
name: harmony-and-voicing
description: Chooses a chord progression from functional harmony, voices it in four parts, and adds tensions that fit the chord quality. Use when asked for chords, a progression, a pad, comping, or a bass line under a melody.
---
## Important

- Fix the key and mode first; every later decision depends on it.
- A progression is a flow of functions (T → S → D → T), not a list of chord names.
- Keep common tones between chords and move the rest by step.
- Avoid parallel fifths and octaves unless the style wants them.
- Never place a tension that collides with a chord tone by a semitone.
- Verify the voicing with `get_events` after inserting it.

## Full topic map

- [references/progressions.md](references/progressions.md) — progression bank by function and style
- [references/avoid-notes.md](references/avoid-notes.md) — avoid notes per chord and scale, and when they are allowed
- [../melody-writing/SKILL.md](../melody-writing/SKILL.md) — the line on top
- [../arrangement-and-instrumentation/SKILL.md](../arrangement-and-instrumentation/SKILL.md) — which instrument plays which voice
- [../../doc/tools.md](../../doc/tools.md) — `insert_events`, `set_timeline`

## 0. Fix the frame

| Decision | Default |
|---|---|
| Key | given; otherwise the key of the melody |
| Mode | major; minor or modal if the style says so |
| Harmonic rhythm | one chord per bar |
| Voicing | four parts, close position in the middle register |

## 1. Choose functions

Write the function path first, then name the chords.

- Opening: T (I or vi)
- Motion: S (IV or ii)
- Tension: D (V or vii°)
- Close: T

A loop that never reaches D has no pull. A loop that never returns to T has no rest.

## 2. Pick chords

Use the progression bank in [references/progressions.md](references/progressions.md), or build
from the table:

| Function | Diatonic options |
|---|---|
| T | I, vi, iii |
| S | IV, ii |
| D | V, vii° |

Variants:

- Secondary dominant: put `V7` of the next chord in front of it.
- Borrowed: `iv`, `bVI`, `bVII` from the parallel minor.
- Modal: in dorian use `i–IV`; in mixolydian use `I–bVII`.

## 3. Voice it

- Bass: root, or the 5th for a lighter bar. On a slash chord the 5th is the
  chord's 5th, not a fifth above the bass note: over `A/C#` it is E, not G#
  (G# is the chord's 7th).
- Upper voices: keep common tones, resolve the leading tone up, resolve the 7th down.
- Spacing: close in the middle, wider at the bottom.
- Doubling: double the root or 5th, never the leading tone.

Report the voicing as note numbers per bar before inserting.

**WAIT for the user to approve the progression** when the request is open-ended.

## 4. Add tensions

| Chord | Good | Avoid |
|---|---|---|
| maj7 | 9, #11, 13 | 11 |
| m7 | 9, 11 | 13 |
| 7 | 9, b9, #9, #11, 13 | — |

Place tensions above the 7th, never below the 3rd.

An **avoid note** is a tension that clashes by a semitone with a chord tone and does not
resolve naturally (e.g. the 11th over a maj7). Use it only as a passing or appoggiatura
figure, never as a held note or in the bass. The full table is in
[references/avoid-notes.md](references/avoid-notes.md).

The table only covers tensions inside the chord's own scale. Check the **sounding
interval** as well: any note a semitone from a chord tone is a clash whether or not it is
in the key (the 6th over a m7, the 4th over a maj7, the 4th held over a dominant 7th).
Check every track that sounds at that moment, not only the chord bed.

## 5. Write it with midi-mcp

- One track for the chord bed, one for the bass.
- One bar = 1920 ticks at 4/4 and `ppq` 480.
- Hold the chord for the full bar unless the style wants stabs.

```json
{"midiId":"midi_123","trackId":1,"events":[
  {"type":"note","noteNumber":48,"ticks":0,"durationTicks":1920,"velocity":0.7},
  {"type":"note","noteNumber":55,"ticks":0,"durationTicks":1920,"velocity":0.6},
  {"type":"note","noteNumber":60,"ticks":0,"durationTicks":1920,"velocity":0.6},
  {"type":"note","noteNumber":64,"ticks":0,"durationTicks":1920,"velocity":0.6}
]}
```

Set tempo and meter with `set_timeline`; it upserts, so other tempo entries stay.

## 6. Check

- [ ] function path has T, S and D
- [ ] cadence is explicit
- [ ] common tones held, no parallel 5/8
- [ ] tensions match the chord quality
- [ ] avoid notes only appear as passing or appoggiatura figures
- [ ] every chord's voicing contains the tones its symbol promises (7th, 9th,
      6th); if a tone is intentionally left out, rename the chord (Gmaj7 → G)
- [ ] every note held for an eighth or more is a chord tone or an approved tension
      against the chord sounding at that moment, in **every** track (not only the bed)
- [ ] no seconds below C4 and no thirds below C3 between adjacent voices
- [ ] `node main/tools/check-dissonance.mjs song.mid` reports nothing you cannot explain
- [ ] bass and chords do not collide in the low register

## Final report

State: key/mode, the function path, the chord symbols per bar, the voicing (note numbers),
tensions used, and the track ids written.

## See Also

- `melody-writing` — the line the harmony supports
- `style-celtic`, `style-funk` — idiom progressions
