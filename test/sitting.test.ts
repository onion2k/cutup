/** Where captions are on the picture, with each figure worked out by hand. */
import { describe, expect, it } from 'vitest';
import { captionShown } from '../src/core/at';
import { joinCaption, putCaptions, setCaption, splitCaption } from '../src/core/captions';
import { cardOf, CARDS, type Box, type Card } from '../src/core/cards';
import { wear } from '../src/core/dress';
import { newPack, setAcross } from '../src/core/packing';
import { newProject, type FrameId, type Project } from '../src/core/project';
import { readPack, readProject, writePack, writeProject } from '../src/core/reading';
import { downOf, sat, setCaptionSits, setSits, sitsOf } from '../src/core/sitting';
import { broken } from './rules';

const ONE = { media: 'n101', i: 0 };
const TWO = { media: 'n101', i: 1 };
function spoken(more: object = {}, sits?: unknown): Project {
  const { project } = readProject({
    ...newProject(),
    made: 900,
    media: [{ id: 'n101', kind: 'sound', name: 'v', lasts: 6000, heard: true, captions: [{ says: 'One two', from: 0, to: 3000, sits }, { says: 'Three', from: 3000, to: 6000 }] }], // prettier-ignore
    layers: [{ id: 'n102', kind: 'sound', items: [{ id: 'n103', at: 0, lasts: 60, what: { kind: 'sound', media: 'n101' } }] }], // prettier-ignore
    ...more,
  }) as { project: Project };
  expect(broken(project)).toEqual([]);
  return project;
}
const seen = (project: Project, frame = 0) => captionShown(project, frame)!.sits;
const tops = (card: Card) => (['wide', 'square', 'portrait', 'tall'] as FrameId[]).map((shape) => card.lines[0]!.at[shape][1]); // prettier-ignore
/** The card of captions, as a pack has it that wants them along the top. */
const HIGH: Box = [100, 40, 800, 100];
const high: Card = { ...CARDS.captions, lines: [{ ...CARDS.captions.lines[0], at: { wide: HIGH, square: HIGH, portrait: HIGH, tall: [100, 300, 800, 100] } }] }; // prettier-ignore

describe('where captions are', () => {
  it('is in the middle across and near the bottom until somebody says', () => {
    expect(seen(spoken())).toEqual({ across: 'centre', down: 'bottom' });
    expect(tops(sat(CARDS.captions, { across: 'centre', down: 'bottom' }))).toEqual([884, 892, 1120, 1084]);
    expect((['wide', 'square', 'portrait', 'tall'] as FrameId[]).map((shape) => downOf(undefined, shape))).toEqual(Array(4).fill('bottom')); // prettier-ignore
  });
  it('is under a line that runs along the top, or half way down, in each shape', () => {
    // That line ends at 96, and at 376 in a tall one. The place of the words is 164 high.
    expect(tops(sat(CARDS.captions, { across: 'left', down: 'top' }))).toEqual([112, 112, 112, 392]);
    expect(tops(sat(CARDS.captions, { across: 'left', down: 'middle' }))).toEqual([458, 458, 593, 878]);
  });
  it('is as the project says, but for a caption that says it itself, of either way by itself', () => {
    const right = setSits(spoken(), { across: 'right' });
    expect(seen(right)).toEqual({ across: 'right', down: 'bottom' });
    const one = setCaptionSits(right, ONE, { down: 'top' });
    expect([seen(one), seen(one, 40)]).toEqual([{ across: 'right', down: 'top' }, { across: 'right', down: 'bottom' }]); // prettier-ignore
    expect(setCaptionSits(one, ONE, undefined)).toEqual(right);
    expect(setCaptionSits(one, ONE, { down: 'top' })).toBe(one);
    // It keeps to what it says whatever is said of the others later.
    expect(seen(setSits(one, { across: 'left', down: 'middle' }))).toEqual({ across: 'left', down: 'top' });
    expect(setCaptionSits(one, { media: 'n101', i: 9 }, { down: 'top' })).toBe(one);
  });
  it('is not said where it is so anyway', () => {
    const project = spoken();
    expect(setSits(project, { across: 'centre', down: 'bottom' })).toBe(project);
    expect('sits' in setSits(setSits(project, { across: 'left', down: 'top' }), { across: 'centre', down: 'bottom' })).toBe(false); // prettier-ignore
  });
  it('stays with a caption that is typed in, cut in two or joined', () => {
    const top = setCaptionSits(spoken(), ONE, { down: 'top' });
    const of = (project: Project) => project.media[0]!.captions!.map(({ sits }) => sits?.down);
    expect(of(setCaption(top, ONE, 'Uno'))).toEqual(['top', undefined]);
    expect(of(splitCaption(top, ONE, 3))).toEqual(['top', 'top', undefined]);
    expect(of(joinCaption(top, TWO))).toEqual(['top']);
    expect(of(putCaptions(top, 'n101', []) && top)).toEqual(['top', undefined]);
  });
});

describe('a pack', () => {
  it('says how lines lie, and by its card how far down they are', () => {
    const pack = { ...setAcross(newPack('n1', 'x'), 'left'), cards: { captions: { text: 'x', look: high } } };
    const worn = wear(spoken(), pack, {});
    expect(seen(worn)).toEqual({ across: 'left', down: 'top' });
    // One that is there already is just where the pack has it, and one sent to the bottom ends where captions usually do.
    expect(tops(sat(high, { across: 'left', down: 'top' }))).toEqual([40, 40, 40, 300]);
    expect(tops(sat(high, { across: 'left', down: 'bottom' }))).toEqual([948, 956, 1184, 1148]);
    expect(setSits(worn, { across: 'left', down: 'top' })).toBe(worn);
    expect(setSits(worn, { across: 'centre', down: 'bottom' }).sits).toEqual({ across: 'centre', down: 'bottom' });
    expect(readPack(JSON.parse(writePack(pack)))).toMatchObject({ pack: { across: 'left' }, problems: [] });
    expect('across' in setAcross(pack, 'centre')).toBe(false);
    expect(setAcross(pack, 'left')).toBe(pack);
  });
  it('has all that is on its card go along, and nothing of it out of the frame', () => {
    const at = (box: Box) => ({ wide: box, square: box, portrait: box, tall: box });
    const card: Card = {
      ...high,
      marks: [{ colour: 'ink', at: at([0, 20, 900, 1000]) }],
      picture: at([0, 30, 50, 50]),
    };
    const down = sat(card, { across: 'centre', down: 'top' });
    // From 20 to 1020 is the middle of a wide one, and 80 is all there is under it.
    expect([down.marks[0]!.at.wide[1], down.lines[0]!.at.wide[1], down.picture!.wide[1]]).toEqual([80, 100, 90]);
  });
});

describe('what is read', () => {
  it('is what was written, and of what is not known nothing', () => {
    const project = setCaptionSits(setSits(spoken(), { across: 'left', down: 'top' }), TWO, { across: 'right' });
    expect(readProject(JSON.parse(writeProject(project)))).toEqual({ project, problems: [] });
    for (const odd of [
      7,
      null,
      'top',
      [],
      { across: 'up', down: 3 },
      JSON.parse('{"__proto__":{"down":"top"}}') as unknown,
    ])
      expect('sits' in spoken({ sits: odd }, odd) || 'sits' in spoken({}, odd).media[0]!.captions![0]!).toBe(false);
    expect(spoken({ sits: { across: 'left', down: 'under' } }).sits).toEqual({ across: 'left' });
    expect(sitsOf(spoken(), {})).toEqual({ across: 'centre', down: 'bottom' });
    expect(cardOf({ style: 'captions' }, undefined)).toBe(CARDS.captions);
  });
});
