/** An item that lies otherwise in one shape, with where it is in each worked out by hand. */
import { expect, it } from 'vitest';
import { copied, lookLike, pasted } from '../src/core/blocks';
import { seenAt, type Shown } from '../src/core/at';
import { add, addLayer, change, findItem, idOf, setFrame, setSpeed, split, trimStart } from '../src/core/edits';
import type { FrameId, Project } from '../src/core/project';
import { asOthers, placed } from '../src/core/shapes';
import { punch, soundApart } from '../src/core/tools';
import { files, laid, PICTURES, SOUNDS } from './scene';

const SHAPES = ['wide', 'square', 'portrait', 'tall'] as const;
const its = (project: Project, id: string) => findItem(project, id)!.item;
const seen = (project: Project, frame: number, shape: FrameId): Shown => {
  const [one] = seenAt(setFrame(project, shape), frame);
  if (!one || !('one' in one)) throw new Error('There is not one item.');
  return one.one;
};
/** Across, how large and how it lies, in each shape in turn. */
const across = (project: Project, frame = 5) =>
  SHAPES.map((shape) => {
    const { place, fit = 'whole' } = seen(project, frame, shape);
    return `${place.x} ${place.size} ${fit}`;
  });
const one = () => {
  const { project, ids } = laid([0, 100]);
  return { project: setFrame(project, 'tall'), id: ids[0]! };
};

it('moves in one shape alone, and is as it was in all others', () => {
  const { project, id } = one();
  const alone = placed(project, id, { x: 0.2, size: 2, fit: 'fill' }, true);
  expect(across(alone)).toEqual(['0.5 1 whole', '0.5 1 whole', '0.5 1 whole', '0.2 2 fill']);
  // From then on it stays put there, whatever is done with it in the others.
  const both = placed(setFrame(alone, 'wide'), id, { x: 0.7, size: 3 }, false);
  expect(across(both)).toEqual(['0.7 3 whole', '0.7 3 whole', '0.7 3 whole', '0.2 2 fill']);
  // And it moves there alone, without that being asked for again, or it would not be seen to.
  const more = placed(setFrame(both, 'tall'), id, { x: 0.3, fit: 'whole' }, false);
  expect(across(more)).toEqual(['0.7 3 whole', '0.7 3 whole', '0.7 3 whole', '0.3 2 whole']);
  const two = placed(setFrame(more, 'square'), id, { x: 0.9 }, true);
  expect(across(two)).toEqual(['0.7 3 whole', '0.9 3 whole', '0.7 3 whole', '0.3 2 whole']);
  expect(across(asOthers(two, id, 'tall'))).toEqual(['0.7 3 whole', '0.9 3 whole', '0.7 3 whole', '0.7 3 whole']);
  expect(its(asOthers(more, id, 'tall'), id)).toEqual(its(change(project, id, { x: 0.7, size: 3 }), id));
});

it('is whole in one shape and fills all others', () => {
  const { project, id } = one();
  const filled = placed(project, id, { fit: 'fill' }, false);
  expect(across(placed(filled, id, { fit: 'whole' }, true))).toEqual(['0.5 1 fill', '0.5 1 fill', '0.5 1 fill', '0.5 1 whole']); // prettier-ignore
});

it('says nothing of a shape in which nothing was changed, nor of what is no number', () => {
  const { project, id } = one();
  expect(placed(project, id, { x: 0.5, size: 1, fit: 'whole' }, true)).toBe(project);
  expect(placed(project, id, { x: NaN }, true)).toBe(project);
  expect(placed(project, id, { x: 0.2, opacity: NaN }, true)).toBe(project);
  expect(placed(project, 'n999', { x: 0 }, true)).toBe(project);
  expect(asOthers(project, id, 'tall')).toBe(project);
  // It is kept within its limits there too.
  expect(seen(placed(project, id, { x: 9 }, true), 5, 'tall').place.x).toBe(3);
  // One that comes by where the others are stays by itself, or its next step would move all of them.
  const back = placed(placed(project, id, { x: 0.2 }, true), id, { x: 0.5 }, false);
  expect(across(placed(back, id, { x: 0.8 }, false))).toEqual(['0.5 1 whole', '0.5 1 whole', '0.5 1 whole', '0.8 1 whole']); // prettier-ignore
});

it('is as solid and as loud in every shape', () => {
  const { project, id } = one();
  const next = placed(project, id, { x: 0.2, opacity: 0.5 }, true);
  expect(SHAPES.map((shape) => seen(next, 5, shape).opacity)).toEqual([0.5, 0.5, 0.5, 0.5]);
  expect('shapes' in its(placed(project, id, { opacity: 0.5 }, true), id)).toBe(false);
});

it('goes on lying so through a trim, a cut and another speed, with its points where they were', () => {
  const { project, long } = files();
  const video = setFrame(add(project, PICTURES, { media: long }), 'tall');
  const id = idOf(video);
  const points = [{ at: 0, value: 0, ease: 'straight' as const }, { at: 100, value: 1, ease: 'straight' as const }]; // prettier-ignore
  const alone = placed(video, id, { x: points }, true);
  const at = (all: Project, frame: number) => SHAPES.map((shape) => seen(all, frame, shape).place.x);
  expect(at(alone, 50)).toEqual([0.5, 0.5, 0.5, 0.5]);
  expect(at(alone, 80)).toEqual([0.5, 0.5, 0.5, 0.8]);
  expect(at(trimStart(alone, id, 30), 80)).toEqual([0.5, 0.5, 0.5, 0.8]);
  expect(at(split(alone, id, 60), 80)).toEqual([0.5, 0.5, 0.5, 0.8]);
  expect(at(setSpeed(alone, id, 200), 40)).toEqual([0.5, 0.5, 0.5, 0.8]);
});

it('is gone in to in every shape, and a copy and a look have all of it', () => {
  const { project, id } = one();
  const alone = placed(project, id, { x: 0.2, size: 2, fit: 'fill' }, true);
  expect(across(punch(alone, id, 0))).toEqual(['0.5 1.2 whole', '0.5 1.2 whole', '0.5 1.2 whole', '0.2 2.4 fill']);
  const twice = pasted(alone, copied(alone, [id]), 100);
  expect(across(twice, 150)).toEqual(across(alone));
  const other = add(addLayer(twice, 'picture'), `n${twice.made + 1}`, { text: 'Two days', style: 'plain' }, 300);
  const card = idOf(other);
  const dressed = lookLike(other, [card], its(alone, id));
  // A card always fills the frame, and does not say so.
  expect(its(dressed, card).shapes).toEqual({ tall: { place: { x: 0.2, y: 0.5, size: 2, turn: 0 } } });
  expect(lookLike(dressed, [card], its(alone, id))).toBe(dressed);
  // One that lies the same in all of them gives that too.
  expect('shapes' in its(lookLike(alone, [id], its(project, id)), id)).toBe(false);
});

it('is of what is seen alone', () => {
  const { project, long, song } = files();
  const video = setFrame(add(project, PICTURES, { media: long }), 'tall');
  const id = idOf(video);
  const apart = soundApart(placed(video, id, { x: 0.2 }, true), id);
  expect('shapes' in its(apart, idOf(apart))).toBe(false);
  expect(its(apart, id).shapes?.tall?.place.x).toBe(0.2);
  const sound = add(video, SOUNDS, { media: song });
  expect('shapes' in its(placed(sound, idOf(sound), { x: 0.2 }, true), idOf(sound))).toBe(false);
});
