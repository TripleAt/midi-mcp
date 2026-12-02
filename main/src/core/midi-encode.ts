import { writeMidi } from "midi-file";
import type { Midi } from "@tonejs/midi";

// @tonejs/midi's own encoder drops CC 127 (it loops to < 127) and writes pitch
// bend values without the 14-bit scaling its parser expects, so this module
// builds the event stream itself and hands it to midi-file (MIT).

type EncodedEvent = { absoluteTime: number; priority: number; event: Record<string, unknown> };

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

// Same order @tonejs/midi uses to map MIDI key-signature fifths to a key name.
const KEY_SIGNATURE_FIFTHS = [
  "Cb", "Gb", "Db", "Ab", "Eb", "Bb", "F", "C", "G", "D", "A", "E", "B", "F#", "C#",
];

const push = (
  list: EncodedEvent[],
  absoluteTime: number,
  priority: number,
  event: Record<string, unknown>
) => {
  list.push({ absoluteTime, priority, event });
};

const toTrack = (events: EncodedEvent[]) => {
  events.sort(
    (a, b) => a.absoluteTime - b.absoluteTime || a.priority - b.priority
  );
  let previous = 0;
  return events.map(({ absoluteTime, event }) => {
    const deltaTime = Math.max(0, absoluteTime - previous);
    previous = absoluteTime;
    return { ...event, deltaTime } as any;
  });
};

export const encodeMidi = (midi: Midi): Uint8Array => {
  const ppq = midi.header.ppq;

  const conductor: EncodedEvent[] = [];
  if (midi.header.name) {
    push(conductor, 0, 5, { meta: true, type: "trackName", text: midi.header.name });
  }
  for (const tempo of midi.header.tempos) {
    push(conductor, tempo.ticks, 4, {
      meta: true,
      type: "setTempo",
      microsecondsPerBeat: clamp(Math.round(60000000 / tempo.bpm), 1, 0xffffff),
    });
  }
  for (const signature of midi.header.timeSignatures) {
    push(conductor, signature.ticks, 4, {
      meta: true,
      type: "timeSignature",
      numerator: signature.timeSignature[0],
      denominator: signature.timeSignature[1],
      metronome: 24,
      thirtyseconds: 8,
    });
  }
  // @tonejs/midi keeps key signatures and free-text meta outside the track
  // model; carry them over so saving an imported file does not strip them.
  for (const signature of midi.header.keySignatures) {
    push(conductor, signature.ticks, 4, {
      meta: true,
      type: "keySignature",
      key: KEY_SIGNATURE_FIFTHS.indexOf(signature.key) - 7,
      scale: signature.scale === "minor" ? 1 : 0,
    });
  }
  for (const event of midi.header.meta) {
    push(conductor, event.ticks, 4, {
      meta: true,
      type: event.type,
      text: event.text,
    });
  }

  const tracks = midi.tracks.map((track) => {
    const channel = track.channel ?? 0;
    const events: EncodedEvent[] = [];
    const name = track.name;
    if (name) {
      push(events, 0, 0, { meta: true, type: "trackName", text: name });
    }
    const program = track.instrument?.number;
    if (program !== undefined) {
      push(events, 0, 0, {
        channel,
        type: "programChange",
        programNumber: clamp(Math.round(program), 0, 127),
      });
    }

    for (const note of track.notes) {
      push(events, note.ticks, 2, {
        channel,
        type: "noteOn",
        noteNumber: clamp(Math.round(note.midi), 0, 127),
        velocity: clamp(Math.round(note.velocity * 127), 1, 127),
      });
      // noteOff sorts before noteOn at the same tick, so a repeated pitch
      // retriggers cleanly instead of leaving a stuck note.
      push(events, note.ticks + note.durationTicks, 1, {
        channel,
        type: "noteOff",
        noteNumber: clamp(Math.round(note.midi), 0, 127),
        velocity: 0,
      });
    }

    for (const [number, list] of Object.entries(track.controlChanges)) {
      for (const cc of list) {
        push(events, cc.ticks, 2, {
          channel,
          type: "controller",
          controllerType: clamp(Math.round(Number(number)), 0, 127),
          value: clamp(Math.round(cc.value * 127), 0, 127),
        });
      }
    }

    for (const bend of track.pitchBends) {
      push(events, bend.ticks, 2, {
        channel,
        type: "pitchBend",
        value: clamp(Math.round(bend.value * 8192), -8192, 8191),
      });
    }

    const end = events.reduce((max, entry) => Math.max(max, entry.absoluteTime), 0);
    push(events, end, 9, { meta: true, type: "endOfTrack" });
    return events;
  });

  push(conductor, conductor.reduce((max, entry) => Math.max(max, entry.absoluteTime), 0), 9, {
    meta: true,
    type: "endOfTrack",
  });

  return new Uint8Array(
    writeMidi(
      {
        header: {
          format: 1,
          numTracks: tracks.length + 1,
          ticksPerBeat: ppq,
        },
        tracks: [toTrack(conductor), ...tracks.map(toTrack)],
      },
      { running: false }
    )
  );
};
