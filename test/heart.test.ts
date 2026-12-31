/** The voice that reads, by the files of it that are kept here: what it says is known to the last bit. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';
import { joined } from '../src/page/reading';
import { piecesOf } from '../src/voices/english';
import { open } from '../src/voices/heart';
import type { Reader, Said } from '../src/voices/openers';
import { tidied } from '../src/voices/tidy';

let heart: Reader;
beforeAll(async () => {
  heart = await open();
});
const loud = (sound: Float32Array) => Math.sqrt(sound.reduce((sum, one) => sum + one * one, 0) / sound.length);

it('has its files as they were given out', () => {
  const lines = readFileSync('src/voices/mesm/SHA256SUMS', 'utf8').trim().split('\n');
  expect(lines).toHaveLength(13);
  for (const line of lines) {
    const [sum, name] = line.split(/\s+/);
    expect(
      createHash('sha256')
        .update(readFileSync(`src/voices/mesm/${name}`))
        .digest('hex'),
      name,
    ).toBe(sum);
  }
});
it('says a sentence just as its makers had it', async () => {
  const { sound } = await heart.read('The quick brown fox jumps over the lazy dog near the river bank.');
  expect([sound.length, createHash('sha256').update(new Uint8Array(sound.buffer)).digest('hex')]).toEqual([
    100200,
    '893ac4b1d6335ee7fc771236c5783790e684d2dedfd5e8ec1434e782ff4e380f',
  ]);
});
it('says it slower or faster, with the time of each word as it is said then', async () => {
  const says = 'The quick brown fox jumps over the lazy dog.';
  const [slow, own, fast] = await Promise.all([0.7, 1, 1.4].map((speed) => heart.read(says, speed)));
  const lasts = (one: Said) => one.words!.at(-1)!.to - one.words![0]!.from;
  expect(own!.words!.map((one) => one.says)).toEqual(says.split(' '));
  // Each sound is a whole number of steps, so it is only about as much longer.
  expect(lasts(slow!) / lasts(own!)).toBeCloseTo(1 / 0.7, 0.5);
  expect(lasts(fast!) / lasts(own!)).toBeCloseTo(1 / 1.4, 0.5);
  // The sound itself begins and ends with the words.
  for (const { sound, words } of [slow!, own!, fast!]) {
    const [first, last] = [sound.findIndex((one) => Math.abs(one) > 0.01), sound.findLastIndex((one) => Math.abs(one) > 0.01)]; // prettier-ignore
    expect(Math.abs(first - words![0]!.from)).toBeLessThan(0.12 * heart.rate);
    // Slowed down, she lets the last sound die away before it is over.
    expect(last).toBeGreaterThan(words!.at(-1)!.from + 0.2 * heart.rate);
    expect(last).toBeLessThan(words!.at(-1)!.to + 0.12 * heart.rate);
  }
});
it('says the same each time, and words it cannot know, and is quiet of what it cannot say', async () => {
  const once = await heart.read('Zorblax quintified.');
  expect(await heart.read('Zorblax quintified.')).toEqual(once);
  expect(once.sound.length / heart.rate).toBeGreaterThan(0.8);
  expect(loud(once.sound)).toBeGreaterThan(0.02);
});
it('says one that is longer than the model has room for', async () => {
  const numbers = `${'1234567 '.repeat(120)}.`;
  const { sound } = await heart.read(numbers);
  expect(sound.length / heart.rate).toBeGreaterThan(200);
}, 120_000);
it('cuts what is too long between words, and in one where it has to', () => {
  expect(piecesOf('ab cd ef', 5)).toEqual(['ab cd', 'ef']);
  expect(piecesOf('abcdefg', 3)).toEqual(['abc', 'def', 'g']);
  expect(piecesOf('', 3)).toEqual([]);
});
it('puts sentences together, and says where each ends', () => {
  const { sound, voice, words } = joined(
    { by: 'heart' },
    ['a', 'b'],
    [
      { sound: new Float32Array(12_000).fill(1), words: [{ says: 'a', from: 1200, to: 9600 }] },
      { sound: new Float32Array(100) },
    ],
    24_000,
  );
  expect(sound).toHaveLength(12_100);
  expect([sound[0], sound[11_999], sound[12_000]]).toEqual([1, 1, 0]);
  // Half a second is 15 frames.
  expect(voice).toEqual({ by: 'heart', parts: [{ says: 'a', ends: 1500 }, { says: 'b', ends: 1512 }] }); // prettier-ignore
  expect(words).toEqual([{ says: 'a', from: 150, to: 1200 }]);
});
it('is made louder, with no long quiet at its ends', () => {
  const sound = new Float32Array(1000);
  sound.set([0.25, -0.75, 0.25], 500);
  const { sound: less, words } = tidied({ sound, words: [{ says: 'a', from: 499, to: 503 }] }, { rate: 100, gain: 2 });
  // 5 before, those 3, and 30 after.
  expect(words).toEqual([{ says: 'a', from: 4, to: 8 }]);
  expect(less).toHaveLength(38);
  expect([...less.subarray(4, 9)]).toEqual([0, 0.5, -1, 0.5, 0]);
  expect(tidied({ sound: sound.slice(500, 503) }, { rate: 100, gain: 1 }).sound).toHaveLength(3);
  // Where the stop was chosen it is just so long, though the voice made less of one.
  expect(tidied({ sound }, { rate: 100, gain: 1 }, 1).sound).toHaveLength(108);
  expect(tidied({ sound: sound.slice(500, 503) }, { rate: 100, gain: 1 }, 1).sound).toHaveLength(103);
  expect(tidied({ sound }, { rate: 100, gain: 1 }, 0.1).sound).toHaveLength(18);
  expect(tidied({ sound: new Float32Array(9) }, { rate: 100, gain: 1 }).sound).toHaveLength(0);
});
