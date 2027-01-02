/** What all cards that are drawn from their text are put together from: the plain shapes, how a line of the text is read, and how things come one after another. */
import type { Box } from './cards';
import type { Colour, Font } from './pack';

/** Places are in pixels of the whole frame. `on` is how solid it is, which is wholly where nothing is said. */
export type Shape = { readonly on?: number; readonly colour?: Colour } & (
  | { readonly box: Box; readonly round?: number }
  /** A soft shadow under a box, so many pixels far, and none of it where the box itself is, as that can be clear. */
  | { readonly shade: Box; readonly round: number; readonly soft: number }
  /** Lines from point to point, each a place from the left and the top, so wide. */
  | { readonly line: readonly (readonly [number, number])[]; readonly wide: number }
  /** Several lines of one width, all drawn as one, and seen in a box alone. */
  | {
      readonly strokes: readonly (readonly (readonly [number, number])[])[];
      readonly wide: number;
      readonly inside: Box;
    }
  /** About a middle, so far from it, from the top and clockwise, as much of it as this is from 0 to 1. `from` is how far round it begins. */
  | {
      readonly ring: readonly [x: number, y: number, far: number];
      readonly part: number;
      readonly from?: number;
      readonly wide: number;
    }
  /**
   * An outline as SVG writes one, moved so far and made so many times as large, across and down, and seen in a box alone. It is
   * filled, or is a line so wide. Of all that is drawn only this can have thousands of points, which are the same for each frame.
   */
  | {
      readonly path: string;
      readonly by: readonly [x: number, y: number, across: number, down: number];
      readonly inside: Box;
      readonly round?: number;
      readonly wide?: number;
    }
  /** The picture that the card has, all of it in this box, which is of its form. */
  | { readonly picture: Box }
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
      /** In one line, however long that is. */
      readonly single?: true;
      /** Those of one name are all as large as the smallest of them. */
      readonly like?: string;
      /** How many of their letters are there yet, where that is not all. */
      readonly letters?: number;
    }
);
export interface Size {
  readonly width: number;
  readonly height: number;
}
/** `picture` is how large the picture on the card is, where it has one. */
export type Draws = (text: string, room: Box, into: number, lasts: number, picture?: Size) => Shape[];

/** How far on it is that begins so far in and takes so long, slowing as it comes to rest. */
export const eased = (into: number, from: number, lasts: number) => 1 - (1 - Math.max(0, Math.min(1, (into - from) / lasts))) ** 3; // prettier-ignore
/** For how many frames something by itself comes, and for how many a chart does. */
export const [COMES, GROWS] = [14, 45];
/** How much of a card is over as the last thing of a list begins. */
export const SPREAD = 0.7;
/** About how wide a letter is, in sizes, as nothing here can measure one. A little more than it is in most fonts. */
export const LETTER = 0.56;
/** How much of the colour there is behind words in the ink, which have to be read on it. */
export const TINT = 0.4;

interface Entry {
  readonly label: string;
  readonly says: string;
}
export const entryOf = (line: string): Entry => {
  const [, label = '', says = line] = /^([^:]{1,60}):\s+(.+)$/.exec(line) ?? [];
  return { label, says };
};
export const linesOf = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean); // prettier-ignore

/** What a figure is of, over the rest of it, where its first line says no more than that. */
export function headed(text: string, [x, y, w, h]: Box): { shapes: Shape[]; rows: string[]; room: Box } {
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
export function rowsIn([x, y, w, h]: Box, many: number, most: number): Box[] {
  const high = Math.min(most, h / Math.max(1, many));
  const from = y + (h - high * many) / 2;
  return Array.from({ length: many }, (_, i): Box => [x, from + i * high, w, high]);
}
/** When each of so many begins that come one after another. */
export const inTurn = (lasts: number, many: number) => (i: number) => (i * SPREAD * lasts) / Math.max(1, many);
export const isWide = ([, , w]: Box) => w > 1200;
