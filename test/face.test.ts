/** Which moment a project is known by, each worked out by hand. */
import { expect, it } from 'vitest';
import { layersAt } from '../src/core/at';
import { add, addCard, addLayer, findItem, idOf, remove, setTitle } from '../src/core/edits';
import { CARDS } from '../src/core/cards';
import { without } from '../src/core/packing';
import { USUAL_PACK } from '../src/core/pack';
import { faceOf, lookOf } from '../src/core/face';
import { newProject, type Item, type Project } from '../src/core/project';
import { files, PICTURES, SOUNDS } from './scene';

const { project: empty, long, image, song } = files();
let ids = 100;
const item = (at: number, lasts: number, what: Item['what'], opacity = 1): Item => ({
  ...{ id: `n${++ids}`, at, lasts, what, opacity, volume: 1, effects: [] },
  place: { x: 0.5, y: 0.5, size: 1, turn: 0 },
});
const card = (style: string): Item['what'] => ({ kind: 'title', text: 'Words', style });
const film: Item['what'] = { kind: 'video', media: long, from: 0, speed: 100 };
/** Each list a layer, from the back to the front. */
const of = (...layers: Item[][]): Project => ({
  ...empty,
  made: 999,
  layers: layers.map((items, i) => ({ id: `n${900 + i}`, kind: 'picture', items })),
});
const becoming = (one: Item): Item => ({ ...one, transition: { id: 'Fade', settings: {} } });
const frameOf = (project: Project) => faceOf(project)?.frame;

it('is that of the first shot, once the card before it has gone', () => {
  expect(frameOf(of([item(0, 60, film)]))).toBe(0);
  expect(frameOf(of([item(0, 90, card('title')), item(90, 60, film)]))).toBe(90);
  // It comes in over 15 frames, and is whole at the 90th.
  expect(frameOf(of([item(0, 90, card('title')), becoming(item(75, 60, film))]))).toBe(90);
  // It begins after nothing at all.
  expect(frameOf(of([item(40, 60, film)]))).toBe(40);
});
it('is of a shot that a card has lain over, once that is gone, but for one that hides nothing', () => {
  expect(frameOf(of([item(0, 200, film)], [item(0, 70, card('title'))]))).toBe(70);
  expect(frameOf(of([item(0, 200, film)], [item(0, 70, card('strip'))]))).toBe(0);
  // By what the pack makes of the card, whatever that of its name usually is.
  const pack = { ...USUAL_PACK, cards: { title: { text: '', look: without(CARDS.title, 'ground') } } };
  expect(frameOf({ ...of([item(0, 200, film)], [item(0, 70, card('title'))]), pack })).toBe(0);
  // It is never uncovered, and better so than the card before it.
  expect(frameOf(of([item(30, 50, film)], [item(0, 80, card('credits'))]))).toBe(30);
  // One that cannot be seen is no better than a card.
  expect(frameOf(of([item(0, 50, film, 0), item(50, 50, { kind: 'image', media: image })]))).toBe(50);
  // Nor is one that is still on its way out of it, for 15 frames.
  expect(frameOf(of([item(0, 50, film, 0), becoming(item(35, 50, { kind: 'image', media: image }))]))).toBe(50);
});
it('is of a card where there is no more, and of nothing where there is nothing to see', () => {
  expect(frameOf(of([item(12, 60, card('title')), item(72, 60, card('credits'))]))).toBe(12);
  expect([faceOf(newProject()), faceOf(add(empty, SOUNDS, { media: song }))]).toEqual([undefined, undefined]);
});
it('has only what is in sight, and is the same until that is changed', () => {
  const start = add(add(empty, PICTURES, { media: image }), PICTURES, { media: long });
  const face = faceOf(start)!;
  expect(face.project.layers.map(({ items }) => items.length)).toEqual([0, 1]);
  expect(layersAt(face.project, face.frame)).toEqual(layersAt(start, face.frame));
  const look = (project: Project) => lookOf(faceOf(project)!);
  // What comes after it is nothing to it, nor how the cards look where none is there.
  const [, second] = findItem(start, idOf(start))!.layer.items;
  expect(look(remove(start, [second!.id]))).toBe(look(start));
  const red = { colours: { paper: '#ff0000', ink: '#0a0a0a', accent: '#002fa7', second: '#ffe500', subject: '#ffb0a3' }, fonts: {}, always: {} }; // prettier-ignore
  expect(look({ ...start, pack: red })).toBe(look(start));
  expect(look({ ...start, frame: 'tall' })).not.toBe(look(start));
  const titled = addCard(addLayer(newProject(), 'picture'), 'title', 0);
  expect(look({ ...titled, pack: red })).not.toBe(look(titled));
  expect(look(setTitle(titled, idOf(titled), { text: 'Other' }))).not.toBe(look(titled));
});
