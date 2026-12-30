/** What a voice says, made fit to be put after another sentence: as loud as people speak, and with a pause that is not too long. */
import type { Reader } from './openers';

/** Quieter than this is the breath before a word at most. */
const HUSH = 0.004;
/** How long it is quiet before the first word and after the last, in seconds, where it was quiet for longer. */
const BEFORE = 0.05;
const AFTER = 0.3;

export function tidied(sound: Float32Array<ArrayBuffer>, { rate, gain }: Pick<Reader, 'rate' | 'gain'>) {
  const heard = (one: number) => Math.abs(one) > HUSH;
  const first = sound.findIndex(heard);
  if (first < 0) return new Float32Array(0);
  const from = Math.max(0, first - Math.round(BEFORE * rate));
  const to = sound.findLastIndex(heard) + 1 + Math.round(AFTER * rate);
  return sound.slice(from, to).map((one) => Math.max(-1, Math.min(1, one * gain)));
}
