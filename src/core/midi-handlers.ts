import { promises as fs } from "fs";
import path from "path";
import midiPkg from "@tonejs/midi";
import type { Midi } from "@tonejs/midi";
import { MidiRepository } from "./midi-repo.js";
import {
  safeUpdateHeader,
  serialize,
  ok,
  requirePath,
  requireOne,
  inRange,
  matchFilter,
  getNoteChannel,
  getCcChannel,
  getPitchBendChannel,
  getControlChanges,
  normalizeCcValue,
  defaultTimeSignatures,
  getGmInstrumentName,
  gridToTicks,
  bbtToTicks,
  ticksToBbt,
  buildScale,
  constrainNote,
  collectIssues,
  filterNotes,
  filterCc,
  filterPitchBends,
  resolveOverlappingNotes,
} from "./midi-utils.js";
import { encodeMidi } from "./midi-encode.js";
import {
  CompositionSchema,
  NoteEventShortcutSchema,
  type TimelineChangeSchema,
} from "./tool-schemas.js";
import type { z } from "zod";

const { Midi: MidiCtor } = midiPkg as unknown as {
  Midi: typeof import("@tonejs/midi").Midi;
};

const sameBytes = (a: Uint8Array, b: Uint8Array) => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
};

const normalizeNoteForInsert = (midi: Midi, note: any) => {
  const header = midi.header;
  const normalized: any = { ...note };

  if (normalized.ticks === undefined && normalized.time !== undefined) {
    normalized.ticks = Math.max(0, Math.round(header.secondsToTicks(normalized.time)));
  }

  // Seconds-based durations must be converted between the note's own start and
  // end, otherwise a tempo change inside the note stretches the result.
  const secondsToDurationTicks = (seconds: number) => {
    const startTicks = normalized.ticks ?? 0;
    const startSeconds =
      normalized.time !== undefined
        ? normalized.time
        : header.ticksToSeconds(startTicks);
    const endTicks = header.secondsToTicks(startSeconds + seconds);
    return Math.max(1, Math.round(endTicks - startTicks));
  };

  if (normalized.durationTicks === undefined) {
    if (normalized.durationSeconds !== undefined) {
      normalized.durationTicks = secondsToDurationTicks(normalized.durationSeconds);
    } else if (normalized.duration !== undefined) {
      const treatAsSeconds =
        normalized.time !== undefined || !Number.isInteger(normalized.duration);
      if (treatAsSeconds) {
        normalized.durationTicks = secondsToDurationTicks(normalized.duration);
      } else {
        normalized.durationTicks = Math.max(1, Math.round(normalized.duration));
      }
    }
  }

  return normalized;
};

const addEventToTrack = (track: any, ev: any) => {
  if (ev.type === "note") {
    const midi = ev.midi ?? ev.noteNumber;
    const durationTicks = ev.durationTicks ?? ev.duration;
    track.addNote({
      midi,
      ticks: ev.ticks,
      durationTicks,
      velocity: ev.velocity ?? 0.8,
    });
    return;
  }
  if (ev.type === "cc") {
    track.addCC({
      number: ev.number,
      value: normalizeCcValue(ev.value),
      ticks: ev.ticks,
    });
    return;
  }
  track.addPitchBend({
    value: ev.value,
    ticks: ev.ticks,
  });
};

const upsertByTicks = <T extends { ticks: number }>(
  existing: readonly T[],
  updates: readonly T[]
): T[] => {
  const merged = new Map<number, T>();
  for (const item of existing) merged.set(item.ticks, { ...item });
  for (const item of updates) merged.set(item.ticks, { ...item });
  return [...merged.values()].sort((a, b) => a.ticks - b.ticks);
};

const toEventList = (
  getTrack: (midi: Midi, trackId: number) => any,
  midi: Midi,
  trackId: number,
  range?: { startTicks?: number; endTicks?: number },
  filter?: {
    types?: Array<"note" | "cc" | "pitchbend">;
    noteNumbers?: number[];
    ccNumbers?: number[];
    channels?: number[];
  }
) => {
  const track = getTrack(midi, trackId);
  const events: Array<any> = [];

  for (const note of track.notes) {
    if (!inRange(note.ticks, range)) continue;
    if (!matchFilter("note", { midi: note.midi, channel: getNoteChannel(note, track) }, filter)) continue;
    events.push({
      type: "note",
      midi: note.midi,
      ticks: note.ticks,
      durationTicks: note.durationTicks,
      velocity: note.velocity,
    });
  }

  for (const [ccNumber, list] of Object.entries(getControlChanges(track))) {
    const num = Number(ccNumber);
    for (const cc of list) {
      if (!inRange(cc.ticks, range)) continue;
      if (!matchFilter("cc", { number: num, channel: getCcChannel(cc, track) }, filter)) continue;
      events.push({
        type: "cc",
        number: num,
        value: cc.value,
        ticks: cc.ticks,
      });
    }
  }

  for (const pb of track.pitchBends) {
    if (!inRange(pb.ticks, range)) continue;
    if (!matchFilter("pitchbend", { channel: getPitchBendChannel(pb, track) }, filter)) continue;
    events.push({
      type: "pitchbend",
      value: pb.value,
      ticks: pb.ticks,
    });
  }

  events.sort((a, b) => a.ticks - b.ticks);
  return events;
};

export const createMidiHandlers = (repo: MidiRepository) => {
  const midiStore = repo.midiStore;
  const backupStore = repo.backupStore;
  const id = (prefix: string) => repo.id(prefix);
  const resolveProjectPath = (projectId: string, relativePath: string) =>
    repo.resolveProjectPath(projectId, relativePath);
  const reportsDir = (projectId: string) => repo.reportsDir(projectId);
  const getEntry = (midiId: string) => repo.getEntry(midiId);
  const getTrack = (midi: Midi, trackId: number) => repo.getTrack(midi, trackId);
  const markDirty = (entry: { midi: Midi; dirty: boolean }) =>
    repo.markDirty(entry as any);

  return {
    listProjects: async () => serialize([{ id: "default", path: process.cwd() }]),

    openMidi: async ({ projectId, relativePath }: { projectId: string; relativePath: string }) => {
      const absPath = await resolveProjectPath(
        projectId,
        requirePath("relativePath", relativePath)
      );
      const bytes = new Uint8Array(await fs.readFile(absPath));
      const midi = new MidiCtor(bytes);
      const midiId = id("midi");
      midiStore.set(midiId, {
        id: midiId,
        projectId,
        path: absPath,
        midi,
        dirty: false,
        savedBytes: bytes,
      });
      return serialize({ midiId, path: absPath });
    },

    closeMidi: async ({ midiId }: { midiId: string }) => {
      getEntry(midiId);
      midiStore.delete(midiId);
      return ok(`closed ${midiId}`);
    },

    saveAs: async ({ midiId, projectId, relativePath }: { midiId: string; projectId?: string; relativePath: string }) => {
      const entry = getEntry(midiId);
      const targetProjectId = projectId ?? entry.projectId;
      const absPath = await resolveProjectPath(
        targetProjectId,
        requirePath("relativePath", relativePath)
      );
      resolveOverlappingNotes(entry.midi);
      const bytes = encodeMidi(entry.midi);
      await fs.writeFile(absPath, Buffer.from(bytes));
      entry.projectId = targetProjectId;
      entry.path = absPath;
      entry.savedBytes = bytes;
      entry.dirty = false;
      return serialize({ midiId, path: absPath });
    },

    commit: async ({ midiId }: { midiId: string }) => {
      const entry = getEntry(midiId);
      if (!entry.path) {
        throw new Error("No original path for this midiId");
      }
      if (!entry.dirty) {
        return ok("noop");
      }

      resolveOverlappingNotes(entry.midi);
      const bytes = encodeMidi(entry.midi);

      // `revert` and `restore` can move the session back to content that was
      // never written, so compare bytes instead of trusting the dirty flag.
      if (entry.savedBytes && sameBytes(bytes, entry.savedBytes)) {
        entry.dirty = false;
        return ok("noop");
      }

      await fs.writeFile(entry.path, Buffer.from(bytes));
      entry.savedBytes = bytes;
      entry.dirty = false;
      return ok("ok");
    },

    backup: async ({ midiId }: { midiId: string }) => {
      const entry = getEntry(midiId);
      const backupId = id("backup");
      backupStore.set(backupId, {
        id: backupId,
        projectId: entry.projectId,
        path: entry.path,
        bytes: encodeMidi(entry.midi),
      });
      entry.lastBackupId = backupId;
      return serialize({ backupId });
    },

    restore: async ({ backupId }: { backupId: string }) => {
      const backup = backupStore.get(backupId);
      if (!backup) throw new Error(`backupId not found: ${backupId}`);
      const midi = new MidiCtor(backup.bytes);
      const midiId = id("midi");
      midiStore.set(midiId, {
        id: midiId,
        projectId: backup.projectId,
        path: backup.path,
        midi,
        // The restored bytes may differ from what is on disk.
        dirty: true,
      });
      return serialize({ midiId });
    },

    revert: async ({ midiId }: { midiId: string }) => {
      const entry = getEntry(midiId);
      const backupId = entry.lastBackupId;
      if (!backupId) throw new Error("no backup for this midiId");
      const backup = backupStore.get(backupId);
      if (!backup) throw new Error(`backupId not found: ${backupId}`);
      entry.midi = new MidiCtor(backup.bytes);
      safeUpdateHeader(entry.midi);
      // Restored content may still differ from the file, so let commit decide.
      entry.dirty = true;
      return ok("ok");
    },

    getTimeline: async ({ midiId }: { midiId: string }) => {
      const entry = getEntry(midiId);
      const header = entry.midi.header;
      return serialize({
        ppq: header.ppq,
        tempos: header.tempos,
        timeSignatures:
          header.timeSignatures.length > 0
            ? header.timeSignatures
            : defaultTimeSignatures(),
      });
    },

    toTicks: async ({ midiId, bbt, quarterNotes, seconds }: { midiId: string; bbt?: any; quarterNotes?: number; seconds?: number }) => {
      const entry = getEntry(midiId);
      const [kind, value] = requireOne([
        ["bbt", bbt],
        ["quarterNotes", quarterNotes],
        ["seconds", seconds],
      ]);
      if (kind === "bbt") {
        return serialize({ ticks: bbtToTicks(entry.midi, value as any) });
      }
      if (kind === "quarterNotes") {
        const ticks = Math.round((value as number) * entry.midi.header.ppq);
        return serialize({ ticks });
      }
      const ticks = Math.round(entry.midi.header.secondsToTicks(value as number));
      return serialize({ ticks });
    },

    toBbt: async ({ midiId, ticks }: { midiId: string; ticks: number }) => {
      const entry = getEntry(midiId);
      return serialize(ticksToBbt(entry.midi, ticks));
    },

    getTracks: async ({ midiId }: { midiId: string }) => {
      const entry = getEntry(midiId);
      const tracks = entry.midi.tracks.map((t: any, index: number) => ({
        trackId: index,
        name: t.name,
        channel: t.channel,
        instrument: t.instrument ? t.instrument.number : undefined,
        instrumentName: getGmInstrumentName(t.instrument ? t.instrument.number : undefined),
        noteCount: t.notes.length,
      }));
      return serialize(tracks);
    },

    addTrack: async ({ midiId, name, channel, instrument }: { midiId: string; name?: string; channel?: number; instrument?: number }) => {
      const entry = getEntry(midiId);
      const track = entry.midi.addTrack();
      if (name) track.name = name;
      if (channel !== undefined) track.channel = channel;
      if (instrument !== undefined && track.instrument) {
        track.instrument.number = instrument;
      }
      markDirty(entry);
      return serialize({ trackId: entry.midi.tracks.length - 1 });
    },

    removeTrack: async ({ midiId, trackId }: { midiId: string; trackId: number }) => {
      const entry = getEntry(midiId);
      if (!entry.midi.tracks[trackId]) throw new Error(`trackId not found: ${trackId}`);
      entry.midi.tracks.splice(trackId, 1);
      markDirty(entry);
      return ok(`removed track ${trackId}`);
    },

    setTrackProps: async ({ midiId, trackId, name, channel, instrument }: { midiId: string; trackId: number; name?: string; channel?: number; instrument?: number }) => {
      const entry = getEntry(midiId);
      const track = getTrack(entry.midi, trackId);
      if (name !== undefined) track.name = name;
      if (channel !== undefined) track.channel = channel;
      if (instrument !== undefined && track.instrument) {
        track.instrument.number = instrument;
      }
      markDirty(entry);
      return ok("ok");
    },

    getEvents: async ({
      midiId,
      trackId,
      range,
      filter,
      offset,
      limit,
    }: {
      midiId: string;
      trackId: number;
      range?: any;
      filter?: any;
      offset?: number;
      limit?: number;
    }) => {
      const entry = getEntry(midiId);
      const events = toEventList(getTrack, entry.midi, trackId, range, filter);
      const start = offset ?? 0;
      const pageSize =
        limit ?? (offset === undefined ? events.length : 512);
      const end = start + pageSize;
      return serialize({
        total: events.length,
        nextOffset: end < events.length ? end : null,
        events: events.slice(start, end),
      });
    },

    getAllEvents: async ({
      midiId,
      trackId,
      range,
      filter,
    }: {
      midiId: string;
      trackId: number;
      range?: any;
      filter?: any;
    }) => {
      const entry = getEntry(midiId);
      const events = toEventList(getTrack, entry.midi, trackId, range, filter);
      return serialize({
        total: events.length,
        nextOffset: null,
        events,
      });
    },

    insertEvents: async ({
      midiId,
      trackId,
      events,
      notes,
      cc,
      pitchbends,
    }: {
      midiId: string;
      trackId: number;
      events?: any[];
      notes?: any[];
      cc?: any[];
      pitchbends?: any[];
    }) => {
      const entry = getEntry(midiId);
      const track = getTrack(entry.midi, trackId);
      const normalized: any[] = [];
      if (events) normalized.push(...events);
      if (notes) {
        normalized.push(
          ...notes.map((n) => ({
            type: "note",
            ...normalizeNoteForInsert(entry.midi, n),
          }))
        );
      }
      if (cc) normalized.push(...cc.map((c) => ({ type: "cc", ...c })));
      if (pitchbends) normalized.push(...pitchbends.map((p) => ({ type: "pitchbend", ...p })));
      if (normalized.length === 0) {
        throw new Error(
          "insert_events requires at least one of: events, notes, cc, pitchbends"
        );
      }
      for (let i = 0; i < normalized.length; i++) {
        const ev = normalized[i];
        if (ev.type === "note") {
          normalized[i] = {
            ...ev,
            ...normalizeNoteForInsert(entry.midi, ev),
          };
        }
      }
      for (const ev of normalized) {
        addEventToTrack(track, ev);
      }
      markDirty(entry);
      return ok("ok");
    },

    insertNotes: async ({
      midiId,
      trackId,
      notes,
      notes_file,
    }: {
      midiId: string;
      trackId: number;
      notes?: any[];
      notes_file?: string;
    }) => {
      const entry = getEntry(midiId);

      const validateNotes = (list: unknown[], source: string) =>
        list.map((note, index) => {
          const parsed = NoteEventShortcutSchema.safeParse(note);
          if (!parsed.success) {
            const issue = parsed.error.issues[0];
            const field = issue?.path.join(".") || "note";
            throw new Error(`${source}[${index}]: ${field} ${issue?.message ?? "is invalid"}`);
          }
          return parsed.data;
        });

      let resolvedNotes: any[] = validateNotes(notes ?? [], "notes");
      if (notes_file) {
        const absPath = await resolveProjectPath(
          entry.projectId,
          requirePath("notes_file", notes_file)
        );
        const raw = JSON.parse(await fs.readFile(absPath, "utf8"));
        const fileNotes = Array.isArray(raw) ? raw : raw?.notes;
        if (!Array.isArray(fileNotes)) {
          throw new Error("notes_file must be a JSON array or an object with a notes array");
        }
        // A notes_file used to bypass the schema that inline notes go through.
        resolvedNotes = resolvedNotes.concat(validateNotes(fileNotes, "notes_file"));
      }
      if (resolvedNotes.length === 0) {
        throw new Error("insert_notes requires at least one note");
      }
      const track = getTrack(entry.midi, trackId);
      for (const note of resolvedNotes) {
        const normalized = normalizeNoteForInsert(entry.midi, note);
        addEventToTrack(track, { type: "note", ...normalized });
      }
      markDirty(entry);
      return ok("ok");
    },

    insertControllers: async ({
      midiId,
      trackId,
      events,
    }: {
      midiId: string;
      trackId: number;
      events: Array<{ type: "cc" | "pitchbend" }>;
    }) => {
      const entry = getEntry(midiId);
      const track = getTrack(entry.midi, trackId);
      for (const ev of events) {
        addEventToTrack(track, ev);
      }
      markDirty(entry);
      return ok("ok");
    },

    removeEvents: async ({ midiId, trackId, range, filter }: { midiId: string; trackId: number; range?: any; filter?: any }) => {
      const entry = getEntry(midiId);
      const track = getTrack(entry.midi, trackId);
      filterNotes(track, range, filter);
      filterCc(track, range, filter);
      filterPitchBends(track, range, filter);
      markDirty(entry);
      return ok("ok");
    },

    removeNotes: async ({ midiId, trackId, range, filter }: { midiId: string; trackId: number; range?: any; filter?: any }) => {
      const entry = getEntry(midiId);
      const track = getTrack(entry.midi, trackId);
      filterNotes(track, range, filter);
      markDirty(entry);
      return ok("ok");
    },

    copyEvents: async ({ midiId, srcTrackId, dstTrackId, range, filter, deltaTicks }: { midiId: string; srcTrackId: number; dstTrackId: number; range?: any; filter?: any; deltaTicks: number }) => {
      const entry = getEntry(midiId);
      const events = toEventList(getTrack, entry.midi, srcTrackId, range, filter);
      const track = getTrack(entry.midi, dstTrackId);
      for (const ev of events) {
        const shifted = { ...ev, ticks: Math.max(0, ev.ticks + deltaTicks) };
        addEventToTrack(track, shifted);
      }
      markDirty(entry);
      return ok("ok");
    },

    quantize: async ({ midiId, trackId, range, filter, grid, strength, swing }: { midiId: string; trackId: number; range?: any; filter?: any; grid: string | number; strength?: number; swing?: number }) => {
      const entry = getEntry(midiId);
      const track = getTrack(entry.midi, trackId);
      const ppq = entry.midi.header.ppq;
      const gridTicks = gridToTicks(grid, ppq);
      const str = strength ?? 1;
      const sw = swing ?? 0;

      for (const note of track.notes) {
        if (!inRange(note.ticks, range)) continue;
        if (!matchFilter("note", { midi: note.midi, channel: getNoteChannel(note, track) }, filter)) continue;
        const gridIndex = Math.round(note.ticks / gridTicks);
        let target = gridIndex * gridTicks;
        if (sw !== 0 && gridIndex % 2 === 1) {
          target += Math.round((gridTicks / 2) * sw);
        }
        note.ticks = Math.max(0, Math.round(note.ticks + (target - note.ticks) * str));
      }
      markDirty(entry);
      return ok("ok");
    },

    humanize: async ({ midiId, trackId, range, filter, timingMs, velocity }: { midiId: string; trackId: number; range?: any; filter?: any; timingMs?: number; velocity?: number }) => {
      const entry = getEntry(midiId);
      const track = getTrack(entry.midi, trackId);
      const timingSeconds = timingMs ? timingMs / 1000 : 0;

      for (const note of track.notes) {
        if (!inRange(note.ticks, range)) continue;
        if (!matchFilter("note", { midi: note.midi, channel: getNoteChannel(note, track) }, filter)) continue;
        if (timingSeconds) {
          const deltaSeconds = (Math.random() * 2 - 1) * timingSeconds;
          const baseSeconds = entry.midi.header.ticksToSeconds(note.ticks);
          const targetTicks = entry.midi.header.secondsToTicks(baseSeconds + deltaSeconds);
          note.ticks = Math.max(0, Math.round(targetTicks));
        }
        if (velocity !== undefined) {
          const delta = (Math.random() * 2 - 1) * velocity;
          note.velocity = Math.min(1, Math.max(0, note.velocity + delta));
        }
      }
      markDirty(entry);
      return ok("ok");
    },

    transpose: async ({ midiId, trackId, range, filter, semitones }: { midiId: string; trackId: number; range?: any; filter?: any; semitones: number }) => {
      const entry = getEntry(midiId);
      const track = getTrack(entry.midi, trackId);
      for (const note of track.notes) {
        if (!inRange(note.ticks, range)) continue;
        if (!matchFilter("note", { midi: note.midi, channel: getNoteChannel(note, track) }, filter)) continue;
        note.midi = Math.min(127, Math.max(0, note.midi + semitones));
      }
      markDirty(entry);
      return ok("ok");
    },

    constrainToScale: async ({ midiId, trackId, range, filter, key, scale, strategy }: { midiId: string; trackId: number; range?: any; filter?: any; key: string; scale: string; strategy: "nearest" | "up" | "down" }) => {
      const entry = getEntry(midiId);
      const track = getTrack(entry.midi, trackId);
      const allowed = buildScale(key, scale);
      for (const note of track.notes) {
        if (!inRange(note.ticks, range)) continue;
        if (!matchFilter("note", { midi: note.midi, channel: getNoteChannel(note, track) }, filter)) continue;
        note.midi = Math.min(127, Math.max(0, constrainNote(note.midi, allowed, strategy)));
      }
      markDirty(entry);
      return ok("ok");
    },

    fixOverlaps: async ({ midiId, trackId, range, filter, mode }: { midiId: string; trackId: number; range?: any; filter?: any; mode: "trim" | "remove" }) => {
      const entry = getEntry(midiId);
      const track = getTrack(entry.midi, trackId);
      const byPitch = new Map<string, any[]>();

      for (const note of track.notes) {
        if (!inRange(note.ticks, range)) continue;
        if (!matchFilter("note", { midi: note.midi, channel: getNoteChannel(note, track) }, filter)) continue;
        const key = `${note.midi}:${getNoteChannel(note, track)}`;
        if (!byPitch.has(key)) byPitch.set(key, []);
        byPitch.get(key)!.push(note);
      }

      for (const list of byPitch.values()) {
        list.sort((a, b) => a.ticks - b.ticks);

        if (mode === "trim") {
          for (let i = 0; i < list.length - 1; i++) {
            const current = list[i];
            const next = list[i + 1];
            if (current.ticks + current.durationTicks > next.ticks) {
              current.durationTicks = Math.max(1, next.ticks - current.ticks);
            }
          }
          continue;
        }

        // Keep the earliest note and drop everything that still overlaps it.
        // Comparing against the surviving anchor (not just the next note) also
        // catches chained overlaps such as A[0,100) B[50,60) C[70,80).
        const dropped = new Set<any>();
        let anchor = list[0];
        for (let i = 1; i < list.length; i++) {
          const candidate = list[i];
          if (candidate.ticks < anchor.ticks + anchor.durationTicks) {
            dropped.add(candidate);
          } else {
            anchor = candidate;
          }
        }
        if (dropped.size > 0) {
          track.notes = track.notes.filter((note: any) => !dropped.has(note));
        }
      }
      markDirty(entry);
      return ok("ok");
    },

    legato: async ({ midiId, trackId, range, filter, gapTicks }: { midiId: string; trackId: number; range?: any; filter?: any; gapTicks?: number }) => {
      const entry = getEntry(midiId);
      const track = getTrack(entry.midi, trackId);
      const gap = gapTicks ?? 0;
      const notes = track.notes
        .filter((n: any) => inRange(n.ticks, range))
        .filter((n: any) => matchFilter("note", { midi: n.midi, channel: getNoteChannel(n, track) }, filter))
        .sort((a: any, b: any) => a.ticks - b.ticks);

      // Notes that start together (chords) share the same next onset; treating
      // them as separate steps would collapse all but the last one to 1 tick.
      const byOnset = new Map<number, any[]>();
      for (const note of notes) {
        if (!byOnset.has(note.ticks)) byOnset.set(note.ticks, []);
        byOnset.get(note.ticks)!.push(note);
      }
      const onsets = [...byOnset.keys()].sort((a, b) => a - b);

      for (let i = 0; i < onsets.length - 1; i++) {
        const start = onsets[i];
        const next = onsets[i + 1];
        const duration = Math.max(1, next - start - gap);
        for (const note of byOnset.get(start)!) {
          note.durationTicks = duration;
        }
      }
      markDirty(entry);
      return ok("ok");
    },

    trimNotes: async ({ midiId, trackId, range, filter, minDuration }: { midiId: string; trackId: number; range?: any; filter?: any; minDuration?: number }) => {
      const entry = getEntry(midiId);
      const track = getTrack(entry.midi, trackId);
      const minDur = minDuration ?? 1;
      track.notes = track.notes.filter((note: any) => {
        if (!inRange(note.ticks, range)) return true;
        if (!matchFilter("note", { midi: note.midi, channel: getNoteChannel(note, track) }, filter)) return true;
        return note.durationTicks >= minDur;
      });
      markDirty(entry);
      return ok("ok");
    },

    removeControllers: async ({ midiId, trackId, range, filter }: { midiId: string; trackId: number; range?: any; filter?: any }) => {
      const entry = getEntry(midiId);
      const track = getTrack(entry.midi, trackId);
      filterCc(track, range, filter);
      filterPitchBends(track, range, filter);
      markDirty(entry);
      return ok("ok");
    },

    setTimeline: async ({
      midiId,
      changes,
    }: {
      midiId: string;
      changes: Array<z.infer<typeof TimelineChangeSchema>>;
    }) => {
      const entry = getEntry(midiId);
      const tempos: Array<{ ticks: number; bpm: number }> = [];
      const timeSignatures: Array<{ ticks: number; timeSignature: [number, number] }> = [];
      for (const change of changes) {
        if (change.type === "tempo") {
          tempos.push({ ticks: change.ticks, bpm: change.bpm });
        } else {
          timeSignatures.push({
            ticks: change.ticks,
            timeSignature: [change.numerator, change.denominator],
          });
        }
      }
      if (tempos.length > 0) {
        // Upsert: keep tempo changes that were not mentioned so a single
        // "set tempo at bar 2" no longer deletes the tempo at tick 0.
        entry.midi.header.tempos = upsertByTicks(entry.midi.header.tempos, tempos);
      }
      if (timeSignatures.length > 0) {
        entry.midi.header.timeSignatures = upsertByTicks(
          entry.midi.header.timeSignatures,
          timeSignatures
        );
      }
      if (entry.midi.header.timeSignatures.length === 0) {
        entry.midi.header.timeSignatures = defaultTimeSignatures();
      }
      safeUpdateHeader(entry.midi);
      markDirty(entry);
      return ok("ok");
    },

    validate: async ({ midiId }: { midiId: string }) => {
      const entry = getEntry(midiId);
      return serialize(collectIssues(entry.midi));
    },

    diff: async ({ midiIdA, midiIdB, range }: { midiIdA: string; midiIdB: string; range?: any }) => {
      const a = getEntry(midiIdA);
      const b = getEntry(midiIdB);

      const collect = (midi: Midi) => {
        const events: any[] = [];
        midi.tracks.forEach((_track, index) => {
          for (const event of toEventList(getTrack, midi, index, range)) {
            events.push({ trackId: index, ...event });
          }
        });
        return events;
      };

      const clamp = (value: number, low: number, high: number) =>
        Math.min(high, Math.max(low, value));

      const keyOf = (event: any) => {
        const base = `${event.trackId}:${event.type}`;
        if (event.type === "note") {
          // Match encodeMidi: velocity is written as 1..127.
          const velocity = clamp(Math.round(event.velocity * 127), 1, 127);
          return `${base}:${event.midi}:${event.ticks}:${event.durationTicks}:${velocity}`;
        }
        if (event.type === "cc") {
          const value = clamp(Math.round(event.value * 127), 0, 127);
          return `${base}:${event.number}:${event.ticks}:${value}`;
        }
        // Pitch bend is written as a 14-bit value clamped to [-8192, 8191];
        // compare at that resolution so 1 and 8191/8192 stay identical.
        const bend = clamp(Math.round(event.value * 8192), -8192, 8191);
        return `${base}:${event.ticks}:${bend}`;
      };

      const countsOf = (events: any[]) => {
        const counts = new Map<string, number>();
        for (const event of events) {
          const key = keyOf(event);
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
        return counts;
      };

      const eventsA = collect(a.midi);
      const eventsB = collect(b.midi);
      const countsA = countsOf(eventsA);
      const countsB = countsOf(eventsB);

      // Compare event keys, not just totals, so a pitch or timing change with
      // the same number of notes still shows up as a difference.
      let added = 0;
      let removed = 0;
      for (const [key, count] of countsB) {
        added += Math.max(0, count - (countsA.get(key) ?? 0));
      }
      for (const [key, count] of countsA) {
        removed += Math.max(0, count - (countsB.get(key) ?? 0));
      }

      return serialize({
        tracksA: a.midi.tracks.length,
        tracksB: b.midi.tracks.length,
        notesA: eventsA.filter((event) => event.type === "note").length,
        notesB: eventsB.filter((event) => event.type === "note").length,
        eventsA: eventsA.length,
        eventsB: eventsB.length,
        added,
        removed,
        identical: added === 0 && removed === 0,
      });
    },

    exportReport: async ({ midiId, format }: { midiId: string; format: "json" | "txt" }) => {
      const entry = getEntry(midiId);
      const issues = collectIssues(entry.midi);
      const dir = await reportsDir(entry.projectId);
      await fs.mkdir(dir, { recursive: true });
      const outPath = path.join(dir, `midi-report-${midiId}.${format}`);
      const text = format === "json" ? JSON.stringify(issues) : JSON.stringify(issues, null, 2);
      await fs.writeFile(outPath, text);
      return serialize({ filePath: outPath });
    },

    createMidi: async ({ projectId, composition, composition_file, outputPath }: { projectId: string; composition?: any; composition_file?: string; outputPath: string }) => {
      if (composition && composition_file) {
        throw new Error("Provide either composition or composition_file, not both");
      }
      requirePath("outputPath", outputPath);
      let data = composition;
      if (composition_file) {
        const absPath = await resolveProjectPath(
          projectId,
          requirePath("composition_file", composition_file)
        );
        data = JSON.parse(await fs.readFile(absPath, "utf8"));
      }
      if (!data) throw new Error("composition or composition_file required");
      if (
        data.ppq !== undefined &&
        (typeof data.ppq !== "number" ||
          !Number.isFinite(data.ppq) ||
          !Number.isInteger(data.ppq) ||
          data.ppq < 1)
      ) {
        throw new Error("ppq must be a finite integer greater than or equal to 1");
      }
      // A composition_file is raw JSON, so it gets the same validation as an
      // inline composition instead of being trusted blindly.
      data = CompositionSchema.parse(data);
      const midi = new MidiCtor();
      if (data.ppq !== undefined) {
        midi.header.fromJSON({ ...midi.header.toJSON(), ppq: data.ppq });
      }
      if (data.tempos) midi.header.tempos = data.tempos;
      if (data.timeSignatures) {
        midi.header.timeSignatures = data.timeSignatures.map((ts: any) => ({
          ticks: ts.ticks,
          timeSignature: [ts.numerator, ts.denominator],
        }));
      }
      if (!data.timeSignatures || data.timeSignatures.length === 0) {
        midi.header.timeSignatures = defaultTimeSignatures();
      }
      // tempos/timeSignatures were assigned as plain objects without the derived
      // `time` field. Without this update, seconds<->ticks conversion inside
      // @tonejs/midi binary-searches over `undefined` and never terminates.
      safeUpdateHeader(midi);
      if (!data.tracks || data.tracks.length === 0) {
        const absOut = await resolveProjectPath(projectId, outputPath);
        resolveOverlappingNotes(midi);
        await fs.mkdir(path.dirname(absOut), { recursive: true });
        await fs.writeFile(absOut, Buffer.from(encodeMidi(midi)));
        return serialize({ filePath: absOut });
      }
      for (const trackDef of data.tracks) {
        const track = midi.addTrack();
        if (trackDef.name) track.name = trackDef.name;
        if (trackDef.channel !== undefined) track.channel = trackDef.channel;
        if (trackDef.instrument !== undefined && track.instrument) {
          track.instrument.number = trackDef.instrument;
        }
        if (!trackDef.events || trackDef.events.length === 0) {
          continue;
        }
        for (const ev of trackDef.events) {
          if (ev.type === "note") {
            addEventToTrack(track, {
              type: "note",
              ...normalizeNoteForInsert(midi, ev),
            });
          } else {
            addEventToTrack(track, ev);
          }
        }
      }
      safeUpdateHeader(midi);
      const absOut = await resolveProjectPath(projectId, outputPath);
      resolveOverlappingNotes(midi);
      await fs.mkdir(path.dirname(absOut), { recursive: true });
      await fs.writeFile(absOut, Buffer.from(encodeMidi(midi)));
      return serialize({ filePath: absOut });
    },
  };
};
