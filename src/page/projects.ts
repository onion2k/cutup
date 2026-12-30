/**
 * The projects that are kept: the list of them, and going from one to another. To open one the page is loaded again, so that
 * nothing is left of the one before, whose files go by the same ids. Which one a tab has open is remembered by the tab.
 */
import type { Project } from '../core/project';
import { createKeeping, type Keeping } from './keeping';
import { fileNameOf, LONGEST_NAME, NotABundle, titleOf, type KeptFile, type Listed } from './kept';
import { button, group } from './rows';
import { clock } from './scale';
import type { Store } from './store';

/** What the tab remembers: the project it has open, and what is to be said once that is. */
const [OPEN, NOTE] = ['cutup', 'cutup note'] as const;
/** How long a file that was made is there to be downloaded, in milliseconds. */
const LINGERS = 60_000;

export const isBundle = ({ name }: File): boolean => /\.cutup$/i.test(name);

export function download(file: Blob, name: string): void {
  const link = document.createElement('a');
  const url = URL.createObjectURL(file);
  [link.href, link.download] = [url, name];
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), LINGERS);
}
/** Only fetched once a file is opened or made. */
const bundles = () => import('./bundle');

export interface Projects {
  /** Opens what the tab had open, or a new one, and shows the list where there is something to choose. */
  begin(): Promise<Keeping>;
  /** Opens a project that was exported. */
  bring(file: File): void;
}

const sizeOf = (bytes: number) => (bytes < 1e9 ? `${Math.ceil(bytes / 1e6)} MB` : `${(bytes / 1e9).toFixed(1)} GB`);

export function createProjects({
  store,
  project,
  fileOf,
  takeUp,
  blank,
  saving,
  trouble,
  say,
}: {
  readonly store: Store | undefined;
  readonly project: () => Project;
  readonly fileOf: (media: string) => Blob | undefined;
  /** Goes on with a project, its files, and what there is to say of it. */
  readonly takeUp: (project: Project, files: ReadonlyMap<string, File>, more: readonly string[]) => Promise<void>;
  /** Whether nothing has been done here yet. */
  readonly blank: () => boolean;
  /** Whether a video is being saved. */
  readonly saving: () => boolean;
  readonly trouble: (words: string) => void;
  readonly say: (words: string) => void;
}): Projects {
  const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const [dialog, list, said, room] = [
    find<HTMLDialogElement>('kept'),
    find('all'),
    find('kept-said'),
    find('kept-room'),
  ];
  const input = find<HTMLInputElement>('bundle');
  let keeping: Keeping;
  /** What cannot be kept is only gone on without once that was said. */
  let warned = false;
  let busy = false;

  /** Loads the page again with this one open. */
  const go = async (id: string, note = '') => {
    if (saving()) {
      said.textContent = 'A video is being saved. Wait for it, or cancel it first.';
      return;
    }
    if (!(await keeping.flush()) && !warned) {
      warned = true;
      said.textContent = 'What is open now could not all be kept, and would be lost. Export it, or press again to go on without it.'; // prettier-ignore
      return;
    }
    keeping.stop();
    sessionStorage.setItem(OPEN, id);
    if (note) sessionStorage.setItem(NOTE, note);
    location.reload();
  };
  /** One thing at a time, with what went wrong said. */
  const doing = (words: string, work: () => Promise<unknown>) => () => void does(words, work);
  const does = async (words: string, work: () => Promise<unknown>) => {
    if (busy) return;
    busy = true;
    said.textContent = words;
    try {
      await work();
      // Unless it had something of its own to say.
      if (said.textContent === words) said.textContent = '';
    } catch (error) {
      if (!(error instanceof NotABundle)) console.warn(error);
      said.textContent = error instanceof NotABundle ? error.message : 'That could not be done. There may be no room.';
    }
    busy = false;
  };

  const exported = async (id: string) => {
    let its: { name: string; project: Project };
    let files: (media: string) => Blob | undefined = fileOf;
    if (id === keeping.id) its = { name: keeping.name, project: project() };
    else {
      const read = await store!.read(id);
      if ('refused' in read) throw new Error(read.refused);
      its = read.kept;
      const all = await filesOf(read.kept);
      files = (media) => all.get(media);
    }
    const missing = its.project.media.filter((one) => !files(one.id)).map(({ name }) => name);
    const name = fileNameOf(titleOf(its.name, its.project), 'cutup');
    const { writeBundle } = await bundles();
    download(await writeBundle(its.name, its.project, files), name);
    said.textContent = `Exported as ${name}.${missing.length ? ` ${missing.join(', ')} is not in it, as it is not here.` : ''}`; // prettier-ignore
  };
  const filesOf = async ({ project, files }: { project: Project; files: Readonly<Record<string, KeptFile>> }) => {
    const all = new Map<string, File>();
    for (const { id, name } of project.media) {
      const file = files[id] && (await store!.file(files[id], name));
      if (file) all.set(id, file);
    }
    return all;
  };
  /** Whether another tab has it open, which is said. */
  const elsewhere = async ({ id, title }: Listed) => {
    if (id === keeping.id) return false;
    const free = await store!.hold(id);
    free?.();
    if (!free) said.textContent = `${title} is open in another tab.`;
    return !free;
  };

  const row = (one: Listed): HTMLElement => {
    const { id, title, changed, lasts, refused } = one;
    const [held, name, about] = [document.createElement('li'), document.createElement('span'), document.createElement('span')]; // prettier-ignore
    const own = id === keeping.id;
    [name.className, name.textContent, about.className] = ['name', title, 'soft'];
    const when = new Date(changed).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    const why = refused === 'newer' ? 'Made by a newer version of Cutup' : 'It cannot be read';
    about.textContent = [own ? 'Open now' : '', refused ? why : clock(lasts), when].filter(Boolean).join(', ');
    const press = (words: string, what: string, by: () => void) => {
      const made = button(words, by);
      made.setAttribute('aria-label', what);
      return made;
    };
    const usual = [
      ...(own || refused ? [] : [press('Open', `Open ${title}`, doing('Opening…', async () => (await elsewhere(one)) || go(id)))]), // prettier-ignore
      ...(refused
        ? []
        : [
            press(
              'Export',
              `Export ${title}`,
              doing('Making the file…', () => exported(id)),
            ),
          ]),
      ...(refused || !store ? [] : [press('Copy', `Copy ${title}`, doing('Copying…', async () => {
        if (own) await keeping.flush();
        await store.copy(id, (kept) => ({ ...kept, id: crypto.randomUUID(), name: `${title.slice(0, LONGEST_NAME - 5)} copy`, changed: Date.now() })); // prettier-ignore
        await show();
        say(`${title} was copied`);
      }))]), // prettier-ignore
      ...(store ? [press('Delete', `Delete ${title}`, () => {
        buttons.replaceChildren(sure, keep);
        keep.focus();
      })] : []), // prettier-ignore
    ];
    const sure = press('Delete for good', `Delete ${title} for good`, doing('Deleting…', async () => {
      if (await elsewhere(one)) return;
      if (own) {
        if (saving()) return go(id);
        keeping.stop();
      }
      await store!.remove(id);
      if (own) return go(crypto.randomUUID());
      await show();
      say(`${title} was deleted`);
      (list.querySelector('button') ?? find('new')).focus();
    })); // prettier-ignore
    const keep = press('Keep', `Keep ${title}`, () => {
      buttons.replaceChildren(...usual);
      usual.at(-1)!.focus();
    });
    const buttons = group(...usual);
    if (own) {
      const [label, words, box] = [document.createElement('label'), document.createElement('span'), document.createElement('input')]; // prettier-ignore
      words.textContent = 'Name';
      Object.assign(box, { type: 'text', maxLength: LONGEST_NAME, value: keeping.name, placeholder: title });
      box.addEventListener('input', () => {
        keeping.name = box.value;
        entitle();
      });
      label.append(words, box);
      held.append(label, about, buttons);
    } else held.append(name, about, buttons);
    return held;
  };
  const entitle = () => {
    document.title = keeping.name ? `${keeping.name} - Cutup` : 'Cutup';
  };
  const show = async () => {
    const all = store ? await store.list() : [];
    const mine = all.find(({ id }) => id === keeping.id);
    // It is there to be named and exported before it is kept, or where it cannot be.
    if (!mine && !blank())
      all.unshift({ id: keeping.id, title: keeping.title, changed: Date.now(), lasts: Math.max(0, ...project().layers.flatMap(({ items }) => items.map(({ at, lasts }) => at + lasts))) }); // prettier-ignore
    all.sort((a, b) => Number(b.id === keeping.id) - Number(a.id === keeping.id));
    list.replaceChildren(...all.map(row));
    const { used, left } = store ? await store.room() : { used: 0, left: 0 };
    room.textContent = store ? `They stay in this browser, on this device, and take ${sizeOf(used)}. There is room for ${sizeOf(left)} more.` : 'This browser keeps nothing for this page.'; // prettier-ignore
  };
  const open = async (words = '') => {
    said.textContent = words;
    warned = false;
    await keeping.flush();
    await show();
    if (!dialog.open) dialog.showModal();
  };

  /** Keeps one that came as a file, and goes on with it. */
  const bring = (file: File) =>
    does('Opening…', async () => {
      const { readBundle } = await bundles();
      const { name, project, files, problems } = await readBundle(file);
      const called = name || titleOf('', project);
      if (store) {
        const id = crypto.randomUUID();
        const kept: Record<string, KeptFile> = {};
        try {
          for (const [media, one] of files) kept[media] = await store.keep(one);
          await store.write({ id, name: called, changed: Date.now(), project, files: kept });
        } catch (error) {
          console.warn(error);
          await store.drop(Object.values(kept));
          if (!blank()) throw new NotABundle(`There is no room to keep ${called}.`);
          // There is nothing here that it would be taken for, and it is better seen than not.
          return unkept(project, files, called, problems);
        }
        await go(id, problems.join(' '));
        if (dialog.open) await show();
        return;
      }
      if (!blank()) throw new NotABundle('This browser keeps nothing, so a project can only be opened before anything is added.'); // prettier-ignore
      return unkept(project, files, called, problems);
    });
  const unkept = async (
    project: Project,
    files: ReadonlyMap<string, File>,
    name: string,
    problems: readonly string[],
  ) => {
    // prettier-ignore
    await takeUp(project, files, problems);
    keeping.name = name;
    for (const [id, file] of files) keeping.add(id, file);
    entitle();
    dialog.close();
  };

  find('projects').addEventListener('click', () => void open());
  find('kept-close').addEventListener('click', () => dialog.close());
  find('new').addEventListener('click', () => {
    if (blank()) dialog.close();
    else void does('', () => go(crypto.randomUUID()));
  });
  input.addEventListener('change', () => {
    const [file] = input.files ?? [];
    if (file) void bring(file);
    input.value = '';
  });

  const make = (from: Parameters<typeof createKeeping>[0]['from']) => {
    keeping = createKeeping({ store, from, project, trouble });
    sessionStorage.setItem(OPEN, keeping.id);
    entitle();
    return keeping;
  };
  return {
    async begin() {
      const had = sessionStorage.getItem(OPEN);
      const note = sessionStorage.getItem(NOTE);
      sessionStorage.removeItem(NOTE);
      const fresh = crypto.randomUUID();
      if (!store) return make({ id: fresh });
      let words = '';
      const free = had ? await store.hold(had) : undefined;
      if (had && !free) words = 'That project is open in another tab.';
      else if (had) {
        // Not before it is this tab's own, as the page before may only now have kept the last of it.
        const read = await store.read(had).catch((error: unknown) => {
          console.warn(error);
          return undefined;
        });
        if (!read) {
          // It stays as it was, and is there to be tried again.
          free?.();
          words = 'That project could not be opened. There may be no room.';
        } else if ('kept' in read) {
          const { kept, problems } = read;
          await takeUp(kept.project, await filesOf(kept), [...(note ? [note] : []), ...problems]);
          return make(kept);
        }
        // Nothing was ever done in it. But one that cannot be read is not to be written over by a new one.
        if (read && !(await store.list()).some(({ id }) => id === had)) return make({ id: had });
      }
      await store.hold(fresh);
      make({ id: fresh });
      if (words || (await store.list()).length) await open(words);
      return keeping;
    },
    bring(file) {
      void keeping.flush().then(async () => {
        await open();
        await bring(file);
      });
    },
  };
}
