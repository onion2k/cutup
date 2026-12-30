/** What is seen at a frame, and heard in all of them. */
import { expect, it } from 'vitest';
import { heardIn, seenAt } from '../src/core/at';
import { add, addLayer, change, idOf, setSpeed, setTransition, trimStart } from '../src/core/edits';
import { shifted, stretched, valueAt } from '../src/core/varying';
import { files, laid, PICTURES, SOUNDS } from './scene';

it('goes from one to the next evenly, being all the one before and all the other after', () => {
  const { project, ids } = laid([0, 100], [96, 200]);
  const look = { id: 'Ink', settings: {} };
  const inked = setTransition(project, ids[1]!, look);
  const all = [95, 96, 97, 98, 99, 100].map((frame) => seenAt(inked, frame)[0]!);
  expect(all.map((seen) => ('progress' in seen ? seen.progress : seen.one.item))).toEqual([ids[0], 0.2, 0.4, 0.6, 0.8, ids[1]]); // prettier-ignore
  expect(all[1]).toMatchObject({ from: { item: ids[0], seconds: 96 / 30 }, to: { item: ids[1], seconds: 0 }, transition: look }); // prettier-ignore
});

it('says how far into the video it is, whichever item is seen, so that an effect goes on through a cut', () => {
  const { project } = laid([10, 100], [100, 200]);
  expect([10, 99, 100].map((frame) => (seenAt(project, frame)[0] as { one: { clock: number } }).one.clock)).toEqual([10 / 30, 99 / 30, 100 / 30]); // prettier-ignore
});

it('has both videos going on through a transition, each at its own place in its file', () => {
  const { project, long } = files();
  const both = add(add(project, PICTURES, { media: long }), PICTURES, { media: long });
  const [seen] = seenAt(both, 280);
  if (!seen || !('from' in seen)) throw new Error('There is no transition.');
  expect(seen.from.seconds).toBeCloseTo(280.5 / 30 + 0.001, 9);
  expect(seen.to.seconds).toBeCloseTo(10.5 / 30 + 0.001, 9);
});

it('has the layers from the back to the front, and none that has nothing then', () => {
  const { project, ids } = laid([10, 50]);
  const more = addLayer(project, 'picture');
  const top = add(more, idOf(more), { text: 'Over', style: 'plain' }, 20);
  const seen = (frame: number) => seenAt(top, frame).map((one) => ('one' in one ? one.one.item : ''));
  expect([0, 9, 10, 20, 49, 50, 139, 140].map(seen)).toEqual([[], [], [ids[0]], [ids[0], idOf(top)], [ids[0], idOf(top)], [idOf(top)], [idOf(top)], []]); // prettier-ignore
});

it('holds the last frame of a file that is found to be shorter than it was', () => {
  const { project, short } = files();
  const one = add(project, PICTURES, { media: short });
  const less = { ...one, media: one.media.map((media) => (media.id === short ? { ...media, lasts: 3000 } : media)) };
  const [seen] = seenAt(less, 50);
  expect(seen && 'one' in seen && seen.one.seconds).toBeCloseTo(1.001, 9);
});

it('is heard for as long as it is there, from its place in its file, crossing as it is seen to', () => {
  const { project, long, short, song } = files();
  let all = add(add(add(project, PICTURES, { media: long }), PICTURES, { media: long }), PICTURES, { media: short });
  const second = all.layers[1]!.items[1]!.id;
  all = change(all, second, { volume: 0.5 });
  all = trimStart(add(all, SOUNDS, { media: song }), idOf(all), 0);
  const heard = heardIn(all);
  // The short one has no sound.
  expect(heard.map(({ media, at, lasts, comes, goes, volume }) => [media, at, lasts, comes, goes, volume])).toEqual([
    [song, 0, 1800, 0, 0, 1],
    [long, 0, 300, 0, 30, 1],
    [long, 270, 300, 30, 30, 0.5],
  ]);
  const fast = heardIn(setSpeed(trimStart(all, heard[1]!.item, 60), heard[1]!.item, 150))[1]!;
  expect([fast.from, fast.speed]).toEqual([2, 1.5]);
});

it('varies from point to point, and is the same before the first and after the last', () => {
  const points = [
    { at: 10, value: 0, ease: 'straight' },
    { at: 20, value: 1, ease: 'soft' },
    { at: 30, value: 3, ease: 'hold' },
    { at: 40, value: 5, ease: 'straight' },
  ] as const;
  expect([0, 10, 15, 20, 22, 25, 30, 39, 40, 90].map((frame) => valueAt(points, frame))).toEqual([0, 0, 0.5, 1, 1 + 2 * 0.104, 2, 3, 3, 5, 5].map((value) => expect.closeTo(value, 9) as number)); // prettier-ignore
  expect(valueAt(shifted(points, 7), 15)).toBe(valueAt(points, 22));
  expect(stretched(points, 0.05)).toMatchObject([{ at: 1, value: 1 }, { at: 2, value: 5 }]); // prettier-ignore
  expect(valueAt(0.3, 5)).toBe(0.3);
});
