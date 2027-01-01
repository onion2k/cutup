/** The ready-made ways to begin: that each reads well with what it gives as examples, and whatever is written in one. */
import { describe, expect, it } from 'vitest';
import { filled, HOOKS } from '../src/core/hooks';
import { STANDARD } from '../src/core/outline';
import { runs } from '../src/core/script';

const by = (id: string) => HOOKS.find((one) => one.id === id)!;

describe('a ready-made hook', () => {
  it('reads as sentences with its own examples, and takes no longer than a hook is best', () => {
    expect(HOOKS.map((one) => filled(one, one.blanks.map(({ such }) => such)))).toEqual([
      'Forty cakes in one weekend. And not one of them rose.',
      'I trained for a whole year. Then I missed the start of the race. Here is what went wrong.',
      'Most people think a sharper picture needs a better camera. In fact, it needs a better lamp.',
      'Why does bread go stale faster in the fridge? It is not the cold.',
      'This is my desk. Two hours ago it was a door that somebody threw away.',
    ]); // prettier-ignore
    const hook = STANDARD.find(({ kind }) => kind === 'hook')!.seconds;
    for (const one of HOOKS) {
      const says = filled(one, one.blanks.map(({ such }) => such)); // prettier-ignore
      expect(runs([{ id: 'n1', says, sees: '' }])).toBeLessThanOrEqual(hook * 1.25);
    }
  });
  it('has each of its blanks in what it says, once', () => {
    expect(new Set(HOOKS.map(({ id }) => id)).size).toBe(HOOKS.length);
    for (const { says, blanks } of HOOKS)
      expect([...says.matchAll(/\{(\d)\}/g)].map(([, n]) => Number(n))).toEqual(blanks.map((_, i) => i + 1));
  });
  it('shows what is still to be written', () => {
    expect(filled(by('number'), [])).toBe('___ in ___. And ___.');
    expect(filled(by('number'), ['  ', 'a day'])).toBe('___ in a day. And ___.');
  });
  it('ends each sentence once, however it was written', () => {
    expect(filled(by('wrong'), ['we won!', 'it rained...'])).toBe('We won! Then it rained. Here is what went wrong.');
    expect(filled(by('question'), ['is it so?', 'luck.'])).toBe('Why is it so? It is not luck.');
  });
  it('keeps to what was written, whatever that is', () => {
    expect(filled(by('number'), ["$1 $& {2} $'", 'été', 'a\n b'])).toBe("$1 $& {2} $' in été. And a b.");
    expect(filled(by('before'), ['x', 'élan', '😀'])).toBe('This is x. Élan ago it was 😀.');
  });
});
