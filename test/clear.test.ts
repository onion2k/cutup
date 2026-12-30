/** What the apps of phones lay over a video, which is kept clear of. */
import { expect, it } from 'vitest';
import { clearOf } from '../src/core/clear';
import { FRAMES, type FrameId } from '../src/core/project';

it('is the top, the bottom and both sides of a tall video, and nothing of any other', () => {
  const { width, height } = FRAMES.tall;
  const { left, top, right, bottom } = clearOf('tall')!;
  // What is left in pixels: 6% of 1080 off either side, and 14% and 35% of 1920 off the top and the bottom.
  expect([left * width, top * height, width - right * width, height - bottom * height].map(Math.round)).toEqual([65, 269, 65, 672]); // prettier-ignore
  const others = (Object.keys(FRAMES) as FrameId[]).filter((one) => one !== 'tall');
  expect(others).toEqual(['wide', 'square', 'portrait']);
  expect(others.map(clearOf)).toEqual([undefined, undefined, undefined]);
});
