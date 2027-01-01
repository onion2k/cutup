/**
 * Every change to a pack, each from one to a new one, as `edits.ts` has those of a project. What cannot be done gives back
 * the very pack it was given. A card is only ever made one that `look.ts` would read again, so that nothing is made here that
 * could not be opened. No project is changed by any of it: one that has the pack on goes by a copy, until it is updated.
 */
import { canLeave, comes, USUAL_COMING } from './appearing';
import {
  ALWAYS,
  CAPTIONS,
  CARDS,
  cardOf,
  startOf,
  type Box,
  type Boxes,
  type Card,
  type Line,
  type Mark,
} from './cards';
import { followBy } from './following';
import { isGrade } from './grading';
import { LEAST_BOX, lookFrom, MOST_PARTS, SHAPES } from './look';
import {
  isColour,
  joinsFrom,
  MOST_CARDS,
  MOST_LOOKS,
  nextId,
  USUAL_PACK,
  wordsFrom,
  type CardStart,
  type Colour,
  type Font,
  type Joins,
  type Packed,
  type Planned,
} from './pack';
import { planFrom } from './outline';
import { USUAL_ACROSS } from './sitting';
import {
  cutShort,
  FRAMES,
  MOST_MEDIA,
  USUAL_TRANSITION,
  type Across,
  type Appearing,
  type FrameId,
  type Graded,
  type Look,
  type Media,
} from './project';

/** Something on a card: one of its marks or lines, by which it is, or its picture. */
export type Part = { readonly of: 'marks' | 'lines'; readonly at: number } | { readonly of: 'picture' };
/** What a pack has several of, in order. */
export type Kind = 'transitions' | 'effects';

/** A pack made from nothing: the cards there are, in the usual colours, and a fade. `id` is one that no other has. */
export const newPack = (id: string, name: string): Packed => ({
  ...USUAL_PACK,
  from: { id, name: name.slice(0, 200), made: 1, files: {} },
  cards: Object.fromEntries(Object.entries(CARDS).map(([style, { text }]) => [style, { text }])),
  transitions: [USUAL_TRANSITION],
  effects: [],
  media: [],
});
/** One that is to be kept, by which a project that goes by it can tell that it has changed. */
export const madeAgain = (pack: Packed): Packed => ({ ...pack, from: { ...pack.from, made: pack.from.made + 1 } });

/** The same with one thing less. */
export const without = <T extends object, K extends keyof T>(all: T, key: K): Omit<T, K> => {
  const rest = { ...all };
  delete rest[key];
  return rest;
};
const sameAs = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** The new one, or the old where nothing in it differs. */
const but = (pack: Packed, changes: Partial<Packed>): Packed => {
  const next = { ...pack, ...changes };
  return sameAs(next, pack) ? pack : next;
};

export const setName = (pack: Packed, name: string): Packed =>
  but(pack, { from: { ...pack.from, name: name.slice(0, 200) } });
export const setColour = (pack: Packed, of: Colour, to: string): Packed =>
  isColour(to) ? but(pack, { colours: { ...pack.colours, [of]: to } }) : pack;
/** `media` is the id of a font of the pack, or nothing at all for the device's own. */
export function setFont(pack: Packed, of: Font, media: string): Packed {
  if (media && !has(pack, media, 'font')) return pack;
  return but(pack, { fonts: media ? { ...pack.fonts, [of]: media } : without(pack.fonts, of) });
}
export const setAlways = (pack: Packed, name: string, text: string): Packed =>
  but(pack, { always: wordsFrom({ ...pack.always, [name]: text }) });
const has = ({ media }: Packed, id: string, kind: Media['kind']) => media.some((one) => one.id === id && one.kind === kind); // prettier-ignore

/** Has the pack offer one more, at the end, or no longer. */
export function offer(pack: Packed, kind: Kind, id: string, is: boolean): Packed {
  const all = pack[kind] ?? [];
  if (all.some((one) => one.id === id) === is || (is && all.length >= MOST_LOOKS)) return pack;
  return but(pack, { [kind]: is ? [...all, { id, settings: {} }] : all.filter((one) => one.id !== id) });
}
/** Has it offer just what it says, beginning with these, or all there is. */
export const offerAll = (pack: Packed, kind: Kind, is: boolean, first: readonly Look[] = []): Packed => {
  const { [kind]: now, ...rest } = pack;
  if (is === !now) return pack;
  return is ? rest : { ...pack, [kind]: first };
};
/** One place nearer the front or the back. The first transition is the usual one. */
export function shift(pack: Packed, kind: Kind, id: string, by: -1 | 1): Packed {
  const all = [...(pack[kind] ?? [])];
  const i = all.findIndex((one) => one.id === id);
  const other = all[i + by];
  if (i < 0 || !other) return pack;
  [all[i], all[i + by]] = [other, all[i]!];
  return but(pack, { [kind]: all });
}
/** Some of the settings that one comes with. */
export const setSettings = (pack: Packed, kind: Kind, id: string, settings: Look['settings']): Packed =>
  Object.values(settings).every(Number.isFinite) && pack[kind]
    ? but(pack, { [kind]: pack[kind].map((one) => (one.id === id ? { ...one, settings: { ...one.settings, ...settings } } : one)) }) // prettier-ignore
    : pack;

/**
 * For how many frames shots, or a card and what is beside it, become each other. One that is set to nothing at all is as usual
 * again. A pack that says neither is as one that never did.
 */
export function setJoins(pack: Packed, changes: { readonly [key in keyof Joins]?: Joins[key] | undefined }): Packed {
  const [was, wanted] = [pack.joins ?? {}, { ...pack.joins, ...changes }];
  const joins = joinsFrom(wanted);
  // One that could not be read again would be lost by it, and with it what was there before.
  if (wanted.shots !== joins?.shots || wanted.cards !== joins?.cards) return pack;
  if (was.shots === joins?.shots && was.cards === joins?.cards) return pack;
  return joins ? { ...pack, joins } : without(pack, 'joins');
}

/** How the captions of a video that has it on go by what is said, or by nothing at all as they are without. */
export function setFollows(pack: Packed, id: string): Packed {
  if (id && !followBy(id)) return pack;
  return id ? but(pack, { follows: id }) : pack.follows === undefined ? pack : without(pack, 'follows');
}

/** How the lines of its captions lie. As they do without a pack is said by nothing. */
export function setAcross(pack: Packed, across: Across): Packed {
  if (across === (pack.across ?? USUAL_ACROSS)) return pack;
  return across === USUAL_ACROSS ? without(pack, 'across') : but(pack, { across });
}

/** What a video with it is made of, or what is usual. */
export function setPlan(pack: Packed, to: readonly Planned[] | undefined): Packed {
  const plan = planFrom(to);
  return plan ? but(pack, { plan }) : pack.plan === undefined ? pack : without(pack, 'plan');
}

/** The look over the pictures of a video that has it on, or none. */
export function setGrade(pack: Packed, to: Graded | undefined): Packed {
  if (!to) return pack.grade === undefined ? pack : without(pack, 'grade');
  return isGrade(to) ? but(pack, { grade: to }) : pack;
}

/** Adds a file by the id that `nextId` gives, so that whoever asked has it at hand by then. */
export function addFile(pack: Packed, media: Omit<Media, 'id'>): Packed {
  if (pack.media.length >= MOST_MEDIA) return pack;
  return { ...pack, media: [...pack.media, { ...media, name: media.name.slice(0, 200), id: nextId(pack) }] };
}
export const renameFile = (pack: Packed, id: string, name: string): Packed =>
  but(pack, { media: pack.media.map((one) => (one.id === id ? { ...one, name: name.slice(0, 200) } : one)) });
/** Takes a file out, and off whatever it was on. */
export function dropFile(pack: Packed, id: string): Packed {
  if (!pack.media.some((one) => one.id === id)) return pack;
  const bare = ({ picture, ...rest }: CardStart) => (picture && picture !== id ? { ...rest, picture } : rest);
  return {
    ...pack,
    media: pack.media.filter((one) => one.id !== id),
    fonts: Object.fromEntries(Object.entries(pack.fonts).filter(([, media]) => media !== id)),
    ...(pack.cards ? { cards: Object.fromEntries(Object.entries(pack.cards).map(([style, one]) => [style, bare(one)])) } : {}), // prettier-ignore
  };
}

/** The cards of a pack. One that says nothing of them has those that are here. */
export const cardsOf = ({ cards }: Packed): Readonly<Record<string, CardStart>> =>
  cards ?? Object.fromEntries(Object.entries(CARDS).map(([style, { text }]) => [style, { text }]));
/** Has one of the cards that are here again, or a new one, which begins as a title does. It gives its name as well. */
export function addCard(pack: Packed, style?: keyof typeof CARDS): { readonly pack: Packed; readonly id: string } {
  const all = cardsOf(pack);
  const names = Object.keys(all);
  if (names.length >= MOST_CARDS || (style && names.includes(style))) return { pack, id: '' };
  if (style) return { pack: { ...pack, cards: { ...all, [style]: startOf(style, undefined) } }, id: style };
  let nth = 1;
  while (names.includes(`card${nth}`)) nth++;
  const id = `card${nth}`;
  const look = lookFrom({ ...cardOf({ style: 'title' }, pack), name: `Card ${nth}` }, id, []);
  const start: CardStart = { text: 'Your words', ...(look ? { look } : {}) };
  return { pack: { ...pack, cards: { ...all, [id]: start } }, id };
}
export function dropCard(pack: Packed, id: string): Packed {
  const all = cardsOf(pack);
  return Object.hasOwn(all, id) ? { ...pack, cards: without(all, id) } : pack;
}
/** What it says as it is put in, and with which picture, which is the id of an image of the pack or nothing at all. */
export function setStart(
  pack: Packed,
  id: string,
  changes: {
    readonly text?: string;
    readonly picture?: string;
    /** `none` has them there at once, or to the end. */
    readonly appears?: Partial<Appearing> | 'none';
    readonly leaves?: Partial<Appearing> | 'none';
  },
): Packed {
  // prettier-ignore
  const all = cardsOf(pack);
  const was = Object.hasOwn(all, id) ? all[id]! : undefined;
  if (!was || (changes.picture && !has(pack, changes.picture, 'image'))) return pack;
  const { picture } = changes;
  // What is there stays in its order, or one that was changed to what it was would be taken for another.
  const said = { ...was, text: cutShort(changes.text ?? was.text), ...(picture ? { picture } : {}) };
  const next = picture === '' ? without(said, 'picture') : said;
  return but(pack, {
    cards: {
      ...all,
      [id]: id === CAPTIONS ? next : animated(animated(next, 'appears', changes.appears), 'leaves', changes.leaves),
    },
  });
}
/** With its words coming on so, or leaving so. What cannot be is left as it was. */
function animated(
  start: CardStart,
  key: 'appears' | 'leaves',
  changes: Partial<Appearing> | 'none' | undefined,
): CardStart {
  // prettier-ignore
  if (!changes) return start;
  if (changes === 'none') return without(start, key);
  const its = comes(start[key], changes, USUAL_COMING[key === 'appears' ? 'card' : 'leaves']);
  return its && (key === 'appears' || canLeave(its.id)) ? { ...start, [key]: its } : start;
}
/** The look of a card as it is, as one of its own. */
export function setCard(pack: Packed, id: string, change: (card: Card) => Card): Packed {
  const all = cardsOf(pack);
  if (!Object.hasOwn(all, id)) return pack;
  const was = cardOf({ style: id }, pack);
  const wanted = change(was);
  const problems: string[] = [];
  const look = lookFrom(wanted, id, problems);
  if (!look || problems.length || sameAs(look, lookFrom(was, id, []))) return pack;
  return { ...pack, cards: { ...all, [id]: { ...all[id]!, look } } };
}
/** Goes back to how the card of its name looks here. */
export function plainCard(pack: Packed, id: string): Packed {
  const all = cardsOf(pack);
  if (!Object.hasOwn(CARDS, id) || !all[id]?.look) return pack;
  return { ...pack, cards: { ...all, [id]: without(all[id], 'look') } };
}

/** Where a part goes in every shape, or nothing where there is no such part. */
export const boxesIn = (card: Card, part: Part): Boxes | undefined =>
  part.of === 'picture' ? card.picture : card[part.of][part.at]?.at;
/** The card with one of its parts changed, whichever it is. */
function withPart(card: Card, part: Part, changes: Partial<Mark> | Partial<Line>): Card {
  if (part.of === 'picture') return 'at' in changes && changes.at ? { ...card, picture: changes.at } : card;
  return { ...card, [part.of]: (card[part.of] as readonly (Mark | Line)[]).map((one, i) => (i === part.at ? { ...one, ...changes } : one)) }; // prettier-ignore
}
/** Puts a part where it is to be in one shape, with the others as they were. */
export function place(card: Card, part: Part, shape: FrameId, box: Box): Card {
  const was = boxesIn(card, part);
  return was ? withPart(card, part, { at: { ...was, [shape]: box } }) : card;
}
/** A box moved so far, and no farther than the edge of the frame, as large as it was. */
export function moved([x, y, w, h]: Box, across: number, down: number, shape: FrameId): Box {
  const { width, height } = FRAMES[shape];
  const within = (value: number, most: number) => Math.max(0, Math.min(most, Math.round(value))) + 0;
  return [within(x + across, width - w), within(y + down, height - h), w, h];
}
/** A box with one of its corners moved so far, whose opposite corner stays: `west` and `north` say which. */
export function sized(
  [x, y, w, h]: Box,
  across: number,
  down: number,
  shape: FrameId,
  west = false,
  north = false,
): Box {
  // prettier-ignore
  const { width, height } = FRAMES[shape];
  const way = (from: number, size: number, by: number, back: boolean, most: number): [number, number] => {
    const end = from + size;
    if (!back) return [from, Math.max(LEAST_BOX, Math.min(most - from, Math.round(size + by)))];
    const start = Math.max(0, Math.min(end - LEAST_BOX, Math.round(from + by))) + 0;
    return [start, end - start];
  };
  const [[left, wide], [top, high]] = [way(x, w, across, west, width), way(y, h, down, north, height)];
  return [left, top, wide, high];
}
/** The same place in each of the other shapes as it has in this one, by how far across and down that is. */
export function spread(card: Card, part: Part, shape: FrameId): Card {
  const was = boxesIn(card, part);
  if (!was) return card;
  const { width, height } = FRAMES[shape];
  const [x, y, w, h] = was[shape];
  const at = Object.fromEntries(SHAPES.map((to) => {
    const { width: wide, height: high } = FRAMES[to];
    return [to, to === shape ? was[to] : [(x / width) * wide, (y / height) * high, (w / width) * wide, (h / height) * high]];
  })) as unknown as Boxes; // prettier-ignore
  return withPart(card, part, { at });
}
/** How a part looks. `edge`, `block` and `says` are taken off by nothing at all. */
export function restyle(
  card: Card,
  part: Part,
  changes: { readonly [key in keyof (Mark & Line)]?: (Mark & Line)[key] | undefined },
): Card {
  // prettier-ignore
  if (part.of === 'picture') return card;
  const { most, least } = changes;
  const its = card[part.of][part.at];
  // Whichever of the two sizes is set, the other goes along where it would be on the wrong side.
  const sizes = its && 'most' in its ? { ...(most !== undefined && most < its.least ? { least: most } : {}), ...(least !== undefined && least > its.most ? { most: least } : {}) } : {}; // prettier-ignore
  return withPart(card, part, { ...sizes, ...changes });
}
const middle = (height: number): Boxes =>
  Object.fromEntries(SHAPES.map((shape) => {
    const { width, height: high } = FRAMES[shape];
    return [shape, [width * 0.1, (high - height) / 2, width * 0.8, height].map(Math.round)];
  })) as unknown as Boxes; // prettier-ignore
/** One more in the middle of the frame, in front of the rest of its kind: a line for the first words it has none for. */
export function addPart(card: Card, of: Part['of']): { readonly card: Card; readonly part: Part } | undefined {
  if (of === 'picture') return card.picture ? undefined : { card: { ...card, picture: middle(400) }, part: { of } };
  if (card[of].length >= MOST_PARTS) return undefined;
  const part = { of, at: card[of].length };
  if (of === 'marks') return { card: { ...card, marks: [...card.marks, { colour: 'accent', at: middle(200) }] }, part };
  const free = ['text', ...Object.keys(ALWAYS)].find((name) => !card.lines.some((one) => one.name === name));
  const line: Line = {
    name: free ?? newWords(card),
    font: 'body',
    most: 60,
    least: 30,
    colour: 'ink',
    at: middle(120),
  };
  return { card: { ...card, lines: [...card.lines, line] }, part };
}
/** A name for words that no line of the card has yet. */
export function newWords({ lines }: Card): string {
  let nth = 1;
  while (lines.some(({ name }) => name === `words${nth}`)) nth++;
  return `words${nth}`;
}
export function dropPart(card: Card, part: Part): Card {
  if (part.of === 'picture') return without(card, 'picture');
  return { ...card, [part.of]: card[part.of].filter((_, i) => i !== part.at) };
}
/** Nearer the front or the back among its own kind, as what comes later lies over what was before. */
export function raise(card: Card, part: Part, by: -1 | 1): Card {
  if (part.of === 'picture') return card;
  const all: (Mark | Line)[] = [...card[part.of]];
  const other = all[part.at + by];
  if (!other || !all[part.at]) return card;
  [all[part.at], all[part.at + by]] = [other, all[part.at]!];
  return { ...card, [part.of]: all };
}
/** How far apart two colours are in lightness, from 1 to 21, as the rules for what can be read count it. */
export function contrast(a: string, b: string): number {
  const light = (colour: string) =>
    [0.2126, 0.7152, 0.0722].reduce((sum, share, i) => {
      const part = parseInt(colour.slice(1 + i * 2, 3 + i * 2), 16) / 255;
      return sum + share * (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4);
    }, 0);
  const [low, high] = [light(a), light(b)].sort((x, y) => x - y) as [number, number];
  return (high + 0.05) / (low + 0.05);
}
