/**
 * English as Britons say it: which words they say in another way than Americans, by a list that `british/build.mjs` makes of the
 * dictionaries of misaki, and how they would say those that it does not have. The rest are as in the American list, which is
 * what the British voices were taught with. They have the accent themselves, and only need telling where a word is another.
 */
import list from './british/words.txt?bytes';
import { asked } from './british/sounds';
import { twinOf, unlisted } from './british/unlisted';
import { bytesOf } from './bytes';
import type { Guess, Lexicon } from './english';

/** A word that is in no list, in the letters that the small voices know. */
const guess: Guess = async (word) => {
  const said = await unlisted(word);
  return said === undefined ? word : asked(said, word);
};

/** The list, over that of American English. */
export async function british(american: Lexicon): Promise<{ readonly lexicon: Lexicon; readonly guess: Guess }> {
  const lines = new TextDecoder().decode(await bytesOf(list)).split('\n');
  const words = new Map(
    lines.map((line): [string, string | undefined] => {
      const [word, said] = line.split('\t');
      return [word!, said];
    }),
  );
  const keyOf = (word: string) => {
    if (words.has(word)) return word;
    const twin = twinOf(word);
    return twin !== undefined && words.has(twin) ? twin : undefined;
  };
  const get = (word: string) => {
    const key = keyOf(word);
    return key === undefined ? undefined : (words.get(key) ?? american.get(word));
  };
  return { lexicon: { get, raw: get, has: (word) => keyOf(word) !== undefined }, guess };
}
