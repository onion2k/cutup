/** Packs on projects: what is taken over, what stays, and what a pack that has changed since does. */
import { describe, expect, it } from 'vitest';
import {
  add,
  addCard,
  addMedia,
  change,
  findItem,
  idOf,
  removeMedia,
  setEffects,
  setJoin,
  setPack,
  setTitle,
} from '../src/core/edits';
import { kept, neededBy, takeFile, takeOff, wear } from '../src/core/dress';
import { did, historyOf, undone } from '../src/core/history';
import { offered, USUAL_PACK, type Joins, type Packed } from '../src/core/pack';
import type { Media, Project } from '../src/core/project';
import { readPack, readProject, writePack, writeProject } from '../src/core/reading';
import { broken } from './rules';
import { files, line, PICTURES, SOUNDS } from './scene';

const media = (id: string, kind: Media['kind']): Media => ({ id, kind, name: `${id} of the pack`, lasts: kind === 'video' ? 9000 : 0, width: 9, height: 9, heard: false }); // prettier-ignore
const PACK: Packed = {
  from: { id: 'field-guide', name: 'Field guide', made: 3, files: {} },
  colours: { ...USUAL_PACK.colours, ink: '#111111' },
  fonts: { heading: 'n1' },
  always: { series: 'The guide' },
  cards: { title: { text: 'What is it?' }, credits: { text: 'Read it', picture: 'n2' } },
  transitions: [
    { id: 'WhipPan', settings: { blur: 0.2 } },
    { id: 'Fade', settings: {} },
  ],
  effects: [{ id: 'Blur', settings: { reach: 0.1 } }],
  media: [media('n1', 'font'), media('n2', 'image'), media('n3', 'video')],
};
const { project, long, short, image } = files();
const READY = { n1: 'n20', n2: 'n21', n3: 'n22' };
const worn = wear(project, PACK, READY);
const newer: Packed = { ...PACK, from: { ...PACK.from, made: 4 }, colours: { ...PACK.colours, ink: '#222222' } };

describe('a pack that is put on', () => {
  it('brings what its cards need by the ids that were made ready, and leaves its clips where they are', () => {
    expect(neededBy(PACK)).toEqual(['n1', 'n2']);
    expect(worn.media.slice(4).map(({ id, name }) => [id, name])).toEqual([['n20', 'n1 of the pack'], ['n21', 'n2 of the pack']]); // prettier-ignore
    expect(worn.pack).toEqual({
      from: { id: 'field-guide', name: 'Field guide', made: 3, files: { n1: 'n20', n2: 'n21' } },
      colours: PACK.colours,
      fonts: { heading: 'n20' },
      always: { series: 'The guide' },
      cards: { title: { text: 'What is it?' }, credits: { text: 'Read it', picture: 'n21' } },
      transitions: PACK.transitions,
      effects: PACK.effects,
    });
    expect(worn.made).toBe(21);
    expect(worn.layers).toBe(project.layers);
    expect(broken(worn)).toEqual([]);
    expect(wear(worn, PACK, {})).toBe(worn);
    // Also once it was kept and read again, which has its keys in another order.
    const again = readProject(JSON.parse(writeProject(worn)));
    if (!('project' in again)) throw new Error('It is not read.');
    expect(wear(again.project, PACK, {})).toBe(again.project);
  });

  it('is what cards begin with, and how one shot becomes the next', () => {
    const credits = addCard(worn, 'credits', 0);
    expect(findItem(credits, idOf(credits))!.item.what).toEqual({ kind: 'title', text: 'Read it', style: 'credits', picture: 'n21' }); // prettier-ignore
    const two = [long, short].reduce((so, media) => add(so, PICTURES, { media }), worn);
    expect(findItem(two, idOf(two))!.item.transition).toEqual(PACK.transitions![0]);
    const before = [long, short].reduce((so, media) => add(so, PICTURES, { media }), project);
    // What was there already is as it was.
    expect(wear(before, PACK, READY).layers).toBe(before.layers);
    const again = setJoin(setJoin(wear(before, PACK, READY), idOf(before), 0), idOf(before), 20);
    expect(findItem(again, idOf(before))!.item.transition!.id).toBe('WhipPan');
  });

  it('goes on without a file that is not at hand', () => {
    const without = wear(project, PACK, { n2: 'n21' });
    expect(without.pack!.fonts).toEqual({});
    expect(without.pack!.from!.files).toEqual({ n2: 'n21' });
    // Once it is, it is all there.
    expect(wear(without, PACK, { n1: 'n30' }).pack!.fonts).toEqual({ heading: 'n30' });
  });

  it('is one step back', () => {
    const history = undone(did(historyOf(project), worn));
    expect(history.now).toBe(project);
  });
});

describe('how long it takes, as a pack says', () => {
  const says = (joins: Joins) => wear(project, { ...PACK, joins }, READY);
  const lined = (from: Project, ...all: string[]) => all.reduce((so, media) => add(so, PICTURES, { media }), from);
  it('is for shots by one number, and for a card and what is beside it by the other', () => {
    const shots = lined(says({ shots: 10, cards: 20 }), long, short, image);
    expect(line(shots)).toBe('0-300 290-350 340-460');
    const ended = addCard(shots, 'credits', 0);
    expect(line(ended)).toBe('0-300 290-350 340-460 440-560');
    // One more shot goes before the credits, which make way.
    expect(line(lined(ended, image))).toBe('0-300 290-350 340-460 450-570 550-670');
    expect(line(lined(addCard(says({ cards: 20 }), 'credits', 0), image))).toBe('0-120 100-220');
    expect(line(lined(says({ shots: 10 }), long, short, image))).toBe('0-300 290-350 340-460');
    // It is broken nowhere by a card in front, which all the others make way for together.
    expect(line(addCard(shots, 'title', 0))).toBe('0-120 100-400 390-450 440-560');
    expect(broken(addCard(ended, 'title', 0))).toEqual([]);
  });
  it('is a cut where it is 0', () => {
    const cut = addCard(lined(says({ shots: 0, cards: 0 }), long, short), 'credits', 0);
    expect(line(cut)).toBe('0-300 300-360 360-480');
    expect(findItem(cut, idOf(cut))!.item.transition).toBeUndefined();
    expect(line(lined(cut, image))).toBe('0-300 300-360 360-480 480-600');
  });
  it('is as it always was where the pack does not say', () => {
    for (const from of [project, worn]) {
      const all = addCard(lined(from, long, short, image), 'credits', 0);
      expect(line(all)).toBe('0-300 270-330 300-420 390-510');
      expect(line(addCard(all, 'title', 0))).toBe('0-120 120-420 390-450 420-540 510-630');
    }
    const one = lined(says({ shots: 10 }), long);
    expect(line(addCard(one, 'credits', 0))).toBe('0-300 270-390');
    expect(line(addCard(one, 'title', 0))).toBe('0-120 120-420');
    expect(line(lined(says({ cards: 10 }), long, short))).toBe('0-300 270-330');
  });
  it('is no longer than there is room for, half of the shorter of the two', () => {
    const far = lined(says({ shots: 150, cards: 150 }), long, short, image);
    expect(line(far)).toBe('0-300 270-330 300-420');
    // The shot of 60 frames is over by 50 of them already, which leaves 10 for the title.
    const two = lined(says({ shots: 0, cards: 150 }), short, image);
    const over = setJoin(two, idOf(two), 50);
    expect(line(over)).toBe('0-60 10-130');
    expect(line(addCard(over, 'title', 0))).toBe('0-120 110-170 120-240');
    expect(broken(addCard(far, 'title', 0))).toEqual([]);
  });
  it('is not for what is only heard, nor for what is put at a frame', () => {
    const from = says({ shots: 10, cards: 10 });
    const heard = [long, long].reduce((so, media) => add(so, SOUNDS, { media }), from);
    expect(line(heard, SOUNDS)).toBe('0-300 300-600');
    expect(line(add(lined(from, long), PICTURES, { media: image }, 300))).toBe('0-300 300-420');
  });
  it('comes with the pack, goes with it, and is kept in it', () => {
    const joins = { shots: 10, cards: 0 };
    const on = says(joins);
    expect(on.pack!.joins).toEqual(joins);
    expect(readProject(JSON.parse(writeProject(on)))).toEqual({ project: on, problems: [] });
    // What the pack says no longer is said no longer, and nothing that is there is changed by either.
    const had = lined(on, long, short);
    expect(wear(had, PACK, READY).pack).not.toHaveProperty('joins');
    expect(wear(had, PACK, READY).layers).toBe(had.layers);
    expect(takeOff(had).pack).not.toHaveProperty('joins');
    const typed = setPack(on, { always: { name: 'Ada' } });
    expect(typed.pack!.joins).toEqual(joins);
    expect(kept(typed, { ...PACK, joins }).pack.joins).toEqual(joins);
  });
});

describe('a pack that has changed since', () => {
  const typed = setPack(worn, { always: { name: 'Ada' } });
  it('changes nothing until it is asked to, and then brings no file twice', () => {
    expect(typed.pack!.colours.ink).toBe('#111111');
    const next = wear(typed, newer, {});
    expect(next.pack!.colours.ink).toBe('#222222');
    expect(next.pack!.from!.made).toBe(4);
    expect(next.pack!.always).toEqual({ series: 'The guide', name: 'Ada' });
    expect(next.media).toEqual(typed.media);
  });
  it('is not taken over by the way, with one of its clips', () => {
    const next = takeFile(typed, newer, 'n3', 'n22');
    expect(next.pack!.colours.ink).toBe('#111111');
    expect(next.pack!.from).toMatchObject({ made: 3, files: { n3: 'n22' } });
    expect(next.media.at(-1)).toMatchObject({ id: 'n22', kind: 'video' });
    expect(takeFile(next, newer, 'n3', 'n23')).toBe(next);
    expect(takeFile(project, newer, 'n3', 'n23')).toBe(project);
    expect(takeFile(typed, newer, 'n9', 'n23')).toBe(typed);
  });
  it('brings again what was taken away', () => {
    const without = removeMedia(worn, 'n20');
    expect([without.pack!.fonts, without.pack!.from!.files]).toEqual([{}, { n2: 'n21' }]);
    expect(wear(without, PACK, { n1: 'n40' }).pack!.fonts).toEqual({ heading: 'n40' });
  });
});

describe('another pack', () => {
  const other: Packed = {
    ...USUAL_PACK,
    from: { id: 'other', name: 'Other', made: 1, files: {} },
    always: {},
    media: [],
  };
  it('has what the first brought go, but what is used', () => {
    const credits = addCard(worn, 'credits', 0);
    const next = wear(credits, other, {});
    expect(next.media.map(({ id }) => id)).toEqual([...project.media.map(({ id }) => id), 'n21']);
    expect(next.pack!.always).toEqual({});
    expect(broken(next)).toEqual([]);
  });
  it('is none at all, and leaves the cards as they are', () => {
    const off = takeOff(worn);
    expect(off.pack).toEqual({ colours: PACK.colours, fonts: { heading: 'n20' }, always: { series: 'The guide' } });
    expect(takeOff(off)).toBe(off);
    expect(offered(off)).toEqual({});
  });
});

describe('what is offered', () => {
  it('is what the pack has and what is used, or everything', () => {
    expect(offered(project)).toEqual({});
    expect([...offered(worn).transitions!]).toEqual(['WhipPan', 'Fade']);
    const strip = addCard(worn, 'strip', 0);
    expect([...offered(strip).cards!]).toEqual(['title', 'credits', 'strip']);
    expect([...offered(worn).effects!]).toEqual(['Blur']);
    const grain = setEffects(strip, idOf(strip), [{ id: 'Grain', settings: {}, strength: 1 }]);
    expect([...offered(grain).effects!]).toEqual(['Blur', 'Grain']);
  });
});

describe('a pack that is kept from a project', () => {
  it('has the words, colours and fonts of the project, and is worn without a change', () => {
    const font = addMedia(worn, media('', 'font'));
    const mine = setPack(font, {
      always: { name: 'Ada' },
      fonts: { body: idOf(font) },
      colours: { accent: '#00ff00' },
    });
    const { pack, files } = kept(mine, PACK);
    expect(pack.fonts).toEqual({ heading: 'n1', body: 'n3001' });
    expect(files).toEqual({ n3001: idOf(font) });
    expect([pack.from.made, pack.always, pack.colours.accent]).toEqual([
      4,
      { series: 'The guide', name: 'Ada' },
      '#00ff00',
    ]);
    expect(pack.media.map(({ id }) => id)).toEqual(['n1', 'n2', 'n3', 'n3001']);
    const again = wear(mine, pack, files);
    expect(again.pack!.fonts).toEqual({ heading: 'n20', body: idOf(font) });
    expect(again.media).toEqual(mine.media);
  });
});

describe('a pack as text', () => {
  it('is the same once it is written and read, by itself and in a project', () => {
    expect(readPack(JSON.parse(writePack(PACK)))).toEqual({ pack: PACK, problems: [] });
    const used = change(addCard(worn, 'credits', 0), 'n22', { opacity: 0.5 });
    expect(readProject(JSON.parse(writeProject(used)))).toEqual({ project: used, problems: [] });
  });
  it('is refused, or read without what cannot be made sense of', () => {
    expect(readPack({ ...PACK, version: 2 })).toEqual({ refused: 'newer' });
    for (const odd of [null, [], {}, { version: 1 }, { version: 1, ...PACK, from: { id: '../x', made: 1 } }])
      expect(readPack(odd)).toEqual({ refused: 'not a pack' });
    const odd = { version: 1, ...PACK, media: [...PACK.media, media('n1', 'image'), 4], cards: { title: 4, strip: { text: 'x', picture: 'n3' } }, transitions: [4, { id: 'Nothing known' }, { id: 'Later' }], effects: 'all' }; // prettier-ignore
    const got = readPack(odd);
    expect(got).toMatchObject({ pack: { cards: { strip: { text: 'x' } }, transitions: [{ id: 'Later', settings: {} }] }, problems: ['File 4, n1 of the pack, could not be read.', 'File 5 could not be read.'] }); // prettier-ignore
  });
  it('says how long things take only as far as that can be read', () => {
    const joins = (joins: unknown) => {
      const got = readPack({ version: 1, ...PACK, joins });
      const its = readProject({ ...worn, pack: { ...worn.pack, joins } });
      if (!('pack' in got) || !('project' in its)) throw new Error('It was refused.');
      expect(its.project.pack!.joins).toEqual(got.pack.joins);
      expect('joins' in got.pack).toBe(got.pack.joins !== undefined);
      return got.pack.joins;
    };
    expect(joins({ shots: 0, cards: 150, more: 4 })).toStrictEqual({ shots: 0, cards: 150 });
    expect(joins({ shots: 151, cards: 12 })).toStrictEqual({ cards: 12 });
    expect(joins({ shots: 7, cards: '12' })).toStrictEqual({ shots: 7 });
    expect(joins(JSON.parse('{"shots":-0}'))).toStrictEqual({ shots: 0 });
    for (const odd of [undefined, null, 4, 'all', [], [1, 2], {}, { shots: 1.5, cards: -1 }, { shots: null }, JSON.parse('{"__proto__":{"shots":4}}')]) expect(joins(odd)).toBeUndefined(); // prettier-ignore
  });
  it('says nothing new of a project that never had one', () => {
    const plain: Project = setTitle(addCard(project, 'title', 0), 'n8', { picture: image });
    expect(writeProject(setPack(plain, { always: { name: 'Ada' } }))).not.toMatch(
      /"from"|"cards"|"transitions"|"effects":\[\{"id"/,
    );
  });
});
