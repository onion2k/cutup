/**
 * The journal as a file, so that it outlives the browser it is kept in. The file may have been changed elsewhere, or be older
 * or newer than what is here, so it is read and joined first, each time, and only then written.
 */
import { markOf, readJournal, writeJournal, type Journal } from '../core/journal';
import type { Handle, JournalStore } from './journalstore';

/** What came of writing it: it has all there is, or why it has not. */
export type Wrote = 'written' | 'not allowed' | 'gone' | 'not readable' | 'newer' | 'failed';

/** By which only one tab at a time reads the file and writes it. */
const LOCK = 'cutup journal file';

/** `ask` is whether the browser may ask for leave, which it only does as something is pressed. */
export async function writeCopy(
  store: JournalStore,
  handle: Handle,
  ask: boolean,
): Promise<{ readonly wrote: Wrote; readonly journal?: Journal }> {
  const work = async (): Promise<{ wrote: Wrote; journal?: Journal }> => {
    const how = { mode: 'readwrite' } as const;
    if (
      (await handle.queryPermission(how)) !== 'granted' &&
      !(ask && (await handle.requestPermission(how)) === 'granted')
    )
      // prettier-ignore
      return { wrote: 'not allowed' };
    const text = await (await handle.getFile()).text();
    const read = readJournal(text);
    if ('refused' in read) return { wrote: read.refused === 'newer' ? 'newer' : 'not readable' };
    // What could not be read of it would be gone once it was written.
    if (read.left) return { wrote: 'not readable' };
    const { journal } = await store.join(read.all);
    const next = writeJournal(journal);
    if (next !== text) {
      // It takes the place of the file only as it is closed, so one that is cut short changes nothing.
      const into = await handle.createWritable();
      try {
        await into.write(next);
        await into.close();
      } catch (error) {
        await into.abort().catch(() => {});
        throw error;
      }
    }
    await store.setCopy({ handle, made: Date.now(), mark: markOf(journal) });
    return { wrote: 'written', journal };
  };
  return await navigator.locks.request(LOCK, () =>
    work().catch((error: unknown): { wrote: Wrote } => {
      if (error instanceof DOMException && error.name === 'NotFoundError') return { wrote: 'gone' };
      // Not pressed lately enough for the browser to ask.
      if (error instanceof DOMException && error.name === 'SecurityError') return { wrote: 'not allowed' };
      console.warn(error);
      return { wrote: 'failed' };
    }),
  );
}
