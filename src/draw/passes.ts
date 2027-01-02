/**
 * What there is to draw for a frame, step by step, from what `seenAt` says is there. There is no WebGL in it, so that it
 * can be tested without any. Each item is laid in a frame, and either straight on the screen over what is behind it, or in
 * one of two aside, from which a transition makes one picture that is laid over in its turn.
 */
import type { Seen, Shown } from '../core/at';
import type { Look } from '../core/project';
import { hasRim } from '../core/panes';
import { laidIn, type Pane, type Sides } from '../core/spots';

export type Size = Sides;
export type Target = 'screen' | 'from' | 'to';
/** The picture that effects are at work on, one on what the last has made. */
export const SHOT = '(shot)';
/** From the left, from the top, to the right and to the bottom, in pixels of the whole frame. */
export interface Inside {
  readonly box: readonly [number, number, number, number];
  /** How round its corners are, and how wide a white edge is within it, in the same pixels. */
  readonly round?: number;
  readonly rim?: number;
}
export type Pass =
  | {
      readonly kind: 'place';
      /** By its name in `sourceOf`, or `SHOT`. */
      readonly source: string;
      readonly to: Target;
      /** In pixels of the whole frame, however small it is drawn, from the top left: where its middle is, and how far from there its sides are. */
      readonly middle: readonly [number, number];
      readonly half: readonly [number, number];
      /** Clockwise, in radians. */
      readonly turn: number;
      readonly opacity: number;
      /** That its edges go on from it to those of the frame, and how solid they are there. */
      readonly around?: number;
      /** The box that it is cut off at, and nothing of it is beyond. */
      readonly inside?: Inside;
    }
  /** A picture made the shot, upright and by itself, as large as it is laid, in pixels of the whole frame. */
  | { readonly kind: 'take'; readonly source: string; readonly width: number; readonly height: number }
  | { readonly kind: 'effect'; readonly look: Look; readonly strength: number; readonly seconds: number }
  /** Nothing at all in one of the two, as its item is not there to be drawn. */
  | { readonly kind: 'clear'; readonly to: Exclude<Target, 'screen'> }
  /** What is in `from` becoming what is in `to`, laid on the screen. */
  | { readonly kind: 'join'; readonly transition: Look; readonly progress: number };

/** What its picture is known by. A video is one for each item, as two can be at different places in the same file, and so is a card. */
export const sourceOf = ({ item, what }: Pick<Shown, 'item' | 'what'>): string | undefined =>
  what.kind === 'image' ? what.media : what.kind === 'sound' ? undefined : item;

/** What the picture of all that is drawn on an item is known by. */
export const marksOf = (item: string): string => `marks ${item}`;

/** At this size and under, a picture that would have its edges go on round it is one laid over others, and has none. */
const INSET = 0.8;

/** How wide the white edge is of a small picture that lies over another, in parts of the shorter side of the frame. */
const RIM = 0.004;
/** Two that meet say the very same number of where they do, or a line of what is behind would be seen there at some sizes. */
const exact = (value: number) => Math.round(value * 1000) / 1000;
/** A pane as the box that what lies in it is cut off at. */
export const insideOf = (pane: Pane, { width, height }: Size): Inside => ({
  box: [pane.x * width, pane.y * height, (pane.x + pane.wide) * width, (pane.y + pane.high) * height].map(exact) as [number, number, number, number], // prettier-ignore
  ...(hasRim(pane) ? { rim: Math.min(width, height) * RIM } : {}),
});

function placed(shown: Shown, to: Target, sizes: ReadonlyMap<string, Size>, frame: Size): Pass[] {
  const source = sourceOf(shown);
  const size = source === undefined ? undefined : sizes.get(source);
  if (source === undefined || !size || !size.width || !size.height) return [];
  const { place, opacity, fit, pane, larger = 1 } = shown;
  const { middle, half, turn, lies } = laidIn({ kind: shown.what.kind, fit, place }, size, frame, pane);
  const [width, height] = [half[0] * 2, half[1] * 2];
  // They go little by little as it is made smaller, and not all at once. One that is gone in to is as it was without.
  const around = lies === 'around' ? Math.min(1, Math.max(0, (place.size / larger - INSET) / (1 - INSET))) : 0;
  // At no strength at all it is not run, and what is left is the picture itself to the last dot.
  const effects = shown.effects.filter(({ strength }) => strength > 0);
  // A picture as large as the frame, laid right over it, and cut off where what it is on is.
  const over = frame.width / 2;
  const marks = marksOf(shown.item);
  const marked = shown.marks && sizes.has(marks) ? [{ kind: 'place', source: marks, to, middle: [over, frame.height / 2], half: [over, frame.height / 2], turn: 0, opacity } as const] : []; // prettier-ignore
  return [
    ...(effects.length ? [{ kind: 'take', source, width, height } as const] : []),
    ...effects.map(({ strength, ...look }) => ({ kind: 'effect', look, strength, seconds: shown.clock }) as const),
    {
      kind: 'place',
      source: effects.length ? SHOT : source,
      to,
      middle,
      half,
      turn,
      opacity,
      ...(around ? { around } : {}),
      ...(pane ? { inside: insideOf(pane, frame) } : {}),
    },
    ...marked,
  ];
}

/**
 * `sizes` are those of the pictures that are at hand, upright. One that is not is left out. The frame is that of the
 * project, as the sides of a small preview are rounded, and what fills the one would not quite fill the other.
 */
export function passesFor(seen: readonly Seen[], sizes: ReadonlyMap<string, Size>, frame: Size): Pass[] {
  return seen.flatMap((one): Pass[] => {
    if ('one' in one) return placed(one.one, 'screen', sizes, frame);
    const { transition, progress } = one;
    const side = (shown: Shown, to: 'from' | 'to'): Pass[] => {
      const passes = placed(shown, to, sizes, frame);
      return passes.length ? passes : [{ kind: 'clear', to }];
    };
    return [...side(one.from, 'from'), ...side(one.to, 'to'), { kind: 'join', transition, progress }];
  });
}
