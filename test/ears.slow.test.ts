/** All that is heard, and all that is not, which takes a minute or so: `npm run test:slow`. */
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
beforeAll(async () => {
  [ears, heart] = await Promise.all([open(() => {}), openHeart()]);
}, 600_000);

it('hears a sentence, the same each time', async () => {
  const one = laid(6, [1, await said(heart, 'The quick brown fox jumps over the lazy dog and the cat sleeps.')]);
  const words = await ears.hear(one);
  expect(says(words)).toBe('The quick brown fox jumps over the lazy dog and the cat sleeps.');
  checked(words, 6);
  // Something else between, which is to leave nothing behind.
  await ears.hear(laid(3, [0.5, await said(heart, 'Good morning.')]));
  expect(await ears.hear(one)).toEqual(words);
});
it('hears a person, over the noise of a hall', async () => {
  const bytes = readFileSync('test/speech/jfk.wav');
  const speech = Float32Array.from(
    { length: (bytes.length - 44) / 2 },
    (_, i) => bytes.readInt16LE(44 + i * 2) / 32768,
  );
  const words = await ears.hear(speech);
  expect(
    says(words)
      .toLowerCase()
      .replace(/[^a-z ]/g, ''),
  ).toBe('ask not what your country can do for you');
  checked(words, speech.length / RATE);
  // By ear, and by the picture of the sound: "not" is over before a pause of 0.9 s, and "what" comes after it.
  expect(words[2]!.from - words[1]!.to).toBeGreaterThan(0.5);
});
it('hears one word that is very short, and nothing in next to no sound', async () => {
  const one = await said(heart, 'Stop!');
  const words = await ears.hear(one);
  expect(says(words)).toMatch(/^stop[.!]?$/i);
  checked(words, one.length / RATE);
  expect(await ears.hear(new Float32Array(0))).toEqual([]);
  expect(await ears.hear(one.subarray(0, 200))).toEqual([]);
});
it('hears nothing where nobody speaks', async () => {
  const chance = randomFrom(5);
  const make = (lasts: number, by: (seconds: number) => number) =>
    Float32Array.from({ length: lasts * RATE }, (_, i) => by(i / RATE));
  const tone = (at: number, seconds: number) => Math.sin(2 * Math.PI * at * seconds);
  const sounds = {
    silence: make(10, () => 0),
    'next to silence': make(5, () => (chance() - 0.5) * 0.002),
    hiss: make(8, () => (chance() - 0.5) * 0.1),
    roar: make(8, () => (chance() - 0.5) * 0.9),
    hum: make(8, (at) => tone(50, at) * 0.05 + tone(150, at) * 0.02),
    music: make(
      12,
      (at) => [220, 277, 330].reduce((sum, one) => sum + tone(one, at), 0) * 0.1 * Math.exp(-(at % 0.5) * 3),
    ),
    knocks: make(6, (at) => (chance() - 0.5) * Math.exp(-(at % 1.3) * 40)),
  };
  for (const [name, one] of Object.entries(sounds)) expect(says(await ears.hear(one)), name).toBe('');
}, 180_000);
it('hears nothing more in the silence or the noise after someone', async () => {
  const chance = randomFrom(5);
  const whole = laid(28, [2, await said(heart, 'We ought to begin with the garden.')]);
  expect(says(await ears.hear(whole))).toBe('We ought to begin with the garden.');
  expect(says(await ears.hear(whole.map((one) => one + (chance() - 0.5) * 0.02)))).toBe(
    'We ought to begin with the garden.',
  );
}, 120_000);
