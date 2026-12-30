/** What is said before a video is saved, on projects laid out by hand. */
import { describe, expect, it } from 'vitest';
import { checksOf, gapsIn, leftOut } from '../src/core/checks';
import { add, change, idOf } from '../src/core/edits';
import { addShot } from '../src/core/script';
import { film } from '../src/core/shots';
import { files, laid, PICTURES, SOUNDS } from './scene';

const { project, long, song } = files();
const words = (from: typeof project) => checksOf(from).map((one) => one.words);

describe('what is worth a look before it is saved', () => {
  it('is where there is nothing to see, but for a blink', () => {
    expect(gapsIn(laid([10, 100], [104, 200], [230, 300]).project)).toEqual([
      { from: 0, to: 10 },
      { from: 200, to: 230 },
    ]);
    const over = add(laid([0, 100]).project, SOUNDS, { media: song }, 0);
    expect(gapsIn(over)).toEqual([{ from: 100, to: 1800 }]);
    expect(checksOf(over)).toEqual([{ words: 'The picture is black for 56.7 s.', at: 100 }]);
  });
  it('is a shot that is nowhere in it, and that nothing is heard', () => {
    const one = addShot(project, { says: 'One.' });
    const three = addShot(addShot(addShot(one, { says: 'Two.' }), { sees: 'only seen' }), { says: 'Four.' });
    const filmed = film(three, idOf(one), long);
    expect(leftOut(filmed)).toEqual([2, 4]);
    expect(words(filmed)).toEqual(['Shots 2 and 4 of the script are not in it.']);
    const quiet = add(project, PICTURES, { media: long });
    expect(words(quiet)).toEqual([]);
    expect(words(change(quiet, idOf(quiet), { volume: 0 }))).toEqual(['There is no sound in it.']);
    expect(words(project)).toEqual([]);
  });
});
