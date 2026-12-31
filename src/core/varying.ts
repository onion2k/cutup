/**
 * A number that is the same all through an item, or one that goes from point to point as it plays. The points are kept by
 * the frames of their item, so that an item can be moved, trimmed or cut in two and be worth the same at every frame.
 */

export const EASES = ['straight', 'soft', 'hold'] as const;
export interface Point {
  /** In frames from the start of its item. It may lie outside it, once that has been trimmed. */
  readonly at: number;
  readonly value: number;
  /** How it goes from here to the next: evenly, gently at both ends, or all at once when that comes. */
  readonly ease: (typeof EASES)[number];
  /**
   * Said of the last point of what is to go all through its item, whatever that comes to last. A point somebody put can come
   * to lie at the very end too, by a cut, and is not to be moved by the next trim.
   */
  readonly ends?: true;
}
/** Points are in order, no two at one frame, and there is at least one. */
export type Varying = number | readonly Point[];

export function valueAt(varying: Varying, frame: number): number {
  if (typeof varying === 'number') return varying;
  const next = varying.findIndex((point) => point.at > frame);
  const from = varying[next < 0 ? varying.length - 1 : Math.max(0, next - 1)]!;
  const to = varying[Math.max(0, next)]!;
  if (next <= 0 || from.ease === 'hold') return from.value;
  const part = (frame - from.at) / (to.at - from.at);
  return from.value + (to.value - from.value) * (from.ease === 'soft' ? part * part * (3 - 2 * part) : part);
}

/** All of these as they are at a frame, and the very same where none of them varies. */
export function settingsAt(
  settings: Readonly<Record<string, Varying>>,
  frame: number,
): Readonly<Record<string, number>> {
  const all = Object.entries(settings);
  if (all.every((one): one is [string, number] => typeof one[1] === 'number'))
    return settings as Record<string, number>;
  return Object.fromEntries(all.map(([key, one]) => [key, valueAt(one, frame)]));
}

/** The same, for an item that begins so many frames later in it. */
export const shifted = (varying: Varying, later: number): Varying =>
  typeof varying === 'number' || !later ? varying : varying.map((point) => ({ ...point, at: point.at - later }));

/** Whether it goes from the first frame of an item to its very end, which is after the last frame that there is to put a point at. */
export const through = (varying: Varying, lasts: number): boolean =>
  typeof varying !== 'number' &&
  varying.length > 1 &&
  varying[0]!.at === 0 &&
  varying.at(-1)!.at === lasts &&
  !!varying.at(-1)!.ends;
/** The same, for an item that lasts longer or less: what went all through it goes on doing so, and all else stays where it is. */
export const fitted = (varying: Varying, was: number, is: number): Varying =>
  was !== is && through(varying, was) ? stretched(varying, is / was) : varying;

/**
 * The same, for an item gone through in `by` of the time. Where two points come to one frame, the later stays. One that is
 * within the first `was` frames stays within the first `is`, or that at the last of them would come to be after it.
 */
export function stretched(varying: Varying, by: number, was = -Infinity, is = Infinity): Varying {
  if (typeof varying === 'number') return varying;
  const to = (at: number) => (at < was ? Math.min(Math.round(at * by), is - 1) : Math.round(at * by));
  // With 0 added there is no nought below nought, which is not kept as one when it is saved.
  const all = varying.map((point) => ({ ...point, at: to(point.at) + 0 }));
  return all.filter((point, i) => point.at !== all[i + 1]?.at);
}
