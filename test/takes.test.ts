/** What can be asked of the model that makes sounds, and what is known of a take, worked out by hand. */
import { describe, expect, it } from 'vitest';
import { CUE_IDS } from '../src/core/cues';
import { MOMENTS } from '../src/core/mix';
import {
  baseSaid,
  FARS,
  hitOf,
  IDEAS,
  LONGEST_WISH,
  MAKES,
  MOST_SEED,
  takeName,
  usualBase,
  waysOf,
  wishFrom,
} from '../src/core/takes';

const WISH = { make: 'effect', says: ' A  door\nshuts ', seconds: 3, seed: 7 };

describe('what is asked for', () => {
  it('is read as one line, with nothing that was not asked', () => {
    expect(wishFrom({ ...WISH, to: '/etc/passwd' })).toEqual({ make: 'effect', says: 'A door shuts', seconds: 3, seed: 7 }); // prettier-ignore
  });
  it('has no more letters than can be typed', () => {
    expect(wishFrom({ ...WISH, says: 'x'.repeat(LONGEST_WISH + 1) })).toHaveProperty('says', 'x'.repeat(LONGEST_WISH));
  });
  it('is refused by name wherever it is not as it has to be', () => {
    const refused = (of: object) => expect(wishFrom({ ...WISH, ...of })).toHaveProperty('refused');
    for (const value of [undefined, null, 3, 'x', []]) expect(wishFrom(value)).toHaveProperty('refused');
    for (const make of ['toString', '__proto__', 'song', 1]) refused({ make });
    for (const says of ['', ' \n', 4]) refused({ says });
    for (const seconds of [0, 16, 2.5, NaN, '3', Infinity]) refused({ seconds });
    for (const seed of [-1, MOST_SEED, 0.5, '1']) refused({ seed });
    expect(wishFrom({ ...WISH, make: 'music', seconds: 180 })).not.toHaveProperty('refused');
    refused({ make: 'music', seconds: 9 });
  });
  it('can be each of those that are ready-made, with one for every kind that transitions and titles have', () => {
    for (const make of ['music', 'effect'] as const)
      for (const { says, seconds = MAKES[make].usual } of IDEAS[make])
        expect(wishFrom({ make, says, seconds, seed: 0 })).toEqual({ make, says, seconds, seed: 0 });
    expect(IDEAS.effect.map(({ of }) => of)).toEqual(CUE_IDS);
  });
});

describe('going on from a take', () => {
  const music = { make: 'music', says: 'x', seconds: 30, seed: 1 };
  const asked = (base: unknown, more = {}) => wishFrom({ ...music, ...more, base });
  it('is read with what it says and nothing else', () => {
    expect(asked({ way: 'redo', from: 4, to: 8.5, far: 1, of: '/etc/passwd' })).toEqual({ ...music, base: { way: 'redo', from: 4, to: 8.5 } }); // prettier-ignore
    expect(asked({ way: 'longer', from: 22, to: 3 })).toEqual({ ...music, base: { way: 'longer', from: 22 } });
    expect(asked({ way: 'like', far: 0.6 }, { make: 'effect', seconds: 3 })).toMatchObject({ base: { way: 'like', far: 0.6 } }); // prettier-ignore
  });
  it('is refused where it is nowhere in the sound, too short, or not of music', () => {
    const odd = [
      ...[null, 3, 'redo', {}, { way: 'toString' }, { way: 'redo' }, { way: 'redo', from: 4 }],
      ...[
        { way: 'redo', from: -1, to: 4 },
        { way: 'redo', from: 4, to: 4.9 },
        { way: 'redo', from: 8, to: 4 },
      ],
      ...[
        { way: 'redo', from: 28, to: 30.1 },
        { way: 'redo', from: NaN, to: 4 },
        { way: 'redo', from: '1', to: 4 },
      ],
      ...[{ way: 'longer', from: 29.5 }, { way: 'longer' }, { way: 'like' }],
      ...[
        { way: 'like', far: 0 },
        { way: 'like', far: 1.1 },
        { way: 'like', far: NaN },
      ],
    ];
    for (const base of odd) expect(asked(base), JSON.stringify(base)).toHaveProperty('refused');
    expect(asked({ way: 'redo', from: 1, to: 2 }, { make: 'effect', seconds: 3 })).toHaveProperty('refused');
    // To the tenth, as it is typed.
    for (let i = 0; i <= 290; i++) expect(asked({ way: 'redo', from: i / 10, to: (i + 10) / 10 })).not.toHaveProperty('refused'); // prettier-ignore
  });
  it('is offered where there is room for it, and begins with what can be asked', () => {
    expect([waysOf('effect', 3), waysOf('music', 60), waysOf('music', 179.5), waysOf('music', 1.5)]).toEqual([['like'], ['redo', 'longer', 'like'], ['redo', 'like'], ['longer', 'like']]); // prettier-ignore
    expect(usualBase('redo', 60)).toEqual({ way: 'redo', from: 30, to: 45 });
    expect(usualBase('longer', 60)).toEqual({ way: 'longer', from: 52 });
    expect(usualBase('longer', 10)).toEqual({ way: 'longer', from: 5 });
    for (let lasts = 2; lasts < 180; lasts += 0.37)
      for (const way of waysOf('music', lasts)) {
        const seconds = way === 'longer' ? Math.ceil(lasts + 1) : Math.ceil(lasts);
        expect(wishFrom({ ...music, seconds: Math.max(10, Math.min(180, seconds)), base: usualBase(way, lasts) }), `${way} ${lasts}`).not.toHaveProperty('refused'); // prettier-ignore
      }
  });
  it('says what it came from', () => {
    expect(baseSaid({ way: 'redo', from: 4, to: 8.5 }, 'Bright 1')).toBe('Bright 1, with 4.0 to 8.5 s made again.');
    expect(baseSaid({ way: 'longer', from: 52 }, 'Bright 1')).toBe('Bright 1, going on from 52.0 s.');
    expect(FARS.map(([far]) => baseSaid({ way: 'like', far }, 'Pop 2'))).toEqual(['Like Pop 2, close to it.', 'Like Pop 2, some way off.', 'Like Pop 2, far off.']); // prettier-ignore
  });
});

describe('what a take is called', () => {
  it('goes by what it is for, or its first words, with the first number that is free', () => {
    expect(takeName('x', { name: 'Whoosh' }, ['whoosh 1', 'Whoosh 2', 'Whoosh 4'])).toBe('Whoosh 3');
    expect(takeName('slow warm piano with soft strings, 80 bpm', undefined, [])).toBe('Slow warm piano with 1');
    expect(takeName(',', undefined, [])).toBe('Sound 1');
    expect(takeName('x'.repeat(600), undefined, [])).toHaveLength(62);
  });
});

/** Silence with a tone in it, as loud as `high`, from one second to another. */
function tone(lasts: number, from: number, to: number, high: number) {
  const one = new Float32Array(lasts * MOMENTS);
  for (let i = from * MOMENTS; i < to * MOMENTS; i++) one[i] = high * Math.sin((i * 1000 * 2 * Math.PI) / MOMENTS);
  return { left: one, right: one };
}
describe('what is known of an effect', () => {
  it('has its loudest moment on the cut', () => {
    const sound = tone(3, 0.5, 2, 0.1);
    const { left } = tone(3, 1, 1.02, 0.5);
    left.forEach((value, i) => value && (sound.left[i] = value));
    // The middle of 1 to 1.02 s, in hundredths of a frame at 30 a second.
    expect(hitOf(sound)?.hit).toBe(3030);
  });
  it('is turned up to what all are, and never past the most there can be', () => {
    // A sine of 1 kHz on both sides at a tenth is -20 LUFS, and two decibels more is 1.26 times as loud.
    expect(hitOf(tone(2, 0, 2, 0.1))!.gain).toBeCloseTo(126, -1);
    // An eighth of the 0.4 s that are measured at once is 9 dB less: from -15 to -18 LUFS.
    expect(hitOf(tone(3, 1, 1.05, 0.5))!.gain).toBe(71);
    // So short a one is quiet on the whole, and would be over the top.
    expect(hitOf(tone(3, 1, 1.005, 0.5))!.gain).toBe(180);
    // One too short to be measured goes by its highest moment.
    expect(hitOf(tone(0.3, 0, 0.3, 0.45))!.gain).toBe(200);
  });
  it('is nothing of silence', () => expect(hitOf(tone(1, 0, 0, 0))).toBeUndefined());
});
