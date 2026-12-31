/** What hears words, by the files of it that are kept here. It takes some seconds over each sound: ears.slow.test.ts has the rest. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';
import { type Ears, open } from '../src/ears/ears';
import { RATE } from '../src/ears/words';
import { open as openHeart } from '../src/voices/heart';
import type { Reader } from '../src/voices/openers';
import { randomFrom } from './random';
import { checked, laid, said, says } from './speaking';

let ears: Ears;
let heart: Reader;
const progress: number[] = [];
// The first time ever it fetches the model.
beforeAll(async () => {
  [ears, heart] = await Promise.all([open((part) => progress.push(part)), openHeart()]);
}, 600_000);

it('has its files as they were made', () => {
  const lines = readFileSync('src/ears/whisper/SHA256SUMS', 'utf8').trim().split('\n');
  expect(lines).toHaveLength(6);
  for (const line of lines) {
    const [sum, name] = line.split(/\s+/);
    const file = readFileSync(`src/ears/whisper/${name}`);
    expect(createHash('sha256').update(file).digest('hex'), name).toBe(sum);
  }
});
it('says how much of it has come', () => {
  expect(progress).toHaveLength(16);
  expect([progress[0], progress.at(-1)]).toEqual([0, 1]);
  expect(progress).toEqual([...progress].sort((a, b) => a - b));
});
it('hears words, and says when each begins and ends', async () => {
  const all = ['Mountain.', 'Seven.', 'Yesterday.', 'Butter.', 'Holiday.'];
  const sounds = await Promise.all(all.map((one) => said(heart, one)));
  const at = [0.7, 2.9, 4.4, 7.8, 9.3];
  const words = await ears.hear(laid(12, ...at.map((one, i) => [one, sounds[i]!] as const)));
  expect(
    says(words)
      .toLowerCase()
      .replace(/[^a-z ]/g, ''),
  ).toBe('mountain seven yesterday butter holiday');
  checked(words, 12);
  words.forEach(({ says, from, to }, i) => {
    expect(Math.abs(from - at[i]!), `${says} from`).toBeLessThan(0.08);
    expect(Math.abs(to - at[i]! - sounds[i]!.length / RATE), `${says} to`).toBeLessThan(0.08);
  });
});
it('hears nothing in silence, which it need not think over, or in a hiss', async () => {
  const chance = randomFrom(5);
  expect(await ears.hear(new Float32Array(30 * RATE))).toEqual([]);
  expect(await ears.hear(new Float32Array(0))).toEqual([]);
  expect(await ears.hear(Float32Array.from({ length: 8 * RATE }, () => (chance() - 0.5) * 0.1))).toEqual([]);
});
