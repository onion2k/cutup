/**
 * Captions that go by the words as they are said: which word of one is said at a frame, and how far on those are that have
 * just come. When each is said is known of a voice that reads, and of speech that was listened to. What is not known, such as
 * a word that was typed since, is shared out between those beside it by its letters, so that every caption can be shown so.
 */
import { wayOf } from './appearing';
import { captionOf, letters, type Captioned, type Spoken } from './captions';
import {
  cutShort,
  LONGEST_CAPTION,
  MOST_HEARD,
  PARTS,
  type Caption,
  type Media,
  type Project,
  type Voice,
} from './project';

interface Follow {
  readonly name: string;
  /** Of one whose words come on: by which way, where nothing else is said. */
  readonly usual?: string;
}
/** The ways there are. An id that was given out is kept. */
export const FOLLOWS = {
  arrive: { name: 'Words arrive as they are said', usual: 'rise' },
  colour: { name: 'Spoken word in colour' },
  box: { name: 'Spoken word in a box' },
  single: { name: 'One word at a time', usual: 'pop' },
} as const satisfies Record<string, Follow>;
export type FollowId = keyof typeof FOLLOWS;
export const followBy = (id: string | undefined): Follow | undefined =>
  id !== undefined && Object.hasOwn(FOLLOWS, id) ? FOLLOWS[id as FollowId] : undefined;
/** What a project says that wants none though its pack has one. */
export const NONE = 'none';
/** For how many frames a word comes, once it is said. */
export const TAKES = 5;

/** What is seen of one at a frame. */
export interface Following {
  readonly style: FollowId;
  /** Which of its words was the last to be begun, or -1 before the first. */
  readonly word: number;
  /** By which way its words come on, and how far on the last so many of them are, which have not wholly come. */
  readonly way?: string;
  readonly turns?: readonly number[];
}

/** How the captions of a project go by what is said: as it says itself, or else as its pack does. */
export function followOf({ follows, pack }: Project): FollowId | undefined {
  const id = follows ?? pack?.follows;
  return followBy(id) ? (id as FollowId) : undefined;
}
/** Has them go so, or by `NONE` not at all. What its pack says anyway is left to that. */
export function setFollows(project: Project, id: FollowId | typeof NONE): Project {
  const { follows: was, ...rest } = project;
  const follows = id === (project.pack?.follows ?? NONE) ? undefined : id;
  if (follows === was) return project;
  return follows === undefined ? rest : { ...rest, follows };
}

/** Of what was given as words with their times, those that can be, in order and none over another. */
export function wordsWithin(
  all: readonly { readonly [key in keyof Caption]: unknown }[],
  lasts: number,
): readonly Caption[] {
  const words: Caption[] = [];
  const whole = (value: unknown): value is number => Number.isInteger(value);
  for (const { says, from, to } of all) {
    if (words.length >= MOST_HEARD) break;
    if (typeof says !== 'string' || !says.trim() || !whole(from) || !whole(to)) continue;
    if (from < (words.at(-1)?.to ?? 0) || to <= from || to > lasts) continue;
    words.push({ says: cutShort(says, LONGEST_CAPTION), from: from + 0, to });
  }
  return words;
}
/** A file with the times of what is said in it. */
export function putWords(project: Project, id: string, all: readonly Caption[]): Project {
  const its = project.media.find((one) => one.id === id);
  const words = its?.heard ? wordsWithin(all, its.lasts) : [];
  if (!words.length || JSON.stringify(words) === JSON.stringify(its?.words)) return project;
  return { ...project, media: project.media.map((one) => (one === its ? { ...one, words } : one)) };
}
/** The files of a voice that could say when each word is said, and have not. `can` is whether a voice can. */
export const untimed = ({ media }: Project, can: (by: string) => boolean): readonly Media[] =>
  media.filter(({ voice, words }) => voice && !words && can(voice.by));

/** What is written, as words. */
export const writtenIn = (text: string): readonly string[] => text.match(/\S+/g) ?? [];
/** A word as it is heard, whatever is written around it. */
export const plainWord = (word: string): string => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Which of some words are which of others, in order, for as many as there can be. */
export function matched(a: readonly string[], b: readonly string[]): ReadonlyMap<number, number> {
  const most = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      most[i]![j] = a[i] && a[i] === b[j] ? most[i + 1]![j + 1]! + 1 : Math.max(most[i + 1]![j]!, most[i]![j + 1]!);
  const all = new Map<number, number>();
  for (let [i, j] = [0, 0]; i < a.length && j < b.length;) {
    if (a[i] && a[i] === b[j]) all.set(i++, j++);
    else if (most[i + 1]![j]! >= most[i]![j + 1]!) i++;
    else j++;
  }
  return all;
}
/**
 * What a voice was given to say, as words with their times, by what was heard of it. A word that was heard as another, as a
 * number that is written out is, has a share by its letters of what is between those beside it. Nothing where nothing was heard.
 */
export function wordsOf(parts: Voice['parts'], heard: readonly Caption[]): readonly Caption[] {
  if (!heard.length) return [];
  let start = 0;
  return parts.flatMap(({ says, ends }) => {
    const [from, to] = [start, ends];
    start = ends;
    const near = heard.filter((one) => one.from + one.to >= 2 * from && one.from + one.to < 2 * to);
    const words = writtenIn(says);
    const its = matched(
      words.map(plainWord),
      near.map((one) => plainWord(one.says)),
    );
    const all: Caption[] = [];
    /** Up to which word, and which of those heard, it is done, and from when on it is free. */
    let [done, next, free] = [0, 0, from];
    for (let i = 0; i <= words.length; i++) {
      const j = i < words.length ? its.get(i) : near.length;
      if (j === undefined) continue;
      const known = near[j];
      const until = Math.max(free, Math.min(to, known?.from ?? to));
      if (i > done) {
        // They were said as what was heard there, and not in the quiet before it or after.
        const others = near.slice(next, j);
        const [a, b] = [Math.max(free, others[0]?.from ?? free), Math.min(until, others.at(-1)?.to ?? until)];
        all.push(...shared(words.slice(done, i), ...(b > a ? ([a, b] as const) : ([free, until] as const))));
      }
      if (known) {
        free = Math.max(until, Math.min(to, known.to));
        all.push({ says: words[i]!, from: until, to: free });
      }
      [done, next] = [i + 1, j + 1];
    }
    return all;
  });
}
/** Words with a share each of what is between two places, by how many letters they have. */
function shared(words: readonly string[], from: number, to: number): Caption[] {
  const sizes = words.map((word) => letters(word) + 1);
  const sum = sizes.reduce((all, one) => all + one, 0);
  let so = 0;
  const at = () => Math.round(from + ((to - from) * so) / sum);
  return words.map((says, i) => ({ says, from: at(), to: ((so += sizes[i]!), at()) }));
}

/** More words than anyone says while one caption is there. */
const AT_ONCE = 400;
/** The least that a word has of a time that is shared out, in hundredths of a frame. */
const LEAST = 2 * PARTS;

/** Where in its file each word of a caption begins, in hundredths of a frame, in order and none before the caption does. */
export function beginsOf(caption: Caption, heard: readonly Caption[] = []): readonly number[] {
  const words = writtenIn(caption.says);
  const near = heard.filter(({ from, to }) => to > caption.from && from < caption.to).slice(0, AT_ONCE);
  const its = matched(words.map(plainWord), near.map(({ says }) => plainWord(says))); // prettier-ignore
  const begins: number[] = [];
  /** Shares out what is between two places, from one word up to another. */
  const share = (first: number, end: number, from: number, to: number) => {
    const sizes = words.slice(first, end).map((word) => letters(word) + 1);
    const sum = sizes.reduce((all, one) => all + one, 0);
    let so = 0;
    for (const size of sizes) {
      begins.push(from + ((to - from) * so) / sum);
      so += size;
    }
  };
  let [done, free] = [0, caption.from];
  for (let i = 0; i <= words.length; i++) {
    const known = near[its.get(i) ?? -1];
    if (!known && i < words.length) continue;
    const at = Math.max(begins.at(-1) ?? caption.from, known?.from ?? caption.to);
    if (i > done) {
      // Where there is next to no room for them, the word before gives some of its own.
      if (begins.length && at - free < (i - done) * LEAST) share(done - 1, i, begins.pop()!, at);
      else share(done, i, Math.min(free, at), at);
    }
    if (!known) break;
    begins.push(at);
    [done, free] = [i + 1, Math.max(at, known.to)];
  }
  return begins;
}

/** One caption is asked for at every frame that it is there. */
const kept = new WeakMap<Caption, { readonly heard: Media['words'] | undefined; readonly begins: readonly number[] }>(); // prettier-ignore
function beginsIn({ media }: Project, { media: id, i }: { readonly media: string; readonly i: number }) {
  const file = media.find((one) => one.id === id);
  const caption = file?.captions?.[i];
  if (!caption) return [];
  const was = kept.get(caption);
  if (was && was.heard === file.words) return was.begins;
  const begins = beginsOf(caption, file.words);
  kept.set(caption, { heard: file.words, begins });
  return begins;
}

/** What is seen of a caption that goes by what is said, or nothing where none does. */
export function followingAt(project: Project, { caption, place, speed }: Spoken): Following | undefined {
  const style = followOf(project);
  if (!style) return undefined;
  const begins = beginsIn(project, caption);
  const word = begins.findLastIndex((from) => from <= place);
  const usual = followBy(style)!.usual;
  if (!usual) return { style, word };
  const own = project.appears?.id;
  const way = own !== undefined && wayOf(own) ? own : usual;
  if (wayOf(way)!.sudden) return { style, word, way };
  // Each begins no sooner than the one before it, so those that are on their way are the last.
  const turns = begins
    .slice(style === 'single' ? Math.max(0, word) : 0, word + 1)
    .map((from) => ((place - from) / speed + 0.5) / TAKES)
    .filter((turn) => turn < 1);
  return { style, word, way, ...(turns.length ? { turns } : {}) };
}
/** The first frame at which a caption, or the first word of one that has them one at a time, is wholly there. */
export function settledFrom(project: Project, one: Captioned): number {
  const style = followOf(project);
  const caption = captionOf(project, one);
  if (!caption || !style || !followBy(style)!.usual) return one.at;
  const begins = beginsIn(project, one);
  const from = (style === 'arrive' ? begins.at(-1) : begins[0]) ?? caption.from;
  const share = (from - caption.from) / (caption.to - caption.from);
  return Math.min(one.ends - 1, Math.ceil(one.at + share * (one.ends - one.at)) + TAKES);
}
