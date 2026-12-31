/**
 * When each word of a voice is said, for one that does not say so itself: what hears words listens to what it read, and what it
 * hears is matched to what was to be read.
 */
import { wordsOf } from '../core/following';
import { PARTS, RATE, type Caption } from '../core/project';
import { RATE as HEARD } from '../ears/words';
import { theHearing, type Hearing } from './hearing';
import type { Reading } from './reading';

/** How much is listened to at once, in seconds, which is less than can be. */
const MOST = 28;

/** Which stretches of it are listened to, in moments: as many sentences as go in one, and one that is longer in pieces. */
export function stretchesOf({ sound, rate, voice }: Reading): readonly (readonly [from: number, to: number])[] {
  const all: [number, number][] = [];
  let from = 0;
  let before = 0;
  for (const { ends } of voice.parts) {
    const to = Math.min(sound.length, Math.round((ends / PARTS / RATE) * rate));
    if (to - from > MOST * rate && before > from) all.push([from, (from = before)]);
    while (to - from > MOST * rate) all.push([from, (from += MOST * rate)]);
    before = to;
  }
  if (sound.length > from) all.push([from, sound.length]);
  return all;
}
/** Part of a sound at the rate that is heard. What is between two moments is as far on as it is between them. */
function heardAs(sound: Float32Array, rate: number): Float32Array<ArrayBuffer> {
  const step = rate / HEARD;
  return Float32Array.from({ length: Math.floor(sound.length / step) }, (_, i) => {
    const at = Math.floor(i * step);
    return sound[at]! + ((sound[at + 1] ?? 0) - sound[at]!) * (i * step - at);
  });
}

/** The same with its words, or as it was where none were heard. */
export async function listened(
  reading: Reading,
  signal: AbortSignal,
  progress: Parameters<Hearing['hear']>[2] = () => {},
): Promise<Reading> {
  const stretches = stretchesOf(reading);
  const { sound, rate, voice } = reading;
  const sounds = stretches.map(
    ([from, to]) =>
      () =>
        Promise.resolve(heardAs(sound.subarray(from, to), rate)),
  );
  const heard = await theHearing().hear(sounds, signal, progress);
  const all = (heard ?? []).flatMap((words, i): Caption[] => {
    const placed = (seconds: number) => Math.round((stretches[i]![0] / rate + seconds) * RATE * PARTS);
    return words.map(({ says, from, to }) => ({ says, from: placed(from), to: placed(to) }));
  });
  const words = wordsOf(voice.parts, all);
  return words.length ? { ...reading, words } : reading;
}
