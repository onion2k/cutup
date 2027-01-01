/** The sounds that British voices are asked for: what Britons say in another way, and what is worked out for a word of no list. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { asked, fromEspeak } from '../src/voices/british/sounds';
import { american, british, type Sounds } from '../src/voices/english';
import { open } from '../src/voices/guess';
import { tokenize } from '../src/voices/mesm/frontend/tokenizer.mjs';

let [here, there]: Sounds[] = [];
beforeAll(async () => {
  [here, there] = await Promise.all([british(), american()]);
});
const lines = readFileSync('src/voices/british/words.txt', 'utf8').split('\n');

it('what works out words is the files that build.sh made', () => {
  const sums = readFileSync('src/voices/espeak/SHA256SUMS', 'utf8').trim().split('\n');
  expect(sums).toHaveLength(5);
  for (const line of sums) {
    const [sum, name] = line.split(/ +/);
    const is = createHash('sha256')
      .update(readFileSync(`src/voices/espeak/${name}`))
      .digest('hex');
    expect(is, name).toBe(sum);
  }
});

describe('a word that is in a list', () => {
  it('is said as Britons say it', async () => {
    expect(await here!('bath, path, dance, glass, after, can’t, half')).toBe('bˈɑɹθ, pˈɑɹθ, dˈɑɹns, ɡlˈɑɹs, ˈɑɹftəɹ, kˈɑɹnt, hˈɑɹf'); // prettier-ignore
    expect(await here!('tomato schedule privacy')).toBe('təmˈɑɹTO ʃˈɛʤul pɹˈɪvəsi');
    expect(await here!('herb garage aluminium')).toBe('hˈɜɹb ɡˈæɹɑʤ ˌæljumˈɪniəm');
    expect(await here!('new tunes, clerk, hurry')).toBe('njˈu tjˈunz, klˈɑɹk, hˈʌɹi');
    expect(await here!('Gen Z at the mall')).toBe('ʤˈɛn zˈɛd æt ðə mˈɔl');
  });
  it('is so with an ending too, and as the first of a sentence', async () => {
    expect(await here!('Dances danced dancing asking')).toBe('dˈɑɹnsᵻz dˈɑɹnst dˈɑɹnsɪŋ ˈɑɹskɪŋ');
    expect(await here!('castles’ paths')).toBe('kˈɑɹsᵊlz pˈɑɹðz');
    // A name that is typed with no capital is still that.
    expect(await here!('norwich')).toBe('nˈɔɹɪʤ');
  });
  it('is as it was where both say the same, which is what the voices were taught', async () => {
    const same = 'No, the water in a hot bottle is better for a bird than words here, near a real idea, actually. It costs $4,000, or 3.5%.'; // prettier-ignore
    expect(await here!(same)).toBe(await there!(same));
    expect(await here!('AI, and two CEOs.')).toBe(await there!('AI, and two CEOs.'));
  });
  it('is as it was for the other voices, also as both are asked at once', async () => {
    const said = await Promise.all([here!('bath'), there!('bath'), here!('Zorblax'), there!('bath'), here!('bath')]);
    expect(said).toEqual(['bˈɑɹθ', 'bˈæθ', 'zˈɔɹblæks', 'bˈæθ', 'bˈɑɹθ']);
    // Also in the middle of one, which waits for what works out a word.
    expect((await Promise.all([here!('bath Zorblax'), there!('bath')]))[0]).toBe('bˈɑɹθ zˈɔɹblæks');
  });
  it('has nothing in it that a voice does not know', () => {
    expect(lines.length).toBeGreaterThan(200_000);
    const sounds = new Set(lines.flatMap((line) => [...(line.split('\t')[1] ?? '')]));
    expect(sounds.size).toBeGreaterThan(40);
    for (const one of sounds) expect('AIOWYbdfhijklmnpstuvwzæðŋɑɔəɛɜɡɪɹɾʃʊʌʒʔʤʧˈˌθᵊᵻ', one).toContain(one);
    // One said as Americans say it has no more on its line, and no word is there twice.
    expect(new Set(lines.map((line) => line.split('\t')[0])).size).toBe(lines.length);
  });
});

describe('a word that is in no list', () => {
  it('is worked out as a Briton would read it', async () => {
    expect(await here!('a Zorblax, with Kubernetes')).toBe('ɐ zˈɔɹblæks, wɪð kˌubənˈɛtiz');
    expect(await here!('naïve façade')).toBe('nIˈiv fəsˈɑɹd');
    // All of it, where it is more than one sentence to eSpeak NG.
    expect((await open())('Zorb. Klax.')).toBe('zˈɔːb klˈaks');
    // What it is asked first and last is no matter, nor how often.
    expect(await here!('Zorblax')).toBe(await here!('Zorblax'));
  });
  it('is left alone if it has no letter it could be read by', async () => {
    expect(await here!('Hot 🎉 日本')).toBe('hˈɑt 🎉 日本');
  });
  it('is in letters that a voice knows, whatever it is', async () => {
    for (const word of [
      'Llanfairpwll',
      'Xylqr',
      'pfft',
      'wfh.io',
      'Ångström',
      'señorita',
      'Bjørk',
      'foo-bar',
      'x9z',
      "O'Zorb's",
    ]) {
      const said = await here!(word);
      expect(said, word).toMatch(/[\p{L}]/u);
      // One for each, with the one that begins and the one that ends.
      expect(tokenize(said).length, `${word}: ${said}`).toBe([...said].length + 2);
      expect(said, word).not.toMatch(/[ɒQaeorxɐː^]/u);
    }
  });
});

it('a sound of Britain is asked for by the letters that voices were taught', () => {
  expect(asked('bˈɑːθ', 'bath')).toBe('bˈɑɹθ');
  expect(asked('ɡˈQɪŋ', 'going')).toBe('ɡˈOɪŋ');
  expect(asked('nˈɪə', 'near')).toBe('nˈɪɹ');
  expect(asked('ˈɛːɹɪə', 'area')).toBe('ˈɛɹiə');
  // An `r` that is written at the end is asked for, and no other.
  expect([asked('kˈɒdə', 'coder'), asked('kˈɒdə', 'coda'), asked('kˈɒdəz', "coder's")]).toEqual(['kˈɑdəɹ', 'kˈɑdə', 'kˈɑdəɹz']); // prettier-ignore
  expect(fromEspeak('t^ʃˈe^ɪnd^ʒ ɡˈə^ʊ (fr)ʁˈɛ(en)')).toBe('ʧˈAnʤ ɡˈQ ʁˈɛ');
});
