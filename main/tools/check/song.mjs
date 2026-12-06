// Lints a finished song against the music-writing skills: chord symbols,
// intervals, melodic phrasing and the melody/accompaniment register.
// It reports; it never edits. The caller decides what to fix.
import { auditVoicing, parseChord } from "./voicing.mjs";
import { analyze } from "./dissonance.mjs";

export const DEFAULT_OPTIONS = {
  phraseBars: 4,
  melody: "Lead",
  // A note held at least a quarter must be a chord tone or an allowed tension.
  // null = a quarter note at the file's own PPQ.
  minHoldTicks: null,
  maxFindings: 300,
};

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const pitchClass = (midi) => ((midi % 12) + 12) % 12;
const noteName = (midi) => `${NOTE_NAMES[pitchClass(midi)]}${Math.floor(midi / 12) - 1}`;

const TENSIONS = {
  "": [2, 9, 11],
  add9: [2, 9, 11],
  "6": [2, 9, 11],
  maj9: [2, 6, 9, 11],
  maj7: [2, 6, 9],
  M7: [2, 6, 9],
  m7: [2, 5],
  m9: [2, 5],
  m11: [2, 5],
  "7": [1, 2, 3, 5, 6, 9],
  "9": [1, 2, 3, 5, 6, 9],
  "13": [1, 2, 3, 5, 6, 9],
  "7#9": [1, 2, 3, 5, 6, 9],
  "7b9": [1, 2, 3, 5, 6, 9],
  "7#11": [1, 2, 3, 5, 6, 9],
};

const SKILLS = {
  "melody/climax": "skills/melody-writing/SKILL.md#2-development",
  "melody/rest": "skills/melody-writing/SKILL.md#2-development",
  "melody/leap": "skills/melody-writing/SKILL.md#important",
  "melody/cadence": "skills/melody-writing/SKILL.md#3-cadence",
  "melody/hold": "skills/harmony-and-voicing/references/avoid-notes.md",
  "melody/monophonic": "skills/melody-writing/SKILL.md#4-write-it-with-midi-mcp",
  "harmony/voicing": "skills/review-and-revise/SKILL.md#1-audit-the-chart-against-the-voicings",
  "harmony/clash": "skills/harmony-and-voicing/references/avoid-notes.md",
  "arrangement/register": "skills/arrangement-and-instrumentation/SKILL.md",
  "chart/length": "skills/review-and-revise/SKILL.md#0-lint-the-whole-song-first",
};

// Bar boundaries across meter changes. Each entry is one bar with its absolute
// start/end, so positions and harmony lookup stay correct after a 3/4 or 6/8.
// chartBarCount > 0 means the chart states the song length: use exactly that
// many bars, even when the final bars are silent. Without a chart the song ends
// at the last note-off; padding the final bar would turn display silence into a
// musical rest.
const buildBars = (midi, chartBarCount = 0) => {
  const ppq = midi.header.ppq;
  const sigs =
    midi.header.timeSignatures.length > 0
      ? [...midi.header.timeSignatures].sort((a, b) => a.ticks - b.ticks)
      : [{ ticks: 0, timeSignature: [4, 4] }];
  const lastNote = Math.max(
    0,
    ...midi.tracks.flatMap((track) => track.notes.map((n) => n.ticks + n.durationTicks))
  );
  const explicit = chartBarCount > 0;
  const songEnd = Math.max(1, lastNote);
  const bars = [];
  let tick = 0;
  let index = 0;

  for (let i = 0; i < sigs.length; i++) {
    const [numerator, denominator] = sigs[i].timeSignature;
    const beatTicks = Math.round((ppq * 4) / denominator);
    const barTicks = beatTicks * numerator;
    const nextMeter = sigs[i + 1]?.ticks ?? Infinity;
    // Inside the stated chart every bar is complete, even an empty final bar.
    // Outside it (or with no chart) the song ends at the last note-off, so the
    // padding at the end of a bar is not counted as a rest.
    while (tick < nextMeter && (tick < songEnd || (explicit && index < chartBarCount))) {
      const inChart = explicit && index < chartBarCount;
      const barEnd = Math.min(tick + barTicks, nextMeter);
      const end = inChart ? barEnd : Math.min(barEnd, songEnd);
      if (end <= tick) break;
      bars.push({ bar: index, start: tick, end, barTicks, beatTicks, beats: numerator });
      tick = end;
      index += 1;
    }
  }
  return bars;
};

const chartView = (chart) => {
  const voicings = {};
  if (Array.isArray(chart?.chords)) {
    for (const entry of chart.chords) voicings[entry.symbol] = entry.notes;
  } else if (chart?.chords && typeof chart.chords === "object") {
    Object.assign(voicings, chart.chords);
  }
  const bars = Array.isArray(chart?.bars) ? chart.bars : [];
  return { voicings, bars };
};

const finalize = (findings, maxFindings) => {
  findings.sort((a, b) => a.bar - b.bar || a.beat - b.beat || a.rule.localeCompare(b.rule));
  const errors = findings.filter((finding) => finding.severity === "error").length;
  return {
    findings: findings.slice(0, maxFindings),
    truncated: findings.length > maxFindings,
    total: findings.length,
    errors,
    warnings: findings.length - errors,
  };
};

export const auditSong = (midi, chart, options = {}) => {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const { voicings, bars } = chartView(chart);
  const timeline = buildBars(midi, bars.length);
  const minHold = opts.minHoldTicks ?? midi.header.ppq;
  const findings = [];

  const barEntry = (ticks) => {
    const found = timeline.find((entry) => ticks >= entry.start && ticks < entry.end);
    if (found) return found;
    // Safety net: continue the last bar's grid instead of reporting a stray
    // tick as "bar N, beat 5".
    const last = timeline[timeline.length - 1];
    const step = last.barTicks;
    const barsAfter = Math.floor((ticks - last.end) / step) + 1;
    const start = last.end + (barsAfter - 1) * step;
    return {
      bar: last.bar + barsAfter,
      start,
      end: start + step,
      barTicks: step,
      beatTicks: last.beatTicks,
      beats: last.beats,
    };
  };
  const at = (ticks) => {
    const entry = barEntry(ticks);
    return {
      bar: entry.bar + 1,
      beat: Math.floor((ticks - entry.start) / entry.beatTicks) + 1,
    };
  };
  const add = (rule, severity, ticks, message) => {
    if (!ticks && ticks !== 0) return;
    findings.push({ rule, severity, ...at(ticks), message, skill: SKILLS[rule] });
  };

  if (bars.length > 0 && timeline.length > bars.length) {
    const firstExtra = timeline[bars.length];
    add(
      "chart/length",
      "warning",
      firstExtra.start,
      `the MIDI continues past the ${bars.length}-bar chart (bar ${firstExtra.bar + 1}); harmony is unknown there`
    );
  }

  const symbolAt = (bar) => bars[bar] ?? null;
  const chordInfo = (bar) => {
    const symbol = symbolAt(bar);
    if (!symbol) return null;
    const parsed = parseChord(symbol);
    // Chord tones come from the symbol, not from the voicing: the fifth may be
    // deliberately omitted from the accompaniment and is still a chord tone.
    const tones = new Set(
      parsed
        ? parsed.quality.intervals.map((interval) => (parsed.rootPc + interval) % 12)
        : (voicings[symbol] ?? []).map(pitchClass)
    );
    return { symbol, parsed, tones };
  };
  const allowed = (symbol, pitch) => {
    if (!symbol) return true;
    const parsed = parseChord(symbol);
    if (!parsed) return true;
    const tones = parsed.quality.intervals.map((interval) => (parsed.rootPc + interval) % 12);
    if (tones.includes(pitchClass(pitch))) return true;
    const offset = ((pitchClass(pitch) - parsed.rootPc) % 12 + 12) % 12;
    return (TENSIONS[parsed.name] ?? []).includes(offset);
  };

  // 1. Chord symbols against their voicings.
  for (const symbol of new Set(bars)) {
    const notes = voicings[symbol];
    const firstBar = bars.indexOf(symbol);
    const where = firstBar >= 0 ? timeline[firstBar]?.start ?? 0 : 0;
    if (!Array.isArray(notes) || notes.length === 0) {
      add("harmony/voicing", "error", where, `${symbol} has no voicing in the chart`);
      continue;
    }
    for (const finding of auditVoicing(symbol, notes)) {
      add("harmony/voicing", "error", where, `${symbol}: ${finding.message}`);
    }
  }

  // 2. Interval clashes between tracks (uncapped, so the song cap is the only cap).
  for (const finding of analyze(midi, { maxFindings: Number.MAX_SAFE_INTEGER }).findings) {
    add(
      "harmony/clash",
      "error",
      finding.start,
      `${finding.kind}: ${finding.tracks[0]} ${noteName(finding.notes[0])} + ${finding.tracks[1]} ${noteName(finding.notes[1])} (${finding.overlap} ticks)`
    );
  }

  // 3. Melody rules.
  const melody = midi.tracks.find((track) => track.name === opts.melody);
  if (!melody) {
    add("melody/monophonic", "error", 0, `melody track "${opts.melody}" not found`);
    return finalize(findings, opts.maxFindings);
  }
  const notes = [...melody.notes].sort((a, b) => a.ticks - b.ticks);

  // 3a. A melody is one line.
  for (let i = 0; i < notes.length; i++) {
    for (let j = i + 1; j < notes.length; j++) {
      if (notes[j].ticks >= notes[i].ticks + notes[i].durationTicks) break;
      add(
        "melody/monophonic",
        "error",
        notes[j].ticks,
        `${noteName(notes[i].midi)} (${notes[i].durationTicks}) overlaps ${noteName(notes[j].midi)}`
      );
    }
  }

  // 3b. Phrase shape. The chart is the musical length: its phrases end at the
  // chart boundary even when the MIDI has notes beyond it, so a stray note
  // outside the chart cannot change an in-chart phrase. Anything outside the
  // chart is a separate region.
  const eighth = midi.header.ppq / 2;
  const phraseRanges = [];
  if (bars.length > 0) {
    for (let p = 0; p < bars.length; p += opts.phraseBars) {
      phraseRanges.push([p, bars.length - 1]);
    }
    for (let p = bars.length; p < timeline.length; p += opts.phraseBars) {
      phraseRanges.push([p, timeline.length - 1]);
    }
  } else {
    for (let p = 0; p < timeline.length; p += opts.phraseBars) {
      phraseRanges.push([p, timeline.length - 1]);
    }
  }
  for (const [p, regionEnd] of phraseRanges) {
    const first = timeline[p];
    const lastBar = timeline[Math.min(p + opts.phraseBars - 1, regionEnd)];
    const phraseStart = first.start;
    const phraseEnd = lastBar.end;
    const inside = notes.filter((n) => n.ticks >= phraseStart && n.ticks < phraseEnd);
    if (inside.length === 0) continue;

    const top = Math.max(...inside.map((n) => n.midi));
    const peaks = inside.filter((n) => n.midi === top);
    // "Last third" is a fraction of the phrase span, not a fixed two bars:
    // meter changes and --phrase-bars 8 must both work.
    const phraseSpan = phraseEnd - phraseStart;
    if (peaks[0].ticks - phraseStart < phraseSpan * (2 / 3)) {
      add(
        "melody/climax",
        "warning",
        peaks[0].ticks,
        `${noteName(top)} is the phrase peak at bar ${barEntry(peaks[0].ticks).bar + 1}, before the last third`
      );
    }
    if (peaks.length > 1) {
      add("melody/climax", "warning", peaks[1].ticks, `${noteName(top)} appears ${peaks.length} times in the phrase`);
    }

    // Rests: count notes that started before the phrase but still sound in it.
    const sounding = notes
      .filter((n) => n.ticks < phraseEnd && n.ticks + n.durationTicks > phraseStart)
      .map((n) => ({
        start: Math.max(n.ticks, phraseStart),
        end: Math.min(n.ticks + n.durationTicks, phraseEnd),
      }))
      .sort((a, b) => a.start - b.start);
    let rests = 0;
    let cursor = phraseStart;
    for (const span of sounding) {
      if (span.start - cursor >= eighth) rests += 1;
      cursor = Math.max(cursor, span.end);
    }
    if (phraseEnd - cursor >= eighth) rests += 1;
    if (rests === 0) add("melody/rest", "warning", phraseStart, "no eighth rest in the phrase");

    for (let i = 0; i + 1 < inside.length; i++) {
      const delta = inside[i + 1].midi - inside[i].midi;
      if (Math.abs(delta) < 8 || i + 2 >= inside.length) continue;
      const next = inside[i + 2].midi - inside[i + 1].midi;
      if (next === 0 || Math.abs(next) > 2 || Math.sign(next) === Math.sign(delta)) {
        add(
          "melody/leap",
          "warning",
          inside[i].ticks,
          `${noteName(inside[i].midi)} -> ${noteName(inside[i + 1].midi)} (${Math.abs(delta)} semitones) is not answered by a step`
        );
      }
    }

    const last = inside[inside.length - 1];
    const info = chordInfo(barEntry(last.ticks).bar);
    if (info && !info.tones.has(pitchClass(last.midi))) {
      add("melody/cadence", "warning", last.ticks, `phrase ends on ${noteName(last.midi)} over ${info.symbol}, not a chord tone`);
    }
  }

  // 3c. Held notes: accumulate the time under one harmony, so a barline does
  // not split a suspension below the threshold, and check every chord crossed.
  for (const n of notes) {
    if (n.durationTicks < minHold) continue;
    let runSymbol = null;
    let runOverlap = 0;
    let runStart = 0;
    const flush = () => {
      if (runSymbol !== null && runOverlap >= minHold && !allowed(runSymbol, n.midi)) {
        add(
          "melody/hold",
          "error",
          runStart,
          `${noteName(n.midi)} held ${runOverlap} ticks over ${runSymbol} (avoid note)`
        );
      }
    };
    for (const entry of timeline) {
      if (entry.end <= n.ticks || entry.start >= n.ticks + n.durationTicks) continue;
      const symbol = symbolAt(entry.bar);
      const overlap = Math.min(n.ticks + n.durationTicks, entry.end) - Math.max(n.ticks, entry.start);
      if (symbol !== runSymbol) {
        flush();
        runSymbol = symbol;
        runOverlap = 0;
        runStart = Math.max(n.ticks, entry.start);
      }
      runOverlap += overlap;
    }
    flush();
  }

  // 4. The melody should stay above the accompaniment. Report the first bar
  // per track instead of every bar, so the list stays readable.
  const accompaniment = midi.tracks.filter(
    (track) => track.channel !== 9 && track.name !== opts.melody && track.name !== "Glock"
  );
  const overlapOf = (note, entry) =>
    Math.min(note.ticks + note.durationTicks, entry.end) - Math.max(note.ticks, entry.start);
  for (const track of accompaniment) {
    let firstBar = null;
    let highNote = null;
    let melodyTop = 0;
    for (const entry of timeline) {
      const melodyNotes = notes.filter((n) => overlapOf(n, entry) > 0);
      if (melodyNotes.length === 0) continue;
      const top = Math.max(...melodyNotes.map((n) => n.midi));
      const high = track.notes
        .filter(
          (n) =>
            overlapOf(n, entry) > 0 &&
            n.velocity >= 0.2 &&
            // The rule is about the highest *sustained* line; a fast arp above
            // the melody is a sparkle, not the lead.
            n.durationTicks >= midi.header.ppq
        )
        .sort((a, b) => b.midi - a.midi)[0];
      if (high && high.midi >= top + 3 && firstBar === null) {
        firstBar = entry.bar;
        highNote = high;
        melodyTop = top;
      }
    }
    if (firstBar !== null) {
      add(
        "arrangement/register",
        "warning",
        highNote.ticks,
        `${track.name} ${noteName(highNote.midi)} sits above the melody ${noteName(melodyTop)} (first at bar ${firstBar + 1})`
      );
    }
  }

  return finalize(findings, opts.maxFindings);
};
