/** The looks that come with Cutup: that each is a whole pack, that nothing on its cards is hard to read, and what they need is here. */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CARD_IDS, cardOf, type Box } from '../src/core/cards';
import { wear } from '../src/core/dress';
import { setPack } from '../src/core/edits';
import { SHAPES } from '../src/core/look';
import { USUAL_PACK, type Packed } from '../src/core/pack';
import { contrast } from '../src/core/packing';
import { newProject, type Project } from '../src/core/project';
import { readPack, writePack } from '../src/core/reading';
import { EFFECTS } from '../src/draw/effects';
import { TRANSITIONS } from '../src/draw/transitions';
import { FONT_FILES } from '../src/looks/fonts';
import { LOOKS } from '../src/looks/looks';
import { broken } from './rules';

const packs = LOOKS.map(({ pack }) => pack);
const ready = ({ media }: Packed, from: number) => Object.fromEntries(media.map(({ id }, i) => [id, `n${from + i}`]));

it('those there are go by ids that are kept once given out', () => {
  expect(packs.map(({ from }) => [from.id, from.name])).toEqual([['ready-playbill', 'Playbill'], ['ready-blueprint', 'Blueprint'], ['ready-margin', 'Margin']]); // prettier-ignore
});

describe.each(packs.map((pack) => [pack.from.name, pack] as const))('%s', (_, pack) => {
  it('is the same once it is written and read again, with nothing left out', () => {
    expect(readPack(JSON.parse(writePack(pack)))).toEqual({ pack, problems: [] });
  });

  it('has every card there is, and transitions and effects that are known here, set within their limits', () => {
    expect(Object.keys(pack.cards!).sort()).toEqual([...CARD_IDS].sort());
    for (const [all, known] of [
      [pack.transitions!, TRANSITIONS],
      [pack.effects!, EFFECTS],
    ] as const) {
      expect(all.length).toBeGreaterThan(3);
      expect(new Set(all.map(({ id }) => id)).size).toBe(all.length);
      for (const { id, settings } of all) {
        const its = known.get(id);
        expect(its, id).toBeDefined();
        for (const [name, value] of Object.entries(settings)) {
          const setting = its!.settings.find(({ keys }) => keys.includes(name));
          expect(setting, `${id} ${name}`).toBeDefined();
          expect(value).toBeGreaterThanOrEqual(setting!.least);
          expect(value).toBeLessThanOrEqual(setting!.most);
        }
      }
    }
  });

  it('has words that can be read on whatever is behind them, in every shape', () => {
    const inside = ([x, y, w, h]: Box, [x2, y2, w2, h2]: Box) => x >= x2 && y >= y2 && x + w <= x2 + w2 && y + h <= y2 + h2; // prettier-ignore
    for (const style of CARD_IDS)
      for (const shape of SHAPES) {
        const { ground, marks, lines } = cardOf({ style }, pack);
        for (const { name, colour, block, at } of lines) {
          const behind = block ?? marks.findLast((mark) => inside(at[shape], mark.at[shape]))?.colour ?? ground;
          expect(behind, `${style} ${name} ${shape} has nothing behind it`).toBeDefined();
          expect(contrast(pack.colours[colour], pack.colours[behind!]), `${style} ${name} ${shape}`).toBeGreaterThan(4.5); // prettier-ignore
        }
      }
  });

  it('has a name strip that lies clear of the captions, so that both can be there at once', () => {
    const [strip, captions] = [cardOf({ style: 'strip' }, pack), cardOf({ style: 'captions' }, pack)];
    for (const shape of SHAPES) {
      const ends = Math.max(...strip.marks.map(({ at }) => at[shape][1] + at[shape][3]));
      expect(ends).toBeLessThanOrEqual(captions.lines[0]!.at[shape][1]);
    }
  });

  it('is put on a project that breaks no rule by it', () => {
    const worn = wear(newProject(), pack, ready(pack, 20));
    expect(worn.pack!.from).toMatchObject({ id: pack.from.id, made: 1 });
    expect(Object.keys(worn.pack!.fonts)).toHaveLength(3);
    expect(broken(worn)).toEqual([]);
  });
});

it('every font is here, is asked for by a look, and says whose it is', () => {
  const asked = [...new Set(packs.flatMap(({ media }) => media.map(({ name }) => name)))].sort();
  expect(asked).toEqual([...FONT_FILES].sort());
  expect(asked).toEqual(readdirSync('src/looks/fonts').sort());
  const licences = readFileSync('public/licences.txt', 'utf8');
  for (const name of asked)
    expect(licences).toContain(name.replace(/[-.].*$/, '').replace(/(?<=[a-z])(?=[A-Z])/g, ' '));
});

it('what was typed on one goes along to the next, and what a pack of one’s own says does not', () => {
  const [first, second] = packs as [Packed, Packed];
  const own: Packed = { ...first, from: { ...first.from, id: 'my-own' }, always: { series: 'Mine' } };
  const typed = (project: Project) => setPack(project, { always: { name: 'Ada' } });
  const always = (project: Project) => project.pack!.always;
  const one = typed(wear(newProject(), first, ready(first, 1)));
  expect(always(one)).toEqual({ name: 'Ada' });
  expect(always(wear(one, second, ready(second, 9)))).toEqual({ name: 'Ada' });
  expect(always(wear(one, own, ready(own, 9)))).toEqual({ name: 'Ada', series: 'Mine' });
  expect(always(wear(wear(newProject(), own, ready(own, 1)), first, ready(first, 9)))).toEqual({});
  expect(USUAL_PACK.always).toEqual({});
});
