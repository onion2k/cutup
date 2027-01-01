/**
 * English as Britons say it: which words they say in another way than Americans, by a list that `british/build.mjs` makes of the
 * dictionaries of misaki, and how they would say those that it does not have. The rest are as in the American list, which is
 * what the British voices were taught with. They have the accent themselves, and only need telling where a word is another.
 */
import list from './british/words.txt?bytes';
import { bytesOf } from './bytes';
import type { Guess, Lexicon } from './english';

/** Letters that it can guess at. What else there is, such as a face, is not said by any voice. */
const LATIN = /\p{Script=Latin}/u;

let guessing: Promise<(word: string) => string> | undefined;
/** A word that is in no list. What guesses at it is kept, unless it could not be had. */
const guess: Guess = async (word) => {
  if (!LATIN.test(word)) return word;
  guessing ??= import('./guess').then(({ open }) => open());
  try {
    return (await guessing)(word);
  } catch (error) {
    guessing = undefined;
    throw error;
  }
};

/** A name has a capital where the list has none, and the other way about. */
const twinOf = (word: string) => {
  const [low, high] = [word.toLowerCase(), word.slice(0, 1).toUpperCase() + word.slice(1).toLowerCase()];
  return word === low ? high : word === high ? low : undefined;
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
