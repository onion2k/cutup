/**
 * Where the journal is kept in the browser, in a database of its own. Whatever is written is joined to what lies there, in
 * one go, as another tab may have written meanwhile. Nothing in it names a file of a video, so none is held on to by it.
 */
import { join, JOURNAL_VERSION, readEntries, type Journal } from '../core/journal';

/** A file on the device that a browser lets be written again. Not all of this is known to TypeScript yet. */
export interface Handle extends FileSystemFileHandle {
  queryPermission(how: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission(how: { mode: 'readwrite' }): Promise<PermissionState>;
}
/** The last copy of it that was made, by which it is known what is in no copy yet. */
export interface Copy {
  /** The file that it is written to, or none where one is downloaded each time. */
  readonly handle?: Handle;
  /** When it was made, by the clock on the wall. */
  readonly made: number;
  /** Of what is in it, by `markOf`. */
  readonly mark: string;
}
export interface JournalStore {
  /** Puts it where it is safe at once, until it is joined by `joinHeld`. The page may be gone before a database gets to it. */
  hold(more: Journal[number]): void;
  /** `join`, of all that is held. It stays held where that cannot be. */
  joinHeld(): ReturnType<JournalStore['join']>;
  /** What there is once this is in it too, and how much lies there that cannot be read. */
  join(more: Journal): Promise<{ readonly journal: Journal; readonly left: number }>;
  copy(): Promise<Copy | undefined>;
  setCopy(copy: Copy): Promise<void>;
}

/** What is held has a key to each change, so that two tabs do not write over each other's. */
const HELD = 'cutup journal, ';
const [VIDEOS, COPY] = ['videos', 'copy'] as const;
const answer = <T>(asked: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    asked.onsuccess = () => resolve(asked.result);
    asked.onerror = () => reject(asked.error ?? new Error('Nothing was kept.'));
  });
const finished = (work: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    work.oncomplete = () => resolve();
    work.onabort = work.onerror = () => reject(work.error ?? new Error('Nothing was kept.'));
  });

const held = (): [key: string, text: string][] => {
  try {
    return Object.entries(localStorage).filter((one): one is [string, string] => one[0].startsWith(HELD));
  } catch {
    // A browser that lets nothing be kept.
    return [];
  }
};
const read = (text: string): Journal[number] | undefined => {
  try {
    const its = JSON.parse(text) as { version?: unknown; video?: unknown } | null;
    return its?.version === JOURNAL_VERSION ? readEntries([its.video]).all[0] : undefined;
  } catch {
    return undefined;
  }
};

export async function openJournalStore(): Promise<JournalStore> {
  const asked = indexedDB.open('cutup journal', 1);
  asked.onupgradeneeded = () => {
    asked.result.createObjectStore(VIDEOS, { keyPath: 'id' });
    asked.result.createObjectStore(COPY);
  };
  const database = await answer(asked);
  /** What could not even be held. */
  let loose: Journal = [];
  const store: JournalStore = {
    async join(more) {
      const work = database.transaction(VIDEOS, more.length ? 'readwrite' : 'readonly');
      const [all, done] = [work.objectStore(VIDEOS), finished(work)];
      const there = (await answer<unknown[]>(all.getAll())) as { id: string; version?: unknown; video?: unknown }[];
      // Those of a newer version stay as they are, and nothing is written over them.
      const newer = new Set(there.filter(({ version }) => version !== JOURNAL_VERSION).map(({ id }) => id));
      const { all: had, left } = readEntries(there.filter(({ id }) => !newer.has(id)).map(({ video }) => video));
      const journal = join(had, more.filter(({ id }) => !newer.has(id))); // prettier-ignore
      const before = new Map(had.map((one) => [one.id, JSON.stringify(one)]));
      if (more.length)
        for (const video of journal)
          if (before.get(video.id) !== JSON.stringify(video))
            all.put({ id: video.id, version: JOURNAL_VERSION, video });
      await done;
      return { journal, left: left + newer.size };
    },
    async copy() {
      return (await answer<unknown>(database.transaction(COPY).objectStore(COPY).get('last'))) as Copy | undefined;
    },
    async setCopy(copy) {
      const work = database.transaction(COPY, 'readwrite');
      work.objectStore(COPY).put(copy, 'last');
      await finished(work);
    },
    hold(video) {
      try {
        localStorage.setItem(`${HELD}${crypto.randomUUID()}`, JSON.stringify({ version: JOURNAL_VERSION, video }));
      } catch {
        // It is still in the page, and is said to be lost only if the database has no room for it either.
        loose = [...loose, video];
      }
    },
    async joinHeld() {
      const [videos, keys] = [[...loose], [] as string[]];
      for (const [key, text] of held()) {
        const video = read(text);
        // One that is damaged, or of a newer version, is left where it is.
        if (!video) continue;
        videos.push(video);
        keys.push(key);
      }
      const joined = await store.join(videos.reduce<Journal>((all, one) => join(all, [one]), []));
      for (const key of keys) localStorage.removeItem(key);
      loose = loose.filter((one) => !videos.includes(one));
      return joined;
    },
  };
  return store;
}
