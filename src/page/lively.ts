/**
 * What the page does so that what goes on in it can be followed: how loud it is as it plays, what the line is over, and whether
 * anything is to glide at all. How each thing moves is said in the style, and only for whoever has not asked for less motion.
 */
import { MOMENTS, type Stereo } from '../core/mix';
import { RATE } from '../core/project';

/** How something out of sight is brought in to it: at once for whoever has asked their system for less motion. */
export const gently = (): ScrollBehavior =>
  matchMedia('(prefers-reduced-motion: no-preference)').matches ? 'smooth' : 'auto';

/** How much of what it was a level has at the next look, where it is quieter by then, so that it falls and does not flicker. */
const FALLS = 0.8;
/** How loud a mix is at a time, from 0 to 1, a little up for what is quiet, as an ear has it. `was` is what it was at the last look. */
export function levelAt(mix: Stereo | undefined, seconds: number, was = 0): number {
  const from = Math.max(0, Math.floor(seconds * MOMENTS));
  let most = 0;
  if (mix)
    for (const side of [mix.left, mix.right])
      for (let i = from; i < Math.min(side.length, from + MOMENTS / RATE); i += 4) most = Math.max(most, Math.abs(side[i]!)); // prettier-ignore
  const now = Math.max(Math.sqrt(Math.min(1, most)), was * FALLS);
  return now < 0.01 ? 0 : now;
}

/** Something that is there for a while, from one frame up to another, and what shows it. */
export interface Lit {
  readonly from: number;
  readonly to: number;
  readonly element: Element;
}
/** Marks those that are there at a frame as `now`. It is done with each frame as it plays, so nothing else is touched. */
export function light(all: readonly Lit[], frame: number): void {
  for (const { from, to, element } of all) {
    const is = from <= frame && frame < to;
    if (element.classList.contains('now') !== is) element.classList.toggle('now', is);
  }
}
