---
name: rhythm-and-groove
description: Sets meter, subdivision, swing and accent placement so a track feels like a style instead of a metronome. Use when asked for a groove, drum pattern, bass line rhythm, swing, or "make it feel less stiff".
---
## Important

- Meter and subdivision come before any note.
- One instrument carries the pulse; everything else plays against it.
- Silence and ghost notes are part of the groove, not gaps to fill.
- Quantize to the grid you chose, then humanize by a controlled amount; never both blindly.
- Drum pitches are GM percussion numbers, not melodic notes.

## Full topic map

- [references/patterns.md](references/patterns.md) — drum and bass patterns per style
- [../midi-production/SKILL.md](../midi-production/SKILL.md) — `quantize`, `humanize`, `set_timeline`
- [../style-funk/SKILL.md](../style-funk/SKILL.md), [../style-celtic/SKILL.md](../style-celtic/SKILL.md) — style defaults

## 0. Fix the frame

| Decision | Default |
|---|---|
| Meter | 4/4 |
| Subdivision | 8th for pop, 16th for funk, compound for jigs |
| Tempo | 90–120 BPM (ballad 60–80, funk 95–115, jig 110–130) |
| Swing | 0 straight · 0.1–0.2 light · ≈0.667 for a 2:1 shuffle at `1/8` |

## 1. Lay the pulse

- Kick on 1 and 3 for stability; add the "and" of 2 for push.
- Snare on 2 and 4 for backbeat.
- Hi-hat carries the subdivision; accent every beat, soften the rest.

GM percussion used by the renderer:

| Note | Sound |
|---|---|
| 35 / 36 | kick |
| 37 / 38 / 40 | snare / rim |
| 39 | hand clap |
| 42 / 44 | closed hi-hat |
| 46 | open hi-hat |
| 49 / 51 / 57 | crash / ride |
| 70 / 73 / 82 | shaker |
| 75 / 76 | woodblock |
| 54 | tambourine |

Unlisted percussion is reported as a warning and renders silent.

## 2. Add syncopation

- Move one kick to the "and" of a beat.
- Add a ghost snare at low velocity (0.15–0.25) on a 16th before the backbeat.
- Leave the last 16th of a bar empty before a fill.

## 3. Groove instruments

- Bass: root on the strong beats, an octave or 5th on the weak ones, chromatic approach into the next chord.
- Chords: off-beat stabs (the "and" of 1 and 3) rather than block chords on every beat.
- Melody: let it breathe; the groove already fills the space.

## 4. Timing treatment with midi-mcp

1. Write on the grid (`quantize` with `strength` 1 only if the input is messy).
2. Apply feel with `humanize`: `timingMs` 2–6 ms and `velocity` 0.05–0.1.
3. Swing: `quantize` delays odd grid positions by `(gridTicks / 2) * swing`.
   - Light swing: `grid: "1/8"`, `swing` 0.1–0.2 (moves 12–24 ticks).
   - 2:1 shuffle: `grid: "1/8"`, `swing` ≈ 0.667 (moves 80 ticks, so the pair is 320:160).
4. Re-read with `get_events` and confirm the accents landed where intended.

**WAIT for the user to approve the pattern** before filling a whole section.

## 5. Check

- [ ] meter and subdivision fixed
- [ ] one clear pulse instrument
- [ ] at least one syncopation per 2 bars
- [ ] ghost notes below 0.3 velocity
- [ ] fills only at phrase ends
- [ ] `validate` clean

## Final report

State: meter, tempo, subdivision, swing amount, the drum pattern (steps per bar), and which
tracks carry pulse vs. syncopation.

## See Also

- `style-funk` — 16th-note syncopation and ghost notes
- `style-celtic` — compound meter and jig pulse
- `midi-production` — quantize/humanize settings
