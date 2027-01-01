/** Cards that move for as long as they are there, and credits, with each figure worked out by hand. */
import { describe, expect, it } from 'vitest';
import { cutIn, isThroughout, movingAt, wayOf, WAYS, type Arriving } from '../src/core/appearing';
import { seenAt } from '../src/core/at';
import { CARDS, cardsIn } from '../src/core/cards';
import {
  add,
  addCard,
  enoughOf,
  idOf,
  lengthen,
  setAppears,
  setCaptionsAppear,
  setLength,
  setTitle,
  split,
} from '../src/core/edits';
import { MORE } from '../src/core/figures';
import { enoughFor, ranTo, turnTo, wentTo } from '../src/core/going';
import { listOut, partsOf } from '../src/core/listing';
import { lookFrom } from '../src/core/look';
import { USUAL_PACK } from '../src/core/pack';
import { newProject, type Project } from '../src/core/project';
import { readProject, writeProject } from '../src/core/reading';
import { files } from './scene';

const at = (id: string, into: number, lasts = 100): Arriving => ({ id, by: 'word', lasts, into });
const FRAME = { width: 1000, height: 500 };
const BOX = { left: 100, top: 50, right: 700, bottom: 450 };
const main = (project: Project) => project.layers[1]!.items;
const styles = (project: Project) =>
  main(project).map(({ what }) => (what.kind === 'title' ? what.style : what.kind)).join(' '); // prettier-ignore
const appears = (project: Project, i: number) => {
  const { what } = main(project)[i]!;
  return what.kind === 'title' ? what.appears : undefined;
};
const arriving = (project: Project, frame: number) => {
  const seen = seenAt(project, frame).at(-1)!;
  return ('one' in seen ? seen.one : seen.to).arriving;
};

describe('where all of a card is', () => {
  it('is past either side as it begins and ends to go across, and near its place in between', () => {
    const x = (into: number) => wentTo(at('across', into), BOX, FRAME).x;
    // The drift is 30 less what is over of 60, and it has 900 to come and 700 to go, by 24 frames each.
    expect(x(0)).toBeCloseTo(29.7 + 900 * (1 - 0.5 / 24) ** 3, 6);
    expect(x(99)).toBeCloseTo(-29.7 - 700 * (1 - 0.5 / 24) ** 3, 6);
    expect(x(50)).toBeCloseTo(-0.3, 6);
    for (let into = 1; into < 100; into++) expect(x(into)).toBeLessThan(x(into - 1));
    // A brief one is a quarter of it on its way in.
    expect(wentTo(at('across', 5, 20), BOX, FRAME).x).toBeCloseTo(30 * (1 - 11 / 20), 6);
  });
  it('is below the frame as it begins to roll, and above it as it ends, at one pace', () => {
    const y = (into: number) => wentTo(at('roll', into), BOX, FRAME).y;
    // From 450 down to 450 up, which is 9 for each frame, from the middle of the first.
    expect([y(0), y(1), y(50), y(99)]).toEqual([446, 437, -4, -445]);
  });
  it('drifts, or grows, by a little', () => {
    expect(wentTo(at('drift', 0), BOX, FRAME)).toEqual({ x: 29.7, y: 0, size: 1 });
    expect(wentTo(at('drift', 99), BOX, FRAME).x).toBeCloseTo(-29.7, 9);
    expect(wentTo(at('grow', 0), BOX, FRAME).size).toBeCloseTo(0.9005, 9);
    expect(wentTo(at('grow', 99), BOX, FRAME).size).toBeCloseTo(0.9995, 9);
  });
  it('is out of the room of a line that runs along at both ends of it', () => {
    expect(ranTo(at('ticker', 0), 400, 600)).toBe(595);
    expect(ranTo(at('ticker', 99), 400, 600)).toBe(-395);
    expect(ranTo(at('ticker', 0, 1), 400, 600)).toBe(100);
  });
  it('is one part after another, each as long, and the last of them stays', () => {
    const turn = (into: number, many = 2) => turnTo(at('turns', into), many);
    expect(turn(0)).toEqual({ nth: 0, opacity: 0.05 });
    expect(turn(20)).toEqual({ nth: 0, opacity: 1 });
    expect(turn(49).opacity).toBeCloseTo(0.05, 9);
    expect(turn(50).nth).toBe(1);
    expect(turn(99)).toEqual({ nth: 1, opacity: 1 });
    expect(turn(99, 1)).toEqual({ nth: 0, opacity: 1 });
  });
});

describe('a card that moves throughout', () => {
  const card = () => add(newProject(), 'n2', { text: 'Two whole days', style: 'title' });

  it('begins and ends with the card, and is at its last frame past the end of what it was', () => {
    const plain = card();
    const project = setAppears(plain, idOf(plain), { id: 'roll' });
    expect(arriving(project, 0)).toEqual({ id: 'roll', by: 'word', lasts: 120, into: 0 });
    expect(arriving(project, 119)).toEqual({ id: 'roll', by: 'word', lasts: 120, into: 119 });
    // It goes slower on one that is longer.
    expect(arriving(setLength(project, idOf(plain), 200), 150)).toMatchObject({ lasts: 200, into: 150 });
    // With a transition into it too, as it would stand still for that long.
    expect(movingAt({ id: 'roll', by: 'word', lasts: 30 }, 5, 30, 120)?.into).toBe(5);
    expect(movingAt({ id: 'fade', by: 'word', lasts: 30 }, 35, 30, 120)?.into).toBe(5);
  });
  it('that goes round and round is the same past the end of what it was, cut there again or not', () => {
    const plain = card();
    // Cut at 50, and the rest of it made longer than all of it was, and cut once more there.
    const once = split(setAppears(plain, idOf(plain), { id: 'wave' }), idOf(plain), 50);
    const long = setLength(once, idOf(once), 200);
    const twice = split(long, idOf(long), 190);
    for (let frame = 0; frame < 250; frame++) expect(arriving(twice, frame)).toEqual(arriving(long, frame));
  });
  it('goes on through any cut as if there were none, until it is told anew', () => {
    for (const id of Object.keys(WAYS).filter(isThroughout)) {
      // Only what is drawn from its text builds up.
      const plain = id === 'build' ? setTitle(card(), idOf(card()), { style: 'bars' }) : card();
      const project = setAppears(plain, idOf(plain), { id });
      const once = split(project, idOf(plain), 50);
      const twice = split(once, idOf(once), 80);
      expect(appears(twice, 2)).toEqual({ id, by: 'word', lasts: 30, whole: 120, gone: 80 });
      for (let frame = 0; frame < 120; frame++) expect(arriving(twice, frame)).toEqual(arriving(project, frame));
      if (id !== 'build')
        expect(appears(setAppears(twice, idOf(twice), { id: 'fade' }), 2)).toEqual({
          id: 'fade',
          by: 'word',
          lasts: 30,
        });
      expect(readProject(JSON.parse(writeProject(twice)))).toEqual({ project: twice, problems: [] });
      // One that was made longer since is past its end, where it stays.
      const longer = setLength(twice, idOf(twice), 90);
      expect(arriving(longer, 160)).toMatchObject(
        wayOf(id)!.keeps ? { into: 160, lasts: 161 } : { into: 119, lasts: 120 },
      );
      expect(cutIn(appears(twice, 2)!, 85, 0, 90)[1]).toMatchObject({ gone: wayOf(id)!.keeps ? 165 : 119 });
    }
  });
  it('is read with what is wrong in it left out', () => {
    const plain = card();
    const read = (appears: unknown) => {
      const [sounds, pictures] = plain.layers as [Project['layers'][0], Project['layers'][0]];
      const items = pictures.items.map((item) => ({ ...item, what: { ...item.what, appears } }));
      const its = readProject({ ...plain, layers: [sounds, { ...pictures, items }] });
      return 'project' in its ? main(its.project).map(({ what }) => what.kind === 'title' && what.appears)[0] : 'refused'; // prettier-ignore
    };
    const roll = { id: 'roll', by: 'word', lasts: 30 };
    for (const more of [{ gone: 5 }, { whole: 0 }, { whole: 1e9, gone: 3 }, { whole: '9' }]) expect(read({ ...roll, ...more })).toEqual(roll); // prettier-ignore
    expect(read({ ...roll, whole: 90, gone: 90 })).toEqual({ ...roll, whole: 90 });
    expect(read({ ...roll, id: 'fade', whole: 90 })).toEqual({ ...roll, id: 'fade' });
  });
  it('is nothing for captions, which are gone too soon', () => {
    const { project } = files();
    expect(setCaptionsAppear(project, { id: 'across' })).toBe(project);
    const its = readProject({ ...project, appears: { id: 'across', by: 'word', lasts: 9 } });
    expect('project' in its && its.project).toEqual(project);
  });
});

describe('credits', () => {
  /** Each letter is half as wide as it is high. */
  const wide = (_: unknown, text: string) => text.length / 2;
  const room = { width: 1600, height: 900, most: 100, least: 50 };
  const TEXT = 'Cast\nHost: Ada\nBo\n\nThe end';

  it('have who did it beside what they did where there is room, and those after it under them', () => {
    // Two columns of 760, with 80 between. A role is 62 high, and as wide as four letters of 31.
    expect(listOut(TEXT, room, wide)).toEqual({
      ...{ size: 100, small: false, high: expect.closeTo(143 + 45 + 260 + 130 + 143) as number },
      pieces: [
        { kind: 'head', text: 'Cast', x: 690, top: 0, high: 143, wide: 220 },
        { kind: 'role', text: 'Host', x: 636, top: 188, high: 130, wide: 124 },
        { kind: 'name', text: 'Ada', x: 840, top: 188, high: 130, wide: 150 },
        { kind: 'name', text: 'Bo', x: 840, top: 318, high: 130, wide: 100 },
        { kind: 'head', text: 'The end', x: 607.5, top: 578, high: 143, wide: 385 },
      ].map((one) => ({ ...one, high: expect.closeTo(one.high) as number, wide: expect.closeTo(one.wide) as number, top: expect.closeTo(one.top) as number, x: expect.closeTo(one.x) as number })), // prettier-ignore
    });
  });
  it('have it above them where there is not', () => {
    const { pieces } = listOut('Host: Ada', { ...room, width: 900 }, wide);
    expect(pieces.map(({ text, x, top }) => [text, Math.round(x), Math.round(top)])).toEqual([['Host', 388, 0], ['Ada', 375, 81]]); // prettier-ignore
  });
  it('go into their box whatever they say, and are as large as they are meant to be where they roll by', () => {
    for (const text of ['x\n'.repeat(250), 'W'.repeat(500), 'a: b\n'.repeat(100), `Cast: ${'word '.repeat(90)}`]) {
      const { pieces, high, small } = listOut(text, room, wide);
      expect(high).toBeLessThanOrEqual(900 + 1e-6);
      // 500 letters go in nine lines of 71.5.
      expect(small).toBe(!text.startsWith('W'));
      for (const { x, wide } of pieces) {
        expect(x).toBeGreaterThanOrEqual(-1e-6);
        expect(x + wide).toBeLessThanOrEqual(1600 + 1e-6);
      }
      const said = pieces.map((one) => one.text).join('').replace(/\s/g, ''); // prettier-ignore
      expect(said.length).toBe(text.replace(/:? |[\s]|:$/g, '').length);
    }
    expect(listOut('x\n'.repeat(250), { ...room, height: Infinity }, wide).size).toBe(100);
    expect(listOut(' \n\n ', room, wide).pieces).toEqual([]);
  });
  it('take a time, a link and a name with a colon for what they are', () => {
    const kinds = (text: string) => listOut(text, room, wide).pieces.map(({ kind, text }) => `${kind} ${text}`);
    expect(kinds('At 10:30\nhttps://a.b\nMusic:  Ada: Live ')).toEqual(['head At 10:30', 'name https://a.b', 'role Music', 'name Ada: Live']); // prettier-ignore
    expect(kinds('Music:')).toEqual(['head Music:']);
  });
  it('are in parts by the empty lines, or by all lines where there is none', () => {
    expect(partsOf('a\nb\n \n\nc\n')).toEqual(['a\nb', 'c']);
    expect(partsOf('a\n b ')).toEqual(['a', 'b']);
    expect(partsOf(' \n ')).toEqual([]);
  });
  it('are read as part of how a card looks', () => {
    const problems: string[] = [];
    const { name, ground, marks, lines } = CARDS.list;
    expect(lookFrom({ name, ground, marks, lines }, 'x', problems)?.lines[0]).toEqual(lines[0]);
    expect(lookFrom({ marks, lines: [{ ...lines[0], list: 'yes' }] }, 'x', problems)?.lines[0]).not.toHaveProperty('list'); // prettier-ignore
    expect(problems).toEqual([]);
  });
});

describe('a card that is put in to move', () => {
  it('does so from the start, and is there for long enough', () => {
    const project = addCard(newProject(), 'list', 0);
    expect(appears(project, 0)?.id).toBe('roll');
    expect(main(project)[0]!.lasts).toBe(enoughOf(project, idOf(project)));
    expect(main(project)[0]!.lasts).toBeGreaterThan(120);
    const over = addCard(project, 'ticker', 30);
    const [item] = over.layers[2]!.items;
    expect(item).toMatchObject({ at: 30, what: { style: 'ticker', appears: { id: 'ticker' } } });
    // 51 letters and 70.8 for the frame, at 12 a second.
    expect(item!.lasts).toBe(Math.ceil(((CARDS.ticker.text.length + 1840 / 26) / 12) * 30));
  });
  it('can be given the time that it takes to read, and no more than there is', () => {
    const plain = add(newProject(), 'n2', { text: 'One\n\nTwo words', style: 'title' });
    const id = idOf(plain);
    expect(enoughOf(plain, id)).toBeUndefined();
    expect(lengthen(plain, id)).toBe(plain);
    const turns = setAppears(plain, id, { id: 'turns' });
    // Two parts of 1.2 s and two words of 0.35 s.
    expect(enoughOf(turns, id)).toBe(114);
    expect(lengthen(turns, id)).toBe(turns);
    const more = setTitle(turns, id, { text: 'a b c d\n\ne\n\nf' });
    expect(main(lengthen(more, id))[0]!.lasts).toBe(234);
    expect(enoughOf(split(more, id, 60), id)).toBeUndefined();
    expect(enoughFor('grow', { kind: 'title', text: 'x', style: 'title' }, CARDS.title, 'wide')).toBeUndefined();
    // All of the frame goes by twice, but for the 80 under the lowest of its words, at 4 s to a height of it.
    expect(enoughFor('roll', { kind: 'title', text: 'x', style: 'title' }, CARDS.title, 'wide')).toBe(Math.ceil(((1080 + 1000) / 1080) * 120)); // prettier-ignore
  });
  it('ends the video with the credits, whatever is put in after it', () => {
    const { project, long: video } = files();
    let next = addCard(add(project, 'n2', { media: video }), 'credits', 0);
    next = addCard(next, 'list', 0);
    expect(styles(next)).toBe('video list credits');
    next = add(next, 'n2', { media: video });
    expect(styles(next)).toBe('video video list credits');
    const [, one, list, credits] = main(next);
    expect(list!.at).toBeGreaterThan(one!.at + 200);
    expect(credits!.at).toBeGreaterThan(list!.at + 60);
    expect(styles(add(addCard(newProject(), 'list', 0), 'n2', { text: 'x', style: 'title' }))).toBe('title list');
  });
  it('is offered by a pack that was made before it was', () => {
    const packed: Project = { ...newProject(), pack: { ...USUAL_PACK, cards: { title: { text: 'x' } } } };
    expect(cardsIn(packed)).toEqual(['title', 'list', 'ticker', ...Object.keys(MORE)]);
    expect(styles(addCard(packed, 'list', 0))).toBe('list');
  });
});
