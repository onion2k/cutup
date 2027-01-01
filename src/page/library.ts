/**
 * The library on the page: a view of the panel of files, with what is kept for any video and the clips of all packs in one
 * list that is searched. Its code is fetched only once it is wanted. What it says of a clip is read anew each time that it is
 * opened, as another tab may have changed it.
 */
import { add, addMediaAs, findItem, idOf } from '../core/edits';
import { fill, firstEmpty, placeOn } from '../core/shots';
import { takeFile } from '../core/dress';
import { calledOf, clipOf, folderLike, foldersIn, gather, LONGEST_CLIP_WORDS, LONGEST_FOLDER, lyingAs, MOST_CLIPS, partOf, readClip, sameAs, seek, shapeOf, tidied, timesOf, type Clip, type Found } from '../core/library'; // prettier-ignore
import { hadFrom } from '../core/pack';
import { PARTS, RATE, type Media, type Project, type Span } from '../core/project';
import { addSound } from '../core/tools';
import { cover, layerFor } from './bin';
import { isCue, putCue, setCues, CUES } from '../core/cues';
import { readClipsFile } from './bundle';
import type { Chosen } from './choosing';
import type { Drag, Editor } from './editor';
import { Unreadable } from './files';
import type { Keeping } from './keeping';
import { isBlank, keptFile, NotABundle, type KeptFile } from './kept';
import type { Packs } from './packs';
import { button, group, textRow } from './rows';
import { lasting } from './scale';
import type { Store } from './store';
import { createThumbs } from './thumbs';
import type { Timeline } from './timeline';

export interface Library {
  /** Puts it in the place of the files of the video, or those back. */
  open(is: boolean): Promise<void>;
  /** All there is in it, and in every pack, each by where its file lies. */
  all(): Promise<readonly Found<KeptFile>[]>;
  /** Has the project have the file of one, on no layer, and gives the id of it, or nothing where there is no room. */
  bring(key: string): Promise<string | undefined>;
  /** Shows what packs have been brought or let go of since. */
  show(): void;
  /** Keeps a file of the project, or part of it, and gives what there is to say of that. */
  keep(media: Media, part?: Span): Promise<string>;
  /** Keeps one that no project has, by what it is called and is found by, and gives what there is to say of that. */
  put(media: Omit<Media, 'id'>, file: Blob, its: Pick<Clip, 'name' | 'words'>): Promise<string>;
  /** The sounds in it that are for transitions and titles, by their names. */
  effects(): Promise<readonly Found<KeptFile>[]>;
  /**
   * Has the project have one of those as the one of its kind, and gives its file, or nothing where that cannot be. `quiet` is
   * for one that nobody chose, which is no step back.
   */
  use(key: string, quiet: boolean): Promise<File | undefined>;
  /** Puts all in it that a file of clips has, and gives what there is to say of that. */
  unpack(file: File): Promise<string>;
  /** Stops what is played in it. */
  quiet(): void;
}
/** Whether it is a file of clips, by its name. */
export const isClips = ({ name }: File): boolean => /\.cutupclips$/i.test(name);
/** How many are listed before somebody asks for more. */
const PAGE = 60;
const NO_STORE = 'This browser keeps nothing for this page, so there is no library.';
const NO_ROOM = 'could not be kept. There may be no room.';

type Its = Found<KeptFile>;
/** What a row is known by. Two clips can be parts of one file, and one that only packs have is no clip of its own. */
const keyOf = ({ clip, file }: Its): string => clip ?? file.key;
/** How far the mouse goes before it drags, in pixels. */
const DRAGS = 4;
const counted = (many: number) => `${many} ${many === 1 ? 'clip' : 'clips'}`;

export function createLibrary({
  store,
  editor,
  packs,
  fileOf,
  keeping,
  ready,
  forget,
  look,
  busy,
  hush,
  say,
  timeline,
  more: renewed,
}: {
  readonly store: Store | undefined;
  readonly editor: Editor;
  readonly packs: Packs;
  readonly fileOf: (media: string) => File | undefined;
  readonly keeping: () => Keeping | undefined;
  /** Makes a file known everywhere by the id it is to have, before the project has it, and lets go of one it did not take. */
  readonly ready: (id: string, media: Omit<Media, 'id'>, file: File, had: KeptFile) => Promise<void>;
  readonly forget: (id: string) => void;
  /** What there is to know of a file, or `Unreadable`. */
  readonly look: (file: File) => Promise<Omit<Media, 'id'>>;
  readonly busy: () => boolean;
  /** Stops the video, for something else to be heard. */
  readonly hush: () => void;
  readonly say: (words: string) => void;
  readonly timeline: Pick<Timeline, 'under' | 'near'>;
  /** Told once there are others in it. */
  readonly more: () => void;
}): Library {
  const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const [panel, list, said, more] = [find('library'), find('library-clips'), find('library-said'), find('library-more')]; // prettier-ignore
  const [box, input] = [find<HTMLInputElement>('seek'), find<HTMLInputElement>('library-files')];
  const [shelf, folderForm] = [find('folders'), find('folder-form')];
  const kinds = [...find('kinds').querySelectorAll('button')];

  let clips = new Map<string, { readonly clip: Clip; readonly file: KeptFile }>();
  let all: readonly Its[] = [];
  let kind: Media['kind'] | undefined;
  let most = PAGE;
  /** The folder that is open, if any, and those with nothing in them yet, which are only there until the page is loaded again. */
  let inside: string | undefined;
  const empty = new Set<string>();
  let made = '';

  /** One thing after another, so that the same one pressed twice is there already the second time. */
  let before: Promise<unknown> = Promise.resolve();
  const after = <T>(work: () => Promise<T>): Promise<T> => {
    const mine = before.then(work);
    before = mine.catch(() => undefined);
    return mine;
  };
  const does = (work: () => Promise<string>) =>
    void after(work)
      .catch((error: unknown) => {
        console.warn(error);
        return 'That could not be done. There may be no room.';
      })
      .then((words) => {
        if (words) said.textContent = words;
      });

  const read = async () => {
    const kept = await (store?.clips.all() ?? []);
    clips = new Map(
      kept.flatMap((one) => {
        const { clip: its, files } = one as { clip: unknown; files?: { file?: unknown } };
        const [clip, file] = [readClip(its), keptFile(files?.file)];
        return clip && file ? [[clip.id, { clip, file }] as const] : [];
      }),
    );
    collect();
  };
  const collect = () => {
    all = gather([...clips.values()], packs.every());
    made = packed();
  };
  /** By which it is known that packs came, went or were changed. */
  const packed = () => JSON.stringify(packs.every().map(({ pack }) => [pack.from.id, pack.from.made]));

  /** The file of one, or an error that says that it is gone. */
  const fileFor = async ({ file, media, name }: Its): Promise<File> => {
    const its = await store?.file(file, name);
    if (!its) throw new Unreadable(`The file of ${name || media.name} is gone.`);
    return its;
  };

  // The small pictures, each made as it comes in sight, and of a part from the middle of that.
  const files = new Map<string, File>();
  const canvases = new Map<string, HTMLCanvasElement>();
  const thumbs = createThumbs(
    (key) => files.get(key),
    busy,
    () => {
      for (const [key, canvas] of canvases) draw(key, canvas);
    },
    1,
  );
  const draw = (key: string, canvas: HTMLCanvasElement) => {
    const picture = thumbs.at(key, 0);
    if (picture) cover(canvas.getContext('2d')!, picture);
  };
  const seen = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      const one = isIntersecting && all.find((one) => keyOf(one) === (target as HTMLElement).dataset.clip);
      if (!one) continue;
      seen.unobserve(target);
      const key = keyOf(one);
      if (files.has(key) || one.media.kind === 'sound') continue;
      fileFor(one)
        .then((file) => {
          files.set(key, file);
          thumbs.want({ ...one.media, id: key }, one.part);
        })
        // One with no picture is shown plain, and says that it is gone once it is wanted.
        .catch(() => undefined);
    }
  });

  /** What keeps part of one that is played: where it begins and ends is pressed as it plays, or where it stands. */
  const parts = (one: Its, player: HTMLMediaElement): HTMLElement => {
    const { media } = one;
    const whole = { from: 0, to: media.lasts };
    let span = one.part ?? whole;
    const shown = document.createElement('p');
    shown.className = 'soft';
    shown.setAttribute('aria-live', 'polite');
    /** Where it is now, in whole frames, as that is as near as anything is cut. */
    const now = () => Math.min(media.lasts, Math.round(player.currentTime * RATE) * PARTS);
    const set = (next: Span) => {
      span = next;
      const part = partOf(media, span.from, span.to);
      saves.disabled = !part || (part.from === one.part?.from && part.to === one.part.to);
      shown.textContent = part ? `${timesOf(part)}, ${lasting((part.to - part.from) / PARTS)}` : 'To keep part of it, press where that starts and ends.'; // prettier-ignore
    };
    const starts = press('Start here', `Start the part of ${one.name} here`, () => {
      const from = Math.min(now(), media.lasts - PARTS);
      set({ from, to: span.to - from < PARTS ? media.lasts : span.to });
    });
    const ends = press('End here', `End the part of ${one.name} here`, () => {
      const to = Math.max(now(), PARTS);
      set({ from: to - span.from < PARTS ? 0 : span.from, to });
    });
    const saves = press('Save this part', `Save this part of ${one.name} in the library`, () =>
      does(async () => {
        const part = partOf(media, span.from, span.to);
        if (!part) return '';
        const file = await fileFor(one).catch(wrong);
        if (typeof file === 'string') return file;
        // One that its owner gave a name is still known by that.
        const own = clips.get(one.clip ?? '')?.clip.name;
        const name = own && !one.part ? calledOf({ name: '', media: { ...media, name: own }, part }) : '';
        const { id, words: told } = await take(media, file, { had: one.file, name, words: one.words, folder: one.folder, part }); // prettier-ignore
        const mine = all.find(({ clip }) => clip && clip === id);
        const row = mine && rowOf(id!);
        // It is to be called something, more often than not.
        if (row) words(mine, row);
        return told;
      }),
    );
    const element = document.createElement('div');
    element.className = 'part';
    element.append(group(starts, ends, saves), shown);
    set(span);
    return element;
  };

  let stop = () => {};
  const play = async (one: Its, row: HTMLElement, by: HTMLButtonElement) => {
    const file = await fileFor(one);
    // It was looked for elsewhere meanwhile, or another was pressed.
    if (!row.isConnected) return;
    stop();
    hush();
    const player = document.createElement(one.media.kind === 'sound' ? 'audio' : 'video');
    const url = URL.createObjectURL(file);
    const seconds = (parts: number) => parts / PARTS / RATE;
    // The browser itself begins and stops there.
    const only = one.part ? `#t=${seconds(one.part.from)},${seconds(one.part.to)}` : '';
    Object.assign(player, { controls: true, autoplay: true, src: url + only });
    if (player instanceof HTMLVideoElement) player.playsInline = true;
    player.setAttribute('aria-label', one.name);
    const name = (does: string) => {
      by.textContent = does;
      by.setAttribute('aria-label', `${does} ${one.name}`);
    };
    const parting = one.media.cue ? undefined : parts(one, player);
    row.append(player, ...(parting ? [parting] : []));
    // What a part of it is kept by is under it, and may be past the end of the panel.
    player.addEventListener('loadedmetadata', () => row.scrollIntoView({ block: 'nearest' }), { once: true });
    name('Stop');
    stop = () => {
      stop = () => {};
      player.pause();
      player.removeAttribute('src');
      player.load();
      player.remove();
      parting?.remove();
      URL.revokeObjectURL(url);
      name('Play');
    };
  };

  /** The file of one that the project has already, by where it lies or as one of its pack. */
  const thereOf = ({ file, packs: its }: Its): string | undefined => {
    const from = editor.project.pack?.from?.id;
    const mine = its.find(({ id }) => id === from);
    return keeping()?.mediaBy(file.key) ?? (from && mine ? hadFrom(editor.project, from)[mine.media] : undefined);
  };
  /** The project with the file of one by that id, as one of its pack where that has it. */
  const into = (from: Project, one: Its, id: string): Project => {
    const on = packs.every().find(({ pack }) => pack.from.id === from.pack?.from?.id)?.pack;
    const its = on && one.packs.find((its) => its.id === on.from.id);
    const taken = on && its ? takeFile(from, on, its.media, id) : from;
    if (taken !== from) return taken;
    const media = { ...one.media };
    // On the timeline a sound is one like any other, whatever it is kept for.
    delete media.cue;
    return addMediaAs(from, one.part ? media : { ...media, name: one.name }, id);
  };
  /** Makes the file of one known by an id, which is that of the project where it has it, or else `fresh`. */
  const prepare = async (one: Its): Promise<{ readonly id: string; readonly fresh: boolean }> => {
    const there = thereOf(one);
    if (there) return { id: there, fresh: false };
    const file = await fileFor(one);
    const id = editor.reserve();
    await ready(id, one.media, file, one.file);
    return { id, fresh: true };
  };
  /**
   * Has the project have the file of one, by that which it has already where there is one, and goes on from there in the same
   * step, unless `onto` gives back what it was given.
   */
  const have = async (
    one: Its,
    onto?: (from: Project, id: string) => Project,
    choose?: (next: Project) => Chosen,
  ): Promise<string | undefined> => {
    const { id, fresh } = await prepare(one);
    if (!fresh && !onto) return id;
    const done = editor.edit((from) => {
      const has = fresh ? into(from, one, id) : from;
      const next = (fresh && has === from) || !onto ? has : onto(has, id);
      return onto && next === has ? from : next;
    }, choose ? { choose } : {}); // prettier-ignore
    if (!done && fresh) forget(id);
    return done ? id : undefined;
  };
  const given = ({ part }: Its, media: string) => ({ media, ...(part ? { part } : {}) });
  /** Puts one at the end of the timeline, or as music under it. */
  const put = async (one: Its): Promise<string> => {
    const empty = one.media.kind === 'sound' ? undefined : firstEmpty(editor.project);
    const onto = (from: Project, id: string) =>
      empty
        ? fill(from, empty.id, id, one.part)
        : one.media.kind === 'sound'
          ? addSound(from, id, one.part)
          : add(from, layerFor({ project: from, chosen: editor.chosen }, { ...one.media, id }), given(one, id));
    if (!(await have(one, onto, (next) => ({ kind: 'item', id: empty?.id ?? idOf(next) })))) return `There is no room for ${one.name}.`; // prettier-ignore
    if (empty) return `${one.name} is where the first empty place was.`;
    // Music goes under all that is there.
    const at = editor.chosen?.kind === 'item' ? findItem(editor.project, editor.chosen.id)?.item.at : 0;
    return `${one.name} is at the ${one.media.kind === 'sound' && !at ? 'start' : 'end'} of the timeline.`;
  };

  /** Has a file, or part of it, be in the library, and says so. `had` is where it lies already. */
  const take = async (
    media: Omit<Media, 'id'>,
    file: Blob,
    {
      had,
      part,
      folder,
      name = '',
      words = '',
    }: {
      had?: KeptFile | undefined;
      part?: Span | undefined;
      folder?: string | undefined;
      name?: string;
      words?: string;
    } = {},
  ): Promise<{ readonly words: string; readonly id?: string }> => {
    if (!store) return { words: NO_STORE };
    await read();
    const lies = had ?? { key: '', size: file.size };
    const same = sameAs(all, media, lies, part);
    if (same?.clip) return { words: `${same.name} is in the library already${same.folder ? `, in ${same.folder}` : ''}.`, id: same.clip }; // prettier-ignore
    if (clips.size >= MOST_CLIPS) return { words: `The library is full, at ${MOST_CLIPS} clips.` };
    // Another part of it may be there, and is all of the file.
    const there = had ?? lyingAs(all, media, lies);
    const clip: Clip = {
      ...clipOf(crypto.randomUUID(), Date.now(), media, part),
      ...{ name: tidied(name), words: tidied(words), ...(folder ? { folder } : {}) },
    };
    let its: KeptFile | undefined;
    try {
      its = there ?? (await store.keep(file));
      await write(clip, its);
    } catch (error) {
      console.warn(error);
      if (its && !there) await store.drop([its]);
      return { words: `${media.name} ${NO_ROOM}` };
    }
    collect();
    render();
    return { words: `${part ? calledOf(clip) : media.name} is in the library.`, id: clip.id };
  };
  const write = async (clip: Clip, file: KeptFile) => {
    await store!.clips.write({ id: clip.id, clip, files: { file } });
    clips.set(clip.id, { clip, file });
  };

  /** One of those for transitions and titles, by where it lies. */
  const use = async (key: string, quiet: boolean): Promise<File | undefined> => {
    const one = all.find(({ file, media }) => file.key === key && media.cue);
    if (!one) return undefined;
    const file = await fileFor(one);
    const now = keeping()?.mediaBy(key);
    if (now && editor.project.media.some(({ id, cue }) => id === now && cue)) return file;
    const id = editor.reserve();
    await ready(id, one.media, file, one.file);
    const change = (from: Project) => putCue(from, { ...one.media, name: one.name }, id);
    if (quiet) editor.amend(change);
    else editor.edit(change);
    if (editor.project.media.some((one) => one.id === id)) return file;
    forget(id);
    return undefined;
  };
  /** Puts in all of a file of clips, and has the video sound by them where there are any for that. */
  const unpack = async (from: File): Promise<string> => {
    if (!store) return NO_STORE;
    let its: Awaited<ReturnType<typeof readClipsFile>>;
    try {
      its = await readClipsFile(from);
    } catch (error) {
      if (error instanceof NotABundle) return `${from.name} could not be opened. ${error.message}`;
      throw error;
    }
    await read();
    const now = Date.now();
    let [fresh, had, sounds] = [0, 0, false];
    let full = '';
    for (const [i, { clip, file }] of its.clips.entries()) {
      const lies = { key: '', size: file.size };
      const same = sameAs(all, clip.media, lies, clip.part);
      sounds ||= !!clip.media.cue;
      if (same?.clip) {
        had++;
        continue;
      }
      if (clips.size >= MOST_CLIPS) {
        full = ` The library is full, at ${MOST_CLIPS} clips.`;
        break;
      }
      const there = lyingAs(all, clip.media, lies);
      let kept: KeptFile | undefined;
      try {
        kept = there ?? (await store.keep(file));
        // In the order of the file, as the newest are listed first.
        const mine = { ...clip, id: crypto.randomUUID(), added: now - i };
        await write(mine, kept);
        // The next may be another part of the same file.
        if (clip.part) collect();
        fresh++;
      } catch (error) {
        console.warn(error);
        if (kept && !there) await store.drop([kept]);
        full = ' The rest could not be kept. There may be no room.';
        break;
      }
    }
    collect();
    render();
    const lost = its.all - its.clips.length;
    if (sounds && !editor.project.cues) {
      const on = (project: Project) => setCues(project, 1);
      // One with nothing in it is still to begin, and begins so.
      if (isBlank(editor.project)) editor.amend(on);
      else editor.edit(on);
    }
    renewed();
    return [
      `${fresh} from ${from.name} ${fresh === 1 ? 'is' : 'are'} in the library.`,
      had ? `${had} ${had === 1 ? 'was' : 'were'} there already.` : '',
      lost ? `${lost} could not be read.` : '',
      full.trim(),
      sounds && editor.project.cues ? 'Transitions and titles have sounds now. Settings, Sounds has how loud they are, and turns them off.' : '',
    ].filter(Boolean).join(' '); // prettier-ignore
  };

  const press = (words: string, what: string, by: () => void) => {
    const one = button(words, by);
    one.setAttribute('aria-label', what);
    return one;
  };
  const rowOf = (key: string) => ([...list.children] as HTMLElement[]).find((row) => row.dataset.clip === key);
  /** The same row once it is made again, for the keyboard to go on from. */
  const back = (key: string) => (rowOf(key)?.querySelector<HTMLElement>('button[data-edit]') ?? box).focus();

  // The folders. One is there for as long as a clip says that it is in it, so there is nothing else of it to be kept.
  const folders = () => {
    const has = foldersIn(all);
    const none = [...empty].filter((name) => !has.some((one) => one.name === name));
    return [...has, ...none.map((name) => ({ name, many: 0 }))];
  };
  const openFolder = (name: string | undefined) => {
    inside = name;
    closeForm();
    searched();
  };
  const inOne = (clip: Clip, folder: string): Clip => {
    const next: { -readonly [K in keyof Clip]: Clip[K] } = { ...clip, folder };
    if (!folder) delete next.folder;
    return next;
  };
  /** Has clips be in a folder, or in none where that is nothing. */
  const moveTo = async (ids: readonly string[], folder: string) => {
    for (const id of ids) {
      const { clip, file } = clips.get(id)!;
      await write(inOne(clip, folder), file);
    }
  };
  const inFolder = (name: string) => [...clips.values()].flatMap(({ clip }) => (clip.folder === name ? [clip.id] : []));
  const closeForm = () => {
    folderForm.replaceChildren();
    folderForm.hidden = true;
  };
  const pressed = () => shelf.querySelector<HTMLElement>('[aria-pressed="true"]');
  /** Asks for the name of a folder, and does something with it. */
  const askName = (now: string, by: (name: string) => Promise<string>, ...more: readonly HTMLElement[]) => {
    let typed = now;
    const done = async () => {
      const others = folders().map(({ name }) => name).filter((name) => name !== now); // prettier-ignore
      const name = folderLike(others, typed);
      if (!name) return 'A folder has to be called something.';
      closeForm();
      const told = name === now ? '' : await by(name);
      pressed()?.focus();
      return told;
    };
    const leave = () => {
      closeForm();
      shelf.querySelector<HTMLElement>(now ? '[data-edit]' : '[data-fresh]')?.focus();
    };
    const row = textRow('Name of the folder', { set: (text) => (typed = text), settle: () => {} });
    row.show(now);
    const input = row.element.querySelector('input')!;
    input.maxLength = LONGEST_FOLDER;
    input.addEventListener('keydown', ({ key }) => {
      if (key === 'Enter') does(done);
      else if (key === 'Escape') leave();
    });
    const keeps = button('Done', () => does(done));
    folderForm.replaceChildren(row.element, group(keeps, button('Cancel', leave), ...more));
    folderForm.hidden = false;
    input.focus();
    input.select();
  };
  /** Another name for the one that is open, or an end of it. */
  const editFolder = () => {
    const name = inside!;
    const sure = press('Remove, and keep its clips', `Remove the folder ${name}, and keep its clips`, () =>
      does(async () => {
        const ids = inFolder(name);
        await moveTo(ids, '');
        empty.delete(name);
        collect();
        openFolder(undefined);
        (pressed() ?? box).focus();
        return ids.length ? `${name} is gone. ${counted(ids.length)} of it ${ids.length === 1 ? 'is' : 'are'} still in the library.` : `${name} is gone.`; // prettier-ignore
      }),
    );
    const out = press('Remove folder', `Remove the folder ${name}`, () => {
      out.replaceWith(sure);
      sure.focus();
    });
    const called = async (next: string) => {
      const ids = inFolder(name);
      await moveTo(ids, next);
      empty.delete(name);
      if (!ids.length) empty.add(next);
      collect();
      openFolder(next);
      return `${name} is ${next} now.`;
    };
    askName(name, called, out);
  };
  const create = () =>
    askName('', (name) => {
      empty.add(name);
      openFolder(name);
      return Promise.resolve('');
    });
  const showFolders = () => {
    const there = folders();
    if (inside !== undefined && !there.some(({ name }) => name === inside)) {
      // The last clip was taken out of the one that is open, which is no reason to be sent out of it.
      empty.add(inside);
      there.push({ name: inside, many: 0 });
    }
    const held = shelf.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset : undefined;
    const one = (name: string, words: string, says: string) => {
      const its = press(words, says, () => openFolder(name || undefined));
      its.dataset.folder = name;
      its.setAttribute('aria-pressed', String((inside ?? '') === name));
      return its;
    };
    const fresh = button('New folder', create);
    fresh.dataset.fresh = '';
    const edits = inside === undefined ? [] : [press('Edit folder', `Edit the folder ${inside}`, editFolder)];
    for (const one of edits) one.dataset.edit = '';
    shelf.replaceChildren(
      ...(there.length ? [one('', 'All clips', 'All clips')] : []),
      ...there.map(({ name, many }) => one(name, many ? `${name} ${many}` : name, `${name}, ${counted(many)}`)),
      ...edits,
      fresh,
    );
    shelf.hidden = !store;
    if (held)
      ([...shelf.children] as HTMLElement[])
        .find(
          ({ dataset: { folder, fresh, edit } }) =>
            folder === held.folder && fresh === held.fresh && edit === held.edit,
        )
        ?.focus();
  };

  /** What it is called and found by, under it. */
  const words = (one: Its, row: HTMLElement) => {
    const held = clips.get(one.clip!);
    if (!held) return;
    const now = { name: one.name, words: one.words, folder: one.folder ?? '' };
    const inNow = () =>
      folderLike(
        folders().map(({ name }) => name),
        now.folder,
      );
    const changed = () => tidied(now.name) !== one.name || tidied(now.words) !== one.words || inNow() !== (one.folder ?? ''); // prettier-ignore
    const done = async () => {
      // One that is called nothing goes by its file again.
      const was = held.clip.folder;
      const own = calledOf({ ...held.clip, name: '' });
      const name = tidied(now.name) === own ? '' : tidied(now.name);
      const folder = inNow();
      const clip = inOne({ ...held.clip, name, words: tidied(now.words) }, folder);
      const does = changed();
      if (does) {
        await write(clip, held.file);
        collect();
      }
      render();
      back(keyOf(one));
      if (!does) return '';
      return folder && folder !== was ? `${calledOf(clip)} is in ${folder}.` : `${calledOf(clip)} was changed.`;
    };
    const away = async () => {
      await store!.clips.remove(one.clip!);
      clips.delete(one.clip!);
      collect();
      render();
      box.focus();
      const still = one.packs.length ? ' It is still in its pack.' : '';
      return `${one.name} is out of the library. Videos that have it keep it.${still}`;
    };
    const form = document.createElement('div');
    form.className = 'words';
    const known = document.createElement('datalist');
    known.id = 'folders-known';
    known.append(...folders().map(({ name }) => new Option(name, name)));
    const LABELS = { name: 'Name', words: 'Other words to find it by', folder: 'Folder' };
    const rows = (['name', 'words', 'folder'] as const).map((key) => {
      const its = textRow(LABELS[key], {
        set: (text) => (now[key] = text),
        settle: () => {},
      });
      its.show(now[key]);
      const typed = its.element.querySelector('input')!;
      typed.maxLength = key === 'folder' ? LONGEST_FOLDER : LONGEST_CLIP_WORDS;
      if (key === 'folder') typed.setAttribute('list', known.id);
      typed.addEventListener('keydown', ({ key }) => {
        if (key === 'Enter') does(done);
        else if (key === 'Escape') {
          render();
          back(keyOf(one));
        }
      });
      return its.element;
    });
    const sure = press('Delete for good', `Take ${one.name} out of the library for good`, () => does(away));
    const out = press('Remove', `Take ${one.name} out of the library`, () => {
      out.replaceWith(sure);
      sure.focus();
    });
    form.append(
      ...rows,
      known,
      group(
        button('Done', () => does(done)),
        out,
      ),
    );
    row.append(form);
    form.querySelector('input')!.focus();
  };

  /**
   * One that is dragged, onto the timeline or onto a folder. Its file is only fetched once it is over the timeline, which goes on
   * if it is let go of before that is done. All of it is one step back.
   */
  const dragged = (one: Its, canvas: HTMLCanvasElement, down: PointerEvent) => {
    if (down.button || down.pointerType !== 'mouse') return;
    down.preventDefault();
    canvas.setPointerCapture(down.pointerId);
    const { media, part } = one;
    const lasts = media.kind === 'image' ? 120 : Math.floor((part ? part.to - part.from : media.lasts) / PARTS);
    let moving = false;
    let over: { readonly layer: string; readonly frame: number } | undefined;
    /** Whether it is over a layer of the other kind. */
    let amiss = false;
    let folder: HTMLElement | undefined;
    let its: { readonly id: string; readonly fresh: boolean } | undefined;
    let drag: Drag | undefined;
    let asked = false;
    /** Whether there is room for it where it is now. */
    let fits = false;
    let state: 'held' | 'let go' | 'called off' = 'held';
    const put = (from: Project): Project => {
      fits = false;
      if (!over || !its) return from;
      const has = its.fresh ? into(from, one, its.id) : from;
      if (its.fresh && has === from) return from;
      place = placeOn(has, over.layer, over.frame)?.id;
      const next = place === undefined ? add(has, over.layer, given(one, its.id), timeline.near(over.frame, lasts)) : fill(has, place, its.id, part); // prettier-ignore
      fits = next !== has;
      return fits ? next : from;
    };
    const told = (done: boolean) => {
      if (!done && its?.fresh) forget(its.id);
      return done ? `${one.name} is on the timeline.` : over ? `There is no room for ${one.name} there.` : '';
    };
    let place: string | undefined;
    const chosen = (next: Project) => ({ kind: 'item', id: place ?? idOf(next) }) as const;
    const fetch = () => {
      if (asked) return;
      asked = true;
      does(async () => {
        const got = await prepare(one).catch(wrong);
        if (typeof got === 'string') return got;
        its = got;
        if (state === 'called off') return told(false);
        if (state === 'let go') return told(editor.edit(put, { choose: chosen }));
        drag = editor.drag();
        drag.to(put);
        return '';
      });
    };
    const move = ({ clientX, clientY }: PointerEvent) => {
      moving ||= Math.hypot(clientX - down.clientX, clientY - down.clientY) >= DRAGS;
      if (!moving) return;
      const to = timeline.under(clientX, clientY);
      const layer = to && editor.project.layers.find(({ id }) => id === to.layer);
      over = layer && (layer.kind === 'sound' ? media.heard : media.kind !== 'sound') ? to : undefined;
      amiss = !!layer && !over;
      if (over) fetch();
      drag?.to(put);
      const under = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>('#folders [data-folder]');
      if (under === folder) return;
      folder?.classList.remove('over');
      folder = under ?? undefined;
      folder?.classList.add('over');
    };
    const ends = new AbortController();
    const end = (how: typeof state) => () => {
      if (state !== 'held') return;
      state = how;
      ends.abort();
      folder?.classList.remove('over');
      if (how === 'called off') {
        over = undefined;
        drag?.cancel();
        if (its) told(false);
        return;
      }
      if (folder) {
        const name = folder.dataset.folder!;
        does(() => shelve(one, name));
      }
      if (amiss) said.textContent = `${one.name} goes on a ${media.kind === 'sound' ? 'sound' : 'picture'} layer.`;
      if (!drag) return;
      const done = !!over && fits;
      drag.end();
      if (done) editor.choose(chosen(editor.project));
      const words = told(done);
      if (words) said.textContent = words;
    };
    const { signal } = ends;
    canvas.addEventListener('pointermove', move, { signal });
    canvas.addEventListener('pointerup', end('let go'), { signal });
    canvas.addEventListener('pointercancel', end('called off'), { signal });
    // The list may be made again meanwhile, as files come in, and its picture is gone then.
    window.addEventListener('lostpointercapture', end('called off'), { signal });
    window.addEventListener('keydown', ({ key }) => key === 'Escape' && end('called off')(), { signal });
  };
  /** Has one be in a folder, or in none. One that only a pack has is kept in it. */
  const shelve = async (one: Its, folder: string): Promise<string> => {
    if ((one.folder ?? '') === folder) return '';
    if (one.clip) {
      await moveTo([one.clip], folder);
      collect();
      render();
      return folder ? `${one.name} is in ${folder}.` : `${one.name} is in no folder.`;
    }
    if (!folder) return '';
    const its = await fileFor(one).catch(wrong);
    if (typeof its === 'string') return its;
    const { words, id } = await take(one.media, its, { had: one.file, folder });
    return id ? `${one.name} is in ${folder}.` : words;
  };

  const make = (one: Its): HTMLElement => {
    const { name, media, file, part } = one;
    const key = keyOf(one);
    const [row, canvas, called, about] = [document.createElement('li'), document.createElement('canvas'), document.createElement('span'), document.createElement('span')]; // prettier-ignore
    [canvas.width, canvas.height] = [192, 108];
    canvas.setAttribute('aria-hidden', 'true');
    [called.className, about.className, row.dataset.clip] = ['name', 'soft', key];
    called.textContent = called.title = name;
    const what = [
      media.kind === 'image'
        ? 'Picture'
        : part
          ? `${lasting((part.to - part.from) / PARTS)} of ${lasting(media.lasts / PARTS)}`
          : lasting(media.lasts / PARTS),
      shapeOf(media),
    ];
    const where = one.packs.length ? `In ${one.packs.map(({ name }) => name).join(' and ')}` : '';
    const effect = media.cue && (isCue(media.cue.of) ? CUES[media.cue.of] : media.cue.of);
    if (effect) what.push(`for ${effect}`);
    about.textContent = [what.filter(Boolean).join(', '), one.words, where].filter(Boolean).join('. ');
    const plays = press('Play', `Play ${name}`, () => {
      if (plays.textContent === 'Stop') stop();
      else does(async () => play(one, row, plays).then(() => '', wrong));
    });
    const edits = press('Edit', `Edit ${name}`, () => {
      const open = row.querySelector('.words');
      if (open) open.remove();
      else words(one, row);
    });
    edits.dataset.edit = '';
    const keeps = press('Keep', `Keep ${name} in the library`, () =>
      does(async () => {
        const its = await fileFor(one).catch(wrong);
        if (typeof its === 'string') return its;
        const { words, id } = await take(media, its, { had: file, folder: inside });
        back(id ?? key);
        return words;
      }),
    );
    keeps.title = 'Keeps it in the library, whatever becomes of its pack';
    const uses = press('Use', `Use ${name} in this video`, () =>
      does(async () => {
        if (!(await use(file.key, false).catch(wrong))) return `There is no room for ${name}.`;
        editor.edit((from) => (from.cues ? from : setCues(from, 1)));
        return `${name} is what ${effect} sounds like in this video.`;
      }),
    );
    const adds = press('Add', `Add ${name} to the timeline`, () =>
      does(async () => {
        const words = await put(one).catch(wrong);
        say(words);
        return words;
      }),
    );
    row.append(canvas, called, about, group(effect ? uses : adds, ...(media.kind === 'image' ? [] : [plays]), one.clip ? edits : keeps)); // prettier-ignore
    canvases.set(key, canvas);
    draw(key, canvas);
    canvas.addEventListener('pointerdown', (event) => dragged(one, canvas, event));
    seen.observe(row);
    return row;
  };
  /** What is wrong with a file is said, and anything else is not known here. */
  const wrong = (error: unknown): string => {
    if (error instanceof Unreadable) return error.message;
    throw error;
  };

  const none = (within: number): string => {
    if (!store) return NO_STORE;
    if (!all.length)
      return 'Nothing is in the library yet. Put files in it here, or press Keep beside one of this video.';
    if (inside === undefined) return 'Nothing in the library is like that.';
    return within ? `Nothing in ${inside} is like that.` : `Nothing is in ${inside} yet. Put files in it here, or drag a clip onto its name. Edit beside a clip has its folder too.`; // prettier-ignore
  };
  /** The list as it is searched now. It is made again whole, as it is never long. */
  const render = () => {
    if (panel.hidden) return 0;
    stop();
    seen.disconnect();
    canvases.clear();
    showFolders();
    const within = inside === undefined ? all : all.filter(({ folder }) => folder === inside);
    const found = seek(within, box.value, kind);
    list.replaceChildren(...found.slice(0, most).map(make));
    more.hidden = found.length <= most;
    said.textContent = found.length ? '' : none(within.length);
    return found.length;
  };
  const searched = () => {
    most = PAGE;
    const count = render();
    if (count) say(`${count} found`);
  };
  box.addEventListener('input', searched);
  for (const one of kinds)
    one.addEventListener('click', () => {
      kind = (one.dataset.kind || undefined) as typeof kind;
      for (const other of kinds) other.setAttribute('aria-pressed', String(other === one));
      searched();
    });
  more.addEventListener('click', () => {
    const next = most;
    most += PAGE;
    render();
    list.children[next]?.querySelector('button')?.focus();
  });
  input.addEventListener('change', () => {
    const chosen = [...(input.files ?? [])];
    input.value = '';
    if (!chosen.length) return;
    does(async () => {
      if (!store) return NO_STORE;
      const told: string[] = [];
      for (const [i, file] of chosen.entries()) {
        said.textContent = `Reading ${i + 1} of ${chosen.length}…`;
        try {
          if (isClips(file)) {
            told.push(await unpack(file));
            continue;
          }
          const media = await look(file);
          if (media.kind === 'font') throw new Unreadable(`${file.name} is a font, which is for a pack.`);
          told.push((await take(media, file, { folder: inside })).words);
        } catch (error) {
          told.push(wrong(error));
        }
      }
      const well = told.filter((words) => words.endsWith(' is in the library.')).length;
      // One by one it would be a long list of what went as it should.
      return well > 1 ? [`${well} are in the library.`, ...told.filter((words) => !words.endsWith(' is in the library.'))].join(' ') : told.join(' '); // prettier-ignore
    });
  });

  return {
    async all() {
      await after(read);
      return all;
    },
    bring: (key) =>
      after(async () => {
        const one = all.find(({ file }) => file.key === key);
        return one && have(one);
      }),
    async open(is) {
      if (is === !panel.hidden) return;
      panel.hidden = !is;
      find('this-video').hidden = is;
      find('to-library').setAttribute('aria-pressed', String(is));
      find('these').setAttribute('aria-pressed', String(!is));
      if (!is) return stop();
      await after(read);
      render();
    },
    show() {
      if (panel.hidden || made === packed()) return;
      collect();
      render();
    },
    keep: (media, part) =>
      after(async () => {
        const file = fileOf(media.id);
        if (!file) return `${media.name} is not here.`;
        return (await take(media, file, { had: await keeping()?.copyOf(media.id), part })).words;
      }),
    put: (media, file, called) =>
      after(async () => {
        const { words } = await take(media, file, called);
        renewed();
        return words;
      }),
    async effects() {
      await after(read);
      return all.filter(({ media }) => media.cue).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })); // prettier-ignore
    },
    use: (key, quiet) => after(() => use(key, quiet)),
    unpack: (file) => after(() => unpack(file)),
    quiet: () => stop(),
  };
}
