/** Words out of pieces of them, by hand, and where in a sound each is. */
import { expect, it } from 'vitest';
import { believed, type Heard, joined, placed, RATE, type Token, unlooped } from '../src/ears/words';
import { randomFrom } from './random';
import { checked } from './speaking';

/** Pieces, each over a tenth of a second after the one before. */
const pieces = (all: readonly (string | readonly number[])[], more: Partial<Token> = {}): Token[] =>
  all.map((one, i) => ({
    ...{ segment: 0, silent: 0, sure: -0.1, ends: (i + 1) / 10 },
    letters: typeof one === 'string' ? new TextEncoder().encode(one) : Uint8Array.from(one),
    ...more,
  }));
it('puts words together from their pieces', () => {
  const words = (...all: (string | readonly number[])[]) => joined(pieces(all)).map(({ says }) => says);
  expect(words(' Don', "'t", ' stop', '.')).toEqual(["Don't", 'stop.']);
  expect(words(' well', '-', 'known')).toEqual(['well-known']);
  expect(words(' 3', '.', '5', '%', ' of', ' $', '1', ',', '000')).toEqual(['3.5%', 'of', '$1,000']);
  // é is two bytes, and came in two pieces, as did a curly quote.
  expect(words(' caf', [0xc3], [0xa9], ' it', [0xe2, 0x80], [0x99], 's')).toEqual(['café', 'it’s']);
  // Cut off in the middle of a letter.
  expect(words(' so', [0xc3])).toEqual(['so']);
  expect(words('No', ' space', ' first')).toEqual(['No', 'space', 'first']);
  expect(words(' this', ' -', ' that', ' —', ' and', ' ...')).toEqual(['this', 'that', 'and...']);
  expect(words()).toEqual([]);
});
it('ends a word before the full stop, which the model has where the pause ends', () => {
  expect(joined(pieces([' Hel', 'lo', '.', ' You']))).toEqual([{ says: 'Hello.', ends: 0.2 }, { says: 'You', ends: 0.4 }]); // prettier-ignore
});
it('leaves out what stands for a sound, and not what is about it', () => {
  const words = (...all: string[]) => joined(pieces(all)).map(({ says }) => says);
  expect(words(' [', 'BL', 'ANK', '_', 'AUDIO', ']')).toEqual([]);
  expect(words(' So', ' (', 'up', 'beat', ' music', ')', ' it', ' goes')).toEqual(['So', 'it', 'goes']);
  expect(words(' ♪', ' la', ' la', ' ♪')).toEqual(['la', 'la']);
  expect(words(' *', 'coughs', '*', ' Sorry', '.')).toEqual(['Sorry.']);
  expect(words(' (', 'never', ' closed')).toEqual(['never', 'closed']);
});
it('believes what is likely to have been said, and not what is made up of silence', () => {
  const you = pieces([' you'], { silent: 0.94, sure: -1.5 });
  const thanks = pieces([' Thanks', ' for', ' watching', '!'], { segment: 1, silent: 0.47, sure: -0.9 });
  const mumbled = pieces([' toilet'], { segment: 2, silent: 0.29, sure: -2 });
  const speech = pieces([' Right', '.'], { segment: 3, silent: 0.3, sure: -0.8 });
  expect(believed([...you, ...thanks, ...mumbled, ...speech])).toEqual(speech);
});
it('keeps the first of what goes round and round, and what people do say again', () => {
  const run = (text: string) => {
    const { words, looped } = unlooped(text.split(' ').map((says, i) => ({ says, ends: i })));
    return [words.map(({ says }) => says).join(' '), looped];
  };
  expect(run('no no no, no no it is')).toEqual(['no no no, no no it is', false]);
  expect(run('I know, I know, I know. Yes')).toEqual(['I know, I know, I know. Yes', false]);
  expect(run(`so ${'bark '.repeat(18)}then`)).toEqual(['so bark then', true]);
  expect(run(`${'and I went to the shop '.repeat(9)}too`)).toEqual(['and I went to the shop too', true]);
  expect(run(`Ahhhhhhhhhh! yes`)).toEqual(['yes', true]);
  expect(run('ask what you can do what you can do')).toEqual(['ask what you can do what you can do', false]);
});
it('gives each word a place of its own, whatever it is told', () => {
  const chance = randomFrom(9);
  for (let round = 0; round < 300; round++) {
    const lasts = 0.2 + chance() * 5;
    let on = false;
    const noise = Float32Array.from({ length: Math.floor(lasts * RATE) }, (_, i) => {
      if (i % 1600 === 0) on = chance() < 0.5;
      return on ? chance() - 0.5 : 0;
    });
    // Many at one time, some past the end, and some behind the one before.
    const words: Heard[] = Array.from({ length: Math.floor(chance() * 12) }, () => ({
      says: 'word',
      ends: chance() * lasts * 1.2,
    }));
    checked(placed(words, noise), noise.length / RATE + 1e-9);
  }
});
it('puts a pause between the words that are to either side of it', () => {
  const noise = new Float32Array(3 * RATE).map((_, i) => (i % 2 ? 0.2 : -0.2));
  // Quiet to 0.5, from 1 to 2, and from 2.5.
  for (const [from, to] of [[0, 0.5], [1, 2], [2.5, 3]] as const) noise.fill(0, from * RATE, to * RATE); // prettier-ignore
  const [a, b] = placed([{ says: 'one', ends: 0.8 }, { says: 'two', ends: 2.3 }], noise); // prettier-ignore
  for (const [got, meant] of [
    [a!.from, 0.5],
    [a!.to, 1],
    [b!.from, 2],
    [b!.to, 2.5],
  ] as const)
    // prettier-ignore
    expect(Math.abs(got - meant)).toBeLessThan(0.025);
});
