/** Which parts of files are decoded for what is heard. */
import { expect, it } from 'vitest';
import type { Heard } from '../src/core/at';
import { spansOf } from '../src/page/spans';

const heard = (media: string, from: number, lasts: number, speed = 1) =>
  ({ media, from, lasts: lasts * 30, speed }) as Heard;

it('has no more of a long file than is heard, and a little at each end', () => {
  expect(spansOf([heard('a', 1000, 10)]).spans).toEqual([{ media: 'a', from: 999, to: 1011 }]);
  expect(spansOf([heard('a', 0.5, 10, 4)]).spans).toEqual([{ media: 'a', from: 0, to: 41.5 }]);
});

it('has parts that are near as one, whatever order they come in, and those of two files apart', () => {
  const all = [heard('b', 0, 1), heard('a', 104, 2), heard('a', 100, 3), heard('a', 0, 60), heard('a', 10, 2)];
  const { spans, heard: named } = spansOf(all);
  // The last is within another, and takes nothing off its end.
  expect(spans).toEqual([{ media: 'a', from: 0, to: 61 }, { media: 'a', from: 99, to: 107 }, { media: 'b', from: 0, to: 2 }]); // prettier-ignore
  expect(named.map(({ media }) => media)).toEqual(['2', '1', '1', '0', '0']);
  expect(named.map(({ from }) => from)).toEqual(all.map(({ from }) => from));
});
