/** How loud the button that plays it says it is, worked out by hand. */
import { describe, expect, it } from 'vitest';
import type { Stereo } from '../src/core/mix';
import { levelAt } from '../src/page/lively';

const FRAME = 1600;
/** Three frames: nothing, a quarter on the right alone, and nothing. */
function mix(): Stereo {
  const [left, right] = [new Float32Array(FRAME * 3), new Float32Array(FRAME * 3)];
  right.fill(-0.25, FRAME, FRAME * 2);
  return { left, right };
}

describe('how loud it is at a moment', () => {
  it('is that of the frame it is at, on either side, and more for what is quiet', () => {
    expect([0, 1 / 30, 2 / 30].map((at) => levelAt(mix(), at))).toEqual([0, 0.5, 0]);
  });
  it('is no more than all there can be', () => {
    const loud = new Float32Array(FRAME).fill(1.7);
    expect(levelAt({ left: loud, right: loud }, 0)).toBe(1);
  });
  it('falls slowly, and comes at once', () => {
    expect(levelAt(mix(), 2 / 30, 0.5)).toBeCloseTo(0.4);
    expect(levelAt(mix(), 1 / 30, 0.1)).toBe(0.5);
    expect(levelAt(mix(), 2 / 30, 0.011)).toBe(0);
  });
  it('is nothing past the end, before the start, or with nothing to hear', () => {
    expect([levelAt(mix(), 9), levelAt(mix(), -1), levelAt(undefined, 0)]).toEqual([0, 0, 0]);
  });
});
