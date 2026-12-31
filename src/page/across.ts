/**
 * One pack on many videos: the list of all that are kept, with what the pack would do to each said beside it before anything
 * is done, and a way back for each after it. It is fetched only once it is wanted. Those that are not open are written where
 * they are kept, each held as a tab holds the one it has open, and that which is open goes through the editor as all else does.
 */
import { alike, type Alike } from '../core/alike';
import { neededBy } from '../core/dress';
import { hadFrom, type Packed, type Ready } from '../core/pack';
import type { Media, Project } from '../core/project';
import { withMusic } from '../core/tools';
import type { Editor } from './editor';
import type { Keeping } from './keeping';
import { filesOf, wornBy, type Before, type Kept, type KeptFile, type Listed } from './kept';
import { button, group } from './rows';
import { lasting } from './scale';
import type { Store } from './store';
import { wearing } from './wearing';

export interface Across {
  /** Opens it for this pack, whose files are where it says. */
  open(pack: Packed, files: Readonly<Record<string, KeptFile>>): Promise<void>;
  /** Whether it is not through with what it was asked to do. */
  readonly busy: boolean;
}
/** What a pack would do to one video. */
export interface Foretold {
  readonly words: string;
  /** Whether it would do anything at all. */
  readonly can: boolean;
  /** Whether the video goes by the pack as it once was. */
  readonly older: boolean;
}

const many = (count: number, what: string) => `${count} ${what}${count === 1 ? '' : 's'}`;

/** `looks` is what comes of the look alone, and `all` of the transitions and their lengths too, where those are asked for. */
export function foretold(project: Project, { from }: Packed, looks: Project, all: Alike): Foretold {
  const { transitions, lengths, longer, full } = all;
  const mine = project.pack?.from;
  const [can, same] = [all.project !== project, mine?.id === from.id];
  const older = same && mine!.made < from.made;
  const parts = [...(transitions ? [many(transitions, 'transition')] : []), ...(lengths ? [many(lengths, 'cut')] : [])];
  const by = longer ? `${lasting(Math.abs(longer))} ${longer < 0 ? 'shorter' : 'longer'}` : '';
  // A pack that is not on and changes nothing is one whose files there was no room for.
  const first = !can && (!same || older) ? 'There is no room in it for the files of the pack.'
    : !same ? 'Gets this pack.'
    : older ? 'Goes by an older copy of it.'
    : mine!.made > from.made ? 'Goes by a newer copy of it than the one kept here.'
    : !can ? 'Has it as it is.'
    : looks === project ? 'Has it already.'
    : 'Has it, but not quite as the pack is.'; // prettier-ignore
  const words = [
    first,
    parts.length ? `${parts.join(' and ')} ${transitions + lengths === 1 ? 'changes' : 'change'}${by && `, ${by}`}.` : by && `It gets ${by}.`, // prettier-ignore
    full ? 'It would be too long otherwise, so all lengths stay as they are.' : '',
  ];
  return { words: words.filter(Boolean).join(' '), can, older };
}

/** Ids for those files of a pack that a project has not, of those that are at hand, past all that it ever gave out. */
export function idsFor(project: Project, pack: Packed, here: ReadonlySet<string>): Ready {
  const had = hadFrom(project, pack.from.id);
  const wanted = neededBy(pack).filter((id) => !Object.hasOwn(had, id) && here.has(id));
  return Object.fromEntries(wanted.map((id, i) => [id, `n${project.made + 1 + i}`]));
}

/** One video in the list. */
interface Row {
  readonly id: string;
  readonly title: string;
  readonly element: HTMLElement;
  /** What it is now, or why it is left alone. */
  its: { readonly project: Project; readonly before: Before | undefined } | { readonly refused: string };
  can: boolean;
  older: boolean;
  /** Whether it is to be chosen as long as it can be. */
  wanted: boolean;
  /** What was done to it since this was opened. */
  did: string;
  show(foretold: Foretold | undefined): void;
}

export function createAcross({
  store,
  editor,
  keeping,
  fileOf,
  ready,
  putOn,
  changed,
  closed,
}: {
  readonly store: Store;
  readonly editor: Editor;
  readonly keeping: () => Keeping | undefined;
  readonly fileOf: (media: string) => File | undefined;
  /** Makes a file known everywhere by the id it is to have, before the project has it. */
  readonly ready: (id: string, media: Media, file: File, had: KeptFile | undefined) => Promise<void>;
  /** Puts the pack on the project that is open, as one step back, and says whether that changed it. */
  readonly putOn: (pack: Packed, joins: boolean) => Promise<boolean>;
  /** Told as those that are not open were changed. */
  readonly changed: () => void;
  readonly closed: (pack: Packed) => void;
}): Across {
  const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const [dialog, list, said, close] = [find<HTMLDialogElement>('across'), find('across-all'), find('across-said'), find('across-close')]; // prettier-ignore
  const [joins, choose, go, back] = [find<HTMLInputElement>('across-joins'), find('across-choose'), find<HTMLButtonElement>('across-go'), find('across-back')]; // prettier-ignore
  let pack: Packed;
  let files: Readonly<Record<string, KeptFile>> = {};
  /** The files of the pack that are at hand. */
  let here: ReadonlySet<string> = new Set();
  let rows: readonly Row[] = [];
  /** Those that it was put on last. */
  let done: readonly Row[] = [];
  let busy = false;

  const look = async () => {
    const all = await Promise.all(neededBy(pack).map(async (id) => ((files[id] && (await store.file(files[id], id))) ? [id] : []))); // prettier-ignore
    here = new Set(all.flat());
  };
  /** The names of those that are not, of what one of these videos would have had of them. */
  const lacking = (projects: readonly Project[]): string => {
    const gone = neededBy(pack).filter((id) => !here.has(id) && projects.some((one) => !Object.hasOwn(hadFrom(one, pack.from.id), id))); // prettier-ignore
    const names = gone.map((id) => pack.media.find((one) => one.id === id)?.name ?? id);
    return names.length ? `${names.join(', ')} of the pack is not here, and is gone on without.` : '';
  };
  const own = (id: string) => id === keeping()?.id;
  const chosen = () => rows.filter(({ can, wanted }) => can && wanted);

  /** What one is now, as it is kept, or as it is worked on. */
  const read = async (id: string): Promise<Row['its']> => {
    if (own(id)) return { project: editor.project, before: keeping()?.before };
    try {
      const read = await store.read(id);
      if ('refused' in read) return { refused: read.refused === 'newer' ? 'Made by a newer version of Cutup, so it is left alone.' : 'It cannot be read, so it is left alone.' }; // prettier-ignore
      const { project, before } = read.kept;
      // It would be written with no more than was read of it, and nobody would have been told.
      if (read.problems.length)
        return { refused: 'Part of it cannot be read, so it is left alone. Open it to see what.' };
      return { project, before };
    } catch (error) {
      console.warn(error);
      return { refused: 'It could not be opened, so it is left alone. There may be no room.' };
    }
  };
  /** Says of all of them what would be done, by the very sum that does it. */
  const foretell = () => {
    for (const row of rows) {
      if ('refused' in row.its) {
        row.show(undefined);
        continue;
      }
      const { project } = row.its;
      const ids = idsFor(project, pack, here);
      const looks = alike(project, pack, ids, { joins: false });
      row.show(
        foretold(project, pack, looks.project, joins.checked ? alike(project, pack, ids, { joins: true }) : looks),
      );
    }
    count();
  };
  const count = () => {
    const [able, now] = [rows.filter(({ can }) => can).length, chosen().length];
    go.disabled = !now;
    go.textContent = now ? `Put it on ${many(now, 'video')}` : 'Put it on';
    choose.textContent = able && now === able ? 'Choose none' : 'Choose all';
    choose.hidden = !able;
    back.hidden = !done.length;
    back.textContent = done.length === 1 ? 'Put it back' : 'Put them all back';
  };

  const rowOf = ({ id, title, picture }: Listed): Row => {
    const [element, face, label, box, name, words, worn] = ['li', 'span', 'label', 'input', 'span', 'p', 'span'].map((tag) => document.createElement(tag)) as [HTMLElement, HTMLElement, HTMLLabelElement, HTMLInputElement, HTMLElement, HTMLElement, HTMLElement]; // prettier-ignore
    [face.className, name.className, worn.className] = ['face', 'name', 'worn'];
    [box.type, name.textContent, words.id] = ['checkbox', title, `across-${id}`];
    box.setAttribute('aria-describedby', words.id);
    label.append(box, name);
    if (picture)
      void store.file(picture, 'picture').then((file) => {
        if (!file) return;
        const image = new Image();
        image.onload = image.onerror = () => URL.revokeObjectURL(image.src);
        [image.alt, image.src] = ['', URL.createObjectURL(file)];
        face.append(image);
      });
    const undo = button('Put back', () => void putBack([row]));
    undo.setAttribute('aria-label', `Put back ${title}`);
    undo.title = 'As it was before the pack that it has on';
    const buttons = group(undo);
    const row: Row = {
      ...{ id, title, element, can: false, older: false, wanted: false, did: '' },
      its: { refused: '' },
      show(foretold) {
        const { its } = row;
        [row.can, row.older] = [!!foretold?.can, !!foretold?.older];
        [box.disabled, box.checked] = [!row.can, row.can && row.wanted];
        const now = 'refused' in its ? its.refused : foretold!.words;
        words.textContent = [own(id) ? 'Open now.' : '', row.did, now].filter(Boolean).join(' ');
        worn.hidden = 'refused' in its;
        if (!('refused' in its)) worn.replaceChildren(...wearing(wornBy(its.project.pack)));
        // The keyboard would be nowhere once the button that has it goes.
        const had = document.activeElement === undo;
        buttons.hidden = 'refused' in its || !its.before;
        if (had && buttons.hidden) (row.can ? box : close).focus();
      },
    };
    box.addEventListener('change', () => {
      row.wanted = box.checked;
      count();
    });
    element.append(face, label, words, worn, buttons);
    return row;
  };

  /**
   * Has one that is not open be what `by` makes of it, as it is kept at this moment and not as it was listed. It gives why
   * that was not done, or nothing where it was, and fails where there is no room.
   */
  const write = async ({ id, title }: Row, by: (kept: Kept) => Kept | string): Promise<string> => {
    const free = await store.hold(id);
    if (!free) return `${title} is open in another tab, so it was left alone.`;
    try {
      const its = await store.read(id);
      if ('refused' in its || its.problems.length) return `${title} cannot be read any more, so it was left alone.`;
      const next = by(its.kept);
      if (typeof next === 'string') return next;
      await store.write(next);
      return '';
    } finally {
      free();
    }
  };
  /** The same thing done to one after another, up to one that fails, as there is no room for the others then either. */
  const run = async (all: readonly Row[], words: string, work: (row: Row) => Promise<string>, does: string) => {
    if (busy || !all.length) return;
    busy = true;
    dialog.setAttribute('aria-busy', 'true');
    said.textContent = words;
    const [were, left]: [Row[], string[]] = [[], []];
    try {
      for (const [i, row] of all.entries()) {
        try {
          const why = await work(row);
          if (why) left.push(why);
          else were.push(row);
        } catch (error) {
          console.warn(error);
          const rest = all.slice(i).map(({ title }) => title);
          left.push(`There may be no room: ${rest.join(', ')} ${rest.length === 1 ? 'is as it was' : 'are as they were'}.`); // prettier-ignore
          break;
        }
      }
      for (const row of were) row.did = does;
      for (const row of all) row.its = await read(row.id);
    } finally {
      busy = false;
      dialog.removeAttribute('aria-busy');
    }
    if (were.length) changed();
    return { were, left };
  };
  const names = (all: readonly Row[]) => (all.length === 1 ? all[0]!.title : many(all.length, 'video'));

  const put = async () => {
    // Files can have gone since it was opened. It is looked at once for all of them.
    let looked: Promise<void> | undefined;
    const [was, how] = [new Map(chosen().map((row) => [row, 'project' in row.its ? row.its.project : undefined])), joins.checked]; // prettier-ignore
    const got = await run([...was.keys()], 'Putting it on…', async (row) => {
      await (looked ??= look());
      const none = `${row.title} has it already.`;
      if (own(row.id)) {
        if (!(await putOn(pack, how))) return none;
        await keeping()?.flush();
        return '';
      }
      return write(row, (kept) => {
        const { project, changed } = kept;
        const ids = idsFor(project, pack, here);
        const made = alike(project, pack, ids, { joins: how }).project;
        if (made === project) return none;
        const next = withMusic(project, made);
        // A file of the pack is the very one that the pack has, as one file can belong to many.
        const its = new Map([...Object.entries(kept.files), ...Object.entries(ids).map(([id, as]) => [as, files[id]!] as const)]); // prettier-ignore
        return { ...kept, changed: Date.now(), project: next, files: filesOf(next, its), before: { project, files: kept.files, changed } }; // prettier-ignore
      });
    }, 'Done.'); // prettier-ignore
    if (!got) return;
    const { were, left } = got;
    done = were;
    for (const row of were) row.wanted = false;
    foretell();
    const missing = lacking(were.flatMap((row) => was.get(row) ?? []));
    said.textContent = [were.length ? `${pack.from.name || 'The pack'} is on ${names(were)}.` : 'It was put on none.', missing, ...left].filter(Boolean).join(' '); // prettier-ignore
    // The button that had the keyboard can no longer be pressed. This one does no harm if it is.
    if (go.disabled) close.focus();
  };
  const putBack = async (all: readonly Row[]) => {
    const got = await run(all, 'Putting back…', async (row) => {
      const none = `${row.title} was changed since, so it is left as it is.`;
      if (!own(row.id))
        return write(row, ({ before, ...kept }) => (before ? { ...kept, ...before } : none));
      const before = keeping()?.before;
      if (!before) return none;
      // Those that went as the pack came are not known to a page that was loaded since.
      for (const media of before.project.media) {
        const had = before.files[media.id];
        const file = had && !fileOf(media.id) && (await store.file(had, media.name));
        if (file) await ready(media.id, media, file, had);
      }
      editor.edit(() => before.project, { alone: true });
      keeping()?.putBack(before.changed);
      await keeping()?.flush();
      return '';
    }, 'Put back.'); // prettier-ignore
    if (!got) return;
    const { were, left } = got;
    done = done.filter((row) => !were.includes(row));
    foretell();
    said.textContent = [were.length ? `${names(were)} ${were.length === 1 ? 'is as it was' : 'are as they were'} before.` : '', ...left].filter(Boolean).join(' '); // prettier-ignore
    if (back.hidden && document.activeElement === document.body) close.focus();
  };

  joins.addEventListener('change', foretell);
  choose.addEventListener('click', () => {
    const all = choose.textContent === 'Choose all';
    for (const row of rows) if (row.can) row.wanted = all;
    foretell();
  });
  go.addEventListener('click', () => void put());
  back.addEventListener('click', () => void putBack(done));
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => closed(pack));

  return {
    get busy() {
      return busy;
    },
    async open(which, its) {
      dialog.showModal();
      // What was asked for before is seen through first, and is still on show.
      if (busy) return;
      busy = true;
      [pack, files, rows, done] = [which, its, [], []];
      find('across-title').textContent = `${pack.from.name || 'A pack'} on many videos`;
      list.replaceChildren();
      joins.checked = true;
      said.textContent = 'Looking at your videos…';
      count();
      try {
        await keeping()?.flush();
        await look();
        const all = [...(await store.list())].sort((a, b) => Number(own(b.id)) - Number(own(a.id)));
        rows = all.map(rowOf);
        for (const row of rows) row.its = await read(row.id);
      } catch (error) {
        console.warn(error);
        rows = [];
        said.textContent = 'Your videos could not be listed. Close this and try again.';
        return;
      } finally {
        busy = false;
      }
      foretell();
      // Only those that go by an older copy are sure to be meant.
      for (const row of rows) row.wanted = row.older;
      foretell();
      list.replaceChildren(...rows.map(({ element }) => element));
      said.textContent = rows.length ? lacking(rows.flatMap(({ its }) => ('project' in its ? [its.project] : []))) : 'There are no videos yet.'; // prettier-ignore
    },
  };
}
