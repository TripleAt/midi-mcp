---
name: style-funk
description: Writes funk with 16th-note syncopation, ghost notes, dominant 7#9 harmony and interlocking bass, clavinet and drums. Use when asked for funk, groove, disco, R&B, or a "tight rhythm section".
---
## Important

- Everything is 16th-based. Set the grid to 16ths before writing.
- One note is the anchor: usually the downbeat of 1 and the "and" of 2.
- Ghost notes carry the feel; without them it sounds like a march.
- The bass and kick lock; the clav and guitar play off-beats.
- Harmony is dominant and extended: 7, 9, 13, #9. Avoid plain triads.
- Keep it dry: little reverb, tight low end.

## Full topic map

- [references/groove.md](references/groove.md) — bass, drum and stab patterns
- [../rhythm-and-groove/SKILL.md](../rhythm-and-groove/SKILL.md) — syncopation and ghost notes
- [../harmony-and-voicing/SKILL.md](../harmony-and-voicing/SKILL.md) — dominant extensions
- [../arrangement-and-instrumentation/SKILL.md](../arrangement-and-instrumentation/SKILL.md) — clav/bass/drums balance

## 0. Defaults

| Item | Value |
|---|---|
| Meter | 4/4 |
| Tempo | 95–115 BPM |
| Key | E, A or D (guitar-friendly), minor pentatonic for lines |
| Instruments | drums (ch 10), slap bass 37, clavinet 7, brass 61 |

## 1. Harmony

| Chord | Use |
|---|---|
| 7#9 | the "funk chord" — E7#9 = E G# B D G |
| 9 / 13 | comping colour |
| m7 | minor vamps |
| 7sus4 | tension before the resolution |

Vamps:

- `E7#9` for 2–4 bars
- `E7#9 | A7 | E7#9 | B7`
- `Em7 – A7` for a two-chord groove

## 2. Drums

16 steps per bar (step = 120 ticks):

```
kick   0, 3, 6, 10
snare  4, 12 (+ ghosts at 7 and 15)
hat    every 2 steps, open hat at 14
```

- Kick and bass hit together on 0 and 10.
- Ghost snare at velocity 0.15–0.25.
- Fill only in the last bar of an 8-bar phrase.

## 3. Bass

- Root on 0, octave or 5th on 6–8, approach note before the next chord.
- Slap: short notes (120–240 ticks), high velocity on the accent.
- Leave space: do not play every 16th.

## 4. Clavinet / comping

- Short stabs on the off-beats (steps 2, 6, 10, 13).
- 120–240 ticks long, velocity 0.55–0.75.
- Do not voice the chord below C3; it fights the bass.

## 5. Brass / lead

- Short riff, 2-bar phrase, repeated with a variation.
- Use the minor pentatonic plus the b5 as a passing tone.

## 6. Write it with midi-mcp

- `ppq` 480, 1 bar = 1920 ticks, 16th = 120.
- `quantize` to `1/16` first if the input is loose, then `humanize` with
  `timingMs` 2–4 and `velocity` 0.05 for a played feel.
- Keep `swing` at 0; funk is straight.

## 7. Check

- [ ] 16th grid
- [ ] kick and bass agree on the anchor
- [ ] ghost notes present but quiet
- [ ] harmony is dominant/extended, not triads
- [ ] clav stays above C3
- [ ] no reverb-heavy rendering

## Final report

State: key, tempo, chord vamp, drum pattern, bass pattern, and which tracks play off-beats.

## See Also

- `rhythm-and-groove` — the general syncopation rules
- `style-celtic` — the opposite feel
