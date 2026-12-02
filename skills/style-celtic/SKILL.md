---
name: style-celtic
description: Writes Celtic-style tunes (jig, reel, air) with modal harmony, compound meter and ornamentation suited to whistle, fiddle and harp. Use when asked for Celtic, Irish, Scottish, folk, tavern or village themes.
---
## Important

- Pick the meter first: jig 6/8, reel/hornpipe 4/4, air free or 3/4.
- Use modes, not just major/minor: dorian and mixolydian carry the idiom.
- Ornaments are short (30–60 ticks) and sit before the beat, not on it.
- Do not swing a jig; the compound meter already supplies the lilt.
- Keep the melody in one octave and a 6th so a whistle can play it.

## Full topic map

- [references/tunes.md](references/tunes.md) — progression and rhythm templates
- [../melody-writing/SKILL.md](../melody-writing/SKILL.md) — phrase building
- [../rhythm-and-groove/SKILL.md](../rhythm-and-groove/SKILL.md) — compound-meter pulse
- [../harmony-and-voicing/SKILL.md](../harmony-and-voicing/SKILL.md) — modal chords

## 0. Defaults

| Item | Value |
|---|---|
| Meter | 6/8 (jig) or 4/4 (reel) |
| Tempo | jig 110–130, reel 100–120 |
| Key | D major, G major, E dorian, A mixolydian |
| Instruments | whistle/flute 73, fiddle 40, harp 46, bodhrán (ch 10) |

## 1. Harmony

Use open, drone-friendly chords:

| Mode | Chords |
|---|---|
| D ionian | D, G, A, Bm |
| E dorian | Em, D, G, A |
| A mixolydian | A, G, D, Em |

- One chord per bar or two bars; avoid fast changes.
- Let the tonic drone under the melody (harp or bass on the root and 5th).
- A `bVII` (C in D) is normal, not a mistake.

## 2. Rhythm

Jig:

- Six 8ths per bar; pulse on 1 and 4 (ticks 0 and 720).
- Melody often groups as quarter–eighth or three eighths.

Reel:

- 8ths in pairs; accent the first of each pair.
- Bass on 1 and 3, chord on 2 and 4.

Bodhrán:

- Low drum on the pulse, rim on the offbeats, keep it under velocity 0.45.

## 3. Ornamentation

| Ornament | Notes |
|---|---|
| cut | a very short higher note before the main note |
| roll | main – upper – main – lower – main, fast |
| grace | one short note a step above or below |

In MIDI: 30–60 tick notes at velocity 0.5, placed 30–60 ticks before the beat.
Do not ornament every note; 1 per 2 bars is enough.

## 4. Write it with midi-mcp

- `ppq` 480, 6/8 → bar = 1440 ticks, 8th = 240.
- One track per instrument, channel 9 for bodhrán.
- `validate` before saving; the overlap rule will trim any long notes that collide.

## 5. Check

- [ ] meter and tempo match the idiom
- [ ] mode is explicit (dorian/mixolydian where appropriate)
- [ ] chords are open and slow-moving
- [ ] ornaments are short and before the beat
- [ ] melody fits whistle range
- [ ] percussion stays under the melody

## Final report

State: tune type, meter, tempo, key/mode, chord plan, ornament placement, and the tracks written.

## See Also

- `style-funk` — the opposite rhythmic world
- `arrangement-and-instrumentation` — folk ensemble balance
