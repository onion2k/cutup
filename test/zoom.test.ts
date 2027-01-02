/** Going in to a part of a picture, with where that puts it worked out by hand. */
import { describe, expect, it } from 'vitest';
import { layersAt, type Shown } from '../src/core/at';
import { add, addCard, addMedia, change, findItem, idOf, move, removeMedia, setEffects, setFrame, setSpeed, split, trimEnd, trimStart } from '../src/core/edits'; // prettier-ignore
import { setMovement } from '../src/core/motion';
import type { Box, FrameId, Item, Project, Zoom } from '../src/core/project';
import { FRAMES } from '../src/core/project';
import { readProject, writeProject } from '../src/core/reading';
import { boxOf, fromSpot, laidIn, toSpot } from '../src/core/spots';
import { longStills, stillsIn } from '../src/core/stills';
import { soundApart } from '../src/core/tools';
import { addZoom, dotsAt, removeZoom, setZoom, unzoomed, zoomIn } from '../src/core/zoom';
import { passesFor } from '../src/draw/passes';
import { broken } from './rules';
import { files, laid, PICTURES, SOUNDS } from './scene';

const QUARTER: Box = [0.5, 0.5, 0.25, 0.25];
/** A clip of ten seconds and 1920 by 1080, from the start, lying whole or as is said. */
function clip(fit: 'whole' | 'fill' | 'cover' = 'whole') {
  const { project, long } = files();
  const on = add(project, PICTURES, { media: long });
  const id = idOf(on);
  return { project: change(on, id, { fit }), id, long };
}
const itemOf = (project: Project, id: string): Item => findItem(project, id)!.item;
/** The same with a zoom from one frame up to another. */
function zoomed(project: Project, id: string, from: number, to: number, box = QUARTER): Project {
  const made = project.made + 1;
  const zoom: Zoom = { id: `n${made}`, at: from, lasts: to - from, box };
  const layers = project.layers.map((layer) => ({ ...layer, items: layer.items.map((one) => (one.id === id ? { ...one, zooms: [...(one.zooms ?? []), zoom] } : one)) })); // prettier-ignore
  return { ...project, made, layers };
}
const shownAt = (project: Project, frame: number): Shown => {
  const [seen] = layersAt(project, frame);
  return 'one' in seen! ? seen.one : seen!.to;
};
const near = (place: object) => Object.fromEntries(Object.entries(place).map(([key, one]) => [key, expect.closeTo(one as number, 9) as number])); // prettier-ignore
/** Where the corners of a box are, in parts of the frame. */
function corners(project: Project, frame: number, [x, y, wide, high]: Box, size = { width: 1920, height: 1080 }) {
  const { what, place, fit } = shownAt(project, frame);
  const whole = FRAMES[project.frame];
  const lies = laidIn({ kind: what.kind, fit, place }, size, whole);
  const all = ([[x, y], [x + wide, y], [x + wide, y + high], [x, y + high]] as const).map((spot) => fromSpot(lies, spot)); // prettier-ignore
  return all.map(([x, y]) => [x / whole.width, y / whole.height] as const);
}
const bounds = (all: readonly (readonly [number, number])[]) => [0, 1].map((i) => [Math.min(...all.map((one) => one[i]!)), Math.max(...all.map((one) => one[i]!))] as const); // prettier-ignore

describe('a box that is gone in to', () => {
  const at = (box: Box, frame: FrameId = 'wide', fit: 'whole' | 'cover' | 'fill' = 'whole', more = {}) => {
    const { project, id } = clip(fit);
    return shownAt(zoomed(change(setFrame(project, frame), id, more), id, 0, 90, box), 45).place;
  };
  it('is whole in the frame, as large as goes, and in its middle', () => {
    // A quarter each way is four times as large. Its middle is an eighth of the picture past that of it, which is now half a frame.
    expect(at(QUARTER)).toEqual(near({ x: 0, y: 0, size: 4, turn: 0 }));
    // In tall the picture is 607.5 high, and above and below it there was nothing anyway: 303.75 of 1920 up.
    expect(at(QUARTER, 'tall')).toEqual(near({ x: 0, y: 0.5 - 303.75 / 1920, size: 4, turn: 0 }));
  });
  it('is not in the middle where there would be nothing beside the picture', () => {
    expect(at([0, 0, 0.25, 0.25])).toEqual(near({ x: 2, y: 2, size: 4, turn: 0 }));
    // Half as wide and a quarter as high goes by its width, and lies at the top and not in the middle.
    expect(at([0.25, 0, 0.5, 0.25])).toEqual(near({ x: 0.5, y: 1, size: 2, turn: 0 }));
  });
  it('makes a picture smaller that was cut off, where it is larger than what is seen', () => {
    expect(at([0, 0, 1, 1], 'tall', 'cover')).toEqual(near({ x: 0.5, y: 0.5, size: 1080 / 1920 / (1920 / 1080), turn: 0 })); // prettier-ignore
  });
  it('goes on covering a part of a layout that it covered, though not all of the box goes in it', () => {
    const { project, id } = clip('cover');
    const pane = { x: 0, y: 0, wide: 0.5, high: 1 };
    const layers = project.layers.map((layer) => ({ ...layer, items: layer.items.map((one) => ({ ...one, panes: { wide: pane, tall: pane, square: pane, portrait: pane } })) })); // prettier-ignore
    const beside = { ...project, layers };
    // Half of the frame is 960 by 1080, and the picture in it 1920 wide and as high. The box is all of its width, and half as high.
    const its = shownAt(zoomed(beside, id, 0, 90, [0, 0, 1, 0.5]), 45);
    expect(its.place).toEqual(near({ x: 0.5, y: 0.5, size: 1, turn: 0 }));
    // At its right end, it goes there and no farther.
    const right = shownAt(zoomed(beside, id, 0, 90, [0.25, 0, 0.75, 1]), 45);
    expect(right.place).toEqual(near({ x: 0.25, y: 0.5, size: 1, turn: 0 }));
  });
  it('is no more than six times as large as it was', () => {
    expect(at([0.49, 0.49, 0.02, 0.02]).size).toBeCloseTo(6, 9);
    expect(at([0.49, 0.49, 0.02, 0.02], 'wide', 'whole', { size: 0.5 }).size).toBeCloseTo(3, 9);
  });
  it('is right in a picture that is turned', () => {
    // On its side the box is 270 wide and 480 high, so it goes by its height, 2.25 times.
    expect(at(QUARTER, 'wide', 'whole', { turn: 90 })).toEqual(near({ x: 0.5 + 303.75 / 1920, y: 0, size: 2.25, turn: 90 })); // prettier-ignore
  });
  it('is whole, and as large as goes, in every shape, however the picture lies', () => {
    const boxes: Box[] = [QUARTER, [0, 0, 1, 1], [0, 0.3, 0.1, 0.7], [0.1, 0.9, 0.8, 0.1], [0.97, 0.97, 0.03, 0.03]];
    const places = [{}, { size: 0.3, x: 0.2, y: 0.8 }, { turn: 30, size: 2 }, { turn: -100 }, { size: 3, x: 1.2 }];
    for (const frame of Object.keys(FRAMES) as FrameId[])
      for (const fit of ['whole', 'cover', 'fill'] as const)
        for (const more of places)
          for (const box of boxes) {
            const { project, id } = clip(fit);
            const next = zoomed(change(setFrame(project, frame), id, more), id, 0, 90, box);
            const sides = bounds(corners(next, 45, box));
            const words = JSON.stringify([frame, fit, more, box, sides]);
            for (const [least, most] of sides) expect(least >= -1e-6 && most <= 1 + 1e-6, words).toBe(true);
            const full = Math.max(...sides.map(([least, most]) => most - least));
            expect(full > 1 - 1e-6 || shownAt(next, 45).larger! > 6 - 1e-6, words).toBe(true);
          }
  });
  it('covers the frame on its way and there wherever it was covered before', () => {
    for (const frame of Object.keys(FRAMES) as FrameId[])
      for (const box of [
        [0, 0, 0.2, 0.3],
        [0.8, 0.7, 0.2, 0.3],
        [0.4, 0, 0.1, 0.1],
      ] as const) {
        const { project, id } = clip('cover');
        const next = zoomed(setFrame(project, frame), id, 0, 90, box);
        // As tall as the frame is or taller, a box of this size makes none of them smaller than they were.
        for (let at = 0; at < 90; at++) {
          const [across, down] = bounds(corners(next, at, [0, 0, 1, 1]));
          expect(Math.max(across![0], down![0], 1 - across![1], 1 - down![1]), `${frame} ${box.join()} ${at}`).toBeLessThan(1e-9); // prettier-ignore
        }
      }
  });
  it('has the edges that go on round a clip do so as before, and none where there were none', () => {
    const { project, id } = clip('fill');
    const sizes = new Map([[id, { width: 1920, height: 1080 }]]);
    const around = (size: number) => {
      const next = zoomed(change(setFrame(project, 'tall'), id, { size }), id, 0, 90);
      const [pass] = passesFor(layersAt(next, 45), sizes, FRAMES.tall);
      return pass?.kind === 'place' ? pass.around : 'nothing';
    };
    expect([around(1), around(0.5)]).toEqual([1, undefined]);
  });
});

describe('the way there and back', () => {
  const { project, id } = clip();
  const sizes = (next: Project, ...all: number[]) => all.map((at) => +shownAt(next, at).place.size.toFixed(6));
  it('takes a third of a short one, gently, each moment by as many times as the last', () => {
    const next = zoomed(project, id, 30, 90);
    // Half way in it is twice as large, and a third of the way along, as the picture goes straight to the eye.
    expect(shownAt(next, 40).place).toEqual(near({ x: 0.5 - 0.5 / 3, y: 0.5 - 0.5 / 3, size: 2, turn: 0 }));
    expect(sizes(next, 0, 30, 50, 69, 70, 80, 90, 200)).toEqual([1, 1, 4, 4, 4, 2, 1, 1]);
  });
  it('begins and ends gently: a quarter of the way through it has gone 5 of 32 parts', () => {
    // 12 frames long it goes for 4, by 3 x 1/16 - 2 x 1/64 after the first of them.
    expect(shownAt(zoomed(project, id, 0, 12), 1).place.size).toBeCloseTo(4 ** (5 / 32), 9);
  });
  it('takes 0.7 seconds of a longer one', () => {
    expect(sizes(zoomed(project, id, 0, 150), 20, 21, 129, 130).map((one) => one === 4)).toEqual([false, true, true, false]); // prettier-ignore
  });
  it('leaves the very place it has anyway before it and after it', () => {
    const next = zoomed(project, id, 30, 90);
    for (const at of [0, 30, 90, 299]) expect(shownAt(next, at)).toEqual(shownAt(project, at));
  });
  it('goes from one to another that is near without going back, and the first stays until then', () => {
    const one = zoomed(project, id, 0, 60);
    const next = zoomed(one, id, 89, 149, [0, 0, 0.5, 0.5]);
    expect(sizes(next, 30, 59, 75, 89, 109, 128)).toEqual([4, 4, 4, 4, 2, 2]);
    expect(sizes(next, 99)[0]).toBeCloseTo(Math.sqrt(8), 5);
    const far = zoomed(one, id, 90, 150, [0, 0, 0.5, 0.5]);
    expect(sizes(far, 60, 75, 90)).toEqual([1, 1, 1]);
  });
  it('goes by the middle where the two are as large', () => {
    const next = zoomed(zoomed(project, id, 0, 60), id, 60, 120, [0.25, 0.25, 0.25, 0.25]);
    expect(shownAt(next, 70).place).toEqual(near({ x: 0.5, y: 0.5, size: 4, turn: 0 }));
  });
  it('goes on top of a movement, and stays put where that only makes the picture larger', () => {
    const next = zoomed(setMovement(project, id, 'in', 0, 0.5), id, 0, 300);
    expect(shownAt(next, 100).place.size).toBeCloseTo(4, 9);
    expect(shownAt(next, 200).place.size).toBeCloseTo(4, 9);
  });
  it('goes on through a transition, in which each of the two has its own', () => {
    const { project: both, long } = clip();
    const on = add(both, PICTURES, { media: long });
    const [first, second] = on.layers.find((one) => one.id === PICTURES)!.items;
    const next = zoomed(zoomed(on, first!.id, 210, 300), second!.id, 0, 90);
    const [seen] = layersAt(next, second!.at + 5);
    if (!seen || 'one' in seen) throw new Error('there is no transition there');
    // The one goes out as the other comes in, and their places are not each other's.
    for (const one of [seen.from, seen.to]) expect(one.place.size).toBeGreaterThan(1);
    expect(seen.from.place.size).toBeGreaterThan(seen.to.place.size);
  });
  it('is over in a frame where there is no more time', () => {
    const one = zoomed(project, id, 10, 13);
    expect(sizes(one, 10, 11, 12, 13)).toEqual([1, 4, 4, 1]);
    for (const lasts of [1, 2]) expect(shownAt(zoomed(project, id, 10, 10 + lasts), 11).place.size).toBeGreaterThan(0);
  });
});

describe('a zoom stays on the same moment of its clip', () => {
  const { project, id } = clip();
  const next = zoomed(project, id, 60, 150);
  const mid = (from: Project, frame: number) => shownAt(from, frame).place.size;
  it('after a cut in the middle of it, in both pieces', () => {
    const cut = split(next, id, 70);
    for (let at = 0; at < 300; at++) expect(shownAt(cut, at).place).toEqual(shownAt(next, at).place);
    expect(broken(cut)).toEqual([]);
  });
  it('after a trim at either end, a move, and once it is trimmed back', () => {
    const later = trimStart(next, id, 100);
    expect(itemOf(later, id).zooms).toMatchObject([{ at: -40, lasts: 90 }]);
    expect([mid(later, 110), mid(trimEnd(next, id, 100), 90)]).toEqual([4, 4]);
    expect(itemOf(trimStart(later, id, 0), id)).toEqual(itemOf(next, id));
    expect(mid(move(next, id, 1000), 1100)).toBe(4);
  });
  it('at another speed', () => {
    const fast = setSpeed(next, id, 200);
    expect(itemOf(fast, id).zooms).toMatchObject([{ at: 30, lasts: 45 }]);
    expect(itemOf(setSpeed(next, id, 50), id).zooms).toMatchObject([{ at: 120, lasts: 180 }]);
  });
  it('and two that come to one frame are one', () => {
    const two = zoomed(zoomed(project, id, 0, 1), id, 1, 2);
    expect(itemOf(setSpeed(two, id, 400), id).zooms).toMatchObject([{ at: 0, lasts: 1 }]);
  });
});

describe('what is done to them', () => {
  const { project, id } = clip();
  it('begins at the line, for three seconds, or up to the next or the end', () => {
    const one = addZoom(project, id, 100, QUARTER);
    expect(itemOf(one, id).zooms).toEqual([{ id: idOf(one), at: 100, lasts: 90, box: QUARTER }]);
    const two = addZoom(one, id, 50, QUARTER);
    expect(itemOf(two, id).zooms!.map(({ at, lasts }) => [at, lasts])).toEqual([[50, 50], [100, 90]]); // prettier-ignore
    expect(itemOf(addZoom(project, id, 250, QUARTER), id).zooms).toMatchObject([{ at: 250, lasts: 50 }]);
    // With next to no time left it begins a little sooner, and where there is not even that it is refused.
    expect(itemOf(addZoom(project, id, 299, QUARTER), id).zooms).toMatchObject([{ at: 285, lasts: 15 }]);
    expect(addZoom(zoomed(project, id, 0, 290), id, 295, QUARTER)).toMatchObject({ made: project.made + 1 });
  });
  it('is refused over another, outside its item, of no size, on a card and on a sound', () => {
    const one = addZoom(project, id, 100, QUARTER);
    expect(addZoom(one, id, 100, QUARTER)).toBe(one);
    expect(addZoom(one, id, 189, QUARTER)).toBe(one);
    for (const line of [-1, 300, 10.5, NaN]) expect(addZoom(project, id, line, QUARTER)).toBe(project);
    for (const box of [[0.5, 0.5, 0, 0.5], [1, 0, 1, 1], [0, 0, 0.01, 1], [NaN, 0, 1, 1]] as const) expect(addZoom(project, id, 0, box)).toBe(project); // prettier-ignore
    const card = addCard(project, 'strip', 0);
    expect(addZoom(card, idOf(card), 0, QUARTER)).toBe(card);
    const { song } = files();
    const sound = add(project, SOUNDS, { media: song });
    expect(addZoom(sound, idOf(sound), 0, QUARTER)).toBe(sound);
    let full = project;
    for (let i = 0; i < 20; i++) full = zoomed(full, id, i * 2, i * 2 + 1);
    expect(addZoom(full, id, 200, QUARTER)).toBe(full);
  });
  it('has of a box what is in the picture', () => {
    expect(boxOf([-0.5, 0.25, 1, 2])).toEqual([0, 0.25, 0.5, 0.75]);
    expect(boxOf([0.9, 0.9, 0.1, 0.1])).toEqual([0.9, 0.9, 0.1, 0.1]);
  });
  it('can be had sooner or later, longer, shorter, and elsewhere, beside the others and in its item', () => {
    const one = addZoom(project, id, 100, QUARTER);
    const a = idOf(one);
    const two = addZoom(one, id, 200, QUARTER);
    const when = (next: Project, zoom = a) => (({ at, lasts }) => [at, at + lasts])(itemOf(next, id).zooms!.find((its) => its.id === zoom)!); // prettier-ignore
    expect(when(setZoom(two, id, a, { at: 20 }))).toEqual([20, 110]);
    expect(when(setZoom(two, id, a, { at: 250 }))).toEqual([110, 200]);
    expect(when(setZoom(two, id, a, { at: -50 }))).toEqual([0, 90]);
    expect(when(setZoom(two, id, a, { to: 500 }))).toEqual([100, 200]);
    expect(when(setZoom(two, id, a, { to: 0 }))).toEqual([100, 115]);
    expect(when(setZoom(two, id, a, { from: 300 }))).toEqual([175, 190]);
    expect(when(setZoom(two, id, idOf(two), { to: 999 }), idOf(two))).toEqual([200, 300]);
    expect(itemOf(setZoom(two, id, a, { box: [0, 0, 1, 1] }), id).zooms![0]!.box).toEqual([0, 0, 1, 1]);
    for (const not of [{}, { at: 100 }, { at: NaN }, { box: [0, 0, 0, 0] as const }]) expect(setZoom(two, id, a, not)).toBe(two); // prettier-ignore
    expect(setZoom(two, id, 'n9999', { at: 5 })).toBe(two);
  });
  it('is by the frames of the video, wherever its item begins', () => {
    const later = move(project, id, 500);
    const one = addZoom(later, id, 600, QUARTER);
    expect(itemOf(one, id).zooms).toMatchObject([{ at: 100 }]);
    expect(itemOf(setZoom(one, id, idOf(one), { from: 590 }), id).zooms).toMatchObject([{ at: 90, lasts: 100 }]);
    expect([zoomIn(itemOf(one, id), 599), zoomIn(itemOf(one, id), 600)?.id]).toEqual([undefined, idOf(one)]);
  });
  it('is taken out, and the last leaves nothing said', () => {
    const one = addZoom(project, id, 100, QUARTER);
    expect('zooms' in itemOf(removeZoom(one, id, idOf(one)), id)).toBe(false);
    expect(removeZoom(one, id, 'n9999')).toBe(one);
    expect(unzoomed(one, id).layers).toEqual(project.layers);
    expect(unzoomed(project, id)).toBe(project);
  });
  it('does not go along with its sound, and goes with its file', () => {
    const one = addZoom(project, id, 100, QUARTER);
    const apart = soundApart(one, id);
    expect(apart.layers[0]!.items[0]).not.toHaveProperty('zooms');
    expect(removeMedia(one, clip().long).layers[1]!.items).toEqual([]);
  });
  it('says how soft a file will look', () => {
    const one = addZoom(project, id, 100, QUARTER);
    const stands = { kind: 'video', place: { x: 0.5, y: 0.5, size: 1, turn: 0 } } as const;
    const dots = (width: number, height: number) => dotsAt(itemOf(one, id), itemOf(one, id).zooms![0]!, stands, { width, height }, FRAMES.wide); // prettier-ignore
    expect(dots(1920, 1080)).toBeCloseTo(4, 9);
    expect(dots(3840, 2160)).toBeCloseTo(2, 9);
  });
});

describe('a still that is gone in to', () => {
  it('moves as it goes there and back, and stands in between', () => {
    const { project, ids } = laid([0, 600]);
    const next = zoomed(project, ids[0]!, 100, 200);
    expect(stillsIn(next).map(({ from, to }) => [from, to])).toEqual([[0, 100], [121, 179], [200, 600]]); // prettier-ignore
    expect(longStills(next).map(({ from }) => from)).toEqual([200]);
    // Two in a row are not taken for one stretch.
    const two = zoomed(zoomed(project, ids[0]!, 100, 200), ids[0]!, 210, 300, [0, 0, 0.5, 0.5]);
    expect(stillsIn(two).map(({ from, to }) => [from, to])).toEqual([[0, 100], [121, 210], [231, 279], [300, 600]]); // prettier-ignore
  });
});

describe('what was written', () => {
  const { project, id } = clip();
  const next = addZoom(project, id, 100, QUARTER);
  const read = (zooms: unknown, kind = 'video') => {
    const from = JSON.parse(writeProject(next)) as { layers: { items: { zooms: unknown; what: { kind: string } }[] }[] }; // prettier-ignore
    from.layers[1]!.items[0]!.zooms = zooms;
    if (kind === 'title') from.layers[1]!.items[0]!.what = { kind, text: '', style: 'title' } as never;
    const got = readProject(from);
    return 'project' in got ? got.project.layers[1]!.items[0]!.zooms : got;
  };
  it('is read as it was', () => {
    expect(readProject(JSON.parse(writeProject(next)))).toEqual({ project: next, problems: [] });
  });
  it('is left out where it can be nothing, and the rest stays', () => {
    const good = { id: 'n50', at: -20, lasts: 40, box: [0, 0, 0.5, 0.5] };
    const bad = [7, null, {}, { ...good, id: 'x' }, { ...good, at: 0.5 }, { ...good, lasts: 0 }, { ...good, box: [0, 0, 0, 1] }, { ...good, box: [0, 0, 1] }, { ...good, box: '0011' }, { ...good, at: 1e300 }]; // prettier-ignore
    for (const one of bad) expect(read([one, good]), JSON.stringify(one)).toEqual([good]);
    expect(read([good, { ...good, id: 'n51', at: 19 }, { ...good, at: 60 }])).toEqual([good]);
    expect([read('all'), read([]), read([good], 'title')]).toEqual([undefined, undefined, undefined]);
    expect(read(Array.from({ length: 30 }, (_, i) => ({ ...good, id: `n${i + 50}`, at: i * 50 })))).toHaveLength(20);
  });
  it('has an id that nothing else is given', () => {
    const from = { ...next, made: 1 };
    const got = readProject(JSON.parse(writeProject(from)));
    expect('project' in got && got.project.made).toBe(next.made);
  });
});

it('has a spot of a picture be the same one there and back, turned, and in a part of the frame', () => {
  const pane = { x: 0.5, y: 0, wide: 0.5, high: 1 };
  const stands = { kind: 'video', place: { x: 0.25, y: 0.5, size: 1, turn: 90 } } as const;
  // Whole in 960 by 1080, and its middle a quarter of the way over that.
  const lies = laidIn(stands, { width: 1920, height: 1080 }, FRAMES.wide, pane);
  expect(lies).toMatchObject({ middle: [1200, 540], half: [480, 270], turn: Math.PI / 2 });
  const at = fromSpot(lies, [1, 0]);
  expect(at.map((one) => Math.round(one))).toEqual([1470, 1020]);
  expect(toSpot(lies, at).map((one) => +one.toFixed(9))).toEqual([1, 0]);
});

it('goes on as the effects and the files of an item do', () => {
  const { project, id } = clip();
  const next = addZoom(project, id, 100, QUARTER);
  const worn = setEffects(next, id, [{ id: 'Blur', settings: {}, strength: 1 }]);
  expect(itemOf(worn, id).zooms).toEqual(itemOf(next, id).zooms);
  // A file of no size, such as one that could not be read, is where it is anyway.
  const odd = addMedia(project, { kind: 'image', name: 'x', lasts: 0, width: 0, height: 0, heard: false });
  const on = add(odd, PICTURES, { media: idOf(odd) });
  expect(shownAt(addZoom(on, idOf(on), 350, QUARTER), 380).place.size).toBe(1);
});
