/** The text that asks for a pack, and what comes back, which can be wrong anywhere. */
import { describe, expect, it } from 'vitest';
import { cardOf, startOf } from '../src/core/cards';
import { briefFor, readAnswer, type AllKnown } from '../src/core/brief';
import * as packing from '../src/core/packing';
import type { Media } from '../src/core/project';
import { readPack, writePack } from '../src/core/reading';
import { randomFrom } from './random';

const known: AllKnown = {
  transitions: [
    { id: 'Fade', name: 'Fade', settings: '' },
    { id: 'WhipPan', name: 'Whip pan', settings: 'blur from 0 to 1' },
  ],
  effects: [{ id: 'Grain', name: 'Film grain', settings: '' }],
};
const media = (kind: Media['kind'], name: string): Omit<Media, 'id'> => ({ kind, name, lasts: 0, width: 9, height: 9, heard: false }); // prettier-ignore
const pack = [media('font', 'Serif.ttf'), media('image', 'leaf.png')].reduce(
  packing.addFile,
  packing.newPack('mine', 'Mine'),
);
const read = (answer: unknown) => {
  const got = readAnswer(typeof answer === 'string' ? answer : JSON.stringify(answer), pack, known);
  if ('refused' in got) throw new Error(got.refused);
  return got;
};
const at = { wide: [0, 0, 900, 200], square: [0, 0, 900, 200], portrait: [0, 0, 900, 200], tall: [0, 400, 900, 200] };
const look = { name: 'Quote', marks: [], lines: [{ name: 'text', font: 'body', most: 80, least: 30, colour: 'ink', at }], asks: {} }; // prettier-ignore

describe('the text to copy', () => {
  const text = briefFor(pack, 'Like an old newspaper.', known);
  it('says what is wanted, what there is to use, and what the pack is now', () => {
    for (const one of [
      'Like an old newspaper.',
      '"Serif.ttf"',
      '"leaf.png"',
      'WhipPan: Whip pan. Settings: blur from 0 to 1',
      'Grain: Film grain',
      'tall 1080 x 1920',
    ])
      // prettier-ignore
      expect(text).toContain(one);
    expect(briefFor(pack, ' ', known)).toContain('Something plain and easy to read.');
  });
  it('has a pack in it that is read as the very same', () => {
    const same = read(text.slice(text.lastIndexOf('now:')));
    expect(same.problems).toEqual([]);
    for (const style of ['title', 'credits', 'strip'])
      expect({ text: startOf(style, same.pack).text, ...cardOf({ style }, same.pack) }).toEqual(
        cardOf({ style }, pack),
      );
    expect({ ...same.pack, cards: undefined }).toEqual({ ...pack, cards: undefined });
    // How long things take is in it only where the pack says so.
    const timed = packing.setJoins(pack, { shots: 0, cards: 20 });
    expect(text).not.toContain('"joins":{');
    expect(briefFor(timed, '', known)).toContain('"joins":{"shots":0,"cards":20}');
    expect(text).toContain('of which there are 30 in a second, from 0, which is a cut, to 150');
  });
});

describe('an answer', () => {
  it('is found in whatever is round it, and changes only what it says', () => {
    const { pack: next, problems } = read(`Here {it} is, with "one" thing:\n\`\`\`json\n{"colours":{"ink":"#ABCDEF"},"name":" News "}\n\`\`\`\nEnjoy {}.`); // prettier-ignore
    expect(problems).toEqual([]);
    expect(next).toEqual({ ...pack, colours: { ...pack.colours, ink: '#abcdef' }, from: { ...pack.from, name: 'News' } }); // prettier-ignore
  });
  it('has files by their names, and transitions by theirs', () => {
    const { pack: next, problems } = read({
      ...{ fonts: { heading: 'Serif.ttf' }, always: { series: 'Daily', name: '' } },
      cards: { quote: { text: 'So', picture: 'leaf.png', look }, title: { text: 'New' } },
      ...{
        transitions: [{ id: 'whip-pan', settings: { blur: 0.1 } }, 'Fade', { id: 'Fade' }],
        effects: ['Film grain'],
      },
    });
    expect(problems).toEqual([]);
    expect([next.fonts, next.always]).toEqual([{ heading: 'n1001' }, { series: 'Daily' }]);
    expect(Object.keys(next.cards!)).toEqual(['title', 'credits', 'strip', 'captions', 'list', 'ticker', 'quote']);
    expect(next.cards!.quote).toEqual({ text: 'So', picture: 'n1002', look });
    expect(next.cards!.title).toEqual({ text: 'New' });
    expect(next.transitions).toEqual([{ id: 'WhipPan', settings: { blur: 0.1 } }, { id: 'Fade', settings: {} }]); // prettier-ignore
    expect(next.effects).toEqual([{ id: 'Grain', settings: {} }]);
    expect(readPack(JSON.parse(writePack(next)))).toEqual({ pack: next, problems: [] });
  });
  it('says how long shots and cards take, each by itself, and which is to be as usual', () => {
    const had = packing.setJoins(pack, { shots: 15, cards: 20 });
    const joins = (joins: unknown) => {
      const got = readAnswer(JSON.stringify({ joins }), had, known);
      return 'pack' in got ? [got.pack.joins, got.problems] : [];
    };
    expect(joins({ cards: 0 })).toEqual([{ shots: 15, cards: 0 }, []]);
    expect(joins({ shots: null })).toStrictEqual([{ cards: 20 }, []]);
    expect(joins({ shots: null, cards: null })).toEqual([undefined, []]);
    expect(joins({ shots: '15', cards: 151, words: 3 })).toEqual([{ shots: 15, cards: 20 }, ['How long shots take could not be read.', 'How long cards take could not be read.', 'How long words take could not be read.']]); // prettier-ignore
    expect(joins(4)).toEqual([{ shots: 15, cards: 20 }, ['The joins could not be read.']]);
    // One that says nothing of them leaves them as they were.
    expect(readAnswer('{"name":"x"}', had, known)).toMatchObject({ pack: { joins: { shots: 15, cards: 20 } } });
  });
  it('is read without what is wrong in it, all of which is named', () => {
    const { pack: next, problems } = read({
      ...{ logo: 'x', colours: { ink: 'navy', sky: '#ffffff' }, fonts: { body: 'Arial' }, always: { name: 4 } },
      cards: { title: { text: 'New', look: { lines: 4 } }, 'two words': { look }, plain: { text: 'x' }, strip: { picture: 'x.png' } }, // prettier-ignore
      ...{ transitions: 'all', effects: ['Sparkle', 7] },
    });
    expect(problems).toEqual([
      'logo is no part of a pack.',
      'The colour ink could not be read.',
      'The colour sky could not be read.',
      'The font for body is not in the pack.',
      'What the card title looks like could not be read.',
      'The card two words could not be read.',
      'The card plain could not be read.',
      'The picture of the card strip is not in the pack.',
      'The words name could not be read.',
      'The transitions could not be read.',
      'Sparkle is not known here.',
      'Number 2 of the effects is not known here.',
    ]);
    expect(next).toEqual({ ...pack, cards: { ...pack.cards, title: { text: 'New' } }, effects: [] });
  });
  it('says how the words of a card come and leave, keeps what it does not say, and names what cannot be', () => {
    const had = packing.setStart(pack, 'title', { appears: { id: 'pop' }, leaves: { id: 'wipe' } });
    const title = (title: object) => {
      const got = readAnswer(JSON.stringify({ cards: { title } }), had, known);
      if (!('pack' in got)) throw new Error(got.refused);
      const { appears, leaves } = got.pack.cards!.title!;
      return [appears?.id, leaves?.id, got.problems];
    };
    expect(title({ text: 'x' })).toEqual(['pop', 'wipe', []]);
    expect(title({ appears: null, leaves: { id: 'fade', by: 'all', lasts: 9 } })).toEqual([undefined, 'fade', []]);
    expect(title({ appears: { id: 'explode' }, leaves: { id: 'bounce' } })).toEqual(['pop', 'wipe', ['How the words of the card title come on could not be read.', 'How the words of the card title leave could not be read.']]); // prettier-ignore
    expect(briefFor(had, 'x', known)).toContain('"leaves":');
  });
  it('leaves the look a card had where the new one is no good', () => {
    const had = { ...pack, cards: { title: { text: 'x', look: { ...cardOf({ style: 'title' }, undefined), name: 'Mine' } } } }; // prettier-ignore
    const got = readAnswer('{"cards":{"title":{"look":{}}}}', had, known);
    expect('pack' in got && got.pack.cards!.title!.look!.name).toBe('Mine');
  });
  it('is refused in words where there is none in it, or not the whole of one', () => {
    for (const odd of ['', 'Sorry, no.', '{}', '{"version":1}', '[1]', '{'.repeat(9000), 'x'.repeat(500_000)])
      expect(readAnswer(odd, pack, known)).toEqual({ refused: expect.stringMatching(/^There is no pack/) as string });
    const whole = JSON.stringify({ colours: { ink: '#000000' }, cards: { quote: { text: '}', look } } });
    expect(readAnswer(whole.slice(0, -1), pack, known)).toEqual({
      refused: 'The answer is not all there. Copy the whole of it, to its last brace.',
    });
  });
  it('comes to a pack that can be opened, whatever is wrong with it', () => {
    const good = JSON.stringify({ name: 'x', fonts: { body: 'n1001' }, cards: { quote: { text: 'So', look }, title: { look: cardOf({ style: 'title' }, undefined) } }, transitions: [{ id: 'Fade' }] }); // prettier-ignore
    let opened = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const random = randomFrom(seed);
      // A number, a word or a bracket becomes something else, a few times over.
      const parts = good.split(/([-\d]+|"\w+"|[[\]{}])/);
      for (let i = 0; i < 4; i++) parts[Math.floor(random() * parts.length)] = ['-1e9', 'null', '"x"', '[]', '{}', '"__proto__"', ''][Math.floor(random() * 7)]!; // prettier-ignore
      const got = readAnswer(parts.join(''), pack, known);
      if ('refused' in got) continue;
      opened++;
      expect(readPack(JSON.parse(writePack(got.pack))), `seed ${seed}`).toEqual({ pack: got.pack, problems: [] });
    }
    expect(opened).toBeGreaterThan(100);
  });
});
