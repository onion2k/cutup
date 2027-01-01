/**
 * The journal: which videos were posted, where and when, and what became of each. It is a record of years that lies in a
 * browser and in a file, and may be changed in both, so everything in it has an id and says when it was last changed, and
 * `join` makes one of two. Without that, whichever was written last would undo the other.
 */
import { listOf, loose, type Loose } from './loose';
import { cutShort, LONGEST_POST } from './project';

/** Of the shape that is saved. It goes up only where a default will not do. */
export const JOURNAL_VERSION = 1;
export const MOST_VIDEOS = 5000;
export const MOST_POSTS = 20;
export const MOST_LOOKS = 100;
export const LONGEST_NAME_HERE = 200;
export const LONGEST_TOPIC = 40;
export const LONGEST_NOTE = 2000;
export const LONGEST_LINK = 1000;
const MOST_COUNT = 1e12;
/** The last moment there is to a date, in milliseconds. */
const LAST = 8.64e15;
export const DAY = 86_400_000;

/** In milliseconds by the clock on the wall, as all moments here are. */
interface Marked {
  readonly id: string;
  readonly changed: number;
}
/** What is left of one that was deleted. It stays, or a file from before would bring the whole of it back. */
export interface Gone extends Marked {
  readonly gone: true;
}
export const COUNTS = ['views', 'reactions', 'comments'] as const;
/** What is not known is not there, which is not the same as none. */
export type Counts = Readonly<Partial<Record<(typeof COUNTS)[number], number>>>;
/** The numbers of a post as they were at one moment. */
export interface Look extends Marked, Counts {
  readonly at: number;
}
export interface Post extends Marked {
  /** One of `PLACES`, or one that is not known here. An id given out is kept. */
  readonly place: string;
  readonly link: string;
  readonly at: number;
  /** The words that were posted, where they are known. */
  readonly says?: string;
  readonly looks: readonly (Look | Gone)[];
}
/** A video that was posted. Its name is its own, whatever becomes of its project. */
export interface Entry extends Marked {
  readonly name: string;
  readonly topic: string;
  readonly note: string;
  /** The id of the project that it was saved from, where that is known. It may be gone, or be in another browser. */
  readonly project?: string;
  readonly posts: readonly (Post | Gone)[];
}
export type Journal = readonly (Entry | Gone)[];

export const PLACES: Readonly<Record<string, string>> = {
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  x: 'X',
  other: 'Elsewhere',
};
export const placeName = (place: string): string => (Object.hasOwn(PLACES, place) ? PLACES[place]! : place);

const isGone = (one: object): one is Gone => 'gone' in one;
const live = <T extends Marked>(all: readonly (T | Gone)[]): readonly T[] =>
  all.filter((one): one is T => !isGone(one));
/** In an order that is the same however they came. */
const byId = <T extends Marked>(all: Iterable<T>): readonly T[] =>
  [...all].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

// Reading.

const line = (value: unknown, most: number) =>
  typeof value === 'string' ? cutShort(value.replace(/\s+/g, ' ').trim(), most).trimEnd() : '';
const several = (value: unknown, most: number) => (typeof value === 'string' ? cutShort(value, most) : '');
/** Only one that leads to a page. Anything else could do something as it is pressed. */
const linkOf = (value: unknown): string => {
  const words = line(value, LONGEST_LINK);
  return /^https?:\/\/[^\s/]/i.test(words) ? words : '';
};
const isId = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{1,60}$/.test(value);
const isMoment = (value: unknown): value is number => Number.isInteger(value) && Math.abs(value as number) <= LAST;
const isCount = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MOST_COUNT;

const countsOf = (from: Loose | Counts): Counts =>
  Object.fromEntries(COUNTS.flatMap((one) => (isCount(from[one]) ? [[one, from[one]]] : [])));
const anyOf = (counts: Counts) => COUNTS.some((one) => counts[one] !== undefined);

/** Each of these has its keys in one order, so that two that are the same are the same as text. */
const lookOf = ({ id, changed }: Marked, at: number, counts: Loose | Counts): Look => ({ id, changed, at, ...countsOf(counts) }); // prettier-ignore
const postOf = ({ id, changed }: Marked, at: number, its: { place?: unknown; link?: unknown; says?: unknown }, looks: Post['looks']): Post => ({ id, changed, place: typeof its.place === 'string' && /^[a-z]{1,20}$/.test(its.place) ? its.place : 'other', link: linkOf(its.link), at, ...(several(its.says, LONGEST_POST) ? { says: several(its.says, LONGEST_POST) } : {}), looks }); // prettier-ignore
const entryOf = ({ id, changed }: Marked, its: { name?: unknown; topic?: unknown; note?: unknown; project?: unknown }, posts: Entry['posts']): Entry => ({ id, changed, name: line(its.name, LONGEST_NAME_HERE), topic: line(its.topic, LONGEST_TOPIC), note: several(its.note, LONGEST_NOTE), ...(isId(its.project) ? { project: its.project } : {}), posts }); // prettier-ignore

/** What was read, and how many things in it could not be. */
interface Read<T> {
  readonly all: readonly T[];
  readonly left: number;
}
function eachOf<T extends Marked>(
  value: unknown,
  by: (its: Loose, marked: Marked) => { one: T; left: number } | undefined,
): Read<T | Gone> {
  const all = new Map<string, T | Gone>();
  let left = value === undefined || Array.isArray(value) ? 0 : 1;
  for (const each of listOf(value)) {
    const its = loose(each);
    const { id, changed } = its ?? {};
    const marked = isId(id) && isMoment(changed) ? { id, changed } : undefined; // prettier-ignore
    const read =
      !its || !marked || all.has(marked.id)
        ? undefined
        : its.gone === true
          ? { one: { ...marked, gone: true as const }, left: 0 }
          : by(its, marked);
    if (read) all.set(marked!.id, read.one);
    left += read ? read.left : 1;
  }
  return { all: byId(all.values()), left };
}
/** The videos of a journal, from what anyone could have written. What cannot be read is left out, and counted. */
export const readEntries = (value: unknown): Read<Entry | Gone> =>
  eachOf<Entry>(value, (entry, marked) => {
    const posts = eachOf<Post>(entry.posts, (post, marked) => {
      if (!isMoment(post.at)) return undefined;
      const looks = eachOf<Look>(post.looks, (look, marked) => {
        const one = isMoment(look.at) ? lookOf(marked, look.at, look) : undefined;
        return one && anyOf(one) ? { one, left: 0 } : undefined;
      });
      return { one: postOf(marked, post.at, post, looks.all), left: looks.left };
    });
    return { one: entryOf(marked, entry, posts.all), left: posts.left };
  });

export type ReadFile = Read<Entry | Gone> | { readonly refused: 'newer' | 'not a journal' };
/** A journal out of a file. One that is empty was only just made, and is a journal with nothing in it. */
export function readJournal(text: string): ReadFile {
  if (!text.trim()) return { all: [], left: 0 };
  let value: Loose | undefined;
  try {
    value = loose(JSON.parse(text));
  } catch {
    return { refused: 'not a journal' };
  }
  const { cutup, version, videos } = value ?? {};
  if (cutup !== 'journal' || !Number.isInteger(version) || (version as number) < 1) return { refused: 'not a journal' };
  if ((version as number) > JOURNAL_VERSION) return { refused: 'newer' };
  return Array.isArray(videos) ? readEntries(videos) : { refused: 'not a journal' };
}
/** A line to each video, so that whoever keeps old copies sees what changed. */
export const writeJournal = (journal: Journal): string =>
  `{"cutup":"journal","version":${JOURNAL_VERSION},"videos":[\n${byId(journal).map((one) => JSON.stringify(one)).join(',\n')}\n]}\n`; // prettier-ignore

// Joining.

/** Of two of the same, the later. Which one it is may not hang on which came first, or two files would never agree. */
function later<T extends Marked>(a: T, b: T, bare: (one: T) => object): T {
  if (a.changed !== b.changed) return a.changed > b.changed ? a : b;
  return JSON.stringify(bare(a)) >= JSON.stringify(bare(b)) ? a : b;
}
function joined<T extends Marked>(
  a: readonly (T | Gone)[],
  b: readonly (T | Gone)[],
  both: (a: T, b: T) => T,
): readonly (T | Gone)[] {
  const all = new Map(a.map((one) => [one.id, one]));
  for (const one of b) {
    const other = all.get(one.id);
    // What was deleted in one of them is gone, whatever was done to it in the other.
    if (other && (isGone(one) || isGone(other)))
      all.set(one.id, { id: one.id, changed: Math.max(one.changed, other.changed), gone: true });
    else all.set(one.id, other ? both(other, one as T) : one);
  }
  return byId(all.values());
}
/** One journal of two, which is the same whichever is first, and however often it is done. */
export const join = (a: Journal, b: Journal): Journal =>
  joined<Entry>(a, b, (a, b) => ({
    ...later(a, b, (one) => ({ ...one, posts: 0 })),
    posts: joined<Post>(a.posts, b.posts, (a, b) => ({
      ...later(a, b, (one) => ({ ...one, looks: 0 })),
      looks: joined<Look>(a.looks, b.looks, (a, b) => later(a, b, (one) => one)),
    })),
  }));
/**
 * Two journals with the same in them have the same mark, by which it is known whether a copy has all there is. The time of
 * the last change would not do: a copy that came from a clock that is ahead would seem to have all that is changed here.
 */
export const markOf = (journal: Journal): string => {
  const text = writeJournal(journal);
  let [one, two] = [0x811c9dc5, 0x1000193];
  for (let i = 0; i < text.length; i++) {
    one = Math.imul(one ^ text.charCodeAt(i), 0x01000193);
    two = Math.imul(two ^ text.charCodeAt(i), 0x5bd1e995);
    two ^= two >>> 15;
  }
  return `${text.length}-${one >>> 0}-${two >>> 0}`;
};

// Changes. Each gives back the very same video where nothing comes of it.

/** Later than it was, also where the clock was set back, or the change would be lost as soon as it is joined. */
const stamp = ({ changed }: Marked, now: number) => Math.min(LAST, Math.max(now, changed + 1));

export type Said = Partial<Pick<Entry, 'name' | 'topic' | 'note' | 'project'>>;
export const newEntry = (id: string, said: Said, now: number): Entry => entryOf({ id, changed: now }, said, []);
export function setEntry(entry: Entry, said: Said, now: number): Entry {
  const next = entryOf(entry, { ...entry, ...said }, entry.posts);
  const same = (['name', 'topic', 'note', 'project'] as const).every((key) => next[key] === entry[key]);
  return same ? entry : { ...next, changed: stamp(entry, now) };
}
export type Posted = Partial<Pick<Post, 'place' | 'link' | 'at' | 'says'>>;
export function addPost(entry: Entry, id: string, { place, link, says, at = NaN }: Posted, now: number): Entry {
  if (!isMoment(at) || live(entry.posts).length >= MOST_POSTS || entry.posts.some((one) => one.id === id)) return entry;
  return { ...entry, posts: byId([...entry.posts, postOf({ id, changed: now }, at, { place, link, says }, [])]) };
}
/** Puts another in its place where `by` gives one, or leaves all of them as they are. */
function swap<T extends Marked>(all: readonly (T | Gone)[], id: string, by: (one: T) => T | Gone) {
  const i = all.findIndex((one) => one.id === id && !isGone(one));
  if (i < 0) return all;
  const next = by(all[i] as T);
  return next === all[i] ? all : all.with(i, next);
}
const inPosts = (entry: Entry, id: string, by: (post: Post) => Post | Gone): Entry => {
  const posts = swap<Post>(entry.posts, id, by);
  return posts === entry.posts ? entry : { ...entry, posts };
};
const inLooks = (entry: Entry, post: string, by: (looks: Post['looks']) => Post['looks']): Entry =>
  inPosts(entry, post, (one) => {
    const looks = by(one.looks);
    return looks === one.looks ? one : { ...one, looks };
  });
export const setPost = (entry: Entry, id: string, posted: Posted, now: number): Entry =>
  inPosts(entry, id, (post) => {
    const at = posted.at ?? post.at;
    if (!isMoment(at)) return post;
    const next = postOf(post, at, { ...post, ...posted }, post.looks);
    const same = next.place === post.place && next.link === post.link && next.at === post.at && next.says === post.says; // prettier-ignore
    return same ? post : { ...next, changed: stamp(post, now) };
  });
export const addLook = (entry: Entry, post: string, id: string, at: number, counts: Counts, now: number): Entry =>
  inLooks(entry, post, (looks) => {
    const look = lookOf({ id, changed: now }, at, counts);
    const room = live(looks).length < MOST_LOOKS && !looks.some((one) => one.id === id);
    return room && isMoment(at) && anyOf(look) ? byId([...looks, look]) : looks;
  });
export const setLook = (entry: Entry, post: string, id: string, counts: Counts, now: number): Entry =>
  inLooks(entry, post, (looks) =>
    swap<Look>(looks, id, (look) => {
      const next = lookOf(look, look.at, counts);
      const same = COUNTS.every((one) => next[one] === look[one]);
      return same || !anyOf(next) ? look : { ...next, changed: stamp(look, now) };
    }),
  );
export const takeOut = (one: Marked, now: number): Gone => ({ id: one.id, changed: stamp(one, now), gone: true });
export const removePost = (entry: Entry, id: string, now: number): Entry =>
  inPosts(entry, id, (post) => takeOut(post, now));
export const removeLook = (entry: Entry, post: string, id: string, now: number): Entry =>
  inLooks(entry, post, (looks) => swap<Look>(looks, id, (look) => takeOut(look, now)));

// What there is to see.

const byTime = <T extends { readonly at: number; readonly id: string }>(all: readonly T[]) =>
  [...all].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
/** The first one first. */
export const postsOf = (entry: Entry): readonly Post[] => byTime(live(entry.posts));
export const looksOf = (post: Post): readonly Look[] => byTime(live(post.looks));
/** The videos, those posted last at the top. One that is in no place any more goes by when it was changed. */
export function videosOf(journal: Journal): readonly Entry[] {
  const when = (entry: Entry) => postsOf(entry).at(-1)?.at ?? entry.changed;
  return [...live(journal)].sort((a, b) => when(b) - when(a) || (a.id < b.id ? -1 : 1));
}
/** From which day to which the numbers of a post are taken for those of its first week. */
const [EARLY, LATE] = [5, 10];
/** A post of a noon is due the morning a week later. */
const DUE = 6.5;
/** The numbers of its first week: of those that were read at about its end, the nearest to it. */
export function weekOf(post: Post): Look | undefined {
  const off = (look: Look) => Math.abs(look.at - post.at - 7 * DAY);
  return looksOf(post)
    .filter(({ at }) => at - post.at >= EARLY * DAY && at - post.at <= LATE * DAY)
    .reduce<Look | undefined>((best, one) => (best && off(best) < off(one) ? best : one), undefined);
}
export const isDue = (post: Post, now: number): boolean =>
  now - post.at >= DUE * DAY && now - post.at <= LATE * DAY && !weekOf(post);
/** Those that are to be looked at now, the one that has the least time left first. */
export const dueIn = (journal: Journal, now: number): readonly { readonly entry: Entry; readonly post: Post }[] =>
  live(journal)
    .flatMap((entry) => postsOf(entry).map((post) => ({ entry, post })))
    .filter(({ post }) => isDue(post, now))
    .sort((a, b) => a.post.at - b.post.at);
/** The topics that were used, the most used first. */
export function topicsOf(journal: Journal): readonly string[] {
  const count = new Map<string, number>();
  for (const { topic } of live(journal)) if (topic) count.set(topic, (count.get(topic) ?? 0) + 1);
  return [...count].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1)).map(([topic]) => topic);
}
/** As it was written before, whatever its capitals, or one topic would become two. */
export function topicAs(journal: Journal, typed: string): string {
  const words = line(typed, LONGEST_TOPIC);
  return topicsOf(journal).find((one) => one.toLowerCase() === words.toLowerCase()) ?? words;
}

/** The video that was saved from this project, the last to be posted where that is several. */
export const savedFrom = (journal: Journal, project: string): Entry | undefined =>
  videosOf(journal).find((one) => one.project === project);

// What is typed and pasted.

/** A number as sites and people write one: 1240, 1,240 or 1.2K. Nothing where nothing was typed, or what is no number. */
export function readCount(typed: string): number | 'none' | 'wrong' {
  const words = typed.replace(/[\s\u00a0\u202f'’]/g, '');
  if (!words) return 'none';
  // Of one with a point or a comma it is only known by what follows it whether it is for thousands.
  const whole = /^\d+$|^\d{1,3}(?:,\d{3})+$|^\d{1,3}(?:\.\d{3})+$/.test(words);
  const short = /^(\d+)(?:[.,](\d{1,2}))?([km])$/i.exec(words);
  const value = whole
    ? Number(words.replace(/[.,]/g, ''))
    : short
      ? Math.round(Number(`${short[1]}.${short[2] ?? 0}`) * (/k/i.test(short[3]!) ? 1e3 : 1e6))
      : NaN;
  return isCount(value) ? value : 'wrong';
}

/** Where each says when a post was made: how many of the last bits of its number are not of the time, and what that counts from. */
const LINKS: readonly {
  readonly place: string;
  readonly host: RegExp;
  readonly id?: RegExp;
  readonly bits?: bigint;
  readonly from?: number;
  readonly unit?: number;
}[] = [
  { place: 'linkedin', host: /(^|\.)linkedin\.com$|^lnkd\.in$/, id: /(?:activity|share|ugcPost)[-:](\d{19})(?!\d)/, bits: 22n }, // prettier-ignore
  { place: 'tiktok', host: /(^|\.)tiktok\.com$/, id: /\/(?:video|photo)\/(\d{19})(?!\d)/, bits: 32n, unit: 1000 },
  { place: 'x', host: /(^|\.)(x|twitter)\.com$/, id: /\/status\/(\d{15,19})(?!\d)/, bits: 22n, from: 1288834974657 },
  { place: 'youtube', host: /(^|\.)youtube\.com$|^youtu\.be$/ },
  { place: 'instagram', host: /(^|\.)instagram\.com$/ },
];
/** The first of January 2005, before any of them had videos. */
const FIRST_VIDEO = 1_104_537_600_000;
/**
 * What a link says of its post, with nothing asked of the site. None of them promises that the time can be read so, and one that
 * cannot be is left out, as is any that is still to come.
 */
export function readLink(link: string, now: number): { readonly place: string; readonly at?: number } | undefined {
  const [, host = ''] = /^https?:\/\/(?:[^/?#@]*@)?([^/?#:]+)/i.exec(link.trim()) ?? [];
  const found = LINKS.find((one) => one.host.test(host.toLowerCase()));
  if (!found) return undefined;
  const [, id] = found.id?.exec(link.replace(/%3A/gi, ':')) ?? [];
  if (!id) return { place: found.place };
  const at = Number(BigInt(id) >> found.bits!) * (found.unit ?? 1) + (found.from ?? 0);
  return at >= FIRST_VIDEO && at <= now + DAY ? { place: found.place, at } : { place: found.place };
}

/** All numbers there are, a row to each time that they were read, for a spreadsheet. `when` says a moment. */
export function tableOf(journal: Journal, when: (at: number) => string): string {
  // One that begins so is worked out as a sum by a spreadsheet, whoever wrote it.
  const cell = (value: string | number | undefined) => {
    const words = typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value ?? '');
    return /[",\r\n]/.test(words) ? `"${words.replace(/"/g, '""')}"` : words;
  };
  const rows = videosOf(journal).flatMap((entry) => {
    const posts = postsOf(entry);
    return (posts.length ? posts : [undefined]).flatMap((post) => {
      const looks = post ? looksOf(post) : [];
      return (looks.length ? looks : [undefined]).map((look) => [
        ...[entry.name, entry.topic, post && placeName(post.place), post && when(post.at), post?.link],
        ...[look && when(look.at), look && Math.round((look.at - post!.at) / DAY)],
        ...[look?.views, look?.reactions, look?.comments, entry.note, post?.says],
      ]);
    });
  });
  const head = ['Video', 'Topic', 'Place', 'Posted', 'Link', 'Numbers from', 'Days after', 'Views', 'Reactions', 'Comments', 'Note', 'Words of the post']; // prettier-ignore
  return [head, ...rows].map((row) => `${row.map(cell).join(',')}\r\n`).join('');
}
