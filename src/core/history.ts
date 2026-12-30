/**
 * Undo and redo. A project is never changed, only followed by another, so what came before is kept as it was and coming
 * back to it is exact. A pack that is worked on has a history of its own.
 */
import type { Project } from './project';

/** How many steps back there are. */
export const STEPS = 200;

export interface History<T = Project> {
  readonly now: T;
  /** The nearest last. */
  readonly past: readonly T[];
  /** The nearest first. */
  readonly future: readonly T[];
  /** What is being done, where the next of the same is part of the same step. */
  readonly doing?: string;
}

export const historyOf = <T>(now: T): History<T> => ({ now, past: [], future: [] });

/**
 * Goes on to another project. With `doing`, a drag or a slider say, each that follows with the same word takes the place
 * of the last, so that one undo takes back the whole of it. Undoing ends it, and so does `settled`.
 */
export function did<T>(history: History<T>, now: T, doing?: string): History<T> {
  const same = doing !== undefined && doing === history.doing;
  if (now === history.now) return history;
  // Put back where it was before it is let go of, there is nothing to undo.
  if (same && now === history.past.at(-1)) return { now, past: history.past.slice(0, -1), future: [] };
  const past = same ? history.past : [...history.past, history.now].slice(-STEPS);
  return { now, past, future: [], ...(doing === undefined ? {} : { doing }) };
}
export const settled = <T>({ now, past, future }: History<T>): History<T> => ({ now, past, future });

export function undone<T>({ now, past, future }: History<T>): History<T> {
  const before = past.at(-1);
  return past.length ? { now: before!, past: past.slice(0, -1), future: [now, ...future] } : { now, past, future };
}
export function redone<T>({ now, past, future }: History<T>): History<T> {
  const [next, ...rest] = future;
  return future.length ? { now: next!, past: [...past, now], future: rest } : { now, past, future };
}
