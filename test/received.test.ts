/** The sounds that the voices of Kokoro are asked for, which are those of British dictionaries. */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { received, type Sounds } from '../src/voices/english';
import { tokenize } from '../src/voices/mesm/frontend/tokenizer.mjs';

let says: Sounds;
beforeAll(async () => {
  says = await received();
});

describe('a text in the sounds of British dictionaries', () => {
  // As misaki itself has them, which Kokoro was taught by.
  it('is as they have it, with no sound that only Americans make', async () => {
    expect(await says('The tomato on my schedule')).toBe('ðə təmˈɑːtQ ˌɒn mI ʃˈɛdjuːl');
    expect(await says('bath, privacy, herb, garage')).toBe('bˈɑːθ, pɹˈɪvəsi, hˈɜːb, ɡˈaɹɑːʤ');
    expect(await says('waited for the city, noting houses')).toBe('wˈAtɪd fɔː ðə sˈɪti, nˈQtɪŋ hˈWzɪz');
    expect(await says('Gen Z at the mall, and malls')).toBe('ʤˈɛn zˈɛd at ðə mˈɔːl, and mˈɔːlz');
  });
  it('has a word otherwise where nothing comes after it, and names by their letters', async () => {
    expect(await says('I have it. Yes, I have.')).toBe('ˌI hav ɪt. jˈɛs, ˌI hˈav.');
    expect(await says('AI, and two CEOs.')).toMatch(/^ˌAˈI, and tˈuː sˌiːˌiːˈQz\.$/);
  });
  it('has those of no list as eSpeak NG has them, long vowels and all', async () => {
    expect(await says('a Zorblax purser near Smorgle')).toBe('ɐ zˈɔːblaks pˈɜːsə nˌɪə smˈɔːɡᵊl');
    expect(await says('Hot 🎉 日本')).toBe('hˈɒt 🎉 日本');
  });
  it('has nothing in it that the voices do not know', () => {
    const lines = readFileSync('src/voices/british/received.txt', 'utf8').split('\n');
    expect(lines.length).toBeGreaterThan(160_000);
    expect(new Set(lines.map((line) => line.split('\t')[0])).size).toBe(lines.length);
    const sounds = [...new Set(lines.flatMap((line) => [...line.split('\t').slice(1).join('')]))];
    expect(sounds.length).toBeGreaterThan(40);
    expect(tokenize(sounds.join(''))).toHaveLength(sounds.length + 2);
  });
});
