/**
 * What there is to draw for a frame, step by step, from what `seenAt` says is there. There is no WebGL in it, so that it
 * can be tested without any. Each item is laid in a frame, and either straight on the screen over what is behind it, or in
 * one of two aside, from which a transition makes one picture that is laid over in its turn.
 */
import type { Seen, Shown } from '../core/at';
import type { Look } from '../core/project';

export interface Size {
  readonly width: number;
  readonly height: number;
}
export type Target = 'screen' | 'from' | 'to';
export type Pass =
  | {
      readonly kind: 'place';
      readonly source: string;
      readonly to: Target;
      /** In pixels of the whole frame, however small it is drawn, from the top left: where its middle is, and how far from there its sides are. */
      readonly middle: readonly [number, number];
      readonly half: readonly [number, number];
      /** Clockwise, in radians. */
      readonly turn: number;
      readonly opacity: number;
    }
  /** Nothing at all in one of the two, as its item is not there to be drawn. */
  | { readonly kind: 'clear'; readonly to: Exclude<Target, 'screen'> }
  /** What is in `from` becoming what is in `to`, laid on the screen. */
  | { readonly kind: 'join'; readonly transition: Look; readonly progress: number };

/** What its picture is known by. A video is one for each item, as two can be at different places in the same file, and so is a card. */
export const sourceOf = ({ item, what }: Pick<Shown, 'item' | 'what'>): string | undefined =>
  what.kind === 'image' ? what.media : what.kind === 'sound' ? undefined : item;

function placed(shown: Shown, to: Target, sizes: ReadonlyMap<string, Size>, frame: Size): Pass | undefined {
  const source = sourceOf(shown);
  const size = source === undefined ? undefined : sizes.get(source);
  if (source === undefined || !size || !size.width || !size.height) return undefined;
  const { place, opacity } = shown;
  // At 1 it is as large as goes in the frame whole, or as small as covers it.
  const scale = Math[shown.fit ? 'max' : 'min'](frame.width / size.width, frame.height / size.height) * place.size;
  return {
    kind: 'place',
    source,
    to,
    middle: [place.x * frame.width, place.y * frame.height],
    half: [(size.width * scale) / 2, (size.height * scale) / 2],
    turn: (place.turn * Math.PI) / 180,
    opacity,
  };
}

/**
 * `sizes` are those of the pictures that are at hand, upright. One that is not is left out. The frame is that of the
 * project, as the sides of a small preview are rounded, and what fills the one would not quite fill the other.
 */
export function passesFor(seen: readonly Seen[], sizes: ReadonlyMap<string, Size>, frame: Size): Pass[] {
  return seen.flatMap((one): Pass[] => {
    if ('one' in one) {
      const pass = placed(one.one, 'screen', sizes, frame);
      return pass ? [pass] : [];
    }
    const { transition, progress } = one;
    return [
      placed(one.from, 'from', sizes, frame) ?? { kind: 'clear', to: 'from' },
      placed(one.to, 'to', sizes, frame) ?? { kind: 'clear', to: 'to' },
      { kind: 'join', transition, progress },
    ];
  });
}
