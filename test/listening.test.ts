/** Which stretches of what a voice read are listened to, and where what is heard in them is. */
import { afterEach, expect, it, vi } from 'vitest';
import type { Word } from '../src/ears/words';
import { listened, stretchesOf } from '../src/page/listening';
import type { Reading } from '../src/page/reading';

const hear = vi.hoisted(() => vi.fn());
vi.mock('../src/page/hearing', () => ({ theHearing: () => ({ hear }) }));
afterEach(() => hear.mockReset());

/** What was read, a sentence for each of these seconds that it ends at. */
const read = (...all: (readonly [says: string, ends: number])[]): Reading => ({
  sound: new Float32Array(all.at(-1)![1] * 100),
  rate: 100,
  voice: { by: 'hadley-full', parts: all.map(([says, ends]) => ({ says, ends: ends * 3000 })) },
});
const signal = new AbortController().signal;

it('as many sentences as go in 28 seconds, and one that is longer in pieces', () => {
  const of = (...ends: number[]) => stretchesOf(read(...ends.map((end) => ['a', end] as const))).map(([a, b]) => [a / 100, b / 100]); // prettier-ignore
  expect(of(5)).toEqual([[0, 5]]);
  expect(of(5, 28)).toEqual([[0, 28]]);
  expect(of(5, 20, 30, 47, 60)).toEqual([[0, 20], [20, 47], [47, 60]]); // prettier-ignore
  expect(of(5, 40, 50)).toEqual([[0, 5], [5, 33], [33, 50]]); // prettier-ignore
  expect(of(70)).toEqual([[0, 28], [28, 56], [56, 70]]); // prettier-ignore
});
it('has each word where it is in all of it', async () => {
  const words: Word[][] = [[{ says: 'One', from: 1, to: 2 }], [{ says: 'two', from: 0.5, to: 1 }]];
  let heard: Float32Array[] = [];
  hear.mockImplementation(async (sounds: (() => Promise<Float32Array>)[]) => {
    heard = await Promise.all(sounds.map((one) => one()));
    return words;
  });
  const reading = read(['One.', 20], ['Two.', 40]);
  expect(await listened(reading, signal)).toEqual({
    ...reading,
    words: [{ says: 'One.', from: 3000, to: 6000 }, { says: 'Two.', from: 61_500, to: 63_000 }], // prettier-ignore
  });
  // At 16,000 moments to a second, whatever it was made at.
  expect(heard.map(({ length }) => length)).toEqual([20 * 16_000, 20 * 16_000]);
});
it('is as it was where nothing was heard, or it was called off', async () => {
  const reading = read(['One.', 20]);
  hear.mockResolvedValueOnce([[]]).mockResolvedValueOnce(undefined);
  expect(await listened(reading, signal)).toBe(reading);
  expect(await listened(reading, signal)).toBe(reading);
});
