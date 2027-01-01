/**
 * How words come on: each letter, each word or all of them in one of several ways, one after another. Here is how far on each
 * piece is at a frame and how it lies then, as plain numbers, so that whoever draws them has nothing to work out. All of it
 * goes by frames, so that a frame is always the same.
 */
import { RATE, type Appearing, type By } from './project';

export const BYS = ['letter', 'word', 'all'] as const satisfies readonly By[];
/** How long all the words of a card take, in frames, before anyone says, and those of a caption, which is soon gone. */
export const USUAL_COMING = { card: RATE, caption: 12 } as const;
export const COMING = { least: 3, most: 5 * RATE } as const;

/** How a piece lies on its way: how far off and how large, in heights of its line and in parts of itself. */
export interface Pose {
  /** Towards where its line ends, and down. */
  readonly along: number;
  readonly down: number;
  readonly size: number;
  readonly opacity: number;
  /** To the right, in widths of the whole frame, so that it can begin past the edge of it. */
  readonly far: number;
  /** In whole turns. */
  readonly turn: number;
  /** How much of it is there yet, from where it begins to be read. */
  readonly shown: number;
}
/** What is seen of one at a frame: which way, and how many frames of it are over. */
export interface Arriving extends Pick<Appearing, 'id' | 'by' | 'lasts'> {
  readonly into: number;
}
interface Way {
  readonly name: string;
  /** From nought, as it is first seen, to 1. At 1 it lies as it does for good. */
  readonly pose: (t: number) => Partial<Pose>;
  /** It comes out from behind the edge of its own line, and nothing of it is seen past that. */
  readonly behind?: true;
  /** It goes on for as long as the card is there, and moves all of its words as one. `going.ts` has how. */
  readonly throughout?: true;
  /** Each is there all at once, in its turn. All of them at once would be no way of coming, so it is never by that. */
  readonly sudden?: true;
}

const slowing = (t: number) => 1 - (1 - t) ** 3;
/** As solid as it will be well before it is at rest, or its last steps would not be seen. */
const soon = (t: number) => Math.min(1, t * 2);
/** A little past where it is going, and back. */
const past = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
/** Falls, and comes up again less each time. */
function bouncing(t: number): number {
  const [much, part] = [7.5625, 2.75];
  if (t < 1 / part) return much * t * t;
  if (t < 2 / part) return much * (t - 1.5 / part) ** 2 + 0.75;
  if (t < 2.5 / part) return much * (t - 2.25 / part) ** 2 + 0.9375;
  return much * (t - 2.625 / part) ** 2 + 0.984375;
}

/** How bright a lamp is that comes on badly, in even steps. */
const FLICKER = [0.5, 0, 0.8, 0.2, 0, 1, 0.4, 1, 0.7, 1] as const;

/** All the ways there are. An id that was given out is kept. */
export const WAYS = {
  fade: { name: 'Fade in', pose: (t) => ({ opacity: t }) },
  drop: { name: 'Drop in', pose: (t) => ({ down: 0.6 * (slowing(t) - 1), opacity: soon(t) }) },
  rise: { name: 'Rise up', pose: (t) => ({ down: 0.6 * (1 - slowing(t)), opacity: soon(t) }) },
  slide: { name: 'Slide in', pose: (t) => ({ along: 0.7 * (slowing(t) - 1), opacity: soon(t) }) },
  reveal: { name: 'Reveal', behind: true, pose: (t) => ({ down: 1.25 * (1 - slowing(t)) }) },
  pop: { name: 'Pop', pose: (t) => ({ size: Math.max(0, past(t)), opacity: soon(t) }) },
  bounce: { name: 'Bounce', pose: (t) => ({ down: 0.7 * (bouncing(t) - 1), opacity: soon(t) }) },
  type: { name: 'Typewriter', sudden: true, pose: () => ({}) },
  slideright: { name: 'Slide in from the right', pose: (t) => ({ along: 0.7 * (1 - slowing(t)), opacity: soon(t) }) },
  flyleft: { name: 'Fly in from the left', pose: (t) => ({ far: slowing(t) - 1 }) },
  flyright: { name: 'Fly in from the right', pose: (t) => ({ far: 1 - slowing(t) }) },
  zoom: { name: 'Zoom in', pose: (t) => ({ size: 1 + 1.4 * (1 - slowing(t)), opacity: soon(t) }) },
  spin: { name: 'Spin in', pose: (t) => ({ turn: 0.5 * (slowing(t) - 1), size: slowing(t), opacity: soon(t) }) },
  wipe: { name: 'Wipe', pose: (t) => ({ shown: t }) },
  flicker: { name: 'Flicker on', pose: (t) => ({ opacity: FLICKER[Math.floor(t * FLICKER.length)] ?? 1 }) },
  across: { name: 'Slide across the screen', throughout: true, pose: () => ({}) },
  ticker: { name: 'Run along in one line', throughout: true, pose: () => ({}) },
  roll: { name: 'Roll up like credits', throughout: true, pose: () => ({}) },
  turns: { name: 'One part at a time', throughout: true, pose: () => ({}) },
  drift: { name: 'Drift slowly', throughout: true, pose: () => ({}) },
  // Of one that is drawn from its text alone. `figures.ts` has how.
  build: { name: 'Build up', throughout: true, pose: () => ({}) },
  grow: { name: 'Grow slowly', throughout: true, pose: () => ({}) },
} as const satisfies Record<string, Way>;
export type WayId = keyof typeof WAYS;
export const wayOf = (id: string): Way | undefined => (Object.hasOwn(WAYS, id) ? WAYS[id as WayId] : undefined);
/** Whether it goes on for as long as the card is there. No caption is there long enough for one that does. */
export const isThroughout = (id: string): boolean => !!wayOf(id)?.throughout;

/** How much of all the time one piece takes at the least, and how much of one is over as the next begins. */
const SHARE = 0.35;
const LAPS = 0.35;

/** How far on one piece of so many is, from nought to 1, or nothing where it is not to be seen yet. */
export function turnOf({ id, lasts, into }: Arriving, i: number, many: number): number | undefined {
  if (into >= lasts) return 1;
  if (wayOf(id)?.sudden) return into >= Math.floor((lasts * i) / many) ? 1 : undefined;
  const each = lasts * Math.max(SHARE, 1 / (1 + (many - 1) * LAPS));
  const begins = many > 1 ? ((lasts - each) * i) / (many - 1) : 0;
  // By the middle of the frame, so that there is something of it in the first, and it is not at rest before the last.
  const t = (into + 0.5 - begins) / each;
  return t <= 0 ? undefined : Math.min(1, t);
}
export const poseOf = (id: string, t: number): Pose => ({
  ...{ along: 0, down: 0, size: 1, opacity: 1, far: 0, turn: 0, shown: 1 },
  ...(t < 1 ? wayOf(id)?.pose(t) : {}),
});

/** What there is to see of it so many frames after it began, or nothing once it is over or where the way is not known. */
export function arrivingAt(appears: Appearing | undefined, into: number, most = Infinity): Arriving | undefined {
  if (!appears || !wayOf(appears.id) || isThroughout(appears.id)) return undefined;
  const { id, by, gone = 0 } = appears;
  const [lasts, on] = [Math.min(appears.lasts, most), Math.max(0, into) + gone];
  return on < lasts ? { id, by, lasts, into: on } : undefined;
}
/**
 * The same of a card, so many frames into it, which becomes what is seen for the first `over` of them. One that goes on
 * throughout begins with the card and ends with it, and one that was cut goes by how long it was before.
 */
export function movingAt(
  appears: Appearing | undefined,
  into: number,
  over: number,
  lasts: number,
): Arriving | undefined {
  if (!appears || !isThroughout(appears.id)) return arrivingAt(appears, into - over);
  const { id, by, gone = 0, whole = lasts } = appears;
  return { id, by, lasts: whole, into: Math.min(into + gone, whole - 1) };
}
/** For how many of the frames that a caption is there its words are coming. */
export const comingOf = (appears: Appearing | undefined, there: number): number =>
  appears && wayOf(appears.id) && !isThroughout(appears.id) ? Math.min(appears.lasts, Math.floor(there / 2)) : 0;

/** The same for both of two, cut so many frames into a card of so many, the first `over` of which it was coming itself. */
export function cutIn(
  appears: Appearing,
  by: number,
  over: number,
  lasts: number,
): readonly [Appearing, Appearing | undefined] {
  // prettier-ignore
  if (!isThroughout(appears.id)) return [appears, comingAfter(appears, by - over)];
  const { gone = 0, whole = lasts } = appears;
  return [
    { ...appears, whole },
    { ...appears, whole, gone: Math.min(gone + by, whole - 1) },
  ];
}
/** What is left of it for the second of two, cut so many frames after it began, or nothing where it was over. */
export function comingAfter({ gone = 0, ...rest }: Appearing, by: number): Appearing | undefined {
  const over = gone + by;
  return over < rest.lasts ? { ...rest, ...(over > 0 ? { gone: over } : {}) } : undefined;
}
/** The same with other things said of it. It begins from its start again. */
export function comes(was: Appearing | undefined, changes: Partial<Appearing>, usual: number): Appearing | undefined {
  const { id, by = 'word', lasts = usual } = { ...was, ...changes };
  if (!id || !Number.isFinite(lasts) || !BYS.includes(by)) return undefined;
  return {
    id,
    by: wayOf(id)?.sudden && by === 'all' ? 'letter' : by,
    lasts: Math.max(COMING.least, Math.min(COMING.most, Math.round(lasts))),
  };
}

const letters = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const RIGHT = /[\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u;
/** Those whose letters are joined to each other, which would come apart. */
const JOINED =
  /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Nko}\p{Script=Mongolian}\p{Script=Devanagari}\p{Script=Bengali}]/u;
/**
 * What comes by itself of a line, in order, with all that is before it in the line. Letters are as they are seen, so that an
 * emoji or an accent is one. What is read from right to left comes by the word, and where some of a line is read the other
 * way it comes whole, as its words do not lie in the order they are said in.
 */
export function piecesOf(line: string, by: By): { readonly text: string; readonly before: string }[] {
  const right = RIGHT.test(line);
  if (by === 'all' || (right && /[\p{Script=Latin}\p{N}]/u.test(line))) return line ? [{ text: line, before: '' }] : [];
  return [...line.matchAll(/\S+/g)].flatMap(({ 0: word, index }) => {
    const before = line.slice(0, index);
    if (by === 'word' || right || JOINED.test(word)) return [{ text: word, before }];
    return [...letters.segment(word)].map(({ segment, index }) => ({ text: segment, before: before + word.slice(0, index) })); // prettier-ignore
  });
}
