/**
 * What the looks that come with Cutup are put together from: marks, words and boxes in every shape, and a whole pack out of
 * those. A file is known here by its name, and by an id once it is in a pack.
 */
import { all, type Box, type Boxes, type Card, type Line, type Mark } from '../core/cards';
import { READY, type Colour, type Font, type Packed } from '../core/pack';
import type { By, Look, Media } from '../core/project';

export interface Ready {
  readonly pack: Packed;
  /** What it is good for, in a few words. */
  readonly about: string;
}
/** A picture that comes with a look, by the name of its file in `art/`, and how large that says it is. */
export type Art = readonly [name: string, width: number, height: number];

export const mark = (colour: Colour, at: Mark['at'], edge?: Colour): Mark => ({
  colour,
  at,
  ...(edge ? { edge } : {}),
});
export const label = (name: string, colour: Colour, at: Line['at'], more: Partial<Line> = {}): Line => ({ name, font: 'label', most: 34, least: 22, colour, at, ...more }); // prettier-ignore
export const looks = (...ids: readonly (string | Look)[]): Look[] =>
  ids.map((one) => (typeof one === 'string' ? { id: one, settings: {} } : one));
/** A colour as the settings of a shader have it. */
export const inked = (name: string, colour: string) =>
  Object.fromEntries(['r', 'g', 'b'].map((part, i) => [`${name}_${part}`, Math.round((parseInt(colour.slice(1 + 2 * i, 3 + 2 * i), 16) / 255) * 1000) / 1000])); // prettier-ignore
/** The effects that are of use in any video, whatever it looks like. */
export const TOOLS = ['Blur', 'Colour', 'Corners', 'Focus', 'GreenScreen', 'Highlight', 'Sharpen'];

/** One of them, with its fonts by the names of their files in `fonts/`. The pictures on its cards are by theirs. */
export function ready(
  id: string,
  name: string,
  about: string,
  fonts: Readonly<Record<Font, string>>,
  rest: Omit<Packed, 'from' | 'fonts' | 'media' | 'always'>,
  art: readonly Art[] = [],
): Ready {
  const names = [...new Set(Object.values(fonts))];
  const letters = names.map((name, i): Media => ({ id: `n${i + 1}`, kind: 'font', name: `${name}.woff2`, lasts: 0, width: 0, height: 0, heard: false })); // prettier-ignore
  const its = (font: Font) => `n${names.indexOf(fonts[font]) + 1}`;
  const pictures = art.map(([name, width, height], i): Media => ({ id: `n${names.length + i + 1}`, kind: 'image', name, lasts: 0, width, height, heard: false })); // prettier-ignore
  const cards = Object.fromEntries(Object.entries(rest.cards ?? {}).map(([style, one]) => {
    const picture = pictures.find(({ name }) => name === one.picture)?.id;
    return [style, picture ? { ...one, picture } : one];
  })); // prettier-ignore
  return {
    about,
    pack: {
      ...rest,
      cards,
      from: { id: `${READY}${id}`, name, made: 1, files: {} },
      fonts: { heading: its('heading'), body: its('body'), label: its('label') },
      always: {},
      media: [...letters, ...pictures],
    },
  };
}

/** A line of words in any of the three fonts. */
export const words = (name: string, font: Font, colour: Colour, [most, least]: readonly [number, number], at: Boxes, more: Partial<Line> = {}): Line => ({ name, font, most, least, colour, at, ...more }); // prettier-ignore
export const centred = { across: 'centre' } as const;
export const middling = { middle: true } as const;
const each = (at: Boxes, by: (box: Box) => Box): Boxes => all(by(at.wide), by(at.square), by(at.portrait), by(at.tall));
/** What is left of a box in every shape, so far from its sides, its top and its bottom. */
export const inside = (at: Boxes, side: number, top: number, bottom: number): Boxes =>
  each(at, ([x, y, w, h]) => [x + side, y + top, w - 2 * side, h - top - bottom]);
/** A row of a box, so far from its sides and so far down it. Less than nothing is from its bottom. */
export const row = (at: Boxes, side: number, down: number, high: number): Boxes =>
  each(at, ([x, y, w, h]) => [x + side, down < 0 ? y + h + down : y + down, w - 2 * side, high]);
/** A panel with a thick line all round it. */
export const panel = (colour: Colour, edge: Colour, at: Boxes, thick = 12): Mark[] => [
  mark(edge, at),
  mark(colour, inside(at, thick, thick, thick)),
];
/** Where a name strip, captions and a card over a video lie in every look, clear of each other. */
export const STRIP = all([112, 690, 640, 172], [80, 690, 600, 172], [80, 910, 600, 172], [80, 890, 600, 172]);
export const UNDER = all([112, 884, 1696, 168], [80, 888, 920, 168], [80, 1116, 920, 168], [80, 1078, 920, 168]);
export const OVER = all([1040, 100, 768, 520], [400, 90, 608, 440], [400, 100, 608, 500], [400, 300, 608, 440]);
export const captions = (colour: Colour, block: Colour, most: number): Card => ({ name: 'Captions', marks: [], lines: [words('text', 'body', colour, [most, 32], UNDER, { block })], asks: {} }); // prettier-ignore
export const rolling = (colour: Colour, ground: Colour): Card => ({
  ...{ name: 'Rolling credits', ground, marks: [], asks: {} },
  lines: [words('text', 'body', colour, [60, 28], all([160, 90, 1600, 900], [80, 60, 920, 960], [80, 80, 920, 1190], [80, 290, 920, 940]), { list: true })], // prettier-ignore
});

/** What each card says until somebody types, with how it looks. One with no look of its own is as usual, in these colours. */
export const saying = (cards: Readonly<Record<string, Card>>, texts: Readonly<Record<string, string>>, picture?: string): Packed['cards'] =>
  Object.fromEntries(Object.entries(texts).map(([style, text]) => [style, { text, ...(picture && cards[style]?.picture ? { picture } : {}), ...(cards[style] ? { look: cards[style] } : {}) }])); // prettier-ignore
export const TEXTS = {
  title: 'Your title',
  credits: 'Thanks for watching',
  strip: '',
  captions: 'What is said, as it is said',
  list: 'Written by: Your name\nFilmed by: Your name\n\nMusic\nName of the song\n\nThanks for watching',
  ticker: 'What everybody ought to know, running along the top',
};
export const duotone = (dark: string, light: string): Look => ({ id: 'Duotone', settings: { ...inked('shadows', dark), ...inked('highlights', light) } }); // prettier-ignore
/** How the words of each card come and leave, as a way each and for how many frames, for those that say it. */
type Move = readonly [id: string, by: By, lasts: number];
export const moving = (
  cards: Packed['cards'],
  moves: Readonly<Record<string, readonly [comes: Move, leaves?: Move]>>,
): Packed['cards'] => {
  const said = ([id, by, lasts]: Move) => ({ id, by, lasts });
  return Object.fromEntries(Object.entries(cards ?? {}).map(([style, one]) => {
    const [comes, leaves] = moves[style] ?? [];
    return [style, { ...one, ...(comes ? { appears: said(comes) } : {}), ...(leaves ? { leaves: said(leaves) } : {}) }];
  })); // prettier-ignore
};
