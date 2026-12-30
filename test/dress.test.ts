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
import { offered, USUAL_PACK, type Packed } from '../src/core/pack';
import type { Media, Project } from '../src/core/project';
import { readPack, readProject, writePack, writeProject } from '../src/core/reading';
import { broken } from './rules';
import { files, PICTURES } from './scene';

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
  it('says nothing new of a project that never had one', () => {
    const plain: Project = setTitle(addCard(project, 'title', 0), 'n8', { picture: image });
    expect(writeProject(setPack(plain, { always: { name: 'Ada' } }))).not.toMatch(
      /"from"|"cards"|"transitions"|"effects":\[\{"id"/,
    );
  });
});
