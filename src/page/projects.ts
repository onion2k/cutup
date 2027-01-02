/**
 * The projects that are kept: the list of them, and going from one to another. To open one the page is loaded again, so that
 * nothing is left of the one before, whose files go by the same ids. Which one that is stands in the address once it is kept,
 * and is remembered by the tab.
 */
import type { Keeps } from '../core/again';
import { askAnew, begunFrom, waits } from './anew';
import type { Project } from '../core/project';
import { addressed, addressOf } from './address';
import type { Journal, Written } from './journal';
import { createKeeping, type Keeping } from './keeping';
import { fileNameOf, LONGEST_NAME, NotABundle, titleOf, wornBy, type KeptFile, type Listed } from './kept';
import { button, group } from './rows';
import { setTour } from './starting';
import { timeOf } from './times';
import type { Store } from './store';
import { faceOf, wearing } from './wearing';

/** What the tab remembers: the project it has open, and what is to be said once that is. */
const [OPEN, NOTE] = ['cutup', 'cutup note'] as const;
/** By which the tab knows the tour as it loads the page for it, and never again. */
const TOUR = 'cutup tour';
/** What is said as that is open. */
const TOURED =
  'This is a project like any other. Play it, and then look in the script: each shot has something to try.';
/** How long a file that was made is there to be downloaded, in milliseconds. */
const LINGERS = 60_000;
const GONE = 'That project is not in this browser. It was deleted, or it is in another one.';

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
  /** Whether there are any but the one that is open. */
  readonly others: boolean;
  /** Opens a project that was exported. */
  bring(file: File): void;
  /** Opens the tour that comes with Cutup, each time as it came, as a project of its own. */
  tour(): void;
  /** Whether that was opened just now. */
  readonly touring: boolean;
  /** Loads the page again with a new one, or says why it does not. */
  fresh(): Promise<string>;
  /** Loads the page again with a new one that is begun as what is open was, or says why it does not. */
  again(keeps: Keeps): Promise<string>;
  /** Has the one that is open be downloaded as a file, and says what that is called. */
  export(): Promise<string>;
  /** Has the one that is open be put in the journal, as it was saved and may be posted. */
  posted(words?: Written): void;
  /** Says what the one that is open is called, which can go by what is in it. */
  show(): void;
}

const sizeOf = (bytes: number) => (bytes < 1e9 ? `${Math.ceil(bytes / 1e6)} MB` : `${(bytes / 1e9).toFixed(1)} GB`);

export function createProjects({
  store,
  project,
  fileOf,
  takeUp,
  pictured,
  blank,
  saving,
  trouble,
  told,
  write,
  say,
}: {
  readonly store: Store | undefined;
  readonly project: () => Project;
  readonly fileOf: (media: string) => Blob | undefined;
  /** Goes on with a project, its files, and what there is to say of it. */
  readonly takeUp: (project: Project, files: ReadonlyMap<string, File>, more: readonly string[]) => Promise<void>;
  /** Has the picture of what is open made, if there is to be another, and waits for it. */
  readonly pictured: () => Promise<void>;
  /** Whether nothing has been done here yet. */
  readonly blank: () => boolean;
  /** Whether a video is being saved. */
  readonly saving: () => boolean;
  readonly trouble: (words: string) => void;
  /** Told each time that what is open was kept, or may have to be. */
  readonly told: (keeping: Keeping) => void;
  /** Opens the words to post with the one that is open. */
  readonly write: () => void;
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
  const called = find<HTMLInputElement>('called');
  let keeping: Keeping;
  /** What cannot be kept is only gone on without once that was said. */
  let warned = false;
  let busy = false;

  /** Whose address stands there. */
  let standing = addressed();
  const stand = (id: string | undefined) => {
    standing = id;
    history.replaceState(null, '', addressOf(id));
  };
  /** Loads the page again with this one open, and says whether it does. One that is new has no address yet. */
  const go = async (id: string, { note = '', fresh = false } = {}): Promise<boolean> => {
    if (saving()) {
      said.textContent = 'A video is being exported. Wait for it, or cancel it first.';
      return false;
    }
    if (!(await keeping.flush()) && !warned) {
      warned = true;
      said.textContent = 'What is open now could not all be kept, and would be lost. Back it up, or press again to go on without it.'; // prettier-ignore
      return false;
    }
    keeping.stop();
    sessionStorage.setItem(OPEN, id);
    if (note) sessionStorage.setItem(NOTE, note);
    // It is there already where it was what asked for this.
    if (fresh || addressed() !== id) history.pushState(null, '', addressOf(fresh ? undefined : id));
    location.reload();
    return true;
  };
  const goNew = () => go(crypto.randomUUID(), { fresh: true });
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
    said.textContent = `Backed up as ${name}.${missing.length ? ` ${missing.join(', ')} is not in it, as it is not here.` : ''}`; // prettier-ignore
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

  const startFrom = async (from: string, keeps: Keeps) => {
    // Or it would be kept beside the others and not be gone to.
    if (saving()) return go(from);
    if (from === keeping.id) await keeping.flush();
    const id = crypto.randomUUID();
    let places = 0;
    await store!.copy(from, (kept) => {
      const its = begunFrom(kept, id, keeps);
      places = its.places;
      return its.kept;
    });
    if (!(await go(id, { note: waits(places) }))) await show();
  };

  const row = (one: Listed): HTMLElement => {
    const { id, title, changed, lasts, refused } = one;
    const [held, name, about] = [document.createElement('li'), document.createElement('span'), document.createElement('span')]; // prettier-ignore
    const own = id === keeping.id;
    [name.className, name.textContent, about.className] = ['name', title, 'soft'];
    const when = new Date(changed).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    const why = refused === 'newer' ? 'Made by a newer version of Cutup' : 'It cannot be read';
    about.textContent = [own ? 'Open now' : '', refused ? why : timeOf(lasts), when].filter(Boolean).join(', ');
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
              'Back up',
              `Back up ${title}`,
              doing('Making the file…', () => exported(id)),
            ),
          ]),
      ...(refused || !store ? [] : [press('Copy', `Copy ${title}`, doing('Copying…', async () => {
        if (own) await keeping.flush();
        await store.copy(id, (kept) => ({ ...kept, id: crypto.randomUUID(), name: `${title.slice(0, LONGEST_NAME - 5)} copy`, changed: Date.now() })); // prettier-ignore
        await show();
        say(`${title} was copied`);
      }))]), // prettier-ignore
      ...(refused || !store ? [] : [press('Start from this', `Start a new video from ${title}`, () => askAnew(title, (keeps) => void does('Starting…', () => startFrom(id, keeps))))]), // prettier-ignore
      ...(own && !refused ? [press('Write the post', `Write the post for ${title}`, () => {
        dialog.close();
        write();
      })] : []), // prettier-ignore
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
      if (own) return goNew();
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
      held.className = 'own';
      const [label, words, box] = [document.createElement('label'), document.createElement('span'), document.createElement('input')]; // prettier-ignore
      words.textContent = 'Name';
      Object.assign(box, { type: 'text', maxLength: LONGEST_NAME, value: keeping.name, placeholder: title });
      box.addEventListener('input', () => {
        keeping.name = box.value;
        entitle();
      });
      label.append(words, box);
      held.append(label);
    } else held.append(name);
    const pack = document.createElement('span');
    pack.className = 'worn';
    pack.append(...wearing(one.pack));
    held.prepend(faceOf(store, one));
    held.append(about, ...(refused ? [] : [pack]), buttons);
    return held;
  };
  const entitle = () => {
    document.title = keeping.name ? `${keeping.name} - Cutup` : 'Cutup';
    const { title } = keeping;
    // What it is called without a name of its own is only shown, and not written there as if somebody had.
    if (called.placeholder !== title) called.placeholder = title;
    if (called.value !== keeping.name && document.activeElement !== called) called.value = keeping.name;
    // In a browser that cannot make it as wide as what is in it.
    called.size = Math.max(8, (called.value || title).length);
  };
  const show = async () => {
    const all = store ? await store.list() : [];
    const mine = all.find(({ id }) => id === keeping.id);
    // It is there to be named and exported before it is kept, or where it cannot be.
    const pack = wornBy(project().pack);
    if (!mine && !blank())
      all.unshift({ ...(pack ? { pack } : {}), id: keeping.id, title: keeping.title, changed: Date.now(), lasts: Math.max(0, ...project().layers.flatMap(({ items }) => items.map(({ at, lasts }) => at + lasts))) }); // prettier-ignore
    all.sort((a, b) => Number(b.id === keeping.id) - Number(a.id === keeping.id));
    list.replaceChildren(...all.map(row));
    const { used, left } = store ? await store.room() : { used: 0, left: 0 };
    room.textContent = store ? `They stay in this browser, on this device, and take ${sizeOf(used)}. There is room for ${sizeOf(left)} more.` : 'This browser keeps nothing for this page.'; // prettier-ignore
  };
  /** The projects, or the journal of those that were posted, which is fetched once it is wanted. */
  const view = (which: 'projects' | 'journal', shows = (its: Journal) => its.show()) => {
    const is = which === 'journal';
    [find('all-projects').hidden, find('journal').hidden] = [is, !is];
    find('to-projects').setAttribute('aria-pressed', String(!is));
    find('to-journal').setAttribute('aria-pressed', String(is));
    find('kept-title').textContent = is ? 'Journal' : 'Projects';
    said.textContent = '';
    if (!is) return;
    journal ??= import('./journal').then(({ createJournal }) =>
      createJournal(find('journal'), {
        ...{ download, say: (words) => (said.textContent = words) },
        suggested: () =>
          blank()
            ? undefined
            : { project: keeping.id, name: keeping.title.replace(/^Untitled$/, ''), says: project().post ?? {} },
      }),
    );
    journal.then(shows).catch((error: unknown) => {
      console.warn(error);
      journal = undefined;
      said.textContent = 'The journal could not be opened. Reload the page to try again.';
    });
  };
  let journal: Promise<Journal> | undefined;
  const open = async (words = '') => {
    view('projects');
    said.textContent = words;
    warned = false;
    await keeping.flush();
    await show();
    if (!dialog.open) dialog.showModal();
    // It can take a while, so the list is there before it, and nothing else in that is made again.
    const had = keeping.pictured;
    void pictured().then(async () => {
      if (!store || keeping.pictured === had || !(await keeping.flush())) return;
      const mine = (await store.list()).find(({ id }) => id === keeping.id);
      if (mine) list.querySelector('.own .face')?.replaceWith(faceOf(store, mine));
    });
  };
  /** Goes to what the address asks for, as it was typed there or gone back to. Where that cannot be, it is what is open. */
  const follow = async () => {
    const id = addressed();
    if (id === keeping.id) return;
    let goes = false;
    if (id !== undefined) {
      await open();
      await does('Opening…', async () => {
        const one = store && (await store.list()).find((one) => one.id === id);
        if (!one) said.textContent = GONE;
        else if (one.refused) said.textContent = `${one.title} cannot be opened here.`;
        else goes = !(await elsewhere(one)) && (await go(id));
      });
    }
    if (!goes) stand(standing);
  };

  const tour = async () => {
    const [{ bytesOf }, { default: text }] = await Promise.all([import('../voices/bytes'), import('../tour/tour.cutup?bytes')]); // prettier-ignore
    return new File([await bytesOf(text)], 'tour.cutup');
  };
  /** Keeps one that came as a file, or the tour, and goes on with it. */
  const bring = (coming: () => File | Promise<File>, isTour = false) =>
    does('Opening…', async () => {
      const { readBundle } = await bundles();
      const { name, project, files, problems: wrong } = await readBundle(await coming());
      const problems = isTour ? [TOURED, ...wrong] : wrong;
      if (isTour && !store) setTour(keeping.id);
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
        if (isTour) {
          setTour(id);
          sessionStorage.setItem(TOUR, id);
        }
        await go(id, { note: problems.join(' ') });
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

  called.addEventListener('input', () => {
    keeping.name = called.value;
    entitle();
  });
  called.addEventListener('blur', () => entitle());
  called.addEventListener('keydown', ({ key, isComposing }) => {
    if (!isComposing && (key === 'Enter' || key === 'Escape')) called.blur();
  });
  find('projects').addEventListener('click', () => void open());
  find('to-projects').addEventListener('click', () => view('projects'));
  find('to-journal').addEventListener('click', () => view('journal'));
  find('kept-close').addEventListener('click', () => dialog.close());
  find('new').addEventListener('click', () => {
    if (blank()) dialog.close();
    else void does('', goNew);
  });
  find('to-tour').addEventListener('click', () => void bring(tour, true));
  input.addEventListener('change', () => {
    const [file] = input.files ?? [];
    if (file) void bring(() => file);
    input.value = '';
  });

  let others = false;
  let touring = false;
  const make = (from: Parameters<typeof createKeeping>[0]['from']) => {
    const { id } = from;
    const wrote = () => {
      if (standing !== id) stand(id);
    };
    keeping = createKeeping({ store, from, project, trouble, wrote, told: () => told(keeping) });
    sessionStorage.setItem(OPEN, id);
    // One that was never kept has no address, as it would lead nowhere.
    const its = 'project' in from ? id : undefined;
    const moved = addressed() !== standing;
    if (moved) standing = its;
    else stand(its);
    window.addEventListener('hashchange', () => void follow());
    // Somebody went on to another before this one was there.
    if (moved) void follow();
    entitle();
    return keeping;
  };
  const beginning = async () => {
    const asked = standing;
    const had = asked ?? sessionStorage.getItem(OPEN);
    const note = sessionStorage.getItem(NOTE);
    sessionStorage.removeItem(NOTE);
    touring = !!had && sessionStorage.getItem(TOUR) === had;
    sessionStorage.removeItem(TOUR);
    const fresh = crypto.randomUUID();
    if (!store) {
      make({ id: fresh });
      if (asked) await open(GONE);
      return keeping;
    }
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
        words = 'That project could not be opened. There may be no room.';
      } else if ('kept' in read) {
        const { kept, problems } = read;
        await takeUp(kept.project, await filesOf(kept), [...(note ? [note] : []), ...problems]);
        return make(kept);
      }
      // Nothing was ever done in it. But one that cannot be read is not to be written over by a new one.
      if (read && !(await store.list()).some(({ id }) => id === had)) {
        if (!asked) return make({ id: had });
        words = GONE;
      }
      free?.();
    }
    await store.hold(fresh);
    make({ id: fresh });
    if (words || (await store.list()).length) await open(words);
    return keeping;
  };
  return {
    async begin() {
      const its = await beginning();
      others = !!store && (await store.list()).some(({ id }) => id !== its.id);
      return its;
    },
    get others() {
      return others;
    },
    get touring() {
      return touring;
    },
    tour() {
      void open().then(() => bring(tour, true));
    },
    posted(words) {
      if (dialog.open) return;
      warned = false;
      view('journal', (its) => its.posted(words));
      dialog.showModal();
      // It is one press away from there.
      void keeping.flush().then(show);
    },
    show: entitle,
    async again(keeps) {
      if (!store) return 'This browser keeps nothing, so there is nothing to start from.';
      said.textContent = '';
      await startFrom(keeping.id, keeps);
      return said.textContent;
    },
    fresh: async () => ((await goNew()) ? '' : said.textContent),
    async export() {
      await exported(keeping.id);
      return said.textContent;
    },
    bring(file) {
      void keeping.flush().then(async () => {
        await open();
        await bring(() => file);
      });
    },
  };
}
