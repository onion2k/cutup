/** A script: its shots written, cut, joined and put in order, how long it runs, and how it is read. */
import { describe, expect, it } from 'vitest';
import { split } from '../src/core/edits';
import { newProject, type Project, type Shot } from '../src/core/project';
import { readProject, writeProject } from '../src/core/reading';
import { addShot, changeShot, joinShot, moveShot, pasteShots, removeShot, runs, splitShot } from '../src/core/script';
import { broken } from './rules';
import { laid } from './scene';

const written = (...says: string[]): Project =>
  says.reduce((so, one) => addShot(so, { says: one, sees: `${one}?` }), newProject());
const says = ({ script = [] }: Project) => script.map((one) => one.says);
const sees = ({ script = [] }: Project) => script.map((one) => one.sees);
const ids = ({ script = [] }: Project) => script.map(({ id }) => id);

describe('a script', () => {
  it('begins with none, and has no trace of one once the last shot is taken out', () => {
    const none = newProject();
    expect(none).not.toHaveProperty('script');
    const one = addShot(none);
    expect(one.script).toEqual([{ id: 'n3', says: '', sees: '' }]);
    expect(one.made).toBe(3);
    const gone = removeShot(one, 'n3');
    expect(gone).not.toHaveProperty('script');
    // Its id is not given again.
    expect(ids(addShot(gone))).toEqual(['n4']);
  });
  it('has a shot put after another, or at the end', () => {
    const two = written('a', 'b');
    expect(says(addShot(two, { says: 'x' }, 'n3'))).toEqual(['a', 'x', 'b']);
    expect(says(addShot(two, { says: 'x' }))).toEqual(['a', 'b', 'x']);
  });
  it('is changed in what is said to be changed, and no further than it can hold', () => {
    const one = written('a', 'b');
    const next = changeShot(one, 'n4', { says: 'c' });
    expect([says(next), sees(next)]).toEqual([['a', 'c'], ['a?', 'b?']]); // prettier-ignore
    expect(changeShot(one, 'n4', { says: 'b' })).toBe(one);
    expect(changeShot(one, 'n9', { says: 'b' })).toBe(one);
    const long = changeShot(one, 'n3', { sees: `x${'\u{1F600}'.repeat(1500)}` });
    // With no half of a letter at its end.
    expect(sees(long)[0]).toHaveLength(1999);
  });
  it('is put in another order, and as far as it goes', () => {
    const three = written('a', 'b', 'c');
    expect(says(moveShot(three, 'n3', 1))).toEqual(['b', 'a', 'c']);
    expect(says(moveShot(three, 'n3', 99))).toEqual(['b', 'c', 'a']);
    expect(says(moveShot(three, 'n5', -4))).toEqual(['c', 'a', 'b']);
    expect(moveShot(three, 'n4', 1)).toBe(three);
    expect(moveShot(three, 'n9', 1)).toBe(three);
  });
  it('holds a hundred shots', () => {
    const full = written(...Array.from({ length: 100 }, (_, i) => `${i}`));
    expect(full.script).toHaveLength(100);
    expect(addShot(full)).toBe(full);
    expect(splitShot(full, 'n4', 1)).toBe(full);
    expect(pasteShots(full, 'n4', 0, 0, 'a\n\nb')).toBe(full);
    expect(says(pasteShots(full, 'n4', 0, 1, 'a'))[1]).toBe('a');
  });
});

describe('a shot in two, and two in one', () => {
  it('is cut where the keyboard is, without what was marked, and keeps what is seen', () => {
    const next = splitShot(written('One two three'), 'n3', 4, 7);
    expect([says(next), sees(next), ids(next)]).toEqual([['One', 'three'], ['One two three?', ''], ['n3', 'n4']]); // prettier-ignore
  });
  it('is never cut in the middle of a letter', () => {
    expect(says(splitShot(written('a\u{1F600}b'), 'n3', 2))).toEqual(['a', '\u{1F600}b']);
    expect(says(pasteShots(written('a\u{1F600}b'), 'n3', 2, 2, '-'))).toEqual(['a-\u{1F600}b']);
  });
  it('has an empty one after it at its end, and before it at its start, where it stays the shot it was', () => {
    const one = written('One');
    expect([says(splitShot(one, 'n3', 3)), ids(splitShot(one, 'n3', 3))]).toEqual([['One', ''], ['n3', 'n4']]); // prettier-ignore
    const before = splitShot(one, 'n3', 0);
    expect([says(before), sees(before), ids(before)]).toEqual([['', 'One'], ['', 'One?'], ['n4', 'n3']]); // prettier-ignore
  });
  it('is joined to the one before, with all that was said and seen', () => {
    const next = joinShot(written('One', 'two', 'three'), 'n4');
    expect([says(next), sees(next), ids(next)]).toEqual([['One two', 'three'], ['One? two?', 'three?'], ['n3', 'n5']]); // prettier-ignore
    const blank = joinShot(addShot(written('One')), 'n4');
    expect(says(blank)).toEqual(['One']);
  });
  it('is not joined where there is none before, or no room for all of it', () => {
    const two = written('x'.repeat(1500), 'y'.repeat(600));
    expect(joinShot(two, 'n3')).toBe(two);
    expect(joinShot(two, 'n4')).toBe(two);
  });
  it('takes what was filmed for it along', () => {
    const { project } = laid([0, 100], [100, 200]);
    const two = addShot(addShot(project, { says: 'a' }), { says: 'b' });
    const [first, second] = ids(two) as [string, string];
    const layers = two.layers.map((layer) => ({ ...layer, items: layer.items.map((item, i) => ({ ...item, shot: i ? second : first })) })); // prettier-ignore
    const next = joinShot({ ...two, layers }, second);
    expect(next.layers.flatMap(({ items }) => items.map(({ shot }) => shot))).toEqual([first, first]);
  });
});

describe('a script pasted in whole', () => {
  it('is a shot for each of its parts with an empty line between', () => {
    const next = pasteShots(written(''), 'n3', 0, 0, '\r\nOne.\r\nStill one.\r\n  \r\n\r\nTwo.\n\nThree.\n');
    expect(says(next)).toEqual(['One.\nStill one.', 'Two.', 'Three.']);
    expect(sees(next)).toEqual(['?', '', '']);
  });
  it('goes between what was there, in place of what was marked', () => {
    const next = pasteShots(written('Before gone after', 'last'), 'n3', 7, 11, 'one\n\ntwo');
    expect(says(next)).toEqual(['Before one', 'two after', 'last']);
  });
  it('is cut between words where a part is longer than a shot, and loses none', () => {
    const text = 'word '.repeat(1000).trim();
    const next = pasteShots(written(''), 'n3', 0, 0, text);
    expect(says(next).map(({ length }) => length)).toEqual([1999, 1999, 999]);
    expect(says(next).join(' ')).toBe(text);
    const one = pasteShots(written(''), 'n3', 0, 0, '\u{1F600}'.repeat(1001));
    expect(says(one).join('')).toBe('\u{1F600}'.repeat(1001));
    expect(says(pasteShots(written(''), 'n3', 0, 0, `x${'\u{1F600}'.repeat(1001)}`)).map(({ length }) => length)).toEqual([1999, 4]); // prettier-ignore
  });
  it('is nothing at all where there is nothing in it, or no room for all of it', () => {
    const one = written('a');
    expect(pasteShots(one, 'n3', 0, 0, ' \n\n ')).toBe(one);
    expect(pasteShots(one, 'n3', 0, 0, Array.from({ length: 101 }, () => 'a').join('\n\n'))).toBe(one);
  });
});

it('runs by 150 words a minute, with a pause for each full stop', () => {
  const shot = (says: string): Shot => ({ id: 'n1', says, sees: 'Not said. At all.' });
  expect(runs([])).toBe(0);
  expect(runs([shot('')])).toBe(0);
  expect(runs([shot('word '.repeat(150))])).toBeCloseTo(60);
  // Eleven words and two stops: one that is three dots, one before a quote mark. That in 3.5 is none, and a dash is no word.
  expect(runs([shot('It is 3.5 metres - about... He said “eleven feet or so.”')])).toBeCloseTo(4.4 + 0.8);
  expect(runs([shot('One two.'), shot('Three!')])).toBeCloseTo(1.2 + 0.8);
});

describe('a script that is read', () => {
  const full = () => {
    const { project, ids: items } = laid([0, 100], [100, 200]);
    const two = addShot(addShot(project, { says: 'a', sees: 'b' }), { says: 'c' });
    return { two, item: items[0]!, shots: ids(two) };
  };
  const loose = (project: Project) => JSON.parse(writeProject(project)) as { script: unknown[]; layers: { items: Record<string, unknown>[] }[] }; // prettier-ignore
  const read = (value: unknown) => {
    const got = readProject(value);
    if ('refused' in got) throw new Error(got.refused);
    expect(broken(got.project)).toEqual([]);
    return got;
  };
  it('is as it was written, and is not there where it says nothing', () => {
    const { two } = full();
    expect(read(loose(two))).toEqual({ project: two, problems: [] });
    for (const script of [undefined, [], 'none', {}])
      expect(read({ ...loose(two), script }).project).not.toHaveProperty('script');
  });
  it('has what cannot be read left out and named', () => {
    const { two, shots } = full();
    const given = loose(two);
    given.script.push({ id: shots[0], says: 'twice' }, { id: 'n900', says: 4, sees: 'b' }, { id: 'n901', says: 4 }, null, { id: 'n902', says: 'x'.repeat(3000) }); // prettier-ignore
    const { project, problems } = read(given);
    expect(problems).toEqual([3, 5, 6].map((i) => `Shot ${i} of the script could not be read.`));
    expect(says(project).map(({ length }) => length)).toEqual([1, 1, 0, 2000]);
    given.script = Array.from({ length: 102 }, (_, i) => ({ id: `n${1000 + i}`, says: 'a' }));
    expect(read(given).problems).toHaveLength(2);
  });
  it('is named by an item, whose shot can be gone, and then is no other', () => {
    const { two, item, shots } = full();
    const given = loose(two);
    const [first, second] = given.layers.flatMap(({ items }) => items);
    [first!.shot, second!.shot] = ['n5000', 7];
    const { project } = read(given);
    const all = project.layers.flatMap(({ items }) => items);
    expect(all.map(({ shot }) => shot)).toEqual(['n5000', undefined]);
    expect(all[1]).not.toHaveProperty('shot');
    // None that is made later is taken for it.
    expect(ids(addShot(project)).at(-1)).toBe('n5001');
    // Both halves of one that is cut are of its shot.
    const cut = split(project, item, 50).layers.flatMap(({ items }) => items);
    expect(cut.map(({ shot }) => shot)).toEqual(['n5000', 'n5000', undefined]);
    first!.shot = shots[1];
    const its = read(given).project;
    expect(removeShot(its, shots[1]!).layers).toBe(its.layers);
  });
});
