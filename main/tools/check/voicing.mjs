// Audits a chord chart against the voicings actually written: does each
// symbol's defining tones sound, and does a slash chord have its named bass?
// The interval checker cannot see this — it only compares pitches.

const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const LETTERS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export const pitchName = (pc) => SHARP_NAMES[((pc % 12) + 12) % 12];

const parseNote = (text) => {
  const match = /^([A-G])([#b]?)$/.exec(text);
  if (!match) return null;
  const base = LETTERS[match[1]];
  const accidental = match[2] === "#" ? 1 : match[2] === "b" ? -1 : 0;
  return ((base + accidental) % 12 + 12) % 12;
};

// Offsets from the root, and the offsets a voicing must contain. The 5th is
// optional (rootless and shell voicings are legitimate); the tone that names
// the chord is not.
const QUALITIES = {
  "": { third: 4, intervals: [0, 4, 7], required: [0, 4], names: { 0: "root", 4: "3rd" } },
  m: { intervals: [0, 3, 7], required: [0, 3], names: { 0: "root", 3: "3rd" } },
  "7": { intervals: [0, 4, 7, 10], required: [0, 4, 10], names: { 0: "root", 4: "3rd", 10: "7th" } },
  maj7: { intervals: [0, 4, 7, 11], required: [0, 4, 11], names: { 0: "root", 4: "3rd", 11: "7th" } },
  M7: { intervals: [0, 4, 7, 11], required: [0, 4, 11], names: { 0: "root", 4: "3rd", 11: "7th" } },
  m7: { intervals: [0, 3, 7, 10], required: [0, 3, 10], names: { 0: "root", 3: "3rd", 10: "7th" } },
  m7b5: { intervals: [0, 3, 6, 10], required: [0, 3, 10], names: { 0: "root", 3: "3rd", 10: "7th" } },
  dim: { intervals: [0, 3, 6], required: [0, 3], names: { 0: "root", 3: "3rd" } },
  dim7: { intervals: [0, 3, 6, 9], required: [0, 3, 9], names: { 0: "root", 3: "3rd", 9: "7th" } },
  add9: { intervals: [0, 4, 7, 2], required: [0, 4, 2], names: { 0: "root", 4: "3rd", 2: "9th" } },
  "6": { intervals: [0, 4, 7, 9], required: [0, 4, 9], names: { 0: "root", 4: "3rd", 9: "6th" } },
  m6: { intervals: [0, 3, 7, 9], required: [0, 3, 9], names: { 0: "root", 3: "3rd", 9: "6th" } },
  sus4: { intervals: [0, 5, 7], required: [0, 5], names: { 0: "root", 5: "4th" } },
  sus2: { intervals: [0, 2, 7], required: [0, 2], names: { 0: "root", 2: "2nd" } },
  "9": { intervals: [0, 4, 7, 10, 2], required: [0, 4, 10, 2], names: { 0: "root", 4: "3rd", 10: "7th", 2: "9th" } },
  m9: { intervals: [0, 3, 7, 10, 2], required: [0, 3, 10, 2], names: { 0: "root", 3: "3rd", 10: "7th", 2: "9th" } },
  maj9: { intervals: [0, 4, 7, 11, 2], required: [0, 4, 11, 2], names: { 0: "root", 4: "3rd", 11: "7th", 2: "9th" } },
  m11: { intervals: [0, 3, 7, 10, 5], required: [0, 3, 10, 5], names: { 0: "root", 3: "3rd", 10: "7th", 5: "11th" } },
  "7#9": { intervals: [0, 4, 7, 10, 3], required: [0, 4, 10, 3], names: { 0: "root", 4: "3rd", 10: "7th", 3: "#9" } },
  "7b9": { intervals: [0, 4, 7, 10, 1], required: [0, 4, 10, 1], names: { 0: "root", 4: "3rd", 10: "7th", 1: "b9" } },
  "7#11": { intervals: [0, 4, 7, 10, 6], required: [0, 4, 10, 6], names: { 0: "root", 4: "3rd", 10: "7th", 6: "#11" } },
  "13": { intervals: [0, 4, 7, 10, 9], required: [0, 4, 10, 9], names: { 0: "root", 4: "3rd", 10: "7th", 9: "13th" } },
};

export const parseChord = (symbol) => {
  const slash = symbol.split("/");
  if (slash.length > 2) return null;
  const match = /^([A-G][#b]?)(.*)$/.exec(slash[0].trim());
  if (!match) return null;
  const rootPc = parseNote(match[1]);
  // Own properties only: "Cconstructor" must not resolve to a prototype member.
  const quality = Object.hasOwn(QUALITIES, match[2]) ? QUALITIES[match[2]] : null;
  if (rootPc === null || !quality) return null;
  const bassPc = slash.length === 2 ? parseNote(slash[1].trim()) : null;
  if (slash.length === 2 && bassPc === null) return null;
  return { rootPc, quality, bassPc, name: match[2] };
};

/**
 * findings: [{ symbol, kind: "missing" | "bass", degree?, pc?, note? }]
 * The 5th is optional; root, 3rd and the tone named by the symbol are not.
 */
export const auditVoicing = (symbol, notes) => {
  const parsed = parseChord(symbol);
  if (!parsed) return [{ symbol, kind: "symbol", message: `cannot parse chord symbol` }];
  if (!Array.isArray(notes) || notes.length === 0) {
    return [{ symbol, kind: "voicing", message: "voicing is empty" }];
  }

  const findings = [];
  const { rootPc, quality, bassPc } = parsed;
  const pcs = new Set(notes.map((note) => ((note - rootPc) % 12 + 12) % 12));

  for (const offset of quality.required) {
    if (pcs.has(offset)) continue;
    const pc = (rootPc + offset) % 12;
    findings.push({
      symbol,
      kind: "missing",
      degree: quality.names[offset],
      pc,
      message: `${quality.names[offset]} (${pitchName(pc)}) is not in the voicing`,
    });
  }

  if (bassPc !== null) {
    const lowest = Math.min(...notes);
    const lowestPc = ((lowest % 12) + 12) % 12;
    if (lowestPc !== bassPc) {
      findings.push({
        symbol,
        kind: "bass",
        pc: lowestPc,
        message: `lowest note is ${pitchName(lowestPc)}, but the symbol asks for ${pitchName(bassPc)}`,
      });
    }
  }

  return findings;
};

export const auditChart = (chart) => {
  const entries = Array.isArray(chart?.chords) ? chart.chords : [];
  const findings = [];
  for (const entry of entries) {
    findings.push(...auditVoicing(entry.symbol, entry.notes));
  }
  return findings;
};

export const formatFindings = (findings) =>
  findings.map((finding) => `${finding.symbol}: ${finding.message}`);
