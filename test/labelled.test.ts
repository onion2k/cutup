/** A picture with names that point at its parts: how they are typed, where they point, and that moving one changes nothing else. */
import { describe, expect, it } from 'vitest';
import type { Title } from '../src/core/cards';
import { checksOf } from '../src/core/checks';
import { addCard, addMediaAs, findItem, idOf, setTitle } from '../src/core/edits';
import { MORE, shapesOn, type Shape } from '../src/core/figures';
import { pointedTo, readLabels } from '../src/core/labelled';
import { newProject, type FrameId } from '../src/core/project';

const drawn = (text: string, shape: FrameId = 'wide', size?: { width: number; height: number }) =>
  shapesOn({ kind: 'title', style: 'labels', text } satisfies Title, MORE.labels!, shape, undefined, size)!;
const dots = (all: readonly Shape[]) => all.flatMap((one) => ('ring' in one && one.colour === 'accent' ? [one.ring] : [])); // prettier-ignore

describe('what is typed', () => {
  it('says what it is of, and for each name how far across and down', () => {
    const { heading, labels } = readLabels(
      'A cup\n30, 20: The handle\n 12.5% , 80% : Rim: old\n150, -5: Far\nNo place',
    );
    expect(heading).toBe('A cup');
    expect(labels.map(({ says, across, down, placed }) => [says, across, down, placed])).toEqual([['The handle', 30, 20, true], ['Rim: old', 12.5, 80, true], ['Far', 100, 0, true], ['No place', 65, 80, false]]); // prettier-ignore
    expect(readLabels('30, 20: Alone')).toMatchObject({ heading: '', labels: [{ says: 'Alone' }] });
    expect(readLabels('')).toEqual({ heading: '', labels: [] });
  });
  it('is changed for the one that is moved and no other, empty lines and all', () => {
    const text = 'A cup\n\n30, 20: One\n  Two\n50, 50: Three';
    expect(pointedTo(text, 0, 1.4, 99.6)).toBe('A cup\n\n1, 100: One\n  Two\n50, 50: Three');
    expect(pointedTo(text, 1, -5, 400)).toBe('A cup\n\n30, 20: One\n0, 100: Two\n50, 50: Three');
    expect(pointedTo(text, 7, 1, 1)).toBe(text);
    expect(pointedTo('10, 10: A\n20, 20: B', 1, 5, 6)).toBe('10, 10: A\n5, 6: B');
  });
});

describe('what is drawn', () => {
  it('has all of the picture as large as goes, and the dots where they point on it', () => {
    const all = drawn('0, 0: a\n100, 100: b', 'wide', { width: 400, height: 100 });
    // The room is 1,696 by 830 from 112, 124, and the picture has half of that across.
    expect(all[0]).toEqual({ picture: [536, 433, 848, 212] });
    expect(dots(all).map(([x, y]) => [x, y])).toEqual([[536, 433], [1384, 645]]); // prettier-ignore
  });
  it('has as many names at each side, by where they point', () => {
    const all = drawn('x\n90, 10: a\n80, 20: b\n10, 30: c\n20, 40: d');
    const left = all.flatMap((one) => ('words' in one && one.across === 'right' ? [one.words] : []));
    expect(left).toEqual(['c', 'd']);
  });
  it('numbers them where there is no room at the sides', () => {
    const all = drawn('x\n90, 10: a\n80, 20: b', 'tall', { width: 100, height: 100 });
    expect(all.flatMap((one) => ('words' in one ? [one.words] : [])).sort()).toEqual(['1', '1', '2', '2', 'a', 'b', 'x']); // prettier-ignore
    expect(all.some((one) => 'line' in one)).toBe(false);
  });
});

it('is put in with the last picture there is, and without one is said before the video is saved', () => {
  const about = { name: 'a.png', lasts: 0, width: 40, height: 30, heard: false } as const;
  const bare = addCard(newProject(), 'labels', 0);
  const said = (from: typeof bare) => checksOf(from).some(({ id }) => id === 'unpictured');
  expect(said(bare)).toBe(true);
  const two = addMediaAs(addMediaAs(newProject(), { ...about, kind: 'image' }, 'n90'), { ...about, kind: 'image' }, 'n91'); // prettier-ignore
  const made = addCard(two, 'labels', 0);
  expect(findItem(made, idOf(made))!.item.what).toMatchObject({ style: 'labels', picture: 'n91' });
  expect(said(made)).toBe(false);
  expect(findItem(addCard(two, 'map', 0), idOf(addCard(two, 'map', 0)))!.item.what).not.toHaveProperty('picture');
  expect(setTitle(made, idOf(made), { text: 'x' })).not.toBe(made);
});
