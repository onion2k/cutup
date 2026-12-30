/**
 * A project as one file, to be put away or sent: a plain ZIP with nothing squeezed, of `project.json` and the files it is made of.
 * Anyone can have made the one that is read, so what it says of itself is held to what is there. Nothing in it is a place on a
 * disk: a file goes by the id the project knows it by.
 */
import type { Media } from '../core/project';
import { typeOf, withName } from './before';

/** Said, in words for whoever gave it, of one that cannot be read or made. */
export class Unopened extends Error {}

export const ENDING = '.cutup';
const LIST = 'project.json';
/** What it says of how large it is and where things are is in 32 bits. */
const MOST = 0xffffffff;
/** More than any project comes to, so that what is read at once is no more than that. */
const MOST_TEXT = 50e6;
const MOST_FILES = 1000;
/** How much of a file is gone through at once, so that the page does not stall. */
const PART = 1 << 20;
const [LOCAL, CENTRAL, END] = [0x04034b50, 0x02014b50, 0x06054b50] as const;
/** How long each of those is, without the names. */
const LONG = { local: 30, central: 46, end: 22 } as const;

const TABLE = Uint32Array.from({ length: 256 }, (_, i) => {
  let value = i;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  return value;
});
/** The sum a ZIP holds its files to. `gone` is told how many bytes there were with each part. */
async function sumOf(file: Blob, gone: (bytes: number) => void): Promise<number> {
  let sum = -1;
  for (let at = 0; at < file.size; at += PART) {
    const part = new Uint8Array(await file.slice(at, at + PART).arrayBuffer());
    for (let i = 0; i < part.length; i++) sum = (sum >>> 8) ^ TABLE[(sum ^ part[i]!) & 255]!;
    gone(part.length);
  }
  return (sum ^ -1) >>> 0;
}

/** Fields of two bytes and of four, one after another. */
function fields(...all: (readonly [2 | 4, number])[]): Uint8Array<ArrayBuffer> {
  const out = new DataView(new ArrayBuffer(all.reduce((sum, [size]) => sum + size, 0)));
  let at = 0;
  for (const [size, value] of all) {
    if (size === 2) out.setUint16(at, value, true);
    else out.setUint32(at, value, true);
    at += size;
  }
  return new Uint8Array(out.buffer);
}

interface Listed {
  readonly id: string;
  readonly path: string;
  readonly type: string;
}
/** A name that every system takes for a file, or `usual` where nothing is left of it. */
export const fileName = (name: string, usual: string): string =>
  // eslint-disable-next-line no-control-regex
  name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/^[\s.]+|[\s.]+$/g, '') || usual;

/** `made` is told how much there is of it so far, from 0 to 1. A file that is not at hand is left out of it. */
export async function writeBundle(
  project: { readonly media: readonly Pick<Media, 'id' | 'name'>[] },
  files: ReadonlyMap<string, File>,
  made: (part: number) => void = () => {},
): Promise<Blob> {
  const listed: Listed[] = [];
  const all: [path: string, file: Blob][] = [];
  for (const { id, name } of project.media) {
    const file = files.get(id);
    if (!file) continue;
    const path = `media/${id}/${fileName(name, 'file')}`;
    listed.push({ id, path, type: file.type });
    all.push([path, file]);
  }
  all.unshift([LIST, new Blob([JSON.stringify({ project, files: listed })])]);
  const whole = all.reduce((sum, [, { size }]) => sum + size, 0);
  if (whole > MOST - 1e6) throw new Unopened('It is over 4 GB, which is more than one file can hold.');

  const [parts, ends]: BlobPart[][] = [[], []];
  let [at, listLong, gone] = [0, 0, 0];
  for (const [path, file] of all) {
    const name = new TextEncoder().encode(path);
    const sum = await sumOf(file, (bytes) => made((gone += bytes) / whole));
    // What both say of it: its version, that its name is in UTF-8, that nothing is squeezed, and the first day there is, so that
    // the same project always comes to the same file.
    const about = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x21], [4, sum], [4, file.size], [4, file.size], [2, name.length], [2, 0]] as const; // prettier-ignore
    parts!.push(fields([4, LOCAL], ...about), name, file);
    ends!.push(fields([4, CENTRAL], [2, 20], ...about, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]), name);
    at += LONG.local + name.length + file.size;
    listLong += LONG.central + name.length;
  }
  const { length } = all;
  const end = fields([4, END], [2, 0], [2, 0], [2, length], [2, length], [4, listLong], [4, at], [2, 0]);
  return new Blob([...parts!, ...ends!, end], { type: 'application/octet-stream' });
}

/** The files in a ZIP by their paths, each with its sum. One that is squeezed or reaches out of the file is not among them. */
async function entries(file: Blob): Promise<Map<string, { readonly file: Blob; readonly sum: number }>> {
  const view = async (from: number, to: number) => new DataView(await file.slice(from, to).arrayBuffer());
  const damaged = new Unopened('It is damaged or cut short, or is not a project.');
  // It may end in a note of up to 64 KB.
  const from = Math.max(0, file.size - LONG.end - 0xffff);
  const tail = await view(from, file.size);
  let end = tail.byteLength - LONG.end;
  while (end >= 0 && tail.getUint32(end, true) !== END) end--;
  if (end < 0) throw damaged;
  const [count, long, start] = [tail.getUint16(end + 10, true), tail.getUint32(end + 12, true), tail.getUint32(end + 16, true)]; // prettier-ignore
  if (count > MOST_FILES || start + long > from + end) throw damaged;
  const list = await view(start, start + long);
  const all = new Map<string, { file: Blob; sum: number }>();
  let at = 0;
  for (let i = 0; i < count; i++) {
    if (at + LONG.central > long || list.getUint32(at, true) !== CENTRAL) throw damaged;
    const [how, sum, size, name, extra, note, where] = [list.getUint16(at + 10, true), list.getUint32(at + 16, true), list.getUint32(at + 20, true), list.getUint16(at + 28, true), list.getUint16(at + 30, true), list.getUint16(at + 32, true), list.getUint32(at + 42, true)]; // prettier-ignore
    const next = at + LONG.central + name + extra + note;
    if (next > long) throw damaged;
    const path = new TextDecoder().decode(new Uint8Array(list.buffer, at + LONG.central, name));
    at = next;
    if (how || where + LONG.local > start) continue;
    const local = await view(where, where + LONG.local);
    const begins = where + LONG.local + local.getUint16(26, true) + local.getUint16(28, true);
    if (local.getUint32(0, true) !== LOCAL || begins + size > start || all.has(path)) continue;
    all.set(path, { file: file.slice(begins, begins + size), sum });
  }
  return all;
}

const listOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);
const field = (value: unknown, key: string): unknown =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : undefined;

/**
 * The project as it was written, for `readProject`, and those of its files that are whole, by their ids. One that is damaged is not
 * among them, and is then missing from the project.
 */
export async function readBundle(
  file: Blob,
  read: (part: number) => void = () => {},
): Promise<{ readonly project: unknown; readonly files: Map<string, File> }> {
  const all = await entries(file);
  let gone = 0;
  const whole = async (path: string, most: number) => {
    const its = all.get(path);
    if (!its || its.file.size > most) return undefined;
    return (await sumOf(its.file, (bytes) => read((gone += bytes) / file.size))) === its.sum ? its.file : undefined;
  };
  let list: unknown;
  try {
    list = JSON.parse((await (await whole(LIST, MOST_TEXT))?.text()) ?? '');
  } catch {
    throw new Unopened('It is damaged or cut short, or is not a project.');
  }
  // What another version wrote says which it is, and has the name and the files in places of their own.
  const format = field(list, 'format');
  if (typeof format === 'number' && format > 1) throw new Unopened('It was made by a newer version of this.');
  const project = withName(field(list, 'project'), field(list, 'name'));
  const its = field(list, 'files');
  const listed = Array.isArray(its) || typeof its !== 'object' || its === null ? listOf(its) : Object.entries(its).map(([id, one]) => ({ id, path: field(one, 'path'), type: field(one, 'type') })); // prettier-ignore
  const names = new Map(listOf(field(project, 'media')).map((one) => [field(one, 'id'), field(one, 'name')]));
  const files = new Map<string, File>();
  for (const one of listed.slice(0, MOST_FILES)) {
    const [id, path, type] = [field(one, 'id'), field(one, 'path'), field(one, 'type')];
    if (typeof id !== 'string' || typeof path !== 'string' || !names.has(id) || files.has(id)) continue;
    const its = await whole(path, MOST);
    const name = names.get(id);
    // Only what a file added by hand could say of itself.
    if (its) files.set(id, new File([its], typeof name === 'string' ? name : '', { type: typeOf(type) }));
  }
  return { project, files };
}
