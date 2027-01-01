/** The voices of the large models, which are held to being understood as well. Each model is a test of its own, in a file of its own, as it takes long. */
import { expect } from 'vitest';
import { open as openEars } from '../src/ears/ears';
import type { VoiceId } from '../src/page/voices';
import { OPENERS } from '../src/voices/openers';
import { tidied } from '../src/voices/tidy';
import { said, says } from './speaking';

const loud = (sound: Float32Array) => Math.sqrt(sound.reduce((sum, one) => sum + one * one, 0) / sound.length);
const SAYS = 'It cuts, captions and saves your video in the browser, and nothing is ever uploaded.';

/** That they are as loud as Heart, the same each time, understood at any speed, and say when each word is said. */
export const heldTo = async (voices: readonly { readonly id: VoiceId }[]) => {
  const heart = await OPENERS.heart();
  const level = loud(tidied(await heart.read(SAYS), heart).sound);
  const ears = await openEars(() => {});
  const plain = (text: string) => text.toLowerCase().replace(/[^a-z ]/g, '');
  const came: number[] = [];
  for (const [i, { id }] of voices.entries()) {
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
};
