/** Speech made faster or slower: as long as was asked, as high as it was, and with nothing left out. */
import { describe, expect, it } from 'vitest';
import { atSpeed, stretched } from '../src/voices/stretch';

const RATE = 24_000;
const tone = (seconds: number, high: number) =>
  Float32Array.from({ length: seconds * RATE }, (_, i) => 0.5 * Math.sin((2 * Math.PI * high * i) / RATE));
/** How many times a second it goes up through nought. */
const highOf = (sound: Float32Array) => {
  let times = 0;
  for (let i = 1; i < sound.length; i++) if (sound[i - 1]! < 0 && sound[i]! >= 0) times++;
  return (times / sound.length) * RATE;
};
const loud = (sound: Float32Array) => Math.sqrt(sound.reduce((sum, one) => sum + one * one, 0) / sound.length);

describe.each([0.7, 0.93, 1.2, 1.4])('at %s of its speed', (speed) => {
  it.each([90, 220, 410])('a tone of %i is as high and as loud, and lasts as long as it should', (high) => {
    const made = stretched(tone(1, high), speed, RATE);
    expect(made.length).toBe(Math.round(RATE / speed));
    expect(Math.abs(highOf(made) / high - 1)).toBeLessThan(0.02);
    // Where two pieces did not go on from each other they would take from each other's loudness.
    for (let at = 0; at + 2400 <= made.length; at += 2400)
      expect(Math.abs(loud(made.subarray(at, at + 2400)) / loud(tone(1, high)) - 1)).toBeLessThan(0.06);
  });
  it('what is heard at a time is heard as much sooner or later', () => {
    const sound = new Float32Array(3 * RATE);
    sound.set(tone(0.2, 200), 2 * RATE);
    const made = stretched(sound, speed, RATE);
    const first = made.findIndex((one) => Math.abs(one) > 0.1) / RATE;
    const last = made.findLastIndex((one) => Math.abs(one) > 0.1) / RATE;
    expect(Math.abs(first - 2 / speed)).toBeLessThan(0.03);
    expect(Math.abs(last - 2.2 / speed)).toBeLessThan(0.03);
  });
});
it('is the very same at its own speed, and does nothing with nothing', () => {
  const sound = tone(0.1, 100);
  expect(stretched(sound, 1, RATE)).toBe(sound);
  expect(stretched(new Float32Array(0), 0.7, RATE)).toHaveLength(0);
  // Shorter than one piece.
  expect(stretched(tone(0.01, 300), 0.7, RATE)).toHaveLength(343);
  expect(stretched(new Float32Array(RATE), 1.3, RATE).every((one) => one === 0)).toBe(true);
});

it('words go along with what was said', () => {
  const said = { sound: tone(1, 220), words: [{ says: 'one', from: 1200, to: 12_000 }] };
  expect(atSpeed(said, 1.2, RATE).words).toEqual([{ says: 'one', from: 1000, to: 10_000 }]);
  expect(atSpeed(said, 1, RATE)).toEqual(said);
  expect(atSpeed({ sound: said.sound, words: [] }, 1.2, RATE)).not.toHaveProperty('words');
});
