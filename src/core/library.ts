/**
 * The library: clips that are kept for any video, found together with those of all the packs there are. Here is what one is,
 * and how they are gathered and searched. Where they lie is the page's to know, so a file is known here by a name and a size.
 */
import { loose, textOf } from './loose';
import type { Packed } from './pack';
import { cutShort, type Media } from './project';
import { mediaOf } from './reading';

/** Of the shape that is saved. It goes up only where a default will not do. */
export const CLIP_VERSION = 1;
export const MOST_CLIPS = 2000;
export const LONGEST_CLIP_WORDS = 200;

/** As it is saved, so a key that was given out is kept, and what is added has a default in `readClip`. */
export interface Clip {
  readonly version: typeof CLIP_VERSION;
  readonly id: string;
  /** In milliseconds, by the clock on the wall. */
  readonly added: number;
  /** As its owner calls it, or nothing, and then it goes by the name of its file. */
  readonly name: string;
  /** What else it is to be found by. */
  readonly words: string;
  readonly media: Omit<Media, 'id'>;
}
/** Where a file lies, by a name that no other has, and how long it is in bytes. */
export interface Lies {
  readonly key: string;
  readonly size: number;
}
/** One that there is, in the library, in packs, or in both. */
export interface Found<T extends Lies = Lies> {
  readonly name: string;
  readonly words: string;
  readonly media: Omit<Media, 'id'>;
  readonly file: T;
  /** Its id in the library, where it is in there. */
  readonly clip?: string;
  /** The packs that have it, and its id in each. */
  readonly packs: readonly { readonly id: string; readonly name: string; readonly media: string }[];
}

/** One line, with nothing at its ends, and no longer than it can be. */
export const tidied = (words: string): string =>
  cutShort(words.replace(/\s+/g, ' ').trim(), LONGEST_CLIP_WORDS).trimEnd();

/** A file as it is kept in the library: with what is said in it, but not for which shot, which is of a script elsewhere. */
export const clipOf = (id: string, added: number, media: Omit<Media, 'id'>): Clip => {
  const { kind, name, lasts, width, height, heard, captions, cue } = media;
  const its = { kind, name, lasts, width, height, heard, ...(captions ? { captions } : {}), ...(cue ? { cue } : {}) };
  return { version: CLIP_VERSION, id, added, name: '', words: '', media: its };
};

/** One from what anyone could have written, or nothing where it is no clip, or is of a newer version. */
export function readClip(value: unknown): Clip | undefined {
  const { version, id, added, name, words, media } = loose(value) ?? {};
  const its = mediaOf(media);
  if (version !== CLIP_VERSION || typeof id !== 'string' || !/^[\w-]{1,60}$/.test(id)) return undefined;
  if (!its || its.kind === 'font') return undefined;
  const when = Number.isFinite(added) ? (added as number) : 0;
  return { ...clipOf(id, when, its), name: tidied(textOf(name) ?? ''), words: tidied(textOf(words) ?? '') };
}

/**
 * Whether two are the same file. One that came in twice lies in two places, and is known by all that is known of it. The name
 * its owner gave it is not that of its file.
 */
const alike = (a: Found, b: Found): boolean =>
  a.file.key === b.file.key ||
  (a.file.size === b.file.size &&
    (['kind', 'name', 'lasts', 'width', 'height', 'heard'] as const).every((key) => a.media[key] === b.media[key]));

/** Which of these is the same file as one that is to come, if any. */
export const sameAs = <T extends Lies>(all: readonly Found<T>[], media: Omit<Media, 'id'>, file: Lies) =>
  all.find((one) => alike(one, { name: '', words: '', media, file, packs: [] }));

/** All there are, each once: those of the library, the newest first, and then what only packs have. A font is no clip. */
export function gather<T extends Lies>(
  clips: readonly { readonly clip: Clip; readonly file: T }[],
  packs: readonly { readonly pack: Packed; readonly files: Readonly<Record<string, T>> }[],
): readonly Found<T>[] {
  type Mine = Found<T> & { readonly packs: Found['packs'][number][] };
  const all: Mine[] = [];
  // Looked for by where it lies and by its length, or many packs of many clips would each be held against all others.
  const known = new Map<string | number, Mine[]>();
  const put = (one: Mine): Mine => {
    all.push(one);
    for (const key of [one.file.key, one.file.size]) known.set(key, [...(known.get(key) ?? []), one]);
    return one;
  };
  for (const { clip, file } of [...clips].sort((a, b) => b.clip.added - a.clip.added)) {
    const { id, name, words, media } = clip;
    put({ name: name || media.name, words, media, file, clip: id, packs: [] });
  }
  for (const { pack, files } of packs)
    for (const { id, ...media } of pack.media) {
      const file = Object.hasOwn(files, id) ? files[id] : undefined;
      if (!file || media.kind === 'font') continue;
      const one: Mine = { name: media.name, words: '', media, file, packs: [] };
      const near = [...(known.get(file.key) ?? []), ...(known.get(file.size) ?? [])];
      const { packs } = near.find((other) => alike(other, one)) ?? put(one);
      // A pack can have the same one twice.
      if (!packs.some((other) => other.id === pack.from.id))
        packs.push({ id: pack.from.id, name: pack.from.name || 'A pack', media: id });
    }
  return all;
}

/** Which way it is longer, as one looks for it, or nothing for what has no picture. */
export function shapeOf({ width, height }: Omit<Media, 'id'>): '' | 'wide' | 'tall' | 'square' {
  if (!width || !height) return '';
  const ratio = width / height;
  return ratio > 1.05 ? 'wide' : ratio < 0.95 ? 'tall' : 'square';
}

/** The kinds, by each of the names that people have for them. */
const KINDS = { video: 'video', image: 'picture image', sound: 'sound audio', font: '' } as const;
/** Without case or accents. */
const plain = (words: string) => words.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Those in which every one of these words is found, in any order, and of one kind where that is said. */
export function seek<T extends Found>(all: readonly T[], words: string, kind?: Media['kind']): readonly T[] {
  const each = plain(words).split(/\s+/).filter(Boolean);
  return all.filter((one) => {
    if (kind && one.media.kind !== kind) return false;
    const says = [one.name, one.media.name, one.words, KINDS[one.media.kind], shapeOf(one.media), ...one.packs.map(({ name }) => name)]; // prettier-ignore
    const its = plain(says.join('\n'));
    return each.every((word) => its.includes(word));
  });
}
