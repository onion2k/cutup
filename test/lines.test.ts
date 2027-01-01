/** Words in a box, by letters whose width is known: each is half as wide as it is high, and an emoji as wide. */
import { describe, expect, it } from 'vitest';
import { CARDS, saidBy, type Card, type Title } from '../src/core/cards';
import { clearOf } from '../src/core/clear';
import { layOut } from '../src/core/lines';
import { USUAL_PACK } from '../src/core/pack';
import { FRAMES, LONGEST_TEXT, type FrameId } from '../src/core/project';
import { LOOKS } from '../src/looks/looks';

const wide = (text: string) => [...text].reduce((sum, one) => sum + (one === 'W' ? 1 : 0.5), 0);
const room = { width: 200, height: 120, most: 40, least: 20, leading: 1 };

describe('words in a box', () => {
  it('are as large as they are meant to be where they fit, in as few lines as will do', () => {
    // 20 to a letter: ten to a line.
    expect(layOut('one two three', room, wide)).toEqual({ lines: ['one two', 'three'], size: 40, small: false });
    expect(layOut('one\ntwo', room, wide).lines).toEqual(['one', 'two']);
    expect(layOut('  one   two ', room, wide).lines).toEqual(['one two']);
  });

  it('stay in one line where they are to, smaller if need be, though two would be larger', () => {
    // Thirteen letters are 195 wide at 30.
    expect(layOut('one two three', { ...room, single: true }, wide)).toEqual({ lines: ['one two three'], size: 30, small: false });
  }); // prettier-ignore

  it('are made smaller until all of them go in, and no smaller', () => {
    // Four lines of ten letters are 160 high at 40. At 33 one line holds twelve, and at 30 there are four of 30.
    const { lines, size } = layOut('aaaaaaaaa bbbbbbbbb ccccccccc ddddddddd', room, wide);
    expect([lines, size]).toEqual([['aaaaaaaaa', 'bbbbbbbbb', 'ccccccccc', 'ddddddddd'], 30]);
  });

  it('are not broken in the middle of a word before they are as small as they are meant to be', () => {
    // Sixteen letters go in one line at 25.
    expect(layOut('x'.repeat(16), room, wide)).toEqual({ lines: ['x'.repeat(16)], size: 25, small: false });
    // Thirty at 20 are 300 wide, so there it is broken, and is still not too small.
    expect(layOut('x'.repeat(30), room, wide)).toEqual({ lines: ['x'.repeat(20), 'x'.repeat(10)], size: 20, small: false }); // prettier-ignore
  });

  it('say so where they are smaller than they are meant to be read at', () => {
    const { size, small, lines } = layOut('x'.repeat(400), room, wide);
    expect(small).toBe(true);
    expect(size).toBeLessThan(20);
    expect(lines.join('')).toBe('x'.repeat(400));
  });

  it('are none where there are none, and never take an emoji apart', () => {
    for (const text of ['', ' \n ']) expect(layOut(text, room, wide)).toEqual({ lines: [], size: 40, small: false });
    const family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}';
    const { lines } = layOut(family.repeat(30), room, wide);
    for (const line of lines) expect(line.replaceAll(family, '')).toBe('');
  });
});

/** The worst that can be typed, and what ought to be ordinary. */
const TEXTS = ['Why we stopped', 'W'.repeat(LONGEST_TEXT), 'word '.repeat(100), 'x\n'.repeat(LONGEST_TEXT / 2)];
const shapes = Object.keys(FRAMES) as FrameId[];
const cards: [string, Card][] = [
  ...Object.entries(CARDS),
  ...LOOKS.flatMap(({ pack }) => Object.entries(pack.cards!).flatMap(([style, { look }]): [string, Card][] => (look ? [[`${style} of ${pack.from.name}`, look]] : []))), // prettier-ignore
];

describe.each(cards)('a card of the kind %s', (style, card) => {
  it.each(shapes)('has all its words in its boxes, in the frame and clear of phones, %s', (shape) => {
    const { width, height } = FRAMES[shape];
    const clear = clearOf(shape) ?? { left: 0, top: 0, right: 1, bottom: 1 };
    const boxes = [...card.lines.map(({ at }) => at[shape]), ...(card.picture ? [card.picture[shape]] : [])];
    for (const [left, top, w, h] of boxes) {
      expect(left).toBeGreaterThanOrEqual(clear.left * width);
      expect(top).toBeGreaterThanOrEqual(clear.top * height);
      expect(left + w).toBeLessThanOrEqual(clear.right * width);
      expect(top + h).toBeLessThanOrEqual(clear.bottom * height);
    }
    // No two of them share any of the frame, or one could lie on another.
    boxes.forEach(([x, y, w, h], i) => {
      for (const [x2, y2, w2, h2] of boxes.slice(i + 1))
        expect(x + w <= x2 || x2 + w2 <= x || y + h <= y2 || y2 + h2 <= y, `${i} on another`).toBe(true);
    });
    for (const text of TEXTS)
      for (const line of card.lines) {
        const its: Title = { kind: 'title', text, style, words: Object.fromEntries(card.lines.map(({ name }) => [name, text])) }; // prettier-ignore
        const [, , w, h] = line.at[shape];
        const room = { width: w, height: h, most: line.most, least: line.least, leading: 1.3 };
        const said = saidBy(line, its, USUAL_PACK);
        const { lines, size, small } = layOut(said, room, wide);
        expect(lines.length * 1.3 * size).toBeLessThanOrEqual(h + 1e-6);
        for (const one of lines) expect(wide(one) * size).toBeLessThanOrEqual(w + 1e-6);
        expect(lines.join('').replace(/\s/g, '')).toBe(said.replace(/\s/g, ''));
        expect(small).toBe(size < line.least);
      }
  });
});
