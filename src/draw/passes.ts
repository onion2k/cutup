/**
 * What there is to draw for a frame, step by step, from what `seenAt` says is there. There is no WebGL in it, so that it
 * can be tested without any. Each item is laid in a frame, and either straight on the screen over what is behind it, or in
 * one of two aside, from which a transition makes one picture that is laid over in its turn.
 */
import type { Seen, Shown } from '../core/at';
import type { Look } from '../core/project';
import { liesIn } from '../core/shapes';

export interface Size {
  readonly width: number;
  readonly height: number;
}
export type Target = 'screen' | 'from' | 'to';
/** The picture that effects are at work on, one on what the last has made. */
export const SHOT = '(shot)';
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

/** At this size and under, a picture that would have its edges go on round it is one laid over others, and has none. */
const INSET = 0.8;

function placed(shown: Shown, to: Target, sizes: ReadonlyMap<string, Size>, frame: Size): Pass[] {
  const source = sourceOf(shown);
  const size = source === undefined ? undefined : sizes.get(source);
  if (source === undefined || !size || !size.width || !size.height) return [];
  const { place, opacity } = shown;
  // At 1 it is as large as goes in the frame whole, or as small as covers it.
  const lies = liesIn(shown.what.kind, shown.fit, size, frame);
  const scale =
    Math[lies === 'cover' ? 'max' : 'min'](frame.width / size.width, frame.height / size.height) * place.size;
  const [width, height] = [size.width * scale, size.height * scale];
  // They go little by little as it is made smaller, and not all at once.
  const around = lies === 'around' ? Math.min(1, Math.max(0, (place.size - INSET) / (1 - INSET))) : 0;
  // At no strength at all it is not run, and what is left is the picture itself to the last dot.
  const effects = shown.effects.filter(({ strength }) => strength > 0);
  return [
    ...(effects.length ? [{ kind: 'take', source, width, height } as const] : []),
    ...effects.map(({ strength, ...look }) => ({ kind: 'effect', look, strength, seconds: shown.clock }) as const),
    {
      kind: 'place',
      source: effects.length ? SHOT : source,
      to,
      middle: [place.x * frame.width, place.y * frame.height],
      half: [width / 2, height / 2],
      turn: (place.turn * Math.PI) / 180,
      opacity,
      ...(around ? { around } : {}),
    },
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
