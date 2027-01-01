/** How words come on, with each figure worked out by hand. */
import { expect, it } from 'vitest';
import {
  arrivingAt,
  canLeave,
  pieceAt,
  piecesOf,
  poseOf,
  turnOf,
  wayOf,
  WAYS,
  type Arriving,
} from '../src/core/appearing';
import { seenAt } from '../src/core/at';
import { putCaptions } from '../src/core/captions';
import {
  add,
  addCard,
  appearAlike,
  idOf,
  setAppears,
  setLeaves,
  setCaptionsAppear,
  setTitle,
  split,
  trimEnd,
} from '../src/core/edits';
import { newPack, setStart } from '../src/core/packing';
import { newProject, type Item, type Project } from '../src/core/project';
import { readProject, writeProject } from '../src/core/reading';
import { stillsIn } from '../src/core/stills';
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
  const rest = { along: 0, down: 0, size: 1, opacity: 1, far: 0, turn: 0, shown: 1, wide: 1, tall: 1, blur: 0 };
  for (const [id, way] of Object.entries(WAYS)) {
    expect(poseOf(id, 1), id).toEqual(rest);
    if (!('sudden' in way) && !('throughout' in way)) expect(poseOf(id, 0.02), id).not.toEqual(rest);
    // It comes to rest and does not jump there.
    const near = poseOf(id, 0.999);
    for (const key of ['along', 'down', 'size', 'opacity', 'far', 'turn', 'shown', 'wide', 'tall', 'blur'] as const) expect(near[key], `${id} ${key}`).toBeCloseTo(rest[key], 1); // prettier-ignore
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

const leaves = (project: Project, at = 0) => {
  const { what } = project.layers[1]!.items[at]!;
  return what.kind === 'title' ? what.leaves : undefined;
};

it('has words leave as their card ends, the first of them first, and on the way that they were going', () => {
  const plain = titled();
  const id = idOf(plain);
  const project = setLeaves(setAppears(plain, id, { id: 'rise' }), id, { id: 'drop' });
  // They leave as they came, by the word. Of 120 frames the last 20 are for leaving.
  expect(leaves(project)).toEqual({ id: 'drop', by: 'word', lasts: 20 });
  expect([29, 30, 99].map((frame) => arriving(project, frame)?.id)).toEqual(['rise', undefined, undefined]);
  expect(arriving(project, 100)).toEqual({ id: 'drop', by: 'word', lasts: 20, into: 19, leaves: true });
  expect(arriving(project, 119)).toMatchObject({ into: 0 });
  // Half way, with three words, the first is the farthest gone, and all go down and not back up.
  const [a, b, c] = [0, 1, 2].map((i) => pieceAt(arriving(project, 110)!, i, 3));
  expect(a!.pose.down).toBeGreaterThan(b!.pose.down);
  expect(b!.pose.down).toBeGreaterThan(c!.pose.down);
  expect(c!.pose.down).toBeGreaterThanOrEqual(0);
  // What was typed goes from its end.
  const typed = arriving(setLeaves(project, id, { id: 'type' }), 110)!;
  expect([0, 1, 2].map((i) => !!pieceAt(typed, i, 3))).toEqual([true, true, false]);
  // All that goes on throughout has no end to leave by.
  expect(arriving(setAppears(project, id, { id: 'wave' }), 115)).toMatchObject({ id: 'wave', into: 115 });
  // Not by what nothing can leave by, nor by less than a way.
  for (const way of ['bounce', 'count', 'roll', 'wave', 'unheard']) expect(setLeaves(project, id, { id: way })).toBe(project); // prettier-ignore
  expect(setLeaves(plain, id, { by: 'word' })).toBe(plain);
  expect(setLeaves(project, id, 'none')).toEqual(setAppears(plain, id, { id: 'rise' }));
  expect(leaves(setTitle(project, id, { text: 'Other' }))).toEqual(leaves(project));
  // Whichever of the two was said first, it is written the same.
  const other = setAppears(setLeaves(plain, id, { id: 'drop' }), id, { id: 'rise' });
  expect(writeProject(setTitle(other, id, {}))).toBe(writeProject(other));
});

it('is read as leaving only where it can, and stands still until it does', () => {
  const plain = titled();
  const id = idOf(plain);
  const read = (way: string) => {
    const given = JSON.parse(writeProject(setLeaves(plain, id, { id: 'fade' })).replace('"fade"', `"${way}"`)) as unknown; // prettier-ignore
    const its = readProject(given);
    return 'project' in its ? leaves(its.project)?.id : 'refused';
  };
  // A way of a newer version is kept, and one that is known and leaves nothing is not.
  expect(['fade', 'unheard', 'bounce', 'roll'].map(read)).toEqual(['fade', 'unheard', undefined, undefined]);
  const still = (project: Project) => stillsIn(project).map(({ from, to }) => [from, to]);
  expect(still(plain)).toEqual([[0, 120]]);
  expect(still(setLeaves(setAppears(plain, id, { id: 'fade' }), id, { id: 'fade' }))).toEqual([[30, 100]]);
});

it('goes on leaving through a cut, and is gone before the card becomes what is next', () => {
  const plain = titled();
  const project = setLeaves(plain, idOf(plain), { id: 'fade' });
  const cut = split(project, idOf(plain), 110);
  expect([leaves(cut)?.gone, leaves(cut, 1)?.gone]).toEqual([10, undefined]);
  for (let frame = 95; frame < 120; frame++) expect(arriving(cut, frame)).toEqual(arriving(project, frame));
  expect(leaves(split(project, idOf(plain), 60))).toBeUndefined();

  const { project: bare, long: video } = files();
  const one = add(bare, 'n2', { text: 'First', style: 'title' });
  const next = setLeaves(add(one, 'n2', { media: video }), idOf(one), { id: 'fade' });
  const at = next.layers[1]!.items[1]!.at;
  expect(at).toBeLessThan(120);
  expect(arriving(next, at - 1)).toMatchObject({ into: 0 });
  const seen = seenAt(next, at + 3).at(-1)!;
  const out = ('from' in seen ? seen.from : seen.one).arriving!;
  expect(out).toMatchObject({ into: -1, leaves: true });
  // Cut in two, it goes on as it did, for all that it was becoming something else.
  const parted = split(next, idOf(one), at - 8);
  for (let frame = at - 30; frame < at + 5; frame++) {
    const of = (project: Project) => seenAt(project, frame).map((one) => ('one' in one ? one.one : one.from).arriving);
    expect(of(parted), String(frame)).toEqual(of(next));
  }
  expect(pieceAt(out, 0, 1)).toBeUndefined();
});

it('counts numbers up as they are written in the end, and has letters found out one by one', () => {
  const says = (id: string, text: string, t: number) => wayOf(id)!.says!(text, t, 0);
  // Half way it has slowed to 7/8 of the whole.
  expect(says('count', '1,200', 0.5)).toBe('1,050');
  expect(says('count', '$8.00', 0.5)).toBe('$7.00');
  expect(says('count', '0.8%', 0.5)).toBe('0.7%');
  expect(says('count', '1,200', 0)).toBe('0');
  expect(says('count', '8.00', 0)).toBe('0.00');
  expect(says('count', 'none', 0.5)).toBe('none');
  expect(says('count', '1234567890123456', 0.5)).toBe('1234567890123456');
  for (const text of ['1,200', '2027.', '16:9', '1.234.567', '3,5']) expect(says('count', text, 1)).toBe(text);
  const half = says('scramble', 'Words!', 0.5);
  expect([half.length, half.slice(0, 3), half.at(-1)]).toEqual([6, 'Wor', '!']);
  expect(says('scramble', 'Words!', 0.5)).toBe(half);
  expect(says('scramble', 'مرحبا', 0)).toBe('مرحبا');
});

it('has what loops go on past the end of its card, a piece after another, and nothing else', () => {
  const plain = titled();
  const project = setAppears(plain, idOf(plain), { id: 'wave' });
  const cut = split(project, idOf(plain), 50);
  for (const frame of [0, 49, 50, 119]) expect(arriving(cut, frame)?.into).toBe(frame);
  const down = (into: number, i: number) => pieceAt(coming(into, { id: 'wave' }), i, 3)!.pose.down;
  // Once round in 48 frames, each 4 after the last.
  expect(down(12, 0)).toBeCloseTo(0.13);
  expect(down(36, 0)).toBeCloseTo(-0.13);
  expect(down(16, 1)).toBeCloseTo(0.13);
  expect(Object.keys(WAYS).filter((id) => canLeave(id) && wayOf(id)?.throughout)).toEqual([]);
});

it('has a card of a pack come as the pack says', () => {
  const pack = setStart(newPack('p1', 'Mine'), 'title', { text: 'Hi', appears: { id: 'pop' }, leaves: { id: 'wipe' } });
  expect(pack.cards!.title).toMatchObject({ appears: { id: 'pop', by: 'word', lasts: 30 }, leaves: { id: 'wipe', by: 'word', lasts: 20 } }); // prettier-ignore
  const { what } = first(addCard({ ...newProject(), pack }, 'title', 0));
  expect(what).toMatchObject({ appears: { id: 'pop' }, leaves: { id: 'wipe' } });
  expect(setStart(pack, 'title', { leaves: { id: 'bounce' } })).toBe(pack);
  expect(setStart(pack, 'title', { appears: 'none', leaves: 'none' }).cards!.title).toEqual({ text: 'Hi' });
});
