/** What is drawn on a clip to point at something in it, with where it is worked out by hand. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { layersAt, type Shown } from '../src/core/at';
import { add, addCard, change, findItem, idOf, setFrame, setSpeed, split, trimStart } from '../src/core/edits';
import { addMark, markIn, pressed, removeMark, setMark, type Drawn } from '../src/core/marks';
import type { FrameId, Item, Mark, Project } from '../src/core/project';
import { FRAMES } from '../src/core/project';
import { layOut, membersOf } from '../src/core/panes';
import { readProject, writeProject } from '../src/core/reading';
import { stillsIn } from '../src/core/stills';
import { soundApart } from '../src/core/tools';
import { addZoom } from '../src/core/zoom';
import { passesFor } from '../src/draw/passes';
import { broken } from './rules';
import { files, laid, PICTURES, SOUNDS } from './scene';

/** A clip of ten seconds and 1920 by 1080, from the start, lying whole or as is said. */
function clip(fit: 'whole' | 'fill' | 'cover' = 'whole') {
  const { project, long } = files();
  const on = add(project, PICTURES, { media: long });
  const id = idOf(on);
  return { project: change(on, id, { fit }), id, long };
}
const readBack = (given: unknown) => (readProject(given) as { project: Project }).project;
const itemOf = (project: Project, id: string): Item => findItem(project, id)!.item;
const marks = (project: Project, id: string) => itemOf(project, id).marks ?? [];
const ARROW: Drawn = { kind: 'arrow', from: [0.25, 0.75], to: [0.5, 0.5] };
const CIRCLE: Drawn = { kind: 'circle', from: [0.4, 0.4], to: [0.6, 0.6] };
const BOX: Drawn = { ...CIRCLE, kind: 'box' };
const LINE: Drawn = { kind: 'underline', from: [0.2, 0.5], to: [0.6, 0.5] };
const ALL = [ARROW, CIRCLE, BOX, LINE];
/** The same with one drawn on it from a frame on, for as long as is usual. */
const marked = (project: Project, id: string, what: Drawn, at = 0) => addMark(project, id, at, what);
const shownAt = (project: Project, frame: number): Shown => {
  const [seen] = layersAt(project, frame);
  return 'one' in seen! ? seen.one : seen!.to;
};
type At = readonly [number, number];
/** The strokes at a frame in their own colour, without the edge that is beneath them. */
const strokes = (project: Project, frame: number): readonly (readonly At[])[] =>
  (shownAt(project, frame).marks ?? []).flatMap((one) =>
    'strokes' in one && one.colour === 'accent' ? one.strokes : [],
  );
const bounds = (all: readonly (readonly At[])[]) => [0, 1].flatMap((i) => [Math.min(...all.flat().map((one) => one[i]!)), Math.max(...all.flat().map((one) => one[i]!))]); // prettier-ignore
const long = (all: readonly (readonly At[])[]) => all.reduce((sum, one) => sum + one.slice(1).reduce((far, at, i) => far + Math.hypot(at[0] - one[i]![0], at[1] - one[i]![1]), 0), 0); // prettier-ignore
/** How far the nearest point that an arrow ends at is from a place. */
const tipFrom = (project: Project, frame: number, [x, y]: At) => Math.min(...strokes(project, frame).slice(2).flat().map((at) => Math.hypot(at[0] - x, at[1] - y))); // prettier-ignore

describe('what is drawn', () => {
  const { project, id } = clip();
  it('is where it was drawn, a little uneven, when all of it is there', () => {
    // 1920 by 1080: the box goes from 768 to 1152 across and from 432 to 648 down.
    const box = bounds(strokes(marked(project, id, BOX), 30));
    [768, 1152, 432, 648].forEach((one, i) => expect(Math.abs(box[i]! - one)).toBeLessThan(14));
    // A circle goes a little way round what is in it: 1.08 times as far.
    const ring = bounds(strokes(marked(project, id, CIRCLE), 30));
    [752.6, 1167.4, 423.4, 656.6].forEach((one, i) => expect(Math.abs(ring[i]! - one)).toBeLessThan(26));
    const line = bounds(strokes(marked(project, id, LINE), 30));
    [384, 1152, 540, 540].forEach((one, i) => expect(Math.abs(line[i]! - one)).toBeLessThan(14));
    expect(tipFrom(marked(project, id, ARROW), 30, [960, 540])).toBeLessThan(4);
  });
  it('has both lines of an arrow end right where it points, whoever drew it', () => {
    const { project, id } = clip();
    for (let i = 0, on = project; i < 12; i++) {
      on = marked(on, id, ARROW);
      const all = (shownAt(on, 30).marks ?? []).slice(-1).flatMap((one) => ('strokes' in one ? one.strokes : []));
      for (const one of all.slice(0, 2)) one.at(-1)!.forEach((at, k) => expect(at).toBeCloseTo([960, 540][k]!, 5));
    }
  });
  it('is drawn twice, as a hand does, and never the same way twice', () => {
    const many = ALL.map((one) => strokes(marked(project, id, one), 30).length);
    // An arrow is a curve and two lines, a box four sides.
    expect(many).toEqual([6, 2, 8, 2]);
    const two = marked(marked(project, id, LINE), id, LINE, 20);
    const all = strokes(two, 50);
    expect(all).toHaveLength(4);
    expect(new Set(all.map((one) => JSON.stringify(one))).size).toBe(4);
  });
  it('never asks for chance, and is the same each time', () => {
    const random = vi.spyOn(Math, 'random').mockImplementation(() => {
      throw new Error('Chance was asked for.');
    });
    for (const one of ALL) {
      const next = marked(project, id, one);
      const again = readBack(JSON.parse(writeProject(next)));
      expect(strokes(again, 40)).toEqual(strokes(next, 30));
      expect(strokes(next, 40)).toEqual(strokes(next, 30));
    }
    expect(random).not.toHaveBeenCalled();
  });
  it('is in the accent of the pack with its paper beneath, 10 wide, or as is said', () => {
    const drawn = (more: object) => shownAt(marked(project, id, { ...LINE, ...more }), 30).marks!.map(({ colour, ...one }) => [colour, 'strokes' in one && one.wide]); // prettier-ignore
    expect(drawn({})).toEqual([['paper', 15], ['accent', 10]]); // prettier-ignore
    expect(drawn({ colour: 'second', wide: 'thick' })).toEqual([['paper', 21], ['second', 16]]); // prettier-ignore
    expect(drawn({ colour: 'paper', wide: 'thin' })).toEqual([['ink', 11], ['paper', 6]]); // prettier-ignore
  });
});
afterEach(() => void vi.restoreAllMocks());

describe('how it comes and goes', () => {
  const { project, id } = clip();
  it('draws itself on in half a second, one stroke after another', () => {
    for (const one of ALL) {
      const next = marked(project, id, one, 30);
      expect(shownAt(next, 29).marks).toBeUndefined();
      const far = [30, 33, 37, 41, 44, 45, 80].map((at) => long(strokes(next, at)) / long(strokes(next, 60)));
      far.forEach((part, i) => expect(part >= (far[i - 1] ?? 0) - 1e-9 && part > 0).toBe(true));
      expect(far[2]).toBeCloseTo(0.5, 1);
      expect(far[3]).toBeLessThan(1);
      expect(far.slice(4)).toEqual([expect.closeTo(1, 9), expect.closeTo(1, 9), expect.closeTo(1, 9)]);
      // The first is as it will be before the next is begun.
      const begun = strokes(next, 37).length;
      expect(strokes(next, 37).slice(0, begun - 1)).toEqual(strokes(next, 60).slice(0, begun - 1));
    }
  });
  it('fades in the last fifth of a second, and is gone at its end', () => {
    const next = marked(project, id, LINE, 30);
    const on = (at: number) => shownAt(next, at).marks?.map((one) => one.on ?? 1)[0];
    expect([113, 114, 117, 119].map(on)).toEqual([1, 6 / 7, 3 / 7, 1 / 7]);
    expect(on(120)).toBeUndefined();
  });
  it('is there however short it has become, and has come to all of itself by half way', () => {
    const at = (lasts: number, into: number) => {
      const made = marked(project, id, LINE);
      const layers = made.layers.map((layer) => ({ ...layer, items: layer.items.map((one) => (one.marks ? { ...one, marks: [{ ...one.marks[0]!, lasts }] } : one)) })); // prettier-ignore
      return long(strokes({ ...made, layers }, into)) / long(strokes(made, 30));
    };
    expect(at(1, 0)).toBeCloseTo(1, 9);
    expect(at(8, 3)).toBeCloseTo(1, 9);
    expect(at(8, 1)).toBeLessThan(0.9);
  });
  it('makes a still move where no more than its first frame is there before a cut', () => {
    const { project, ids } = laid([0, 300]);
    const id = ids[0]!;
    const cut = split(marked(project, id, ARROW, 99), id, 100);
    expect(stillsIn(cut)[0]).toMatchObject({ from: 0, to: 99 });
  });
  it('makes a still move for as long, and no longer', () => {
    const { project: still, ids } = laid([0, 300]);
    const next = marked(still, ids[0]!, LINE, 30);
    expect(stillsIn(still).map(({ from, to }) => [from, to])).toEqual([[0, 300]]);
    // All of it is there at 44, and it fades from 114 on.
    expect(stillsIn(next).map(({ from, to }) => [from, to])).toEqual([[0, 30], [44, 114], [120, 300]]); // prettier-ignore
  });
});

describe('that it points at the same thing', () => {
  it('in every shape, however the clip lies, is moved and is turned', () => {
    for (const frame of Object.keys(FRAMES) as FrameId[])
      for (const fit of ['whole', 'cover', 'fill'] as const)
        for (const more of [{}, { size: 0.4, x: 0.3, y: 0.7 }, { turn: 90 }]) {
          const { project, id } = clip(fit);
          const next = marked(change(setFrame(project, frame), id, more), id, { ...ARROW, to: [0.75, 0.5] });
          const { place } = shownAt(next, 30);
          const whole = FRAMES[frame];
          const covers = fit === 'cover' || (fit === 'fill' && frame === 'wide');
          const scale = Math[covers ? 'max' : 'min'](whole.width / 1920, whole.height / 1080) * place.size;
          // A quarter of it is 480 of its dots to the right of its middle, which is down in one that is turned by a quarter.
          const far = 480 * scale;
          const [x, y] = [place.x * whole.width, place.y * whole.height];
          expect(tipFrom(next, 30, place.turn ? [x, y + far] : [x + far, y]), `${frame} ${fit}`).toBeLessThan(4);
        }
  });
  it('in its part of the picture, where it is cut off, and in a zoom there', () => {
    const { project, id } = clip();
    const beside = layOut(marked(project, id, { ...ARROW, to: [0.6, 0.5] }), id, 'beside');
    const insideAt = (on: Project, frame: number) => shownAt(on, frame).marks!.map((one) => 'strokes' in one && one.inside); // prettier-ignore
    // The left half of 1920 by 1080, which a clip as high as that covers: its middle is at 480, and a tenth of it is 192.
    expect(insideAt(beside, 30)).toEqual([[0, 0, 960, 1080], [0, 0, 960, 1080]]); // prettier-ignore
    expect(tipFrom(beside, 30, [672, 540])).toBeLessThan(4);
    // A quarter of it at each side of what is pointed at, so that this is in the middle of its part.
    const zoomed = addZoom(beside, id, 0, [0.35, 0.25, 0.5, 0.5]);
    expect(tipFrom(zoomed, 40, [480, 540])).toBeLessThan(4);
    expect(insideAt(zoomed, 40)).toEqual(insideAt(beside, 30));
    const [member] = membersOf(beside, id).slice(-1);
    expect(addMark(beside, member!.id, 0, ARROW)).toBe(beside);
  });
  it('before, in and after a zoom, as thick as it was', () => {
    const { project, id } = clip();
    const on = setMark(marked(project, id, ARROW), id, idOf(marked(project, id, ARROW)), { to: 300 });
    const next = addZoom(on, id, 60, [0.375, 0.375, 0.25, 0.25]);
    // The middle stays in the middle. What is an eighth of the clip from it is at the edge in the zoom.
    for (const at of [30, 70, 100, 140, 200]) expect(tipFrom(next, at, [960, 540])).toBeLessThan(4);
    expect(shownAt(next, 100).place.size).toBeCloseTo(4, 9);
    const tail = (at: number) => strokes(next, at)[0]![0]!;
    const [was, is] = [tail(30), tail(100)];
    [0, 1].forEach((i) => expect(is[i]! - [960, 540][i]!).toBeCloseTo(4 * (was[i]! - [960, 540][i]!), 6));
    const wide = (at: number) => shownAt(next, at).marks!.map((one) => 'strokes' in one && one.wide);
    expect(wide(100)).toEqual(wide(30));
  });
  it('after a cut, a trim and a change of speed', () => {
    const { project, id } = clip();
    const on = marked(project, id, LINE, 60);
    const cut = split(on, id, 90);
    const after = idOf(cut);
    expect(marks(cut, id)).toMatchObject([{ at: 60, lasts: 90 }]);
    expect(marks(cut, after)).toMatchObject([{ at: -30, lasts: 90 }]);
    // It goes on through the cut as if there were none.
    expect(strokes(cut, 90)).toEqual(strokes(on, 90));
    expect(strokes(split(on, id, 65), 65)).toEqual(strokes(on, 65));
    expect(marks(trimStart(on, id, 20), id)).toMatchObject([{ at: 40, lasts: 90 }]);
    expect(marks(setSpeed(on, id, 200), id)).toMatchObject([{ at: 30, lasts: 45 }]);
  });
  it('and all are kept that are there at once, also where they come to one frame', () => {
    const { project, id } = clip();
    const on = marked(marked(marked(project, id, LINE, 60), id, BOX, 61), id, CIRCLE, 62);
    const fast = setSpeed(on, id, 400);
    expect(marks(fast, id).map(({ kind }) => kind)).toEqual(['underline', 'box', 'circle']);
    expect(broken(fast)).toEqual([]);
    expect(strokes(on, 80)).toHaveLength(12);
  });
});

describe('how it is laid', () => {
  it('goes right over its clip, as solid as that is, and becomes the next with it', () => {
    const { project, id } = clip();
    const on = change(marked(project, id, BOX), id, { opacity: 0.5 });
    const sizes = new Map([[id, { width: 1920, height: 1080 }], [`marks ${id}`, FRAMES.wide]]); // prettier-ignore
    const passes = passesFor(layersAt(on, 30), sizes, FRAMES.wide);
    expect(passes).toMatchObject([
      { kind: 'place', source: id },
      { kind: 'place', source: `marks ${id}`, to: 'screen', middle: [960, 540], half: [960, 540], turn: 0, opacity: 0.5 },
    ]); // prettier-ignore
    expect(passesFor(layersAt(on, 200), sizes, FRAMES.wide)).toHaveLength(1);
    const { project: two, ids } = laid([0, 60], [45, 120]);
    const [a, b] = ids as [string, string];
    const both = marked(two, a, BOX, 30);
    const its = new Map([a, b, `marks ${a}`, 'n6'].map((key) => [key, { width: 1920, height: 1080 }]));
    for (const { items } of both.layers) for (const { what } of items) if ('media' in what) its.set(what.media, FRAMES.wide); // prettier-ignore
    const joined = passesFor(layersAt(both, 50), its, FRAMES.wide);
    expect(joined.map((one) => ('to' in one ? one.to : one.kind))).toEqual(['from', 'from', 'to', 'join']);
    // It lies on what is there, or there would be nothing of the clip.
    expect(joined[1]).toMatchObject({ over: true });
  });
});

describe('what is done to them', () => {
  const { project, id } = clip();
  it('puts one where the line is, for three seconds or as long as there is', () => {
    const on = marked(project, id, { ...ARROW, colour: 'ink' }, 40);
    expect(marks(on, id)).toEqual([{ id: idOf(on), at: 40, lasts: 90, ...ARROW, colour: 'ink' }]);
    expect(marks(marked(project, id, LINE, 250), id)).toMatchObject([{ at: 250, lasts: 50 }]);
    expect(marks(marked(project, id, LINE, 295), id)).toMatchObject([{ at: 285, lasts: 15 }]);
    expect(broken(on)).toEqual([]);
  });
  it('has nothing outside the picture, and none of no length', () => {
    expect(marks(marked(project, id, { ...ARROW, to: [1.4, -2] }), id)).toMatchObject([{ to: [1, 0] }]);
    for (const one of ALL) expect(marked(project, id, { ...one, to: one.from })).toBe(project);
    expect(marked(project, id, { ...ARROW, to: [NaN, 0] })).toBe(project);
    // A line may be level, which a box and a circle may not.
    expect(marked(project, id, { ...BOX, to: [0.6, 0.4] })).toBe(project);
    expect(marked(project, id, { ...LINE, kind: 'star' as never })).toBe(project);
    expect(marked(project, id, LINE, 300)).toBe(project);
  });
  it('is pressed anywhere along its line, and not in what it goes round', () => {
    const { project, id } = clip();
    const both = marked(marked(project, id, LINE), id, BOX);
    const at = (x: number, y: number) => pressed(marks(both, id), 30, shownAt(both, 30).marks!, [x * 1920, y * 1080], 18)?.kind; // prettier-ignore
    for (let x = 0.21; x < 0.37; x += 0.005) expect(at(x, 0.5), `${x}`).toBe('underline');
    for (let y = 0.41; y < 0.6; y += 0.01) expect(at(0.6, y), `${y}`).toBe('box');
    expect([at(0.5, 0.45), at(0.3, 0.55), at(0.15, 0.5)]).toEqual([undefined, undefined, undefined]);
  });
  it('has no more than twelve, and none on a card or a sound', () => {
    let on = project;
    for (let i = 0; i < 12; i++) on = marked(on, id, LINE, i);
    expect(marks(on, id)).toHaveLength(12);
    expect(marked(on, id, LINE, 20)).toBe(on);
    const card = addCard(project, 'title', 400);
    expect(marked(card, idOf(card), LINE, 400)).toBe(card);
    const { project: with2, song } = files();
    const sound = add(with2, SOUNDS, { media: song });
    expect(marked(sound, idOf(sound), LINE)).toBe(sound);
    const apart = soundApart(marked(project, id, LINE), id);
    expect(itemOf(apart, idOf(apart)).marks).toBeUndefined();
    expect(broken(apart)).toEqual([]);
  });
  it('changes its ends, its look and when it is there, also over another', () => {
    const on = marked(marked(project, id, LINE, 30), id, BOX, 60);
    const [line] = marks(on, id) as [Mark];
    const set = (to: Parameters<typeof setMark>[3]) => marks(setMark(on, id, line.id, to), id);
    expect(set({ ends: [[0, 0], [1, 1]] })[0]).toMatchObject({ from: [0, 0], to: [1, 1] }); // prettier-ignore
    expect(set({ at: 50 })[0]).toMatchObject({ at: 50, lasts: 90 });
    expect(set({ to: 200 })[0]).toMatchObject({ at: 30, lasts: 170 });
    expect(set({ from: 100 })[1]).toMatchObject({ id: line.id, at: 100, lasts: 20 });
    expect(set({ kind: 'arrow', colour: 'second', wide: 'thick' })[0]).toEqual({ ...line, kind: 'arrow', colour: 'second', wide: 'thick' }); // prettier-ignore
    const back = setMark(setMark(on, id, line.id, { colour: 'ink', wide: 'thin' }), id, line.id, { colour: 'accent', wide: 'usual' }); // prettier-ignore
    expect(marks(back, id)[0]).toEqual(line);
    for (const none of [{}, { colour: 'pink' as never }, { at: NaN }, { ends: [[0.5, 0.5], [0.5, 0.5]] as never }, { kind: 'star' as never }]) expect(setMark(on, id, line.id, none)).toBe(on); // prettier-ignore
    // One that is level cannot become a circle, which would be none.
    expect(setMark(on, id, line.id, { kind: 'circle' })).toBe(on);
    expect(removeMark(on, id, line.id).layers[1]!.items[0]!.marks).toMatchObject([{ kind: 'box' }]);
    expect('marks' in itemOf(removeMark(marked(project, id, LINE), id, idOf(marked(project, id, LINE))), id)).toBe(false); // prettier-ignore
    expect(removeMark(on, id, 'n999')).toBe(on);
    expect(markIn(itemOf(on, id), 70)?.kind).toBe('box');
    expect(markIn(itemOf(on, id), 20)).toBeUndefined();
  });
});

describe('reading them', () => {
  const { project, id } = clip();
  const on = marked(project, id, LINE, 30);
  const readAs = (marks: unknown) => {
    const plain = JSON.parse(writeProject(on)) as { layers: { items: { marks: unknown }[] }[] };
    plain.layers[1]!.items[0]!.marks = marks;
    const next = readBack(plain);
    expect(broken(next)).toEqual([]);
    return next;
  };
  const one = marks(on, id)[0]!;
  it('gives back what was written', () => expect(readBack(JSON.parse(writeProject(on)))).toEqual(on));
  it('leaves out what is none, and puts the others in order', () => {
    const wrong = [3, null, { ...one, id: 'x' }, { ...one, kind: 'star' }, { ...one, at: 0.5 }, { ...one, lasts: 0 }, { ...one, from: [0] }, { ...one, to: one.from }, { ...one, to: ['0', 1] }, { ...one, at: 1e12 }]; // prettier-ignore
    for (const marks of [wrong, 'no', {}, [], undefined]) expect('marks' in itemOf(readAs(marks), id)).toBe(false);
    const [later, same] = [{ ...one, id: 'n50', at: 90, colour: 'pink', wide: 9, more: 1 }, { ...one }];
    const next = readAs([later, same, same, ...wrong]);
    expect(marks(next, id)).toEqual([one, { ...one, id: 'n50', at: 90 }]);
    expect(next.made).toBeGreaterThanOrEqual(50);
    expect(marks(readAs(Array.from({ length: 20 }, (_, i) => ({ ...one, id: `n${50 + i}` }))), id)).toHaveLength(12);
  });
});
