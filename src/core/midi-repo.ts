import path from "path";
import { promises as fs } from "fs";
import type { Midi } from "@tonejs/midi";
import { safeUpdateHeader } from "./midi-utils.js";

export type MidiEntry = {
  id: string;
  projectId: string;
  path?: string;
  midi: Midi;
  dirty: boolean;
  lastBackupId?: string;
  /** Bytes last read from or written to `path`, used to detect real changes. */
  savedBytes?: Uint8Array;
};

export type BackupEntry = {
  id: string;
  projectId: string;
  path?: string;
  bytes: Uint8Array;
};

const isInside = (base: string, target: string) => {
  const relative = path.relative(base, target);
  return (
    relative === "" ||
    (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative))
  );
};

/**
 * Resolve a path the way the OS will, following symlinks, so a link inside the
 * project root cannot be used to read or write outside of it.
 */
const realpathAllowingMissing = async (target: string): Promise<string> => {
  let current = target;
  const suffix: string[] = [];

  for (;;) {
    try {
      const real = await fs.realpath(current);
      return path.join(real, ...suffix.reverse());
    } catch {
      const parent = path.dirname(current);
      if (parent === current) return target;
      suffix.push(path.basename(current));
      current = parent;
    }
  }
};

export class MidiRepository {
  public midiStore = new Map<string, MidiEntry>();
  public backupStore = new Map<string, BackupEntry>();
  public projects = new Map<string, string>([["default", process.cwd()]]);

  id(prefix: string) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 8)}`;
  }

  async resolveProjectPath(projectId: string, relativePath: string) {
    const base = this.projects.get(projectId);
    if (!base) {
      throw new Error(`projectId not found: ${projectId}`);
    }

    const absBase = path.resolve(base);
    const abs = path.resolve(absBase, relativePath);
    if (!isInside(absBase, abs)) {
      throw new Error("Path escapes project root");
    }

    const realBase = await fs.realpath(absBase);
    const realTarget = await realpathAllowingMissing(abs);
    if (!isInside(realBase, realTarget)) {
      throw new Error("Path escapes project root");
    }

    return abs;
  }

  async reportsDir(projectId: string) {
    return this.resolveProjectPath(projectId, "reports");
  }

  getEntry(midiId: string) {
    const entry = this.midiStore.get(midiId);
    if (!entry) {
      throw new Error(`midiId not found: ${midiId}`);
    }
    return entry;
  }

  getTrack(midi: Midi, trackId: number) {
    const track = midi.tracks[trackId];
    if (!track) {
      throw new Error(`trackId not found: ${trackId}`);
    }
    return track;
  }

  markDirty(entry: MidiEntry) {
    entry.dirty = true;
    safeUpdateHeader(entry.midi);
  }
}
