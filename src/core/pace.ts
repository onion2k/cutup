/** How fast a video would go that is cut to a piece of music, before there is any: where its cuts would be, and how long its shots. */
import { rateOf } from './onbeat';
import { markedOf } from './onturn';
import { PARTS, RATE, type Beats, type Turns } from './project';

/** What can be cut to: where it changes, or every so many beats, from where a bar begins. */
export const PACES = [
  ['turns', 'Changes in the music', 0],
  ['16', 'Every 4 bars', 16],
  ['8', 'Every 2 bars', 8],
  ['4', 'Every bar', 4],
  ['1', 'Every beat', 1],
] as const;
export type PaceId = (typeof PACES)[number][0];
/** Nearer to the beginning or the end than this, in seconds, nobody would cut. */
const NEAREST = 0.25;

/** What was heard in a file, by its places there, and how long that is, in hundredths of a frame. */
export interface Listened {
  readonly turns: Turns;
  readonly beats: Beats;
  readonly lasts: number;
}
const seconds = (place: number) => place / PARTS / RATE;

/** Where in it the changes are that are marked, in seconds, as they will be on the timeline. */
export const changesIn = ({ turns }: Listened): readonly number[] => markedOf(turns).map(seconds);
/** Where the cuts would be, in seconds and in order. */
export function cutsBy(pace: PaceId, its: Listened): readonly number[] {
  const every = PACES.find(([id]) => id === pace)![2];
  const { at, bar } = its.beats;
  const all = every ? at.filter((_, i) => (i - bar) % every === 0).map(seconds) : changesIn(its);
  return all.filter((one) => one >= NEAREST && one <= seconds(its.lasts) - NEAREST);
}

/** What that comes to, in a few words. */
export function paceSaid(pace: PaceId, its: Listened): string {
  const cuts = cutsBy(pace, its);
  const rate = rateOf(its.beats);
  const beat = rate ? ` ${Math.round(rate)} beats a minute.` : ' No clear beat was heard.';
  if (pace !== 'turns' && !rate) return beat.trim();
  if (!cuts.length) return `${pace === 'turns' ? 'No clear change was heard' : 'It is too short to be cut so'}.${beat}`;
  const ends = [0, ...cuts, seconds(its.lasts)];
  const long = ends.slice(1).map((one, i) => one - ends[i]!);
  const shots = `${long.length} shots`;
  if (pace !== 'turns') {
    // By the beat, as the first shot and the last are only what is left.
    const each = (PACES.find(([id]) => id === pace)![2] * 60) / rate!;
    return `${shots} of about ${each.toFixed(1)} s.${beat}`;
  }
  const [least, most] = [Math.min(...long), Math.max(...long)].map((one) => one.toFixed(1)) as [string, string];
  const some = least === most ? `of ${least} s` : `of ${least} to ${most} s, ${(seconds(its.lasts) / long.length).toFixed(1)} s on average`; // prettier-ignore
  return `${shots} ${some}.${beat}`;
}
