---
name: review-and-revise
description: Audits a finished track before calling it done — chord symbols against their voicings, intervals against the sounding harmony, and the rendered audio against the score. Use when a draft is complete, when asked to check or review a track, or after any fix, to confirm it did not regress.
---
## Important

- **A chord symbol is a contract.** If the symbol says 7, the 7th must sound.
- The tools read the score, not the render. Release tails, timbre and inharmonic
  partials are only caught by listening.
- "0 findings" means the tools saw nothing, not that the track is clean.
- Fix, then re-run every check. A fix that only moves the problem is still a problem.
- Never report a track as done from the score alone.

## Full topic map

- [../harmony-and-voicing/SKILL.md](../harmony-and-voicing/SKILL.md) — the chart the audit checks
- [../melody-writing/SKILL.md](../melody-writing/SKILL.md) — notes that need support
- [../midi-production/SKILL.md](../midi-production/SKILL.md) — render and re-open
- [../../doc/samples.md](../../doc/samples.md) — the two checkers

## Why this exists

A track can pass every interval check and still sound wrong, because the checkers
compare pitches, not meaning. In practice three chord symbols were voiced as plain
triads (Bm7 without A, Gmaj7 without F#, Em7 without D) and one chord was even
mislabelled (Fm7 over an F#m voicing). A bell playing A over the "Bm7" bar had no
7th under it, so the note sounded foreign. Nothing in the old checks could see that.

## 0. Lint the whole song first

```bash
node main/tools/check-song.mjs song.mid --chart song-chart.json
```

This combines the chord, interval, phrasing and register rules into compiler-style
warnings, tagged with the skill they come from:

```
song.mid
  bar 25 beat 2  warning  climax   A is the phrase peak at bar 25, before the last third
  bar 9 beat 4   warning  register Piano F# sits above the melody B (first at bar 9)
0 error(s), 18 warning(s)
```

`song-chart.json` adds the per-bar symbols to the voicings:

```json
{ "chords": { "Bm7": [47, 54, 57, 62] }, "bars": ["Dadd9", "A/C#", "Bm7", "G"] }
```

It never edits. **Show the list to the user and ask which items to fix before
changing anything.** Warnings are style rules, not all of them should be fixed;
errors should be.

## 2. Audit the chart against the voicings

Keep the chart you composed from and run:

```bash
node main/tools/check-voicing.mjs chart.json
```

`chart.json` lists each symbol with the notes actually written:

```json
{ "chords": [
  { "symbol": "Bm7", "notes": [47, 54, 57, 62] },
  { "symbol": "A/C#", "notes": [49, 52, 57, 61] }
]}
```

Rules the tool enforces:

- root, 3rd and the tone named by the symbol (7th, 9th, 6th) must be present
- the 5th is optional; shell voicings are fine
- a slash chord's lowest note must be the named bass

When a chord is voiced as a triad, either add the missing tone or **rename the
chord**. `Gmaj7` voiced as G–B–D is `G`, not `Gmaj7`. A wrong label hides the
problem from the next review.

## 2. Audit the intervals

```bash
node main/tools/check-dissonance.mjs song.mid
```

It reports semitones, minor ninths above C3, seconds below C4 and thirds below C3.
Read every finding; explain or fix each one.

For each melodic track, run the monophonic check:

```bash
node main/tools/check-dissonance.mjs song.mid --monophonic Lead
```

Every overlap inside that track is reported as `overlap`, consonant or not: a
melody must not overlap its own next note. End the long note where the next one
starts. The same command with `--min-ticks 0` also shows the short clashes the
default threshold hides; treat a melody note that clashes with the harmony for
more than a sixteenth as a finding.

Known blind spots — do not assume these are clean:

- release tails: a note that ends in the score still rings in the render
- timbre: an inharmonic partial can sit between chord tones and sound out of tune
- anything the checker has no rule for

## 3. Listen to the render

```bash
node main/tools/render-wav.mjs song.mid song.wav
```

Listen with the chart in hand, and check specifically:

- the intro, bar by bar; it is the least masked part of the track
- every chord change under a sustained note or a long melody note
- the peak, and the last bar
- bells, glocks and pads: partials that do not fit the chord read as wrong notes

If something sounds foreign, find it in the score. If it is not in the score, it is
in the instrument, the release or the mix.

## 4. Re-open and compare

Open the saved MIDI again and compare it with the score you wrote from. The chart
gives the pitches; the composition (or the events you inserted) gives the durations
and velocities. A save path can trim same-pitch overlaps, so listen to the file, not
to the plan.

Unsupported symbols (anything `check-voicing` reports as `cannot parse chord symbol`)
must be checked by hand and listed in the report.

## 5. Report

State: what was checked, what was found, what was changed, and what you listened to.
If anything was changed, say that every check was re-run.

## Check

- [ ] `check-song` warnings shown to the user before any fix
- [ ] every symbol's defining tones sound (`check-voicing` clean)
- [ ] every interval finding fixed or explained (`check-dissonance`)
- [ ] no melodic track overlaps its own next note
- [ ] intro, chord changes, peak and outro listened to
- [ ] the saved file re-opened and compared with the chart
- [ ] after any fix, all checks re-run
