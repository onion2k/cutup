/**
 * What is kept of a project beside itself: its name, when it was last changed, and where its files are. It is saved in the
 * browser, so it is read as if anyone had written it, and what is added to it has a default here.
 */
import { lengthOf, type Project } from '../core/project';
import { readProject } from '../core/reading';

/** Where a copy of a file is, by a name that no other has, and what the browser does not keep with it. */
export interface KeptFile {
  readonly key: string;
  readonly type: string;
  /** In bytes, so that one that was cut short is known for it. */
  readonly size: number;
}
export interface Kept {
  readonly id: string;
  /** As its owner calls it, or nothing. */
  readonly name: string;
  /** In milliseconds, by the clock on the wall. */
  readonly changed: number;
  readonly project: Project;
  /** By the id of the file in the project. One that is not here could not be kept. */
  readonly files: Readonly<Record<string, KeptFile>>;
}
/** One as it is listed. What cannot be read is there too, or nobody could ever take it away. */
export interface Listed {
  readonly id: string;
  readonly title: string;
  readonly changed: number;
  /** In frames. */
  readonly lasts: number;
  readonly refused?: 'newer' | 'not a project';
}

/** What a file is told to be wrong with, in words for whoever opened it. */
export class NotABundle extends Error {}

export const LONGEST_NAME = 80;
/** No longer than a name can be, with no half of a letter at its end. */
export const nameOf = (name: unknown): string =>
  typeof name === 'string'
    ? name.replace(/\s+/g, ' ').trim().slice(0, LONGEST_NAME).replace(/[\uD800-\uDBFF]$/, '') // prettier-ignore
    : '';
/** What a project is called: its own name, or how its script begins, or the name of its first file that is no font and came with no pack. */
export function titleOf(name: string, project?: Project): string {
  const packed = Object.values(project?.pack?.from?.files ?? {});
  const first = project?.media.find(({ kind, id }) => kind !== 'font' && !packed.includes(id));
  // The first sentence or line that is said, which stays as it is when files come.
  const begins = project?.script?.map(({ says }) => /[^\n.!?…]*[^\s.!?…][^\n.!?…]*/.exec(says)?.[0]).find(Boolean);
  return name || nameOf(begins) || nameOf(first?.name.replace(/\.\w{1,5}$/, '')) || 'Untitled';
}
/** A name that any system takes for a file. */
export const fileNameOf = (title: string, ending: string): string =>
  `${title.replace(/[\\/:*?"<>|\p{Cc}]/gu, '-').replace(/^[. ]+|[. ]+$/g, '') || 'Cutup'}.${ending}`;

type Loose = Readonly<Record<string, unknown>>;
const loose = (value: unknown): Loose => (typeof value === 'object' && value !== null ? (value as Loose) : {});
/** Only what is a picture, a film, a sound or a font, as the browser is asked to read it as that. */
export const typeOf = (value: unknown): string =>
  typeof value === 'string' && /^(image|video|audio|font)\/[\w.+-]{1,60}$/.test(value) ? value : '';

const about = (value: unknown) => {
  const { id, name, changed } = loose(value);
  return { id: String(id), name: nameOf(name), changed: Number.isFinite(changed) ? (changed as number) : 0 };
};

export function readKept(
  value: unknown,
): { kept: Kept; problems: readonly string[] } | { refused: 'newer' | 'not a project' } {
  const read = readProject(loose(value).project);
  if ('refused' in read) return read;
  const files: Record<string, KeptFile> = {};
  const given = loose(loose(value).files);
  for (const { id } of read.project.media) {
    const { key, type, size } = loose(Object.hasOwn(given, id) ? given[id] : undefined);
    if (typeof key === 'string' && Number.isInteger(size))
      files[id] = { key, type: typeOf(type), size: size as number };
  }
  return { kept: { ...about(value), project: read.project, files }, problems: read.problems };
}

export function listedOf(value: unknown): Listed {
  const { id, name, changed } = about(value);
  const read = readProject(loose(value).project);
  if ('refused' in read) return { id, title: titleOf(name), changed, lasts: 0, refused: read.refused };
  return { id, title: titleOf(name, read.project), changed, lasts: lengthOf(read.project) };
}
/**
 * Whether it is as another version of this kept it, for a day: with its files in the database beside it, and nothing said of
 * them here. `Store` makes one of those as all others are before anything else is done with it.
 */
export const isBeside = (value: unknown): boolean =>
  typeof value === 'object' && value !== null && 'project' in value && !('files' in value);
/** The names of all the files it has, for what is to be let go of, whatever else of it cannot be read. */
export const keysOf = (value: unknown): string[] =>
  Object.values(loose(loose(value).files)).flatMap((one) => {
    const { key } = loose(one);
    return typeof key === 'string' ? [key] : [];
  });
