// Writes words.txt again: every word that the dictionaries of misaki have, and how a British voice is asked for it where that is
// not as the American list has it. And received.txt: how those of Britain have them, for voices that were taught by those. It wants the network, and curl.
//   node src/voices/british/build.mjs
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stdout } from 'node:process';
import { setEspeak } from '../mesm/frontend/espeak_chain.mjs';
import { g2p, useFullLexicon } from '../mesm/frontend/misaki_lite.mjs';
import { asked, asReceived, isVowel, ownOf, soundsIn } from './sounds.ts';

const FROM = 'https://raw.githubusercontent.com/hexgrad/misaki/fba1236595f2d2bf21d414ba6e57d25256afada3/misaki/data';
const SUMS = {
  gb_gold: '29e62f4b60261c88f7f3c2c7811ca3825978948090b72d2b27d565b729282f71',
  gb_silver: '48131e2d92ccc41655f4543e87e0f938e71463eb5a54be7f0693bb712ebb6bce',
  us_gold: 'dc414872a49a28ae6c141463d502fd945f3b2fde040484fdc47d00cc4612686f',
  us_silver: 'de8f67be911bb6c659187b4a65fd966b6a30e56350e0f790d763210b053ac475',
};
const fetched = (name) => {
  const text = execFileSync('curl', ['-sSfL', `${FROM}/${name}.json`], { maxBuffer: 1e8 });
  if (createHash('sha256').update(text).digest('hex') !== SUMS[name]) throw new Error(`${name} is not as it was.`);
  return new Map(Object.entries(JSON.parse(text)));
};
const [whole, ...others] = Object.keys(SUMS).map(fetched);
const plain = (all) => new Map([...all].map(([word, said]) => [word, said?.DEFAULT ?? said]));
const [british, more, american, rest] = [whole, ...others].map(plain);

/** The sounds of an American word, where a vowel and the `ɹ` after it are one, but before another vowel. */
function americanIn(word) {
  const each = soundsIn(word);
  const all = [];
  for (let i = 0; i < each.length; i++) {
    const [one, next] = [each[i], each[i + 1]];
    const ends = next?.is === 'ɹ' && /^[ɑɔɜɪɛʊə]$/.test(one.is) && !isVowel(each[i + 2]);
    if (ends) i++;
    // That of "hurry" has the `ɹ` in it and is followed by one as well.
    all.push(ends || (one.is === 'ɜ' && next?.is === 'ɹ') ? { ...one, is: `${one.is}ɹ` } : one);
  }
  return all;
}

/** Which American sounds a voice says as each British one by itself. Any is said as the same one. */
const SAME = {
  ɑː: 'ɑɹ ɑ',
  ɒ: 'ɑ ɔ ɔɹ ʌ',
  ɔː: 'ɔ ɔɹ ʊɹ ʊ',
  ɜː: 'ɜɹ ɜ',
  əː: 'ɜɹ ɜ',
  ɪə: 'ɪɹ ɪ',
  ʊə: 'ʊɹ ʊ',
  ɛː: 'ɛɹ ɛ æ',
  a: 'æ',
  Q: 'O',
  iː: 'i',
  uː: 'u',
  u: 'ʊ',
  ʊ: 'u',
  i: 'ɪ',
  ʌ: 'ə',
  t: 'ɾ ʔ',
};
/** And which weak ones, where neither is stressed. */
const WEAK = {
  ə: 'əɹ ᵊ ᵻ ɪ ʌ ʊ ɔɹ ɛ æ ɑ O i ɔ',
  ᵊ: 'ə əɹ ᵻ',
  ɪ: 'ᵻ ə i ɛ ᵊ',
  ɛ: 'ə ɪ ᵻ',
  ʊ: 'ə',
};
const has = (list, one) => !!list && list.split(' ').includes(one);
const main = ({ stress }) => stress === 'ˈ';
function apart(one, other) {
  if (one.is === other.is || has(SAME[one.is], other.is)) return 0;
  if (!main(one) && !main(other) && has(WEAK[one.is], other.is)) return 0;
  // A vowel is never laid beside a consonant.
  return isVowel(one) === isVowel(other) ? 1 : 3;
}
const SLIGHT = 0.01;
const unvoiced = ({ is }) => is === 'ə' || is === 'ᵊ' || is === 'ᵻ';
const round = (one) => !!one && /^[əʊu]$/.test(one.is);

/** One way of saying a word beside another: how far apart they are, and the American, with what is not the same as a Briton says it. */
function beside(said, usual) {
  const [ours, theirs] = [soundsIn(said), americanIn(usual)];
  // What only a Briton says. The `j` in "absolute" is hardly said by any.
  const silent = (i) => ours[i].is === 'j' && ours[i - 1]?.is === 'l' && ours[i + 1]?.is === 'uː';
  const faint = (i) => ours[i].is === 'ɪ' && !main(ours[i]) && ours[i + 1]?.is === 'n';
  const added = (i) => (unvoiced(ours[i]) || silent(i) || faint(i) ? SLIGHT : 1);
  // And what only an American does, of which an `ɹ` with no vowel after it is none.
  // The `w` that they write in "actually" is only how one vowel comes after another.
  const between = (j) => theirs[j].is === 'w' && round(theirs[j - 1]) && isVowel(theirs[j + 1]);
  const slight = (j) => unvoiced(theirs[j]) || (theirs[j].is === 'əɹ' && !main(theirs[j])) || between(j);
  const left = (j) => (slight(j) ? SLIGHT : theirs[j].is === 'ɹ' && !isVowel(theirs[j + 1]) ? 0 : 1);
  const cost = Array.from({ length: ours.length + 1 }, () => new Array(theirs.length + 1).fill(Infinity));
  const way = cost.map(() => []);
  cost[0][0] = 0;
  for (let i = 0; i <= ours.length; i++)
    for (let j = 0; j <= theirs.length; j++) {
      const from = (sum, by) => {
        if (sum < cost[i][j]) [cost[i][j], way[i][j]] = [sum, by];
      };
      if (i && j) from(cost[i - 1][j - 1] + apart(ours[i - 1], theirs[j - 1]), 'both');
      if (i) from(cost[i - 1][j] + added(i - 1), 'ours');
      if (j) from(cost[i][j - 1] + left(j - 1), 'theirs');
    }
  const words = [];
  let [i, j] = [ours.length, theirs.length];
  // Where only the one says what is stressed is no matter.
  const stressed = ours.some(main) && theirs.some(main);
  let differs = Math.floor(cost[i][j] + 0.5);
  while (i || j) {
    const by = way[i][j];
    if (by !== 'theirs') i--;
    if (by !== 'ours') j--;
    const [one, other] = [ours[i], theirs[j]];
    if (by === 'both') {
      // Two weak vowels are two sounds only where the first is an `i`, as in "aluminium".
      const same = !apart(one, other) && !(one.is === 'ɪ' && ours[i + 1]?.is === 'ə' && unvoiced(other));
      // The `ɹ` of "hurry" and of "Warwick" goes with the vowel for the one and by itself for the other, and is wanted once.
      const theirOwn = words[0] === 'ɹ' ? other.is.replace(/(?<=.)ɹ$/, '') : other.is;
      if (stressed && main(one) !== main(other)) differs++;
      words.unshift(one.stress + (same ? theirOwn : ownOf(one.is, ours[i + 1])));
    } else if (by === 'ours') {
      if (added(i) === 1 || unvoiced(one)) words.unshift(one.stress + ownOf(one.is, ours[i + 1]));
    } else if (left(j) === SLIGHT) words.unshift(other.is);
  }
  return { differs, as: words.join('') };
}
/** How a word is asked for, if not as Americans say it. */
function otherwise(said, usual) {
  // "Education" may be said with either, as may "nature", and most now say it as Americans do.
  const now = said.replace(/dj(?=[uʊə])/g, 'ʤ').replace(/tj(?=[ʊə])/g, 'ʧ');
  // Americans have the end of "Shakespeare" as one sound, and some dictionaries of Britain as two.
  const near = now.replace(/(?<![ˈˌ])([ɪʊ]ə)(?=z?$)/, 'ˌ$1');
  // And that of "idea" as two sounds, which the dictionaries of Britain have as one.
  const two = near.replace(/([ˈˌ])ɪə/g, '$1iːə');
  const least = [said, now, near, two].map((one) => beside(one, usual)).reduce((one, other) => (other.differs < one.differs ? other : one)); // prettier-ignore
  return least.differs ? least.as : undefined;
}

/** The word that one is made from by an ending, which the list of sounds makes it from as well. */
function stemOf(word) {
  const tries = [
    [/s$/, ''],
    [/(?:'s|es)$/, ''],
    [/ies$/, 'y'],
    [/d$/, ''],
    [/ed$/, ''],
    [/ing$/, ''],
    [/ing$/, 'e'],
    [/([b-df-hj-np-tv-z])\1ing$/, '$1'],
  ];
  for (const [ending, by] of tries) {
    const stem = word.replace(ending, by);
    if (stem !== word && british.has(stem) && american.has(stem)) return stem;
  }
  return undefined;
}

/** Where the dictionary is not what a Briton says now: the letter Z, which it has as Americans do, a mall, which is not Pall Mall, and AI, which is no sloth. */
const OURS = new Map([
  ['Z', 'zˈɛd'],
  ['mall', undefined],
  ['ai', undefined],
]);
const RECEIVED = new Map([
  ['Z', 'zˈɛd'],
  ['mall', 'mˈɔːl'],
  ['malls', undefined],
  ['houses', 'hˈWzɪz'],
  ['ai', undefined],
]);

const usual = (word) => american.get(word) ?? rest.get(word);
const lines = [];
let many = 0;
for (const word of [...new Set([british, more, american, rest].flatMap((one) => [...one.keys()]))].sort()) {
  if (!/\p{L}/u.test(word)) continue;
  const [says, said] = [usual(word), british.get(word) ?? more.get(word)];
  let as;
  if (said) as = says ? otherwise(said, says) : asked(said, word);
  // What is made from a word by an ending is left out where that says it right, which the second list, made by a machine, often
  // does not: it has "malls" with the vowel of "pals", and "asking" with that of "cat".
  const stem = british.has(word) && says ? undefined : stemOf(word);
  if (stem) {
    const known = otherwise(british.get(stem), american.get(stem));
    if (!said || !says || (/ɑː/.test(british.get(stem)) && /a/.test(said) && !/ɑː/.test(said))) continue;
    if (!known) as = undefined;
  }
  if (OURS.has(word)) as = OURS.get(word);
  if (as) many++;
  lines.push(as ? `${word}\t${as}` : word);
}
writeFileSync(join(import.meta.dirname, 'words.txt'), lines.join('\n'));
stdout.write(`${lines.length} words, ${many} of them said otherwise.\n`);

// What is made from a word by an ending is left out where the list makes the same of it.
const all = new Map([...new Map([...more, ...british, ...RECEIVED])].filter(([, said]) => said));
let hidden;
const get = (word) => (word === hidden ? undefined : all.get(word));
useFullLexicon({ get, raw: get, has: (word) => get(word) !== undefined }, { get: () => undefined, has: () => false });
// What it cannot make is no word at all.
setEspeak(() => Promise.resolve({ phonemize: () => Promise.resolve('') }));
const own = [];
for (const [word, said] of [...all].sort(([one], [other]) => (one < other ? -1 : 1))) {
  // "Used" is asked for by itself.
  const stem = word !== 'used' && /^[a-z']{3,}$/.test(word) && /(?:s|d|ing)$/.test(word) && stemOf(word);
  if (stem) {
    // The second list has "asking" with the vowel of "cat", which the word it is made from does not.
    if (!british.has(word) && /ɑː/.test(all.get(stem)) && /a/.test(said) && !/ɑː/.test(said)) continue;
    hidden = word;
    if (asReceived(await g2p(word)) === said) continue;
  }
  const last = whole.get(word)?.None;
  own.push([word, said, ...(last ? [last] : [])].join('\t'));
}
writeFileSync(join(import.meta.dirname, 'received.txt'), own.join('\n'));
stdout.write(`${own.length} words as Britons have them.\n`);
