/**
 * English as Britons say it, in the sounds of British dictionaries, for voices that were taught with those: the ones of Kokoro.
 * The small ones were not, and go by `british.ts`. The list is made by `british/build.mjs`, of the dictionaries of misaki, by
 * which Kokoro was taught too.
 */
import list from './british/received.txt?bytes';
import { hidden } from './british/sounds';
import { twinOf, unlisted } from './british/unlisted';
import { bytesOf } from './bytes';
import type { Guess, Lexicon } from './english';

/** How a word is said, and how it is where nothing comes after it, for those few that have both. */
export function readList(text: string): Map<string, string | { readonly DEFAULT: string; readonly None: string }> {
  return new Map(
    text.split('\n').map((line) => {
      const [word, said, last] = line.split('\t') as [string, string, string?];
      return [word, last ? { DEFAULT: said, None: last } : said];
    }),
  );
}
export function lexiconOf(words: ReadonlyMap<string, unknown>): Lexicon {
  const get = (word: string) => words.get(word) ?? words.get(twinOf(word) ?? word);
  return { get, raw: get, has: (word) => get(word) !== undefined };
}
export async function received(): Promise<{ readonly lexicon: Lexicon; readonly guess: Guess }> {
  const words = readList(new TextDecoder().decode(await bytesOf(list)));
  return { lexicon: lexiconOf(words), guess: async (word) => hidden((await unlisted(word)) ?? word) };
}
