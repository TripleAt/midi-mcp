import { createMidiHandlers } from "../core/midi-handlers.js";
import { MidiRepository } from "../core/midi-repo.js";

const bodyText = (response: any) => response?.content?.[0]?.text ?? "";
const readJson = (text: string) => JSON.parse(text);

export const createMidiFile = async (composition?: string, output?: string) => {
  if (!composition) throw new Error("--composition is required");
  if (!output) throw new Error("--output is required");
  const handlers = createMidiHandlers(new MidiRepository());
  const response = await handlers.createMidi({
    projectId: "default",
    composition_file: composition,
    outputPath: output,
  });
  return bodyText(response);
};

export const inspectMidiFile = async (relativePath?: string) => {
  if (!relativePath) throw new Error("inspect requires a MIDI path");
  const handlers = createMidiHandlers(new MidiRepository());
  const opened = readJson(
    bodyText(await handlers.openMidi({ projectId: "default", relativePath }))
  );
  const timeline = readJson(bodyText(await handlers.getTimeline({ midiId: opened.midiId })));
  const tracks = readJson(bodyText(await handlers.getTracks({ midiId: opened.midiId })));
  return {
    path: opened.path,
    ppq: timeline.ppq,
    tempos: timeline.tempos,
    timeSignatures: timeline.timeSignatures,
    tracks,
  };
};

export const validateMidiFile = async (relativePath?: string) => {
  if (!relativePath) throw new Error("validate requires a MIDI path");
  const handlers = createMidiHandlers(new MidiRepository());
  const opened = readJson(
    bodyText(await handlers.openMidi({ projectId: "default", relativePath }))
  );
  return readJson(bodyText(await handlers.validate({ midiId: opened.midiId })));
};
