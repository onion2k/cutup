/** The list of the projects that are kept: to open one, begin another, have one as a file, or throw one away. */
import { ENDING, fileName, readBundle, Unopened, writeBundle } from './bundle';
import { claim, holding, open as opened } from './keeper';
import { readProject } from '../core/reading';
import { cutShort, lengthOf, LONGEST_NAME, type Media } from '../core/project';
import { button, group } from './rows';
import { lasting } from './scale';
import type { Kept, Store } from './store';

export const UNNAMED = 'Untitled';
/** Below this there is little room left, in bytes. */
const LITTLE = 1e9;

export interface Projects {
  /** Shows the list, with something to say of why it is there. */
  open(words?: string): void;
  /** Takes in a project from a file, and goes on with it. */
  bring(file: Blob, name: string): Promise<void>;
}
/** What the browser is to have downloaded, as it would be by a link. */
export function handOver(file: Blob, name: string): void {
  const link = document.createElement('a');
  const url = URL.createObjectURL(file);
  [link.href, link.download] = [url, name];
  link.click();
  // It is still being read for a while after this.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
/** Has a project downloaded as one file, and says how that went. */
export async function exportProject(
  project: unknown,
  name: string,
  files: ReadonlyMap<string, File>,
  tell: (words: string) => void,
): Promise<void> {
  // prettier-ignore
  try {
    const its = project as { readonly media: readonly Media[] };
    const lost = its.media.filter(({ id }) => !files.has(id)).map(({ name }) => name);
    const file = await writeBundle(its, files, (part) => tell(`Exporting, ${Math.floor(part * 100)}%`));
    const as = fileName(name, UNNAMED) + ENDING;
    handOver(file, as);
    tell(`Exported as ${as}.${lost.length ? ` ${lost.join(', ')} is not here, and is not in it.` : ''}`);
  } catch (error) {
    if (!(error instanceof Unopened)) console.warn(error);
    tell(`It could not be exported. ${error instanceof Unopened ? error.message : 'One of its files cannot be read.'}`);
  }
}

export function createProjects({
  store,
  now,
  send,
  busy,
  keep,
  go,
  freed,
  left,
}: {
  readonly store: Store | undefined;
  /** The id of the one that is open, if it is kept. */
  readonly now: () => string | undefined;
  /** Has that one exported as it is, with what is not kept of it yet. */
  readonly send: (tell: (words: string) => void) => Promise<void>;
  /** Why the page cannot be left just now, or nothing. */
  readonly busy: () => string;
  /** Keeps what is not kept yet of the one that is open. */
  readonly keep: () => Promise<void>;
  /** Goes to a project by its id, or to a new one, or to none. */
  readonly go: (id: string) => Promise<void>;
  /** Told when there is more room than there was. */
  readonly freed: () => void;
  /** Told that the one that is open is thrown away. */
  readonly left: () => void;
}): Projects {
  const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const [box, list, said, room] = [find<HTMLDialogElement>('projects'), find('kept'), find('told'), find('storage')];
  const file = find<HTMLInputElement>('project-file');
  const tell = (words: string) => {
    said.textContent = words;
  };
  const leave = async (id: string) => {
    const why = busy();
    if (why) tell(why);
    else await go(id);
  };

  const rowOf = (kept: Kept): HTMLElement => {
    const { id, length, changed, picture } = kept;
    const name = kept.name || UNNAMED;
    const [row, image, title, about] = [document.createElement('li'), document.createElement('img'), document.createElement('h3'), document.createElement('span')]; // prettier-ignore
    [image.alt, about.className, title.textContent] = ['', 'soft', name];
    if (picture) {
      image.src = URL.createObjectURL(picture);
      image.onload = image.onerror = () => URL.revokeObjectURL(image.src);
    }
    const when = new Date(changed).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    about.textContent = `${lasting(length)}, ${when}${id === now() ? ', open now' : ''}`;
    const named = (words: string, press: () => void) => {
      const one = button(words, press);
      one.setAttribute('aria-label', `${words} ${name}`);
      return one;
    };
    const open = named('Open', () => {
      if (id === now()) box.close();
      else void leave(id);
    });
    const out = named('Export', () => {
      tell('Exporting…');
      if (id === now()) void send(tell);
      else void store!.files(id).then((files) => exportProject(kept.project, name, files, tell));
    });
    const twin = named('Copy', () => void copy());
    const usual = [open, out, twin, named('Delete', () => ask())];
    const buttons = group(...usual);
    const keeps = () => {
      buttons.replaceChildren(...usual);
      usual.at(-1)!.focus();
    };
    const refuse = (why: string) => {
      keeps();
      tell(why);
    };
    /** Another of it as it is now, with files of its own. */
    const copy = async () => {
      if (id === now() && busy()) return tell(busy());
      tell(`Copying ${name}…`);
      const mine = crypto.randomUUID().slice(0, 8);
      try {
        await holding(mine, async () => {
          if (id === now()) await keep();
          const [from, files] = [(await store!.get(id))!, await store!.files(id)];
          const called = `${cutShort(name, LONGEST_NAME - 5)} copy`;
          for (const [media, file] of files) await store!.putFile(mine, media, file);
          await store!.put({ ...from, id: mine, name: called, changed: Date.now(), project: { ...(from.project as object), name: called } }); // prettier-ignore
        });
      } catch (error) {
        console.warn(error);
        await store!.drop(mine).catch(() => {});
        return tell(`${name} could not be copied. There may be no room.`);
      }
      await show();
      tell(`${name} is copied.`);
      (list.querySelector('button') ?? find('new')).focus();
    };
    const ask = () => {
      const sure = button('Delete for good', () => void away());
      sure.setAttribute('aria-label', `Delete ${name} for good`);
      const keep = button('Keep it', keeps);
      buttons.replaceChildren(sure, keep);
      keep.focus();
      tell(`${name} and its files would be gone from this browser. This cannot be undone.`);
    };
    const away = async () => {
      const mine = id === now();
      if (mine && busy()) return refuse(busy());
      if (!mine && (await opened())(id)) return refuse(`${name} is open in another tab. Close that first.`);
      if (mine) left();
      try {
        await store!.drop(id);
      } catch (error) {
        console.warn(error);
        return refuse(`${name} could not be deleted.`);
      }
      if (mine) return go('');
      freed();
      await show();
      tell(`${name} is deleted.`);
      (list.querySelector('button') ?? find('new')).focus();
    };
    row.append(image, title, about, buttons);
    return row;
  };
  const show = async () => {
    // Or what was typed just now would not be in the list yet.
    await keep();
    const all = (await store?.list().catch(() => [])) ?? [];
    list.replaceChildren(...all.map(rowOf));
    const { usage = 0, quota = 0 } = (await navigator.storage?.estimate?.().catch(() => undefined)) ?? {};
    const free = quota - usage;
    room.textContent = store
      ? `Projects are kept in this browser alone, which can clear them if it runs out of room. Export one to have it for good.${quota && free < LITTLE ? ` There is only room for about ${Math.max(0, Math.floor(free / 1e6))} MB more.` : ''}` // prettier-ignore
      : 'This browser keeps no projects. Export yours to have it.';
  };

  const bring = async (from: Blob, name: string) => {
    if (!box.open) box.showModal();
    void show();
    const why = busy() || (store ? '' : 'This browser keeps no projects, and so cannot open one from a file.');
    if (why) return tell(why);
    tell(`Opening ${name}…`);
    try {
      const { project, files } = await readBundle(from, (part) => tell(`Opening ${name}, ${Math.floor(part * 100)}%`));
      const read = readProject(project);
      if ('refused' in read) throw new Unopened(read.refused === 'newer' ? 'It was made by a newer version of this.' : 'It is not a project.'); // prettier-ignore
      const id = crypto.randomUUID().slice(0, 8);
      // Or another tab could take its files for some that nobody has.
      await claim(id);
      try {
        for (const [media, file] of files) await store!.putFile(id, media, file);
        // As it was written, so that what cannot be read of it is said once it is open.
        await store!.put({ id, name: read.project.name, length: lengthOf(read.project), changed: Date.now(), project });
      } catch (error) {
        console.warn(error);
        await store!.drop(id).catch(() => {});
        throw new Unopened('There is no room for it in this browser.');
      }
      await go(id);
    } catch (error) {
      if (!(error instanceof Unopened)) console.warn(error);
      tell(`${name} could not be opened. ${error instanceof Unopened ? error.message : ''}`.trim());
    }
  };

  find('new').addEventListener('click', () => void leave('new'));
  find('close-projects').addEventListener('click', () => box.close());
  file.addEventListener('change', () => {
    const [one] = file.files ?? [];
    file.value = '';
    if (one) void bring(one, one.name);
  });
  return {
    open(words = '') {
      tell(words);
      if (!box.open) box.showModal();
      void show();
    },
    bring,
  };
}
