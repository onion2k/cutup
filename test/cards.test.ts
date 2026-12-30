/** What a card says, and what is changed in it. */
import { describe, expect, it } from 'vitest';
import { cardOf, CARDS, filesOfCards, nameOfTitle, saidBy, type Title } from '../src/core/cards';
import {
  add,
  addCard,
  addLayer,
  addMedia,
  findItem,
  idOf,
  removeMedia,
  setPack,
  setTitle,
  trimEnd,
} from '../src/core/edits';
import { USUAL_PACK } from '../src/core/pack';
import { newProject, type Project } from '../src/core/project';
import { files, line, PICTURES, SOUNDS } from './scene';

const whatOf = (project: Project, id: string) => findItem(project, id)!.item.what;
const font = { kind: 'font', name: 'one.ttf', lasts: 0, width: 0, height: 0, heard: false } as const;
const lineOf = (style: keyof typeof CARDS, name: string, nth = 0) => cardOf({ style }, undefined).lines.filter((one) => one.name === name)[nth]!; // prettier-ignore

describe('a card that is put in', () => {
  const { project, long, short } = files();
  const two = [long, short].reduce((so, media) => add(so, PICTURES, { media }), project);

  it('goes before all else as a title and after it as credits', () => {
    const titled = addCard(two, 'title', 200, PICTURES);
    expect(line(titled)).toBe('0-120 120-420 390-450');
    expect(whatOf(titled, idOf(titled))).toEqual({ kind: 'title', text: 'Your title', style: 'title' });
    // However short the first is, and with what room there is before it.
    const brief = trimEnd(add(project, PICTURES, { media: long }, 50), 'n7', 60);
    expect(line(brief)).toBe('50-60');
    expect(line(addCard(brief, 'title', 0))).toBe('0-120 120-130');
    const over = addCard(two, 'credits', 200, PICTURES);
    expect(findItem(over, idOf(over))!.i).toBe(2);
  });

  it('goes over the rest at the line as a name strip, on a layer in front', () => {
    const named = addCard(two, 'strip', 40);
    const { layer, item } = findItem(named, idOf(named))!;
    expect([named.layers.indexOf(layer), named.layers.length, item.at]).toEqual([2, 3, 40]);
    // The next goes on the same layer.
    expect(addCard(named, 'strip', 400).layers).toHaveLength(3);
  });
});

describe('what a card says', () => {
  const pack = { ...USUAL_PACK, always: { name: 'Ada\n King', music: 'None' } };
  const title: Title = { kind: 'title', text: 'Two\ndays', style: 'credits', words: { music: 'Waltz' } };

  it('is its own words first, and then those of every card', () => {
    expect(saidBy(lineOf('credits', 'text'), title, pack)).toBe('Two\ndays');
    expect(saidBy(lineOf('credits', 'name', 1), title, pack)).toBe('Ada King');
    expect(saidBy(lineOf('credits', 'music', 1), title, pack)).toBe('Waltz');
    expect(saidBy(lineOf('credits', 'music'), title, pack)).toBe('MUSIC');
  });
  it('is nothing at all where nobody said anything, its label with it', () => {
    expect(saidBy(lineOf('credits', 'name'), title, USUAL_PACK)).toBe('');
    expect(saidBy(lineOf('credits', 'link'), title, pack)).toBe('');
  });
  it('is known by its words, or by its kind', () => {
    expect(nameOfTitle(title, undefined)).toBe('Two days');
    expect(nameOfTitle({ ...title, text: ' \n' }, undefined)).toBe('Credits');
    expect(cardOf({ style: 'constructor' }, undefined)).toBe(CARDS.title);
  });
});

describe('what is changed of a card', () => {
  const { project, image, long } = files();
  const made = addCard(addMedia(project, font), 'title', 0);
  const id = idOf(made);
  const face = made.media.at(-1)!.id;

  it('leaves what is not said, and takes away what is empty', () => {
    const one = setTitle(made, id, { words: { topic: 'Work', odd: 'x' }, picture: image });
    expect(whatOf(one, id)).toEqual({ kind: 'title', text: 'Your title', style: 'title', words: { topic: 'Work', odd: 'x' }, picture: image }); // prettier-ignore
    const two = setTitle(one, id, { text: 'Two', words: { odd: '' } });
    expect(whatOf(two, id)).toMatchObject({ text: 'Two', words: { topic: 'Work' }, picture: image });
    expect(whatOf(setTitle(two, id, { words: { topic: '' }, picture: '' }), id)).toEqual({ kind: 'title', text: 'Two', style: 'title' }); // prettier-ignore
  });
  it('is nothing where it is no picture or no font', () => {
    for (const picture of [long, face, 'n99']) expect(setTitle(made, id, { picture })).toBe(made);
    expect(setPack(made, { fonts: { heading: image } })).toBe(made);
    expect(setPack(made, { colours: { ink: 'red' } })).toBe(made);
  });
  it('is of all of them, by the pack', () => {
    const next = setPack(setPack(made, { always: { name: 'Ada' } }), { fonts: { heading: face } });
    expect(next.pack).toEqual({ ...USUAL_PACK, fonts: { heading: face }, always: { name: 'Ada' } });
    expect(filesOfCards(setTitle(next, id, { picture: image }))).toEqual([face, image]);
    // Nothing is to be read for a project without cards.
    expect(filesOfCards(setPack(addMedia(newProject(), font), { fonts: { heading: 'n3' } }))).toEqual([]);
  });
  it('goes on without a file that is taken away', () => {
    const next = setPack(setTitle(made, id, { picture: image }), { fonts: { heading: face, body: face } });
    const without = removeMedia(removeMedia(next, face), image);
    expect(without.pack!.fonts).toEqual({});
    expect(whatOf(without, id)).toEqual({ kind: 'title', text: 'Your title', style: 'title' });
  });
  it('has a font on no layer', () => {
    for (const layer of [PICTURES, SOUNDS]) expect(add(made, layer, { media: face })).toBe(made);
    expect(addLayer(made, 'picture')).not.toBe(made);
  });
});
