/**
 * Where a picture lies in the frame, and so where a spot of it does. A spot is a place in the picture itself, from 0 to 1 across
 * and down, which goes on being the same thing in it in every shape of frame and however it is moved, turned or cut off.
 * All that is drawn, pressed and zoomed in to goes by the one sum that is here.
 */
import type { Box, Fit, Place, What } from './project';
import { liesIn } from './shapes';

export interface Sides {
  readonly width: number;
  readonly height: number;
}
/** The part of a frame that an item lies in as if it were all of it, in parts of the frame. */
export interface Pane {
  readonly x: number;
  readonly y: number;
  readonly wide: number;
  readonly high: number;
}
export const ALL: Pane = { x: 0, y: 0, wide: 1, high: 1 };
export type Spot = readonly [across: number, down: number];

/** One as it is at a moment, with each number that varies as it is then. */
export interface Stands {
  readonly kind: What['kind'];
  readonly fit?: Fit | undefined;
  readonly place: { readonly [key in keyof Place]: number };
}
/** In pixels of the whole frame from its top left: where its middle is, and how far from there its sides are. */
export interface Laid {
  readonly middle: Spot;
  readonly half: Spot;
  /** Clockwise, in radians. */
  readonly turn: number;
  readonly lies: 'whole' | 'cover' | 'around';
}
/** As much of that as a spot is found by. */
export type Lying = Omit<Laid, 'lies'>;

export function laidIn({ kind, fit, place }: Stands, size: Sides, frame: Sides, pane: Pane = ALL): Laid {
  const room = { width: pane.wide * frame.width, height: pane.high * frame.height };
  // At 1 it is as large as goes in there whole, or as small as covers it.
  const lies = liesIn(kind, fit, size, room);
  const scale = Math[lies === 'cover' ? 'max' : 'min'](room.width / size.width, room.height / size.height) * place.size;
  return {
    middle: [pane.x * frame.width + place.x * room.width, pane.y * frame.height + place.y * room.height],
    half: [(size.width * scale) / 2, (size.height * scale) / 2],
    turn: (place.turn * Math.PI) / 180,
    lies,
  };
}
export const turned = ([x, y]: Spot, by: number): Spot => [
  x * Math.cos(by) - y * Math.sin(by),
  x * Math.sin(by) + y * Math.cos(by),
];
/** Where in the frame a spot is, in its pixels. */
export function fromSpot({ middle, half, turn }: Lying, [across, down]: Spot): Spot {
  const [x, y] = turned([(2 * across - 1) * half[0], (2 * down - 1) * half[1]], turn);
  return [middle[0] + x, middle[1] + y];
}
/** Which spot is at a place in the frame, which is none of the picture where either number is under 0 or over 1. */
export function toSpot({ middle, half, turn }: Lying, [x, y]: Spot): Spot {
  const [across, down] = turned([x - middle[0], y - middle[1]], -turn);
  return [(across / half[0] + 1) / 2, (down / half[1] + 1) / 2];
}

/** Of no size that anything could be seen in. A press of a hand that shook is as large. */
const LEAST = 0.02;
const near = (value: number) => Math.round(value * 1e4) / 1e4 + 0;
/** As much of a box as is in the picture, to a ten thousandth of it, or nothing where that is none. */
export function boxOf([left, top, wide, high]: Box): Box | undefined {
  if (![left, top, wide, high].every(Number.isFinite)) return undefined;
  const within = (value: number) => near(Math.max(0, Math.min(1, value)));
  const [x, y] = [within(left), within(top)];
  const box: Box = [x, y, near(within(left + wide) - x), near(within(top + high) - y)];
  return box[2] < LEAST || box[3] < LEAST ? undefined : box;
}
/** Two spots, which of a box are corners across from each other. */
export type Ends = readonly [from: Spot, to: Spot];
export const endsFrom = ([x, y, wide, high]: Box): Ends => [[x, y], [x + wide, y + high]]; // prettier-ignore
/** The box between two spots, in whichever order. */
export const boxFrom = (a: Spot, b: Spot): Box => [
  Math.min(a[0], b[0]),
  Math.min(a[1], b[1]),
  Math.abs(a[0] - b[0]),
  Math.abs(a[1] - b[1]),
];
