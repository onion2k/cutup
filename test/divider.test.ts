/** How wide the two sides of the picture are: never so that the picture has no room while there is any to give. */
import { expect, it } from 'vitest';
import { widths } from '../src/page/divider';

const NONE = { left: false, right: false };
it('goes by the window until somebody says how wide', () => {
  expect(widths(1280, {}, NONE)).toEqual({ left: 371, right: 280 });
  expect(widths(1000, {}, NONE)).toEqual({ left: 340, right: 280 });
  expect(widths(2400, {}, NONE)).toEqual({ left: 540, right: 280 });
});
it('is as wide as was wanted, where there is room for the picture', () => {
  expect(widths(1440, { left: 500, right: 400 }, NONE)).toEqual({ left: 500, right: 400 });
  // 1440 less 360 and 280 is 800, and the left gives first.
  expect(widths(1440, { left: 900 }, NONE)).toEqual({ left: 800, right: 280 });
  expect(widths(1280, { left: 500, right: 600 }, NONE)).toEqual({ left: 330, right: 590 });
  expect(widths(1440, { left: 10, right: 10 }, NONE)).toEqual({ left: 330, right: 240 });
  // With no room for all three the sides keep what they need.
  expect(widths(900, { left: 500, right: 500 }, NONE)).toEqual({ left: 330, right: 240 });
});
it('has nothing of one that is hidden, and more room for the other', () => {
  expect(widths(1280, { left: 500 }, { left: true, right: false })).toEqual({ left: 0, right: 280 });
  expect(widths(1280, { left: 2000 }, { left: false, right: true })).toEqual({ left: 920, right: 0 });
  expect(widths(1280, {}, { left: true, right: true })).toEqual({ left: 0, right: 0 });
});
