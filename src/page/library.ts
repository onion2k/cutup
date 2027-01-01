/**
 * The library on the page: a view of the panel of files, with what is kept for any video and the clips of all packs in one
 * list that is searched. Its code is fetched only once it is wanted. What it says of a clip is read anew each time that it is
 * opened, as another tab may have changed it.
 */
import { add, addMediaAs, findItem, idOf } from '../core/edits';
import { clipOf, gather, LONGEST_CLIP_WORDS, MOST_CLIPS, readClip, sameAs, seek, shapeOf, tidied, type Clip, type Found } from '../core/library'; // prettier-ignore
import { PARTS, type Media, type Project } from '../core/project';
import { addSound } from '../core/tools';
import { cover, layerFor } from './bin';
import { isCue, putCue, setCues, CUES } from '../core/cues';
import { readClipsFile } from './bundle';
import type { Chosen } from './choosing';
import type { Editor } from './editor';
import { Unreadable } from './files';
import type { Keeping } from './keeping';
import { isBlank, keptFile, NotABundle, type KeptFile } from './kept';
import type { Packs } from './packs';
import { button, group, textRow } from './rows';
import { lasting } from './scale';
import type { Store } from './store';
import { createThumbs } from './thumbs';

export interface Library {
  /** Puts it in the place of the files of the video, or those back. */
  open(is: boolean): Promise<void>;
  /** All there is in it, and in every pack, each by where its file lies. */
  all(): Promise<readonly Found<KeptFile>[]>;
  /** Has the project have the file of one, on no layer, and gives the id of it, or nothing where there is no room. */
  bring(key: string): Promise<string | undefined>;
  /** Shows what packs have been brought or let go of since. */
  show(): void;
  /** Keeps a file of the project, and gives what there is to say of that. */
  keep(media: Media): Promise<string>;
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
  /** Told once there are others in it. */
  readonly more: () => void;
}): Library {
  const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const [panel, list, said, more] = [find('library'), find('library-clips'), find('library-said'), find('library-more')]; // prettier-ignore
  const [box, input] = [find<HTMLInputElement>('seek'), find<HTMLInputElement>('library-files')];
  const kinds = [...find('kinds').querySelectorAll('button')];

  let clips = new Map<string, { readonly clip: Clip; readonly file: KeptFile }>();
  let all: readonly Its[] = [];
  let kind: Media['kind'] | undefined;
  let most = PAGE;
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

  // The small pictures, each made as it comes in sight. One is known by where its file lies.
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
      const one = isIntersecting && all.find(({ file }) => file.key === (target as HTMLElement).dataset.file);
      if (!one) continue;
      seen.unobserve(target);
      const { key } = one.file;
      if (files.has(key) || one.media.kind === 'sound') continue;
      fileFor(one)
        .then((file) => {
          files.set(key, file);
          thumbs.want({ ...one.media, id: key });
        })
        // One with no picture is shown plain, and says that it is gone once it is wanted.
        .catch(() => undefined);
    }
  });

  let stop = () => {};
  const play = async (one: Its, row: HTMLElement, by: HTMLButtonElement) => {
    const file = await fileFor(one);
    // It was looked for elsewhere meanwhile, or another was pressed.
    if (!row.isConnected) return;
    stop();
    hush();
    const player = document.createElement(one.media.kind === 'sound' ? 'audio' : 'video');
    const url = URL.createObjectURL(file);
    Object.assign(player, { controls: true, autoplay: true, src: url });
    if (player instanceof HTMLVideoElement) player.playsInline = true;
    player.setAttribute('aria-label', one.name);
    const name = (does: string) => {
      by.textContent = does;
      by.setAttribute('aria-label', `${does} ${one.name}`);
    };
    row.append(player);
    name('Stop');
    stop = () => {
      stop = () => {};
      player.pause();
      player.removeAttribute('src');
      player.load();
      player.remove();
      URL.revokeObjectURL(url);
      name('Play');
    };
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
    // prettier-ignore
    const its = one.packs.find(({ id }) => id === editor.project.pack?.from?.id);
    let there = keeping()?.mediaBy(one.file.key);
    // As a pack that is on has its clips by an account of its own.
    if (!there && its) there = await packs.take(its.media);
    const more = choose ? { choose } : {};
    if (there) {
      const id = there;
      return !onto || editor.edit((from) => onto(from, id), more) ? id : undefined;
    }
    const file = await fileFor(one);
    const id = editor.reserve();
    await ready(id, one.media, file, one.file);
    const done = editor.edit((from) => {
      const has = addMediaAs(from, { ...one.media, name: one.name }, id);
      const next = has === from || !onto ? has : onto(has, id);
      return onto && next === has ? from : next;
    }, more); // prettier-ignore
    if (!done) forget(id);
    return done ? id : undefined;
  };
  /** Puts one at the end of the timeline, or as music under it. */
  const put = async (one: Its): Promise<string> => {
    const onto = (from: Project, id: string) =>
      one.media.kind === 'sound'
        ? addSound(from, id)
        : add(from, layerFor({ project: from, chosen: editor.chosen }, { ...one.media, id }), { media: id });
    if (!(await have(one, onto, (next) => ({ kind: 'item', id: idOf(next) })))) return `There is no room for ${one.name}.`; // prettier-ignore
    // Music goes under all that is there.
    const at = editor.chosen?.kind === 'item' ? findItem(editor.project, editor.chosen.id)?.item.at : 0;
    return `${one.name} is at the ${one.media.kind === 'sound' && !at ? 'start' : 'end'} of the timeline.`;
  };

  /** Has a file be in the library, and says so. `had` is where it lies already. */
  const take = async (
    media: Omit<Media, 'id'>,
    file: Blob,
    had?: KeptFile,
    called = { name: '', words: '' },
  ): Promise<string> => {
    if (!store) return NO_STORE;
    await read();
    const same = sameAs(all, media, had ?? { key: '', size: file.size });
    if (same?.clip) return `${same.name} is in the library already.`;
    if (clips.size >= MOST_CLIPS) return `The library is full, at ${MOST_CLIPS} clips.`;
    const there = had ?? same?.file;
    let its: KeptFile | undefined;
    try {
      its = there ?? (await store.keep(file));
      const clip = {
        ...clipOf(crypto.randomUUID(), Date.now(), media),
        name: tidied(called.name),
        words: tidied(called.words),
      };
      await store.clips.write({ id: clip.id, clip, files: { file: its } });
      clips.set(clip.id, { clip, file: its });
    } catch (error) {
      console.warn(error);
      if (its && !there) await store.drop([its]);
      return `${media.name} ${NO_ROOM}`;
    }
    collect();
    render();
    return `${media.name} is in the library.`;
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
      const same = sameAs(all, clip.media, { key: '', size: file.size });
      sounds ||= !!clip.media.cue;
      if (same?.clip) {
        had++;
        continue;
      }
      if (clips.size >= MOST_CLIPS) {
        full = ` The library is full, at ${MOST_CLIPS} clips.`;
        break;
      }
      let kept: KeptFile | undefined;
      try {
        kept = same?.file ?? (await store.keep(file));
        // In the order of the file, as the newest are listed first.
        const mine = { ...clip, id: crypto.randomUUID(), added: now - i };
        await store.clips.write({ id: mine.id, clip: mine, files: { file: kept } });
        clips.set(mine.id, { clip: mine, file: kept });
        fresh++;
      } catch (error) {
        console.warn(error);
        if (kept && !same) await store.drop([kept]);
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
  /** The same row once it is made again, for the keyboard to go on from. */
  const back = (key: string) =>
    ([...list.children].find((row) => (row as HTMLElement).dataset.file === key)?.querySelector<HTMLElement>('button[data-edit]') ?? box).focus(); // prettier-ignore

  /** What it is called and found by, under it. */
  const words = (one: Its, row: HTMLElement) => {
    const held = clips.get(one.clip!);
    if (!held) return;
    const now = { name: one.name, words: one.words };
    const changed = () => tidied(now.name) !== one.name || tidied(now.words) !== one.words;
    const done = async () => {
      // One that is called nothing goes by its file again.
      const name = tidied(now.name) === one.media.name ? '' : tidied(now.name);
      const clip = { ...held.clip, name, words: tidied(now.words) };
      if (changed()) {
        await store!.clips.write({ id: clip.id, clip, files: { file: held.file } });
        clips.set(clip.id, { clip, file: held.file });
        collect();
      }
      render();
      back(one.file.key);
      return changed() ? `${clip.name || clip.media.name} was changed.` : '';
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
    const rows = (['name', 'words'] as const).map((key) => {
      const its = textRow(key === 'name' ? 'Name' : 'Other words to find it by', {
        set: (text) => (now[key] = text),
        settle: () => {},
      });
      its.show(now[key]);
      const typed = its.element.querySelector('input')!;
      typed.maxLength = LONGEST_CLIP_WORDS;
      typed.addEventListener('keydown', ({ key }) => {
        if (key === 'Enter') does(done);
        else if (key === 'Escape') {
          render();
          back(one.file.key);
        }
      });
      return its.element;
    });
    const sure = press('Delete for good', `Take ${one.name} out of the library for good`, () => does(away));
    const out = press('Remove', `Take ${one.name} out of the library`, () => {
      out.replaceWith(sure);
      sure.focus();
    });
    form.append(...rows, group(button('Done', () => does(done)), out)); // prettier-ignore
    row.append(form);
    form.querySelector('input')!.focus();
  };

  const make = (one: Its): HTMLElement => {
    const { name, media, file } = one;
    const [row, canvas, called, about] = [document.createElement('li'), document.createElement('canvas'), document.createElement('span'), document.createElement('span')]; // prettier-ignore
    [canvas.width, canvas.height] = [192, 108];
    canvas.setAttribute('aria-hidden', 'true');
    [called.className, about.className, row.dataset.file] = ['name', 'soft', file.key];
    called.textContent = called.title = name;
    const what = [media.kind === 'image' ? 'Picture' : lasting(media.lasts / PARTS), shapeOf(media)];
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
        const words = await fileFor(one).then((its) => take(media, its, file), wrong);
        back(file.key);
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
    canvases.set(file.key, canvas);
    draw(file.key, canvas);
    seen.observe(row);
    return row;
  };
  /** What is wrong with a file is said, and anything else is not known here. */
  const wrong = (error: unknown): string => {
    if (error instanceof Unreadable) return error.message;
    throw error;
  };

  /** The list as it is searched now. It is made again whole, as it is never long. */
  const render = () => {
    if (panel.hidden) return 0;
    stop();
    seen.disconnect();
    canvases.clear();
    const found = seek(all, box.value, kind);
    list.replaceChildren(...found.slice(0, most).map(make));
    more.hidden = found.length <= most;
    said.textContent = found.length ? '' : all.length ? 'Nothing in the library is like that.' : store ? 'Nothing is in the library yet. Put files in it here, or press Keep beside one of this video.' : NO_STORE; // prettier-ignore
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
          told.push(await take(media, file));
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
    keep: (media) =>
      after(async () => {
        const file = fileOf(media.id);
        if (!file) return `${media.name} is not here.`;
        return take(media, file, await keeping()?.copyOf(media.id));
      }),
    put: (media, file, called) =>
      after(async () => {
        const said = await take(media, file, undefined, called);
        renewed();
        return said;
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
