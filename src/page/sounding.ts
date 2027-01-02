/**
 * The page that music and effects are made on, over the rest: what is wanted is written, a few takes of it are made, and those
 * that are good are kept, in the library or in the pack that is on. What makes them is a model on the same computer, run by the
 * server that the page came from, by `build/maker.ts`, as no browser has room for it. Where there is none, this says so. It is
 * fetched only once it is opened.
 */
import { lengthOf, PARTS, RATE, type Media, type Project } from '../core/project';
import { baseSaid, hitOf, IDEAS, LONGEST_WISH, MAKES, MOST_SEED, MOST_TAKES, takeName, type Idea, type Making, type Wish } from '../core/takes'; // prettier-ignore
import { MOMENTS } from '../core/mix';
import type { Library } from './library';
import { fileNameOf } from './kept';
import type { Packs } from './packs';
import { button, choiceRow, group, heading, numberRow, selectRow, textRow } from './rows';
import { PACES, type PaceId } from '../core/pace';
import { createPacing, type Heard, type Pacing } from './pacing';
import { createRedoing, type Going, type Redoing } from './redoing';
import { LONGEST_CLIP_WORDS, tidied } from '../core/library';

export interface Sounding {
  open(): void;
}
/** Where the server is asked. */
const MAKER = './maker';
const NOT_HERE =
  'Sounds are made by Stable Audio on this computer, and the Cutup that gave you this page has none. It looks for it in music-models/stable-audio-3 in your home folder as it starts, or wherever CUTUP_SOUNDS says. Start Cutup again once it is there, and reload this page.';
const DEAF =
  'To redo a part of a take, make it longer or make more like it, Stable Audio needs a file that is not here: same_l_encoder_f32.npz, in optimized/mlx/models/mlx.';
/** What a wish is sent as that has a sound after it, as `build/maker.ts` has it. */
const WITH_SOUND = 'application/x-cutup-sound';
const GONE = 'Cutup did not answer. Start it again where it runs, and try once more. What is here stays.';
/** Said by the server for whoever asked, and nothing that is wrong here. */
class Refused extends Error {}

/** What is asked for, of each of the two, so that going to the other and back loses nothing. */
interface Asked {
  says: string;
  /** What was written by hand, to come back to from something ready-made. */
  own: string;
  idea: string;
  seconds: number;
}

export function createSounding({
  library,
  packs,
  project,
  use,
  look,
  listen,
  say,
}: {
  readonly library: Library;
  readonly packs: Packs;
  readonly project: () => Project;
  /** Puts one in the video, as its music or where the line is, and gives the id it has there, or nothing where it has no room. */
  readonly use: (file: File, music: boolean) => Promise<string | undefined>;
  readonly look: (file: File) => Promise<Omit<Media, 'id'>>;
  /** What is heard in music that lasts so long, one at a time, or nothing where it cannot be read. */
  readonly listen: (file: File, lasts: number) => Promise<Heard | undefined>;
  readonly say: (words: string) => void;
}): Sounding {
  const dialog = document.createElement('dialog');
  dialog.id = 'sounding';
  dialog.setAttribute('aria-labelledby', 'sounding-title');
  document.body.append(dialog);

  let make: Making = 'music';
  const asked: Record<Making, Asked> = {
    music: { says: '', own: '', idea: '', seconds: MAKES.music.usual },
    effect: { says: '', own: '', idea: '', seconds: MAKES.effect.usual },
  };
  let takes = 3;
  let pace: PaceId = 'turns';
  /** The music there is, by its row, each as it would be cut. */
  const paced = new Map<HTMLElement, Pacing>();
  /** What is listened to now, after which the next is. */
  let listening = Promise.resolve();
  /** What was called so here, kept or not. */
  const names: string[] = [];
  let making: AbortController | undefined;
  /** Whether the server can, once it was asked. */
  let able: boolean | undefined;
  /** And whether it can go by a sound. */
  let hears = false;
  /** What is asked beneath each take. */
  const redone = new Map<HTMLElement, Redoing>();
  /** What puts each in the video, and what it is there by then. */
  const used = new Map<HTMLButtonElement, string | undefined>();
  const ideaOf = (): Idea | undefined => IDEAS[make].find(({ name }) => name === asked[make].idea);

  const [top, title, said, page, form, made] = ['div', 'h2', 'p', 'div', 'form', 'section'].map((tag) => document.createElement(tag)) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLFormElement, HTMLElement]; // prettier-ignore
  [top.className, title.id, title.textContent, said.className, page.className] = ['top', 'sounding-title', 'Create sounds', 'status', 'both']; // prettier-ignore
  said.setAttribute('role', 'status');
  const tell = (words: string) => (said.textContent = words);
  top.append(
    title,
    button('Back to editing', () => dialog.close()),
  );

  const which = choiceRow(
    'What to make',
    (Object.keys(MAKES) as Making[]).map((id) => [id, MAKES[id].words] as const),
    (to) => {
      // prettier-ignore
      make = to;
      show();
    },
  );
  const ideas = selectRow('Start from', (name) => {
    const its = asked[make];
    its.idea = name;
    const idea = ideaOf();
    its.says = idea?.says ?? its.own;
    if (make === 'effect') its.seconds = idea?.seconds ?? its.seconds;
    show();
  });
  const words = textRow('How it is to sound', {
    lines: 5,
    set(text) {
      const its = asked[make];
      its.says = its.own = text;
      show();
    },
    settle: () => undefined,
  });
  const box = words.element.querySelector('textarea')!;
  box.maxLength = LONGEST_WISH;
  const hint = document.createElement('p');
  hint.className = 'soft';
  const lengths = (Object.keys(MAKES) as Making[]).map((id) => {
    const { least, most } = MAKES[id];
    const set = (to: number) => {
      asked[id].seconds = Math.round(to);
      show();
    };
    return { id, ...numberRow('Length', { least, most, step: 1, unit: 's', set, settle: () => undefined }) };
  });
  const many = numberRow('Takes', {
    ...{ least: 1, most: MOST_TAKES, step: 1, settle: () => undefined },
    words: 'Each is another answer to the same words',
    set(to) {
      takes = Math.round(to);
      show();
    },
  });
  const go = button('Create', () => undefined);
  [go.type, go.className] = ['submit', 'strong'];
  const stop = button('Stop', () => making?.abort());
  const bar = document.createElement('progress');
  bar.setAttribute('aria-label', 'Takes that are made');
  const fields = document.createElement('fieldset');
  fields.append(which.element, ideas.element, words.element, hint, ...lengths.map(({ element }) => element), many.element, group(go, stop), bar); // prettier-ignore
  form.append(fields);

  const [list, none] = [document.createElement('ol'), document.createElement('p')];
  list.setAttribute('aria-label', 'Takes');
  none.textContent = 'What you make is listed here, for you to listen to and keep what is good.';
  const paces = selectRow('Show cuts at', (to) => {
    pace = to as PaceId;
    for (const one of paced.values()) one.show(pace);
    show();
  });
  paces.element.title = 'How a video would go that is cut to the music';
  const deaf = document.createElement('p');
  [deaf.className, deaf.textContent] = ['soft', DEAF];
  made.append(
    heading('Takes', 'Those that you do not keep are gone once the page is reloaded.'),
    none,
    deaf,
    paces.element,
    list,
  );
  page.append(form, made);
  dialog.append(top, said, page);

  const show = () => {
    const its = asked[make];
    which.show(make);
    const effect = make === 'effect';
    ideas.show({
      now: its.idea,
      all: [['', 'My own words'], ...IDEAS[make].map(({ name }) => [name, name] as const)],
    });
    words.show(its.says);
    const { of, name } = ideaOf() ?? {};
    hint.textContent = effect
      ? of
        ? `Those you keep can be what ${name} sounds like on transitions and titles.`
        : 'Start from one of those for a sound that goes with transitions and titles by itself.'
      : 'Name the style, the instruments, the mood and the speed, such as 112 bpm.';
    for (const one of lengths) {
      one.element.hidden = one.id !== make;
      one.show(asked[one.id].seconds);
    }
    many.show(takes);
    fields.disabled = !able;
    // All but what stops it.
    const held = fields.querySelectorAll<HTMLInputElement>('input, select, textarea');
    for (const one of [...held, ...which.element.querySelectorAll('button')]) one.disabled = !!making;
    go.disabled = !!making || !its.says.trim();
    go.textContent = takes === 1 ? 'Create 1 take' : `Create ${takes} takes`;
    stop.hidden = bar.hidden = !making;
    none.hidden = !!list.childElementCount;
    deaf.hidden = !able || hears || !list.childElementCount;
    for (const one of redone.values()) one.show(!!making, hears);
    paces.element.hidden = !paced.size;
    paces.show({ now: pace, all: PACES.map(([id, words]) => [id, words] as const) });
    const there = new Set(project().layers.flatMap(({ items }) => items.map(({ what }) => ('media' in what ? what.media : '')))); // prettier-ignore
    for (const [one, id] of used) {
      // It can be put in again once it was taken out, or undone.
      one.disabled = id !== undefined && there.has(id);
      one.textContent = one.disabled ? 'In this video' : 'Add to this video';
    }
    for (const one of list.querySelectorAll<HTMLButtonElement>('[data-pack]')) {
      const pack = packs.wears();
      one.hidden = !pack && !one.disabled;
      if (pack && !one.disabled) one.textContent = `Keep in ${pack}`;
    }
  };

  /** One take, as a file, or an error that says why there is none. */
  const ask = async (wish: Wish, signal: AbortSignal, of?: File): Promise<Blob> => {
    const answer = await fetch(MAKER, {
      method: 'POST',
      headers: { 'Content-Type': of ? WITH_SOUND : 'application/json' },
      body: of ? new Blob([JSON.stringify(wish), '\n', of]) : JSON.stringify(wish),
      signal,
    }).catch((error: unknown) => {
      if (signal.aborted) throw error;
      throw new Refused(GONE);
    });
    const type = answer.headers.get('Content-Type') ?? '';
    if (answer.ok && type.startsWith('audio/')) return answer.blob();
    const { wrong } = (await answer.json().catch(() => ({}))) as { wrong?: string };
    throw new Refused(wrong ?? NOT_HERE);
  };
  /** Of an effect that is for something, what in it falls on the cut. */
  const cueFor = async (file: Blob, { of }: Partial<Idea>, lasts: number): Promise<Pick<Media, 'cue'>> => {
    if (!of) return {};
    const all = await new OfflineAudioContext(2, 1, MOMENTS).decodeAudioData(await file.arrayBuffer());
    const its = hitOf({ left: all.getChannelData(0), right: all.getChannelData(Math.min(1, all.numberOfChannels - 1)) }); // prettier-ignore
    return its ? { cue: { of, hit: Math.min(lasts, its.hit), gain: its.gain } } : {};
  };

  const row = (file: File, media: Omit<Media, 'id'>, wish: Wish, first: string, idea: Idea | undefined, came = '') => {
    let name = first;
    const line = document.createElement('li');
    const player = document.createElement('audio');
    Object.assign(player, { controls: true, src: URL.createObjectURL(file) });
    player.setAttribute('aria-label', name);
    player.addEventListener('play', () => {
      // One at a time, to be told from each other.
      for (const other of dialog.querySelectorAll('audio')) if (other !== player) other.pause();
    });
    const its = textRow('Name', {
      set: (text) => (name = text),
      settle() {
        name = tidied(name) || first;
        its.show(name);
        player.setAttribute('aria-label', name);
      },
    });
    its.element.querySelector('input')!.maxLength = LONGEST_CLIP_WORDS;
    its.show(name);
    const about = document.createElement('p');
    about.className = 'soft';
    about.textContent = came ? `${came} ${wish.says}` : wish.says;
    /** Keeps it, and has what was pressed say that it did, as it is not to be kept there twice. */
    const keep = async (by: HTMLButtonElement, where: (media: Omit<Media, 'id'>, file: File) => Promise<string>) => {
      by.disabled = true;
      const called = tidied(name) || first;
      const ending = file.name.split('.').at(-1)!;
      const as = fileNameOf(called, ending);
      const words = await where({ ...media, name: as }, new File([file], as, { type: file.type })).catch(
        (error: unknown) => {
          // prettier-ignore
          console.warn(error);
          return 'It could not be kept. There may be no room.';
        },
      );
      const well = / is in /.test(words);
      by.disabled = well;
      if (well) {
        names.push(called);
        by.textContent = by.dataset.pack === undefined ? 'In the library' : `In ${packs.wears() ?? 'the pack'}`;
      }
      tell(words);
      show();
    };
    const shelf = button('Keep in the library', () => void keep(shelf, (media, file) => library.put(media, file, { name: tidied(name) || first, words: `${MAKES[wish.make].words}. ${about.textContent}` }))); // prettier-ignore
    const music = wish.make === 'music';
    const putIn = async () => {
      uses.disabled = true;
      const called = tidied(name) || first;
      const as = fileNameOf(called, file.name.split('.').at(-1)!);
      const id = await use(new File([file], as, { type: file.type }), music).catch((error: unknown) => {
        console.warn(error);
        return undefined;
      });
      used.set(uses, id);
      tell(!id ? (music ? 'There is no room for it, as both sound layers have something on them.' : 'There is no room for it where the line is. Move the line, or clear that place on a sound layer.') : music ? `${called} is the music of this video. It ends with the picture, and goes quieter wherever somebody speaks.` : `${called} is in this video, where the line is.`); // prettier-ignore
      show();
    };
    const uses: HTMLButtonElement = button('Add to this video', () => void putIn());
    uses.title = music
      ? 'Has it be the music, in the place of any there is'
      : 'Puts it where the line is in the timeline';
    used.set(uses, undefined);
    const pack = button('', () => void keep(pack, (media, file) => packs.put(media, file)));
    pack.dataset.pack = '';
    const away = button('Delete', () => {
      const next = (line.nextElementSibling ?? line.previousElementSibling)?.querySelector('button');
      player.pause();
      URL.revokeObjectURL(player.src);
      line.remove();
      paced.delete(line);
      redone.delete(line);
      used.delete(uses);
      show();
      (next ?? go).focus();
    });
    away.setAttribute('aria-label', `Delete ${name}`);
    line.append(its.element, player, about, group(uses, shelf, pack, away));
    const shown = wish.make === 'music' ? createPacing(player, pace) : undefined;
    const source = { make: wish.make, says: wish.says, lasts: media.lasts / PARTS / RATE, file, name: () => tidied(name) || first, line }; // prettier-ignore
    const more = createRedoing(source, {
      pacing: shown,
      opens() {
        for (const other of redone.values()) if (other !== more) other.close();
      },
      create: (of) => void create(of, idea),
      stop: () => making?.abort(),
    });
    line.append(more.element);
    redone.set(line, more);
    if (shown) {
      player.after(shown.element);
      paced.set(line, shown);
      // The next take is made meanwhile. One that was deleted before its turn is not listened to.
      listening = listening.then(async () => {
        if (!paced.has(line)) return;
        shown.heard(
          await listen(file, media.lasts).catch((error: unknown) => {
            console.warn(error);
            return undefined;
          }),
        );
      });
    }
    return line;
  };

  /** As many takes as were asked for, of what is written at the side, or of what was asked beneath one of them. */
  const create = async (going?: Going, its = ideaOf()) => {
    if (making || !able) return;
    const now = going?.source.make ?? make;
    const { says, seconds } = going ?? asked[now];
    const count = going?.count ?? takes;
    // By its name as it is now, without the number it has.
    const from = going?.source.name();
    const idea: Idea | undefined = from === undefined ? its : { ...its, name: from.replace(/ \d+$/, '') || from, says };
    const came = from === undefined ? '' : baseSaid(going!.base, from);
    const mine = (making = new AbortController());
    Object.assign(bar, { max: count, value: 0 });
    tell('');
    show();
    // Those that are in the library already have their names.
    const had = await library.all().then((all) => all.map(({ name }) => name.replace(/\.\w{2,4}$/, '')), () => []); // prettier-ignore
    let done = 0;
    let beside = going?.source.line;
    try {
      for (let i = 0; i < count && !mine.signal.aborted; i++) {
        tell(`Making take ${i + 1} of ${count}…`);
        const wish: Wish = { make: now, says: says.trim(), seconds, seed: Math.floor(Math.random() * MOST_SEED), ...(going && { base: going.base }) }; // prettier-ignore
        const sound = await ask(wish, mine.signal, going?.source.file);
        // What is ready-made lends its name only for as long as its words do, but for an effect, which goes by what it is for.
        const name = takeName(says, idea && (idea.of || idea.says === says) ? idea : undefined, [...had, ...names]); // prettier-ignore
        names.push(name);
        const ending = sound.type === 'audio/wav' ? 'wav' : 'mp3';
        const file = new File([sound], fileNameOf(name, ending), { type: sound.type });
        const media = await look(file);
        const cue = await cueFor(file, idea ?? {}, media.lasts);
        const line = row(file, { ...media, ...cue }, wish, name, its, came);
        // The newest first, and beside what it came from, to be held against it, unless that was deleted meanwhile.
        if (beside?.isConnected) beside.before(line);
        else list.prepend(line);
        if (going) beside = line;
        bar.value = ++done;
        show();
      }
    } catch (error) {
      if (!mine.signal.aborted) {
        if (!(error instanceof Refused)) console.warn(error);
        tell(error instanceof Error && error.message ? error.message : 'It could not be made.');
      }
    }
    const broke = !mine.signal.aborted && done < count;
    making = undefined;
    if (!broke) tell(done ? `${done} ${done === 1 ? 'take is' : 'takes are'} there to listen to.` : 'Stopped.');
    if (!dialog.open && done) say('Your sounds are made.');
    show();
  };
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void create();
  });

  const find = async () => {
    const answer = await fetch(MAKER).catch(() => undefined);
    const its =
      answer?.ok && ((await answer.json().catch(() => undefined)) as { maker?: unknown; hears?: unknown } | undefined);
    able = !!its && its.maker === true;
    hears = able && !!its && its.hears === true;
    tell(able ? '' : NOT_HERE);
    show();
  };
  // Nothing that is played goes on out of sight.
  dialog.addEventListener('close', () => {
    for (const one of dialog.querySelectorAll('audio')) one.pause();
  });

  let begun = false;
  return {
    open() {
      const seconds = Math.ceil(lengthOf(project()) / RATE);
      const { least, most } = MAKES.music;
      // Until somebody has made any it is as long as the video, as that is what it is most likely to be for.
      if (!begun && seconds >= least) asked.music.seconds = Math.min(most, seconds);
      begun = true;
      show();
      dialog.showModal();
      if (!able) void find();
    },
  };
}
