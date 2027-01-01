/** How wide the left side can be made: never so that the picture or its own tabs have no room. */
import { expect, it } from 'vitest';
import { widthOf } from '../src/page/divider';

it('is as wide as was wanted, where there is room for the picture and the details', () => {
  expect(widthOf(500, 1440)).toBe(500);
  expect(widthOf(900, 1440)).toBe(800);
  expect(widthOf(500, 1000)).toBe(360);
  expect(widthOf(100, 1440)).toBe(330);
  // With no room for all three, its tabs go before the picture.
  expect(widthOf(500, 900)).toBe(330);
});
