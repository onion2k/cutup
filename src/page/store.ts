/**
 * Where projects are kept: what each is made of in a database, and a copy of its files in the browser's own file system.
 * One project is open in one tab at a time, or each tab would undo what the other did. A file belongs to every project
 * that names it, and goes with the last of them.
 */
import { openClipStore, openPackStore, type ClipStore, type PackStore } from './packstore';
import { isBeside, keysOf, listedOf, readKept, type Kept, type KeptFile, type Listed } from './kept';

const [DATABASE, PROJECTS, FILES] = ['cutup', 'projects', 'files'];
/** Held by each tab for as long as it is there, so that files nobody names are only let go of when there is no other. */
const HERE = 'cutup here';
/** How long a project is waited for that another tab has, in milliseconds. One that is loaded again lets go of it late. */
const PATIENCE = 1000;

export interface Store {
  readonly packs: PackStore;
  /** Those of the library. */
  readonly clips: ClipStore;
  /** The newest first. */
  list(): Promise<Listed[]>;
  /** What is kept under this id, with what could not be read of it. It fails where there is no room to make one of now of it. */
  read(id: string): Promise<ReturnType<typeof readKept>>;
  write(kept: Kept): Promise<void>;
  /** Makes another of it by this id, and gives what `by` makes of it. */
  copy(id: string, by: (kept: Kept) => Kept): Promise<void>;
  /** Takes it away, with the files that no other has. */
  remove(id: string): Promise<void>;
  /** Copies a file in. */
  keep(file: Blob): Promise<KeptFile>;
  /** The file, or nothing where it is gone or is not as long as it was. */
  file(kept: KeptFile, name: string): Promise<File | undefined>;
  drop(files: readonly KeptFile[]): Promise<void>;
  /** Has a project be this tab's own, up to the call of what it gives, or gives nothing where another has it. */
  hold(id: string): Promise<(() => void) | undefined>;
  /** In bytes, as near as the browser says. */
  room(): Promise<{ readonly used: number; readonly left: number }>;
}

const answer = <T>(asked: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    asked.onsuccess = () => resolve(asked.result);
    asked.onerror = () => reject(asked.error ?? new Error('Nothing was kept.'));
  });
const finished = (work: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    work.oncomplete = () => resolve();
    // What is wrong with one that ran out of room is only said here.
    work.onabort = work.onerror = () => reject(work.error ?? new Error('Nothing was kept.'));
  });

function hold(name: string, how: LockOptions): Promise<(() => void) | undefined> {
  return new Promise((resolve) => {
    const work = navigator.locks.request(name, how, (lock) =>
      lock ? new Promise<void>((free) => resolve(free)) : resolve(undefined),
    );
    // It was waited for long enough.
    work.catch(() => resolve(undefined));
  });
}

/** Comes to nothing but an error where the browser keeps nothing for this page. */
export async function openStore(): Promise<Store> {
  // Whichever version it is of. Others had files in it as well, in a store of that name, and one of them gave it a higher number.
  const asked = indexedDB.open(DATABASE);
  asked.onupgradeneeded = () => asked.result.createObjectStore(PROJECTS, { keyPath: 'id' });
  const database = await answer(asked);
  // Before any file is let go of, as those of packs and of the library lie among them.
  const [packs, clips] = await Promise.all([openPackStore(), openClipStore()]);
  const apart = async () => (await Promise.all([packs.all(), clips.all()])).flat();
  const files = await (await navigator.storage.getDirectory()).getDirectoryHandle(FILES, { create: true });
  const begin = (mode: IDBTransactionMode) => {
    const work = database.transaction(PROJECTS, mode);
    return { all: work.objectStore(PROJECTS), done: finished(work) };
  };
  const everything = () => answer<unknown[]>(begin('readonly').all.getAll());
  const away = async (keys: Iterable<string>) => {
    // One that is not there, or is being read, is no worse than before.
    for (const key of keys) await files.removeEntry(key).catch(() => {});
  };

  const beside = database.objectStoreNames.contains(FILES);
  /** All that another version had under a project: an empty list comes after any text. */
  const besideOf = (id: string) => IDBKeyRange.bound([id], [id, []]);
  const keep = async (file: Blob): Promise<KeptFile> => {
    const key = crypto.randomUUID();
    try {
      const into = await (await files.getFileHandle(key, { create: true })).createWritable();
      try {
        await into.write(file);
        await into.close();
      } catch (error) {
        await into.abort().catch(() => {});
        throw error;
      }
    } catch (error) {
      await away([key]);
      throw error;
    }
    return { key, type: file.type, size: file.size };
  };
  /** Has one that another version kept be as all others are, with its files where theirs are. All of it is moved, or nothing. */
  const settle = async (id: string) => {
    const read = readKept(await answer<unknown>(begin('readonly').all.get(id)));
    if (!beside || 'refused' in read) return;
    if (!isBeside(await answer<unknown>(begin('readonly').all.get(id)))) return;
    const its: Record<string, KeptFile> = {};
    let moved = false;
    try {
      for (const { id: media } of read.kept.project.media) {
        const file = await answer<unknown>(database.transaction(FILES).objectStore(FILES).get([id, media]));
        // One can be in there and yet have been cleared away.
        const whole = file instanceof Blob && (await file.slice(0, 1).arrayBuffer().then(() => true, () => false)); // prettier-ignore
        if (whole) its[media] = await keep(file);
      }
      const work = database.transaction([PROJECTS, FILES], 'readwrite');
      const [all, done] = [work.objectStore(PROJECTS), finished(work)];
      // Unless another tab was sooner, which may have gone on with it since.
      moved = isBeside(await answer<unknown>(all.get(id)));
      if (moved) {
        all.put({ ...read.kept, files: its });
        work.objectStore(FILES).delete(besideOf(id));
      }
      await done;
    } catch (error) {
      moved = false;
      throw error;
    } finally {
      if (!moved) await away(Object.values(its).map(({ key }) => key));
    }
  };

  // What was copied in and then never named, or not any more. Undoing may want it, so it waits until nobody is here.
  const alone = await hold(HERE, { ifAvailable: true });
  if (alone) {
    try {
      const named = new Set([...(await everything()), ...(await apart())].flatMap(keysOf));
      const there: string[] = [];
      for await (const key of (files as unknown as { keys(): AsyncIterable<string> }).keys()) there.push(key);
      await away(there.filter((key) => !named.has(key)));
    } finally {
      alone();
    }
  }
  await hold(HERE, { mode: 'shared' });
  let lasting = false;

  return {
    packs,
    clips,
    async list() {
      return (await everything()).map(listedOf).sort((a, b) => b.changed - a.changed);
    },
    async read(id) {
      await settle(id);
      return readKept(await answer<unknown>(begin('readonly').all.get(id)));
    },
    async write(kept) {
      const { all, done } = begin('readwrite');
      all.put(kept);
      // Said outright, as a page that is going has no time to be asked if there is more.
      all.transaction.commit();
      await done;
      // Or a browser that is short of room may let go of all of it by itself. It may say no, and then it may.
      if (!lasting) void navigator.storage.persist().catch(() => {});
      lasting = true;
    },
    async copy(id, by) {
      await settle(id);
      const { all, done } = begin('readwrite');
      const read = readKept(await answer<unknown>(all.get(id)));
      if ('kept' in read) all.put(by(read.kept));
      await done;
    },
    async remove(id) {
      const named = await apart();
      const { all, done } = begin('readwrite');
      const [own, others] = [new Set<string>(), new Set(named.flatMap(keysOf))];
      for (const one of await answer<unknown[]>(all.getAll()))
        for (const key of keysOf(one)) ((one as { id: unknown }).id === id ? own : others).add(key);
      all.delete(id);
      await done;
      if (beside) {
        const work = database.transaction(FILES, 'readwrite');
        work.objectStore(FILES).delete(besideOf(id));
        await finished(work);
      }
      await away([...own].filter((key) => !others.has(key)));
    },
    keep,
    async file({ key, type, size }, name) {
      try {
        const file = await (await files.getFileHandle(key)).getFile();
        return file.size === size ? new File([file], name, { type }) : undefined;
      } catch {
        return undefined;
      }
    },
    drop: (kept) => away(kept.map(({ key }) => key)),
    hold: (id) => hold(`cutup ${id}`, { signal: AbortSignal.timeout(PATIENCE) }),
    async room() {
      const { usage = 0, quota = 0 } = await navigator.storage.estimate();
      return { used: usage, left: Math.max(0, quota - usage) };
    },
  };
}
