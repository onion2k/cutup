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
}
/** What was asked for by anyone at all, or why it is refused. */
export function wishFrom(value: unknown): Wish | { readonly refused: string } {
  const { make, says, seconds, seed } = loose(value) ?? {};
  if (typeof make !== 'string' || !Object.hasOwn(MAKES, make)) return { refused: 'It is neither music nor an effect.' };
  const { least, most } = MAKES[make as Making];
  const words = (typeof says === 'string' ? says.slice(0, LONGEST_WISH) : '').replace(/\s+/g, ' ').trim();
  if (!words) return { refused: 'It says nothing of how it is to sound.' };
  if (!Number.isInteger(seconds) || (seconds as number) < least || (seconds as number) > most)
    return { refused: `It is to last from ${least} to ${most} seconds.` };
  if (!Number.isInteger(seed) || (seed as number) < 0 || (seed as number) >= MOST_SEED)
    return { refused: 'Its seed is no whole number that can be had.' };
  return { make: make as Making, says: words, seconds: seconds as number, seed: seed as number };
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
