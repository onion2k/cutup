/**
 * Music and effects that are made by a model from what somebody writes: what can be asked for, what is taken for an answer to
 * that, and what there is to know of a take before it is kept. The model itself runs beside the page, by `build/maker.ts`, which
 * goes by the same rules as the page does.
 */
import { CUES, type CueId } from './cues';
import { loose } from './loose';
import { loudnessOf } from './loudness';
import { MOMENTS, type Stereo } from './mix';
import { cutShort, LONGEST_TEXT, MOST_GAIN, PARTS, RATE } from './project';

/** Seconds of each, as few and as many as can be asked for, and as many as are usual. */
export const MAKES = {
  music: { words: 'Music', least: 10, most: 180, usual: 60 },
  effect: { words: 'Effect', least: 1, most: 15, usual: 3 },
} as const;
export type Making = keyof typeof MAKES;
/** More is left out, as of all that is typed. */
export const LONGEST_WISH = LONGEST_TEXT;
export const MOST_TAKES = 6;
/** Larger than any that is asked for, and a whole number, as the model has it. */
export const MOST_SEED = 2 ** 31;

/** One take that is asked for. The same seed with the same words gives the same again. */
export interface Wish {
  readonly make: Making;
  readonly says: string;
  readonly seconds: number;
  readonly seed: number;
  /** What is done with the sound that is sent along with it. Without one it is made from its words alone. */
  readonly base?: Base;
}
/** What can be done with a take, each in seconds of it: a part made again, going on from a moment, or others that are like it. */
export type Base =
  | { readonly way: 'redo'; readonly from: number; readonly to: number }
  | { readonly way: 'longer'; readonly from: number }
  | { readonly way: 'like'; readonly far: number };
export type Way = Base['way'];
export const WAYS: Readonly<Record<Way, string>> = {
  redo: 'Redo a part',
  longer: 'Make longer',
  like: 'More like this',
};
/** The least of a sound that is made again or added, in seconds. */
export const LEAST_PART = 1;
/** How far from a take another is, as the model has it: nought would be the same again, and 1 has nothing of it. */
export const FARS: readonly (readonly [far: number, words: string])[] = [
  [0.4, 'Close to it'],
  [0.6, 'Some way off'],
  [0.8, 'Far off'],
];
const [NEAREST, FARTHEST] = [0.1, 1];
/** How much of its end is made again where a take goes on, as it mostly comes to an end there, in seconds. */
const ENDING = 8;

/** What can be done with a take that lasts so many seconds. An effect is too short for the other two. */
export function waysOf(make: Making, lasts: number): readonly Way[] {
  if (make === 'effect') return ['like'];
  const ways: Way[] = lasts >= 2 * LEAST_PART ? ['redo'] : [];
  if (lasts + LEAST_PART <= MAKES.music.most) ways.push('longer');
  return [...ways, 'like'];
}
/** What each begins with, for a take that lasts so many seconds: of a part, the third quarter of it. */
export function usualBase(way: Way, lasts: number): Base {
  const tenth = (at: number) => Math.floor(at * 10) / 10;
  if (way === 'like') return { way, far: FARS[1]![0] };
  if (way === 'longer') return { way, from: tenth(Math.max(lasts / 2, lasts - ENDING)) };
  const from = tenth(lasts / 2);
  return { way, from, to: Math.min(tenth(lasts), Math.max(from + LEAST_PART, tenth(lasts * 0.75))) };
}
/** What a take came from, for whoever reads it. */
export function baseSaid(base: Base, name: string): string {
  if (base.way === 'redo') return `${name}, with ${base.from.toFixed(1)} to ${base.to.toFixed(1)} s made again.`;
  if (base.way === 'longer') return `${name}, going on from ${base.from.toFixed(1)} s.`;
  const nearest = FARS.reduce((a, b) => (Math.abs(b[0] - base.far) < Math.abs(a[0] - base.far) ? b : a));
  return `Like ${name}, ${nearest[1].toLowerCase()}.`;
}
function baseFrom(value: unknown, make: Making, seconds: number): Base | { readonly refused: string } {
  const { way, from, to, far } = loose(value) ?? {};
  const within = (at: unknown, least: number, most: number): at is number => typeof at === 'number' && at >= least && at <= most; // prettier-ignore
  if (way === 'like')
    return within(far, NEAREST, FARTHEST) ? { way, far } : { refused: 'It does not say how far off it is to be.' };
  if (way !== 'redo' && way !== 'longer') return { refused: 'What is to be done with the sound is not known.' };
  if (make !== 'music') return { refused: 'That can be done with music alone.' };
  if (!within(from, 0, seconds - LEAST_PART)) return { refused: 'It begins nowhere in the sound.' };
  if (way === 'longer') return { way, from };
  // A tenth and a tenth are not always two.
  return within(to, from + LEAST_PART - 1e-6, seconds) ? { way, from, to } : { refused: 'It ends nowhere in the sound, or too soon.' }; // prettier-ignore
}
/** What was asked for by anyone at all, or why it is refused. */
export function wishFrom(value: unknown): Wish | { readonly refused: string } {
  const { make, says, seconds, seed, base } = loose(value) ?? {};
  if (typeof make !== 'string' || !Object.hasOwn(MAKES, make)) return { refused: 'It is neither music nor an effect.' };
  const { least, most } = MAKES[make as Making];
  const words = (typeof says === 'string' ? says.slice(0, LONGEST_WISH) : '').replace(/\s+/g, ' ').trim();
  if (!words) return { refused: 'It says nothing of how it is to sound.' };
  if (!Number.isInteger(seconds) || (seconds as number) < least || (seconds as number) > most)
    return { refused: `It is to last from ${least} to ${most} seconds.` };
  if (!Number.isInteger(seed) || (seed as number) < 0 || (seed as number) >= MOST_SEED)
    return { refused: 'Its seed is no whole number that can be had.' };
  const wish = { make: make as Making, says: words, seconds: seconds as number, seed: seed as number };
  if (base === undefined) return wish;
  const its = baseFrom(base, wish.make, wish.seconds);
  return 'refused' in its ? its : { ...wish, base: its };
}

/** A way to begin: what it is called, and how it is to sound, which is there to be changed. */
export interface Idea {
  readonly name: string;
  readonly says: string;
  /** Of an effect, the kind it is for. */
  readonly of?: CueId;
  /** How long one of those is best, where that is not as usual. */
  readonly seconds?: number;
}

/** Those to begin with, by which the first sounds were made that were kept. */
export const IDEAS: Readonly<Record<Making, readonly Idea[]>> = {
  music: [
    {
      name: 'Bright',
      says: 'Bright modern technology background music, plucked synths, light drums, optimistic, 112 bpm',
    },
    { name: 'Synthwave', says: 'Retro synthwave with a driving bass line and bright synths, 120 bpm' },
    { name: 'Tense', says: 'Dark minimal electronic pulse, low synth bass, ticking percussion, suspense documentary, 100 bpm' }, // prettier-ignore
    { name: 'Ambient', says: 'Slow ambient pads with soft bells, for a nature documentary' },
    { name: 'Curious', says: 'Curious playful minimal electronic background music, pizzicato, marimba, soft bass, light percussion, 105 bpm' }, // prettier-ignore
    { name: 'Lo-fi', says: 'Warm mellow lo-fi hip hop, electric piano, soft drums, round bass, 84 bpm' },
    { name: 'Uplifting', says: 'Uplifting inspiring background music, piano, warm strings, gentle build, 96 bpm' },
    { name: 'Funky', says: 'Upbeat funky groove, clean electric guitar, slap bass, tight drums, 108 bpm' },
  ],
  effect: (
    [
      ['whoosh', 2, 'Fast cinematic whoosh transition'],
      ['zoom', 2, 'Fast rising whoosh zoom ending in a soft low hit'],
      ['glitch', 2, 'Digital glitch, short stuttering static and data noise'],
      ['drop', 2, 'Single water drop falling into still water, close, with echo'],
      ['shatter', 3, 'Pane of glass shattering, shards falling'],
      ['shutter', 1, 'Camera shutter click, single, close'],
      ['burn', 3, 'Burst of fire igniting and burning away, crackle'],
      ['impact', 3, 'Deep cinematic impact hit with a long tail'],
      ['chime', 3, 'Soft warm bell chime, short gentle notification, two notes'],
      ['pop', 1, 'Single soft bubble pop, close'],
    ] as const
  ).map(([of, seconds, says]) => ({ name: CUES[of], says, of, seconds })),
};

/** What one is called until somebody says otherwise: by what it is for, or by its first words, and the first number that is free. */
export function takeName(says: string, its: Pick<Idea, 'name'> | undefined, taken: readonly string[]): string {
  const words =
    its?.name ??
    says
      .split(/[,.;:]/)[0]!
      .trim()
      .split(/\s+/)
      .slice(0, 4)
      .join(' ');
  const name = cutShort(words, 60);
  const had = new Set(taken.map((one) => one.toLowerCase()));
  for (let n = 1; ; n++) {
    const one = `${name ? name[0]!.toUpperCase() + name.slice(1) : 'Sound'} ${n}`;
    if (!had.has(one.toLowerCase())) return one;
  }
}

/** How loud an effect is played, in LUFS, and how near to the most there can be its highest moment may come. */
const [EVEN, PEAK] = [-18, 0.9];
/** What is measured at once for the loudest moment, and how far on the next of those is. */
const [WINDOW, HOP] = [MOMENTS / 50, MOMENTS / 200];

/**
 * Of an effect, what in it falls on the cut, which is its loudest moment, in hundredths of a frame, and how loud it is played,
 * in hundredths, for all to be alike. Nothing of one that is silent.
 */
export function hitOf(sound: Stereo): { readonly hit: number; readonly gain: number } | undefined {
  const { left, right } = sound;
  let peak = 0;
  for (let i = 0; i < left.length; i++) peak = Math.max(peak, Math.abs(left[i]!), Math.abs(right[i]!));
  if (peak < 0.001) return undefined;
  let [most, at] = [0, 0];
  for (let from = 0; from < left.length; from += HOP) {
    const ends = Math.min(left.length, from + WINDOW);
    let sum = 0;
    for (let i = from; i < ends; i++) sum += left[i]! ** 2 + right[i]! ** 2;
    if (sum > most) [most, at] = [sum, (from + ends) / 2];
  }
  const work = loudnessOf(sound);
  let step = work.next();
  while (!step.done) step = work.next();
  const room = PEAK / peak;
  const up = step.value === undefined ? room : Math.min(room, 10 ** ((EVEN - step.value) / 20));
  const gain = Math.max(1, Math.min(MOST_GAIN, Math.round(up * 100)));
  return { hit: Math.round((at / MOMENTS) * RATE * PARTS), gain };
}
