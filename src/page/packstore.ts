/**
 * Where packs are kept, and the clips of the library, each in a database of their own, so that nothing of how projects are
 * kept had to change for them. Their files lie among those of the projects, and one file can belong to many of any of them.
 */
import type { KeptFile } from './kept';

export interface KeptPack {
  readonly id: string;
  /** As text, for it to be read as if anyone had written it. */
  readonly pack: string;
  /** By the id of the file in the pack. One that is not here could not be kept. */
  readonly files: Readonly<Record<string, KeptFile>>;
}
export interface KeptClip {
  readonly id: string;
  /** A `Clip` as it was written, which is read as if anyone had. */
  readonly clip: unknown;
  readonly files: { readonly file: KeptFile };
}
export interface Shelf<T> {
  /** As they lie there, whatever they are. */
  all(): Promise<unknown[]>;
  write(kept: T): Promise<void>;
  /** Its files go once nothing names them, as the first tab opens, or undoing could not bring them back. */
  remove(id: string): Promise<void>;
}
export type PackStore = Shelf<KeptPack>;
export type ClipStore = Shelf<KeptClip>;

const answer = <T>(asked: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    asked.onsuccess = () => resolve(asked.result);
    asked.onerror = () => reject(asked.error ?? new Error('Nothing was kept.'));
  });

async function openShelf<T>(called: string, holds: string): Promise<Shelf<T>> {
  const asked = indexedDB.open(called, 1);
  asked.onupgradeneeded = () => asked.result.createObjectStore(holds, { keyPath: 'id' });
  const database = await answer(asked);
  const write = async (by: (all: IDBObjectStore) => void) => {
    const work = database.transaction(holds, 'readwrite');
    by(work.objectStore(holds));
    await new Promise<void>((resolve, reject) => {
      work.oncomplete = () => resolve();
      work.onabort = work.onerror = () => reject(work.error ?? new Error('Nothing was kept.'));
    });
  };
  return {
    all: () => answer<unknown[]>(database.transaction(holds, 'readonly').objectStore(holds).getAll()),
    write: (kept) => write((all) => all.put(kept)),
    remove: (id) => write((all) => all.delete(id)),
  };
}
export const openPackStore = (): Promise<PackStore> => openShelf('cutup packs', 'packs');
export const openClipStore = (): Promise<ClipStore> => openShelf('cutup clips', 'clips');
