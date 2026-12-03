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
  maj9: [2, 9, 11],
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
  climax: "skills/melody-writing/SKILL.md#2-development",
  rest: "skills/melody-writing/SKILL.md#2-development",
  leap: "skills/melody-writing/SKILL.md#important",
  cadence: "skills/melody-writing/SKILL.md#3-cadence",
  hold: "skills/harmony-and-voicing/references/avoid-notes.md",
  monophonic: "skills/melody-writing/SKILL.md#4-write-it-with-midi-mcp",
  voicing: "skills/review-and-revise/SKILL.md#1-audit-the-chart-against-the-voicings",
  clash: "skills/harmony-and-voicing/references/avoid-notes.md",
  register: "skills/arrangement-and-instrumentation/SKILL.md",
};

const GRID = (midi) => {
  const [numerator, denominator] = midi.header.timeSignatures?.[0]?.timeSignature ?? [4, 4];
  const beatTicks = Math.round(midi.header.ppq * (4 / denominator));
  const barTicks = beatTicks * numerator;
  return { beatTicks, barTicks, beats: numerator };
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

export const auditSong = (midi, chart, options = {}) => {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const { voicings, bars } = chartView(chart);
  const { beatTicks, barTicks, beats } = GRID(midi);
  const minHold = opts.minHoldTicks ?? midi.header.ppq;
  const findings = [];

  const at = (ticks) => ({
    bar: Math.floor(ticks / barTicks) + 1,
    beat: Math.floor((ticks % barTicks) / beatTicks) + 1,
  });
  const push = (rule, severity, ticks, message) =>
    findings.push({ rule, severity, ...at(ticks), message, skill: SKILLS[rule] });

  const chordAt = (bar) => bars[bar] ?? null;
  const chordInfo = (bar) => {
    const symbol = chordAt(bar);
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
  const isAllowed = (bar, midiNote) => {
    const info = chordInfo(bar);
    if (!info) return true;
    if (info.tones.has(pitchClass(midiNote))) return true;
    if (!info.parsed) return true;
    const offset = ((pitchClass(midiNote) - info.parsed.rootPc) % 12 + 12) % 12;
    return (TENSIONS[info.parsed.name] ?? []).includes(offset);
  };

  // 1. Chord symbols against their voicings.
  if (bars.length > 0) {
    for (const symbol of new Set(bars)) {
      const notes = voicings[symbol];
      if (!Array.isArray(notes) || notes.length === 0) {
        findings.push({
          rule: "voicing",
          severity: "error",
          bar: 1,
          beat: 1,
          message: `${symbol} has no voicing in the chart`,
          skill: SKILLS.voicing,
        });
        continue;
      }
      for (const finding of auditVoicing(symbol, notes)) {
        findings.push({
          rule: "voicing",
          severity: "error",
          bar: 1,
          beat: 1,
          message: finding.message,
          skill: SKILLS.voicing,
        });
      }
    }
  }

  // 2. Interval clashes between tracks.
  for (const finding of analyze(midi, {}).findings) {
    push(
      "clash",
      "error",
      finding.start,
      `${finding.kind}: ${finding.tracks[0]} ${noteName(finding.notes[0])} + ${finding.tracks[1]} ${noteName(finding.notes[1])} (${finding.overlap} ticks)`
    );
  }

  // 3. Melody rules.
  const melody = midi.tracks.find((track) => track.name === opts.melody);
  if (!melody) {
    findings.push({
      rule: "monophonic",
      severity: "error",
      bar: 1,
      beat: 1,
      message: `melody track "${opts.melody}" not found`,
      skill: SKILLS.monophonic,
    });
    return findings;
  }
  const notes = [...melody.notes].sort((a, b) => a.ticks - b.ticks);

  // 3a. A melody is one line.
  for (let i = 0; i < notes.length; i++) {
    for (let j = i + 1; j < notes.length; j++) {
      if (notes[j].ticks >= notes[i].ticks + notes[i].durationTicks) break;
      push(
        "monophonic",
        "error",
        notes[j].ticks,
        `${noteName(notes[i].midi)} (${notes[i].durationTicks}) overlaps ${noteName(notes[j].midi)}`
      );
    }
  }

  // 3b. Phrase shape.
  const eighth = midi.header.ppq / 2;
  const phrases = bars.length === 0 ? 0 : Math.ceil(bars.length / opts.phraseBars);
  for (let p = 0; p < phrases; p++) {
    const from = p * opts.phraseBars;
    const to = from + opts.phraseBars;
    const phrase = notes.filter(
      (n) => n.ticks >= from * barTicks && n.ticks < to * barTicks
    );
    if (phrase.length === 0) continue;

    const top = Math.max(...phrase.map((n) => n.midi));
    const peaks = phrase.filter((n) => n.midi === top);
    const firstBar = Math.floor(peaks[0].ticks / barTicks) - from;
    const lastThird = opts.phraseBars - 2;
    if (firstBar < lastThird) {
      push(
        "climax",
        "warning",
        peaks[0].ticks,
        `${noteName(top)} is the phrase peak at bar ${from + firstBar + 1}, before the last third`
      );
    }
    if (peaks.length > 1) {
      push(
        "climax",
        "warning",
        peaks[1].ticks,
        `${noteName(top)} appears ${peaks.length} times in the phrase`
      );
    }

    let rests = 0;
    let cursor = from * barTicks;
    for (const n of phrase) {
      if (n.ticks - cursor >= eighth) rests += 1;
      cursor = Math.max(cursor, n.ticks + n.durationTicks);
    }
    if (to * barTicks - cursor >= eighth) rests += 1;
    if (rests === 0) {
      push("rest", "warning", phrase[0].ticks, "no eighth rest in the phrase");
    }

    for (let i = 0; i + 1 < phrase.length; i++) {
      const delta = phrase[i + 1].midi - phrase[i].midi;
      if (Math.abs(delta) < 8 || i + 2 >= phrase.length) continue;
      const next = phrase[i + 2].midi - phrase[i + 1].midi;
      if (Math.abs(next) > 2 || Math.sign(next) === Math.sign(delta)) {
        push(
          "leap",
          "warning",
          phrase[i].ticks,
          `${noteName(phrase[i].midi)} -> ${noteName(phrase[i + 1].midi)} (${Math.abs(delta)} semitones) is not answered by a step`
        );
      }
    }

    const last = phrase[phrase.length - 1];
    const lastBar = Math.floor(last.ticks / barTicks);
    const info = chordInfo(lastBar);
    if (info && !info.tones.has(pitchClass(last.midi))) {
      push(
        "cadence",
        "warning",
        last.ticks,
        `phrase ends on ${noteName(last.midi)} over ${info.symbol}, not a chord tone`
      );
    }
  }

  // 3c. Held notes must fit every chord they sound over, not only the bar where
  // they start: a suspension can become an avoid note under the next chord.
  for (const n of notes) {
    if (n.durationTicks < minHold) continue;
    const firstBar = Math.floor(n.ticks / barTicks);
    const lastBar = Math.floor((n.ticks + n.durationTicks - 1) / barTicks);
    for (let bar = firstBar; bar <= lastBar; bar++) {
      const from = bar * barTicks;
      const to = from + barTicks;
      const overlap = Math.min(n.ticks + n.durationTicks, to) - Math.max(n.ticks, from);
      if (overlap < minHold) continue;
      if (isAllowed(bar, n.midi)) continue;
      const symbol = chordInfo(bar)?.symbol ?? "?";
      push(
        "hold",
        "error",
        Math.max(n.ticks, from),
        `${noteName(n.midi)} held ${overlap} ticks over ${symbol} (avoid note)`
      );
    }
  }

  // 4. The melody should stay above the accompaniment. Report the first bar
  // per track instead of every bar, so the list stays readable.
  const accompaniment = midi.tracks.filter(
    (track) => track.channel !== 9 && track.name !== opts.melody && track.name !== "Glock"
  );
  for (const track of accompaniment) {
    let firstBar = null;
    let highNote = null;
    let melodyTop = 0;
    for (let bar = 0; bar < bars.length; bar++) {
      const from = bar * barTicks;
      const to = from + barTicks;
      const melodyNotes = notes.filter((n) => n.ticks >= from && n.ticks < to);
      if (melodyNotes.length === 0) continue;
      const top = Math.max(...melodyNotes.map((n) => n.midi));
      const high = track.notes
        .filter((n) => n.ticks >= from && n.ticks < to && n.velocity >= 0.2)
        .sort((a, b) => b.midi - a.midi)[0];
      if (high && high.midi >= top + 3 && firstBar === null) {
        firstBar = bar;
        highNote = high;
        melodyTop = top;
      }
    }
    if (firstBar !== null) {
      push(
        "register",
        "warning",
        highNote.ticks,
        `${track.name} ${noteName(highNote.midi)} sits above the melody ${noteName(melodyTop)} (first at bar ${firstBar + 1})`
      );
    }
  }

  findings.sort((a, b) => a.bar - b.bar || a.beat - b.beat || a.rule.localeCompare(b.rule));
  // Counts and failure status must come from the complete list; the cap only
  // limits what is displayed.
  const errors = findings.filter((finding) => finding.severity === "error").length;
  const warnings = findings.length - errors;
  return {
    findings: findings.slice(0, opts.maxFindings),
    truncated: findings.length > opts.maxFindings,
    total: findings.length,
    errors,
    warnings,
  };
};
