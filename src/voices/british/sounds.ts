/**
 * British sounds in the letters that our voices know. The British ones were taught with the letters of American speech beside
 * the sound of Britons, so that the `ɑ` of "hot" comes out as a Briton has it, while the letters of British dictionaries, such
 * as `ɒ`, mean nothing to them. It is used as the list of words is made, by `build.mjs`, and for what eSpeak NG says.
 */

/** One sound: a letter, or a vowel with the `ː`, `ə` or `ɹ` that is part of it. Its stress is before it, if it has any. */
export interface Sound {
  readonly is: string;
  readonly stress: string;
}
const VOWEL = /^[AIOQWYaiuæɑɒɔəɛɜɪʊʌᵻᵊ]/;
export const isVowel = (one: Sound | undefined): boolean => !!one && VOWEL.test(one.is);

const LONG = /^[ɑɜɔɛiuə]ː/;
/** These two are one sound where it is stressed, as in "near", and two where it is not, as in "area". */
const NEAR = /^[ɪʊ]ə/;

/** The sounds of a British word. A stress goes to the vowel after it. */
export function soundsIn(word: string): Sound[] {
  const all: Sound[] = [];
  let stress = '';
  for (let left = word; left;) {
    const is =
      (LONG.exec(left) ?? (stress ? NEAR.exec(left) : null))?.[0] ?? String.fromCodePoint(left.codePointAt(0)!);
    left = left.slice(is.length);
    if (is === 'ˈ' || is === 'ˌ') stress = is;
    else {
      const vowel = VOWEL.test(is);
      all.push({ is, stress: vowel ? stress : '' });
      if (vowel) stress = '';
    }
  }
  return all;
}

/** How each is written for a voice, where that is another way. The rest are the same, but for a `ː`. */
const OWN: Readonly<Record<string, string>> = {
  ɑː: 'ɑɹ',
  ɜː: 'ɜɹ',
  əː: 'ɜɹ',
  ɔː: 'ɔɹ',
  ɛː: 'ɛɹ',
  ɪə: 'ɪɹ',
  ʊə: 'ʊɹ',
  ɒ: 'ɑ',
  Q: 'O',
  a: 'æ',
};
/** One sound as a voice is asked for it, by what comes after it. */
export function ownOf(is: string, next: Sound | undefined): string {
  if (is === 'ɪ' && next?.is === 'ə') return 'i';
  const own = OWN[is] ?? is.replace('ː', '');
  // An `ɹ` that is said anyway is not written twice, but for that of "hurry", which American has with both.
  return own.length > 1 && next?.is === 'ɹ' && own !== 'ɜɹ' ? own[0]! : own;
}

/** A British word as a voice is asked for it, by how it is written, as an `r` at its end that nobody hears is still wanted. */
export function asked(british: string, word: string): string {
  const all = soundsIn(british);
  const said = all.map(({ is, stress }, i) => stress + ownOf(is, all[i + 1])).join('');
  return /(?:[aeou]r|re|our)(?:['’]?s)?$/i.test(word) ? said.replace(/ə(z?)$/, 'əɹ$1') : said;
}

/** What eSpeak NG writes in another way than the dictionaries, longest first. It has a `^` between two that are one sound. */
const WRITTEN: readonly (readonly [string, string])[] = [
  ['a^ɪ^ə', 'Iə'],
  ['a^ʊ^ə', 'Wə'],
  ['a^ɪ', 'I'],
  ['a^ʊ', 'W'],
  ['e^ɪ', 'A'],
  ['ɔ^ɪ', 'Y'],
  ['ə^ʊ', 'Q'],
  ['o^ʊ', 'Q'],
  ['e^ə', 'ɛː'],
  ['i^ə', 'ɪə'],
  ['d^ʒ', 'ʤ'],
  ['t^ʃ', 'ʧ'],
  ['ə^l', 'ᵊl'],
  ['n̩', 'ᵊn'],
  ['l̩', 'ᵊl'],
  ['ɔ̃', 'ɒn'],
  ['ʲ', ''],
  ['r', 'ɹ'],
  ['x', 'k'],
  ['ç', 'k'],
  ['ɬ', 'l'],
  ['ɐ', 'ə'],
  ['ɾ', 't'],
  ['ʔ', 't'],
  ['e', 'ɛ'],
  ['o', 'ɒ'],
];
/** What eSpeak NG says of a British word, as a dictionary would have it. */
export const fromEspeak = (said: string): string =>
  WRITTEN.reduce((all, [from, to]) => all.replaceAll(from, to), said.replace(/\([^)]*\)/g, ''))
    .replace(/[\^_\p{M}-]/gu, '')
    .trim();

/** What is guessed at goes through what makes it American, which these two of its sounds are hidden from. */
const HIDDEN: readonly (readonly [string, string])[] = [
  ['ː', '\uE000'],
  ['ɪə', 'ɪ\uE001ə'],
];
export const hidden = (said: string): string => HIDDEN.reduce((all, [one, as]) => all.replaceAll(one, as), said);
/**
 * What goes by a list of words, as a British dictionary has it: no `t` is said as Americans do in "city", and the vowel before
 * an ending is one that is there.
 */
export const asReceived = (said: string): string =>
  HIDDEN.reduce((all, [one, as]) => all.replaceAll(as, one), said.replaceAll('T', 't').replaceAll('ᵻ', 'ɪ'));
