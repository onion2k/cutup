/** Other recordings of what an item shows, one for each form of frame, with what is seen of them worked out by hand. */
import { describe, expect, it } from 'vitest';
import { again, USUALLY } from '../src/core/again';
import { heardIn, layersAt, type Shown } from '../src/core/at';
import { copied, pasted } from '../src/core/blocks';
import { checksOf } from '../src/core/checks';
import { add, addMedia, findItem, idOf, removeMedia, setFrame, setSpeed, split, trimStart } from '../src/core/edits'; // prettier-ignore
import { evenable } from '../src/core/grading';
import { addMark } from '../src/core/marks';
import { setMount } from '../src/core/mounting';
import { layOut } from '../src/core/panes';
import { newProject, type FrameId, type Item, type Project } from '../src/core/project';
import { readProject, writeProject } from '../src/core/reading';
import { addRecording, removeRecording, setRecordingBy, shapesOf, whyNoRecording } from '../src/core/recordings';
import { placed } from '../src/core/shapes';
import { soundApart } from '../src/core/tools';
import { addZoom } from '../src/core/zoom';
import { broken } from './rules';
import { PICTURES } from './scene';

const SHAPES = ['wide', 'square', 'portrait', 'tall'] as const;
/** A tall clip of ten seconds that is heard, on the timeline, and files of other forms beside it. */
function scene(seconds = 10) {
  let project = setFrame(newProject(), 'tall');
  const file = (width: number, height: number, lasts = 30_000, kind: 'video' | 'image' = 'video') => {
    project = addMedia(project, { kind, name: `${width}x${height}`, lasts, width, height, heard: width === 1080 && height === 1920 }); // prettier-ignore
    return idOf(project);
  };
  const tall = file(1080, 1920);
  const square = file(1080, 1080, seconds * 3000);
  const wide = file(1920, 1080);
  const image = file(1080, 1080, 0, 'image');
  project = add(project, PICTURES, { media: tall });
  return { project, id: idOf(project), tall, square, wide, image };
}
const itemOf = (project: Project, id: string): Item => findItem(project, id)!.item;
const shownAt = (project: Project, frame: number, shape: FrameId = 'square'): Shown => {
  const [seen] = layersAt(setFrame(project, shape), frame);
  return 'one' in seen! ? seen.one : seen!.to;
};
const fileAt = (project: Project, frame: number, shape: FrameId) => {
  const { what } = shownAt(project, frame, shape);
  return 'media' in what ? what.media : undefined;
};
const fine = (project: Project) => {
  expect(broken(project)).toEqual([]);
  const read = readProject(JSON.parse(writeProject(project)));
  expect(read).toEqual({ project, problems: [] });
  return project;
};

describe('which recording is seen', () => {
  it('is the one whose form is nearest to the frame', () => {
    const { project, id, tall, square, wide } = scene();
    const two = fine(addRecording(project, id, square));
    // A square is 1.25 times as wide as portrait, and a tall one 1.42 times as narrow.
    expect(SHAPES.map((shape) => fileAt(two, 5, shape))).toEqual([square, square, square, tall]);
    const three = fine(addRecording(two, id, wide));
    expect(SHAPES.map((shape) => fileAt(three, 5, shape))).toEqual([wide, square, square, tall]);
    expect(shapesOf(three.media, itemOf(three, id), square)).toEqual(['square', 'portrait']);
    expect(SHAPES.map((shape) => fileAt(project, 5, shape))).toEqual([tall, tall, tall, tall]);
  });
  it('is the one nearest to the part of the frame that it lies in', () => {
    const { project, id, tall, square } = scene();
    const both = layOut(setFrame(addRecording(project, id, square), 'wide'), id, 'beside');
    // Half of a wide frame is 960 by 1080, and half of a square one 540 by 1080, which is nearer to tall.
    expect(fileAt(fine(both), 5, 'wide')).toBe(square);
    expect(fileAt(both, 5, 'square')).toBe(tall);
  });
  it('has what goes round it go by its own form', () => {
    const { project, id, square } = scene();
    const framed = fine(setMount(addRecording(project, id, square), id, 'plain'));
    expect(fileAt(framed, 5, 'square')).toBe(square);
    const { wide, high } = itemOf(framed, id).panes!.square;
    expect(wide).toBeCloseTo(high, 9);
    // Whichever of the two comes first.
    const after = addRecording(setMount(project, id, 'plain'), id, square);
    expect(itemOf(after, id).panes).toEqual(itemOf(framed, id).panes);
    // One that was told to be whole in there stays so.
    const whole = placed(setMount(project, id, 'plain'), id, { fit: 'whole' }, false);
    expect(itemOf(addRecording(whole, id, square), id).fit).toBe(itemOf(whole, id).fit);
    expect(itemOf(whole, id).fit).not.toBe('cover');
    const { square: bare } = itemOf(removeRecording(after, id, square), id).panes!;
    expect(bare.wide / bare.high).toBeCloseTo(1080 / 1920, 9);
  });
});

describe('the times of a recording', () => {
  it('are those of the first, through a trim, a cut and another speed', () => {
    const { project, id, square } = scene();
    const on = addRecording(trimStart(project, id, 30), id, square);
    // The middle of frame 40 of the file, where the item began at its frame 30.
    expect(shownAt(on, 40).seconds).toBeCloseTo(40.5 / 30 + 0.001, 9);
    const cut = split(on, id, 60);
    expect(shownAt(cut, 70).seconds).toBeCloseTo(70.5 / 30 + 0.001, 9);
    expect(shownAt(setSpeed(on, id, 200), 40).seconds).toBeCloseTo((30 + 2 * 10.5) / 30 + 0.001, 9);
  });
  it('can be put in step, on all pieces of the clip', () => {
    const { project, id, square, tall } = scene();
    const cut = split(addRecording(project, id, square), id, 60);
    const later = fine(setRecordingBy(cut, id, square, 1500));
    expect(shownAt(later, 10).seconds).toBeCloseTo(25.5 / 30 + 0.001, 9);
    expect(shownAt(later, 70).seconds).toBeCloseTo(85.5 / 30 + 0.001, 9);
    expect(shownAt(later, 70, 'tall').seconds).toBeCloseTo(70.5 / 30 + 0.001, 9);
    // Before its start its first picture is held.
    expect(shownAt(setRecordingBy(cut, id, square, -3000), 10).seconds).toBeCloseTo(0.001, 9);
    expect(setRecordingBy(cut, id, square, NaN)).toBe(cut);
    expect(setRecordingBy(cut, id, tall, 100)).toBe(cut);
    expect(setRecordingBy(later, id, square, 1500)).toBe(later);
  });
  it('begin at its own start where it was made for that shot alone', () => {
    const { project, id, square } = scene(3);
    const late = split(trimStart(project, id, 150), id, 200);
    const on = addRecording(late, id, square);
    expect(itemOf(on, id).recordings).toEqual([{ media: square, by: -15_000 }]);
    expect(shownAt(on, 160).seconds).toBeCloseTo(10.5 / 30 + 0.001, 9);
  });
  it('are said where it is over before what is heard', () => {
    const { project, id, square } = scene(8);
    const check = (from: Project) => checksOf(from).find((one) => one.id === 'recording');
    expect(check(addRecording(project, id, square))).toMatchObject({ kind: 'warning', at: 240, ends: 300, much: 60 });
    expect(check(project)).toBeUndefined();
    const even = scene();
    const on = addRecording(even.project, even.id, even.square);
    expect(check(on)).toBeUndefined();
    expect(check(setRecordingBy(on, even.id, even.square, -3000))).toMatchObject({ at: 0, ends: 30 });
  });
});

it('is not heard, and has the captions and the sound of the first', () => {
  const { project, id, square, tall } = scene();
  const on = setFrame(addRecording(project, id, square), 'square');
  expect(heardIn(on)).toEqual(heardIn(setFrame(project, 'square')));
  expect(heardIn(on)[0]).toMatchObject({ media: tall });
  const apart = fine(soundApart(on, id));
  const sound = apart.layers.find(({ kind }) => kind === 'sound')!.items[0]!;
  expect(sound).not.toHaveProperty('recordings');
  expect(itemOf(apart, id).recordings).toEqual([{ media: square }]);
});

describe('what is drawn on a recording', () => {
  const QUARTER = [0.5, 0.5, 0.25, 0.25] as const;
  it('is of the one it was drawn on, and seen on no other', () => {
    const { project, id, square } = scene();
    const on = setFrame(addRecording(project, id, square), 'square');
    const zoomed = addZoom(on, id, 0, QUARTER);
    const marked = fine(addMark(zoomed, id, 0, { kind: 'arrow', from: [0.1, 0.1], to: [0.6, 0.6] }));
    const item = itemOf(marked, id);
    expect(item).not.toHaveProperty('zooms');
    expect(item).not.toHaveProperty('marks');
    expect(item.recordings![0]!.zooms).toHaveLength(1);
    expect(item.recordings![0]!.marks).toHaveLength(1);
    // A quarter each way fills the frame at four times the size.
    expect(shownAt(marked, 45, 'square').place.size).toBeCloseTo(4, 9);
    expect(shownAt(marked, 45, 'tall').place.size).toBe(1);
    expect(shownAt(marked, 45, 'tall').marks).toBeUndefined();
    const inTall = addZoom(setFrame(marked, 'tall'), id, 0, QUARTER);
    expect(itemOf(inTall, id).zooms).toHaveLength(1);
    expect(itemOf(inTall, id).recordings).toEqual(item.recordings);
  });
  it('goes along with a trim', () => {
    const { project, id, square } = scene();
    const on = addZoom(setFrame(addRecording(project, id, square), 'square'), id, 30, QUARTER);
    expect(itemOf(trimStart(on, id, 20), id).recordings![0]!.zooms![0]).toMatchObject({ at: 10, lasts: 90 });
  });
});

describe('a recording that is put on or taken off', () => {
  it('is on every piece of the clip, and on nothing else', () => {
    const { project, id, square, tall } = scene();
    const cut = split(project, id, 60);
    const [, piece] = [id, idOf(cut)];
    const on = addRecording(cut, piece, square);
    expect(itemOf(on, id).recordings).toEqual([{ media: square }]);
    expect(itemOf(on, piece).recordings).toEqual([{ media: square }]);
    const off = removeRecording(on, id, square);
    expect(off).toEqual(cut);
    expect(removeRecording(off, id, square)).toBe(off);
    expect(removeRecording(on, id, tall)).toBe(on);
  });
  it('takes the place of one of the same form', () => {
    const { project, id, square } = scene();
    const more = addMedia(project, { kind: 'video', name: 'again', lasts: 30_000, width: 720, height: 720, heard: false }); // prettier-ignore
    const on = addRecording(addRecording(more, id, square), id, idOf(more));
    expect(itemOf(on, id).recordings).toEqual([{ media: idOf(more) }]);
  });
  it('is refused where it cannot be, with why', () => {
    const { project, id, square, tall, image } = scene();
    const same = addMedia(project, { kind: 'video', name: 'same', lasts: 30_000, width: 720, height: 1280, heard: false }); // prettier-ignore
    const on = addRecording(same, id, square);
    for (const [from, media, why] of [[on, square, /already/], [on, tall, /already/], [on, image, /a clip is a clip/], [on, idOf(same), /never be seen/], [on, 'n99', /Only/]] as const) {
      expect(addRecording(from, id, media)).toBe(from);
      expect(whyNoRecording(from, id, media)).toMatch(why);
    } // prettier-ignore
    expect(whyNoRecording(project, id, square)).toBeUndefined();
  });
  it('has it lie as usual where another is seen than was, and in no other shape', () => {
    const { project, id, square } = scene();
    const own = (['square', 'tall'] as const).reduce((from, shape) => placed(setFrame(from, shape), id, { x: 0.25 }, true), project); // prettier-ignore
    expect(Object.keys(itemOf(own, id).shapes!)).toEqual(['square', 'tall']);
    expect(Object.keys(itemOf(addRecording(own, id, square), id).shapes!)).toEqual(['tall']);
  });
});

it('goes with its file, and nowhere that does not have that', () => {
  const { project, id, square, tall } = scene();
  const on = addRecording(project, id, square);
  expect(fine(removeMedia(on, square)).layers).toEqual(project.layers);
  expect(removeMedia(on, tall).layers.every(({ items }) => !items.length)).toBe(true);
  const put = pasted(removeMedia(on, square), copied(on, [id]), 400);
  expect(itemOf(fine(put), idOf(put))).not.toHaveProperty('recordings');
  expect(evenable(on).map((one) => one.id)).toEqual([tall, square]);
  expect(JSON.stringify(fine(again(on, USUALLY)).layers)).not.toContain('recordings');
  expect(itemOf(fine(again(on, { ...USUALLY, clips: true })), id).recordings).toEqual([{ media: square }]);
});

it('leaves out what anyone could have written of them', () => {
  const { project, id, square, wide, tall, image } = scene();
  const text = JSON.parse(writeProject(addRecording(project, id, square))) as { layers: { items: { recordings?: unknown }[] }[] }; // prettier-ignore
  const read = (recordings: unknown) => {
    text.layers.find(({ items }) => items.length)!.items[0]!.recordings = recordings;
    const its = readProject(text);
    return 'project' in its ? itemOf(its.project, id).recordings : 'nothing';
  };
  expect(read([{ media: tall }, { media: image }, { media: 'n99' }, 7, null, { media: square, by: 0 }, { media: square }])).toEqual([{ media: square }]); // prettier-ignore
  expect(read([{ media: square, by: 0.5 }, { media: wide, by: -20, zooms: [{}], marks: 3 }])).toEqual([{ media: wide, by: -20 }]); // prettier-ignore
  for (const none of ['x', {}, [], 4, [[]], { length: 3 }]) expect(read(none)).toBeUndefined();
});
