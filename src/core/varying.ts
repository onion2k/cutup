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

/** The same, for an item that begins so many frames later in it. */
export const shifted = (varying: Varying, later: number): Varying =>
  typeof varying === 'number' || !later ? varying : varying.map((point) => ({ ...point, at: point.at - later }));

/** The same, for an item gone through in `by` of the time. Where two points come to one frame, the later stays. */
export function stretched(varying: Varying, by: number): Varying {
  if (typeof varying === 'number') return varying;
  // With 0 added there is no nought below nought, which is not kept as one when it is saved.
  const all = varying.map((point) => ({ ...point, at: Math.round(point.at * by) + 0 }));
  return all.filter((point, i) => point.at !== all[i + 1]?.at);
}
