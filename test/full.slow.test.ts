/** The full voices, by Phonon: `npm run test:slow`. */
import { expect, it } from 'vitest';
import { VOICES } from '../src/page/voices';
import { OPENERS } from '../src/voices/openers';
import { heldTo } from './large';

it('the full voices are as they ought to be', async () => {
  await heldTo(VOICES.filter(({ id }) => id.endsWith('-full')));
  expect((await (await OPENERS['hadley-full']()).read('…')).sound).toHaveLength(0);
}, 900_000);
