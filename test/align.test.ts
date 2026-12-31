/** When words are said, found out by another voice that says the same: what can be known of that by one voice alone. */
import { expect, it } from 'vitest';
import { wordsBeside } from '../src/voices/align';
import { open } from '../src/voices/heart';

const RATE = 24_000;
it('is moved with what is moved, whatever is quiet around it, and however loud it is', async () => {
  const known = await (await open()).read('Then toys, machines, and drawings in sand.');
  const later = new Float32Array(known.sound.length + RATE * 2);
  later.set(known.sound.map((one) => one * 1.5), RATE); // prettier-ignore
  wordsBeside(known, later, RATE).forEach(({ from }, i) => {
    // The first is where it begins to be heard.
    if (i) expect(Math.abs(from - RATE - known.words![i]!.from) / RATE).toBeLessThan(0.03);
  });
});
it('is nothing where nothing is said, or where the other does not tell', async () => {
  const known = await (await open()).read('Go.');
  const nothing = new Float32Array(RATE);
  expect(wordsBeside(known, nothing, RATE)).toEqual([]);
  expect(wordsBeside({ sound: nothing, words: [] }, known.sound, RATE)).toEqual([]);
  expect(wordsBeside({ sound: known.sound }, known.sound, RATE)).toEqual([]);
});
