/** How a video would go that is cut to music: where the cuts are, and the words for it, worked out by hand. */
import { expect, it } from 'vitest';
import { changesIn, cutsBy, PACES, paceSaid, type Listened } from '../src/core/pace';

/** Twenty seconds at 120 beats a minute from half a second on, whose second beat begins a bar, and that changes at 5 and at 13 s. */
const SONG: Listened = {
  lasts: 60_000,
  beats: { at: Array.from({ length: 39 }, (_, i) => 1500 * (i + 1)), bar: 1 },
  turns: { at: [15_000, 30_000, 39_000], size: [200, 50, 150], marked: 2 },
};
const NONE: Listened = { lasts: 60_000, beats: { at: [], bar: 0 }, turns: { at: [], size: [], marked: 0 } };

it('there is a cut at each change that is marked, or every so many beats from where a bar begins', () => {
  expect(changesIn(SONG)).toEqual([5, 13]);
  expect(cutsBy('turns', SONG)).toEqual([5, 13]);
  expect(cutsBy('16', SONG)).toEqual([1, 9, 17]);
  expect(cutsBy('8', SONG)).toEqual([1, 5, 9, 13, 17]);
  expect(cutsBy('4', SONG)).toEqual([1, 3, 5, 7, 9, 11, 13, 15, 17, 19]);
  expect(cutsBy('1', SONG)).toHaveLength(39);
  // A bar that is under way as it begins has its beats counted back from the one that is known.
  expect(cutsBy('4', { ...SONG, beats: { ...SONG.beats, bar: 5 } })[0]).toBe(1);
});
it('but none right at the beginning or the end', () => {
  const near = { ...SONG, turns: { at: [300, 15_000, 59_700], size: [200, 200, 200], marked: 3 } };
  expect(cutsBy('turns', near)).toEqual([5]);
  expect(changesIn(near)).toHaveLength(3);
});
it('it says how many shots that is and how long they are, and how fast the music goes', () => {
  expect(paceSaid('turns', SONG)).toBe('3 shots of 5.0 to 8.0 s, 6.7 s on average. 120 beats a minute.');
  expect(paceSaid('4', SONG)).toBe('11 shots of about 2.0 s. 120 beats a minute.');
  expect(paceSaid('1', SONG)).toBe('40 shots of about 0.5 s. 120 beats a minute.');
  const half = { ...SONG, turns: { at: [30_000], size: [200], marked: 1 } };
  expect(paceSaid('turns', half)).toBe('2 shots of 10.0 s. 120 beats a minute.');
});
it('and what was not heard', () => {
  expect(paceSaid('turns', NONE)).toBe('No clear change was heard. No clear beat was heard.');
  for (const [id] of PACES.slice(1)) expect(paceSaid(id, NONE)).toBe('No clear beat was heard.');
  const brief = { ...SONG, lasts: 9000, beats: { at: [300, 1800, 3300], bar: 0 } };
  expect(paceSaid('16', brief)).toBe('It is too short to be cut so. 120 beats a minute.');
});
