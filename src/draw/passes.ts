/**
 * What there is to draw for a frame, step by step, from what `seenAt` says is there. There is no WebGL in it, so that it
 * can be tested without any. Each item is laid in a frame, and either straight on the screen over what is behind it, or in
 * one of two aside, from which a transition makes one picture that is laid over in its turn.
 */
import type { Seen, Shown } from '../core/at';
import { USUAL_TRANSITION, type Look } from '../core/project';
import { nameOfMount, type Mounted } from '../core/mounts';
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
  /** That those at the top are not, as something else goes on above them. */
  readonly sharp?: true;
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
      /** That it lies on what is in there already, and not in an empty one. The screen always has what is there. */
      readonly over?: true;
    }
  /** A picture made the shot, upright and by itself, as large as it is laid, in pixels of the whole frame. */
  | { readonly kind: 'take'; readonly source: string; readonly width: number; readonly height: number }
  | { readonly kind: 'effect'; readonly look: Look; readonly strength: number; readonly seconds: number }
  /** Nothing at all in one of the two, as its item is not there to be drawn. */
  | { readonly kind: 'clear'; readonly to: Exclude<Target, 'screen'> }
  /** All that is in one of the two made less solid, as one picture. */
  | { readonly kind: 'fade'; readonly to: Exclude<Target, 'screen'>; readonly opacity: number }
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
/** A pane as the box that what lies in it is cut off at. What has a frame round it has no edge of its own. */
export const insideOf = (pane: Pane, { width, height }: Size, mount?: Mounted): Inside => ({
  box: [pane.x * width, pane.y * height, (pane.x + pane.wide) * width, (pane.y + pane.high) * height].map(exact) as [number, number, number, number], // prettier-ignore
  ...(mount ? { round: mount.round, ...(mount.sharp ? { sharp: true } : {}) } : hasRim(pane) ? { rim: Math.min(width, height) * RIM } : {}), // prettier-ignore
});

function laid(shown: Shown, to: Target, sizes: ReadonlyMap<string, Size>, frame: Size): Pass[] {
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
  // A picture as large as the frame, laid right over it, and cut off as what it is on is, whose white edge it has no more of.
  const [middled, drawn] = [[frame.width / 2, frame.height / 2] as const, marksOf(shown.item)];
  const inside = pane && { ...insideOf(pane, frame, shown.mount), rim: 0 };
  const marked: Pass[] = shown.marks && sizes.has(drawn) ? [{ kind: 'place', source: drawn, to, middle: middled, half: middled, turn: 0, opacity, ...(inside ? { inside } : {}), ...(to === 'screen' ? {} : { over: true }) }] : []; // prettier-ignore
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
      ...(pane ? { inside: insideOf(pane, frame, shown.mount) } : {}),
    },
    ...marked,
  ];
}

/**
 * One with what is round it: that first, the clip on it, and what of it lies over the clip. Where it is not wholly solid, or is
 * becoming something else, all of it is put together first, or what is beneath the clip would be seen through it.
 */
function placed(shown: Shown, to: Target, sizes: ReadonlyMap<string, Size>, frame: Size): Pass[] {
  const { mount, opacity } = shown;
  if (!mount) return laid(shown, to, sizes, frame);
  const aside = to === 'screen' && opacity < 1;
  const onto = aside ? 'to' : to;
  const clip = laid({ ...shown, opacity: 1 }, onto, sizes, frame);
  if (!clip.length) return [];
  const source = nameOfMount(mount);
  const middle = [frame.width / 2, frame.height / 2] as const;
  const whole = { kind: 'place', source, to: onto, middle, half: middle, turn: 0, opacity: 1 } as const;
  const [x, y, w, h] = mount.over?.box ?? [0, 0, 0, 0];
  const its = sizes.has(source);
  const all: Pass[] = [
    ...(its ? [whole] : []),
    ...clip,
    ...(its && mount.over ? [{ ...whole, inside: { box: [x, y, x + w, y + h], round: mount.over.round } } as const] : []), // prettier-ignore
  ];
  const first = all.findIndex(({ kind }) => kind === 'place');
  const together = all.map((one, i): Pass => (one.kind === 'place' && onto !== 'screen' && i > first ? { ...one, over: true } : one)); // prettier-ignore
  if (aside) return [...together, { kind: 'clear', to: 'from' }, { kind: 'join', transition: USUAL_TRANSITION, progress: opacity }]; // prettier-ignore
  return opacity < 1 && onto !== 'screen' ? [...together, { kind: 'fade', to: onto, opacity }] : together;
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
