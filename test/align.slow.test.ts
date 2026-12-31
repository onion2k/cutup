/** When words are said, found out by another voice: of voices that tell, so that what is found is held to what is so: `npm run test:slow`. */
import { describe, expect, it } from 'vitest';
import { wordsBeside } from '../src/voices/align';
import { OPENERS } from '../src/voices/openers';

const RATE = 24_000;
/** Numbers, lists and a name, where a model that hears words had them at the wrong time, by up to 0.6 s. */
const ALL = [
  'Two hundred and sixteen puzzle levels, built with AI in under five days.',
  'This is Clockwork.',
  'Then toys, machines, and drawings in sand.',
  'Go.',
];

describe.each([
  ['heart', 'hadley', 1],
  ['hadley', 'miles', 0.7],
  ['miles', 'heart', 1.3],
] as const)('what %s says, by %s', (who, by, speed) => {
  it.each(ALL)('is in step to a sixth of a second: %s', async (says) => {
    const [one, known] = await Promise.all([OPENERS[who](), OPENERS[by]()]);
    const { sound, words } = await one.read(says, speed);
    const found = wordsBeside(await known.read(says), sound, RATE);
    expect(found.map(({ says }) => says)).toEqual(says.split(' '));
    let before = 0;
    found.forEach(({ from, to }, i) => {
      expect(from).toBeGreaterThanOrEqual(before);
      expect(to).toBeGreaterThan(from);
      before = to;
      expect(Math.abs(from - words![i]!.from) / RATE, found[i]!.says).toBeLessThan(0.17);
    });
    expect(before).toBeLessThanOrEqual(sound.length);
  });
});
