/**
 * Words out of what the model gives, which is pieces of words, some of them for sounds that nobody said. Which pieces
 * make a word, which are to be believed, and where in the sound each word is, are all worked out here, by sums alone.
 */
export interface Word {
  /** With its punctuation, and no spaces round it. */
  readonly says: string;
  /** In seconds of the sound that was given. */
  readonly from: number;
  readonly to: number;
}
/** A piece of a word, as the model gives it. */
export interface Token {
  /** Which stretch of words it is of, as the model parts them, and how likely nobody speaks there, from 0 to 1. */
  readonly segment: number;
  readonly silent: number;
  /** How sure the model is of it: 0 is wholly, and less is less. */
  readonly sure: number;
  /** When it is over, in seconds, more or less. */
  readonly ends: number;
  /** Its letters in UTF-8, which may be a part of one alone. */
  readonly letters: Uint8Array;
}
/** A word that is known by its end alone. */
export interface Heard {
  readonly says: string;
  readonly ends: number;
}
/** How many moments there are to a second of the sound that is heard. */
export const RATE = 16_000;

/**
 * What is taken for speech. Of 43 stretches of real speech none was likelier to be silence than 0.15, but for two of one word or
 * two at an end, at 0.25 and 0.34, and all but that last were surer than -1.15. Silence comes as 'you' at 0.94, and water that is
 * poured as 'Thanks for watching!' at 0.47.
 */
const [SILENT, UNSURE] = [0.4, -1.25];

/** Those of them that somebody is likely to have said. */
export function believed(tokens: readonly Token[]): Token[] {
  const sums = new Map<number, { sure: number; count: number }>();
  for (const { segment, sure } of tokens) {
    const sum = sums.get(segment) ?? { sure: 0, count: 0 };
    sums.set(segment, { sure: sum.sure + sure, count: sum.count + 1 });
  }
  return tokens.filter(({ segment, silent }) => {
    const { sure, count } = sums.get(segment)!;
    return silent <= SILENT && sure / count >= UNSURE;
  });
}

const CLOSES: Readonly<Record<string, string>> = { '[': ']', '(': ')', '*': '*' };
/** Leaves out what stands for a sound, such as [BLANK_AUDIO], (upbeat music) and ♪, which may be of several words. */
function spoken(words: readonly Heard[]): Heard[] {
  const all: Heard[] = [];
  for (let i = 0; i < words.length; i++) {
    const { says, ends } = words[i]!;
    const close = CLOSES[says[0]!];
    if (close) {
      const last = words.findIndex((word, j) => j >= i && word.says.slice(j === i ? 1 : 0).includes(close));
      // What is never closed is a slip of the pen, and only the sign for it goes.
      if (last >= 0) {
        i = last;
        continue;
      }
    }
    const kept = says.replace(/[[\]()*♪♫]/g, '');
    if (/[\p{L}\p{N}]/u.test(kept)) all.push({ says: kept, ends });
    // A dash that stands alone is no word, and neither is a mark that a space came before.
    else if (/^[.,?!…]+$/.test(kept) && all.length && !/[.,?!…]$/.test(all.at(-1)!.says))
      all.push({ ...all.pop()!, says: `${words[i - 1]!.says}${kept}` });
  }
  return all;
}

/** Whole words of the pieces: each begins with the space before it, and what has none belongs to the one before. */
export function joined(tokens: readonly Token[]): Heard[] {
  const all: { letters: number[]; ends: number; segment: number }[] = [];
  for (const { letters, ends, segment } of tokens) {
    const word = all.at(-1);
    if (!letters.length) continue;
    if (!word || letters[0] === 32 || word.segment !== segment) all.push({ letters: [...letters], ends, segment });
    else {
      word.letters.push(...letters);
      // A full stop is over when the pause after it is, and no part of the word.
      if (!/^[.,?!:;"'…]+$/.test(new TextDecoder().decode(letters))) word.ends = ends;
    }
  }
  const decoder = new TextDecoder();
  return spoken(
    all
      .map(({ letters, ends }) => ({
        says: decoder
          .decode(Uint8Array.from(letters))
          .replace(/\uFFFD/g, '')
          .trim(),
        ends,
      }))
      .filter(({ says }) => says),
  );
}

const plain = (says: string) => says.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
/**
 * Without what the model says over and over once it is caught in a loop, which people do not: more than five times, or
 * something long more than twice. The first of them is kept, and `looped` says whether there was any.
 */
export function unlooped(words: readonly Heard[]): { readonly words: Heard[]; readonly looped: boolean } {
  const all: Heard[] = [];
  let looped = false;
  // One such as AHHHHHHH is a loop of its own.
  const left = words.filter(({ says }) => !/(\p{L})\1{5}/iu.test(says) || ((looped = true), false));
  const said = left.map(({ says }) => plain(says));
  for (let i = 0; i < left.length; i++) {
    all.push(left[i]!);
    for (let size = 1; size <= 20 && all.length >= size; size++) {
      const start = i + 1 - size;
      let times = 1;
      while (said.slice(start, i + 1).every((one, j) => said[start + times * size + j] === one)) times++;
      if (times <= 5 && !(times > 2 && times * size > 14)) continue;
      looped = true;
      i += (times - 1) * size;
      break;
    }
  }
  return { words: all, looped };
}

/**
 * How many seconds before a word is over the model says that it is, as it was measured against 1,074 words of real speech whose
 * places are known: more for a longer word, and before a pause as much as the last of these.
 */
const [EARLY, EACH_LETTER, LATEST] = [0.02, 0.02, 0.6];
/** How many moments to either side of a join a quieter one is looked for. */
const NEAR = 3;
/** The shortest a word is, in seconds, and the longest: so much, and so much for each letter. */
const [LEAST, MOST, MOST_LETTER] = [0.06, 0.5, 0.1];
/** How long a moment is by which it is known how loud it is, in seconds. */
const STEP = 0.01;

/** Each moment: whether anything can be heard in it, beside what there is to hear all the time. */
export function loudness(sound: Float32Array): {
  readonly heard: readonly boolean[];
  readonly loud: readonly number[];
} {
  const size = RATE * STEP;
  const loud = Array.from({ length: Math.ceil(sound.length / size) }, (_, i) => {
    // Over 25 ms, or a low voice would come and go.
    const [from, to] = [Math.max(0, i * size - size * 0.75), Math.min(sound.length, (i + 1.75) * size)];
    let sum = 0;
    for (let at = from; at < to; at++) sum += sound[at]! ** 2;
    return Math.sqrt(sum / (to - from));
  });
  const sorted = [...loud].sort((a, b) => a - b);
  const [quiet, voice] = [sorted[Math.floor(sorted.length * 0.1)] ?? 0, sorted[Math.floor(sorted.length * 0.9)] ?? 0];
  const least = Math.max(quiet * 2, voice * 0.05, 1e-4);
  return { heard: loud.map((one) => one > least), loud };
}

/** Where in the sound each word is, by when it is over and by how loud it is there. */
export function placed(words: readonly Heard[], sound: Float32Array): Word[] {
  const { heard, loud } = loudness(sound);
  const whole = sound.length / RATE;
  const pauses: { from: number; to: number }[] = [];
  for (let i = 0; i < heard.length; i++) {
    if (heard[i]) continue;
    const from = i;
    while (i < heard.length && !heard[i]) i++;
    if (i - from >= 10 || !from || i === heard.length) pauses.push({ from: from * STEP, to: i * STEP });
  }
  // The model says that a word is over while it still sounds, so what parts it from the next is a pause that begins after that.
  const joins = words.map(({ says, ends }, i) => {
    const next = words[i + 1]?.ends ?? whole;
    const near = pauses.filter(({ from, to }) => from < next && to > ends && from <= ends + LATEST);
    if (near.length) return near.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a));
    // Or the quietest moment about there, where they run into each other.
    const end = ends + Math.min(EARLY + EACH_LETTER * plain(says).length, (next - ends) * 0.7);
    let best = Math.round(end / STEP);
    for (let j = best - NEAR; j <= best + NEAR; j++) if ((loud[j] ?? Infinity) < (loud[best] ?? Infinity)) best = j;
    return { from: best * STEP, to: best * STEP };
  });
  const least = Math.min(LEAST, whole / words.length);
  let before = 0;
  return words.map(({ says }, i) => {
    // None is without a length, or has no room left for those after it.
    const to = Math.max(before + least, Math.min(whole - least * (words.length - 1 - i), joins[i]!.from));
    const opens = i ? joins[i - 1]!.to : (pauses.findLast((pause) => pause.to < to - least)?.to ?? 0);
    // Whatever else there is to hear, nobody takes longer than so much over a word.
    const from = Math.max(before, Math.min(to - least, Math.max(opens, to - MOST - MOST_LETTER * says.length)));
    before = to;
    return { says, from, to };
  });
}
