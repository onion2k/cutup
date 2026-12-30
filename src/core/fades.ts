/**
 * How a sound comes in from nothing at its start, and goes at its end. An item that is cut in two inside a fade keeps to it
 * in both halves, so each may say how much of the fade came before it, or is still to come after it.
 */
import type { Fades, Item } from './project';

/** A sound that is coming in and one that is going out are together as loud as either is alone. */
export const rises = (part: number) => Math.sin((Math.PI / 2) * Math.max(0, Math.min(1, part)));

/** As it is written: only what says something, and nothing at all for no fade. */
export function fading({ in: comes, out: goes, gone = 0, left = 0 }: Fades): { readonly fades?: Fades } {
  const [begins, ends] = [gone < comes ? comes : 0, left < goes ? goes : 0];
  if (!begins && !ends) return {};
  return { fades: { in: begins, out: ends, ...(begins && gone ? { gone } : {}), ...(ends && left ? { left } : {}) } };
}

/** What of its fades is in the part of an item from one of its frames up to another. */
export function fadesWithin({ fades, lasts }: Item, from: number, to: number): { readonly fades?: Fades } {
  if (!fades) return {};
  const { gone = 0, left = 0 } = fades;
  return fading({ ...fades, gone: gone + from, left: left + lasts - to });
}

/** How loud its fades leave it, so many frames into it. */
export function fadeAt({ fades, lasts }: Pick<Item, 'fades' | 'lasts'>, on: number): number {
  if (!fades) return 1;
  const { in: comes, out: goes, gone = 0, left = 0 } = fades;
  return (comes ? rises((on + gone) / comes) : 1) * (goes ? rises((lasts - on + left) / goes) : 1);
}
