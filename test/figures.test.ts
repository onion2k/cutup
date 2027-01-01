/** Cards that are drawn from what is typed on them: what each line comes to, with places worked out by hand, and that nothing leaves its room. */
import { describe, expect, it } from 'vitest';
import type { Arriving } from '../src/core/appearing';
import { cardOf, cardsIn, nameOfTitle, startOf, type Box, type Title } from '../src/core/cards';
import { clearOf } from '../src/core/clear';
import { addCard, appearAlike, findItem, idOf, setAppears, setLeaves, setTitle } from '../src/core/edits';
import { countedTo, monthOf, MORE, moreOf, readIn, shapesOn, TINT, worthOf, type Shape } from '../src/core/figures';
import { SHAPES } from '../src/core/look';
import { USUAL_PACK } from '../src/core/pack';
import { contrast } from '../src/core/packing';
import { FRAMES, LONGEST_TEXT, newProject, type Project } from '../src/core/project';
import { readProject, writeProject } from '../src/core/reading';
import { LOOKS } from '../src/looks/looks';

const title = (style: string, text = MORE[style]!.text): Title => ({ kind: 'title', style, text });
const build = (into: number, lasts = 300): Arriving => ({ id: 'build', by: 'word', into, lasts });
const drawn = (style: string, text?: string, arriving?: Arriving, shape: keyof typeof FRAMES = 'wide') =>
  shapesOn(title(style, text), MORE[style]!, shape, arriving)!;
const wordsIn = (shapes: readonly Shape[]) =>
  shapes.flatMap((one) => ('words' in one && one.on !== 0 ? [one.words] : []));
const boxes = (shapes: readonly Shape[]) => shapes.flatMap((one) => ('box' in one ? [one] : []));
const FIGURES = Object.keys(MORE).filter((id) => MORE[id]!.figure);

describe('a number that is written', () => {
  it('is worth what it says, with what stands for thousands and more', () => {
    for (const [says, worth] of [['40', 40], ['37%', 37], ['$1,200', 1200], ['3.5M', 3.5e6], ['12k', 12e3], ['−4', -4], ['-0.5 points', -0.5], ['2 bags', 2], ['none', 0], ['', 0]] as const)
      expect(worthOf(says), says).toBe(worth);
  }); // prettier-ignore
  it('is counted up to as it is written, and is just that at the end', () => {
    expect(['37%', '$1,200', '3.5M', '1,234,567', 'none'].map((says) => countedTo(says, 0.5))).toEqual(['19%', '$600', '1.8M', '617,284', 'none']); // prettier-ignore
    expect(countedTo('$12,000.50 a day', 0.25)).toBe('$3,000.13 a day');
    for (const says of ['007', '1,2,3', '4.50']) expect(countedTo(says, 1)).toBe(says);
  });
});

describe('a bar chart', () => {
  const text = 'How far\nOne: 50\nTwo: 100\nThree: 25';
  it('has a bar for each line, as long as its number, and the longest in its colour', () => {
    // The room is 1,696 wide, of which the longest has 0.56.
    const all = boxes(drawn('bars', text));
    expect(all.map(({ box }) => Math.round(box[2]))).toEqual([475, 950, 237]);
    expect(all.map(({ box }) => Math.round(box[0]))).toEqual([587, 587, 587]);
    expect(all.map(({ colour }) => colour)).toEqual(['ink', 'accent', 'ink']);
    expect(wordsIn(drawn('bars', text))).toEqual(['How far', 'One', '50', 'Two', '100', 'Three', '25']);
  });
  it('goes to either side of nought where some are less, and is none where none are numbers', () => {
    const [down, up] = boxes(drawn('bars', 'x\nA: -50\nB: 150')) as [{ box: Box }, { box: Box }];
    expect(down.box[0] + down.box[2]).toBeCloseTo(up.box[0]);
    expect(up.box[2]).toBeCloseTo(3 * down.box[2]);
    expect(boxes(drawn('bars', 'x\nA: many\nB: few')).map(({ box }) => box[2])).toEqual([4, 4]);
  });
  it('grows, one after another, and is done by the middle of it', () => {
    const longs = [0, 15, 30, 45, 150].map((into) => boxes(drawn('bars', text, build(into))).map(({ box }) => box[2]));
    for (const i of [0, 1, 2]) for (let k = 1; k < longs.length; k++) expect(longs[k]![i]).toBeGreaterThanOrEqual(longs[k - 1]![i]!); // prettier-ignore
    expect(longs[0]).toEqual([4, 4, 4]);
    expect(drawn('bars', text, build(150))).toEqual(drawn('bars', text));
  });
});

it('a line chart goes through each number, from a floor of nought', () => {
  const [floor, line] = drawn('trend', 'x\nA: 0\nB: 10\nC: 5').flatMap((one) => ('line' in one ? [one.line] : []));
  expect(line).toHaveLength(3);
  const [a, b, c] = line!.map(([, y]) => y) as [number, number, number];
  expect(a).toBe(floor![0]![1]);
  expect(c).toBeCloseTo((a + b) / 2);
  const halfway = drawn('trend', 'x\nA: 0\nB: 10\nC: 5', build(10)).flatMap((one) => ('line' in one ? [one.line] : []))[1]!; // prettier-ignore
  expect(halfway.at(-1)![0]).toBeLessThan(line![2]![0]);
});

it('a ring is as full as it says, and never more than full', () => {
  const part = (text: string) => drawn('share', text).flatMap((one) => ('ring' in one ? [one.part] : []))[1];
  expect(['73%\nx', '3 of 4\nx', '1/5', '250%', 'nothing', '-5%', '3 of 0'].map(part)).toEqual([0.73, 0.75, 0.2, 1, 0, 0, 1]); // prettier-ignore
});

it('a side by side has a panel for each part, and a conversation a side for each who speaks', () => {
  expect(boxes(drawn('versus', 'A\none\n\nB\ntwo\n\nC')).map(({ box }) => Math.round(box[2]))).toEqual([539, 539, 539]);
  const says = boxes(drawn('chat', 'Ada: Hi\nBo: Hello\nBo: There\nAda: Bye'));
  expect(says.map(({ box }) => box[0] === 112)).toEqual([true, false, false, true]);
  for (const { box } of says.slice(1, 3)) expect(box[0] + box[2]).toBeCloseTo(1808);
  // Whoever goes on speaking is not named again.
  expect(wordsIn(drawn('chat', 'Ada: Hi\nBo: Hello\nBo: There'))).toEqual(['ADA', 'Hi', 'BO', 'Hello', 'There']);
});

it('code comes a letter at a time, and keeps how far in each line begins', () => {
  const at = (into: number) => drawn('code', 'ab\n  cd', build(into, 100)).flatMap((one) => ('words' in one ? [[one.words, one.letters, one.at[0]]] : [])); // prettier-ignore
  // Of eight letters with the ends of lines, all are there after 70 of the 100.
  expect(at(0)).toEqual([['ab', 1, 162], ['cd', 0, 210]]); // prettier-ignore
  expect(at(34).map(([, letters]) => letters)).toEqual([4, 1]);
  expect(at(69)[1]![1]).toBeGreaterThanOrEqual(2);
});

const rings = (shapes: readonly Shape[]) => shapes.flatMap((one) => ('ring' in one ? [one] : []));

it('a pie has a part for each line, one after another, and what is below nought is none of it', () => {
  const its = rings(drawn('pie', 'x\nA: 10\nB: 30\nC: -5'));
  expect(its.map(({ from, part, colour }) => [from, part, colour])).toEqual([[0, 0.25, 'ink'], [0.25, 0.75, 'accent']]); // prettier-ignore
  expect(rings(drawn('pie', 'x\nA: none\nB: 0'))).toEqual([]);
  // Halfway it goes half as far round.
  const some = rings(drawn('pie', 'x\nA: 1\nB: 1', build(5))).reduce((sum, { part }) => sum + part, 0);
  expect(some).toBeGreaterThan(0);
  expect(some).toBeLessThan(0.5);
});

it('dots are as many as there are, full as far as it says, in rows that are full', () => {
  const lit = (text: string) => {
    const all = rings(drawn('dots', text));
    return [all.filter(({ colour }) => colour === 'ink').length, all.filter(({ colour }) => colour === 'accent').reduce((sum, { part }) => sum + part, 0)]; // prettier-ignore
  };
  expect(['7 of 10', '70%', '2.5 of 4', '9 of 3', '500 of 1,000', 'none'].map(lit)).toEqual([[10, 7], [100, 70], [4, 2.5], [3, 3], [100, 50], [100, 0]]); // prettier-ignore
  const across = new Set(rings(drawn('dots', '7 of 10')).map(({ ring }) => Math.round(ring[0])));
  expect(across.size).toBe(5);
});

it('a poll goes by parts of a hundred, or by all the votes, and the most has the colour', () => {
  const long = (text: string) => boxes(drawn('poll', text)).filter(({ on }) => on !== 0.08).map(({ box, colour }) => [Math.round(box[2]), colour]); // prettier-ignore
  // The room is 1,696 wide.
  expect(long('x\nA: 25%\nB: 50%')).toEqual([[424, 'ink'], [848, 'accent']]); // prettier-ignore
  expect(long('x\nA: 1\nB: 3')).toEqual([[424, 'ink'], [1272, 'accent']]); // prettier-ignore
  expect(long('x\nA: 0\nB: 0')).toEqual([]);
});

it('a quiz keeps its answer until there was time to think, and without one tells none', () => {
  const told = (text: string, into: number) => boxes(drawn('quiz', text, build(into))).filter(({ colour }) => colour === 'accent').length; // prettier-ignore
  expect([0, 100, 190, 230, 299].map((into) => told('Which?\nA\n* B', into))).toEqual([0, 0, 0, 1, 1]);
  expect(told('Which?\nA\nB', 299)).toBe(0);
  expect(wordsIn(drawn('quiz', 'Which?\nA\n*B')).join()).toBe('Which?,A,A,B');
});

it('a table has its cells under each other, whatever is missing, and what it is of over it', () => {
  const all = drawn('table', 'Ways: two\n| a | b | c |\n1 | 2\n3 | 4 | 5 |');
  expect(wordsIn(all).map((one) => one.replace('\u00a0', ' '))).toEqual(['Ways: two', 'a', 'b', 'c', '1', '2', '3', '4', '5']); // prettier-ignore
  const left = (words: string) => all.flatMap((one) => ('words' in one && one.words === words ? [one.at[0]] : []))[0];
  expect([left('2'), left('4')]).toEqual([left('b'), left('b')]);
  expect(wordsIn(drawn('table', 'just words'))).toEqual(['just words']);
});

it('a flow has an arrow to each step but the first, in between the two', () => {
  const all = drawn('flow', 'x\nA\nB\nC');
  const [a, b] = boxes(all).map(({ box }) => box) as [Box, Box];
  const lines = all.flatMap((one) => ('line' in one ? [one.line] : []));
  expect(lines).toHaveLength(4);
  for (const [x] of lines.slice(0, 2).flat()) {
    expect(x).toBeGreaterThan(a[0] + a[2]);
    expect(x).toBeLessThan(b[0]);
  }
});

describe('a calendar', () => {
  it('knows how long a month is and on which day it begins', () => {
    // From a calendar on paper: a Monday, a Saturday, a Thursday in a leap year, and a Saturday in one that is.
    expect(['March 2027', 'May 2027', 'February 2024', 'Feb 2100', 'January 2000', 'sept 2026'].map((one) => Object.values(monthOf(one)))).toEqual([[31, 0], [31, 5], [29, 3], [28, 0], [31, 5], [30, 1]]); // prettier-ignore
    expect(['', 'x', 'April', '2027'].map((one) => Object.values(monthOf(one)))).toEqual([[31, 0], [31, 0], [30, 0], [31, 0]]); // prettier-ignore
  });
  it('agrees with the clock of the machine for a hundred years', () => {
    for (let month = 0; month < 1200; month++) {
      const its = new Date(Date.UTC(1980, month, 1));
      const name = its.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
      const days = new Date(Date.UTC(1980, month + 1, 0)).getUTCDate();
      expect(monthOf(name), name).toEqual({ days, begins: (its.getUTCDay() + 6) % 7 });
    }
  });
  it('marks the days that it has, one by one or several, and no others', () => {
    const marked = (text: string) => rings(drawn('calendar', text)).length;
    expect(['March 2027', 'March 2027\n3-5: x\n14', 'February 2027\n30: no\n0: no\n5-3: no\nwhen: no'].map(marked)).toEqual([0, 4, 0]); // prettier-ignore
  });
});

it('a countdown has a second for each number, then says what is at the end, and stands still at the first', () => {
  const lasts = 30 * readIn(title('countdown'));
  expect(lasts).toBe(135);
  const at = (into: number, text?: string) => wordsIn(drawn('countdown', text, build(into, lasts))).join();
  expect([0, 29, 30, 60, 89, 90, 134].map((into) => at(into))).toEqual(['3', '3', '2', '1', '1', '', 'Go!']);
  expect(at(95)).toBe('Go!');
  expect(at(134, '3')).toBe('1');
  expect(wordsIn(drawn('countdown'))).toEqual(['3']);
  expect(readIn(title('countdown', '900'))).toBe(60);
});

describe.each(FIGURES)('what is drawn of %s', (style) => {
  const TEXTS = [MORE[style]!.text, '', ' \n\n ', 'One', 'W'.repeat(LONGEST_TEXT), 'x\n'.repeat(LONGEST_TEXT / 2), 'a: 1\n'.repeat(LONGEST_TEXT / 5), 'A: -5\nB: 1e9\n\nC: : :\nשלום: 4', '\u{1F600}'.repeat(250), 'Oslo\n'.repeat(100), 'Rome > Lima > Suva > Nuuk\n'.repeat(19), '99, 0: Far\n85, 180: x\n-85, -180: y']; // prettier-ignore
  it.each(SHAPES)('stays in its room, clear of phones, whatever it says, at any moment, %s', (shape) => {
    const { width, height } = FRAMES[shape];
    const clear = clearOf(shape) ?? { left: 0, top: 0, right: 1, bottom: 1 };
    const [x, y, w, h] = MORE[style]!.figure!.at[shape];
    expect(x).toBeGreaterThanOrEqual(clear.left * width);
    expect(y).toBeGreaterThanOrEqual(clear.top * height);
    expect(x + w).toBeLessThanOrEqual(clear.right * width);
    expect(y + h).toBeLessThanOrEqual(clear.bottom * height);
    for (const text of TEXTS)
      for (const arriving of [undefined, build(0), build(7), build(100), build(299), build(0, 1), build(2, 5)])
        for (const one of drawn(style, text, arriving, shape)) {
          const at = 'box' in one ? one.box : 'words' in one ? one.at : 'ring' in one ? ([one.ring[0] - one.ring[2], one.ring[1] - one.ring[2], 2 * one.ring[2], 2 * one.ring[2]] as const) : 'picture' in one ? one.picture : 'path' in one ? one.inside : undefined; // prettier-ignore
          const all = at ? [at] : 'line' in one ? one.line.map(([left, top]): Box => [left, top, 0, 0]) : [];
          // Asked of each by itself it would take most of a minute.
          const inside = all.every(
            ([left, top, wide, high]) =>
              [left, top, wide, high].every(Number.isFinite) &&
              Math.min(wide, high) >= 0 &&
              left >= x - 1 &&
              left + wide <= x + w + 1 &&
              top >= y - 1 &&
              // What comes up from below is that much lower at first.
              top + high <= y + h + 61,
          );
          const on = one.on ?? 1;
          if (!inside || !(on >= 0 && on <= 1)) expect.fail(`${text.slice(0, 20)} ${JSON.stringify(one)}`);
        }
  });
  it('has every word that was typed, and is whole before it is over', () => {
    const whole = drawn(style);
    const said = wordsIn(whole).join(' ').toLowerCase();
    // A countdown is never whole: it has one thing at a time.
    if (style === 'countdown') return;
    // Where a name points is not said, but shown.
    for (const word of MORE[style]!.text.toLowerCase()
      .replace(/^\d+, \d+/gm, '')
      .match(/[^\s:|*>]+/g)!)
      expect(said.replace('–', '-')).toContain(word);
    const late = drawn(style, undefined, build(270));
    expect(JSON.stringify(late).replace(/"letters":\d+/g, '')).toBe(JSON.stringify(whole).replace(/"letters":\d+/g, '')); // prettier-ignore
  });
});

describe('a card that is drawn from its text', () => {
  const put = (style: string, from: Project = newProject()) => addCard(from, style, 0);
  it('is put in with something on it, builds up, and is there for long enough to be read', () => {
    for (const style of FIGURES) {
      const made = put(style);
      const { item } = findItem(made, idOf(made))!;
      expect(item.what).toMatchObject({ kind: 'title', style, text: MORE[style]!.text, appears: { id: 'build' } });
      expect(item.lasts).toBeGreaterThan(4 * 30);
      expect(readProject(JSON.parse(writeProject(made)))).toEqual({ project: made, problems: [] });
    }
    const plain = put('part');
    expect(findItem(plain, idOf(plain))!.item.what).not.toHaveProperty('appears');
  });
  it('is known by its first line, and is looked for among the cards last', () => {
    expect(nameOfTitle(title('bars'), undefined)).toBe('Players still there');
    expect(nameOfTitle(title('bars', ''), undefined)).toBe('Bar chart');
    expect(moreOf('constructor')).toBeUndefined();
    const own = { ...USUAL_PACK, cards: { chat: { text: 'Mine', look: cardOf({ style: 'strip' }, undefined) } } };
    expect(cardOf({ style: 'chat' }, own)).toBe(own.cards.chat.look);
    expect(startOf('chat', own).text).toBe('Mine');
    const mine = { ...newProject(), pack: own };
    expect(cardsIn(mine).filter((id) => id === 'chat')).toHaveLength(1);
    const made = put('chat', mine);
    expect(findItem(made, idOf(made))!.item.what).not.toHaveProperty('appears');
  });
  it('alone builds up, and hands that on to no other', () => {
    const one = put('title');
    expect(setAppears(one, idOf(one), { id: 'build' })).toBe(one);
    const both = put('bars', one);
    expect(appearAlike(both, idOf(both))).toBe(both);
    const risen = setAppears(both, idOf(one), { id: 'rise' });
    expect(appearAlike(risen, idOf(one))).toBe(risen);
    // It has no words that go by themselves, coming or leaving, and can stand still.
    for (const id of ['rise', 'wave', 'roll']) expect(setAppears(both, idOf(both), { id })).toBe(both);
    expect(setLeaves(both, idOf(both), { id: 'rise' })).toBe(both);
    const still = setAppears(both, idOf(both), 'none');
    expect(findItem(still, idOf(both))!.item.what).not.toHaveProperty('appears');
    expect(findItem(appearAlike(setAppears(still, idOf(one), { id: 'rise' }), idOf(one)), idOf(both))!.item).toEqual(findItem(still, idOf(both))!.item); // prettier-ignore
  });
  it('that was another before stands still, however the words of that came and left', () => {
    const id = idOf(put('title'));
    const made = setTitle(setLeaves(setAppears(put('title'), id, { id: 'rise' }), id, { id: 'fade' }), id, { style: 'bars', text: 'a\nb: 1' }); // prettier-ignore
    const { what } = findItem(made, id)!.item;
    expect(what).toMatchObject({ style: 'bars', appears: { id: 'rise' }, leaves: { id: 'fade' } });
    const fading = { id: 'rise', by: 'word', into: 2, lasts: 30 } as const;
    expect(shapesOn(what as Title, MORE.bars!, 'wide', fading)).toEqual(shapesOn(what as Title, MORE.bars!, 'wide'));
  });
  it('can be read in the colours of every look that comes with Cutup', () => {
    for (const {
      pack: { colours, from },
    } of LOOKS) {
      expect(contrast(colours.ink, colours.paper), from.name).toBeGreaterThan(4.5);
      // What leads a poll has the ink on so much of the colour.
      const part = (one: string, i: number) => Number.parseInt(one.slice(1 + 2 * i, 3 + 2 * i), 16);
      const mixed = `#${[0, 1, 2].map((i) => Math.round(TINT * part(colours.accent, i) + (1 - TINT) * part(colours.paper, i)).toString(16).padStart(2, '0')).join('')}`; // prettier-ignore
      expect(contrast(colours.ink, mixed), from.name).toBeGreaterThan(3);
      // Large, or a shape.
      expect(contrast(colours.accent, colours.paper), from.name).toBeGreaterThan(3);
      expect(Math.max(contrast(colours.paper, colours.accent), contrast(colours.ink, colours.accent)), from.name).toBeGreaterThan(3.5); // prettier-ignore
    }
  });
});
