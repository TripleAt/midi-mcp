// Finds sustained semitone clashes between voices and crowded intervals in the
// low register. Analysis only: no rendering, no file writes.

const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export const pitchName = (midi) =>
  `${SHARP_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;

export const DEFAULT_OPTIONS = {
  // A clash shorter than an eighth note is a passing tone, not a clash.
  minOverlapTicks: 240,
  // Seconds below C4 and thirds below C3 are muddy in close position.
  lowLimit: 60,
  lowThirdLimit: 48,
  ignoreTracks: [],
  maxFindings: 200,
};

const collectNotes = (midi, ignoreTracks) => {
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

const barGrid = (midi) => {
  const ppq = midi.header.ppq;
  const signature = midi.header.timeSignatures?.[0]?.timeSignature;
  const [numerator, denominator] = Array.isArray(signature) ? signature : [4, 4];
  const beatTicks = ppq * (4 / denominator);
  return { beatTicks, barTicks: beatTicks * numerator };
};

const position = (ticks, grid) => ({
  bar: Math.floor(ticks / grid.barTicks) + 1,
  beat: Math.floor((ticks % grid.barTicks) / grid.beatTicks) + 1,
});

/**
 * Compare every pair of overlapping notes on different (or the same) track.
 * Returns findings sorted by time:
 *   { kind: "clash" | "low", bar, beat, ticks, tracks, notes, interval }
 */
export const analyze = (midi, options = {}) => {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const notes = collectNotes(midi, opts.ignoreTracks ?? []);
  const grid = barGrid(midi);
  const findings = [];

  for (let i = 0; i < notes.length; i++) {
    const a = notes[i];
    for (let j = i + 1; j < notes.length; j++) {
      const b = notes[j];
      // Notes are sorted by start, so once one begins after `a` ends, so does
      // every later note.
      if (b.start >= a.end) break;
      const overlap = Math.min(a.end, b.end) - Math.max(a.start, b.start);
      if (overlap < opts.minOverlapTicks) continue;

      const interval = Math.abs(a.midi - b.midi);
      if (interval === 0 || interval === 12) continue;

      // A minor 9th in the low register is usually a 7th chord's colour (the
      // 7th under the root), so only flag it when both voices are above C3.
      const lowest = Math.min(a.midi, b.midi);
      const clash =
        interval === 1 || (interval === 13 && lowest >= opts.lowThirdLimit);
      const low =
        !clash &&
        ((interval <= 2 && lowest < opts.lowLimit) ||
          (interval <= 4 && lowest < opts.lowThirdLimit));
      if (!clash && !low) continue;

      const start = Math.max(a.start, b.start);
      findings.push({
        kind: clash ? "clash" : "low",
        ...position(start, grid),
        ticks: overlap,
        tracks: [a.track, b.track],
        notes: [a.midi, b.midi],
        interval,
      });
      if (findings.length >= opts.maxFindings) return findings;
    }
  }

  return findings;
};

export const formatFindings = (findings) =>
  findings.map((finding) => {
    const [left, right] = finding.notes.map(
      (note, index) => `${finding.tracks[index]} ${pitchName(note)}`
    );
    const label = finding.kind === "clash" ? "clash" : "low";
    return `bar ${finding.bar} beat ${finding.beat}  ${label}  ${left} + ${right}  (${finding.ticks} ticks)`;
  });
