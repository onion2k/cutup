/** One pack on many videos: what is said of each beforehand, and the ids that the files of the pack come by. */
import { expect, it } from 'vitest';
import type { Alike } from '../src/core/alike';
import { wear } from '../src/core/dress';
import { USUAL_PACK, type Packed } from '../src/core/pack';
import { foretold, idsFor } from '../src/page/across';
import { files } from './scene';

const { project } = files();
const file = { kind: 'image', name: 'mark.svg', lasts: 0, width: 160, height: 96, heard: false } as const;
const pack: Packed = {
  ...USUAL_PACK,
  from: { id: 'guide', name: 'Field guide', made: 2, files: {} },
  fonts: { heading: 'n1' },
  cards: { credits: { text: 'Read it', picture: 'n2' } },
  media: [
    { ...file, id: 'n1', kind: 'font', name: 'blocks.ttf' },
    { ...file, id: 'n2' },
    { ...file, id: 'n3' },
  ],
};
const HERE = new Set(['n1', 'n2', 'n3']);
const wearing = wear(project, pack, idsFor(project, pack, HERE));
const made = (made: number) => ({ ...wearing, pack: { ...wearing.pack!, from: { ...wearing.pack!.from!, made } } });
const NOTHING = { transitions: 0, lengths: 0, longer: 0, full: false };
/** What is said of one, where the look comes to `looks` and all of it to something else, unless it says that it does not. */
const said = (from = project, looks = wearing, more: Partial<Alike> = {}) => {
  const { words, can, older } = foretold(from, pack, looks, { ...NOTHING, project: looks, ...more });
  return [words, can, older];
};

it('says of each how it stands with the pack', () => {
  expect(said()).toEqual(['Gets this pack.', true, false]);
  expect(said({ ...wearing, pack: { ...wearing.pack!, from: { ...wearing.pack!.from!, id: 'other' } } })).toEqual(['Gets this pack.', true, false]); // prettier-ignore
  expect(said(made(1))).toEqual(['Goes by an older copy of it.', true, true]);
  expect(said(made(3))).toEqual(['Goes by a newer copy of it than the one kept here.', true, false]);
  expect(said(wearing)).toEqual(['Has it as it is.', false, false]);
  expect(said({ ...wearing, frame: 'tall' })).toEqual(['Has it, but not quite as the pack is.', true, false]);
  // It is no room for its files that leaves one with nothing changed that has not got it.
  expect(said(project, project)).toEqual(['There is no room in it for the files of the pack.', false, false]);
});
it('says what becomes of its transitions and its cuts, and how long it gets', () => {
  const says = (more: Partial<Alike>) => said(wearing, wearing, { project, ...more })[0];
  expect(says({ transitions: 3, lengths: 2, longer: -36 })).toBe('Has it already. 3 transitions and 2 cuts change, 1.2 s shorter.'); // prettier-ignore
  expect(says({ transitions: 1 })).toBe('Has it already. 1 transition changes.');
  expect(says({ lengths: 1, longer: 15 })).toBe('Has it already. 1 cut changes, 0.5 s longer.');
  expect(says({ transitions: 1, lengths: 1 })).toBe('Has it already. 1 transition and 1 cut change.');
  expect(says({ transitions: 2, full: true })).toBe('Has it already. 2 transitions change. It would be too long otherwise, so all lengths stay as they are.'); // prettier-ignore
});
it('gives the files that a card needs ids past all that were given out, but those it has and those that are not here', () => {
  const { made } = project;
  expect(idsFor(project, pack, HERE)).toEqual({ n1: `n${made + 1}`, n2: `n${made + 2}` });
  expect(idsFor(project, pack, new Set(['n2']))).toEqual({ n2: `n${made + 1}` });
  expect(idsFor(wearing, pack, HERE)).toEqual({});
  const [first] = Object.values(wearing.pack!.from!.files);
  const less = { ...wearing, media: wearing.media.filter(({ id }) => id !== first) };
  expect(idsFor(less, pack, HERE)).toEqual({ n1: `n${less.made + 1}` });
});
