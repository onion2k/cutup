/**
 * Keeps the project that is open, by itself, as it is changed: the project at once, and its files beside that, as those can take
 * long. Nothing of it is ever thrown away while it is open, as undoing could bring any of it back.
 */
import { lengthOf, type Project } from '../core/project';
import type { Kept, Store } from './store';

/** How long after the first change that is not kept yet it is, in milliseconds. */
const SOON = 400;
/** How long another tab is given to let go of a project, which a page that was just loaded again still has. */
const PATIENCE = 1500;

export interface Keeper {
  /** Told of every change. */
  changed(): void;
  /** Keeps what is not kept yet, and waits for it, but not for the files. */
  now(): Promise<void>;
  /** Tries once more what there was no room for. */
  again(): void;
  /** Goes on with a project that is kept already, or says that another tab has it. */
  take(kept: Kept, project: Project, files: Iterable<string>): void;
  /** It is no longer to be kept. */
  leave(): void;
  readonly id: string | undefined;
  /** Whether something would be lost if the page were closed now. */
  readonly behind: boolean;
  /** The name of a file that is on its way, or nothing. */
  readonly copying: string;
  /** How it stands, in words. */
  readonly words: string;
}

/** Where a project is opened: a new one, or none, where the list is shown if there is any. */
export const addressOf = (id: string): string => location.pathname + (id && (id === 'new' ? '?new' : `?project=${id}`));

const lockOf = (id: string) => `cutup ${id}`;
/** Has a project for this tab alone, for as long as the page is there. */
export const claim = (id: string): Promise<boolean> =>
  new Promise((resolve) => {
    const held = () => {
      resolve(true);
      return new Promise(() => {});
    };
    navigator.locks.request(lockOf(id), { signal: AbortSignal.timeout(PATIENCE) }, held).catch(() => resolve(false));
  });
/** Has a project for as long as this takes, so that no other tab takes its files for some that nobody has. */
export const holding = <T>(id: string, work: () => Promise<T>): Promise<T> => navigator.locks.request(lockOf(id), work) as Promise<T>; // prettier-ignore
/** Says of a project whether some tab has it open. */
export async function open(): Promise<(id: string) => boolean> {
  const { held = [] } = await navigator.locks.query();
  return (id) => held.some(({ name }) => name === lockOf(id));
}

export function createKeeper({
  store,
  project,
  fileOf,
  picture,
  shown,
}: {
  readonly store: Store | undefined;
  readonly project: () => Project;
  readonly fileOf: (media: string) => File | undefined;
  /** A small picture of the project, if there is one yet. */
  readonly picture: () => ImageBitmap | undefined;
  /** Told when there is something else to say of it. */
  readonly shown: () => void;
}): Keeper {
  let id: string | undefined;
  /** What was last kept, or is as good as that. */
  let last: Project = project();
  let timer = 0;
  let left = false;
  /** Whether the project, and which file, there was no room for. */
  let [full, copying] = [false, ''];
  const there = new Set<string>();
  const refused = new Set<string>();
  let small: { readonly from?: ImageBitmap; blob?: Blob; done?: Promise<void> } | undefined;
  /** When it was last changed. Opening it, or another picture of it, is no change. */
  let stamp = 0;

  const missing = () => project().media.filter((one) => !there.has(one.id) && !refused.has(one.id) && fileOf(one.id));

  /** Has a picture made of it if there is another, and has it kept with that. */
  const pictured = () => {
    const from = picture();
    if (!from || from === small?.from) return;
    const mine: typeof small = { from };
    small = mine;
    const canvas = new OffscreenCanvas(from.width, from.height);
    canvas.getContext('2d')!.drawImage(from, 0, 0);
    mine.done = canvas.convertToBlob({ type: 'image/jpeg', quality: 0.8 }).then((blob) => {
      mine.blob = blob;
      return small === mine && id && !left ? put() : undefined;
    });
  };
  const put = async () => {
    clearTimeout(timer);
    timer = 0;
    if (!store || left) return;
    const now = project();
    if (now !== last || !stamp) stamp = Date.now();
    const kept: Kept = { id: (id ??= begin()), name: now.name, length: lengthOf(now), changed: stamp, project: now, ...(small?.blob ? { picture: small.blob } : {}) }; // prettier-ignore
    const before = last;
    last = now;
    try {
      await store.put(kept);
      full = false;
    } catch (error) {
      console.warn(error);
      full = true;
      if (last === now) last = before;
    }
    shown();
  };
  /** The first time there is anything to keep. */
  const begin = () => {
    const mine = crypto.randomUUID().slice(0, 8);
    void claim(mine);
    // So that loading the page again opens it again.
    history.replaceState(null, '', addressOf(mine));
    // Asked for once there is something to lose. A browser that says no may clear it all when it runs out of room.
    void navigator.storage.persist?.().catch(() => {});
    return mine;
  };
  const copy = async () => {
    if (copying || !store || left) return;
    for (let [next] = missing(); next && !left; [next] = missing()) {
      copying = next.name;
      shown();
      try {
        await store.putFile((id ??= begin()), next.id, fileOf(next.id)!);
        there.add(next.id);
      } catch (error) {
        console.warn(error);
        refused.add(next.id);
      }
    }
    copying = '';
    shown();
  };

  // The last that is heard of a page on a phone, and of one that is closed.
  const goes = () => {
    if (timer) void put();
  };
  document.addEventListener('visibilitychange', goes);
  window.addEventListener('pagehide', goes);

  return {
    changed() {
      pictured();
      if (project() !== last && !left) timer ||= window.setTimeout(() => void put(), SOON);
      if (missing().length) void copy();
    },
    async now() {
      if (project() !== last) await put();
      await small?.done;
    },
    again() {
      refused.clear();
      if (project() !== last) void put();
      void copy();
    },
    take(its, project, files) {
      ({ id, changed: stamp } = its);
      last = project;
      for (const one of files) there.add(one);
    },
    leave() {
      left = true;
      clearTimeout(timer);
    },
    get id() {
      return id;
    },
    get behind() {
      if (left || project() === last) return !left && (copying !== '' || refused.size > 0);
      return !store || full || copying !== '' || refused.size > 0;
    },
    get copying() {
      return copying;
    },
    get words() {
      if (!store) return 'This browser keeps nothing, so export the project before you close the page.';
      const names = project().media.filter((one) => refused.has(one.id)).map((one) => one.name); // prettier-ignore
      if (names.length) return `There is no room in this browser to keep ${names.join(', ')}. Export the project to have all of it.`; // prettier-ignore
      if (full) return 'There is no room in this browser to keep the project. Export it to have it.';
      if (copying) return `Keeping ${copying}…`;
      return id ? 'Kept in this browser as you go.' : '';
    },
  };
}
