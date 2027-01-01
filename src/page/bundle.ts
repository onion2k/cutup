/**
 * A project as one file, to be kept elsewhere or sent: a plain ZIP, with nothing in it made smaller, of `project.json` and
 * the files it is made of. A pack is one too, with `pack.json` in it instead. It is read as if anyone had written it. What is in it is found by its name and never written
 * anywhere by it, so a name can lead nowhere else. Neither end has more than a piece of it in memory at once.
 */
import type { Packed } from '../core/pack';
import { readClip, type Clip } from '../core/library';
import type { Media, Project } from '../core/project';
import { readPack, readProject, writePack } from '../core/reading';
import { nameOf, NotABundle, typeOf } from './kept';

export const FORMAT = 1;
/** What a ZIP of this kind can count up to, in bytes. */
const MOST = 0xffffffff;
const MOST_ENTRIES = 1000;
/** Longer than any project is as text. */
const LONGEST_TEXT = 64e6;
/** How much is gone through at once. */
const PIECE = 1 << 20;
const [LOCAL, CENTRAL, END] = [0x04034b50, 0x02014b50, 0x06054b50];
const [LOCAL_LONG, CENTRAL_LONG, END_LONG] = [30, 46, 22];
/** That names are in UTF-8, and the first day there is in a ZIP. A date of its own would only make two of one differ. */
const [UTF8, FIRST_DAY] = [0x800, 0x21];

export { NotABundle };

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
/** The sum that a ZIP has of each of its files, by which one that is damaged is known. */
export async function sumOf(file: Blob): Promise<number> {
  let c = 0xffffffff;
  for (let at = 0; at < file.size; at += PIECE) {
    const bytes = new Uint8Array(await file.slice(at, at + PIECE).arrayBuffer());
    for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]!) & 255]! ^ (c >>> 8);
  }
  return ~c >>> 0;
}

/** So many bytes, with these numbers in them: where, how long, and what. */
function record(length: number, ...parts: readonly (readonly [number, 2 | 4, number])[]): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(length);
  const view = new DataView(bytes.buffer);
  for (const [at, size, value] of parts) {
    if (size === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
  }
  return bytes;
}

/** `fileOf` gives the files there are. Those that are not here are left out, and are missing where it is opened. */
export const writeBundle = (name: string, project: Project, fileOf: FileOf): Promise<Blob> =>
  write('project.json', project.media, fileOf, (files) => JSON.stringify({ format: FORMAT, name, project, files }));
export const writePackFile = (pack: Packed, fileOf: FileOf): Promise<Blob> =>
  write('pack.json', pack.media, fileOf, (files) => JSON.stringify({ format: FORMAT, pack: JSON.parse(writePack(pack)) as unknown, files })); // prettier-ignore

/** Clips of a library, each with what it is called and found by. */
export const writeClipsFile = (clips: readonly Clip[], fileOf: (clip: string) => Blob | undefined): Promise<Blob> =>
  write('clips.json', clips.map(({ id, media }) => ({ ...media, id })), fileOf, (files) => JSON.stringify({ format: FORMAT, clips, files })); // prettier-ignore

type FileOf = (media: string) => Blob | undefined;
type Paths = Record<string, { path: string; type: string }>;
async function write(
  called: string,
  media: readonly Media[],
  fileOf: FileOf,
  textOf: (files: Paths) => string,
): Promise<Blob> {
  const files: Paths = {};
  const entries: { path: string; file: Blob }[] = [];
  for (const { id, name } of media) {
    const file = fileOf(id);
    if (!file) continue;
    // For whoever unpacks it by hand. It begins with the id, so that no two are the same.
    const path = `media/${id}-${name.replace(/[^\p{L}\p{N}. _-]/gu, '-')}`;
    files[id] = { path, type: file.type };
    entries.push({ path, file });
  }
  entries.unshift({ path: called, file: new Blob([textOf(files)]) });

  const [body, central]: BlobPart[][] = [[], []];
  let [at, long] = [0, 0];
  for (const { path, file } of entries) {
    const letters = new TextEncoder().encode(path);
    // Known before any of it is read, which can take a while.
    if (at + file.size > MOST)
      throw new NotABundle('It is over 4 GB, which is more than one file of this kind can hold.');
    const sum = await sumOf(file);
    const both = (from: number) => [[from, 2, UTF8], [from + 6, 2, FIRST_DAY], [from + 8, 4, sum], [from + 12, 4, file.size], [from + 16, 4, file.size], [from + 20, 2, letters.length]] as const; // prettier-ignore
    body!.push(record(LOCAL_LONG, [0, 4, LOCAL], [4, 2, 20], ...both(6)), letters, file);
    central!.push(record(CENTRAL_LONG, [0, 4, CENTRAL], [4, 2, 20], [6, 2, 20], ...both(8), [42, 4, at]), letters);
    at += LOCAL_LONG + letters.length + file.size;
    long += CENTRAL_LONG + letters.length;
  }
  if (at + long > MOST) throw new NotABundle('It is over 4 GB, which is more than one file of this kind can hold.');
  const end = record(END_LONG, [0, 4, END], [8, 2, entries.length], [10, 2, entries.length], [12, 4, long], [16, 4, at]); // prettier-ignore
  return new Blob([...body!, ...central!, end], { type: 'application/zip' });
}

const viewOf = async (file: Blob, from: number, to: number) => new DataView(await file.slice(from, to).arrayBuffer());

interface Entry {
  readonly at: number;
  readonly size: number;
  readonly sum: number;
  /** Whether it is in there as it is. */
  readonly plain: boolean;
}
/** What is in one, and what it is called. */
const CALLED = { project: 'Cutup project', pack: 'Cutup pack', clips: 'file of Cutup clips' } as const;
type What = keyof typeof CALLED;
async function entriesOf(file: Blob, what: What): Promise<Map<string, Entry>> {
  const wrong = () => new NotABundle(`It is not a ${CALLED[what]}, or part of it is missing.`);
  // The end can have words after it, of up to 64 KB.
  const from = Math.max(0, file.size - END_LONG - 0xffff);
  const tail = await viewOf(file, from, file.size);
  let end = tail.byteLength - END_LONG;
  while (end >= 0 && tail.getUint32(end, true) !== END) end--;
  if (end < 0) throw wrong();
  const [count, long, start] = [tail.getUint16(end + 10, true), tail.getUint32(end + 12, true), tail.getUint32(end + 16, true)]; // prettier-ignore
  if (count > MOST_ENTRIES || start + long > from + end) throw wrong();
  const list = await viewOf(file, start, start + long);
  const entries = new Map<string, Entry>();
  for (let i = 0, at = 0; i < count; i++) {
    if (at + CENTRAL_LONG > long || list.getUint32(at, true) !== CENTRAL) throw wrong();
    const [name, extra, words] = [28, 30, 32].map((by) => list.getUint16(at + by, true)) as [number, number, number];
    const next = at + CENTRAL_LONG + name + extra + words;
    if (next > long) throw wrong();
    const path = new TextDecoder().decode(new Uint8Array(list.buffer, at + CENTRAL_LONG, name));
    // Neither made smaller nor locked.
    const plain = list.getUint16(at + 10, true) === 0 && !(list.getUint16(at + 8, true) & 1);
    const entry = { at: list.getUint32(at + 42, true), size: list.getUint32(at + 24, true), sum: list.getUint32(at + 16, true), plain }; // prettier-ignore
    if (!entries.has(path)) entries.set(path, entry);
    at = next;
  }
  return entries;
}
/** What is in there under this name, or nothing where it is damaged, cut short or not there. */
async function contentOf(file: Blob, entry: Entry | undefined): Promise<Blob | undefined> {
  if (!entry?.plain || entry.at + LOCAL_LONG > file.size) return undefined;
  const head = await viewOf(file, entry.at, entry.at + LOCAL_LONG);
  if (head.getUint32(0, true) !== LOCAL) return undefined;
  const from = entry.at + LOCAL_LONG + head.getUint16(26, true) + head.getUint16(28, true);
  const content = file.slice(from, from + entry.size);
  return content.size === entry.size && (await sumOf(content)) === entry.sum ? content : undefined;
}

export interface Bundle {
  readonly name: string;
  readonly project: Project;
  /** Those that are there and whole, by their ids in the project. */
  readonly files: ReadonlyMap<string, File>;
  /** What could not be read, for whoever opened it. A file that is missing is known by its not being in `files`. */
  readonly problems: readonly string[];
}
type Loose = Readonly<Record<string, unknown>>;
const loose = (value: unknown): Loose => (typeof value === 'object' && value !== null ? (value as Loose) : {});

/** What is said in one, and the files there are by what `mediaIn` finds in that. */
async function read<T>(file: Blob, what: What, readIt: (given: unknown) => T | { readonly refused: string }, mediaIn: (one: T) => readonly Media[]) {
  const entries = await entriesOf(file, what);
  const its = entries.get(`${what}.json`);
  const compressed = its && !its.plain;
  if (compressed) throw new NotABundle('It was packed again by something else, which made it smaller. Only a file that Cutup made can be read.'); // prettier-ignore
  const text = its && its.size <= LONGEST_TEXT ? await contentOf(file, its) : undefined;
  let given: Loose = {};
  try {
    given = loose(JSON.parse((await text?.text()) ?? ''));
  } catch {
    throw new NotABundle(`It is not a ${CALLED[what]}, or it is damaged.`);
  }
  const got = readIt(given[what]);
  const refused = typeof got === 'object' && got !== null && 'refused' in got ? got.refused : undefined;
  if (refused === 'newer' || (typeof given.format === 'number' && given.format > FORMAT))
    throw new NotABundle('It was made by a newer version of Cutup than this.');
  if (refused) throw new NotABundle(`It is not a ${CALLED[what]}.`);
  const files = new Map<string, File>();
  // Another version of this wrote them as a list, and the name of the project in that itself.
  const paths = loose(Array.isArray(given.files) ? Object.fromEntries(given.files.map((one) => [loose(one).id, one])) : given.files); // prettier-ignore
  // All of them together are no larger than the file, unless many names are for one part of it, to keep a browser busy.
  let left = file.size;
  for (const { id, name } of mediaIn(got as T)) {
    const { path, type } = loose(Object.hasOwn(paths, id) ? paths[id] : undefined);
    const entry = typeof path === 'string' ? entries.get(path) : undefined;
    left -= entry?.size ?? 0;
    const content = left >= 0 ? await contentOf(file, entry) : undefined;
    if (content) files.set(id, new File([content], name, { type: typeOf(type) }));
  }
  return { given, got: got as T, files };
} // prettier-ignore

/** What is in it, or `NotABundle`. */
export async function readBundle(file: Blob): Promise<Bundle> {
  type Good = { readonly project: Project; readonly problems: readonly string[] };
  const { given, got, files } = await read<Good>(file, 'project', readProject, ({ project }) => project.media);
  return { name: nameOf(given.name ?? loose(given.project).name), project: got.project, files, problems: got.problems };
}
export async function readPackFile(file: Blob): Promise<{ readonly pack: Packed; readonly files: ReadonlyMap<string, File>; readonly problems: readonly string[] }> {
  type Good = { readonly pack: Packed; readonly problems: readonly string[] };
  const { got, files } = await read<Good>(file, 'pack', readPack, ({ pack }) => pack.media);
  return { ...got, files };
} // prettier-ignore
/** The clips in one that can be read and whose files are whole, in their order, and how many there are in all. */
export async function readClipsFile(file: Blob): Promise<{ readonly clips: readonly { readonly clip: Clip; readonly file: File }[]; readonly all: number }> {
  const readAll = (given: unknown) => (Array.isArray(given) ? { clips: given.map(readClip), all: given.length } : { refused: 'none' });
  type Good = { readonly clips: readonly (Clip | undefined)[]; readonly all: number };
  const { got, files } = await read<Good>(file, 'clips', readAll, ({ clips }) => clips.flatMap((one) => (one ? [{ ...one.media, id: one.id }] : [])));
  return { clips: got.clips.flatMap((clip) => {
    const its = clip && files.get(clip.id);
    return its ? [{ clip, file: its }] : [];
  }), all: got.all };
} // prettier-ignore
