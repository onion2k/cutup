/** The voices of Kokoro: `npm run test:slow`. */
import { expect, it } from 'vitest';
import { VOICES } from '../src/page/voices';
import { OPENERS } from '../src/voices/openers';
import { heldTo } from './large';

it('the voices of Kokoro are as they ought to be', async () => {
  const its = VOICES.filter((one) => 'full' in one && !one.id.endsWith('-full'));
  expect(its.map(({ id }) => id)).toEqual(['emma', 'lily', 'lewis', 'fable']);
  await heldTo(its);
  const emma = await OPENERS.emma();
  expect((await emma.read('…')).words ?? []).toEqual([]);
  // More than it has room for at once, which is 512 sounds, and it still knows when each word is said.
  const long = await emma.read(`${'1234567 '.repeat(8)}.`);
  expect(long.sound.length / emma.rate).toBeGreaterThan(30);
  expect(long.words).toHaveLength(8);
}, 900_000);
