/** The sums of the timeline: frames as they are on the screen, the marks along it, and what an edge catches on. */
import { BAR, ROUND, type Beat } from '../core/onbeat';
import { endOf, RATE, type Project } from '../core/project';

/** How near an edge has to come to another to be caught by it, in pixels. */
export const CATCHES = 8;
/** How many pixels a frame can be at most. */
export const NEAREST = 16;
/** A video shorter than this is not spread over the whole of the timeline, in frames. */
const SHORT = 10 * RATE;

const two = (value: number) => String(value).padStart(2, '0');
const minutes = (seconds: number) => `${Math.floor(seconds / 60)}:${two(seconds % 60)}`;
/** Minutes and whole seconds, as in 0:07. */
export const whole = (frame: number): string => minutes(Math.floor(frame / RATE));
/**
 * Minutes and seconds to the nearest tenth, as in 0:07.4, which is what `lasting` says of a length. By `frames` it is
 * 0:07.12, which is twelve frames after seven seconds, and which most people would take for seven seconds and some.
 */
export function clock(frame: number, frames = false): string {
  if (frames) return `${whole(frame)}.${two(Math.floor(frame) % RATE)}`;
  const tenths = Math.round((Math.floor(frame) * 10) / RATE);
  return `${minutes(Math.floor(tenths / 10))}.${tenths % 10}`;
}
/** Minutes and seconds alone, where there is little room. */
export const brief = (frame: number): string => clock(frame).split('.')[0]!;
/** The same for someone who hears it. */
export function spoken(frame: number): string {
  const [mins, seconds, frames] = [Math.floor(frame / RATE / 60), Math.floor(frame / RATE) % 60, Math.floor(frame) % RATE]; // prettier-ignore
  const some = (value: number, what: string) => (value ? [`${value} ${what}${value === 1 ? '' : 's'}`] : []);
  const words = [...some(mins, 'minute'), ...some(seconds, 'second'), ...some(frames, 'frame')];
  return words.join(' ') || 'the start';
}
/** A length, in seconds. */
export const lasting = (frames: number): string => `${(frames / RATE).toFixed(1)} s`;

/** How many pixels a frame is for all of a video to be in sight, with a little to spare. */
export const fitting = (length: number, width: number): number =>
  Math.max(0.01, Math.min(NEAREST, (width * 0.94) / Math.max(SHORT, length)));

/** Each is so many tenths of a second, so that no two times that are written are the same. */
const STEPS = [3, 6, 15, 30, 60, 150, 300, 600, 900, 1800, 3600] as const;
/** How many frames there are from one time that is written to the next, for them to be so many pixels apart at least. */
export const stepFor = (scale: number, apart: number): number =>
  STEPS.find((step) => step * scale >= apart) ?? STEPS[STEPS.length - 1]!;

/** Where the others begin and end, with the start, and the line where it stands. An item does not catch on itself, nor on what is moved with it. */
export function edgesIn({ layers }: Project, but: readonly string[] = [], line?: number): number[] {
  const all = layers.flatMap(({ items }) => items.flatMap((one) => (but.includes(one.id) ? [] : [one.at, endOf(one)])));
  return [...new Set([0, ...all, ...(line === undefined ? [] : [line])])];
}
/**
 * How much farther to go, in frames, for one of `ends` to be right on an edge, where one is near enough. The nearest is
 * taken, and where two are as near, the first.
 */
export function caught(ends: readonly number[], edges: readonly number[], within: number): number {
  let best: number | undefined;
  for (const end of ends)
    for (const edge of edges) {
      const by = edge - end;
      if (Math.abs(by) <= within && (best === undefined || Math.abs(by) < Math.abs(best))) best = by;
    }
  return best ?? 0;
}

/** How far apart beats are at least for them to be marked, in pixels, which leaves room to put something between two. */
const BEATS = 16;
/** How near one has to come to a beat at most, in pixels. An edge is caught from farther off. */
const FALLS = 6;
/** Those beats that are marked, which are all that anything is caught by: only the first of each bar, or of each four, where all would be too close. */
export function beatsShown(beats: readonly Beat[], scale: number): readonly Beat[] {
  if (beats.length < 2) return beats;
  const apart = ((beats.at(-1)!.at - beats[0]!.at) / (beats.length - 1)) * scale;
  const each = [1, BAR, ROUND].find((many) => many * apart >= BEATS);
  return each ? beats.filter((one) => one.each >= each) : [];
}
/** What is heard in music at which frames: where it changes, and its beats. */
export interface Pulses {
  readonly turns: readonly number[];
  readonly beats: readonly number[];
}
/**
 * How much farther to go for one of `ends` to be on an edge, as what is heard would leave a gap of a frame or two beside one. Or
 * else to be where music changes, and only then on a beat.
 */
export function caughtOn(
  ends: readonly number[],
  edges: readonly number[],
  { turns, beats }: Pulses,
  scale: number,
): number {
  const near = (all: readonly number[]) =>
    ends.some((end) => all.some((one) => Math.abs(one - end) <= CATCHES / scale));
  const first = [edges, turns].find(near);
  return first ? caught(ends, first, CATCHES / scale) : caught(ends, beats, FALLS / scale);
}

/** How wide what an item is trimmed by is at each of its ends, as the style has it, and half of a mark beside it. */
const END = 10;
const HALF = 8;
/**
 * Where the marks of an item go, by its frames, in pixels from where it begins: the middle of each, and what it is pressed by,
 * which is `aim` wide where the next leaves it room. None is on an end of the item, which is there to trim it. Those that would
 * be go beside it, and push the next along, so that each can be pressed once it is seen closely enough.
 */
export function marksAlong(
  frames: readonly number[],
  scale: number,
  lasts: number,
  aim: number,
): readonly { readonly at: number; readonly left: number; readonly width: number }[] {
  const long = lasts * scale;
  const end = Math.min(END, long * 0.3);
  const least = Math.min(end + HALF, long / 2);
  const gap = (i: number) => Math.min(2 * HALF, (frames[i]! - frames[i - 1]!) * scale);
  const middles: number[] = [];
  frames.forEach((frame, i) => middles.push(Math.max(frame * scale, i ? middles[i - 1]! + gap(i) : least)));
  for (let i = frames.length - 1; i >= 0; i--) {
    const most = i === frames.length - 1 ? long - least : middles[i + 1]! - gap(i + 1);
    middles[i] = Math.max(0, Math.min(middles[i]!, most));
  }
  return middles.map((at, i) => {
    const [before, after] = [i ? (middles[i - 1]! + at) / 2 : end, i < frames.length - 1 ? (at + middles[i + 1]!) / 2 : long - end]; // prettier-ignore
    const left = Math.max(before, Math.min(at - aim / 2, long - end - aim));
    return { at, left, width: Math.max(0, Math.min(after, left + aim) - left) };
  });
}
