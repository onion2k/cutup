/**
 * Where packs are kept, in a database of their own, so that nothing of how projects are kept had to change for them. Their
 * files lie among those of the projects, and one file can belong to many of either.
 */
import type { KeptFile } from './kept';

export interface KeptPack {
  readonly id: string;
  /** As text, for it to be read as if anyone had written it. */
  readonly pack: string;
  /** By the id of the file in the pack. One that is not here could not be kept. */
  readonly files: Readonly<Record<string, KeptFile>>;
}
export interface PackStore {
  /** As they lie there, whatever they are. */
  all(): Promise<unknown[]>;
  write(kept: KeptPack): Promise<void>;
  /** Its files go once nothing names them, as the first tab opens, or undoing could not bring them back. */
  remove(id: string): Promise<void>;
}

const PACKS = 'packs';
const answer = <T>(asked: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    asked.onsuccess = () => resolve(asked.result);
    asked.onerror = () => reject(asked.error ?? new Error('Nothing was kept.'));
  });

export async function openPackStore(): Promise<PackStore> {
  const asked = indexedDB.open('cutup packs', 1);
  asked.onupgradeneeded = () => asked.result.createObjectStore(PACKS, { keyPath: 'id' });
  const database = await answer(asked);
  const write = async (by: (all: IDBObjectStore) => void) => {
    const work = database.transaction(PACKS, 'readwrite');
    by(work.objectStore(PACKS));
    await new Promise<void>((resolve, reject) => {
      work.oncomplete = () => resolve();
      work.onabort = work.onerror = () => reject(work.error ?? new Error('Nothing was kept.'));
    });
  };
  return {
    all: () => answer<unknown[]>(database.transaction(PACKS, 'readonly').objectStore(PACKS).getAll()),
    write: (kept) => write((all) => all.put(kept)),
    remove: (id) => write((all) => all.delete(id)),
  };
}
