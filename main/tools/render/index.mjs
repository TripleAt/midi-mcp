import { promises as fs } from "node:fs";
import path from "node:path";
import midiPkg from "@tonejs/midi";
import { createVoices } from "./voices.mjs";
import { loadConfig, voiceForProgram, drumForNote, tomFrequency } from "./map.mjs";
import { mixdown } from "./mix.mjs";
import { encodeWav } from "./wav.mjs";

const { Midi } = midiPkg;

export const SR = 44100;

const PANS = { 0: 0.5, 1: 0.5, 2: 0.4, 3: 0.62, 4: 0.5, 5: 0.5, 6: 0.5, 7: 0.5, 9: 0.5 };

const DRUM_VOICES = new Set(["kick", "snare", "clap", "hat", "crash", "tom", "shaker", "blip", "tambourine"]);

const playDrum = (voices, drum, note, start, velocity, pan) => {
  if (!drum || !DRUM_VOICES.has(drum.voice)) return false;
  if (drum.voice === "tom") {
    voices.tom(tomFrequency(note), start, velocity, pan);
  } else if (drum.voice === "hat") {
    voices.hat(start, velocity, 0.56, Boolean(drum.open));
  } else if (drum.voice === "blip") {
    voices.blip(1200, start, velocity, pan);
  } else {
    voices[drum.voice](start, velocity, pan);
  }
  return true;
};

/**
 * Render a MIDI file to a stereo 16-bit WAV.
 * options.configPath: optional JSON with { programs: {[program]: voice}, drums: {[note]: voice} }
 */
export const renderMidiToWav = async (input, output, options = {}) => {
  const inputPath = path.resolve(input);
  const outputPath = output
    ? path.resolve(output)
    : inputPath.replace(/\.midi?$/i, "") + ".wav";
  const config = await loadConfig(options.configPath ? path.resolve(options.configPath) : null);

  const midi = new Midi(await fs.readFile(inputPath));
  const totalSeconds = midi.duration + 2;
  const frames = Math.ceil(totalSeconds * SR);
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);

  const panGains = (pan) => {
    const t = ((pan + 1) * Math.PI) / 4;
    return [Math.cos(t) * Math.SQRT2, Math.sin(t) * Math.SQRT2];
  };
  const write = (index, value, pan) => {
    if (index < 0 || index >= frames) return;
    const [gl, gr] = panGains(pan);
    left[index] += value * gl;
    right[index] += value * gr;
  };

  const voices = createVoices({ SR, frames, write });
  const unsupportedDrums = new Set();
  const unsupportedPrograms = new Map();

  for (const track of midi.tracks) {
    const channel = track.channel;
    const pan = PANS[channel] ?? 0.5;
    const program = track.instrument?.number ?? 0;
    const voiceName = channel === 9 ? null : voiceForProgram(program, config);
    const voice = voiceName && Object.hasOwn(voices, voiceName) ? voices[voiceName] : null;

    for (const note of track.notes) {
      const start = midi.header.ticksToSeconds(note.ticks);
      const frequency = 440 * Math.pow(2, (note.midi - 69) / 12);

      if (channel === 9) {
        const drum = drumForNote(note.midi, config);
        if (!playDrum(voices, drum, note.midi, start, note.velocity, pan)) {
          unsupportedDrums.add(note.midi);
        }
        continue;
      }

      if (typeof voice !== "function") {
        unsupportedPrograms.set(program, voiceName);
        continue;
      }
      voice(frequency, start, Math.max(0.05, note.duration), note.velocity, pan);
    }
  }

  const mixed = mixdown({ left, right, SR, seconds: totalSeconds });
  const warnings = [];
  if (unsupportedDrums.size > 0) {
    warnings.push(`no voice for percussion note(s): ${[...unsupportedDrums].sort((a, b) => a - b).join(", ")}`);
  }
  if (unsupportedPrograms.size > 0) {
    const list = [...unsupportedPrograms].map(([program, name]) => `${program} (${name})`).join(", ");
    warnings.push(`no voice for program(s): ${list}`);
  }
  if (mixed.peak === 0) {
    const detail = warnings.length > 0 ? ` ${warnings.join("; ")}` : "";
    const error = new Error(
      `the rendered WAV is silent. The MIDI may use instruments or percussion notes this renderer has no voice for.${detail}`
    );
    error.warnings = warnings;
    throw error;
  }

  const bytes = await encodeWav(outputPath, { ...mixed, SR });

  return {
    input: inputPath,
    output: outputPath,
    seconds: +totalSeconds.toFixed(1),
    bytes,
    peak: +mixed.peak.toFixed(3),
    warnings,
  };
};
