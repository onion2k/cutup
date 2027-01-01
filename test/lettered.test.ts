/** Names in capitals, by their letters, as the list of how words are said has each of those. */
import { beforeAll, describe, expect, it } from 'vitest';
import { open } from '../src/voices/heart';
import { lettered } from '../src/voices/lettered';
import { g2p } from '../src/voices/mesm/frontend/misaki_lite.mjs';
import type { Reader } from '../src/voices/openers';

let heart: Reader;
beforeAll(async () => {
  heart = await open();
  // The list is put there as the first thing is asked for.
  await heart.read('So.');
});
const sounds = (text: string) => lettered(text, g2p);
const AI = 'ˌAˈI';

describe('a name that is said by its letters', () => {
  it('is said so, and what stands beside it is as it was', async () => {
    // Its makers have it said as `eye`.
    expect(await g2p('made with AI.')).toBe('mˌAd wɪð ˈI.');
    expect(await sounds('made with AI.')).toBe(`mˌAd wɪð ${AI}.`);
    expect(await sounds('Is it AI? AI, or not')).toBe((await g2p('Is it so? So, or not')).replaceAll('sˈO', AI).replaceAll('sˌO', AI)); // prettier-ignore
    expect(await sounds('the AI')).toBe(`ði ${AI}`);
    expect(await sounds('“AI” (AI) [well] AI…')).toBe(`“${AI}” (${AI}) (wˈɛl) ${AI}…`);
  });
  it('is said so with more after it', async () => {
    expect(await sounds("AIs, AI's plan")).toBe(`${AI}z, ${AI}z plˈæn`);
    expect(await sounds('two GPUs.')).toBe('tˈu ʤˌipˌijˈuz.');
    expect(await sounds('three PDFs!')).toBe('θɹˈi pˌidˌiˈɛfs!');
    expect(await sounds('AI-made AI/ML')).toBe(`${AI}mˌAd ${AI} ˌɛmˈɛl`);
    expect(await sounds('OpenAI')).toBe(`${await g2p('Open')} ${AI}`);
  });
  it('is none of what only looks like it', async () => {
    for (const text of ['Hello there.', 'PLAIN AIR', 'IT is in the US', 'A.I. is', 'aim (well) “so”', 'NASA', ''])
      expect(await sounds(text)).toBe(await g2p(text));
  });
  it('is one word, with its time, as it is written', async () => {
    const { words } = await heart.read('Two AIs, an API and OpenAI made it with AI.');
    expect(words!.map(({ says }) => says)).toEqual(['Two', 'AIs,', 'an', 'API', 'and', 'OpenAI', 'made', 'it', 'with', 'AI.']); // prettier-ignore
  });
});
