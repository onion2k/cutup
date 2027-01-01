/** Each of the voices whose models are not kept with the code: `npm run test:slow`, which fetches them the first time. */
import { describe, expect, it } from 'vitest';
import { VOICES } from '../src/page/voices';
import { open as openEars } from '../src/ears/ears';
import { OPENERS } from '../src/voices/openers';
import { tidied } from '../src/voices/tidy';
import { said, says } from './speaking';

const loud = (sound: Float32Array) => Math.sqrt(sound.reduce((sum, one) => sum + one * one, 0) / sound.length);
const SAYS = 'It cuts, captions and saves your video in the browser, and nothing is ever uploaded.';

const FULL = VOICES.filter((one) => 'full' in one);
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

/** Those of the one large model, which are held to being understood as well. */
it('the full voices are as loud as Heart, the same each time, and are understood at any speed', async () => {
  const heart = await OPENERS.heart();
  const level = loud(tidied(await heart.read(SAYS), heart).sound);
  const ears = await openEars(() => {});
  const plain = (text: string) => text.toLowerCase().replace(/[^a-z ]/g, '');
  const came: number[] = [];
  for (const [i, { id }] of FULL.entries()) {
    const reader = await OPENERS[id]((part) => came.push(part));
    // One speed of each is enough, as it is the same for all.
    const speed = [0.7, 0.85, 1.2, 1.4, 1][i % 5]!;
    const other = await reader.read(SAYS, speed);
    expect(loud(tidied(other, reader).sound) / level, id).toBeGreaterThan(0.7);
    expect(loud(tidied(other, reader).sound) / level, id).toBeLessThan(1.4);
    // That it is the same again, and as much longer or shorter as was asked, is seen of the first few, as it takes long.
    if (i < 5) {
      const one = await reader.read(SAYS);
      expect(other.sound.length, id).toBe(Math.round(one.sound.length / speed));
      if (speed === 1) expect(other.sound).toEqual(one.sound);
    }
    expect(
      other.words!.map(({ says }) => says),
      id,
    ).toEqual(SAYS.split(' '));
    // By the ear of another model, which is off by some tenths of a second at times, and has what it hears without the quiet
    // before. A word is over within its time, which goes on through a pause after it, as those of the small voices do.
    const before = other.sound.findIndex((value) => Math.abs(value) > 0.01) / reader.rate;
    const heard = await ears.hear(await said({ ...reader, read: () => Promise.resolve(other) }, SAYS));
    expect(plain(says(heard)), id).toBe(plain(SAYS));
    heard.forEach(({ to }, i) => {
      const its = other.words![i]!;
      expect(before + to, `${id}, ${its.says}`).toBeGreaterThan(its.from / reader.rate);
      expect(before + to, `${id}, ${its.says}`).toBeLessThan(its.to / reader.rate + 0.3);
    });
  }
  // It is fetched once for all of them, and a voice with nothing to say says nothing.
  expect(came.filter((part) => part === 1)).toHaveLength(1);
  expect((await (await OPENERS['hadley-full']()).read('…')).sound).toHaveLength(0);
}, 900_000);
