/** What is changed in a pack, and that nothing is ever made of one that could not be opened again. */
import { describe, expect, it } from 'vitest';
import { cardOf, CARDS, cardsIn, startOf, type Boxes, type Card } from '../src/core/cards';
import { MORE } from '../src/core/figures';
import { addCard as putCard, findItem, idOf, removeMedia } from '../src/core/edits';
import { wear } from '../src/core/dress';
import { did, historyOf, undone } from '../src/core/history';
import { lookFrom } from '../src/core/look';
import { nextId, USUAL_PACK, type Packed } from '../src/core/pack';
import * as packing from '../src/core/packing';
import type { Media } from '../src/core/project';
import { readPack, readProject, writePack, writeProject } from '../src/core/reading';
import { files, line } from './scene';

const media = (kind: Media['kind'], name: string): Omit<Media, 'id'> => ({ kind, name, lasts: 0, width: 9, height: 9, heard: false }); // prettier-ignore
const plain = packing.newPack('mine', 'Mine');
const pack = [media('font', 'a.ttf'), media('image', 'b.png')].reduce(packing.addFile, plain);
const box = (x: number, y: number, w: number, h: number): Boxes => ({ wide: [x, y, w, h], square: [x, y, w, h], portrait: [x, y, w, h], tall: [x, y, w, h] }); // prettier-ignore
const OWN: Card = {
  name: 'Chapter',
  ground: 'ink',
  marks: [{ colour: 'accent', edge: 'paper', at: box(0, 0, 100, 50) }],
  lines: [
    { name: 'text', font: 'heading', most: 90, least: 40, colour: 'paper', at: box(100, 300, 800, 200) },
    { name: 'number', says: 'Part', font: 'label', most: 40, least: 20, colour: 'second', block: 'accent', at: box(100, 200, 300, 60) }, // prettier-ignore
  ],
  picture: box(700, 500, 200, 200),
  asks: { number: 'Which part' },
};
const own: Packed = { ...pack, cards: { ...pack.cards, chapter: { text: 'One', picture: 'n1002', look: OWN } } };
const reads = (one: Packed) => expect(readPack(JSON.parse(writePack(one)))).toEqual({ pack: one, problems: [] });

describe('a pack made from nothing', () => {
  it('has the cards there are, a fade and no more, and can be opened', () => {
    expect(Object.keys(plain.cards!)).toEqual(['title', 'credits', 'strip', 'captions', 'list', 'ticker']);
    expect([plain.transitions!.map(({ id }) => id), plain.effects, plain.media]).toEqual([['Fade'], [], []]);
    expect(cardOf({ style: 'title' }, plain)).toBe(CARDS.title);
    reads(plain);
  });
});

describe('a card with a look of its own', () => {
  it('is what a title of that name looks like, and any other is as it was', () => {
    expect(cardOf({ style: 'chapter' }, own)).toBe(OWN);
    expect(cardOf({ style: 'credits' }, own)).toBe(CARDS.credits);
    expect(cardOf({ style: 'chapter' }, plain)).toBe(CARDS.title);
    expect(cardOf({ style: 'constructor' }, own)).toBe(CARDS.title);
    expect(startOf('chapter', own)).toEqual({ text: 'One', picture: 'n1002' });
    reads(own);
  });
  it('goes with the pack onto a project, over the video at the line, and stays as a file goes', () => {
    const { project } = files();
    const worn = wear(project, own, { n1002: 'n20' });
    expect(worn.pack!.cards!.chapter).toEqual({ text: 'One', picture: 'n20', look: OWN });
    expect(cardsIn(worn)).toEqual(['title', 'credits', 'strip', 'list', 'ticker', ...Object.keys(MORE), 'chapter']);
    expect(cardsIn(project)).toEqual(['title', 'credits', 'strip', 'list', 'ticker', ...Object.keys(MORE)]);
    const put = putCard(worn, 'chapter', 50);
    const { layer, item } = findItem(put, idOf(put))!;
    expect(item.what).toEqual({ kind: 'title', style: 'chapter', text: 'One', picture: 'n20' });
    expect([put.layers.indexOf(layer), item.at]).toEqual([2, 50]);
    expect(putCard(worn, 'no name', 0)).toBe(worn);
    expect(line(worn)).toBe(line(project));
    expect(removeMedia(put, 'n20').pack!.cards!.chapter).toEqual({ text: 'One', look: OWN });
    expect(readProject(JSON.parse(writeProject(put)))).toEqual({ project: put, problems: [] });
  });
});

describe('a look as anyone could have written it', () => {
  const read = (value: unknown) => {
    const problems: string[] = [];
    return { card: lookFrom(value, 'chapter', problems), problems };
  };
  it('is brought within its frame, and within how large words can be', () => {
    const far = { ...OWN.lines[0]!, most: 900, least: 1000, at: { ...box(0, 0, 9, 9), wide: [-5, 1079, 5000, 1] } };
    const { card, problems } = read({ ...OWN, lines: [far] });
    expect(problems).toEqual([]);
    expect(card!.lines[0]).toMatchObject({ most: 400, least: 400 });
    expect(card!.lines[0]!.at.wide).toEqual([0, 1078, 1920, 2]);
    expect(read({ ...OWN, lines: [{ ...far, most: 50, least: 90 }] }).card!.lines[0]).toMatchObject({ most: 50, least: 50 }); // prettier-ignore
    expect(read({ ...OWN, picture: { ...box(0, 0, 9, 9), tall: [1000, 1900, 500, 500] } }).card!.picture!.tall).toEqual([1000, 1900, 80, 20]); // prettier-ignore
    expect(read({ ...OWN, lines: [{ ...far, most: 1, least: undefined }] }).card!.lines[0]).toMatchObject({ most: 12, least: 12 }); // prettier-ignore
  });
  it('is read without what is no good, which is named', () => {
    const [mark, words] = [OWN.marks[0]!, OWN.lines[0]!];
    const { card, problems } = read({
      ...{ name: 4, ground: 'red', picture: { wide: [0, 0, 1, 1] }, asks: { number: 'Nobody asks', text: 'x' } },
      marks: [mark, { ...mark, colour: '#ffffff' }, { ...mark, edge: 'red' }, null],
      lines: [words, { ...words, font: 'Arial' }, { ...words, name: '__proto__' }, { ...words, most: '9' }, { ...words, at: { ...words.at, tall: [0, 0, NaN, 9] } }, { ...words, name: 'more', says: ' ' }, { ...words, block: 1 }], // prettier-ignore
    });
    expect(card).toEqual({ name: 'chapter', marks: [mark], lines: [words, { ...words, name: 'more' }], asks: { more: 'More' } }); // prettier-ignore
    expect(problems).toEqual([
      ...[2, 3, 4].map((n) => `Mark ${n} of the card chapter could not be read.`),
      ...[2, 3, 4, 5, 7].map((n) => `Line ${n} of the card chapter could not be read.`),
      'The ground of the card chapter could not be read.',
      'The picture of the card chapter could not be read.',
    ]);
  });
  it('has twelve of each at most, and is none where it has no lines at all', () => {
    const many = read({ ...OWN, marks: Array.from({ length: 13 }, () => OWN.marks[0]) });
    expect([many.card!.marks.length, many.problems]).toEqual([12, ['Mark 13 of the card chapter could not be read.']]);
    for (const odd of [4, null, [], {}, { ...OWN, lines: 'all' }, { ...OWN, marks: {} }])
      expect(read(odd)).toEqual({ card: undefined, problems: ['What the card chapter looks like could not be read.'] });
  });
  it('is as the one of its name here where it is none, and that is named', () => {
    const odd = { ...own, version: 1, cards: { title: { text: 'x', look: 4 } } };
    expect(readPack(odd)).toMatchObject({ pack: { cards: { title: { text: 'x' } } }, problems: ['What the card title looks like could not be read.'] }); // prettier-ignore
    const { project } = files();
    const from = { id: 'mine', name: '', made: 1, files: {} };
    expect(readProject({ ...project, pack: { ...USUAL_PACK, from, cards: odd.cards } })).toMatchObject({ problems: ['What the card title looks like could not be read.'] }); // prettier-ignore
  });
  it('is there for twenty cards, and no more', () => {
    const cards = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`c${i}`, { text: '', look: OWN }]));
    const got = readPack({ ...own, version: 1, cards });
    expect('pack' in got && Object.keys(got.pack.cards!)).toHaveLength(20);
    expect('pack' in got && got.problems).toEqual(['The card c20 is one too many.', 'The card c21 is one too many.', 'The card c22 is one too many.', 'The card c23 is one too many.', 'The card c24 is one too many.']); // prettier-ignore
  });
});

describe('what is changed of a pack', () => {
  it('is its name, colours, fonts and words, and nothing where it cannot be', () => {
    expect(packing.setName(pack, 'Other').from).toEqual({ id: 'mine', name: 'Other', made: 1, files: {} });
    expect(packing.setColour(pack, 'ink', '#123456').colours.ink).toBe('#123456');
    expect(packing.setColour(pack, 'ink', 'red')).toBe(pack);
    const faced = packing.setFont(pack, 'body', 'n1001');
    expect(faced.fonts).toEqual({ body: 'n1001' });
    expect(packing.setFont(faced, 'body', '').fonts).toEqual({});
    for (const odd of ['n1002', 'n9']) expect(packing.setFont(pack, 'body', odd)).toBe(pack);
    expect(packing.setAlways(packing.setAlways(pack, 'name', 'Ada'), 'name', '').always).toEqual({});
    expect(packing.setName(pack, 'Mine')).toBe(pack);
    expect(packing.madeAgain(pack).from.made).toBe(2);
  });
  it('knows how far apart two colours are', () => {
    expect(packing.contrast('#000000', '#ffffff')).toBeCloseTo(21);
    expect(packing.contrast('#ffffff', '#767676')).toBeCloseTo(4.54, 2);
    expect(packing.contrast('#123456', '#123456')).toBe(1);
  });
  it('is what it offers, and in which order', () => {
    const two = packing.offer(pack, 'transitions', 'WhipPan', true);
    expect(two.transitions!.map(({ id }) => id)).toEqual(['Fade', 'WhipPan']);
    expect(packing.offer(two, 'transitions', 'Fade', true)).toBe(two);
    expect(packing.shift(two, 'transitions', 'WhipPan', -1).transitions!.map(({ id }) => id)).toEqual(['WhipPan', 'Fade']); // prettier-ignore
    expect(packing.shift(two, 'transitions', 'WhipPan', 1)).toBe(two);
    expect(packing.shift(two, 'transitions', 'Fade', -1)).toBe(two);
    expect(packing.offer(two, 'transitions', 'Fade', false).transitions!.map(({ id }) => id)).toEqual(['WhipPan']);
    const set = packing.setSettings(two, 'transitions', 'WhipPan', { blur: 0.2 });
    expect(packing.setSettings(set, 'transitions', 'WhipPan', { odd: 1 }).transitions![1]!.settings).toEqual({ blur: 0.2, odd: 1 }); // prettier-ignore
    expect(packing.setSettings(two, 'transitions', 'WhipPan', { blur: NaN })).toBe(two);
    const every = packing.offerAll(two, 'effects', true);
    expect('effects' in every).toBe(false);
    expect(packing.offerAll(every, 'effects', false)).toEqual(two);
    expect(packing.offerAll(two, 'effects', false)).toBe(two);
  });
  it('is how long its shots and its cards take, each by itself, and nothing at all where neither is said', () => {
    const shots = packing.setJoins(pack, { shots: 15 });
    expect([pack.joins, shots.joins]).toEqual([undefined, { shots: 15 }]);
    const both = packing.setJoins(shots, { cards: 0 });
    expect(both.joins).toEqual({ shots: 15, cards: 0 });
    // The same again is no change, in whichever order they came.
    expect(packing.setJoins(both, { shots: 15 })).toBe(both);
    const turned = { ...pack, joins: { cards: 0, shots: 15 } };
    expect(packing.setJoins(turned, { cards: 0 })).toBe(turned);
    const cards = packing.setJoins(both, { shots: undefined });
    expect(cards.joins).toStrictEqual({ cards: 0 });
    const none = packing.setJoins(cards, { cards: undefined });
    expect('joins' in none).toBe(false);
    expect(none).toEqual(pack);
    expect(packing.setJoins(pack, { shots: undefined })).toBe(pack);
    // Five seconds is the longest there can be. One that is no good leaves what was there.
    expect(packing.setJoins(pack, { shots: 150 }).joins).toEqual({ shots: 150 });
    for (const odd of [-1, 151, 1.5, NaN, Infinity]) expect(packing.setJoins(both, { shots: odd })).toBe(both);
    for (const one of [shots, both, cards, packing.setJoins(pack, { cards: -0 })]) reads(one);
  });
  it('is its files, and a card or a font goes on without one that is taken out', () => {
    expect(nextId(pack)).toBe('n1003');
    // One taken out and kept without is never taken for another that comes after.
    expect(nextId(packing.madeAgain(packing.dropFile(pack, 'n1002')))).toBe('n2001');
    const used = packing.setFont(own, 'heading', 'n1001');
    expect(packing.renameFile(used, 'n1002', 'Leaf').media[1]!.name).toBe('Leaf');
    const without = packing.dropFile(packing.dropFile(used, 'n1001'), 'n1002');
    expect([without.media, without.fonts, without.cards!.chapter]).toEqual([[], {}, { text: 'One', look: OWN }]);
    expect(packing.dropFile(pack, 'n9')).toBe(pack);
  });
});

describe('what is changed of its cards', () => {
  it('is which there are, up to twenty', () => {
    const two = packing.dropCard(pack, 'credits');
    expect(Object.keys(two.cards!)).toEqual(['title', 'strip', 'captions', 'list', 'ticker']);
    expect(packing.addCard(two, 'credits').pack.cards!.credits).toEqual({ text: 'Thanks for watching' });
    expect(packing.addCard(pack, 'credits')).toEqual({ pack, id: '' });
    let many = pack;
    for (let i = 0; i < 30; i++) many = packing.addCard(many).pack;
    expect(Object.keys(many.cards!)).toHaveLength(20);
    expect(many.cards!.card14!.look!.name).toBe('Card 14');
    // A name that was let go of is had again by the next.
    expect(packing.addCard(packing.dropCard(many, 'card3')).id).toBe('card3');
    reads(many);
  });
  it('is what one begins with', () => {
    const set = packing.setStart(pack, 'title', { text: 'Hello', picture: 'n1002' });
    expect(set.cards!.title).toEqual({ text: 'Hello', picture: 'n1002' });
    // The same again is no change, though its picture was named before its words.
    const first = { ...pack, cards: { ...pack.cards, title: { picture: 'n1002', text: 'Hello' } } };
    expect(packing.setStart(first, 'title', { picture: 'n1002' })).toBe(first);
    expect(packing.setStart(set, 'title', { picture: '' }).cards!.title).toEqual({ text: 'Hello' });
    expect(packing.setStart(pack, 'title', { picture: 'n1001' })).toBe(pack);
    expect(packing.setStart(pack, 'none', { text: 'x' })).toBe(pack);
  });
  it('is its look, which is then its own, and can be as it was again', () => {
    const red = packing.setCard(pack, 'title', (card) => ({ ...card, ground: 'accent' }));
    expect(red.cards!.title).toMatchObject({ text: 'Your title', look: { ground: 'accent', name: 'Title' } });
    expect(CARDS.title.ground).toBe('paper');
    expect(packing.plainCard(red, 'title')).toEqual(pack);
    expect(packing.plainCard(own, 'chapter')).toBe(own);
    expect(packing.setCard(pack, 'title', (card) => ({ ...card }))).toBe(pack);
    expect(packing.setCard(pack, 'title', (card) => ({ ...card, ground: 'red' as 'ink' }))).toBe(pack);
    reads(red);
  });
});

describe('what is changed of a card', () => {
  const [mark, text, number, picture] = [{ of: 'marks', at: 0 }, { of: 'lines', at: 0 }, { of: 'lines', at: 1 }, { of: 'picture' }] as const; // prettier-ignore
  it('is where a part is, in one shape alone', () => {
    const next = packing.place(OWN, text, 'tall', [1, 2, 30, 40]);
    expect(next.lines[0]!.at).toEqual({ ...OWN.lines[0]!.at, tall: [1, 2, 30, 40] });
    expect(packing.place(OWN, picture, 'wide', [1, 2, 30, 40]).picture!.wide).toEqual([1, 2, 30, 40]);
    expect(packing.place(OWN, { of: 'lines', at: 9 }, 'wide', [1, 2, 30, 40])).toBe(OWN);
  });
  it('is that place in every shape, by how far across and down it is', () => {
    const at = packing.spread(OWN, mark, 'wide').marks[0]!.at;
    // 100 of 1920 across is 56.25 of 1080, and 50 of 1080 down is 88.9 of 1920.
    expect(at.wide).toEqual([0, 0, 100, 50]);
    expect(at.tall.map((one) => Math.round(one * 100) / 100)).toEqual([0, 0, 56.25, 88.89]);
    const made = packing.setCard(own, 'chapter', (card) => packing.spread(card, mark, 'wide'));
    expect(made.cards!.chapter!.look!.marks[0]!.at.tall).toEqual([0, 0, 56, 89]);
  });
  it('is moved and drawn larger up to the edge of the frame, and no farther', () => {
    expect(packing.moved([100, 100, 200, 50], 30.4, -20, 'wide')).toEqual([130, 80, 200, 50]);
    expect(packing.moved([100, 100, 200, 50], 5000, -5000, 'wide')).toEqual([1720, 0, 200, 50]);
    expect(packing.sized([100, 100, 200, 50], 5000, 10, 'wide')).toEqual([100, 100, 1820, 60]);
    expect(packing.sized([100, 100, 200, 50], -5000, -5000, 'wide')).toEqual([100, 100, 2, 2]);
    // By the corner at the top left, the one across from it stays.
    expect(packing.sized([100, 100, 200, 50], -20, 10, 'wide', true, true)).toEqual([80, 110, 220, 40]);
    expect(packing.sized([100, 100, 200, 50], -5000, 5000, 'wide', true, true)).toEqual([0, 148, 300, 2]);
  });
  it('is how a part looks, with the least never over the most', () => {
    expect(packing.restyle(OWN, text, { most: 30 }).lines[0]).toMatchObject({ most: 30, least: 30 });
    expect(packing.restyle(OWN, text, { least: 100 }).lines[0]).toMatchObject({ most: 100, least: 100 });
    const plainer = packing.setCard(own, 'chapter', (card) => packing.restyle(packing.restyle(card, number, { block: undefined, says: undefined }), mark, { edge: undefined })); // prettier-ignore
    expect(plainer.cards!.chapter!.look!.lines[1]).not.toHaveProperty('block');
    expect(plainer.cards!.chapter!.look!.lines[1]).not.toHaveProperty('says');
    expect(plainer.cards!.chapter!.look!.marks[0]).not.toHaveProperty('edge');
    reads(plainer);
  });
  it('is which parts there are, and which lies over which', () => {
    const { card, part } = packing.addPart(OWN, 'lines')!;
    expect([part, card.lines[2]!.name]).toEqual([{ of: 'lines', at: 2 }, 'series']);
    expect(packing.addPart(OWN, 'picture')).toBeUndefined();
    expect(packing.dropPart(OWN, picture).picture).toBeUndefined();
    expect(packing.addPart(packing.dropPart(OWN, picture), 'picture')!.card.picture!.wide).toEqual([192, 340, 1536, 400]); // prettier-ignore
    expect(packing.dropPart(OWN, text).lines).toEqual([OWN.lines[1]]);
    expect(packing.raise(OWN, text, 1).lines.map(({ name }) => name)).toEqual(['number', 'text']);
    expect(packing.raise(OWN, text, -1)).toBe(OWN);
    let full: Card = OWN;
    for (let i = 0; i < 20; i++) full = packing.addPart(full, 'lines')?.card ?? full;
    expect(full.lines).toHaveLength(12);
    expect(full.lines.map(({ name }) => name).slice(-3)).toEqual(['words4', 'words5', 'words6']);
    // Words that no line has any more are not asked for.
    const gone = packing.setCard(own, 'chapter', (card) => packing.dropPart(card, number));
    expect(gone.cards!.chapter!.look!.asks).toEqual({});
  });
});

it('is gone back on as a project is, with a drag as one step', () => {
  let history = historyOf(pack);
  for (const to of ['#000001', '#000002', '#000003'])
    history = did(history, packing.setColour(history.now, 'ink', to), 'ink');
  expect(history.now.colours.ink).toBe('#000003');
  expect(undone(history).now).toBe(pack);
});
