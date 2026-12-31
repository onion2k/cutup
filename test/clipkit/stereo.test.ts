/** Sound made left and right, at 48,000 moments to a second. */
import { describe, expect, it } from 'vitest';
import { asSpeech, asStereo, MOMENTS, momentsOf, resampled } from '../../src/clipkit/stereo';

describe('sound made ready', () => {
  it('is left and right, whatever it was', () => {
    const [a, b, c, d, e, f] = [0.1, 0.2, 0.3, 0.9, 0.4, 0.5].map((value) => Float32Array.of(value));
    expect(asStereo([a!])).toEqual({ left: a, right: a });
    expect(asStereo([a!, b!])).toEqual({ left: a, right: b });
    const { left, right } = asStereo([a!, b!, c!, d!, e!, f!]);
    expect(left[0]).toBeCloseTo(0.1 + 0.7 * Math.SQRT1_2, 6);
    expect(right[0]).toBeCloseTo(0.2 + 0.8 * Math.SQRT1_2, 6);
  });

  it.each([44100, 96000, 22050, 32000, 48000, 11025])(
    'is the same tone at the same time, from %i to a second',
    (rate) => {
      const tone = (second: number) => Math.sin(2 * Math.PI * 1000 * second);
      const begins = Math.floor(0.31 * rate);
      const side = Float32Array.from({ length: rate }, (_, i) => tone((begins + i) / rate));
      const from = momentsOf(0.4);
      const out = resampled(side, rate, begins, from, momentsOf(0.5));
      let worst = 0;
      for (let i = 0; i < out.length; i++) worst = Math.max(worst, Math.abs(out[i]! - tone((from + i) / MOMENTS)));
      expect(worst).toBeLessThan(0.002);
    },
  );

  it('leaves out what is too high to be held', () => {
    const side = Float32Array.from({ length: 96000 }, (_, i) => Math.sin((2 * Math.PI * 33000 * i) / 96000));
    const out = resampled(side, 96000, 0, 4800, 24000);
    expect(out.reduce((most, value) => Math.max(most, Math.abs(value)), 0)).toBeLessThan(0.01);
  });
});

it('is made one channel for whatever hears words, where it is asked for, and silent where there is none', () => {
  const tone = (second: number) => Math.sin(2 * Math.PI * 440 * second);
  // A file whose sound begins a second into it and lasts for two, the right side of which is silent.
  const left = Float32Array.from({ length: MOMENTS * 2 }, (_, i) => tone(1 + i / MOMENTS));
  const sound = { left, right: new Float32Array(left.length), from: MOMENTS };
  const got = asSpeech(sound, 0.5, 2.5);
  expect(got).toHaveLength(32_000);
  expect(got.subarray(0, 7900).every((one) => one === 0)).toBe(true);
  let worst = 0;
  for (let i = 8100; i < 32_000; i++) worst = Math.max(worst, Math.abs(got[i]! - tone(0.5 + i / 16_000) / 2));
  expect(worst).toBeLessThan(0.002);
  // Too high for it, and would come back as another tone.
  const high = left.map((_, i) => Math.sin((2 * Math.PI * 11_000 * i) / MOMENTS));
  const less = asSpeech({ left: high, right: high, from: 0 }, 0.5, 1);
  expect(Math.max(...less)).toBeLessThan(0.002);
});
