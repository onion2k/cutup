/**
 * What another version of this kept and exported, for a day, before the two were made one. It had the name of a project beside it,
 * and its files in the browser's own file system. Without this those projects would be there and could not be had.
 */
type Loose = Readonly<Record<string, unknown>>;
const loose = (value: unknown): Loose => (typeof value === 'object' && value !== null ? (value as Loose) : {});

/** Where that kept a file: under a name that no other had, with its length, by which one that was cut short is known. */
export interface Aside {
  readonly media: string;
  readonly name: string;
  readonly key: string;
  readonly type: string;
  readonly size: number;
}
/** Only what is a picture, a film or a sound, as the browser is asked to read it as that. */
export const typeOf = (value: unknown): string =>
  typeof value === 'string' && /^(image|video|audio)\/[\w.+-]+$/.test(value) ? value : '';

const mediaOf = (project: unknown): readonly Loose[] => {
  const { media } = loose(project);
  return Array.isArray(media) ? media.map(loose) : [];
};
/** The project with its name in it. One that had none was listed by its first file, and goes on being called that. */
export function withName(project: unknown, name: unknown): unknown {
  if (typeof project !== 'object' || project === null || typeof loose(project).name === 'string') return project;
  const first = mediaOf(project).find(({ kind }) => kind !== 'font')?.name;
  const usual = typeof first === 'string' ? first.replace(/\.\w{1,5}$/, '') : '';
  return { ...project, name: (typeof name === 'string' && name) || usual };
}
/** Whether it was kept by that version. */
export const isBefore = (kept: unknown): boolean => {
  const { files } = loose(kept);
  return typeof files === 'object' && files !== null;
};
/** Where the files of one that was kept are. */
export function asideOf(kept: unknown): Aside[] {
  const files = loose(loose(kept).files);
  return mediaOf(loose(kept).project).flatMap(({ id, name }) => {
    if (typeof id !== 'string' || !Object.hasOwn(files, id)) return [];
    const { key, type, size } = loose(files[id]);
    if (typeof key !== 'string' || typeof size !== 'number') return [];
    return [{ media: id, name: typeof name === 'string' ? name : '', key, type: typeOf(type), size }];
  });
}
/** Every name that one has a file under, whatever else of it cannot be read. */
export const keysOf = (kept: unknown): string[] =>
  Object.values(loose(loose(kept).files)).flatMap((one) => {
    const { key } = loose(one);
    return typeof key === 'string' ? [key] : [];
  });

const folder = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('files');
/** How much of a file is read at once. */
const PART = 1 << 26;
/**
 * One of those files, or nothing where it is gone or cut short. It is all read, as a database that is given the file itself
 * keeps no more than where it is, and has nothing once it is let go of there.
 */
export async function fileAside({ key, name, type, size }: Aside): Promise<File | undefined> {
  try {
    const file = await (await (await folder()).getFileHandle(key)).getFile();
    if (file.size !== size) return undefined;
    const parts: Blob[] = [];
    for (let at = 0; at < size; at += PART) parts.push(new Blob([await file.slice(at, at + PART).arrayBuffer()]));
    return new File(parts, name, { type });
  } catch {
    return undefined;
  }
}
/** Lets go of all of them but these. */
export async function sweepAside(but: ReadonlySet<string>): Promise<void> {
  // There is no such folder where that version never was.
  const its = await folder().catch(() => undefined);
  if (!its) return;
  const there: string[] = [];
  for await (const key of (its as unknown as { keys(): AsyncIterable<string> }).keys()) there.push(key);
  // One that is being read goes the next time.
  for (const key of there) if (!but.has(key)) await its.removeEntry(key).catch(() => {});
}
