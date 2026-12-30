/**
 * What this browser keeps: projects, and the files each is made of, in one database. A project is kept as it was written, and is
 * read as if anyone had written it once it is opened. What is kept is a persisted shape: `Kept` as well as the project in it.
 */
import { lengthOf } from '../core/project';
import { readProject } from '../core/reading';
import { asideOf, fileAside, isBefore, keysOf, sweepAside, withName } from './before';

export interface Kept {
  readonly id: string;
  /** The name, the length in frames and a small picture, for the list, which reads nothing of the project itself. */
  readonly name: string;
  readonly length: number;
  readonly picture?: Blob;
  /** When it was last changed, in milliseconds since 1970. */
  readonly changed: number;
  readonly project: unknown;
}
export interface Store {
  /** The newest first. */
  list(): Promise<Kept[]>;
  get(id: string): Promise<Kept | undefined>;
  /** Is on its way for certain once this returns, so that it can be the last thing a page does. */
  put(kept: Kept): Promise<void>;
  /** The files of a project, by the ids it knows them by. */
  files(id: string): Promise<Map<string, File>>;
  /** Has one that another version kept be as all others are. It is for whoever has it open, and does nothing to any other. */
  settle(id: string): Promise<void>;
  putFile(id: string, media: string, file: File): Promise<void>;
  /** Lets go of a file, or of a project with all of its files. */
  dropFile(id: string, media: string): Promise<void>;
  drop(id: string): Promise<void>;
  /** Lets go of files that no project has, but of those it is told to leave, whose projects are only on their way. */
  sweep(leave: (id: string) => boolean): Promise<void>;
}

const [PROJECTS, FILES] = ['projects', 'files'] as const;
/** All that is kept under a project: an empty list comes after any text. */
const filesOf = (id: string) => IDBKeyRange.bound([id], [id, []]);

const known = (value: unknown): value is Kept =>
  typeof value === 'object' && value !== null && 'id' in value && typeof value.id === 'string' && 'project' in value;
/** One from the database, with what an older or a damaged one lacks. */
const keptOf = (value: unknown): Kept | undefined => {
  if (!known(value)) return undefined;
  const { id, changed, picture } = value;
  let { name, length, project } = value;
  if (isBefore(value)) {
    project = withName(project, name);
    const read = readProject(project);
    if ('project' in read) [name, length] = [read.project.name, lengthOf(read.project)];
  }
  return {
    id,
    name: typeof name === 'string' ? name : '',
    length: Number.isFinite(length) ? length : 0,
    changed: Number.isFinite(changed) ? changed : 0,
    ...(picture instanceof Blob ? { picture } : {}),
    project,
  };
};

/** How long the database is waited for, in milliseconds, before the page goes on without. */
const PATIENCE = 5000;

/** Nothing where the browser keeps nothing, as some do in a private window. */
export async function openStore(): Promise<Store | undefined> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const asked = indexedDB.open('cutup', 2);
    asked.onupgradeneeded = () => {
      // The version before had one of them or both, and what is in them stays.
      const { objectStoreNames: had } = asked.result;
      if (!had.contains(PROJECTS)) asked.result.createObjectStore(PROJECTS, { keyPath: 'id' });
      if (!had.contains(FILES)) asked.result.createObjectStore(FILES);
    };
    asked.onsuccess = () => resolve(asked.result);
    asked.onerror = () => reject(asked.error ?? new Error('It cannot be opened.'));
    setTimeout(() => reject(new Error('It does not answer.')), PATIENCE);
  }).catch((error: unknown) => {
    console.warn(error);
    return undefined;
  });
  if (!db) return undefined;
  // A newer version of this in another tab is not to wait for ever.
  db.onversionchange = () => db.close();

  /** Does all of it or none, and gives what the first of it came to. */
  const run = <T>(stores: string[], how: IDBTransactionMode, by: (at: IDBTransaction) => IDBRequest<T>[]): Promise<T> =>
    new Promise((resolve, reject) => {
      const at = db.transaction(stores, how);
      const [first] = by(at);
      at.oncomplete = () => resolve(first!.result);
      at.onabort = () => reject(at.error ?? new Error('It was given up.'));
      // Or it would only be on its way once each part has answered, which a page that is closed does not wait for.
      if (how === 'readwrite') at.commit();
    });

  const rawOf = (id: string) => run<unknown>([PROJECTS], 'readonly', (at) => [at.objectStore(PROJECTS).get(id)]);
  const filesIn = (id: string): Promise<Map<string, File>> =>
    new Promise((resolve, reject) => {
      const all = new Map<string, File>();
      const at = db.transaction(FILES);
      const asked = at.objectStore(FILES).openCursor(filesOf(id));
      asked.onsuccess = () => {
        const { result } = asked;
        if (!result) return;
        const media = (result.key as string[])[1]!;
        if (result.value instanceof File) all.set(media, result.value);
        result.continue();
      };
      at.oncomplete = () => resolve(all);
      at.onabort = () => reject(at.error ?? new Error('It was given up.'));
    });
  const putFile = async (id: string, media: string, file: File) =>
    void (await run([FILES], 'readwrite', (at) => [at.objectStore(FILES).put(file, [id, media])]));
  /** Lets go of what the version before kept and no project names. */
  const tidy = async () => {
    const all = await run<unknown[]>([PROJECTS], 'readonly', (at) => [at.objectStore(PROJECTS).getAll()]);
    await sweepAside(new Set(all.flatMap(keysOf)));
  };

  return {
    async list() {
      const all = await run<unknown[]>([PROJECTS], 'readonly', (at) => [at.objectStore(PROJECTS).getAll()]);
      return all.flatMap((one) => keptOf(one) ?? []).sort((a, b) => b.changed - a.changed);
    },
    get: async (id) => keptOf(await rawOf(id)),
    put: async (kept) => void (await run([PROJECTS], 'readwrite', (at) => [at.objectStore(PROJECTS).put(kept)])),
    async files(id) {
      const [raw, all] = [await rawOf(id), await filesIn(id)];
      for (const one of asideOf(raw)) {
        const file = all.has(one.media) ? undefined : await fileAside(one);
        if (file) all.set(one.media, file);
      }
      return all;
    },
    async settle(id) {
      const raw = await rawOf(id);
      if (!isBefore(raw)) return;
      const there = await filesIn(id);
      // The project comes last, as until then it says where they were.
      for (const one of asideOf(raw)) {
        const file = there.has(one.media) ? undefined : await fileAside(one);
        if (file) await putFile(id, one.media, file);
      }
      await run([PROJECTS], 'readwrite', (at) => [at.objectStore(PROJECTS).put(keptOf(raw))]);
      await tidy();
    },
    putFile,
    dropFile: (id, media) => run([FILES], 'readwrite', (at) => [at.objectStore(FILES).delete([id, media])]),
    async drop(id) {
      await run([PROJECTS, FILES], 'readwrite', (at) => [
        at.objectStore(PROJECTS).delete(id),
        at.objectStore(FILES).delete(filesOf(id)),
      ]);
      await tidy().catch((error: unknown) => console.warn(error));
    },
    async sweep(leave) {
      const keys = await run<IDBValidKey[]>([FILES], 'readonly', (at) => [at.objectStore(FILES).getAllKeys()]);
      const had = await run<IDBValidKey[]>([PROJECTS], 'readonly', (at) => [at.objectStore(PROJECTS).getAllKeys()]);
      const lost = keys.filter((key) => !had.includes((key as string[])[0]!) && !leave((key as string[])[0]!));
      if (lost.length) await run([FILES], 'readwrite', (at) => lost.map((key) => at.objectStore(FILES).delete(key)));
      await tidy();
    },
  };
}
