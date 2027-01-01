/**
 * Packs changed at random, as `fuzz.test.ts` changes projects: every rule is held after each change, and each can be gone
 * back on, opened again as it was written, and put on a project. A failing seed says its number and does it again.
 */
import { isDeepStrictEqual } from 'node:util';
import { expect, it, vi } from 'vitest';
import { briefFor, readAnswer } from '../src/core/brief';
import { cardOf, saidBy, type Card, type Title } from '../src/core/cards';
import { wear } from '../src/core/dress';
import { addCard, idOf } from '../src/core/edits';
import { did, historyOf, undone } from '../src/core/history';
import { gradeBy, GRADE_IDS } from '../src/core/grading';
import { layOut } from '../src/core/lines';
import { SHAPES } from '../src/core/look';
import type { Colour, Packed } from '../src/core/pack';
import * as outline from '../src/core/outline';
import * as packing from '../src/core/packing';
import { newProject, USUAL_TRANSITION } from '../src/core/project';
import { readPack, writePack } from '../src/core/reading';
import { LOOKS } from '../src/looks/looks';
import { between, oneOf, randomFrom, timeFor, type Random } from './random';
import { broken, brokenLook, frozen } from './rules';

const [first, last = first] = (process.env.FUZZ_SEEDS ?? '1-150').split('-').map(Number) as [number, number?];
vi.setConfig({ testTimeout: timeFor(first, last) });
const STEPS = 40;
const WORDS = ['', 'Two days', 'a\nb', 'x'.repeat(700), '\u{1F600}'.repeat(300), 'שלום'];
const INKS = ['paper', 'ink', 'accent', 'second', 'subject', 'red' as Colour] as const;
const KNOWN = { transitions: ['Fade', 'WhipPan', 'InkBleed'], effects: ['Grain', 'Blur'] };
const known = { transitions: [], effects: [], ...Object.fromEntries(Object.entries(KNOWN).map(([kind, all]) => [kind, all.map((id) => ({ id, name: id, settings: '' }))])) }; // prettier-ignore

/** The plan of a pack changed in one way, which mostly has one from the first of these on. */
function plannedBy({ plan = outline.STANDARD }: Packed, random: Random) {
  const i = between(random, -1, plan.length);
  const change = oneOf(random, [{ name: oneOf(random, WORDS) }, { says: oneOf(random, WORDS) }, { seconds: between(random, -5, 200) + random() }, { seconds: NaN }]); // prettier-ignore
  const next = oneOf(random, [
    () => outline.addPlanned(plan, oneOf(random, outline.KINDS_IN_ORDER)),
    () => outline.dropPlanned(plan, i),
    () => outline.shiftPlanned(plan, i, oneOf(random, [-1, 1] as const)),
    () => outline.changePlanned(plan, i, change),
  ])();
  return random() < 0.1 ? undefined : next;
}

function edit(pack: Packed, random: Random): readonly [name: string, next: Packed] {
  const cards = Object.keys(packing.cardsOf(pack));
  const id = oneOf(random, [...cards, 'none']);
  const kind = oneOf(random, ['transitions', 'effects'] as const);
  const its = oneOf(random, KNOWN[kind]);
  const by = oneOf(random, [-1, 1] as const);
  const words = oneOf(random, WORDS);
  const file = oneOf(random, ['', 'n99', ...pack.media.map((one) => one.id)]);
  const roll = random();
  if (roll < 0.4) {
    const shape = oneOf(random, SHAPES);
    const card = cardOf({ style: id }, pack);
    const of = oneOf(random, ['marks', 'lines', 'picture'] as const);
    const part: packing.Part = of === 'picture' ? { of } : { of, at: between(random, 0, 12) };
    const far = () => between(random, -400, 400) * (random() < 0.1 ? 10 : 1) + random();
    const box = packing.boxesIn(card, part)?.[shape];
    const ways: [string, (card: Card) => Card][] = [
      ['drag', (card) => (box ? packing.place(card, part, shape, packing.moved(box, far(), far(), shape)) : card)],
      ['draw', (card) => (box ? packing.place(card, part, shape, packing.sized(box, far(), far(), shape, random() < 0.5, random() < 0.5)) : card)], // prettier-ignore
      ['spread', (card) => packing.spread(card, part, shape)],
      ['raise', (card) => packing.raise(card, part, by)],
      ['dropPart', (card) => packing.dropPart(card, part)],
      ['addPart', (card) => packing.addPart(card, of)?.card ?? card],
      ['ground', (card) => ({ ...card, ground: oneOf(random, INKS) })],
      ['restyle', (card) => packing.restyle(card, part, of === 'marks' ? { colour: oneOf(random, INKS), edge: random() < 0.5 ? undefined : oneOf(random, INKS) } : oneOf(random, [{ most: between(random, 0, 500) }, { least: between(random, 0, 500) }, { says: words }, { block: undefined }, { font: 'label' }, { across: 'right' }, { across: 'centre' }, { middle: true }, { middle: undefined }, { name: 'topic' }, { name: packing.newWords(card) }]))], // prettier-ignore
    ];
    const [name, way] = oneOf(random, ways);
    return [name, packing.setCard(pack, id, way)];
  }
  const ways: [string, () => Packed][] = [
    ['name', () => packing.setName(pack, words)],
    ['colour', () => packing.setColour(pack, oneOf(random, INKS.slice(0, 5)), oneOf(random, ['#123456', '#fff']))],
    ['font', () => packing.setFont(pack, oneOf(random, ['heading', 'body', 'label'] as const), file)],
    ['always', () => packing.setAlways(pack, oneOf(random, ['name', 'series', 'no name']), words)],
    ['offer', () => packing.offer(pack, kind, its, random() < 0.7)],
    ['offerAll', () => packing.offerAll(pack, kind, random() < 0.4)],
    ['shift', () => packing.shift(pack, kind, its, by)],
    [
      'shift',
      () =>
        packing.shift(pack, 'transitions', oneOf(random, [its, ...(pack.transitions ?? []).map(({ id }) => id)]), by),
    ],
    ['settings', () => packing.setSettings(pack, kind, its, { blur: random() })],
    ['joins', () => packing.setJoins(pack, { [oneOf(random, ['shots', 'cards'] as const)]: oneOf(random, [undefined, 0, 12, 150, 151, -1, 0.5]) })], // prettier-ignore
    ['follows', () => packing.setFollows(pack, oneOf(random, ['', 'box', 'arrive', 'nothing']))],
    ['across', () => packing.setAcross(pack, oneOf(random, ['left', 'centre', 'right'] as const))],
    ['grade', () => packing.setGrade(pack, oneOf(random, [undefined, { ...gradeBy(oneOf(random, GRADE_IDS)), strength: random() }, { ...gradeBy('warm'), strength: 2 }]))], // prettier-ignore
    ['plan', () => packing.setPlan(pack, plannedBy(pack, random))],
    ['addFile', () => packing.addFile(pack, { kind: oneOf(random, ['font', 'image'] as const), name: words, lasts: 0, width: 9, height: 9, heard: false })], // prettier-ignore
    ['renameFile', () => packing.renameFile(pack, file, words)],
    ['dropFile', () => packing.dropFile(pack, file)],
    ['addCard', () => packing.addCard(pack, oneOf(random, [undefined, 'title', 'strip'] as const)).pack],
    ['dropCard', () => (random() < 0.4 ? packing.dropCard(pack, id) : pack)],
    [
      'start',
      () =>
        packing.setStart(
          pack,
          id,
          oneOf(random, [
            { text: words },
            { picture: file },
            { appears: { id: oneOf(random, ['pop', 'roll', 'wave']) } },
            { leaves: { id: oneOf(random, ['pop', 'bounce', 'type']) } },
            { appears: 'none' },
          ]),
        ),
    ],
    ['plain', () => packing.plainCard(pack, id)],
  ];
  const [name, way] = oneOf(random, ways);
  return [name, way()];
}

const wide = (text: string) => [...text].length * 0.6;
/** What is wrong with a pack, worked out by the rules of a project that has it on. */
function wrongWith(pack: Packed, random: Random): string | undefined {
  const looks = Object.values(pack.cards ?? {}).flatMap(({ look }) => (look ? brokenLook(look) : []));
  if (looks.length) return looks[0];
  if (new Set(pack.media.map(({ id }) => id)).size < pack.media.length) return 'two files go by one id';
  // The rest takes long, and what is wrong once is mostly still so a few changes on.
  if (random() < 0.7) return undefined;
  const text = writePack(pack);
  const read = readPack(JSON.parse(text));
  if (!('pack' in read) || read.problems.length || !isDeepStrictEqual(read.pack, pack)) return 'it is not read as it was written'; // prettier-ignore
  const styles = Object.keys(packing.cardsOf(pack));
  if (styles.length > 20) return 'there are too many cards';
  if (!styles.length || random() < 0.5) return undefined;
  const style = oneOf(random, styles);
  const worn = wear(newProject('tall'), pack, Object.fromEntries(pack.media.map(({ id }, i) => [id, `n${50 + i}`])));
  const project = addCard(worn, style, 0);
  if (project === worn) return `the card ${style} cannot be put in`;
  const its = broken(project)[0];
  if (its) return its;
  const { what } = project.layers.flatMap(({ items }) => items).find(({ id }) => id === idOf(project))!;
  // However small its box, the words are in it.
  const card = cardOf(what as Title, project.pack);
  const all = 'word '.repeat(100);
  for (const line of card.lines) {
    const said = saidBy(line, { ...(what as Title), text: all, words: { [line.name]: all } }, pack);
    const [, , width, height] = line.at[oneOf(random, SHAPES)];
    const laid = layOut(said, { width, height, most: line.most, least: line.least, leading: 1.3 }, wide);
    if (laid.lines.length * laid.size * 1.3 > height + 1e-6) return `words go out of their box, on ${style}`;
  }
  // Asked for, it is given back as it is.
  const brief = briefFor(pack, '', known);
  const answer = readAnswer(brief.slice(brief.lastIndexOf('now:')), pack, known);
  if ('refused' in answer || answer.problems.length) return `its own brief is not read: ${JSON.stringify(answer).slice(0, 300)}`; // prettier-ignore
  return undefined;
}

it(`goes on being a pack through ${STEPS} changes at random, from seeds ${first} to ${last}`, () => {
  const made = new Map<string, number>();
  for (let seed = first; seed <= last; seed++) {
    const random = randomFrom(seed);
    // One in four begins as a look that comes with Cutup, with what is known here in place of what that offers.
    const look = seed % 4 ? undefined : LOOKS[(seed / 4) % LOOKS.length]!.pack;
    const start = frozen(look ? { ...look, transitions: [USUAL_TRANSITION], effects: [] } : packing.newPack('mine', 'Mine')); // prettier-ignore
    let history = historyOf(start);
    const names: string[] = [];
    for (let step = 0; step < STEPS; step++) {
      const pack = history.now;
      const [name, next] = edit(pack, random);
      names.push(name);
      if (next === pack) continue;
      frozen(next);
      const wrong = isDeepStrictEqual(next, pack) ? 'it is another, and the same' : wrongWith(next, random);
      if (wrong) expect.fail(`Seed ${seed}: ${wrong}.\n${names.slice(-12).join('\n')}`);
      made.set(name, (made.get(name) ?? 0) + 1);
      history = did(history, next);
      if (random() < 0.1 && undone(history).now !== pack) expect.fail(`Seed ${seed}: undoing did not bring it back.`);
    }
    while (history.past.length) history = undone(history);
    if (history.now !== start) expect.fail(`Seed ${seed}: all the way back is not where it began.`);
  }
  if (last - first >= 100) {
    const all = 'drag draw spread raise dropPart addPart ground restyle name colour font always offer offerAll shift settings joins follows across addFile renameFile dropFile addCard dropCard start plain'; // prettier-ignore
    for (const name of all.split(' ')) expect(made.get(name) ?? 0, name).toBeGreaterThan(5);
  }
});
