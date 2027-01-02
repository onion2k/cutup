/**
 * The packs: the list of them, putting one on, and the clips of the one that is. It is fetched only once it is wanted, so
 * that whoever has no pack does not wait for it. A project has a copy of what its pack says, and only the clips are had
 * from the pack that is kept.
 */
import { alike } from '../core/alike';
import { kept, neededBy, takeFile, takeOff, wear } from '../core/dress';
import { add, idOf } from '../core/edits';
import { addFile, madeAgain, newPack, setPlan } from '../core/packing';
import { hadFrom, nextId, type Packed } from '../core/pack';
import { PARTS, type Media, type Project } from '../core/project';
import { readPack, writePack } from '../core/reading';
import { EFFECTS } from '../draw/effects';
import { TRANSITIONS } from '../draw/transitions';
import { lookFile } from '../looks/files';
import { LOOKS, type Ready } from '../looks/looks';
import type { Across } from './across';
import { layerFor } from './bin';
import { readPackFile, writePackFile } from './bundle';
import type { Editor } from './editor';
import type { Keeping } from './keeping';
import type { Looks } from './looks';
import type { PackMaker } from './packmaker';
import { fileNameOf, NotABundle, typeOf, type KeptFile } from './kept';
import { button, group } from './rows';
import { lasting } from './scale';
import type { Store } from './store';

export interface Packs {
  /** Reads what is kept. Nothing else is to be asked before. */
  begin(): Promise<void>;
  open(): void;
  /** Keeps one that came as a file, and has the project wear it. */
  bring(file: File): Promise<string>;
  /** The project, wearing the pack of this id, for one to begin with. Nothing where that is not kept here any more. */
  worn(project: Project, id: string): Promise<Project | undefined>;
  /** Those of these files of a project that came with the pack it has on, out of that pack, by their ids in the project. */
  found(project: Project, lost: readonly string[]): Promise<ReadonlyMap<string, { readonly file: File; readonly had: KeptFile | undefined }>>; // prettier-ignore
  /** Has the project wear the one of this id, and says what is not in it. With `all`, its transitions and how long they take go on what is there too, in the same step. */
  use(id: string, all?: boolean): Promise<string>;
  /** Shows the pack that is worn, beside the files. */
  show(): void;
  /** The images of the pack that is worn, by their ids there. */
  pictures(): readonly { readonly id: string; readonly name: string }[];
  /** Has the project have a file of the pack, and gives the id of it, or nothing where it is not to be had. */
  take(id: string): Promise<string | undefined>;
  /** What the pack that is worn is called, where it is kept here, so that something can be put in it. */
  wears(): string | undefined;
  /** Puts a file in it, for every video with that pack, and gives what there is to say of that. */
  put(media: Omit<Media, 'id'>, file: File): Promise<string>;
  /** All that are kept, with where the files of each are. */
  every(): readonly { readonly pack: Packed; readonly files: Readonly<Record<string, KeptFile>> }[];
  /** The looks that come with Cutup and were never put on, which `use` knows by their ids too. */
  looks(): readonly Packed[];
  /** Whether a file of the project is among the clips on show here, and so need not be listed twice. */
  lists(media: string): boolean;
  /** Whether one is being made that is not kept yet, or is being put on many videos. */
  readonly risky: boolean;
}
interface Held {
  readonly pack: Packed;
  /** Those that are kept, and those that this page has in hand. */
  readonly kept: Readonly<Record<string, KeptFile>>;
  readonly files: ReadonlyMap<string, File>;
}

export function createPacks({
  store,
  editor,
  keeping,
  fileOf,
  ready,
  look,
  download,
  tell,
  say,
  changed,
}: {
  readonly store: Store | undefined;
  readonly editor: Editor;
  readonly keeping: () => Keeping | undefined;
  readonly fileOf: (media: string) => File | undefined;
  /** Makes a file known everywhere by the id it is to have, before the project has it. */
  readonly ready: (id: string, media: Media, file: File, had: KeptFile | undefined) => Promise<void>;
  /** What there is to know of a file, or `Unreadable`. */
  readonly look: (file: File) => Promise<Omit<Media, 'id'>>;
  readonly download: (file: Blob, name: string) => void;
  readonly tell: (words: string) => void;
  readonly say: (words: string) => void;
  /** Told as one came, was kept again or went, for whoever else shows them. */
  readonly changed: () => void;
}): Packs {
  const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const [dialog, list, said, clips] = [find<HTMLDialogElement>('packing'), find('all-packs'), find('packs-said'), find('clips')]; // prettier-ignore
  const [worn, update, input] = [find('worn'), find<HTMLButtonElement>('update'), find<HTMLInputElement>('pack-file')];
  const all = new Map<string, Held>();
  const mine = (): Held | undefined => all.get(editor.project.pack?.from?.id ?? '');
  const [planned, keeps] = [find('plan-of'), find<HTMLButtonElement>('keep-plan')];
  let busy = false;
  let urls: string[] = [];
  let shown: Held | undefined;
  /** What the list was last made of, and which of those was on. */
  let listed: readonly (Held | undefined)[] = [];

  const does = async (words: string, work: () => Promise<unknown>) => {
    if (busy) return;
    busy = true;
    said.textContent = words;
    try {
      await work();
      if (said.textContent === words) said.textContent = '';
    } catch (error) {
      if (!(error instanceof NotABundle)) console.warn(error);
      said.textContent = error instanceof NotABundle ? error.message : 'That could not be done. There may be no room.';
      tell(said.textContent);
    }
    busy = false;
  };
  const file = async ({ kept, files, pack }: Held, id: string): Promise<File | undefined> =>
    files.get(id) ?? (kept[id] && (await store?.file(kept[id], pack.media.find((one) => one.id === id)?.name ?? '')));

  /** Has these files of a pack at hand by ids of the project's, but those it has already, and says which are not here. */
  const reach = async (held: Held, wanted: readonly string[]) => {
    const [ids, missing]: [Record<string, string>, string[]] = [{}, []];
    const had = hadFrom(editor.project, held.pack.from.id);
    for (const id of wanted) {
      if (had[id]) continue;
      const media = held.pack.media.find((one) => one.id === id)!;
      const its = await file(held, id);
      if (!its) {
        missing.push(media.name);
        continue;
      }
      const as = editor.reserve();
      await ready(as, media, its, held.kept[id]);
      ids[id] = as;
    }
    return { ids, missing };
  };
  const use = async (held: Held, more: readonly string[] = []) => {
    const { pack } = held;
    const { ids, missing } = await reach(held, neededBy(pack));
    editor.edit((from) => wear(from, pack, ids));
    const unknown = [
      ...(pack.transitions ?? []).filter(({ id }) => !TRANSITIONS.has(id)),
      ...(pack.effects ?? []).filter(({ id }) => !EFFECTS.has(id)),
    ].map(({ id }) => id);
    const words = [
      `${pack.from.name || 'The pack'} is on.`,
      ...more,
      missing.length ? `${missing.join(', ')} is not in it.` : '',
      unknown.length ? `${unknown.join(', ')} is not known here.` : '',
    ];
    const said = words.filter(Boolean).join(' ');
    tell(said);
    dialog.close();
    return said;
  };
  /** Puts one on with all that comes with it on what is there already, and says if anything came of it. */
  const putOn = async (held: Held, joins: boolean) => {
    const { ids } = await reach(held, neededBy(held.pack));
    const was = keeping()?.asItIs();
    const done = editor.edit((from) => alike(from, held.pack, ids, { joins }).project);
    if (done && was) keeping()?.putOn(was);
    return done;
  };
  /** Keeps a pack, with copies of those of its files that are new. */
  const keep = async (pack: Packed, files: ReadonlyMap<string, File>, had: Readonly<Record<string, KeptFile>> = {}) => {
    const its: Record<string, KeptFile> = Object.fromEntries(Object.entries(had).filter(([id]) => pack.media.some((one) => one.id === id))); // prettier-ignore
    const fresh: KeptFile[] = [];
    if (store) {
      try {
        for (const [id, one] of files) if (!its[id]) fresh.push((its[id] = await store.keep(one)));
        await store.packs.write({ id: pack.from.id, pack: writePack(pack), files: its });
      } catch (error) {
        await store.drop(fresh);
        throw error;
      }
    }
    const held: Held = { pack, kept: its, files: store ? new Map() : files };
    all.set(pack.from.id, held);
    changed();
    return held;
  };

  const take = async (id: string): Promise<string | undefined> => {
    const held = mine();
    if (!held) return undefined;
    const { ids } = await reach(held, [id]);
    const as = ids[id];
    if (as) editor.edit((from) => takeFile(from, held.pack, id, as));
    return hadFrom(editor.project, held.pack.from.id)[id];
  };
  const addClip = (media: Media) =>
    does('', async () => {
      const layer = layerFor(editor, media);
      const its = await take(media.id);
      const done = its && editor.edit((from) => add(from, layer, { media: its }), { choose: (next) => ({ kind: 'item', id: idOf(next) }) }); // prettier-ignore
      say(done ? `${media.name} is at the end` : `${media.name} could not be added.`);
    });
  const exported = async (held: Held) => {
    const files = new Map<string, File>();
    for (const { id } of held.pack.media) {
      const its = await file(held, id);
      if (its) files.set(id, its);
    }
    const name = fileNameOf(held.pack.from.name || 'Pack', 'cutuppack');
    download(await writePackFile(held.pack, (id) => files.get(id)), name);
    said.textContent = `Exported as ${name}.`;
  };
  /** The words, colours and fonts of the project, for the videos to come. */
  const settle = async (held: Held) => {
    const { pack, files } = kept(editor.project, held.pack);
    const its = new Map([...held.files, ...Object.entries(files).flatMap(([id, media]) => (fileOf(media) ? [[id, fileOf(media)!] as const] : []))]); // prettier-ignore
    const next = await keep(pack, its, held.kept);
    editor.edit((from) => wear(from, next.pack, files));
    show();
    said.textContent = `${pack.from.name} has the words, colours, fonts and plan of this project now.`;
  };

  /** Has a pack be as it was made again, and the project know that there is nothing new to it in that. */
  const keepAgain = async (held: Held, next: Packed, files: ReadonlyMap<string, File> = held.files) => {
    const pack = madeAgain(next);
    const was = held.pack.from.made;
    await keep(pack, files, held.kept);
    // One on an older copy has more to come, and goes on saying so.
    editor.amend((from) => {
      const its = from.pack?.from;
      if (!from.pack || its?.id !== pack.from.id || its.made !== was) return from;
      return { ...from, pack: { ...from.pack, from: { ...its, made: pack.from.made } } };
    });
    show();
    return pack;
  };
  /** The plan of the project, for every video with the pack. All else of both stays as it is. */
  const keepPlan = async (held: Held) => {
    const pack = await keepAgain(held, setPlan(held.pack, editor.project.pack?.plan));
    find('settings-said').textContent = `${pack.from.name || 'The pack'} has this plan now, for every new video with it. Those you have get it by Update.`; // prettier-ignore
  };

  /** A look that comes with Cutup, as one of the packs. It is kept once it is first put on, and from then on is as any other. */
  const heldOf = async ({ pack }: Ready): Promise<Held> => {
    const had = all.get(pack.from.id);
    if (had) return had;
    const files = await Promise.all(pack.media.map(async ({ id, name }) => [id, await lookFile(name)] as const));
    return keep(pack, new Map(files));
  };
  const heldBy = async (id: string): Promise<Held | undefined> => {
    const look = LOOKS.find(({ pack }) => pack.from.id === id);
    return look ? heldOf(look) : all.get(id);
  };
  /** They are drawn only once the window is open. */
  let looks: Looks | undefined;
  let looking: Promise<Looks> | undefined;
  const showLooks = async () => {
    looks = await (looking ??= import('./looks').then(({ createLooks }) =>
      createLooks(find('looks'), LOOKS, {
        packOf: ({ pack }) => all.get(pack.from.id)?.pack ?? pack,
        fileOf: async (pack, id) => {
          const held = all.get(pack.from.id);
          return held ? file(held, id) : lookFile(pack.media.find((one) => one.id === id)!.name);
        },
        use: (look) => void does('Opening…', async () => use(await heldOf(look))),
      }),
    ));
    looks.show(editor.project.pack?.from?.id);
  };

  /** The page to make one on is fetched only now. */
  let maker: PackMaker | undefined;
  let making: Promise<PackMaker> | undefined;
  const make = async (held: Held | undefined) => {
    maker = await (making ??= import('./packmaker').then(({ createPackMaker }) =>
      createPackMaker({
        ...{ look, say },
        async keep(pack, files) {
          const had = all.get(pack.from.id);
          await keep(pack, files, had?.kept);
          show();
          dialog.showModal();
          show();
          said.textContent =
            pack.from.id === editor.project.pack?.from?.id ? `${pack.from.name} is kept. This video is as it was until you press Update, in Settings.` : `${pack.from.name} is kept. Press Use to put it on this video.`; // prettier-ignore
        },
      }),
    ));
    const files = new Map<string, File>();
    for (const { id } of held?.pack.media ?? []) {
      const its = await file(held!, id);
      if (its) files.set(id, its);
    }
    dialog.close();
    // A plan that was made with no pack on is what the first one is likely to be wanted for.
    const { pack: bare } = editor.project;
    maker.open(held?.pack ?? setPlan(newPack(crypto.randomUUID(), 'My pack'), bare?.from ? undefined : bare?.plan), files, !held); // prettier-ignore
  };

  /** And so is the window that has one put on many videos. */
  let across: Across | undefined;
  let crossing: Promise<Across> | undefined;
  const spread = async (held: Held, among: Store) => {
    across = await (crossing ??= import('./across').then(({ createAcross }) =>
      createAcross({
        ...{ store: among, editor, keeping, fileOf, ready, changed },
        putOn: (pack, joins) => putOn(all.get(pack.from.id)!, joins),
        // The list was made again if the pack was put on what is open, so the button that opened this may be another by now.
        closed: ({ from }) => list.querySelector<HTMLElement>(`[data-across="${CSS.escape(from.id)}"]`)?.focus(),
      }),
    ).catch((error: unknown) => {
      // It may only be out of reach for now.
      crossing = undefined;
      throw error;
    })); // prettier-ignore
    await across.open(held.pack, held.kept);
  };

  const row = (held: Held): HTMLElement => {
    const { from, media } = held.pack;
    const [line, name, about] = [document.createElement('li'), document.createElement('span'), document.createElement('span')]; // prettier-ignore
    const on = held === mine();
    [name.className, name.textContent, about.className] = ['name', from.name || 'A pack', 'soft'];
    const count = media.filter(({ kind }) => kind !== 'font').length;
    about.textContent = `${on ? 'On this project, ' : ''}${count === 1 ? '1 clip' : `${count} clips`}`;
    const press = (words: string, what: string, by: () => void) => {
      const made = button(words, by);
      made.setAttribute('aria-label', what);
      return made;
    };
    const onMany = (among: Store) => {
      const made = press('Put on many videos', `Put ${from.name} on many videos`, () => void does('Opening…', () => spread(held, among))); // prettier-ignore
      made.dataset.across = from.id;
      made.setAttribute('aria-haspopup', 'dialog');
      return made;
    };
    const usual = [
      on
        ? press('Take off', `Take off ${from.name}`, () => {
            editor.edit(takeOff);
            show();
          })
        : press('Use', `Use ${from.name}`, () => void does('Opening…', () => use(held))),
      ...(on ? [press('Keep these words in it', `Keep the words, colours, fonts and plan of this project in ${from.name}`, () => void does('Keeping…', () => settle(held)))] : []), // prettier-ignore
      ...(store ? [onMany(store)] : []),
      press('Edit', `Edit ${from.name}`, () => void does('Opening…', () => make(held))),
      press('Export', `Export ${from.name}`, () => void does('Making the file…', () => exported(held))),
      press('Delete', `Delete ${from.name}`, () => {
        buttons.replaceChildren(sure, stay);
        stay.focus();
      }),
    ];
    const sure = press('Delete for good', `Delete ${from.name} for good`, () => void does('Deleting…', async () => {
      await store?.packs.remove(from.id);
      all.delete(from.id);
      show();
      changed();
      say(`${from.name} was deleted. Videos made with it stay as they are.`);
      find('packs-close').focus();
    })); // prettier-ignore
    const stay = press('Keep', `Keep ${from.name}`, () => {
      buttons.replaceChildren(...usual);
      usual.at(-1)!.focus();
    });
    const buttons = group(...usual);
    line.append(name, about, buttons);
    return line;
  };

  const showClips = async (held: Held | undefined) => {
    for (const url of urls) URL.revokeObjectURL(url);
    urls = [];
    clips.replaceChildren();
    find('from-pack').hidden = true;
    const many = (held?.pack.media ?? []).filter(({ kind }) => kind !== 'font').length;
    find('from-pack').firstElementChild!.textContent = `In the pack (${many})`;
    for (const media of held?.pack.media ?? []) {
      if (media.kind === 'font') continue;
      const [line, name] = [document.createElement('li'), document.createElement('span')];
      const press = button('', () => void addClip(media));
      press.setAttribute('aria-label', `Add ${media.name} to the timeline`);
      name.textContent = media.kind === 'image' ? media.name.replace(/\.\w{2,4}$/, '') : `${media.name}, ${lasting(media.lasts / PARTS)}`; // prettier-ignore
      press.append(name);
      line.append(press);
      clips.append(line);
      find('from-pack').hidden = false;
      const its = media.kind === 'image' ? await file(held!, media.id) : undefined;
      // Another was put on meanwhile.
      if (held !== shown) return;
      if (!its) continue;
      const picture = new Image();
      urls.push((picture.src = URL.createObjectURL(its)));
      [picture.alt, picture.loading] = ['', 'lazy'];
      press.prepend(picture);
    }
  };
  const show = () => {
    const { pack } = editor.project;
    const held = mine();
    const name = pack?.from?.name || 'A pack';
    worn.textContent = !pack?.from ? 'No pack, so all there is is on show.' : held ? `${name} is on. Only what is in it is on show.` : `${name} is on, but is not kept in this browser, so its clips are not here.`; // prettier-ignore
    update.hidden = !held || held.pack.from.made <= pack!.from!.made;
    const same = !!held && JSON.stringify(held.pack.plan) === JSON.stringify(pack?.plan);
    planned.textContent = !pack?.from ? 'No pack is on, so this plan is for this video alone.' : !held ? `It came with ${name}, which is not kept in this browser.` : same ? `Every video with ${name} has this plan.` : `Only this video has this plan. ${name} has another.`; // prettier-ignore
    keeps.hidden = !held || same;
    keeps.textContent = `Keep this plan in ${name}`;
    if (dialog.open) {
      // Made again for nothing it would take the keyboard from a button, and a question from whoever is about to answer it.
      const now = [held, ...all.values()];
      if (now.length !== listed.length || now.some((one, i) => one !== listed[i])) list.replaceChildren(...now.slice(1).map((one) => row(one!))); // prettier-ignore
      listed = now;
      looks?.show(pack?.from?.id);
    }
    if (held === shown) return;
    shown = held;
    void showClips(held);
  };

  update.addEventListener('click', () => {
    const held = mine();
    if (held) void does('', () => use(held));
  });
  keeps.addEventListener('click', () => {
    const held = mine();
    if (!held) return;
    void does('', () => keepPlan(held)).then(() => {
      // The button is gone once it is done, and the keyboard is not to be sent back to the top of the page.
      if (keeps.hidden && !document.querySelector('dialog[open]')) find('settings-plan-title').focus({ preventScroll: true }); // prettier-ignore
    });
  });
  find('new-pack').addEventListener('click', () => void does('Opening…', () => make(undefined)));
  find('packs-close').addEventListener('click', () => dialog.close());
  const bring = async (file: File): Promise<string> => {
    if (busy) return 'Another pack is being seen to. Try again in a moment.';
    let words = '';
    await does('Opening…', async () => {
      const { pack, files, problems } = await readPackFile(file);
      const had = all.get(pack.from.id);
      // The one that was changed last is the one that is meant, whatever was opened last.
      if (had && had.pack.from.made > pack.from.made)
        words = await use(had, ['The one kept here is newer than that file, so it was used.']); // prettier-ignore
      else words = await use(await keep(pack, files), problems);
    });
    return words || said.textContent;
  };
  input.addEventListener('change', () => {
    const [file] = input.files ?? [];
    if (file) void bring(file);
    input.value = '';
  });

  return {
    get risky() {
      return !!maker?.risky || !!across?.busy;
    },
    async begin() {
      for (const one of (await store?.packs.all()) ?? []) {
        const { pack: text, files } = one as { pack: unknown; files: unknown };
        let read: ReturnType<typeof readPack> = { refused: 'not a pack' };
        try {
          read = readPack(JSON.parse(String(text)));
        } catch {
          // It is left where it is, for whatever can make sense of it.
        }
        if ('refused' in read) continue;
        const its = Object.entries((files ?? {}) as Record<string, KeptFile>).filter(([, one]) => typeof one?.key === 'string' && Number.isInteger(one.size)); // prettier-ignore
        const kept = Object.fromEntries(
          its.map(([id, { key, type, size }]) => [id, { key, type: typeOf(type), size }]),
        );
        all.set(read.pack.from.id, { pack: read.pack, kept, files: new Map() });
      }
    },
    open() {
      said.textContent = '';
      listed = [];
      dialog.showModal();
      show();
      showLooks().catch((error: unknown) => {
        // It may only be out of reach for now.
        looking = undefined;
        console.warn(error);
      });
    },
    bring,
    async found({ media, pack }, lost) {
      const its = new Map<string, { readonly file: File; readonly had: KeptFile | undefined }>();
      const held = all.get(pack?.from?.id ?? '');
      for (const [id, as] of Object.entries(pack?.from?.files ?? {})) {
        const name = media.find((one) => one.id === as)?.name;
        if (!held || !lost.includes(as) || held.pack.media.find((one) => one.id === id)?.name !== name) continue;
        const one = await file(held, id);
        if (one) its.set(as, { file: one, had: held.kept[id] });
      }
      return its;
    },
    async worn(project, id) {
      const held = all.get(id);
      return held && wear(project, held.pack, (await reach(held, neededBy(held.pack))).ids);
    },
    looks: () => LOOKS.flatMap(({ pack }) => (all.has(pack.from.id) ? [] : [pack])),
    async use(id, every = false) {
      const held = await heldBy(id);
      if (!held) return 'It is not kept here.';
      if (!every) return use(held);
      const name = held.pack.from.name || 'The pack';
      return (await putOn(held, true)) ? `${name} is on, and its transitions are on what was there.` : `${name} is on already, with all that comes with it.`; // prettier-ignore
    },
    show,
    pictures: () => (mine()?.pack.media ?? []).filter(({ kind }) => kind === 'image'),
    take,
    wears() {
      const held = mine();
      return held && (held.pack.from.name || 'The pack');
    },
    async put(media, file) {
      const held = mine();
      if (!held) return 'No pack is on that is kept here.';
      const { name } = held.pack.from;
      const id = nextId(held.pack);
      const next = addFile(held.pack, media);
      if (next === held.pack) return `There is no room in ${name || 'the pack'} for ${media.name}.`;
      try {
        await keepAgain(held, next, new Map([...held.files, [id, file]]));
      } catch (error) {
        console.warn(error);
        return `${media.name} could not be kept. There may be no room.`;
      }
      return `${media.name} is in ${name || 'the pack'}.`;
    },
    every: () => [...all.values()].map(({ pack, kept }) => ({ pack, files: kept })),
    lists(media) {
      const held = mine();
      return !!held && Object.values(hadFrom(editor.project, held.pack.from.id)).includes(media);
    },
  };
}
