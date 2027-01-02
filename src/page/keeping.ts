/**
 * Keeps the project that is open as it is worked on, so that closing the page loses no more than its last moment. Files are
 * copied in one after another as they come, and a project names only those that have been.
 */
import type { Project } from '../core/project';
import { filesOf, isBlank, nameOf, titleOf, type Before, type Kept, type KeptFile, type KeptPicture } from './kept';
import type { Store } from './store';

/** How long after a change it is kept, with all that came since, in milliseconds. */
const SOON = 400;

export interface Keeping {
  readonly id: string;
  /** As its owner calls it, or nothing. */
  name: string;
  readonly title: string;
  /** Whether it is new, and not one that was kept. */
  readonly fresh: boolean;
  /** The project may have changed. */
  changed(): void;
  /** Copies in a file that is known to the project by this id, or names the copy that there is of it already. */
  add(media: string, file: File, had?: KeptFile): void;
  /** Where the copy of a file is, once it is copied, or nothing where there is none. */
  copyOf(media: string): Promise<KeptFile | undefined>;
  /** The file of the project whose copy this is, if any. */
  mediaBy(key: string): string | undefined;
  /** What the picture that is kept with it is of. */
  readonly pictured: string | undefined;
  /** Keeps another picture with it, or none. That is no change to the project. */
  picture(made?: { readonly file: Blob; readonly of: string }): Promise<void>;
  /** The project as it is now, for it to be put back to. */
  asItIs(): Before;
  /** How it was before a pack was put on it from the list, for as long as nothing else was changed. */
  readonly before: Before | undefined;
  /** The project as it is now came of a pack that was put on, and can be put back to this. */
  putOn(before: Before): void;
  /** The project as it is now is how it was then, and so it is no newer than that. */
  putBack(changed: number): void;
  /** Keeps what there is at once, and says whether all of it is. */
  flush(): Promise<boolean>;
  /** Keeps nothing from now on, as it was taken away or is to be gone on without. */
  stop(): void;
  /** Whether all of it is kept, is about to be, or cannot be. `none` is of one that nothing was done in. */
  readonly state: 'none' | 'saving' | 'saved' | 'lost';
  /** When what is kept was last changed, or 0. */
  readonly when: number;
  /** Whether something would be lost if the page were closed now, but for what a moment makes good. */
  readonly risky: boolean;
}

/** `store` is what there is to keep it in, if anything. `trouble` is told what is wrong, or of nothing once all is well. */
export function createKeeping({
  store,
  from,
  project,
  trouble,
  wrote = () => {},
  told = () => {},
}: {
  readonly store: Store | undefined;
  readonly from: Kept | { readonly id: string };
  readonly project: () => Project;
  readonly trouble: (words: string) => void;
  /** Told each time that it was kept. */
  readonly wrote?: () => void;
  /** Told each time that `state` may be another. */
  readonly told?: () => void;
}): Keeping {
  const { id } = from;
  let name = 'name' in from ? from.name : '';
  const files = new Map<string, KeptFile>('files' in from ? Object.entries(from.files) : []);
  /** How many were copied in, as one can take the place of one that is gone. */
  let came = 0;
  /** How many copies that were there already it came to name, which makes it no newer. */
  let named = 0;
  let namedThen = 0;
  /** What is kept, or was open to begin with. */
  let picture: KeptPicture | undefined = 'picture' in from ? from.picture : undefined;
  let was = { project: 'project' in from ? from.project : undefined, name, came, picture };
  let when = 'changed' in from ? from.changed : 0;
  let there = 'project' in from;
  /**
   * What is known of the project as it was at one moment, and of no other. It is only forgotten once another is kept, so that
   * a drag that was called off, or a change undone at once, leaves it as it is in what is kept.
   */
  let known: { readonly of: Project; readonly before?: Before; readonly changed?: number } | undefined =
    'project' in from ? { of: from.project, ...(from.before ? { before: from.before } : {}) } : undefined;
  const knownOf = (one: Project) => (known?.of === one ? known : undefined);
  let failed = false;
  let stopped = false;
  let copying = 0;
  /** Names of files that there was no room for. */
  const without = new Map<string, string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let before: Promise<unknown> = Promise.resolve();

  const tell = () => {
    const lost = project().media.filter((one) => without.has(one.id)).map((one) => one.name); // prettier-ignore
    const some = there || begun();
    if (!store && some) trouble('This browser keeps nothing for this page, so the project is gone once it is closed.');
    else if (failed) trouble('The project could not be kept. It is gone once the page is closed.');
    else if (lost.length)
      trouble(`${lost.join(', ')} could not be kept, and will be missing once the page is closed. There may be no room.`); // prettier-ignore
    else trouble('');
    told();
  };
  /** Whether there is anything in it that somebody put there. */
  const begun = () => !isBlank(project());
  const alike = () => was.project === project() && was.name === name && was.came === came;
  const same = () => alike() && was.picture === picture && namedThen === named;
  const write = async () => {
    if (!store || stopped || same()) return;
    const now = project();
    // One with nothing in it is not worth a place in the list, unless it was there.
    if (!there && !begun() && !name) return;
    const next = { project: now, name, came, picture };
    const names = named;
    const { before, changed: then } = knownOf(now) ?? {};
    // A name that is given to it later is a change like any other.
    const changed = alike() ? when : was.project !== now && then !== undefined ? then : Date.now();
    const its = filesOf(now, files);
    try {
      await store.write({ id, name, changed, project: now, files: its, ...(picture ? { picture } : {}), ...(before ? { before } : {}) }); // prettier-ignore
      [was, when, namedThen] = [next, changed, names];
      if (known?.of !== now && known?.of !== project()) known = undefined;
      failed = false;
      there = true;
      wrote();
    } catch (error) {
      console.warn(error);
      failed = true;
    }
    tell();
  };
  const writing = () => {
    clearTimeout(timer);
    timer = undefined;
    const work = before.then(write);
    before = work;
    return work;
  };
  const changed = () => {
    // Not put off by what comes after, or a long drag would never be kept.
    if (!same()) timer ||= setTimeout(() => void writing(), SOON);
    tell();
  };

  let copied: Promise<unknown> = Promise.resolve();
  return {
    id,
    fresh: !there,
    get name() {
      return name;
    },
    set name(next) {
      name = nameOf(next);
      changed();
    },
    get title() {
      return titleOf(name, project());
    },
    changed,
    add(media, file, had) {
      if (!store) return;
      if (had) {
        files.set(media, had);
        named++;
        changed();
        return;
      }
      copying++;
      copied = copied.then(async () => {
        try {
          files.set(media, await store.keep(file));
          came++;
        } catch (error) {
          console.warn(error);
          without.set(media, file.name);
        }
        copying--;
        changed();
      });
    },
    async copyOf(media) {
      await copied;
      return files.get(media);
    },
    mediaBy: (key) => project().media.find(({ id }) => files.get(id)?.key === key)?.id,
    get pictured() {
      return picture?.of;
    },
    async picture(made) {
      // The one before may be that of a copy as well. It goes with all others that nobody names.
      picture = made && store ? { ...(await store.keep(made.file)), of: made.of } : undefined;
      changed();
    },
    asItIs: () => ({ project: project(), files: filesOf(project(), files), changed: alike() ? when : Date.now() }),
    get before() {
      return knownOf(project())?.before;
    },
    putOn(before) {
      known = { of: project(), before };
      changed();
    },
    putBack(then) {
      known = { of: project(), changed: then };
      changed();
    },
    async flush() {
      // At once, as there may be no time for more.
      await writing();
      if (copying) {
        await copied;
        await writing();
      }
      return !this.risky;
    },
    stop() {
      stopped = true;
    },
    get state() {
      if (!there && !begun() && !name) return 'none';
      if (!store || failed || project().media.some((one) => without.has(one.id))) return 'lost';
      return copying || !alike() ? 'saving' : 'saved';
    },
    get when() {
      return when;
    },
    get risky() {
      const { media } = project();
      const lost = media.some((one) => without.has(one.id));
      return !stopped && (copying > 0 || failed || lost || (!store && begun()));
    },
  };
}
