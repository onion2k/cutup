/** Each of the small voices, whose models are not kept with the code: `npm run test:slow`, which fetches them the first time. */
import { describe, expect, it } from 'vitest';
import { VOICES } from '../src/page/voices';
import { OPENERS } from '../src/voices/openers';
import { tidied } from '../src/voices/tidy';

const loud = (sound: Float32Array) => Math.sqrt(sound.reduce((sum, one) => sum + one * one, 0) / sound.length);
const SAYS = 'It cuts, captions and saves your video in the browser, and nothing is ever uploaded.';

describe.each(VOICES.filter((one) => !('full' in one)))('$name', ({ id }) => {
  it('is as loud as the others, says when each word is said at any speed, and is the same each time', async () => {
    const reader = await OPENERS[id]();
    const heart = await OPENERS.heart();
    const level = loud(tidied(await reader.read(SAYS), reader).sound) / loud(tidied(await heart.read(SAYS), heart).sound); // prettier-ignore
    expect(level).toBeGreaterThan(0.7);
    expect(level).toBeLessThan(1.4);
    let before = Infinity;
    for (const speed of [0.7, 0.85, 1, 1.2, 1.4]) {
      const said = await reader.read(SAYS, speed);
      expect(said.words?.map(({ says }) => says)).toEqual(SAYS.split(' '));
      expect(said.sound.length).toBeLessThan(before);
      before = said.sound.length;
      const last = said.sound.findLastIndex((one) => Math.abs(one) > 0.01) / reader.rate;
      expect(last).toBeGreaterThan(said.words!.at(-1)!.from / reader.rate + 0.2);
      expect(last).toBeLessThan(said.words!.at(-1)!.to / reader.rate + 0.15);
    }
    expect((await reader.read(SAYS)).sound).toEqual((await reader.read(SAYS)).sound);
  });
  it('says one that is longer than its model has room for', async () => {
    const { sound } = await (await OPENERS[id]()).read(`${'1234567 '.repeat(20)}.`);
    expect(sound.length / 24_000).toBeGreaterThan(40);
  });
});
