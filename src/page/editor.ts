/**
 * The project as it is worked on: what it is now, what is chosen in it, and the way back. All that changes it goes through
 * here, and whoever shows any of it is told.
 */
import type { Project } from '../core/project';
import { did, historyOf, redone, settled, undone, type History } from '../core/history';
import { idsOf, same, stillThere, type Chosen } from './choosing';

/** One change after another that is one step back, each made from how it was at first, as a drag is. */
export interface Drag {
  to(change: (project: Project) => Project): void;
  end(): void;
  /** Puts it back as it was. */
  cancel(): void;
}
/** What is being done as files come in, one after another. */
export const OPEN = 'open';

export interface Editor {
  readonly project: Project;
  readonly chosen: Chosen | undefined;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** Stays the same until something is done, undone or done again, for whoever offers to undo one thing and no other. */
  readonly step: unknown;
  /** Whether more of the same is still to come, so that what takes long can wait for the last of it. */
  readonly busy: boolean;
  /** Whether something is being dragged, which any other change would put back. */
  readonly drags: boolean;
  /**
   * Makes a change, and says if there was any. With `doing`, all that follow by the same word are one step with it, up to
   * `settle`. `choose` says what is chosen after it. `alone` has nothing go along with it, for a project that is to be just
   * as it is given.
   */
  edit(change: (project: Project) => Project, more?: { doing?: string; alone?: boolean; choose?: (next: Project) => Chosen | undefined }): boolean; // prettier-ignore
  /**
   * Ends a step of several changes, so that the next begins another. Files are one step until all of a lot are in, which alone
   * is said by `OPEN`: somebody may leave a box, or have stopped typing, while the next of them is still being read.
   */
  settle(of?: typeof OPEN): void;
  /** Puts in what was found out of the project as it is, which nobody did, so that it is no step. Not while anything is dragged. */
  amend(change: (project: Project) => Project): void;
  /** An id that nothing else will be given, for what is to be known by it before it is in the project. */
  reserve(): string;
  drag(): Drag;
  undo(): void;
  redo(): void;
  choose(chosen: Chosen | undefined): void;
  /** Goes on with another project altogether, with no way back to this one. */
  load(project: Project): void;
}

/** `follow` is what goes along with every change, from the project before it to that after, such as music with its picture. */
export function createEditor(
  first: Project,
  changed: () => void,
  follow: (from: Project, next: Project) => Project = (_, next) => next,
): Editor {
  let history: History = historyOf(first);
  let chosen: Chosen | undefined;
  let dragging: { history: History } | undefined;
  /** The most ids that were ever given out. One that was undone is not given to another, which would be taken for it. */
  let made = first.made;

  const now = () => (history.now.made < made ? { ...history.now, made } : history.now);
  const set = (next: History) => {
    history = next;
    made = Math.max(made, next.now.made);
    chosen = stillThere(next.now, chosen);
    changed();
  };
  /** Ends a drag that somebody undoes in the middle of, and says if there was one. */
  const cancel = () => {
    if (!dragging) return false;
    const { history: was } = dragging;
    dragging = undefined;
    set(was);
    return true;
  };

  return {
    get project() {
      return history.now;
    },
    get chosen() {
      return chosen;
    },
    get canUndo() {
      return history.past.length > 0;
    },
    get canRedo() {
      return history.future.length > 0;
    },
    get step() {
      return history.past;
    },
    get busy() {
      return dragging !== undefined || history.doing !== undefined;
    },
    get drags() {
      return dragging !== undefined;
    },
    edit(change, { doing, choose, alone } = {}) {
      cancel();
      const from = now();
      const made = change(from);
      if (made === from) return false;
      const next = alone ? made : follow(from, made);
      if (choose) chosen = choose(next);
      set(did(history, next, doing));
      return true;
    },
    amend(change) {
      if (dragging) return;
      const next = change(history.now);
      if (next !== history.now) set({ ...history, now: next });
    },
    reserve: () => `n${++made}`,
    settle(of) {
      if (history.doing === undefined || (history.doing === OPEN) !== (of === OPEN)) return;
      history = settled(history);
      changed();
    },
    drag() {
      cancel();
      const mine = { history: settled(history) };
      const from = now();
      dragging = mine;
      const over = () => dragging !== mine;
      return {
        to(change) {
          if (over()) return;
          const next = change(from);
          const was = next === from ? mine.history : did(mine.history, follow(from, next));
          if (was.now !== history.now) set(was);
        },
        end() {
          if (over()) return;
          dragging = undefined;
          changed();
        },
        cancel() {
          if (!over()) cancel();
        },
      };
    },
    undo() {
      if (!cancel() && history.past.length) set(undone(history));
    },
    redo() {
      if (!cancel() && history.future.length) set(redone(history));
    },
    choose(next) {
      if (same(next, chosen) && idsOf(next).join() === idsOf(chosen).join()) return;
      chosen = stillThere(history.now, next);
      changed();
    },
    load(project) {
      dragging = undefined;
      chosen = undefined;
      set(historyOf(project));
    },
  };
}
