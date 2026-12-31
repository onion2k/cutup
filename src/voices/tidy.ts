/** What a voice says, made fit to be put after another sentence: as loud as people speak, and with a pause that is not too long. */
import type { Reader, Said } from './openers';

/** Quieter than this is the breath before a word at most. */
const HUSH = 0.004;
/** How long it is quiet before the first word and after the last, in seconds, where it was quiet for longer. */
const BEFORE = 0.05;
export const AFTER = 0.3;

/** `after` is how long it is quiet at its end, in seconds: at most, or just so long where that is not as usual. */
export function tidied({ sound, words }: Said, { rate, gain }: Pick<Reader, 'rate' | 'gain'>, after = AFTER): Said {
  const heard = (one: number) => Math.abs(one) > HUSH;
  const first = sound.findIndex(heard);
  if (first < 0) return { sound: new Float32Array(0) };
  const from = Math.max(0, first - Math.round(BEFORE * rate));
  const to = sound.findLastIndex(heard) + 1 + Math.round(after * rate);
  const less = new Float32Array((after === AFTER ? Math.min(to, sound.length) : to) - from);
  less.set(sound.subarray(from, to));
  less.forEach((one, i) => (less[i] = Math.max(-1, Math.min(1, one * gain))));
  if (!words) return { sound: less };
  const within = (at: number) => Math.max(0, Math.min(less.length, at - from));
  return { sound: less, words: words.map((one) => ({ ...one, from: within(one.from), to: within(one.to) })) };
}
