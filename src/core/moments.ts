/**
 * What an item has for a while, such as a zoom: where it may be, and where it comes to be. All of it is by the frames of the item
 * and not of the video, so that it stays on what it was put on, wherever that is moved to. `varied` in `edits.ts` has it go along
 * with a cut, a trim and a change of speed by `carried`, as it has points do, and no edit has to know of it.
 */
import { RATE, type Moment } from './project';
import type { Point, Varying } from './varying';

/** How long one is before anyone says, and the least that somebody can make it, in frames. */
export const MOMENT = { usual: 3 * RATE, least: RATE / 2 } as const;

export const over = ({ at, lasts }: Moment): number => at + lasts;
/** The one that is there at a frame of its item. */
export const momentAt = <T extends Moment>(all: readonly T[], into: number): T | undefined =>
  all.find((one) => one.at <= into && into < over(one));
/** Those of which any is in sight, in an item that lasts so long. */
export const inSight = <T extends Moment>(all: readonly T[], lasts: number): readonly T[] =>
  all.filter((one) => one.at < lasts && over(one) > 0);

/**
 * The same, with both ends of each gone where a point there would go. One that came to no time at all is still there for a
 * frame, but where another is there already, unless they may be there together.
 */
export function carried<T extends Moment>(
  all: readonly T[],
  go: (varying: Varying) => Varying,
  how: 'apart' | 'together' = 'apart',
): readonly T[] {
  const to = (at: number) => (go([{ at, value: 0, ease: 'straight' }]) as readonly Point[])[0]!.at;
  const next: T[] = [];
  for (const one of all) {
    const at = to(one.at);
    if (how === 'apart' && next.length && at < over(next.at(-1)!)) continue;
    next.push({ ...one, at, lasts: Math.max(1, to(over(one)) - at) });
  }
  return next;
}

/** From where and up to where one can be: within its item, or as far out of it as it is already, and beside the others. */
function roomFor(all: readonly Moment[], one: Moment, lasts: number): readonly [number, number] {
  const others = all.filter(({ id }) => id !== one.id);
  const before = others.filter(({ at }) => at < one.at).map(over);
  const after = others.filter(({ at }) => at >= one.at).map(({ at }) => at);
  return [Math.max(Math.min(0, one.at), ...before), Math.min(Math.max(lasts, over(one)), ...after)];
}
/** One that is to begin at a frame, for as long as is usual or as there is room for, or nothing where that is too little. */
export function newMoment(all: readonly Moment[], at: number, lasts: number): Pick<Moment, 'at' | 'lasts'> | undefined {
  if (!Number.isInteger(at) || at < 0 || at >= lasts || momentAt(all, at)) return undefined;
  const [from, to] = roomFor(all, { id: '', at, lasts: 0 }, lasts);
  // Right before an end it begins a little sooner, where it can.
  const begins = Math.max(from, Math.min(at, to - MOMENT.least));
  const long = Math.min(MOMENT.usual, to - begins);
  return long < MOMENT.least ? undefined : { at: begins, lasts: long };
}
/** When one is to begin, or where one of its ends is to be. */
export interface When {
  readonly at?: number;
  readonly from?: number;
  readonly to?: number;
}
/** All of one sooner or later, as it is or for as long as is said, or one of its ends alone, as near to there as it can be. */
export function timed<T extends Moment>(one: T, all: readonly Moment[], lasts: number, to: When): T {
  const [first, last] = roomFor(all, one, lasts);
  const near = (value: number, least: number, most: number) => Math.round(Math.max(least, Math.min(most, value))) + 0;
  // One that is shorter than can be made already is made no shorter.
  const least = Math.min(MOMENT.least, one.lasts);
  if (to.at !== undefined) return { ...one, at: near(to.at, first, last - one.lasts) };
  if (to.from !== undefined) {
    const at = near(to.from, first, over(one) - least);
    return { ...one, at, lasts: over(one) - at };
  }
  return to.to === undefined ? one : { ...one, lasts: near(to.to, one.at + least, last) - one.at };
}
