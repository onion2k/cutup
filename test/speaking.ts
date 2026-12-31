/** Sound whose words are known, and when each is said: a voice that is kept here, laid down where a test wants it. */
import { expect } from 'vitest';
import { RATE, type Word } from '../src/ears/words';
import type { Reader } from '../src/voices/openers';

/** A sentence of the voice at the rate that is heard, with nothing before it or after, so that where it is laid is where it is. */
export async function said(heart: Reader, sentence: string): Promise<Float32Array> {
  const { sound } = await heart.read(sentence);
  const step = heart.rate / RATE;
  const less = Float32Array.from({ length: Math.floor(sound.length / step) - 1 }, (_, i) => {
    const at = Math.floor(i * step);
    // What is between two moments is as far on as it is between them, which is near enough for speech.
    return sound[at]! + (sound[at + 1]! - sound[at]!) * (i * step - at);
  });
  const loud = (one: number) => Math.abs(one) > 0.01;
  return less.subarray(less.findIndex(loud), less.findLastIndex(loud) + 1);
}
/** Sounds laid down at times, in seconds. */
export function laid(lasts: number, ...all: (readonly [at: number, sound: Float32Array])[]): Float32Array {
  const whole = new Float32Array(lasts * RATE);
  for (const [at, sound] of all) whole.set(sound, Math.round(at * RATE));
  return whole;
}
export const says = (words: readonly Word[]) => words.map(({ says }) => says).join(' ');
/** What must be true of any words, of so many seconds. */
export function checked(words: readonly Word[], lasts: number): void {
  let before = 0;
  for (const { says, from, to } of words) {
    expect(says).toMatch(/^\S+$/);
    expect(from).toBeGreaterThanOrEqual(before);
    expect(to).toBeGreaterThan(from);
    before = to;
  }
  expect(before).toBeLessThanOrEqual(lasts);
}
