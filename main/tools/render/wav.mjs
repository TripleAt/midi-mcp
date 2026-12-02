// 16-bit stereo WAV writer with normalisation and a short fade-out.

import { promises as fs } from "node:fs";

export const encodeWav = async (path, { left, right, SR, peak, fadeSeconds = 1.8 }) => {
  const frames = left.length;
  const gain = peak > 0 ? 0.9 / peak : 1;
  const fadeStart = Math.floor((frames / SR - fadeSeconds) * SR);
  const buffer = Buffer.alloc(44 + frames * 4);

  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + frames * 4, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(2, 22);
  buffer.writeUInt32LE(SR, 24);
  buffer.writeUInt32LE(SR * 4, 28);
  buffer.writeUInt16LE(4, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(frames * 4, 40);

  for (let i = 0; i < frames; i++) {
    const fade = i < fadeStart ? 1 : Math.max(0, 1 - (i - fadeStart) / (frames - fadeStart));
    const l = left[i] * gain * fade;
    const r = right[i] * gain * fade;
    buffer.writeInt16LE(Math.round(Math.max(-1, Math.min(1, l)) * 32767), 44 + i * 4);
    buffer.writeInt16LE(Math.round(Math.max(-1, Math.min(1, r)) * 32767), 46 + i * 4);
  }

  await fs.writeFile(path, buffer);
  return buffer.length;
};
