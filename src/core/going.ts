/**
 * The ways of a card to move for as long as it is there: across the screen, up it as credits do, along in one line, or a
 * part of it after another. `appearing.ts` has their names. All of it goes by how much of the card is over.
 */
import type { Arriving } from './appearing';
import type { Card, Title } from './cards';
import { readIn } from './figures';
import { listOut, partsOf } from './listing';
import { FRAMES, LONGEST, RATE, type FrameId } from './project';

/** What is moved, from the left and the top of the frame, in pixels, and how large the frame is. */
export interface Moved {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}
export interface Went {
  /** To the right and down, in pixels. */
  readonly x: number;
  readonly y: number;
  /** About the middle of what is moved. */
  readonly size: number;
}
/** How long it takes to come and to go, at the most, and how far it drifts in between, in widths of the frame. */
const COMES = 24;
const DRIFTS = 0.03;
/** By how much one that grows is smaller as it begins. */
const GROWS = 0.1;
/** How long a part takes to come and to go. */
const TURNS = 10;

/** Where it all is at a frame, by its way. It is all but out of sight at both ends of one that goes across, or rolls. */
export function wentTo(
  { id, lasts, into }: Arriving,
  its: Moved,
  frame: { readonly width: number; readonly height: number },
): Went {
  // prettier-ignore
  const still = { x: 0, y: 0, size: 1 };
  // By the middle of the frame, so that both ends are alike.
  const part = (into + 0.5) / lasts;
  const drift = DRIFTS * frame.width * (1 - 2 * part);
  switch (id) {
    case 'across': {
      const each = Math.min(COMES, lasts / 4);
      const [comes, goes] = [(into + 0.5) / each, (lasts - into - 0.5) / each].map((t) => (1 - Math.min(1, t)) ** 3) as [number, number]; // prettier-ignore
      return { ...still, x: drift + comes * (frame.width - its.left) - goes * its.right };
    }
    case 'drift':
      return { ...still, x: drift };
    case 'grow':
      return { ...still, size: 1 - GROWS * (1 - part) };
    case 'roll':
      // In whole pixels, as letters stand on those, and would shake where they did not all go as far.
      return { ...still, y: Math.round(frame.height - its.top - part * (frame.height - its.top + its.bottom)) };
    default:
      return still;
  }
}
/** Where a line that runs along begins, from the left of the room that it has, in which it is out of sight at both ends. */
export const ranTo = ({ lasts, into }: Arriving, wide: number, room: number): number =>
  room - ((into + 0.5) / lasts) * (room + wide);

/** Which of so many parts is on show, and how solid. The last of them stays. */
export function turnTo({ lasts, into }: Arriving, many: number): { readonly nth: number; readonly opacity: number } {
  const each = lasts / Math.max(1, many);
  const nth = Math.max(0, Math.min(many - 1, Math.floor((into + 0.5) / each)));
  const [on, left] = [into + 0.5 - nth * each, (nth + 1) * each - into - 0.5];
  const fades = Math.min(TURNS, each / 4);
  return { nth, opacity: Math.min(1, on / fades, nth === many - 1 ? 1 : left / fades) };
}

/** So many frames into a card that moves throughout is when it is best seen: in the middle, or once all of it is there. */
export const bestOf = (id: string, lasts: number): number => Math.floor(lasts * (id === 'build' ? 0.9 : 0.5));

/** How many letters go by in a second, how long a frame's height takes to roll by, and how long a part is read. */
const [LETTERS, HEIGHT, PART, WORD] = [12, 4, 1.2, 0.35];
/** Letters are about this wide, as nothing here can measure them. */
const LETTER = 0.52;
/** For how many frames a card is to be there for all of it to be read, or nothing for a way that says nothing of it. */
export function enoughFor(
  id: string,
  title: Title,
  { lines, marks, picture, ground, figure }: Card,
  shape: FrameId,
): number | undefined {
  const { width, height } = FRAMES[shape];
  const text = lines.find(({ name }) => name === 'text');
  const frames = (seconds: number) => Math.min(LONGEST, Math.ceil(seconds * RATE));
  if (id === 'across') return frames(3);
  if (id === 'build') return figure && frames(readIn(title));
  if (id === 'roll') {
    const boxes = [...lines, ...marks].filter((one) => !('list' in one)).map(({ at }) => at[shape]);
    if (picture && title.picture) boxes.push(picture[shape]);
    const [top, bottom] = [Math.min(height, ...boxes.map(([, y]) => y)), Math.max(0, ...boxes.map(([, y, , h]) => y + h))]; // prettier-ignore
    let high = Math.max(0, bottom - top);
    if (text?.list) {
      const [, , w] = text.at[shape];
      high += listOut(title.text, { ...text, width: w, height: Infinity }, (_, words) => words.length * LETTER).high;
    }
    return frames(((height + high) / height) * HEIGHT);
  }
  if (id === 'turns') {
    const longest = Math.max(1, ...partsOf(title.text).map((part) => part.split(/\s+/).length));
    return frames(partsOf(title.text).length * (PART + WORD * longest));
  }
  if (id !== 'ticker' || !text) return undefined;
  const room = ground ? width : text.at[shape][2];
  return frames((title.text.trim().length + room / (LETTER * text.most)) / LETTERS);
}
