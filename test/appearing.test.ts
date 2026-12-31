/** How words come on, with each figure worked out by hand. */
import { expect, it } from 'vitest';
import { arrivingAt, piecesOf, poseOf, turnOf, WAYS, type Arriving } from '../src/core/appearing';
import { seenAt } from '../src/core/at';
import { putCaptions } from '../src/core/captions';
import {
  add,
  addCard,
  appearAlike,
  idOf,
  setAppears,
  setCaptionsAppear,
  setTitle,
  split,
  trimEnd,
} from '../src/core/edits';
import { newProject, type Item, type Project } from '../src/core/project';
import { readProject, writeProject } from '../src/core/reading';
import { files } from './scene';

const coming = (into: number, more: Partial<Arriving> = {}): Arriving => ({ id: 'fade', by: 'word', lasts: 30, into, ...more }); // prettier-ignore
/** A title of 120 frames by itself. */
const titled = () => add(newProject(), 'n2', { text: 'Two whole days', style: 'title' });
const first = (project: Project): Item => project.layers[1]!.items[0]!;
const appears = (project: Project, at = 0) => {
  const { what } = project.layers[1]!.items[at]!;
  return what.kind === 'title' ? what.appears : undefined;
};
const arriving = (project: Project, frame: number) => {
  const seen = seenAt(project, frame).at(-1)!;
  return ('one' in seen ? seen.one : seen.to).arriving;
};

it('has one piece take all of the time, and several come one after another', () => {
  expect([0, 14, 29, 30].map((into) => turnOf(coming(into), 0, 1))).toEqual([0.5 / 30, 14.5 / 30, 29.5 / 30, 1]);
  // Of three each takes 1 / 1.7 of 30, which is 17.65, and begins 6.18 after the last.
  const at = (into: number) => [0, 1, 2].map((i) => turnOf(coming(into), i, 3));
  expect(at(0)[0]).toBeCloseTo(0.5 / 17.647, 4);
  expect(at(0).slice(1)).toEqual([undefined, undefined]);
  expect(at(6)[1]).toBeCloseTo((6.5 - 6.176) / 17.647, 3);
  expect(at(12)[2]).toBeCloseTo((12.5 - 12.353) / 17.647, 3);
  expect(at(29)[2]).toBeCloseTo((29.5 - 12.353) / 17.647, 3);
  // Of very many none is quicker than about a third of it, and the last is there in time.
  expect(turnOf(coming(29), 499, 500)).toBeCloseTo(1 - 0.5 / 10.5, 5);
});

it('has a typewriter write each at once, in even steps from the first frame', () => {
  const said = (into: number) => [0, 1, 2, 3].map((i) => turnOf(coming(into, { id: 'type', lasts: 8 }), i, 4));
  expect(said(0)).toEqual([1, undefined, undefined, undefined]);
  expect(said(3)).toEqual([1, 1, undefined, undefined]);
  expect(said(6)).toEqual([1, 1, 1, 1]);
});

it('has every way end at rest, and begin otherwise but for one that is sudden', () => {
  const rest = { along: 0, down: 0, size: 1, opacity: 1, far: 0, turn: 0, shown: 1 };
  for (const [id, way] of Object.entries(WAYS)) {
    expect(poseOf(id, 1), id).toEqual(rest);
    if (!('sudden' in way) && !('throughout' in way)) expect(poseOf(id, 0.02), id).not.toEqual(rest);
    // It comes to rest and does not jump there.
    const near = poseOf(id, 0.999);
    for (const key of ['along', 'down', 'size', 'opacity', 'far', 'turn', 'shown'] as const) expect(near[key], `${id} ${key}`).toBeCloseTo(rest[key], 1); // prettier-ignore
  }
  expect(poseOf('unheard', 0.5)).toEqual(rest);
  expect(poseOf('drop', 0.1).down).toBeLessThan(-0.4);
  expect(poseOf('rise', 0.1).down).toBeGreaterThan(0.4);
  expect(poseOf('slide', 0.1).along).toBeLessThan(-0.4);
  expect(poseOf('slideright', 0.1).along).toBeGreaterThan(0.4);
  // All but as far off as the frame is wide, to either side.
  expect([poseOf('flyleft', 0.02).far, poseOf('flyright', 0.02).far].map((far) => Math.round(far * 100))).toEqual([
    -94, 94,
  ]);
  expect(poseOf('zoom', 0.1).size).toBeGreaterThan(1.9);
  expect(poseOf('wipe', 0.25).shown).toBe(0.25);
});

it('has the words of a card come from its first frame, and be as ever once they are there', () => {
  const plain = titled();
  const id = idOf(plain);
  const project = setAppears(plain, id, { id: 'drop' });
  expect(appears(project)).toEqual({ id: 'drop', by: 'word', lasts: 30 });
  expect(arriving(project, 0)).toEqual({ id: 'drop', by: 'word', lasts: 30, into: 0 });
  expect(arriving(project, 29)).toMatchObject({ into: 29 });
  expect(arriving(project, 30)).toBeUndefined();
  expect(setAppears(project, id, 'none')).toEqual(plain);
  expect(setAppears(plain, id, 'none')).toBe(plain);
  expect(setAppears(plain, id, { by: 'word' })).toBe(plain);
  // Of a short card no more than half.
  expect(appears(setAppears(trimEnd(plain, id, 40), id, { id: 'drop' }))?.lasts).toBe(20);
  expect(appears(setAppears(project, id, { lasts: 9999 }))?.lasts).toBe(150);
  expect(appears(setTitle(project, id, { text: 'Other' }))).toEqual(appears(project));
  // All at once cannot be typed.
  expect(appears(setAppears(setAppears(project, id, { by: 'all' }), id, { id: 'type' }))?.by).toBe('letter');
});

it('waits for the transition into the card', () => {
  const { project, long: video } = files();
  const one = add(project, 'n2', { media: video });
  const card = add(one, 'n2', { text: 'Later', style: 'title' });
  const { at } = card.layers[1]!.items[1]!;
  const over = 300 - at;
  expect(over).toBeGreaterThan(0);
  const next = setAppears(card, idOf(card), { id: 'fade' });
  expect(arriving(next, at)).toMatchObject({ into: 0 });
  expect(arriving(next, 300 - 1)).toMatchObject({ into: 0 });
  expect(arriving(next, 301)).toMatchObject({ into: 1 });
});

it('goes on through a cut, and does not come twice', () => {
  const plain = titled();
  const project = setAppears(plain, idOf(plain), { id: 'fade' });
  const cut = split(project, idOf(plain), 10);
  expect([appears(cut)?.gone, appears(cut, 1)?.gone]).toEqual([undefined, 10]);
  expect(appears(split(cut, idOf(cut), 15), 2)?.gone).toBe(15);
  for (let frame = 0; frame < 40; frame++) expect(arriving(cut, frame)).toEqual(arriving(project, frame));
  expect(appears(split(project, idOf(plain), 60), 1)).toBeUndefined();
  // Told anew, it begins from its start.
  expect(appears(setAppears(cut, idOf(cut), { by: 'letter' }), 1)).toEqual({ id: 'fade', by: 'letter', lasts: 30 });
});

it('gives every card the way of one', () => {
  let project = addCard(addCard(newProject(), 'title', 0), 'credits', 0);
  const id = first(project).id;
  expect(appearAlike(project, id)).toBe(project);
  project = appearAlike(setAppears(project, id, { id: 'pop', by: 'letter', lasts: 21 }), id);
  expect(appears(project, 1)).toEqual({ id: 'pop', by: 'letter', lasts: 21 });
  expect(appears(appearAlike(setAppears(project, id, 'none'), id), 1)).toBeUndefined();
});

it('has captions come in no more than half of their time, by their place in the file', () => {
  const { project, long: video } = files();
  const said = putCaptions(add(project, 'n2', { media: video }), video, [
    { says: 'Brief', from: 1000, to: 2000 },
    { says: 'And long', from: 2000, to: 9000 },
  ]);
  const next = setCaptionsAppear(said, { id: 'rise' });
  expect(arriving(said, 10)).toBeUndefined();
  expect(arriving(next, 10)).toEqual({ id: 'rise', by: 'word', lasts: 5, into: 0 });
  expect(arriving(next, 15)).toBeUndefined();
  expect(arriving(next, 20)).toEqual({ id: 'rise', by: 'word', lasts: 12, into: 0 });
  expect(arriving(next, 32)).toBeUndefined();
  expect(setCaptionsAppear(next, 'none')).toEqual(said);
});

it('is read as it was written, and what is wrong in it is as if it were not said', () => {
  const plain = titled();
  const project = setCaptionsAppear(setAppears(plain, idOf(plain), { id: 'reveal' }), { id: 'type' });
  expect(readProject(JSON.parse(writeProject(project)))).toEqual({ project, problems: [] });
  const read = (appears: unknown) => {
    const its = readProject({ ...plain, appears });
    return 'project' in its ? its.project.appears : 'refused';
  };
  // A way that is not known here is kept, and does nothing.
  expect(read({ id: 'later', by: 'word', lasts: 9 })).toEqual({ id: 'later', by: 'word', lasts: 9 });
  expect(arrivingAt({ id: 'later', by: 'word', lasts: 9 }, 0)).toBeUndefined();
  for (const wrong of [
    7,
    null,
    {},
    { id: 'fade' },
    { id: 'fade', by: 'line', lasts: 9 },
    { id: 'fade', by: 'word', lasts: 1e9 },
    { id: '__proto__', by: 'word', lasts: 9 },
    { id: 'fade', by: 'word', lasts: 9.5 },
  ])
    // prettier-ignore
    expect(read(wrong), JSON.stringify(wrong)).toBeUndefined();
  expect(read({ id: 'type', by: 'all', lasts: 9, gone: 9 })).toEqual({ id: 'type', by: 'letter', lasts: 9 });
});

it('takes a line apart as it is seen, and leaves what is joined together', () => {
  const said = (line: string, by: 'letter' | 'word' | 'all') => piecesOf(line, by).map(({ text }) => text);
  expect(piecesOf('Two days', 'word')).toEqual([{ text: 'Two', before: '' }, { text: 'days', before: 'Two ' }]); // prettier-ignore
  expect(piecesOf('a bc', 'letter')).toEqual([{ text: 'a', before: '' }, { text: 'b', before: 'a ' }, { text: 'c', before: 'a b' }]); // prettier-ignore
  expect(said('Two days', 'all')).toEqual(['Two days']);
  expect(said('e\u0301\u{1F468}\u200D\u{1F469}\u200D\u{1F467}!', 'letter')).toEqual(['e\u0301', '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}', '!']); // prettier-ignore
  expect(said('שלום עולם', 'letter')).toEqual(['שלום', 'עולם']);
  expect(said('שלום Ada', 'word')).toEqual(['שלום Ada']);
  expect(said('नमस्ते दुनिया', 'letter')).toEqual(['नमस्ते', 'दुनिया']);
  expect(said('', 'letter')).toEqual([]);
});
