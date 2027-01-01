/**
 * Cards that are drawn from what is typed on them, for any pack: charts, lists, a conversation, a window of code. A line such as
 * `January: 40` is a bar, a point or a step, and all of it is in the one text of the card. Here is what there is to draw at a
 * frame, as plain shapes in the colours and fonts of a pack, so that the worker that draws them knows nothing of charts.
 */
import type { Arriving } from './appearing';
import type { Box, Boxes, Card, Title } from './cards';
import { layOut } from './lines';
import type { Colour, Font } from './pack';
import type { FrameId } from './project';

/** Places are in pixels of the whole frame. `on` is how solid it is, which is wholly where nothing is said. */
export type Shape = { readonly on?: number; readonly colour?: Colour } & (
  | { readonly box: Box; readonly round?: number }
  /** Lines from point to point, each a place from the left and the top, so wide. */
  | { readonly line: readonly (readonly [number, number])[]; readonly wide: number }
  /** About a middle, so far from it, from the top and clockwise, as much of it as this is from 0 to 1. */
  | { readonly ring: readonly [x: number, y: number, far: number]; readonly part: number; readonly wide: number }
  | {
      readonly words: string;
      readonly at: Box;
      readonly font: Font | 'code';
      readonly most: number;
      readonly least: number;
      /** What is behind them, where their colour is to be whichever can be read on that. */
      readonly over?: Colour;
      readonly across?: 'centre' | 'right';
      /** At the top of their place, and not in the middle of it. */
      readonly top?: true;
      /** Those of one name are all as large as the smallest of them. */
      readonly like?: string;
      /** How many of their letters are there yet, where that is not all. */
      readonly letters?: number;
    }
);
export type FigureId = 'bars' | 'trend' | 'share' | 'count' | 'points' | 'steps' | 'versus' | 'chat' | 'code';
export interface Figure {
  readonly kind: FigureId;
  readonly at: Boxes;
}

const four = (wide: Box, square: Box, portrait: Box, tall: Box): Boxes => ({ wide, square, portrait, tall });
const RULE = { colour: 'accent', at: four([112, 84, 140, 12], [80, 70, 120, 12], [80, 84, 120, 12], [80, 280, 120, 12]) } as const; // prettier-ignore
/** Of one that has no heading, and so no rule over it. */
const WHOLE = four([112, 84, 1696, 870], [80, 70, 920, 890], [80, 84, 920, 1136], [80, 284, 920, 882]);
const HEADED: readonly FigureId[] = ['bars', 'trend', 'points', 'steps'];
const ROOM = four([112, 124, 1696, 830], [80, 108, 920, 850], [80, 124, 920, 1096], [80, 316, 920, 850]);
const SOURCE = { name: 'source', font: 'label', most: 28, least: 18, colour: 'ink', at: four([112, 980, 1696, 44], [80, 980, 920, 44], [80, 1246, 920, 44], [80, 1190, 920, 44]) } as const; // prettier-ignore
/** One that is drawn, with a source under it where it has numbers. */
const drawn = (kind: FigureId, name: string, how: string, text: string, sourced = false): More =>
  ({ name, how, text, moves: 'build', ground: 'paper', marks: HEADED.includes(kind) ? [RULE] : [], lines: sourced ? [SOURCE] : [], figure: { kind, at: HEADED.includes(kind) ? ROOM : WHOLE }, asks: sourced ? { source: 'Where it is from' } : {} }); // prettier-ignore

type More = Card & {
  readonly text: string;
  readonly moves?: string;
  /** How what is typed on it is read. */
  readonly how?: string;
};
/** In the order they are offered. An id that was given out is kept. None is ever in a pack, which may have one of its own by the same id. */
export const MORE: Readonly<Record<string, More>> = {
  part: {
    name: 'Chapter',
    text: 'What this part is about',
    ground: 'ink',
    marks: [{ colour: 'accent', at: four([112, 560, 240, 16], [80, 480, 200, 16], [80, 600, 200, 16], [80, 620, 200, 16]) }], // prettier-ignore
    lines: [
      { name: 'number', font: 'heading', most: 360, least: 60, colour: 'paper', at: four([112, 120, 1696, 400], [80, 90, 920, 360], [80, 150, 920, 410], [80, 290, 920, 300]) }, // prettier-ignore
      { name: 'text', font: 'heading', most: 130, least: 44, colour: 'paper', at: four([112, 620, 1696, 350], [80, 540, 920, 440], [80, 670, 920, 580], [80, 680, 920, 480]) }, // prettier-ignore
    ],
    asks: { number: 'Number' },
  },
  saying: {
    name: 'Quote',
    text: 'The words that somebody said',
    ground: 'paper',
    marks: [
      { colour: 'accent', at: four([112, 130, 20, 820], [80, 90, 16, 900], [80, 110, 16, 1130], [80, 290, 16, 860]) },
    ],
    lines: [
      { name: 'text', font: 'heading', most: 140, least: 44, colour: 'ink', middle: true, at: four([190, 130, 1618, 620], [140, 90, 860, 680], [140, 110, 860, 890], [140, 290, 860, 640]) }, // prettier-ignore
      { name: 'who', font: 'body', most: 54, least: 30, colour: 'ink', at: four([190, 800, 1618, 76], [140, 826, 860, 72], [140, 1060, 860, 76], [140, 980, 860, 72]) }, // prettier-ignore
      { name: 'where', font: 'label', most: 32, least: 20, colour: 'ink', at: four([190, 888, 1618, 50], [140, 910, 860, 50], [140, 1148, 860, 50], [140, 1064, 860, 50]) }, // prettier-ignore
    ],
    asks: { who: 'Who said it', where: 'Who they are' },
  },
  count: drawn('count', 'Big number', 'The number first, and under it what it is. It counts up to it.', '37%\nof players left before level four', true), // prettier-ignore
  bars: drawn('bars', 'Bar chart', 'First what it shows, then a line for each bar, such as January: 40.', 'Players still there\nLevel 1: 100%\nLevel 2: 81%\nLevel 3: 63%\nLevel 4: 22%', true), // prettier-ignore
  trend: drawn('trend', 'Line chart', 'First what it shows, then a line for each point, such as Monday: 12.', 'Hours in a week\nMon: 2\nTue: 5\nWed: 4\nThu: 9\nFri: 14', true), // prettier-ignore
  share: drawn('share', 'Ring', 'How much of all, such as 73% or 3 of 4, and under it what of.', '73%\nof the work was throwing things away', true), // prettier-ignore
  points: drawn('points', 'Checklist', 'First what it is a list of, then a line for each thing. They are ticked one after another.', 'Before you start\nOne idea in a sentence\nSomebody to test it on\nA day to throw it away'), // prettier-ignore
  steps: drawn('steps', 'Steps', 'First what it is of, then a line for each step, such as March: The first level.', 'How it went\nMarch: The first level\nMay: Ten levels, no fun\nJuly: Start again'), // prettier-ignore
  versus: drawn('versus', 'Side by side', 'What is on each side, with an empty line in between. The first line of each is what it is called.', 'Before\nGuess the answer\nFail without a reason\n\nAfter\nSee what will happen\nLearn from each try'), // prettier-ignore
  chat: drawn('chat', 'Conversation', 'A line for each message, such as Ada: Is it fun yet? Whoever is first is at the left.', 'Ada: Is it fun yet?\nClaude: All the tests pass.\nAda: That is not what I asked.'), // prettier-ignore
  code: drawn('code', 'Code', 'What is typed on a screen, a line each. It is typed as the card goes on.', '$ make game\nlevels: 10\ntests: all passed\nfun: not found'), // prettier-ignore
};
export const moreOf = (style: string): More | undefined => (Object.hasOwn(MORE, style) ? MORE[style] : undefined);

/** How far on it is that begins so far in and takes so long, slowing as it comes to rest. */
const eased = (into: number, from: number, lasts: number) => 1 - (1 - Math.max(0, Math.min(1, (into - from) / lasts))) ** 3; // prettier-ignore
/** For how many frames something by itself comes, and for how many a chart does. */
const [COMES, GROWS] = [14, 45];
/** How much of a card is over as the last thing of a list begins. */
const SPREAD = 0.7;

interface Entry {
  readonly label: string;
  readonly says: string;
}
const entryOf = (line: string): Entry => {
  const [, label = '', says = line] = /^([^:]{1,60}):\s+(.+)$/.exec(line) ?? [];
  return { label, says };
};
const linesOf = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean); // prettier-ignore
/** What a number is worth, as it is written, such as `$1,200`, `3.5M` or `-4%`. */
const NUMBER = /[-−]?\d[\d,]*(?:\.\d+)?/;
export function worthOf(says: string): number {
  const found = NUMBER.exec(says);
  if (!found) return 0;
  const [, scale = ''] = /^\s?([kmb])\b/i.exec(says.slice(found.index + found[0].length)) ?? [];
  const times = { k: 1e3, m: 1e6, b: 1e9 }[scale.toLowerCase()] ?? 1;
  return Number(found[0].replaceAll(',', '').replace('−', '-')) * times;
}
/** The same words with so much of their number, written just as it is. */
export function countedTo(says: string, part: number): string {
  if (part >= 1) return says;
  return says.replace(NUMBER, (its) => {
    const places = its.split('.')[1]?.length ?? 0;
    const now = (Number(its.replaceAll(',', '').replace('−', '-')) * part).toFixed(places);
    return its.includes(',') ? now.replace(/\B(?=(\d{3})+(?!\d))(?<!\.\d*)/g, ',') : now;
  });
}

type Draws = (text: string, room: Box, into: number, lasts: number) => Shape[];

/** What a figure is of, over the rest of it, where its first line says no more than that. */
function headed(text: string, [x, y, w, h]: Box): { shapes: Shape[]; rows: string[]; room: Box } {
  const rows = linesOf(text);
  if (rows.length < 2 || entryOf(rows[0]!).label) return { shapes: [], rows, room: [x, y, w, h] };
  const high = Math.round(Math.min(190, 0.22 * h));
  return {
    shapes: [{ words: rows[0]!, at: [x, y, w, high], font: 'heading', most: 104, least: 40, colour: 'ink' }],
    rows: rows.slice(1),
    room: [x, y + high + 30, w, h - high - 30],
  };
}
/** As many rows as there are, no higher than this each, and in the middle of their room. */
function rowsIn([x, y, w, h]: Box, many: number, most: number): Box[] {
  const high = Math.min(most, h / Math.max(1, many));
  const from = y + (h - high * many) / 2;
  return Array.from({ length: many }, (_, i): Box => [x, from + i * high, w, high]);
}
/** When each of so many begins that come one after another. */
const inTurn = (lasts: number, many: number) => (i: number) => (i * SPREAD * lasts) / Math.max(1, many);
const isWide = ([, , w]: Box) => w > 1200;

const bars: Draws = (text, all, into, lasts) => {
  const { shapes, rows, room } = headed(text, all);
  const its = rows.map(entryOf).map((one) => ({ ...one, worth: worthOf(one.says) }));
  const [least, most] = [Math.min(0, ...its.map(({ worth }) => worth)), Math.max(0, ...its.map(({ worth }) => worth))];
  const over = most - least || 1;
  const grows = Math.min(GROWS, lasts / 2);
  const largest = its.findIndex(({ worth }) => worth === most);
  for (const [i, [x, y, w, h]] of rowsIn(room, its.length, 170).entries()) {
    const { label, says, worth } = its[i]!;
    const part = eased(into, (i * grows) / its.length / 2, grows / 2);
    const beside = isWide(room);
    const [from, wide] = beside ? [x + 0.28 * w, 0.56 * w] : [x, w];
    const [top, high] = beside ? [y + 0.14 * h, 0.72 * h] : [y + 0.5 * h, 0.36 * h];
    const zero = from + (-least / over) * wide;
    const long = (Math.abs(worth) / over) * wide * part;
    const left = worth < 0 ? zero - long : zero;
    const like = { font: 'body', most: 60, least: 26, colour: 'ink' } as const;
    shapes.push(
      { box: [left, top, Math.max(4, long), high], colour: i === largest ? 'accent' : 'ink', ...(i === largest ? {} : { on: 0.35 }) }, // prettier-ignore
      { words: label, at: beside ? [x, y, 0.26 * w, h] : [x, y, 0.68 * w, 0.48 * h], like: 'label', ...like },
      { words: countedTo(says, part), at: beside ? [left + long + 20, y, x + w - left - long - 20, h] : [x + 0.7 * w, y, 0.3 * w, 0.48 * h], like: 'says', ...(beside ? {} : { across: 'right' }), ...like }, // prettier-ignore
    );
  }
  return shapes;
};

const trend: Draws = (text, all, into, lasts) => {
  const { shapes, rows, room } = headed(text, all);
  const its = rows.map(entryOf).map((one) => ({ ...one, worth: worthOf(one.says) }));
  const [x, y, w, h] = room;
  const [least, most] = [Math.min(0, ...its.map(({ worth }) => worth)), Math.max(0, ...its.map(({ worth }) => worth))];
  const each = w / Math.max(1, its.length);
  const dot = Math.min(9, each / 4);
  const [top, floor] = [y + 90, y + h - 90];
  const down = (worth: number) => floor - ((worth - least) / (most - least || 1)) * (floor - top);
  const points = its.map(({ worth }, i) => [x + (i + 0.5) * each, down(worth)] as const);
  /** How many points it has come past, and part of the way to the next. */
  const gone = eased(into, 0, Math.min(1.6 * GROWS, lasts / 2)) * (points.length - 1);
  const line = points.filter((_, i) => i <= gone);
  const [last, next] = [points[Math.floor(gone)], points[Math.floor(gone) + 1]];
  if (last && next) line.push([last[0] + (next[0] - last[0]) * (gone % 1), last[1] + (next[1] - last[1]) * (gone % 1)]);
  shapes.push({ line: [[x, down(0)], [x + w, down(0)]], wide: 4, colour: 'ink', on: 0.35 }); // prettier-ignore
  if (line.length > 1) shapes.push({ line, wide: 14, colour: 'accent' });
  points.forEach(([left, high], i) => {
    const { label, says } = its[i]!;
    const on = i <= gone + 1e-6 ? 1 : 0;
    const like = { font: 'body', most: 46, least: 24, across: 'centre', colour: 'ink' } as const;
    // On the last of them, or on each while there is room for that.
    shapes.push(
      { ring: [left, high, dot], part: 1, wide: 2 * dot, colour: 'accent', on },
      { words: says, at: [left - 0.48 * each, high - 84, 0.96 * each, 60], on, like: 'says', ...like },
      { words: label, at: [left - 0.48 * each, floor + 20, 0.96 * each, 66], like: 'label', ...like },
    );
  });
  return shapes;
};

const share: Draws = (text, [x, y, w, h], into, lasts) => {
  const [says = '', ...rest] = linesOf(text);
  const [, some, all] = /(\d[\d.,]*)\s*(?:of|in|\/)\s*(\d[\d.,]*)/.exec(says) ?? [];
  const worth = some && all ? worthOf(some) / (worthOf(all) || 1) : worthOf(says) / 100;
  const part = eased(into, 0, Math.min(GROWS, lasts / 2));
  const beside = w > 1200;
  const [wide, high] = beside ? [0.46 * w, h] : [w, 0.66 * h];
  const far = Math.min(wide, high) / 2 - 40;
  const [left, top] = [x + (beside ? far + 40 : w / 2), y + high / 2];
  const ring = { ring: [left, top, far], wide: 76 } as const;
  return [
    { ...ring, part: 1, colour: 'ink', on: 0.15 },
    { ...ring, part: Math.max(0, Math.min(1, worth)) * part, colour: 'accent' },
    { words: some ? says : countedTo(says, part), at: [left - 0.68 * far, top - 0.5 * far, 1.36 * far, far], font: 'heading', most: 220, least: 50, colour: 'ink', across: 'centre' }, // prettier-ignore
    { words: rest.join(' '), at: beside ? [x + 2 * far + 180, y, w - 2 * far - 180, h] : [x, y + high + 20, w, h - high - 20], font: 'heading', most: 110, least: 40, colour: 'ink', ...(beside ? {} : { across: 'centre' }) }, // prettier-ignore
  ];
};

const count: Draws = (text, [x, y, w, h], into, lasts) => {
  const [says = '', ...rest] = linesOf(text);
  const part = eased(into, 0, Math.min(GROWS, lasts / 2));
  // All of it is measured, so that it does not change its size as it counts.
  const like = { at: [x, y, w, 0.6 * h], font: 'heading', most: 460, least: 80, colour: 'accent', like: 'count' } as const; // prettier-ignore
  return [
    { words: says, ...like, on: part < 1 ? 0 : 1 },
    ...(part < 1 ? [{ words: countedTo(says, part), ...like }] : []),
    { words: rest.join(' '), at: [x, y + 0.64 * h, w, 0.36 * h], font: 'heading', most: 110, least: 40, colour: 'ink', top: true }, // prettier-ignore
  ];
};

const points: Draws = (text, all, into, lasts) => {
  const { shapes, rows, room } = headed(text, all);
  const begins = inTurn(lasts, rows.length);
  for (const [i, [x, y, w, h]] of rowsIn(room, rows.length, 200).entries()) {
    const [words, tick] = [eased(into, begins(i), COMES), eased(into, begins(i) + COMES / 2, COMES)];
    const big = Math.min(100, 0.66 * h);
    const top = y + (h - big) / 2;
    const at = (along: number, down: number) => [x + along * big, top + down * big] as const;
    /** The short way of the tick is the first part of it, and the long way the rest. */
    const [one, two] = [Math.min(1, tick * 3), Math.max(0, (tick - 1 / 3) * 1.5)];
    shapes.push(
      { box: [x, top, big, big], round: 0.18 * big, colour: 'accent', on: words },
      { words: rows[i]!, at: [x + big + 40, y, w - big - 40, 0.86 * h], font: 'body', most: 80, least: 30, colour: 'ink', like: 'row', on: words }, // prettier-ignore
    );
    if (tick > 0) shapes.push({ line: [at(0.24, 0.52), at(0.24 + 0.18 * one, 0.52 + 0.18 * one), ...(two > 0 ? [at(0.42 + 0.34 * two, 0.7 - 0.4 * two)] : [])], wide: 0.11 * big, colour: 'paper' }); // prettier-ignore
  }
  return shapes;
};

const steps: Draws = (text, all, into, lasts) => {
  const { shapes, rows, room } = headed(text, all);
  const begins = inTurn(lasts, rows.length);
  const boxes = rowsIn(room, rows.length, 220);
  const middle = ([, y, , h]: Box) => y + h / 2;
  const far = Math.min(34, 0.2 * (boxes[0]?.[3] ?? 0));
  boxes.forEach((box, i) => {
    const next = boxes[i + 1];
    const part = next ? eased(into, begins(i + 1) - COMES, COMES) : 0;
    if (next && part > 0) shapes.push({ line: [[box[0] + 34, middle(box)], [box[0] + 34, middle(box) + (middle(next) - middle(box)) * part]], wide: 6, colour: 'ink', on: 0.35 }); // prettier-ignore
  });
  boxes.forEach((box, i) => {
    const [x, y, w, h] = box;
    const { label, says } = entryOf(rows[i]!);
    const on = eased(into, begins(i), COMES);
    const like = { colour: 'ink', on } as const;
    shapes.push({ ring: [x + 34, middle(box), (far * on) / 2], part: 1, wide: far * on, colour: 'accent', on });
    if (label) shapes.push({ words: label.toUpperCase(), at: [x + 110, y + 0.08 * h, w - 110, 0.28 * h], font: 'label', most: 36, least: 20, like: 'label', ...like }); // prettier-ignore
    shapes.push({ words: says, at: label ? [x + 110, y + 0.36 * h, w - 110, 0.56 * h] : [x + 110, y, w - 110, h], font: 'body', most: 88, least: 30, like: 'row', ...like }); // prettier-ignore
  });
  return shapes;
};

const versus: Draws = (text, [x, y, w, h], into, lasts) => {
  const sides = text.split(/\n\s*\n/).map(linesOf).filter((part) => part.length); // prettier-ignore
  const gap = 40;
  const beside = w > 1200;
  const each = ((beside ? w : h) - gap * (sides.length - 1)) / Math.max(1, sides.length);
  const begins = inTurn(lasts, sides.length);
  return sides.flatMap(([name = '', ...rest], i): Shape[] => {
    const on = eased(into, begins(i), COMES);
    // The last is the one that it is all about.
    const last = i === sides.length - 1;
    const off = (1 - on) * 60;
    const [left, top, wide, high] = beside ? [x + i * (each + gap), y + off, each, h] : [x, y + i * (each + gap) + off, w, each]; // prettier-ignore
    const of = last ? ({ over: 'accent', on } as const) : ({ over: 'paper', on } as const);
    const head = rest.length ? Math.min(150, 0.26 * high) : high - 80;
    return [
      { box: [left, top, wide, high], round: 24, colour: last ? 'accent' : 'ink', on: last ? on : 0.1 * on },
      { words: name, at: [left + 50, top + 40, wide - 100, head], font: 'heading', most: 96, least: 36, like: 'name', ...of }, // prettier-ignore
      ...rowsIn([left + 50, top + head + 60, wide - 100, high - head - 100], rest.length, 190).map((at, k): Shape => ({ words: rest[k]!, at, font: 'body', most: 76, least: 28, like: 'row', ...of })), // prettier-ignore
    ];
  });
};

/** About how wide a letter is, in sizes, as nothing here can measure one. A little more than it is in most fonts. */
const LETTER = 0.56;
const chat: Draws = (text, all, into, lasts) => {
  const { shapes, rows, room } = headed(text, all);
  const its = rows.map(entryOf);
  const [x, y, w, h] = room;
  const first = its[0]?.label;
  const most = 0.74 * w;
  const wide = (words: string) => words.length * LETTER;
  const laid = (size: number) => its.map(({ label, says }, i) => {
    const { lines } = layOut(says, { width: most - 1.4 * size, height: Infinity, most: size, least: size, leading: 1.3 }, wide); // prettier-ignore
    const named = label && label !== its[i - 1]?.label ? size : 0;
    return { named, across: Math.max(...lines.map(wide), 1) * size + 1.4 * size, high: lines.length * 1.3 * size + 0.9 * size };
  }); // prettier-ignore
  const highOf = (size: number) => laid(size).reduce((sum, { named, high }) => sum + named + high + 0.5 * size, 0);
  let size = 84;
  while (size > 1 && highOf(size) > h) size *= 0.96;
  const begins = inTurn(lasts, its.length);
  let top = y + Math.max(0, h - highOf(size)) / 2;
  laid(size).forEach(({ named, across, high }, i) => {
    const { label, says } = its[i]!;
    const mine = label !== first;
    const on = eased(into, begins(i), COMES);
    const off = (1 - on) * 30;
    const left = mine ? x + w - across : x;
    if (named) shapes.push({ words: label.toUpperCase(), at: [mine ? x + w / 2 : x, top + off, w / 2, 0.8 * size], font: 'label', most: Math.round(0.5 * size), least: 18, colour: 'ink', like: 'who', on, ...(mine ? { across: 'right' } : {}) }); // prettier-ignore
    top += named;
    shapes.push(
      { box: [left, top + off, across, high], round: 0.6 * size, colour: mine ? 'accent' : 'ink', on: mine ? on : 0.1 * on }, // prettier-ignore
      { words: says, at: [left + 0.7 * size, top + off, across - 1.4 * size, high], font: 'body', most: size, least: 28, like: 'says', over: mine ? 'accent' : 'paper', on }, // prettier-ignore
    );
    top += high + 0.5 * size;
  });
  return shapes;
};

const code: Draws = (text, [x, y, w, h], into, lasts) => {
  const rows = text.replace(/^\n+|\s+$/g, '').split('\n');
  const bar = 84;
  const letters = rows.reduce((sum, { length }) => sum + length + 1, 0);
  let left = Math.ceil(letters * Math.min(1, (into + 1) / (SPREAD * lasts)));
  const shapes: Shape[] = [
    { box: [x, y, w, h], round: 28, colour: 'ink' },
    ...[0, 1, 2].map((i): Shape => ({ ring: [x + 50 + i * 44, y + bar / 2 + 6, 7], part: 1, wide: 14, colour: 'paper', on: 0.4 })), // prettier-ignore
  ];
  rowsIn([x + 50, y + bar + 20, w - 100, h - bar - 60], rows.length, 124).forEach(([from, , wide, high], i) => {
    const row = rows[i]!;
    const aside = Math.min(wide / 3, (row.length - row.trimStart().length) * 24);
    // From the top of its window, as it is on a screen.
    shapes.push({ words: row.trim(), at: [from + aside, y + bar + 20 + i * high, wide - aside, high], font: 'code', most: 80, least: 24, colour: 'paper', like: 'row', letters: Math.max(0, left), ...(/^\s*(#|\/\/)/.test(row) ? { on: 0.6 } : {}) }); // prettier-ignore
    left -= row.length + 1;
  });
  return shapes;
};

const DRAWS: Readonly<Record<FigureId, Draws>> = { bars, trend, share, count, points, steps, versus, chat, code };

/** What a card has drawn on it so far into being there, or all of it where it does not build up. Nothing on most cards. */
export function shapesOn(
  title: Title,
  { figure }: Card,
  shape: FrameId,
  arriving?: Arriving,
): readonly Shape[] | undefined {
  if (!figure) return undefined;
  const { into, lasts } = arriving?.id === 'build' ? arriving : { into: 1e6, lasts: 1 };
  return DRAWS[figure.kind](title.text, figure.at[shape], into, lasts);
}
/** How long one is to be there, in seconds, for what is on it to be read. */
export const readIn = (title: Title): number => 3 + 0.35 * (title.text.match(/\S+/g)?.length ?? 0);
