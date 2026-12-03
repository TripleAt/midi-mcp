// Finds sustained semitone clashes between voices and crowded intervals in the
// low register. Analysis only: no rendering, no file writes.

const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export const pitchName = (midi) =>
  `${SHARP_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;

export const DEFAULT_OPTIONS = {
  // null = an eighth note at the file's own PPQ.
  minOverlapTicks: null,
  // Seconds below C4 and thirds below C3 are muddy in close position.
  lowLimit: 60,
  lowThirdLimit: 48,
  ignoreTracks: [],
  // Tracks that must be single lines: any overlap within one is a finding,
  // consonant or not.
  monophonic: [],
  maxFindings: 200,
};const collectNotes = (midi, ignoreTracks) => {
  const notes = [];
  midi.tracks.forEach((track, index) => {
    // Channel 10 is percussion: pitch number picks the drum, not the harmony.
    if (ignoreTracks.includes(index) || track.channel === 9) return;
    for (const note of track.notes) {
      notes.push({
        trackIndex: index,
        track: track.name || `track ${index}`,
        midi: note.midi,
        start: note.ticks,
        end: note.ticks + note.durationTicks,
      });
    }
  });
  return notes.sort((a, b) => a.start - b.start || a.midi - b.midi);
};

// Bar/beat across time-signature changes. Mirrors ticksToBbt in
// main/src/core/midi-utils.ts so tool output matches the CLI and MCP tools.
const ticksToBbt = (midi, ticks) => {
  const ppq = midi.header.ppq;
  const timeSigs =
    midi.header.timeSignatures.length > 0
      ? [...midi.header.timeSignatures].sort((a, b) => a.ticks - b.ticks)
      : [{ ticks: 0, timeSignature: [4, 4] }];

  let currentTicks = 0;
  let bar = 1;

  const toBeat = (offset, ticksPerBeat) => ({
    beat: Math.floor(offset / ticksPerBeat) + 1,
    tick: Math.floor(offset % ticksPerBeat),
  });

  for (let i = 0; i < timeSigs.length; i++) {
    const [numerator, denominator] = timeSigs[i].timeSignature;
    const ticksPerBeat = Math.round((ppq * 4) / denominator);
    const ticksPerBar = ticksPerBeat * numerator;
    const nextTicks = i + 1 < timeSigs.length ? timeSigs[i + 1].ticks : Infinity;

    while (currentTicks + ticksPerBar <= nextTicks) {
      if (ticks < currentTicks + ticksPerBar) {
        return { bar, ...toBeat(ticks - currentTicks, ticksPerBeat) };
      }
      currentTicks += ticksPerBar;
      bar += 1;
    }
    if (ticks < nextTicks) {
      return { bar, ...toBeat(ticks - currentTicks, ticksPerBeat) };
    }
  }

  return { bar, beat: 1, tick: 0 };
};

/**
 * Compare every pair of overlapping notes on different (or the same) track.
 * Returns { findings, truncated }, where findings are sorted by start tick:
 *   { kind: "clash" | "low", bar, beat, tick, start, overlap, tracks, notes, interval }
 * `truncated` is true when maxFindings cut the list, keeping the earliest ones.
 */
export const analyze = (midi, options = {}) => {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const notes = collectNotes(midi, opts.ignoreTracks ?? []);
  const minOverlap = opts.minOverlapTicks ?? Math.round(midi.header.ppq / 2);
  const monophonic = new Set(opts.monophonic ?? []);
  const findings = [];

  for (let i = 0; i < notes.length; i++) {
    const a = notes[i];
    for (let j = i + 1; j < notes.length; j++) {
      const b = notes[j];
      // Notes are sorted by start, so once one begins after `a` ends, so does
      // every later note.
      if (b.start >= a.end) break;
      const overlap = Math.min(a.end, b.end) - Math.max(a.start, b.start);
      const start = Math.max(a.start, b.start);

      // A line that must be monophonic: any overlap is a placement error,
      // even when the two pitches are consonant (the default interval rules
      // would miss C + E).
      if (a.trackIndex === b.trackIndex && monophonic.has(a.track)) {
        findings.push({
          kind: "overlap",
          ...ticksToBbt(midi, start),
          start,
          overlap,
          tracks: [a.track, a.track],
          notes: [a.midi, b.midi],
          interval: Math.abs(a.midi - b.midi),
        });
        continue;
      }

      if (overlap < minOverlap) continue;

      const interval = Math.abs(a.midi - b.midi);
      if (interval === 0 || interval === 12) continue;

      // A minor 9th in the low register is usually a 7th chord's colour (the
      // 7th under the root), so only flag it when both voices are above the
      // low-third boundary (C3 by default).
      const lowest = Math.min(a.midi, b.midi);
      const clash =
        interval === 1 || (interval === 13 && lowest >= opts.lowThirdLimit);
      const low =
        !clash &&
        ((interval <= 2 && lowest < opts.lowLimit) ||
          (interval <= 4 && lowest < opts.lowThirdLimit));
      if (!clash && !low) continue;

      findings.push({
        kind: clash ? "clash" : "low",
        ...ticksToBbt(midi, start),
        start,
        overlap,
        tracks: [a.track, b.track],
        notes: [a.midi, b.midi],
        interval,
      });
    }
  }

  // Sort before capping so a limit still shows the earliest problems.
  findings.sort((left, right) => left.start - right.start);
  const truncated = findings.length > opts.maxFindings;
  return { findings: findings.slice(0, opts.maxFindings), truncated };
};

export const formatFindings = (findings) =>
  findings.map((finding) => {
    const [left, right] = finding.notes.map(
      (note, index) => `${finding.tracks[index]} ${pitchName(note)}`
    );
    const label = finding.kind === "clash" ? "clash" : finding.kind === "low" ? "low" : "overlap";
    return `bar ${finding.bar} beat ${finding.beat}  ${label}  ${left} + ${right}  (${finding.overlap} ticks)`;
  });
