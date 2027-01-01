/** How a Briton says a word that is in no list, as `guess.ts` works it out, which is fetched only once there is such a word. */

/** Letters that it can guess at. What else there is, such as a face, is not said by any voice. */
const LATIN = /\p{Script=Latin}/u;

let guessing: Promise<(word: string) => string> | undefined;
/** As a dictionary would have it, or nothing where it has no letters to go by. What works it out is kept, unless it could not be had. */
export async function unlisted(word: string): Promise<string | undefined> {
  if (!LATIN.test(word)) return undefined;
  guessing ??= import('../guess').then(({ open }) => open());
  try {
    return (await guessing)(word);
  } catch (error) {
    guessing = undefined;
    throw error;
  }
}

/** A name has a capital where the list has none, and the other way about. */
export const twinOf = (word: string): string | undefined => {
  const [low, high] = [word.toLowerCase(), word.slice(0, 1).toUpperCase() + word.slice(1).toLowerCase()];
  return word === low ? high : word === high ? low : undefined;
};
