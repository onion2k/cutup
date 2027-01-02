/** A part of a clip that is chosen for one shape, with where that puts the clip worked out by hand. */
import { describe, expect, it } from 'vitest';
import { crop, formIn, partIn, uncropped } from '../src/core/cropping';
import { add, addCard, addMedia, change, findItem, idOf, setFrame } from '../src/core/edits';
import { layOut } from '../src/core/panes';
import { newProject, type Box, type FrameId, type Project } from '../src/core/project';
import { addRecording } from '../src/core/recordings';
import { asOthers } from '../src/core/shapes';
import { addZoom } from '../src/core/zoom';
import { PICTURES } from './scene';
import { broken } from './rules';

/** A tall clip, 1080 by 1920, seen in a shape. */
function clip(shape: FrameId = 'square', width = 1080, height = 1920) {
  const project = addMedia(setFrame(newProject(), shape), { kind: 'video', name: 'clip', lasts: 30_000, width, height, heard: false }); // prettier-ignore
  const on = add(project, PICTURES, { media: idOf(project) });
  return { project: on, id: idOf(on) };
}
const own = (project: Project, id: string) => findItem(project, id)!.item.shapes?.[project.frame];
const near = (box: readonly number[]) => box.map((one) => expect.closeTo(one, 3) as number);

describe('the part that is shown', () => {
  it('fills the frame, in that shape alone', () => {
    const { project, id } = clip();
    // All of its width and the 1080 of its 1920 dots that begin 480 down.
    const next = crop(project, id, [0, 0.25, 1, 0.5625]);
    expect(broken(next)).toEqual([]);
    // Its middle is at 0.53125 of it, which is 60 dots below the middle of the clip.
    expect(own(next, id)).toEqual({ place: { x: 0.5, y: expect.closeTo(0.5 - 60 / 1080, 9) as number, size: 1, turn: 0 }, fit: 'cover' }); // prettier-ignore
    expect(partIn(next, id)).toEqual({ box: near([0, 0.25, 1, 0.5625]), covers: true });
    expect(Object.keys(findItem(next, id)!.item.shapes!)).toEqual(['square']);
    expect(asOthers(next, id, 'square').layers).toEqual(project.layers);
  });
  it('is larger where less of it is chosen', () => {
    const { project, id } = clip();
    const box: Box = [0.5, 0, 0.5, 0.2812];
    const next = crop(project, id, box);
    // Twice as large, so 2160 by 3840 with its right upper corner in that of the frame: 540 to the left of the middle, and 1380 below it.
    expect(own(next, id)!.place).toEqual({ x: expect.closeTo(0, 9) as number, y: expect.closeTo(1920 / 1080, 3) as number, size: expect.closeTo(2, 9) as number, turn: 0 }); // prettier-ignore
    expect(partIn(next, id)!.box).toEqual(near(box));
  });
  it('is whole in the frame where it has another form, with nothing bare', () => {
    const { project, id } = clip('wide');
    // 540 dots each way. In a frame 16 by 9 it is as high as that, with 960 dots of the width.
    const next = crop(project, id, [0.25, 0.4, 0.5, 0.28125]);
    expect(partIn(next, id)).toEqual({ box: near([0.0556, 0.4, 0.8889, 0.2813]), covers: true });
  });
  it('begins as the largest there is, where the clip does not cover the frame', () => {
    const { project, id } = clip();
    expect(partIn(project, id)).toEqual({ box: near([0, 0.21875, 1, 0.5625]), covers: false });
    const wide = clip('tall', 1920, 1080);
    expect(partIn(wide.project, wide.id)).toEqual({ box: near([0.3418, 0, 0.3164, 1]), covers: false });
    // One that covers it as it is has what is seen of it.
    const tall = clip('tall');
    expect(partIn(tall.project, tall.id)).toEqual({ box: near([0, 0, 1, 1]), covers: true });
  });
  it('is what is seen of one that is shown whole, and was made large enough to cover the frame', () => {
    const { project, id } = clip();
    // 607.5 by 1080 dots as it goes in whole, and twice that.
    const large = change(project, id, { fit: 'whole', size: 2 });
    expect(partIn(large, id)).toEqual({ box: near([0.0556, 0.25, 0.8889, 0.5]), covers: true });
  });
  it('has the form of the frame, or of its part of it, in parts of the clip', () => {
    const { project, id } = clip();
    expect(formIn(project, id)).toBeCloseTo(1920 / 1080, 9);
    const half = layOut(project, id, 'beside');
    expect(formIn(half, id)).toBeCloseTo(0.5 * (1920 / 1080), 9);
    const box: Box = [0.25, 0.2, 0.5, 0.5625];
    expect(partIn(crop(half, id, box), id)!.box).toEqual(near(box));
    // On its side a wide frame is as a tall one is to it.
    const turned = change(clip('wide').project, id, { turn: 90 });
    expect(formIn(turned, id)).toBeCloseTo((1080 / 1920) * (1920 / 1080), 9);
    expect(partIn(crop(turned, id, [0.25, 0.25, 0.5, 0.5]), id)!.box).toEqual(near([0.25, 0.25, 0.5, 0.5]));
  });
  it('is of the recording that is seen there', () => {
    const { project, id } = clip();
    const more = addMedia(project, { kind: 'video', name: 'wide', lasts: 30_000, width: 1440, height: 1080, heard: false }); // prettier-ignore
    const on = addRecording(more, id, idOf(more));
    expect(formIn(on, id)).toBeCloseTo(1080 / 1440, 9);
    expect(partIn(crop(on, id, [0, 0, 0.75, 1]), id)!.box).toEqual(near([0, 0, 0.75, 1]));
  });
  it('is nothing for a card, a file with no size, or a box of no size', () => {
    const { project, id } = clip();
    expect(crop(project, id, [0.5, 0.5, 0, 0.5])).toBe(project);
    expect(crop(project, id, [NaN, 0, 1, 1])).toBe(project);
    expect(crop(project, 'n99', [0, 0, 1, 1])).toBe(project);
    const card = addCard(project, 'plain', 0);
    expect(partIn(card, idOf(card))).toBeUndefined();
    const none = clip('square', 0, 0);
    expect(crop(none.project, none.id, [0, 0, 1, 1])).toBe(none.project);
  });
});

it('is chosen on all of the clip, with no zoom', () => {
  const { project, id } = clip();
  const zoomed = addZoom(crop(project, id, [0.5, 0, 0.5, 0.28125]), id, 0, [0.5, 0.5, 0.25, 0.25]);
  const bare = uncropped(zoomed, id);
  expect(own(bare, id)).toEqual({ place: { x: 0.5, y: 0.5, size: 1, turn: 0 } });
  expect(findItem(bare, id)!.item).not.toHaveProperty('zooms');
});
