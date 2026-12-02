import { promises as fs } from "node:fs";
import path from "node:path";

// Default voice for every GM program (0-127). Kept as ranges so a family
// covers its instruments; override a single program in render.config.json
// instead of editing this file.
const PROGRAM_FAMILIES = [
  { from: 0, to: 7, voice: "piano" },
  { from: 8, to: 15, voice: "bell" },
  { from: 16, to: 23, voice: "organ" },
  { from: 24, to: 31, voice: "guitar" },
  { from: 32, to: 38, voice: "bass" },
  { from: 39, to: 39, voice: "sub" },
  { from: 40, to: 43, voice: "bowed" },
  { from: 44, to: 55, voice: "strings" },
  { from: 56, to: 63, voice: "brass" },
  { from: 64, to: 71, voice: "reed" },
  { from: 72, to: 79, voice: "flute" },
  { from: 80, to: 87, voice: "supersaw" },
  { from: 88, to: 103, voice: "pad" },
  { from: 104, to: 127, voice: "pluck" },
];

const DRUM_NOTES = [
  { notes: [35, 36], voice: "kick" },
  { notes: [37, 38, 40], voice: "snare" },
  { notes: [39], voice: "clap" },
  { notes: [41, 43, 45, 47], voice: "tom" },
  { notes: [42, 44], voice: "hat", open: false },
  { notes: [46], voice: "hat", open: true },
  { notes: [49, 51, 52, 55, 57], voice: "crash" },
  { notes: [54], voice: "tambourine" },
  { notes: [70, 73, 82], voice: "shaker" },
  { notes: [75, 76, 77], voice: "blip" },
];

export const DEFAULT_CONFIG = { programs: {}, drums: {} };

export const loadConfig = async (configPath) => {
  // Fall back to ./render.config.json when no explicit path is given, but only
  // if it exists; a missing default file is not an error.
  const target = configPath ?? path.resolve("render.config.json");
  if (!configPath) {
    try {
      await fs.access(target);
    } catch {
      return DEFAULT_CONFIG;
    }
  }
  try {
    const text = (await fs.readFile(target, "utf8")).replace(/^\uFEFF/, "");
    const raw = JSON.parse(text);
    return {
      programs: raw.programs && typeof raw.programs === "object" ? raw.programs : {},
      drums: raw.drums && typeof raw.drums === "object" ? raw.drums : {},
    };
  } catch (error) {
    throw new Error(`Cannot read render config ${target}: ${error.message}`);
  }
};

// Programs whose default voice is more specific than their family range.
const SPECIAL_PROGRAMS = { 7: "clav", 46: "harp" };

export const voiceForProgram = (program, config = DEFAULT_CONFIG) => {
  const override = config.programs[String(program)];
  if (typeof override === "string") return override;
  if (override && typeof override === "object" && typeof override.voice === "string") {
    return override.voice;
  }
  const special = SPECIAL_PROGRAMS[program];
  if (special) return special;
  const family = PROGRAM_FAMILIES.find((entry) => program >= entry.from && program <= entry.to);
  return family ? family.voice : "pluck";
};

export const drumForNote = (note, config = DEFAULT_CONFIG) => {
  const base = DRUM_NOTES.find((entry) => entry.notes.includes(note)) ?? null;
  const override = config.drums[String(note)];
  if (override == null) return base;
  if (typeof override === "string") {
    // Re-specifying the default name (e.g. "hat" for note 46) keeps the
    // default options such as open/closed.
    if (base && base.voice === override) return { ...base };
    return { voice: override };
  }
  if (override && typeof override === "object" && typeof override.voice === "string") {
    return { ...(base ?? {}), ...override };
  }
  return base;
};

export const tomFrequency = (note) => ({ 41: 90, 43: 110, 45: 130, 47: 150 })[note] ?? 110;
