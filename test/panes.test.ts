/** Several clips in one picture, each in a part of it, with where that puts them worked out by hand. */
import { describe, expect, it } from 'vitest';
import { layersAt, seenAt, type Shown } from '../src/core/at';
import { backdropsIn, emptyIn, waitingIn } from '../src/core/backdrop';
import { moveAll } from '../src/core/blocks';
import { checksOf } from '../src/core/checks';
import { add, addCard, addLayer, addMedia, change, findItem, idOf, move, put, remove, setFrame, setJoin, split, trimEnd } from '../src/core/edits'; // prettier-ignore
import { coverAll, hasRim, isLoose, layOut, layoutOf, LAYOUTS, membersOf, movePane, setSide, trimTogether, whyNot, withTheirs, type LayoutId } from '../src/core/panes'; // prettier-ignore
import { endOf, FRAMES, type FrameId, type Item, type Pane, type Project } from '../src/core/project';
import { readProject, writeProject } from '../src/core/reading';
import { placed } from '../src/core/shapes';
import { fill, firstEmpty } from '../src/core/shots';
import { laidIn } from '../src/core/spots';
import { addZoom } from '../src/core/zoom';
import { insideOf, passesFor } from '../src/draw/passes';
import { broken } from './rules';
import { files, laid, PICTURES } from './scene';

const SHAPES = Object.keys(FRAMES) as FrameId[];
/** A clip of ten seconds, 1920 by 1080, from the start. */
function clip(frame: FrameId = 'wide') {
  const { project, ...ids } = files();
  const on = add(setFrame(project, frame), PICTURES, { media: ids.long });
  return { project: on, id: idOf(on), ...ids };
}
const itemOf = (project: Project, id: string): Item => findItem(project, id)!.item;
const all = (project: Project) => project.layers.flatMap(({ items }) => items);
const empties = (project: Project) => all(project).filter(({ what }) => what.kind === 'empty');
const shownAt = (project: Project, frame: number): Shown[] =>
  layersAt(project, frame).flatMap((seen) => ('one' in seen ? [seen.one] : [seen.from, seen.to]));
const pane = (x: number, y: number, wide: number, high: number): Pane => ({ x, y, wide, high });
const sound = (project: Project) => expect(broken(project)).toEqual([]);

describe('the layouts', () => {
  it('leave nothing of any frame bare, and no two of theirs lie over each other but in a corner', () => {
    for (const [id, { places }] of Object.entries(LAYOUTS))
      for (const shape of SHAPES) {
        const its = places[shape] as readonly Pane[];
        expect(coverAll(its), `${id} in ${shape}`).toBe(true);
        const area = its.reduce((sum, { wide, high }) => sum + wide * high, 0);
        if (id !== 'corner') expect(area).toBeCloseTo(1, 9);
        else expect(hasRim(its[1]!)).toBe(true);
      }
  });
  it('have the small one clear of what apps lay over a tall video, and of captions', () => {
    const { x, y, wide, high } = LAYOUTS.corner.places.tall[1]!;
    expect([x >= 0.06, y >= 0.14, x + wide <= 0.94 + 1e-9, y + high <= 0.65]).toEqual([true, true, true, true]);
  });
  it('are as their name says where they are chosen, and the other way round where that would be too long', () => {
    const at = (id: LayoutId, frame: FrameId) => {
      const { project, id: one } = clip(frame);
      const [second] = empties(layOut(project, one, id));
      return Object.fromEntries(SHAPES.map((shape) => [shape, second!.panes![shape].x ? 'beside' : 'over']));
    };
    // 960 by 1080 is nearly square, 540 by 1080 is twice as high, 540 by 1350 is two and a half times and 540 by 1920 more.
    expect(at('beside', 'wide')).toEqual({ wide: 'beside', square: 'beside', portrait: 'over', tall: 'over' });
    expect(at('beside', 'tall')).toEqual({ wide: 'beside', square: 'beside', portrait: 'over', tall: 'beside' });
    // 1920 by 540 is three and a half times as wide.
    expect(at('over', 'tall')).toEqual({ wide: 'beside', square: 'over', portrait: 'over', tall: 'over' });
  });
});

describe('a clip that is put in one', () => {
  it('is the first of it, with an empty place in front for each of the others, for as long and silent', () => {
    for (const [id, many] of [['beside', 2], ['over', 2], ['corner', 2], ['three', 3], ['four', 4]] as const) {
      const { project, id: one } = clip();
      const next = layOut(project, one, id);
      sound(next);
      expect(next.layers.filter(({ kind, items }) => kind === 'picture' && items.length)).toHaveLength(many);
      expect(membersOf(next, one)[0]!.id).toBe(one);
      expect(empties(next).map(({ at, lasts, volume }) => [at, lasts, volume])).toEqual(Array(many - 1).fill([0, 300, 0])); // prettier-ignore
      for (const { id: each } of membersOf(next, one)) expect(layoutOf(next, each)).toBe(id);
      expect(layOut(next, one, id)).toBe(next);
    } // prettier-ignore
  });
  it('covers its part, of which half the picture is seen here, and is cut off there', () => {
    const { project, id } = clip();
    const [shown] = shownAt(layOut(project, id, 'beside'), 10);
    const [pass] = passesFor([{ layer: 'a', one: shown! }], new Map([[id, { width: 1920, height: 1080 }]]), FRAMES.wide); // prettier-ignore
    expect(pass).toMatchObject({ kind: 'place', middle: [480, 540], half: [960, 540], inside: { box: [0, 0, 960, 1080] } }); // prettier-ignore
    expect(pass).not.toHaveProperty('around');
  });
  it('is filled by two files, each in its own part, the second at the right', () => {
    const { project, id, image } = clip();
    const laidOut = layOut(project, id, 'beside');
    const next = fill(laidOut, firstEmpty(laidOut)!.id, image);
    sound(next);
    expect(shownAt(next, 10).map(({ what, pane }) => [what.kind, pane])).toEqual([['video', pane(0, 0, 0.5, 1)], ['image', pane(0.5, 0, 0.5, 1)]]); // prettier-ignore
    expect(empties(next)).toEqual([]);
  });
  it('goes on with no layout as it was', () => {
    const { project, id } = clip();
    for (const one of ['beside', 'corner', 'four', 'reveal'] as const) {
      const next = layOut(layOut(project, id, one), id, 'none');
      expect(all(next)).toEqual(all(project));
    }
  });
  it('that was made small by hand fills its part, and goes on being turned', () => {
    const { project, id } = clip();
    const small = change(project, id, { size: 0.3, x: 0.9 });
    expect(itemOf(layOut(small, id, 'corner'), id).place).toEqual({ x: 0.5, y: 0.5, size: 1, turn: 0 });
    const larger = change(project, id, { size: 1.5, x: 0.4 });
    expect(itemOf(layOut(larger, id, 'corner'), id).place).toEqual({ x: 0.4, y: 0.5, size: 1.5, turn: 0 });
  });
  it('is not one that has a card or a sound in it', () => {
    const { project } = clip();
    const next = addCard(project, 'title', 0);
    const card = idOf(next);
    expect(layOut(next, card, 'beside')).toBe(next);
    expect(whyNot(next, card, 'beside')).toMatch(/Only a clip/);
    expect(layOut(next, 'n99', 'beside')).toBe(next);
  });
  it('has the others there from half way through what it comes by, to half way through what it goes by', () => {
    const { project, ids } = laid([0, 100], [80, 200], [190, 300]);
    const [place] = empties(layOut(project, ids[1]!, 'beside'));
    expect([place!.at, endOf(place!)]).toEqual([90, 195]);
  });
});

describe('another layout', () => {
  const two = () => {
    const { project, id, image, short } = clip();
    const laidOut = layOut(project, id, 'beside');
    return { project: fill(laidOut, firstEmpty(laidOut)!.id, image), id, image, short };
  };
  it('moves what is there, and has places for what is not', () => {
    const { project, id } = two();
    const next = layOut(project, id, 'three');
    sound(next);
    expect(membersOf(next, id).map(({ what, panes }) => [what.kind, panes!.wide])).toEqual([
      ['video', pane(0, 0, 0.6, 1)],
      ['image', pane(0.6, 0, 0.4, 0.5)],
      ['empty', pane(0.6, 0.5, 0.4, 0.5)],
    ]);
    // From either of them, with each where it was.
    const second = membersOf(project, id)[1]!.id;
    expect(membersOf(layOut(project, second, 'three'), id).map(({ what }) => what.kind)).toEqual(['video', 'image', 'empty']); // prettier-ignore
    expect(layOut(next, id, 'beside').layers.map(({ items }) => items)).toEqual([...project.layers.map(({ items }) => items), []]); // prettier-ignore
  });
  it('with fewer places never throws a file away, and says so', () => {
    const { project, id } = two();
    expect(layOut(project, id, 'none')).toBe(project);
    expect(whyNot(project, id, 'none')).toBe('There are 2 clips in this layout. Delete one of them first.');
    expect(whyNot(project, id, 'four')).toBeUndefined();
  });
  it('before and after has the second over all of the first, shown from nothing to all of it', () => {
    const { project, id } = two();
    const next = layOut(project, id, 'reveal');
    sound(next);
    const [first, second] = membersOf(next, id);
    expect([first!.panes, second!.panes, first!.effects]).toEqual([undefined, undefined, []]);
    const edge = (frame: number) => shownAt(next, frame)[1]!.effects[0]!.settings.edge;
    expect([edge(0), edge(150)]).toEqual([0, 0.5]);
    expect([layoutOf(next, id), layoutOf(next, second!.id)]).toEqual(['reveal', 'reveal']);
    const back = layOut(next, id, 'beside');
    expect(shownAt(back, 10)).toEqual(shownAt(project, 10));
  });
  it('before and after has both cover the frame, or the edges of one would go on where the other is not', () => {
    const { project, id } = clip();
    const next = layOut({ ...project, layers: project.layers.map((one) => ({ ...one, items: one.items.map((its) => ({ ...its, fit: 'fill' as const })) })) }, id, 'reveal'); // prettier-ignore
    expect(membersOf(next, id).map(({ fit }) => fit)).toEqual(['cover', 'cover']);
    expect(membersOf(layOut(next, id, 'none'), id).map(({ fit }) => fit)).toEqual(['fill']);
  });
});

describe('the layers', () => {
  it('go past four, and then it is refused', () => {
    const { project, id, image } = clip();
    let next = project;
    for (let i = 0; i < 2; i++) {
      next = addLayer(next, 'picture');
      next = add(next, idOf(next), { media: image }, 20);
    }
    expect(whyNot(next, id, 'three')).toMatch(/All four picture layers/);
    expect(layOut(next, id, 'three')).toBe(next);
    sound(layOut(next, id, 'beside'));
  });
  it('have a place come in behind what lies over the clip, such as a name strip', () => {
    const { project, id } = clip();
    const strip = addCard(project, 'strip', 30);
    const kinds = (one: Project) => shownAt(one, 40).map(({ what }) => what.kind);
    expect(kinds(strip)).toEqual(['video', 'title']);
    const next = layOut(strip, id, 'beside');
    const filled = fill(next, firstEmpty(next)!.id, files().image);
    expect(kinds(filled)).toEqual(['video', 'image', 'title']);
  });
});

describe('a part of the frame', () => {
  const four = () => {
    const { project, id } = clip();
    const next = layOut(project, id, 'four');
    return { project: next, ids: membersOf(next, id).map((one) => one.id) };
  };
  const wide = (project: Project, ids: readonly string[]) => ids.map((id) => itemOf(project, id).panes!.wide);
  it('has a side that others share moved for all of them, in the shape on show alone', () => {
    const { project, ids } = four();
    const next = setSide(project, ids[0]!, 'right', 0.7);
    expect(wide(next, ids).flatMap(({ x, wide }) => [x, wide])).toEqual([0, 0.7, 0.7, 0.3, 0, 0.7, 0.7, 0.3].map((one) => expect.closeTo(one, 9) as number)); // prettier-ignore
    expect(itemOf(next, ids[0]!).panes!.tall).toEqual(itemOf(project, ids[0]!).panes!.tall);
    expect(emptyIn(next).every(({ part }) => part)).toBe(true);
    expect(layoutOf(next, ids[0]!)).toBe('own');
    sound(next);
  });
  it('leaves something of each, and nothing out of the frame', () => {
    const { project, ids } = four();
    expect(wide(setSide(project, ids[0]!, 'right', 3), ids)[1]!.wide).toBeCloseTo(0.05, 9);
    expect(wide(setSide(project, ids[1]!, 'left', -3), ids)[0]!.wide).toBeCloseTo(0.05, 9);
    expect(setSide(project, ids[0]!, 'right', NaN)).toBe(project);
    expect(setSide(project, ids[0]!, 'left', -1)).toBe(project);
  });
  it('at the edge of the frame is moved by itself, and what is behind is the background', () => {
    const { project, id, image } = clip();
    const laidOut = layOut(project, id, 'beside');
    const full = fill(laidOut, firstEmpty(laidOut)!.id, image);
    expect(backdropsIn(full)).toEqual([]);
    const next = setSide(full, id, 'top', 0.25);
    expect(membersOf(next, id).map(({ panes }) => panes!.wide.y)).toEqual([0.25, 0]);
    expect(backdropsIn(next)).toEqual([{ from: 0, to: 300, part: true }]);
    expect(seenAt(next, 10)[0]!.layer).toBe('backdrop');
    expect(checksOf(next).map((one) => one.id)).not.toContain('black');
    expect(checksOf(next).map((one) => one.id)).not.toContain('backdrop');
  });
  it('can be moved as it is where it meets no other, and stays in the frame', () => {
    const { project, id } = clip();
    const next = layOut(project, id, 'corner');
    const small = membersOf(next, id)[1]!.id;
    expect([isLoose(next, id), isLoose(next, small), isLoose(four().project, four().ids[0]!)]).toEqual([false, true, false]); // prettier-ignore
    expect(itemOf(movePane(next, small, 0.03, 0.9), small).panes!.wide).toEqual(pane(0.03, 0.75, 0.25, 0.25));
    expect(movePane(next, small, NaN, 0)).toBe(next);
  });
  it('whose clip is over, or is taken out, leaves the background', () => {
    const { project, id, short } = clip();
    const laidOut = layOut(project, id, 'beside');
    const next = fill(laidOut, firstEmpty(laidOut)!.id, short);
    sound(next);
    // The other goes on for as long as it did, though this one had only two seconds.
    expect(all(next).map(({ lasts }) => lasts).sort()).toEqual([300, 60]); // prettier-ignore
    expect(backdropsIn(next)).toEqual([{ from: 60, to: 300, part: true }]);
    expect(backdropsIn(remove(laidOut, [id]))).toMatchObject([{ from: 0, to: 300 }]);
  });
  it('goes along with a cut, a move and a zoom, which goes by the part and not by the frame', () => {
    const { project, id } = clip();
    const laidOut = layOut(project, id, 'beside');
    const cut = split(laidOut, id, 100);
    expect(itemOf(cut, idOf(cut)).panes).toEqual(itemOf(laidOut, id).panes);
    expect(itemOf(move(laidOut, id, 50), id).panes).toBeDefined();
    const zoomed = addZoom(laidOut, id, 0, [0.5, 0.5, 0.25, 0.25]);
    const [shown] = shownAt(zoomed, 45);
    const { middle, half } = laidIn({ kind: 'video', ...shown! }, { width: 1920, height: 1080 }, FRAMES.wide, shown!.pane); // prettier-ignore
    // The box is 480 by 270 dots of the picture, and twice as large as wide as its part. Its middle is that of the part.
    expect(half[0]).toBeCloseTo(1920, 6);
    expect([middle[0] + half[0] * 0.25, middle[1] + half[1] * 0.25]).toEqual([expect.closeTo(480, 6), expect.closeTo(540, 6)]); // prettier-ignore
  });
  it('has a clip moved in it by parts of that', () => {
    const { project, id } = clip();
    const next = placed(layOut(project, id, 'beside'), id, { x: 0.25 }, false);
    const [shown] = shownAt(next, 0);
    expect(laidIn({ kind: 'video', ...shown! }, { width: 1920, height: 1080 }, FRAMES.wide, shown!.pane).middle).toEqual([240, 540]); // prettier-ignore
  });
});

it('two that meet say the very same number of where', () => {
  for (const { places } of Object.values(LAYOUTS))
    for (const shape of SHAPES) {
      const boxes = (places[shape] as readonly Pane[]).map((one) => insideOf(one, FRAMES[shape]).box);
      const ends = new Set(boxes.flatMap(([left, top, right, bottom]) => [`x${left}`, `x${right}`, `y${top}`, `y${bottom}`])); // prettier-ignore
      const sorted = (by: string) => [...ends].filter((one) => one[0] === by).map((one) => Number(one.slice(1))).sort((a, b) => a - b); // prettier-ignore
      for (const by of ['x', 'y']) sorted(by).forEach((one, i, its) => expect(!i || one - its[i - 1]! > 1).toBe(true));
    }
});

it('an empty place says so in its own part, and one over the whole frame only where nothing else is seen', () => {
  const { project, id } = clip();
  const next = layOut(project, id, 'corner');
  expect(waitingIn(next, 10).map(({ pane }) => pane)).toEqual([LAYOUTS.corner.places.wide[1]]);
  expect(waitingIn(layOut(project, id, 'reveal'), 10).map(({ pane }) => pane)).toEqual([pane(0.5, 0, 0.5, 1)]);
  expect(waitingIn(next, 300)).toEqual([]);
});

it('a place that is filled by a clip of another length on the layer of the shots has the others go with it', () => {
  const { project, id, short, image } = clip();
  const more = add(project, PICTURES, { media: image });
  const last = idOf(more);
  const cut = setJoin(more, last, 0);
  const both = layOut(cut, id, 'beside');
  const waits: Project = { ...both, layers: both.layers.map((layer) => ({ ...layer, items: layer.items.map((one) => (one.id === id ? { ...one, what: { kind: 'empty', of: 'video' } } : one)) })) }; // prettier-ignore
  const next = fill(waits, id, short);
  sound(next);
  expect([itemOf(next, last).at, ...empties(next).map(endOf)]).toEqual([60, 60]);
});

describe('what is kept of it', () => {
  it('is read as it was written', () => {
    const { project, id } = clip();
    for (const one of ['beside', 'corner', 'three', 'reveal'] as const) {
      const next = layOut(project, id, one);
      expect(readProject(JSON.parse(writeProject(next)))).toEqual({ project: next, problems: [] });
    }
  });
  it('is left out where any of it is no part of a frame, or it is of what can be in none', () => {
    const { project, id } = clip();
    const next = layOut(project, id, 'beside');
    const read = (panes: unknown, what?: object) => {
      const layers = next.layers.map((layer) => ({ ...layer, items: layer.items.map((one) => (one.id === id ? { ...one, panes, ...(what ? { what } : {}) } : one)) })); // prettier-ignore
      const got = readProject({ ...next, layers });
      return 'project' in got ? itemOf(got.project, id).panes : got;
    };
    const good = itemOf(next, id).panes!;
    expect(read(good)).toEqual(good);
    for (const bad of [null, 3, [], {}, { wide: good.wide }, { ...good, tall: pane(0, 0, 2, 1) }, { ...good, tall: pane(0, 0, 0.01, 1) }, { ...good, tall: { x: 'a' } }])
      expect(read(bad)).toBeUndefined(); // prettier-ignore
    expect(read(good, { kind: 'title', text: 'A', style: 'title' })).toBeUndefined();
  });
});

it('a file of another form goes in as any other, covering its part', () => {
  const { project, id } = clip();
  const next = layOut(project, id, 'beside');
  const more = addMedia(next, { kind: 'video', name: 'Tall', lasts: 30000, width: 1080, height: 1920, heard: false });
  const full = fill(more, firstEmpty(more)!.id, idOf(more));
  const shown = shownAt(full, 10)[1]!;
  // As wide as its part, which is 960, and so 1706.7 high.
  expect(laidIn({ kind: 'video', ...shown }, { width: 1080, height: 1920 }, FRAMES.wide, shown.pane).half).toEqual([expect.closeTo(480, 6), expect.closeTo(853.33, 2)]); // prettier-ignore
});

it('a side that is moved in one format stays where it was in the others', () => {
  const { project, id } = clip();
  const tall = { ...layOut(project, id, 'over'), frame: 'tall' as const };
  const next = setSide(tall, id, 'bottom', 0.7);
  const [first, second] = membersOf(next, id);
  expect([first!.panes!.tall, second!.panes!.tall]).toEqual([pane(0, 0, 1, 0.7), { ...pane(0, 0.7, 1, 0), high: expect.closeTo(0.3) as number }]); // prettier-ignore
  const was = membersOf(tall, id)[0]!.panes!;
  expect(first!.panes).toEqual({ ...was, tall: pane(0, 0, 1, 0.7) });
});

it('a layout that is on already changes nothing, in whatever order an item says what is so of it', () => {
  const { project, id } = clip();
  const next = layOut(project, id, 'corner');
  const turned = { ...next, layers: next.layers.map((one) => ({ ...one, items: one.items.map((its) => Object.fromEntries(Object.entries(its).reverse()) as unknown as typeof its) })) }; // prettier-ignore
  expect(layOut(turned, id, 'corner')).toBe(turned);
});

describe('a clip of a layout that is moved or trimmed', () => {
  /** Two side by side from 0 to 300, the second of them named. */
  const two = () => {
    const { project, id, long, short } = clip();
    const on = layOut(project, id, 'beside');
    const [place] = empties(on);
    const full = fill(on, place!.id, long);
    return { project: full, id, other: membersOf(full, id)[1]!.id, short };
  };
  const spans = (project: Project, ...ids: string[]) => ids.map((id) => [itemOf(project, id).at, endOf(itemOf(project, id))]); // prettier-ignore

  it('takes along the other, whichever of the two it is', () => {
    const { project, id, other } = two();
    expect(withTheirs(project, [id])).toEqual([id, other]);
    expect(withTheirs(project, [other])).toEqual([other, id]);
    const moved = moveAll(project, withTheirs(project, [id]), 50);
    sound(moved);
    expect(spans(moved, id, other)).toEqual([[50, 350], [50, 350]]); // prettier-ignore
  });
  it('leaves one that is there for longer, and one that is in no layout', () => {
    const { project, id, other } = two();
    const short = trimEnd(project, other, 200);
    expect(withTheirs(short, [other])).toEqual([other]);
    expect(withTheirs(short, [id])).toEqual([id, other]);
    const { project: alone, id: one } = clip();
    expect(withTheirs(addCard(alone, 'strip', 30), [one])).toEqual([one]);
  });
  it('has both begin and end where it does, and one that ended elsewhere stay', () => {
    const { project, id, other } = two();
    expect(spans(trimTogether(project, id, 'start', 40), id, other)).toEqual([[40, 300], [40, 300]]); // prettier-ignore
    expect(spans(trimTogether(project, other, 'end', 240), id, other)).toEqual([[0, 240], [0, 240]]); // prettier-ignore
    const short = trimEnd(project, other, 200);
    expect(spans(trimTogether(short, id, 'end', 240), id, other)).toEqual([[0, 240], [0, 200]]); // prettier-ignore
    expect(trimTogether(project, id, 'end', 300)).toBe(project);
  });
  it('is no farther than its own file goes, and the other goes no farther than that', () => {
    const { project, id, other, short } = two();
    const less = trimTogether(project, id, 'end', 30);
    // Two seconds of one, beside something that could go on for ten.
    const { item, layer } = findItem(less, other)!;
    const brief = put(less, { [layer.id]: [{ ...item, what: { ...item.what, media: short } as Item['what'] }] });
    expect(spans(trimTogether(brief, other, 'end', 200), id, other)).toEqual([[0, 60], [0, 60]]); // prettier-ignore
    expect(spans(trimTogether(brief, id, 'end', 200), id, other)).toEqual([[0, 200], [0, 60]]); // prettier-ignore
  });
});
