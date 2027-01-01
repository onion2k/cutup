/**
 * What whoever saves a video can choose of its files, and what comes of that: how much each second of it may take, how large
 * its picture is, the captions as a file of their own, and the moment for its cover.
 */
import { captionsIn, spokenAt } from './captions';
import { isTitleOf } from './cards';
import { atRest } from './edits';
import { faceOf, type Face } from './face';
import { endOf, FRAMES, lengthOf, overlapAt, RATE, type FrameId, type Media, type Project } from './project';

export const SIZES = ['best', 'smaller', 'under'] as const;
/** None, its title card or else its first shot, and what is on show. */
export const COVERS = ['none', 'title', 'now'] as const;
/** On the picture, there and in a file, and in the file alone. */
export const WORDS = ['picture', 'both', 'file'] as const;
/** The least and the most that a file can be asked to stay under, in megabytes, and what mail mostly takes. */
export const UNDER = { least: 1, most: 1000, usual: 25 } as const;

/** What was chosen, which is kept for the next video, as it belongs to whoever saves and not to what is saved. */
export interface Wishes {
  readonly size: (typeof SIZES)[number];
  /** In megabytes, where it is to stay under so many. */
  readonly under: number;
  /** Whether it is to be as loud as every other. */
  readonly even: boolean;
  readonly cover: (typeof COVERS)[number];
  readonly words: (typeof WORDS)[number];
}
export const USUAL_WISHES: Wishes = { size: 'best', under: UNDER.usual, even: true, cover: 'none', words: 'picture' };

/** Read as if anyone had written it. What is not known is as usual. */
export function wishesFrom(value: unknown): Wishes {
  const its = (typeof value === 'object' && value !== null ? value : {}) as Readonly<Record<string, unknown>>;
  const one = <T extends string>(all: readonly T[], value: unknown, usual: T) => all.find((one) => one === value) ?? usual; // prettier-ignore
  const { under } = its;
  return {
    size: one(SIZES, its.size, USUAL_WISHES.size),
    under: typeof under === 'number' && under >= UNDER.least && under <= UNDER.most ? under : UNDER.usual,
    even: its.even !== false,
    cover: one(COVERS, its.cover, USUAL_WISHES.cover),
    words: one(WORDS, its.words, USUAL_WISHES.words),
  };
}

/** How a file is written: the bits a second of picture and of sound may take, and how large the picture is. */
export interface Making {
  readonly bits: number;
  readonly sound: number;
  readonly width: number;
  readonly height: number;
}
/** The best is half as much again as is asked for by those who show videos of this size to others. */
const BEST = { bits: 12e6, sound: 192e3 } as const;
const SMALLER = { bits: 5e6, sound: 128e3 } as const;
/** How many bits a second the picture needs to be this much of its full size, as one with too few is all blocks. */
const PARTS_OF_IT = [[2.5e6, 1], [1.1e6, 2 / 3], [0, 4 / 9]] as const; // prettier-ignore
/** The smallest that a picture is made, of its full size, where nothing else will do. */
const SMALLEST = 1 / 3;
/** With fewer than this nothing can be made out. */
const LEAST = 300e3;
/** What the sound has, by what there is for all of it. */
const SOUNDS = [[3e6, 192e3], [1e6, 128e3], [0, 96e3]] as const; // prettier-ignore
/** What the file says of itself, in bytes for each second, and how much of the room is used, as an encoder is never exact. */
const LISTS = 1500;
const USED = 0.95;

const byRoom = (all: readonly (readonly [number, number])[], bits: number) => all.find(([from]) => bits >= from)![1];
const even = (length: number) => Math.round(length / 2) * 2;
const sizedTo = (frame: FrameId, part: number) => {
  const { width, height } = FRAMES[frame];
  return { width: even(width * part), height: even(height * part) };
};
const made = (frame: FrameId, bits: number, sound: number): Making => ({
  bits: Math.round(bits),
  sound,
  ...sizedTo(frame, byRoom(PARTS_OF_IT, bits)),
});

/** How the file of a video of so many frames is written, or nothing where it is too long for the file that is wanted. */
export function makingFor(frame: FrameId, frames: number, { size, under }: Pick<Wishes, 'size' | 'under'>) {
  if (size === 'best') return made(frame, BEST.bits, BEST.sound);
  if (size === 'smaller') return made(frame, SMALLER.bits, SMALLER.sound);
  const all = ((under * 1e6 * USED) / (frames / RATE) - LISTS) * 8;
  const sound = byRoom(SOUNDS, Math.max(0, all));
  const bits = Math.min(BEST.bits, all - sound);
  return bits < LEAST ? undefined : made(frame, bits, sound);
}
/**
 * The same once more, where a file came out as larger than it may be. Where that was by more than a little the picture was too
 * busy for what it had, as with grain all over it, and an encoder asked for less gives hardly less until it is smaller too.
 */
export function tighter(frame: FrameId, { bits, sound, height }: Making, bytes: number, most: number): Making {
  const less = made(frame, Math.max(LEAST / 2, bits * Math.min(0.9, (most / bytes) * USED)), sound);
  const whole = FRAMES[frame];
  const part = Math.max(SMALLEST, (height / whole.height) * (bytes > most * 1.05 ? 2 / 3 : 1));
  return less.height / whole.height <= part ? less : { ...less, ...sizedTo(frame, part) };
}
/** The most bytes that a file can be expected to have. */
export const bytesOf = ({ bits, sound }: Making, frames: number): number =>
  (frames / RATE) * ((bits + sound) / 8 + LISTS);
/** The fewest megabytes that a video of so many frames goes into. */
export const leastFor = (frames: number): number =>
  Math.ceil(((frames / RATE) * ((LEAST + SOUNDS.at(-1)![1]) / 8 + LISTS)) / USED / 1e6);

/** The same with nothing written on the picture of what is said. */
export function withoutCaptions(project: Project): Project {
  const media = project.media.map((one): Media => {
    const next: { -readonly [key in keyof Media]: Media[key] } = { ...one };
    delete next.captions;
    return next;
  });
  return { ...project, media };
}
export const hasCaptions = (project: Project): boolean => captionsIn(project).some(({ says }) => says.trim());

const two = (n: number, digits = 2) => String(n).padStart(digits, '0');
function timeOf(frame: number): string {
  const all = Math.round((frame * 1000) / RATE);
  const [seconds, minutes, hours] = [Math.floor(all / 1000), Math.floor(all / 60_000), Math.floor(all / 3_600_000)];
  return `${two(hours)}:${two(minutes % 60)}:${two(seconds % 60)},${two(all % 1000, 3)}`;
}
/** The captions as sites take them, SubRip, each for just as long as it is seen on the picture. */
export function subtitlesOf(project: Project): string {
  const all: { readonly name: string; readonly says: string; readonly at: number; ends: number; into: number }[] = [];
  for (let frame = 0; frame < lengthOf(project); frame++) {
    const spoken = spokenAt(project, frame);
    if (!spoken) continue;
    const { caption, into } = spoken;
    const name = `${caption.media} ${caption.i}`;
    const last = all.at(-1);
    // One that is said again right after itself is another, and one that was cut goes on.
    if (last && last.name === name && last.ends === frame && into >= last.into)
      [last.ends, last.into] = [frame + 1, into]; // prettier-ignore
    else all.push({ name, says: caption.says, at: frame, ends: frame + 1, into });
  }
  // An empty line would end it there.
  const lines = (says: string) => says.split(/\r\n?|\n/).map((line) => line.trim()).filter(Boolean).join('\n'); // prettier-ignore
  return all.map(({ says, at, ends }, i) => `${i + 1}\n${timeOf(at)} --> ${timeOf(ends)}\n${lines(says)}\n`).join('\n');
}

/** What the cover is of. The title is shown with all of its words there and nothing on its way in front of it. */
export function coverOf(project: Project, cover: Wishes['cover'], now: number): Face | undefined {
  const length = lengthOf(project);
  if (cover === 'none' || !length) return undefined;
  if (cover === 'now') return { project, frame: Math.max(0, Math.min(length - 1, now)) };
  const bare = withoutCaptions(project);
  for (const { kind, items } of bare.layers) {
    const i = kind === 'picture' ? items.findIndex(({ what }) => isTitleOf(what, 'title')) : -1;
    const title = items[i];
    if (!title) continue;
    const [comes, goes] = [title.at + overlapAt(items, i), endOf(title) - overlapAt(items, i + 1)];
    const layers = bare.layers.map((layer) => ({ ...layer, items: layer.items.map(atRest) }));
    // In the middle of it, as what lies over it may come after it does, or go before.
    return { project: { ...bare, layers }, frame: Math.min(length - 1, Math.floor((comes + Math.max(comes, goes - 1)) / 2)) }; // prettier-ignore
  }
  return faceOf(bare);
}
/** Whether there is a title card for that. */
export const hasTitle = ({ layers }: Project): boolean =>
  layers.some(({ kind, items }) => kind === 'picture' && items.some(({ what }) => isTitleOf(what, 'title')));
