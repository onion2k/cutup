/** What the page works by, without a page: undo, drags, what is chosen, and the sums of the timeline. */
import { expect, it, vi } from 'vitest';
import { add, addLayer, addMedia, idOf, move, moveLayer, remove, setJoin, setLayerName, trimEnd } from '../src/core/edits'; // prettier-ignore
import { addShot } from '../src/core/script';
import { addSound } from '../src/core/tools';
import { ME, voiced } from '../src/core/voice';
import {
  allOf,
  beside,
  idsOf,
  isAmong,
  isThere,
  itemName,
  joinBy,
  layerBeside,
  layerName,
  listed,
  meant,
  toggled,
} from '../src/page/choosing';
import { createEditor, OPEN } from '../src/page/editor';
import { caught, clock, edgesIn, fitting, lasting, marksAlong, spoken, stepFor, whole } from '../src/page/scale';
import { newProject, type Project } from '../src/core/project';
import { files, laid, line, PICTURES } from './scene';

const LOOK = { id: 'InkBleed', settings: {} };

it('knows whether anything was done since, but for what nobody did', () => {
  const editor = createEditor(laid([0, 100]).project, () => {});
  const { step } = editor;
  editor.choose({ kind: 'layer', id: PICTURES });
  editor.amend((project) => ({ ...project, made: project.made + 1 }));
  expect(editor.step).toBe(step);
  editor.edit((project) => addLayer(project, 'picture'));
  const next = editor.step;
  expect(next).not.toBe(step);
  editor.undo();
  expect(editor.step).not.toBe(next);
});

it('takes in what was found out as no step, and keeps the way back and on', () => {
  const editor = createEditor(newProject(), () => {});
  const named = (name: string) => (project: Project) => ({ ...project, without: [name as 'hook'] });
  editor.edit(named('hook'));
  editor.edit(named('close'));
  editor.undo();
  editor.amend((project) => ({ ...project, evened: {} }));
  expect([editor.project.evened, editor.project.without, editor.canRedo]).toEqual([{}, ['hook'], true]);
  editor.redo();
  expect([editor.project.evened, editor.project.without]).toEqual([undefined, ['close']]);
  editor.undo();
  editor.undo();
  expect([editor.canUndo, editor.project.evened]).toEqual([false, undefined]);
  const drag = editor.drag();
  drag.to(named('hook'));
  editor.amend((project) => ({ ...project, evened: {} }));
  expect([editor.drags, editor.project.evened]).toEqual([true, undefined]);
});

it('has files that come in together as one step, though typing is over meanwhile, which does end a step of its own', () => {
  const editor = createEditor(newProject(), () => {});
  const named = (name: string, doing: string) => editor.edit((project) => ({ ...project, without: [name as 'hook'] }), { doing }); // prettier-ignore
  named('hook', 'typed');
  named('close', OPEN);
  editor.settle();
  expect(editor.busy).toBe(true);
  named('title', OPEN);
  editor.settle(OPEN);
  expect(editor.busy).toBe(false);
  editor.undo();
  expect(editor.project.without).toEqual(['hook']);
  named('close', 'typed');
  // What is typed since is not over as the files are in.
  editor.settle(OPEN);
  named('title', 'typed');
  editor.settle();
  named('credits', 'typed');
  editor.undo();
  expect(editor.project.without).toEqual(['title']);
  editor.undo();
  expect(editor.project.without).toEqual(['hook']);
});

it('has what follows a change go along with it, but with one that is to be left alone', () => {
  const { project } = laid([0, 100]);
  const editor = createEditor(
    project,
    () => {},
    (_, next) => ({ ...next, frame: 'tall' }),
  );
  const other = { ...project, made: 900 };
  editor.edit(() => other);
  expect(editor.project.frame).toBe('tall');
  editor.edit(() => other, { alone: true });
  expect(editor.project).toBe(other);
});
it('has a drag as one step, each part of it from where it began', () => {
  const { project, ids } = laid([0, 100]);
  const editor = createEditor(project, () => {});
  const drag = editor.drag();
  drag.to((from) => move(from, ids[0]!, 50));
  drag.to((from) => move(from, ids[0]!, 7));
  expect([line(editor.project), editor.busy]).toEqual(['7-107', true]);
  drag.end();
  expect(editor.busy).toBe(false);
  editor.undo();
  expect(editor.project).toBe(project);
  expect([editor.canUndo, editor.canRedo]).toEqual([false, true]);
});

it('has nothing to undo after a drag that is called off, or comes back, or was undone in the middle', () => {
  const { project, ids } = laid([0, 100]);
  const editor = createEditor(project, () => {});
  const first = editor.drag();
  first.to((from) => move(from, ids[0]!, 50));
  first.cancel();
  expect([editor.project === project, editor.canUndo]).toEqual([true, false]);
  const second = editor.drag();
  second.to((from) => move(from, ids[0]!, 50));
  second.to((from) => move(from, ids[0]!, 0));
  second.end();
  expect([editor.project === project, editor.canUndo]).toEqual([true, false]);
  const third = editor.drag();
  third.to((from) => move(from, ids[0]!, 50));
  editor.undo();
  // What is left of it does nothing more.
  third.to((from) => move(from, ids[0]!, 60));
  third.end();
  expect([editor.project === project, editor.canUndo, editor.busy]).toEqual([true, false, false]);
});

it('never gives an id again, not even that of what was undone', () => {
  const { project } = laid([0, 100]);
  const editor = createEditor(project, () => {});
  const file = { kind: 'image', name: 'a.png', lasts: 0, width: 9, height: 9, heard: false } as const;
  editor.edit((from) => addMedia(from, file));
  const first = idOf(editor.project);
  editor.undo();
  editor.edit((from) => addMedia(from, file));
  expect(idOf(editor.project)).not.toBe(first);
});

it('says when there is nothing to change, and lets go of what is chosen once it is gone', () => {
  const { project, ids } = laid([0, 100], [80, 200]);
  const told = vi.fn();
  const editor = createEditor(project, told);
  expect(editor.edit((from) => move(from, ids[0]!, 0))).toBe(false);
  expect(told).not.toHaveBeenCalled();
  editor.choose({ kind: 'join', id: ids[1]! });
  editor.edit((from) => setJoin(from, ids[1]!, 0));
  expect(editor.chosen).toBeUndefined();
  editor.choose({ kind: 'item', id: ids[1]! });
  editor.edit((from) => remove(from, [ids[1]!]));
  expect(editor.chosen).toBeUndefined();
  // What is not there cannot be chosen.
  editor.choose({ kind: 'join', id: ids[0]! });
  expect(editor.chosen).toBeUndefined();
});

it('takes a slider as one step, up to where it is let go of', () => {
  const { project, ids } = laid([0, 100]);
  const editor = createEditor(project, () => {});
  const to = (end: number) => editor.edit((from) => trimEnd(from, ids[0]!, end), { doing: 'length' });
  to(90);
  to(80);
  editor.settle();
  to(70);
  editor.undo();
  expect(line(editor.project)).toBe('0-80');
  editor.undo();
  expect(line(editor.project)).toBe('0-100');
});

it('goes from one to the next as they are in time, and to the nearest on another layer', () => {
  const { project, ids } = laid([0, 100], [80, 200], [210, 300]);
  const [a, b, c] = ids.map((id) => ({ kind: 'item', id }) as const);
  const join = { kind: 'join', id: b!.id } as const;
  expect([beside(project, a!, 'after'), beside(project, join, 'after'), beside(project, b!, 'before')]).toEqual([join, b, join]); // prettier-ignore
  expect([beside(project, a!, 'before'), beside(project, c!, 'after')]).toEqual([undefined, undefined]);
  const two = addLayer(project, 'picture');
  const top = idOf(two);
  const moved = move(two, c!.id, 90, top);
  expect(beside(moved, c!, 'down')).toEqual(b);
  expect(beside(moved, a!, 'up')).toEqual(c);
  expect(beside(moved, a!, 'down')).toBeUndefined();
  expect(listed(moved).map(({ id }) => layerName(moved, id))).toEqual(['Overlay', 'Main video', 'Sound']);
  expect(moved.layers.map(({ id }) => layerBeside(moved, id, -1))).toEqual([undefined, 2, undefined]);
  expect(itemName(moved, moved.layers[1]!.items[0]!)).toBe('image');
});

it('takes a transition to be for the join that is chosen, or that of the item, or the nearest', () => {
  const { project, ids } = laid([0, 100], [100, 200], [200, 300]);
  const chosen = (id: string) => ({ kind: 'item', id }) as const;
  expect([chosen(ids[0]!), chosen(ids[1]!), chosen(ids[2]!)].map((one) => meant(project, one, 0))).toEqual([ids[1], ids[1], ids[2]]); // prettier-ignore
  expect([0, 160].map((frame) => meant(project, undefined, frame))).toEqual([ids[1], ids[2]]);
  expect(meant(laid([0, 100]).project, undefined, 0)).toBeUndefined();
  // A cut becomes a transition, and one that is there stays as long as it was.
  const joined = joinBy(project, ids[1]!, LOOK);
  expect([line(joined), joined.layers[1]!.items[1]!.transition]).toEqual(['0-100 70-170 170-270', LOOK]);
  expect(line(joinBy(setJoin(joined, ids[1]!, 12), ids[1]!, LOOK))).toBe('0-100 88-188 188-288');
  expect(joinBy(project, ids[0]!, LOOK)).toBe(project);
  expect(isThere(joined, { kind: 'join', id: ids[1]! })).toBe(true);
});

it('calls a layer after what is on it, or by the name it was given', () => {
  const all = files();
  const names = (project: Project) => listed(project).map(({ id }) => layerName(project, id));
  const first = add(all.project, PICTURES, { media: all.image });
  expect(names(first)).toEqual(['Main video', 'Sound']);
  const music = addSound(first, all.song);
  expect(names(music)).toEqual(['Main video', 'Music']);
  // One that is heard for a shot is the narration, on a layer of its own beside the music.
  const script = addShot(music, { says: 'One.' });
  const file = addMedia(script, { kind: 'sound', name: 'me', lasts: 9000, width: 0, height: 0, heard: true });
  const said = voiced(file, idOf(script), idOf(file), { by: ME, parts: [{ says: 'One.', ends: 9000 }] });
  expect(names(said).sort()).toEqual(['Main video', 'Music', 'Narration']);
  // It goes by its words, as its file is named after the place its shot had then.
  const voice = said.layers.flatMap(({ items }) => items).find(({ shot }) => shot === idOf(script))!;
  expect(itemName(said, voice)).toBe('One.');
  const two = addLayer(addLayer(addLayer(first, 'picture'), 'picture'), 'sound');
  expect(names(two)).toEqual(['Overlay 2', 'Overlay 1', 'Main video', 'Sound 1', 'Sound 2']);
  const back = moveLayer(two, two.layers.at(-2)!.id, 0);
  expect(names(back)).toEqual(['Overlay', 'Main video', 'Behind', 'Sound 1', 'Sound 2']);
  const own = setLayerName(two, two.layers[2]!.id, ' Name  strips ');
  expect(names(own)).toEqual(['Overlay', 'Name strips', 'Main video', 'Sound 1', 'Sound 2']);
  expect(names(setLayerName(own, two.layers[2]!.id, ' '))).toEqual(names(two));
  expect(layerName(two, 'gone')).toBe('');
});

it('writes times in tenths of a second, as a length is said', () => {
  expect([0, 1, 2, 29, 30, 222, 1800, 2065, 8999].map((frame) => clock(frame))).toEqual(['0:00.0', '0:00.0', '0:00.1', '0:01.0', '0:01.0', '0:07.4', '1:00.0', '1:08.8', '5:00.0']); // prettier-ignore
  for (let frame = 0; frame < 1800; frame++) expect(`${Number(clock(frame).slice(2)).toFixed(1)} s`).toBe(frame < 1799 ? lasting(frame) : '0.0 s'); // prettier-ignore
  expect([0, 29, 30, 2065].map(whole)).toEqual(['0:00', '0:00', '0:01', '1:08']);
});

it('counts minutes, seconds and frames', () => {
  expect([0, 29, 30, 222, 1800, 8999].map((frame) => clock(frame, true))).toEqual(['0:00.00', '0:00.29', '0:01.00', '0:07.12', '1:00.00', '4:59.29']); // prettier-ignore
  expect([0, 1, 222, 1860].map(spoken)).toEqual(['the start', '1 frame', '7 seconds 12 frames', '1 minute 2 seconds']);
});

it('has the times far enough apart to read, and all of a video in sight', () => {
  expect([16, 2, 0.5, 0.1].map((scale) => stepFor(scale, 64))).toEqual([6, 60, 150, 900]);
  expect(fitting(9000, 1000) * 9000).toBeLessThan(1000);
  expect(fitting(3, 1000)).toBe(fitting(300, 1000));
});

it('catches the nearest edge there is, and none that is far or its own', () => {
  const { project, ids } = laid([0, 100], [150, 200]);
  expect(edgesIn(project, [ids[1]!], 42)).toEqual([0, 100, 42]);
  expect(caught([104, 154], [0, 100, 150], 5)).toBe(-4);
  expect(caught([104, 151], [0, 100, 150], 5)).toBe(-1);
  expect(caught([110], [100], 5)).toBe(0);
});

it('has several chosen, one more or less at a time, and lets go of those that go', () => {
  const { project, ids } = laid([0, 100], [100, 200], [200, 300]);
  const [a, b, c] = ids as [string, string, string];
  const told = vi.fn();
  const editor = createEditor(project, told);
  editor.choose(toggled(toggled(toggled(undefined, a), b), c));
  expect(idsOf(editor.chosen)).toEqual([c, b, a]);
  expect([a, b].every((id) => isAmong(editor.chosen, { kind: 'item', id }))).toBe(true);
  expect(isAmong(editor.chosen, { kind: 'join', id: c })).toBe(false);
  editor.choose(toggled(editor.chosen, b));
  expect(editor.chosen).toEqual({ kind: 'item', id: c, also: [a] });
  told.mockClear();
  editor.choose({ kind: 'item', id: c, also: [a] });
  expect(told).not.toHaveBeenCalled();
  // The first of them is another once that is gone, and one alone says nothing of others.
  editor.edit((from) => remove(from, [c]));
  expect(editor.chosen).toEqual({ kind: 'item', id: a });
  editor.choose(allOf([b, a]));
  editor.edit((from) => remove(from, [a, b]));
  expect(editor.chosen).toBeUndefined();
  expect([toggled({ kind: 'item', id: a }, a), allOf([])]).toEqual([undefined, undefined]);
  expect(idsOf({ kind: 'layer', id: 'n1' })).toEqual([]);
});

it('marks lie at their frames, beside what trims the item, and leave each other room', () => {
  const middles = (frames: number[], scale: number, lasts: number) => marksAlong(frames, scale, lasts, 20).map(({ at }) => at); // prettier-ignore
  expect(marksAlong([0, 60, 119], 5, 120, 20)).toEqual([
    { at: 18, left: 10, width: 20 },
    { at: 300, left: 290, width: 20 },
    { at: 582, left: 570, width: 20 },
  ]);
  // Those at the start push the next along as far as they are apart, and those at the end back.
  expect(middles([0, 1, 20], 16, 100)).toEqual([18, 34, 320]);
  expect(middles([80, 98, 99], 16, 100)).toEqual([1280, 1566, 1582]);
  // Halfway between two that are near is where one ends to be pressed and the other begins.
  expect(marksAlong([50, 52], 5, 100, 20)).toEqual([
    { at: 250, left: 240, width: 15 },
    { at: 260, left: 255, width: 20 },
  ]);
  // On an item with no room they crowd, and none is outside it.
  for (const { at, width } of marksAlong([0, 1, 2, 3], 1, 4, 44)) {
    expect(at).toBeGreaterThanOrEqual(0);
    expect(at).toBeLessThanOrEqual(4);
    expect(width).toBeGreaterThanOrEqual(0);
  }
  expect(marksAlong([], 5, 100, 20)).toEqual([]);
});
