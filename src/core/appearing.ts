/**
 * How words come on: each letter, each word or all of them in one of several ways, one after another. Here is how far on each
 * piece is at a frame and how it lies then, as plain numbers, so that whoever draws them has nothing to work out. All of it
 * goes by frames, so that a frame is always the same.
 */
import { RATE, type Appearing, type By } from './project';

export const BYS = ['letter', 'word', 'all'] as const satisfies readonly By[];
/** How long all the words of a card take, in frames, before anyone says, and those of a caption, which is soon gone. */
export const USUAL_COMING = { card: RATE, caption: 12, leaves: 20 } as const;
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
  /** How wide and how high it is, in parts of itself, where that is not by its size alone. */
  readonly wide: number;
  readonly tall: number;
  /** How far its edges are spread, in heights of its line. */
  readonly blur: number;
  /** Of one that goes: what is there of it is its end, as its beginning was the first to go. */
  readonly ends?: true;
  /** A bar of colour over it, from where along it to where, in parts of its width. */
  readonly bar?: readonly [number, number];
}
/** What is seen of one at a frame: which way, and how many frames of it are over. */
export interface Arriving extends Pick<Appearing, 'id' | 'by' | 'lasts'> {
  readonly into: number;
  /** They are on their way out, and `into` is how much there is still to come of that. */
  readonly leaves?: true;
}
interface Way {
  readonly name: string;
  /** What it is called where words leave by it, which not every way is good for. */
  readonly goes?: string;
  /** From nought, as it is first seen, to 1. At 1 it lies as it does for good. `i` is which piece it is. */
  readonly pose: (t: number, i: number) => Partial<Pose>;
  /** What a piece says on its way, where that is not itself. */
  readonly says?: (text: string, t: number, i: number) => string;
  /** Of one that goes on throughout piece by piece: how each lies so many frames into the card. */
  readonly keeps?: (into: number, i: number) => Partial<Pose>;
  /** What of them always comes by itself, where that is not for anyone to choose. */
  readonly only?: By;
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
/** Something between nought and 1 that is the same each time for the same numbers, and like none beside it. */
const odd = (a: number, b: number) => {
  const all = Math.sin(a * 127.1 + b * 311.7 + 1) * 43758.5453;
  return all - Math.floor(all);
};

/** What stands in for a letter or a number that is not known yet. */
const OTHERS = 'ABCDEFGHJKLMNPQRSTUVXYZ0123456789#%&?';
/** Words whose letters are found out one after another. Those that are no Latin letters are there from the first. */
function found(text: string, t: number, i: number): string {
  const all = [...text];
  const there = Math.floor(t * (all.length + 1));
  const step = Math.floor(t * 12);
  return all.map((one, k) => (k < there || !/[\p{Script=Latin}\p{N}]/u.test(one) ? one : OTHERS[Math.floor(odd(i * 31 + k, step) * OTHERS.length)])).join(''); // prettier-ignore
}
/** Its numbers on their way up from nought, with their commas and their points where those are in the end. */
function counted(text: string, t: number): string {
  return text.replace(/\d[\d,.]*\d|\d/g, (number) => {
    const digits = number.replace(/\D/g, '');
    // What is too long to be counted is more of a name than a number.
    if (digits.length > 15) return number;
    // A single point is before parts of one, however many they are, and a comma is where there are not three after it.
    const [, after] = /^[^.]*\.(\d+)$|^[^,]*,(\d{1,2}|\d{4,})$/.exec(number)?.flatMap((one) => one ?? []) ?? [];
    const least = (after?.length ?? 0) + 1;
    let now = [...String(Math.round(Number(digits) * slowing(t))).padStart(least, '0')];
    let said = '';
    for (const one of [...number].reverse()) {
      if (!now.length) break;
      said = (/\d/.test(one) ? now.at(-1)! : one) + said;
      if (/\d/.test(one)) now = now.slice(0, -1);
    }
    return said;
  });
}

const wave = (frames: number, every: number) => Math.sin((2 * Math.PI * frames) / every);

/** All the ways there are. An id that was given out is kept. */
export const WAYS = {
  fade: { name: 'Fade in', goes: 'Fade out', pose: (t) => ({ opacity: t }) },
  drop: { name: 'Drop in', goes: 'Drop out', pose: (t) => ({ down: 0.6 * (slowing(t) - 1), opacity: soon(t) }) },
  rise: { name: 'Rise up', goes: 'Rise away', pose: (t) => ({ down: 0.6 * (1 - slowing(t)), opacity: soon(t) }) },
  slide: { name: 'Slide in', goes: 'Slide out', pose: (t) => ({ along: 0.7 * (slowing(t) - 1), opacity: soon(t) }) },
  reveal: { name: 'Reveal', goes: 'Slip out of sight', behind: true, pose: (t) => ({ down: 1.25 * (1 - slowing(t)) }) }, // prettier-ignore
  pop: { name: 'Pop', goes: 'Shrink away', pose: (t) => ({ size: Math.max(0, past(t)), opacity: soon(t) }) },
  bounce: { name: 'Bounce', pose: (t) => ({ down: 0.7 * (bouncing(t) - 1), opacity: soon(t) }) },
  type: { name: 'Typewriter', goes: 'Typewriter, backwards', sudden: true, pose: () => ({}) },
  slideright: { name: 'Slide in from the right', goes: 'Slide out to the left', pose: (t) => ({ along: 0.7 * (1 - slowing(t)), opacity: soon(t) }) }, // prettier-ignore
  flyleft: { name: 'Fly in from the left', goes: 'Fly out to the right', pose: (t) => ({ far: slowing(t) - 1 }) },
  flyright: { name: 'Fly in from the right', goes: 'Fly out to the left', pose: (t) => ({ far: 1 - slowing(t) }) },
  zoom: { name: 'Zoom in', goes: 'Zoom past', pose: (t) => ({ size: 1 + 1.4 * (1 - slowing(t)), opacity: soon(t) }) },
  spin: { name: 'Spin in', goes: 'Spin out', pose: (t) => ({ turn: 0.5 * (slowing(t) - 1), size: slowing(t), opacity: soon(t) }) }, // prettier-ignore
  wipe: { name: 'Wipe', goes: 'Wipe away', pose: (t) => ({ shown: t }) },
  flicker: { name: 'Flicker on', goes: 'Flicker off', pose: (t) => ({ opacity: FLICKER[Math.floor(t * FLICKER.length)] ?? 1 }) }, // prettier-ignore
  count: { name: 'Count up the numbers', only: 'word', says: counted, pose: (t) => ({ opacity: Math.min(1, t * 5) }) },
  scramble: { name: 'Scramble', goes: 'Scramble away', says: found, pose: (t) => ({ opacity: Math.min(1, t * 5) }) },
  focus: { name: 'Come into focus', goes: 'Blur away', pose: (t) => ({ blur: 0.3 * (1 - slowing(t)), opacity: soon(t) }) }, // prettier-ignore
  flip: { name: 'Flip up', goes: 'Flip away', pose: (t) => ({ tall: Math.max(0, past(t)), opacity: soon(t) }) },
  stretch: { name: 'Stretch', goes: 'Stretch away', pose: (t) => ({ wide: 1 + 1.8 * (1 - slowing(t)), opacity: soon(t) }) }, // prettier-ignore
  scatter: {
    name: 'Gather from all over',
    goes: 'Scatter',
    pose: (t, i) => {
      const left = 1 - slowing(t);
      return {
        far: 0.9 * (odd(i, 1) - 0.5) * left,
        down: 7 * (odd(i, 2) - 0.5) * left,
        turn: (odd(i, 3) - 0.5) * left,
        opacity: soon(t),
      };
    },
  },
  glitch: {
    name: 'Glitch',
    goes: 'Glitch out',
    pose: (t, i) => {
      const step = Math.floor(t * 9);
      // It holds still for some of the steps, and for all of the last ones.
      return step > 7 || odd(i + 4, step) < 0.15
        ? {}
        : {
            along: 0.5 * (odd(i, step + 20) - 0.5),
            down: 0.24 * (odd(i, step + 40) - 0.5),
            wide: 0.8 + 0.5 * odd(i, step + 60),
            opacity: 0.35 + 0.65 * odd(i, step + 80),
          };
    },
  },
  bar: {
    name: 'Out of a bar of colour',
    goes: 'Into a bar of colour',
    pose: (t) => {
      const [on, off] = [slowing(Math.min(1, t / 0.45)), slowing(Math.max(0, (t - 0.45) / 0.55))];
      return { shown: off, bar: [off, on] };
    },
  },
  across: { name: 'Slide across the screen', throughout: true, pose: () => ({}) },
  ticker: { name: 'Run along in one line', throughout: true, pose: () => ({}) },
  roll: { name: 'Roll up like credits', throughout: true, pose: () => ({}) },
  turns: { name: 'One part at a time', throughout: true, pose: () => ({}) },
  drift: { name: 'Drift slowly', throughout: true, pose: () => ({}) },
  // Of one that is drawn from its text alone. `figures.ts` has how.
  build: { name: 'Build up', throughout: true, pose: () => ({}) },
  grow: { name: 'Grow slowly', throughout: true, pose: () => ({}) },
  wave: { name: 'Go in a wave', throughout: true, keeps: (into, i) => ({ down: 0.13 * wave(into - 4 * i, 48) }), pose: () => ({}) }, // prettier-ignore
  pulse: { name: 'Pulse', throughout: true, keeps: (into, i) => ({ size: 1 + 0.06 * wave(into - 5 * i, 40) }), pose: () => ({}) }, // prettier-ignore
  sway: { name: 'Sway', throughout: true, keeps: (into, i) => ({ turn: 0.012 * wave(into - 7 * i, 60) }), pose: () => ({}) }, // prettier-ignore
  drawn: {
    name: 'Wobble as if drawn by hand',
    throughout: true,
    pose: () => ({}),
    keeps: (into, i) => {
      const step = Math.floor(into / 4);
      return {
        along: 0.04 * (odd(i, step) - 0.5),
        down: 0.05 * (odd(i, step + 0.3) - 0.5),
        turn: 0.012 * (odd(i, step + 0.6) - 0.5),
      };
    },
  },
} as const satisfies Record<string, Way>;
export type WayId = keyof typeof WAYS;
export const wayOf = (id: string): Way | undefined => (Object.hasOwn(WAYS, id) ? WAYS[id as WayId] : undefined);
/** Whether it goes on for as long as the card is there. No caption is there long enough for one that does. */
export const isThroughout = (id: string): boolean => !!wayOf(id)?.throughout;

/** Whether the words of a card can leave by it. */
export const canLeave = (id: string): boolean => !!wayOf(id)?.goes;
/** Whether it is a letter or a word at a time that moves, and not all of a card as one. */
export const isByPieces = (id: string): boolean => !isThroughout(id) || !!wayOf(id)?.keeps;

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
const REST: Pose = { along: 0, down: 0, size: 1, opacity: 1, far: 0, turn: 0, shown: 1, wide: 1, tall: 1, blur: 0 };
export const poseOf = (id: string, t: number, i = 0): Pose => ({ ...REST, ...(t < 1 ? wayOf(id)?.pose(t, i) : {}) });

/** A piece on its way: how it lies, how far on it is, and which it is. */
export interface Piece {
  readonly pose: Pose;
  readonly turn: number;
  readonly nth: number;
}
/** One piece of so many at a frame, or nothing where it is not to be seen. */
export function pieceAt(arriving: Arriving, i: number, many: number): Piece | undefined {
  // prettier-ignore
  const { id, into, leaves } = arriving;
  const way = wayOf(id);
  if (way?.keeps) return { pose: { ...REST, ...way.keeps(into, i) }, turn: 1, nth: i };
  // The first to have come is the first to go, but for what was typed, which is taken back from its end.
  const turn = turnOf(arriving, leaves && !way?.sudden ? many - 1 - i : i, many);
  if (turn === undefined) return undefined;
  const pose = poseOf(id, turn, i);
  if (!leaves) return { pose, turn, nth: i };
  // It goes on the way it was going, and not back to where it came from.
  const { along, down, far, turn: turned, bar } = pose;
  return {
    pose: { ...pose, along: -along, down: -down, far: -far, turn: -turned, ends: true, ...(bar ? { bar: [1 - bar[1], 1 - bar[0]] as const } : {}) }, // prettier-ignore
    turn,
    nth: i,
  };
}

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
  // What goes round and round has no end to stay at.
  // One that goes on and on is never over, and says the same of itself whether it was cut since or not.
  if (wayOf(appears.id)?.keeps) return { id, by, lasts: Math.max(whole, into + gone + 1), into: into + gone };
  return { id, by, lasts: whole, into: Math.min(into + gone, whole - 1) };
}
/** The same of words that leave, `left` frames before the card is no more by itself. After that nothing is seen of them. */
export function leavingAt(leaves: Appearing | undefined, left: number): Arriving | undefined {
  if (!leaves || !canLeave(leaves.id)) return undefined;
  const { id, by, lasts, gone = 0 } = leaves;
  const into = Math.max(-1, left) + gone;
  return into < lasts ? { id, by, lasts, into, leaves: true } : undefined;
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
  // What goes round and round goes on past that, and is then of a card that was so much longer.
  const long = wayOf(appears.id)?.keeps ? Math.max(whole, gone + by + 1) : whole;
  return [
    { ...appears, whole },
    { ...appears, whole: long, gone: Math.min(gone + by, long - 1) },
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
    by: wayOf(id)?.only ?? (wayOf(id)?.sudden && by === 'all' ? 'letter' : by),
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
