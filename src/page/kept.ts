/**
 * What is kept of a project beside itself: its name, when it was last changed, and where its files are. It is saved in the
 * browser, so it is read as if anyone had written it, and what is added to it has a default here.
 */
import { COLOURS, type Pack } from '../core/pack';
import { lengthOf, type Project } from '../core/project';
import { readProject } from '../core/reading';
import { beginning } from '../core/script';

/** Where a copy of a file is, by a name that no other has, and what the browser does not keep with it. */
export interface KeptFile {
  readonly key: string;
  readonly type: string;
  /** In bytes, so that one that was cut short is known for it. */
  readonly size: number;
}
/** The small picture it is listed with. */
export interface KeptPicture extends KeptFile {
  /** What it is a picture of, by which it is known if another is to be made. */
  readonly of: string;
}
/** A project as it was before a pack was put on it from the list of those, and when that was changed last. */
export interface Before {
  readonly project: Project;
  /** Those that went as the pack came are among them. */
  readonly files: Readonly<Record<string, KeptFile>>;
  readonly changed: number;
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
  /** There is none until it was made, nor of a project with nothing to see in it. */
  readonly picture?: KeptPicture;
  /** There is one only until the project is changed by anything else. */
  readonly before?: Before;
}
/** The pack that a project goes by, as much of it as is said in a list. */
export interface Worn {
  readonly name: string;
  readonly colours: readonly string[];
}
/** One as it is listed. What cannot be read is there too, or nobody could ever take it away. */
export interface Listed {
  readonly id: string;
  readonly title: string;
  readonly changed: number;
  /** In frames. */
  readonly lasts: number;
  readonly picture?: KeptPicture;
  readonly pack?: Worn;
  /** Whether it can be put back as it was before the pack that it has on. */
  readonly back?: true;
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
  // What is said first stays as it is when files come.
  return name || nameOf(beginning(project?.script)) || nameOf(first?.name.replace(/\.\w{1,5}$/, '')) || 'Untitled';
}
/** Whether nobody has done anything in it yet. That it has a pack on, or another shape, is only how it begins. */
export function isBlank(project: Project): boolean {
  const packed = Object.values(project.pack?.from?.files ?? {});
  return !lengthOf(project) && !project.script && !project.post && project.media.every(({ id }) => packed.includes(id));
}
export const wornBy = (pack: Pack | undefined): Worn | undefined =>
  pack?.from && { name: pack.from.name || 'A pack', colours: COLOURS.map((one) => pack.colours[one]) };
/** A name that any system takes for a file. */
export const fileNameOf = (title: string, ending: string): string =>
  `${title.replace(/[\\/:*?"<>|\p{Cc}]/gu, '-').replace(/^[. ]+|[. ]+$/g, '') || 'Cutup'}.${ending}`;

type Loose = Readonly<Record<string, unknown>>;
const loose = (value: unknown): Loose => (typeof value === 'object' && value !== null ? (value as Loose) : {});
/** Only what is a picture, a film, a sound or a font, as the browser is asked to read it as that. */
export const typeOf = (value: unknown): string =>
  typeof value === 'string' && /^(image|video|audio|font)\/[\w.+-]{1,60}$/.test(value) ? value : '';

/** Where a file is, from what anyone could have written, or nothing where that cannot be told. */
export function keptFile(value: unknown): KeptFile | undefined {
  const { key, type, size } = loose(value);
  return typeof key === 'string' && Number.isInteger(size) ? { key, type: typeOf(type), size: size as number } : undefined; // prettier-ignore
}

/** Of all these, by the id of the file in a project, only those that this one names. */
export const filesOf = ({ media }: Project, all: ReadonlyMap<string, KeptFile>): Readonly<Record<string, KeptFile>> =>
  Object.fromEntries(media.flatMap(({ id }) => (all.has(id) ? [[id, all.get(id)!]] : [])));

const whenOf = (value: unknown): number => (Number.isFinite(value) ? (value as number) : 0);
const about = (value: unknown) => {
  const { id, name, changed } = loose(value);
  return { id: String(id), name: nameOf(name), changed: whenOf(changed) };
};
const pictureOf = (value: unknown): { picture?: KeptPicture } => {
  const { key, type, size, of } = loose(loose(value).picture);
  const whole = typeof key === 'string' && Number.isInteger(size) && typeof of === 'string';
  return whole ? { picture: { key, type: typeOf(type), size: size as number, of } } : {};
};

function filesIn(value: unknown, { media }: Project): Readonly<Record<string, KeptFile>> {
  const files: Record<string, KeptFile> = {};
  const given = loose(loose(value).files);
  for (const { id } of media) {
    const its = keptFile(Object.hasOwn(given, id) ? given[id] : undefined);
    if (its) files[id] = its;
  }
  return files;
}
/** One that cannot be read is no way back, and is left out. */
function beforeOf(value: unknown): { before?: Before } {
  const { before } = loose(value);
  if (before === undefined) return {};
  const read = readProject(loose(before).project);
  if ('refused' in read) return {};
  return { before: { project: read.project, files: filesIn(before, read.project), changed: whenOf(loose(before).changed) } }; // prettier-ignore
}

export function readKept(
  value: unknown,
): { kept: Kept; problems: readonly string[] } | { refused: 'newer' | 'not a project' } {
  const read = readProject(loose(value).project);
  if ('refused' in read) return read;
  const { project, problems } = read;
  const kept = { ...about(value), project, files: filesIn(value, project), ...pictureOf(value), ...beforeOf(value) };
  return { kept, problems };
}

export function listedOf(value: unknown): Listed {
  const { id, name, changed } = about(value);
  const read = readProject(loose(value).project);
  if ('refused' in read) return { id, title: titleOf(name), changed, lasts: 0, refused: read.refused };
  const pack = wornBy(read.project.pack);
  const more = {
    ...pictureOf(value),
    ...(pack ? { pack } : {}),
    ...(beforeOf(value).before ? { back: true as const } : {}),
  };
  return { id, title: titleOf(name, read.project), changed, lasts: lengthOf(read.project), ...more };
}
/**
 * Whether it is as another version of this kept it, for a day: with its files in the database beside it, and nothing said of
 * them here. `Store` makes one of those as all others are before anything else is done with it.
 */
export const isBeside = (value: unknown): boolean =>
  typeof value === 'object' && value !== null && 'project' in value && !('files' in value);
/**
 * The names of all the files it has, for what is to be let go of, whatever else of it cannot be read. Those of how it was
 * before are its own too, or it could be put back and lack them.
 */
export function keysOf(value: unknown): string[] {
  const { files, picture, before } = loose(value);
  return [...Object.values(loose(files)), picture, ...Object.values(loose(loose(before).files))].flatMap((one) => {
    const { key } = loose(one);
    return typeof key === 'string' ? [key] : [];
  });
}
