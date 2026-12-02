// Reverb and master bus. Kept separate from voice synthesis and file encoding.

const reverb = (input, offsets, feedback, damping, SR) => {
  const output = new Float32Array(input.length);
  for (const offset of offsets) {
    const line = new Float32Array(Math.round(SR * offset));
    let index = 0;
    let store = 0;
    for (let i = 0; i < input.length; i++) {
      const delayed = line[index];
      store = delayed * (1 - damping) + store * damping;
      line[index] = input[i] + store * feedback;
      output[i] += delayed;
      index = (index + 1) % line.length;
    }
  }
  return output;
};

export const mixdown = ({ left, right, SR, seconds }) => {
  const wetL = reverb(left, [0.0173, 0.0231, 0.0289], 0.7, 0.25, SR);
  const wetR = reverb(right, [0.0187, 0.0247, 0.0301], 0.7, 0.25, SR);

  const outL = new Float32Array(left.length);
  const outR = new Float32Array(right.length);
  let peak = 0;
  let shelfL = 0;
  let shelfR = 0;

  for (let i = 0; i < left.length; i++) {
    const dryL = left[i] * 0.88 + wetL[i] * 0.12;
    const dryR = right[i] * 0.88 + wetR[i] * 0.12;
    shelfL = 0.93 * shelfL + 0.07 * dryL;
    shelfR = 0.93 * shelfR + 0.07 * dryR;
    const l = Math.tanh((dryL + 0.45 * (dryL - shelfL)) * 1.15);
    const r = Math.tanh((dryR + 0.45 * (dryR - shelfR)) * 1.15);
    outL[i] = l;
    outR[i] = r;
    peak = Math.max(peak, Math.abs(l), Math.abs(r));
  }

  return { left: outL, right: outR, peak, seconds };
};
