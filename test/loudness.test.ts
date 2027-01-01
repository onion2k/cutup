/** How loud a video is, by the tones of the standards that say how that is measured, and how loud it is made. */
import { expect, it } from 'vitest';
import { CEILING, evening, LOUD, loudnessOf } from '../src/core/loudness';
import type { Stereo } from '../src/core/mix';

const amplitude = (decibels: number) => 10 ** (decibels / 20);
const through = <T>(work: Generator<undefined, T>): T => {
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
};
/** A tone of 997 Hz, by stretches of so many seconds, each at so many decibels at its peaks. */
function tone(...spans: readonly (readonly [seconds: number, decibels: number])[]): Stereo {
  const levels = spans.flatMap(([seconds, decibels]) => new Array<number>(seconds * 48000).fill(amplitude(decibels)));
  const left = Float32Array.from(levels, (level, i) => level * Math.sin((2 * Math.PI * 997 * i) / 48000));
  return { left, right: left.slice() };
}
const peakOf = ({ left, right }: Stereo) => [left, right].reduce((most, side) => side.reduce((most, one) => Math.max(most, Math.abs(one)), most), 0); // prettier-ignore

it('is what the standard says of its own tones', () => {
  // Of EBU Tech 3341, its first and fourth, made shorter: a tone on both sides is as loud as its peaks are high, and what is far below is left out.
  expect(through(loudnessOf(tone([5, -23])))).toBeCloseTo(-23, 1);
  expect(through(loudnessOf(tone([2, -72], [2, -36], [40, -23], [2, -36], [2, -72])))).toBeCloseTo(-23, 1);
  // Of BS.1770: on one side alone, as high as can be.
  const { left } = tone([5, 0]);
  expect(through(loudnessOf({ left, right: new Float32Array(left.length) }))).toBeCloseTo(-3.01, 1);
});

it('makes a loud one and a quiet one as loud as each other', () => {
  for (const level of [-3, -14, -30]) {
    const mix = tone([4, level]);
    through(evening(mix));
    expect(through(loudnessOf(mix)), `from ${level}`).toBeCloseTo(LOUD, 0);
    expect(mix.left).toEqual(mix.right);
  }
});

it('turns down the peaks alone where all of it would be too loud, and leaves how it goes', () => {
  // Quiet, with a loud knock of a hundredth of a second in each second.
  const mix = tone([10, -30]);
  for (let second = 0; second < 10; second++)
    for (let i = 0; i < 480; i++)
      for (const side of [mix.left, mix.right]) side[second * 48000 + 24000 + i]! *= amplitude(27);
  const before = mix.left.slice();
  through(evening(mix));
  expect(peakOf(mix)).toBeLessThanOrEqual(CEILING + 1e-6);
  expect(peakOf(mix)).toBeGreaterThan(CEILING * 0.9);
  expect(through(loudnessOf(mix))).toBeCloseTo(LOUD, 0);
  // Just before the next knock it has long come back, and nothing in it has jumped or changed its sign.
  const gain = (at: number) => mix.left[at]! / before[at]!;
  expect(gain(48000 * 5 + 12)).toBeCloseTo(gain(48000 * 6 + 12), 3);
  expect(gain(48000 * 5 + 24000 + 60)).toBeLessThan(gain(48000 * 5 + 12) / 2);
  let most = 0;
  for (let i = 1; i < before.length; i++)
    if (Math.abs(before[i]!) > 0.005 && Math.abs(before[i - 1]!) > 0.005) most = Math.max(most, Math.abs(gain(i) / gain(i - 1) - 1)); // prettier-ignore
  expect(most).toBeLessThan(0.01);
});

it('leaves silence, a moment, and what is all but silent as they are meant to be', () => {
  for (const mix of [
    tone([3, -200]),
    tone([0, 0]),
    { left: new Float32Array(9600).fill(0.1), right: new Float32Array(9600).fill(0.1) },
  ]) {
    // prettier-ignore
    const was = mix.left.slice();
    through(evening(mix));
    expect(mix.left).toEqual(was);
  }
  const faint = tone([5, -60]);
  through(evening(faint));
  expect(peakOf(faint)).toBeCloseTo(amplitude(-40), 3);
});

it('is done once to a mix whose two sides are one', () => {
  const { left } = tone([5, -20]);
  through(evening({ left, right: left }));
  expect(through(loudnessOf({ left, right: left }))).toBeCloseTo(LOUD, 0);
});
