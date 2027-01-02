/**
 * The tools an assistant works the page by, such as Claude Code through a connector to the browser, and the panel that shows
 * whoever sits at it what was done. It is fetched only once one asks for it, by `window.cutup.assistant()`. Every change is
 * an edit as a person makes it, so that Undo takes back all of a call, and what a person did meanwhile is never undone by it.
 * There is no tool here to post anything, or to delete what is kept.
 */
import { given, isObject, listed, refuse, Refused, shown, type Given, type Takes } from '../core/asking';
import { setAloud, toReadAgain } from '../core/aloud';
import { moreOf } from '../core/figures';
import { BACKDROP, BEHIND, cardOf, cardsIn, LATER } from '../core/cards';
import { checksOf, inWords } from '../core/checks';
import { setFrame } from '../core/edits';
import { DOINGS, doAll, MOST_ASKED, type Known } from '../core/doing';
import {
  endOf,
  FRAMES,
  lengthOf,
  MOST_SHOTS,
  PARTS,
  PAUSES,
  RATE,
  TEMPO,
  type FrameId,
  type Project,
} from '../core/project';
import { filesThatSpeak } from '../core/fromspeech';
import { COLOURS, isColour, offered, packOf } from '../core/pack';
import { differs, framesOf, nameOf, seconds, telling } from '../core/telling';
import { unread } from '../core/voice';
import { EFFECTS } from '../draw/effects';
import type { Shader } from '../draw/shader';
import { TRANSITIONS } from '../draw/transitions';
import { createAssisting } from './assisting';
import { checksDrawn } from './checking';
import type { Editor } from './editor';
import type { Keeping } from './keeping';
import { isBlank } from './kept';
import type { Library } from './library';
import type { Packs } from './packs';
import { isBundle, type Projects } from './projects';
import { createReads } from './reading';
import { Unheard } from './recording';
import { COVERS, leastFor, UNDER, WORDS } from '../core/saving';
import type { Saver } from './saver';
import { tracksIn } from '../core/tracks';
import { drawSheet, MOST_SEEN } from './sheet';
import { keepVoices, readShots, type TakeFiles } from './speaking';
import { OFFERED, VOICES } from './voices';
import { createWriting, type Heard } from './writing';

/** How long a call waits for what it asked for, or for its turn, before it says that it goes on, in milliseconds. */
const WAITS = 20_000;
/** How long somebody's drag is waited for, and a file to be listened to. */
const PATIENCE = 15_000;
/** How long after it is said that the page is loaded again that is done, for the words to arrive. */
const LOADS = 400;

/** What a call gives: what was done, or why nothing was, or that it goes on, with what else there is to know. */
export type Answer = Readonly<Record<string, unknown>> &
  ({ readonly done: string } | { readonly refused: string } | { readonly goes_on: string });
interface Part {
  readonly before: Project;
  readonly after: Project;
}
export interface Assistant {
  /** What there is to call, with what each takes. */
  readonly tools: readonly { readonly name: string; readonly does: string; readonly takes: Readonly<Record<string, string>> }[]; // prettier-ignore
  call(name: string, input?: unknown): Promise<Answer>;
}
export interface Around {
  readonly editor: Editor;
  /** Puts files in the project, on no layer where nothing goes on from them. */
  readonly take: (files: readonly File[], after?: Parameters<TakeFiles>[1]) => ReturnType<TakeFiles>;
  readonly fileOf: (media: string) => File | undefined;
  readonly heard: Heard;
  readonly packs: () => Promise<Packs>;
  readonly library: () => Promise<Library>;
  readonly projects: Projects;
  readonly keeping: Keeping;
  readonly saver: Saver;
  /** Waits until all clips are measured that are to be evened out, which changes the project. */
  readonly evened: () => Promise<void>;
}
interface Tool {
  readonly does: string;
  readonly takes: Takes;
  /** Answered at once, whatever else goes on. */
  readonly now?: true;
  readonly work: (input: unknown) => Promise<Answer> | Answer;
}
const tool = <const T extends Takes>(does: string, takes: T, work: (its: Given<T>) => Promise<Answer> | Answer, now?: true): Tool => ({ does, takes, work: (input) => work(given(takes, input)), ...(now ? { now } : {}) }); // prettier-ignore

const taken = (takes: Takes): Record<string, string> =>
  Object.fromEntries(Object.entries(takes).map(([name, field]) => {
    const is = field.is === 'choice' ? `one of ${field.of.join(', ')}` : field.is === 'times' ? 'a list of seconds' : field.is === 'list' ? `a list${Object.keys(field.of).length ? `, each with ${Object.keys(field.of).join(', ')}` : ''}` : field.is === 'number' ? `a number, ${field.least} to ${field.most}` : { text: 'a text', texts: 'a list of texts', seconds: 'seconds', flag: 'true or false', words: 'texts by name', numbers: 'numbers by name' }[field.is]; // prettier-ignore
    return [name, `${field.words}. ${field.needed ? 'Needed, ' : ''}${is}`];
  })); // prettier-ignore
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function createAssistant({
  editor,
  take,
  fileOf,
  heard,
  packs,
  library,
  projects,
  keeping,
  saver,
  evened,
}: Around): Assistant {
  // prettier-ignore
  const reads = createReads();
  /** What it changed that nobody has taken back: each call, by each of its changes, with how the project was before that and after. */
  const steps: { readonly parts: readonly Part[]; readonly undone: () => void }[] = [];
  /** The changes of the call that is worked on. */
  let parts: Part[] = [];
  /** The project as an assistant was last told of it, by which what a person did since is known. */
  let told = editor.project;
  /** What is going on, and what came of what outlasted its call. */
  let going = '';
  let ended: Answer | undefined;

  const known: Known = {
    ...{ transitions: TRANSITIONS, effects: EFFECTS },
    loud(media) {
      const its = heard.loud(media);
      return its === 'none' ? undefined : its;
    },
  };
  const project = () => editor.project;
  const items = () => project().layers.flatMap(({ kind, items }) => items.map((item) => ({ kind, item })));

  /** Waits until a drag is let go of, as a change made meanwhile would put it back. */
  const undragged = async () => {
    for (let gone = 0; editor.drags; gone += 100) {
      if (gone >= PATIENCE) refuse('Somebody at the page is dragging something. Ask again once they have let go.');
      await wait(100);
    }
    // What somebody typed is a step of its own.
    editor.settle();
  };
  /** Has what this changes, in one edit and at once or nearly, count as an assistant's own. */
  const own = async <T>(work: () => T | Promise<T>): Promise<T> => {
    await undragged();
    const before = project();
    try {
      const its = await work();
      await evened();
      return its;
    } finally {
      if (project() !== before) parts.push({ before, after: project() });
    }
  };
  /** The changes of a call that is over, as one step. */
  const step = () => {
    const its = parts;
    parts = [];
    if (its.length) steps.push({ parts: its, undone: panel.stepped() });
    return its;
  };
  /** Until it is known how loud every file with sound is, or that takes too long. */
  const listened = async () => {
    for (let gone = 0; gone < PATIENCE && project().media.some(({ id, heard: is }) => is && heard.loud(id) === undefined); gone += 100) await wait(100); // prettier-ignore
  };
  /** Does one of the edits of `doing.ts`, or several, as one step. */
  const does = async (edits: unknown): Promise<Answer> => {
    const names = Array.isArray(edits) ? edits.map((one: unknown) => (isObject(one) ? one.do : undefined)) : [];
    if (names.includes('cut_silences') || names.includes('begin_captions')) await listened();
    let outcome: ReturnType<typeof doAll> | undefined;
    await own(() =>
      editor.edit((from) => {
        outcome = doAll(from, edits, known);
        return 'refused' in outcome ? from : outcome.project;
      }),
    );
    if (!outcome || 'refused' in outcome) return outcome ?? { refused: 'Nothing was asked for.' };
    return { done: outcome.said.join('\n') };
  };

  const stateOf = () => {
    const { shape, seconds, ...rest } = telling(project());
    return {
      project: keeping.title,
      ...{ shape, seconds },
      ...(going ? { going_on: going } : {}),
      ...(saver.on || saver.words ? { saving: saver.words } : {}),
      ...(ended ? { came_of_the_last: ended } : {}),
      ...rest,
    };
  };

  const settingsOf = ({ settings }: Shader) => Object.fromEntries(settings.flatMap(({ keys, usual, least, most, words }) => keys.map((key, i) => [key, `${words}, ${least} to ${most}, usually ${usual[i]!}`]))); // prettier-ignore
  const looks = (all: ReadonlyMap<string, Shader>, only: ReadonlySet<string> | undefined, find: string) =>
    [...all.values()].flatMap((one) => (!only || only.has(one.id)) && `${one.id} ${one.name}`.toLowerCase().includes(find) ? [{ id: one.id, name: one.name, ...(one.settings.length ? { settings: settingsOf(one) } : {}) }] : []); // prettier-ignore
  /** Those that are kept, and the looks that come with Cutup. */
  const everyPack = async () => {
    const its = await packs();
    return [...its.every().map(({ pack }) => pack), ...its.looks()];
  };
  const packNamed = async (name: string) => {
    const all = (await everyPack()).map(({ from }) => from);
    return all.find((one) => one.id === name) ?? all.find((one) => one.name === name) ?? refuse(`There is no pack ${shown(name)} here. There is: ${listed(all.map((one) => one.name))}.`); // prettier-ignore
  };
  /** Whether it is a file of the pack that is on, or one of the library, and what either is known by. */
  const clips = async (find: string) => (await (await library()).all()).filter(({ media, name, words, folder }) => media.kind !== 'font' && `${name} ${words} ${folder ?? ''}`.toLowerCase().includes(find)); // prettier-ignore

  /** One after another, each once what the last began is over. */
  let before: Promise<unknown> = Promise.resolve();
  /** What has come by the field since that was last asked. */
  let came: string[] = [];
  /** Files that were handed over: into the project, or a pack put on. */
  const opened = async (all: readonly File[]): Promise<string> => {
    const [these, bundle] = [all.filter(({ name }) => /\.cutuppack$/i.test(name)), all.some(isBundle)];
    const shelf = all.filter(({ name }) => /\.cutupclips$/i.test(name));
    const others = all.filter((one) => !these.includes(one) && !shelf.includes(one) && !isBundle(one));
    const words: string[] = [];
    for (const one of these) words.push(await own(async () => (await packs()).bring(one)));
    for (const one of shelf) words.push(await own(async () => (await library()).unpack(one)));
    if (others.length) {
      const { ids, wrong } = await own(() => take(others));
      const names = new Map(project().media.map((one) => [one.id, one.name]));
      words.push(...ids.map((id) => `${id} is ${names.get(id) ?? 'gone'}.`), wrong);
    }
    if (bundle) words.push('A project as a file is opened by a person, in Projects.');
    return words.filter(Boolean).join(' ');
  };
  const panel = createAssisting({
    undo: () => void call('undo'),
    files(all) {
      before = before.then(async () => {
        const words = await opened(all).catch((error: unknown) => {
          console.warn(error);
          return error instanceof Refused ? error.message : 'The files could not be opened.';
        });
        const since = told;
        const its = step();
        if (its[0]?.before === since) told = project();
        came.push(words);
        panel.log(words);
      });
    },
  });

  /** All that the checks have to say of a project, with what only drawing it tells. */
  const worth = async (its: Project) =>
    [...checksOf(its, (media) => !!fileOf(media)), ...(await checksDrawn(its, fileOf))].map(inWords);

  const TOOLS: Readonly<Record<string, Tool>> = {
    state: tool(
      'All there is to know of the project, in seconds and by ids: its script, what is on each layer, files, captions, steps, checks, and what is going on. Ask it first, and whenever something was changed by somebody else',
      {},
      () => ({ done: 'As it is now.', ...stateOf() }),
      true,
    ),
    choices: tool(
      'What there is to choose from, by its ids. Of effects, transitions and cards it is what the pack that is on has, unless everything is asked for',
      {
        of: { is: 'choice', of: ['packs', 'cards', 'transitions', 'effects', 'clips', 'edits'], words: 'clips are those of the packs and of the library, for files. edits are what edit takes', needed: true }, // prettier-ignore
        find: { is: 'text', words: 'Only those with this in their name' },
        everything: { is: 'flag', words: 'Whether what the pack leaves out is wanted too' },
      },
      async ({ of, find: words = '', everything = false }) => {
        const find = words.toLowerCase();
        const only = everything ? {} : offered(project());
        const all = {
          packs: async () => (await everyPack()).map(({ from, media, colours, cards = {} }) => ({ id: from.id, name: from.name, colours, on: from.id === project().pack?.from?.id, cards: Object.keys(cards), clips: media.filter(({ kind }) => kind !== 'font').map(({ name }) => name) })), // prettier-ignore
          cards: () => cardsIn(project()).map((id) => {
            const { name, asks } = cardOf({ style: id }, project().pack);
            const own = id === 'title' ? 'before all there is' : id === 'credits' || id === LATER[0] ? 'after all there is' : 'at a time, by at';
            const how = cardOf({ style: id }, project().pack).figure && moreOf(id)?.how;
            return { id, name, goes: own, ...(how ? { text: how } : {}), ...(Object.keys(asks).length ? { words: asks } : {}) };
          }), // prettier-ignore
          transitions: () => looks(TRANSITIONS, only.transitions, find),
          effects: () => looks(EFFECTS, only.effects, find),
          clips: async () => (await clips(find)).map(({ file, name, words, media, packs, folder, part }) => ({ id: file.key, name, kind: media.kind, ...(words ? { words } : {}), ...(folder ? { folder } : {}), ...(part ? { from: part.from / PARTS / RATE, to: part.to / PARTS / RATE } : {}), ...(packs.length ? { packs: packs.map((one) => one.name) } : {}) })), // prettier-ignore
          edits: () => Object.entries(DOINGS).flatMap(([name, { words, takes }]) => (name.includes(find) ? [{ do: name, does: words, takes: taken(takes) }] : [])), // prettier-ignore
        };
        const its = await all[of]();
        return { done: its.length ? `There are ${its.length}.` : 'There are none.', [of]: its };
      },
    ),
    begin: tool(
      'A new project, in a shape and with a pack. Where the one that is open has something in it the page is loaded again first: ask the same once more then',
      {
        shape: { is: 'choice', of: Object.keys(FRAMES), words: 'tall is for phones' },
        pack: { is: 'text', words: 'The name of a pack, or its id' },
        name: { is: 'text', most: 100, words: 'What the project is called' },
      },
      async ({ shape, pack, name }) => {
        const from = pack === undefined ? undefined : await packNamed(pack);
        if (!isBlank(project())) {
          if (saver.on) refuse('A video is being saved. A new project can be begun once it is.');
          setTimeout(() => void projects.fresh().then((words) => { if (words) ended = { refused: words }; }), LOADS); // prettier-ignore
          return { done: 'What was open is kept, and the page is being loaded again with a new project. Wait for window.cutup to be there, and ask for begin once more, as you did now.' }; // prettier-ignore
        }
        if (shape) await does([{ do: 'shape', shape }]);
        const said = from ? await own(async () => (await packs()).use(from.id)) : '';
        if (name !== undefined) [keeping.name] = [name];
        projects.show();
        return { done: `This project is a new one, in ${project().frame}${name === undefined ? '' : `, called ${shown(name)}`}. ${said}`.trim() }; // prettier-ignore
      },
    ),
    again: tool(
      'A new project with the pack, cards, layout and timing of the one that is open, which stays, and an empty place for each clip. The page is loaded again',
      {
        music: { is: 'flag', words: 'Whether its music stays, which is usual' },
        clips: { is: 'flag', words: 'Whether its clips stay' },
        pictures: { is: 'flag', words: 'Whether its pictures stay' },
        words: { is: 'flag', words: 'Whether its words stay' },
      },
      ({ music = true, clips = false, pictures = false, words = false }) => {
        if (saver.on) refuse('A video is being saved. A new project can be begun once it is.');
        setTimeout(() => void projects.again({ music, clips, pictures, words }).then((words) => { if (words) ended = { refused: words }; }), LOADS); // prettier-ignore
        return Promise.resolve({ done: 'The page is being loaded again with a new project. Wait for window.cutup to be there, and ask for state.' }); // prettier-ignore
      },
    ),
    pack: tool(
      'Puts another pack on this project, or the newest of the one it has',
      {
        pack: { is: 'text', words: 'The name of a pack, or its id', needed: true },
        all: {
          is: 'flag',
          words: 'Whether its transitions, and how long they take, go on what is on the timeline already',
        },
      },
      async ({ pack, all }) => {
        const { id } = await packNamed(pack);
        return { done: await own(async () => (await packs()).use(id, all)) };
      },
    ),
    write_script: tool(DOINGS.script.words, DOINGS.script.takes, (its) => does([{ do: 'script', ...its }])),
    files: tool(
      'Where files are handed over, and what has come. Clips of the pack or the library are brought by their ids',
      {
        clips: { is: 'texts', words: 'Ids of clips, as choices has them' },
        plain: { is: 'text', words: `Makes a picture of one colour, for the edit background: ${COLOURS.join(', ')} of the pack, or such as #f3f3f2` }, // prettier-ignore
      },
      async ({ clips: wanted = [], plain }) => {
        const all = wanted.length ? await clips('') : [];
        const wrong = wanted.filter((id) => !all.some(({ file }) => file.key === id));
        if (wrong.length) refuse(`There is no clip ${shown(wrong[0])}. Ask choices for clips.`);
        const brought: string[] = [];
        for (const key of new Set(wanted)) {
          const { name } = all.find(({ file }) => file.key === key)!;
          const id = await own(async () => (await library()).bring(key));
          brought.push(id ? `${id} is ${name}.` : `There is no room for ${name}.`);
        }
        if (plain !== undefined) {
          const its = COLOURS.find((one) => one === plain);
          const colour = its ? packOf(project()).colours[its] : plain.toLowerCase();
          if (!isColour(colour)) refuse(`There is no colour ${shown(plain)}. There is: ${listed(COLOURS)}, or one such as #f3f3f2.`); // prettier-ignore
          const name = `Plain ${colour}.svg`;
          const drawn = new File([`<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1920"><rect width="1920" height="1920" fill="${colour}"/></svg>`], name, { type: 'image/svg+xml' }); // prettier-ignore
          const had = project().media.find((one) => one.name === name && fileOf(one.id));
          brought.push(had ? `${had.id} is ${name}.` : await opened([drawn]));
        }
        const words = [...came, ...brought];
        came = [];
        return {
          done: words.join(' ') || 'Nothing has come since this was last asked.',
          hand_over: `Upload files to the field named “${panel.field}”, one or more at a time, by their paths. Then ask this again. They are put on no layer: film and edit do that.`, // prettier-ignore
          files: (telling(project()).files as unknown[]),
        }; // prettier-ignore
      },
    ),
    film: tool(
      'Puts files on their shots, as what is seen in them, or heard, and all of it in the order of the script. The first brings a title and credits. Have the shots read aloud before, or a picture stays for as long as was guessed',
      { shots: { is: 'list', most: MOST_SHOTS, words: 'Which file is for which shot', needed: true, of: DOINGS.film.takes } }, // prettier-ignore
      ({ shots }) =>
        shots.length ? does(shots.map((one) => ({ do: 'film', ...one }))) : refuse('Say which, by shots.'),
    ),
    read_aloud: tool(
      'Has a voice read every shot that nothing is heard in yet, or whose words were changed since. It reads English. In a video with nothing in it yet it brings a title and credits, as a film does. How it reads is kept for the whole project',
      {
        voice: { is: 'choice', of: VOICES.map(({ id }) => id), words: `Whose voice: ${OFFERED.map((one) => `${one.id} is ${one.like}, of the ${one.who}`).join('; ')}. Those that end in -full sound the most like somebody, as do emma, lily, lewis and fable, and take several times as long` }, // prettier-ignore
        speed: { is: 'number', least: TEMPO.least / 100, most: TEMPO.most / 100, words: 'How fast, 1 being as the voice is by itself' }, // prettier-ignore
        pause: { is: 'number', least: PAUSES.least / 100, most: PAUSES.most / 100, words: 'How long it stops between two sentences, in seconds. 0.3 is usual' }, // prettier-ignore
        again: { is: 'flag', words: 'Whether those that a voice read otherwise are read again as well. What somebody recorded never is' }, // prettier-ignore
      },
      async ({ voice, speed, pause, again }) => {
        const hundredths = (value: number | undefined) => (value === undefined ? undefined : value * 100);
        await own(() => editor.edit((from) => setAloud(from, { by: voice, speed: hundredths(speed), pause: hundredths(pause) }))); // prettier-ignore
        const shots = again ? toReadAgain(project()) : unread(project());
        const more = toReadAgain(project()).length - shots.length;
        const left = more ? ` ${more} ${more > 1 ? 'were' : 'was'} read otherwise, and ${more > 1 ? 'are' : 'is'} as before. again reads ${more > 1 ? 'them' : 'it'} as well.` : ''; // prettier-ignore
        if (!shots.length) return { done: `Every shot with words is heard already, so none was read.${left}` };
        const number = (id: string) => project().script!.findIndex((one) => one.id === id) + 1;
        const all = await readShots(editor, reads, shots, new AbortController().signal, ({ id }, doing) => (going = `Shot ${number(id)}: ${doing}`)); // prettier-ignore
        await own(() => keepVoices(editor, take, all!));
        return { done: `${shots.length === 1 ? '1 shot was' : `${shots.length} shots were`} read: ${listed(all!.map(({ id, reading }) => `shot ${number(id)} takes ${seconds((reading.sound.length / reading.rate) * RATE)} s`), MOST_SHOTS)}.${left}` }; // prettier-ignore
      },
    ),
    line_up: tool(DOINGS.line_up.words, DOINGS.line_up.takes, (its) => does([{ do: 'line_up', ...its }])),
    caption: tool(
      'Begins the captions, in place of those there are. One is put right by edit',
      { from: { is: 'choice', of: ['script', 'speech'], words: 'script has the words that were written, timed by guess. speech listens to what is said, which takes a while, and knows English alone', needed: true } }, // prettier-ignore
      async ({ from }) => {
        if (from === 'script') return does([{ do: 'begin_captions' }]);
        if (!filesThatSpeak(project()).length) return refuse('Nothing on the timeline is heard, so there is nothing to write down.'); // prettier-ignore
        let words = '';
        const tell = (part?: number) => (going = `${words}${part === undefined ? '' : ` ${Math.floor(part * 100)}%`}`);
        let laid: Project | undefined;
        const writing = createWriting(editor, heard, async () => {
          await undragged();
          laid = project();
        });
        const done = await writing.write(new AbortController().signal, (to) => ((words = to), tell()), tell);
        if (laid && laid !== project()) parts.push({ before: laid, after: project() });
        return { done };
      },
    ),
    edit: {
      does: 'Does a list of edits as one step, or none of them where one cannot be done. Each is { do: name, … } with what choices of edits says it takes', // prettier-ignore
      // What it takes is read by `doAll`, as each edit takes something else.
      takes: { edits: { is: 'list', most: MOST_ASKED, words: 'What to do, in order', needed: true, of: {} } },
      work: (input) => does(isObject(input) ? input.edits : input),
    },
    look: tool(
      `Draws moments of the video as they will be in the file, up to ${MOST_SEEN} in one picture. Take a screenshot of the element it names to see them. Fewer are larger. It also says what is worth a look in all of the video`,
      {
        at: { is: 'times', most: MOST_SEEN, words: 'When, such as [0, 2.5]. The middle of each item, if it is left out' }, // prettier-ignore
        shape: { is: 'choice', of: Object.keys(FRAMES), words: 'As it is in another shape' },
      },
      async ({ at, shape = project().frame }) => {
        const its = project();
        const length = lengthOf(its);
        if (!length) refuse('There is nothing on the timeline to see yet.');
        const middles = [...new Set(items().flatMap(({ kind, item }) => (kind === 'picture' ? [Math.floor((item.at + endOf(item) - 1) / 2)] : [])))].sort((a, b) => a - b); // prettier-ignore
        const some = middles.filter((_, i) => middles.length <= MOST_SEEN || Math.floor((i * MOST_SEEN) / middles.length) !== Math.floor(((i - 1) * MOST_SEEN) / middles.length)); // prettier-ignore
        const frames = at?.length ? at.map(framesOf) : some.length ? some : [0];
        const past = frames.find((frame) => frame >= length);
        if (past !== undefined)
          refuse(`The video is ${seconds(length)} s, and there is nothing at ${seconds(past)} s.`);
        const drawn = await drawSheet(panel.sheet, its, frames, shape as FrameId, fileOf);
        if (!drawn) return refuse('Nothing can be drawn just now, as the graphics card was taken away. Ask again in a moment.'); // prettier-ignore
        const moments = `${frames.length === 1 ? '1 moment' : `${frames.length} moments`}, at ${listed(frames.map((frame) => `${seconds(frame)} s`), MOST_SEEN)}`; // prettier-ignore
        panel.looked(moments);
        panel.log(`It looked at ${moments}.`);
        const names = new Map(items().map(({ item }) => [item.id, `${item.id}, “${nameOf(its, item)}”`]));
        const small = drawn.small.map(
          (id) =>
            names.get(id) ?? (id === BACKDROP || id === BEHIND ? 'the background of a shot with no clip' : 'a caption'),
        );
        return {
          done: `They are drawn. Take a screenshot of the element named “${panel.pictured}”.`,
          moments: frames.map((frame) => ({
            at: seconds(frame),
            shows: its.layers.flatMap(({ kind, items }) => (kind === 'picture' ? items.filter((one) => one.at <= frame && frame < endOf(one)).map((one) => names.get(one.id)) : [])), // prettier-ignore
          })),
          ...(small.length ? { words_too_small: [...new Set(small)] } : {}),
          ...(drawn.problem ? { problem: drawn.problem } : {}),
          worth_a_look: await worth(setFrame(its, shape as FrameId)),
        };
      },
    ),
    undo: tool(
      'Takes back the last thing an assistant changed, unless somebody changed something since',
      {},
      async () => {
        await undragged();
        const last = steps.at(-1);
        if (!last) return refuse('There is nothing of an assistant’s to take back. What was done before the page was loaded cannot be.'); // prettier-ignore
        if (project() !== last.parts.at(-1)!.after) return refuse('Somebody at the page changed something since, and that would be taken back first. Ask them, or put it right by edit.'); // prettier-ignore
        if (last.parts.some((one, i) => i && one.before !== last.parts[i - 1]!.after)) return refuse('Somebody at the page changed something in the middle of it, so it cannot be taken back whole.'); // prettier-ignore
        for (const one of last.parts.toReversed()) {
          editor.undo();
          if (project() === one.before) continue;
          while (project() !== last.parts.at(-1)!.after && editor.canRedo) editor.redo();
          return refuse('It cannot be taken back, as too much has been done since the page was loaded.');
        }
        steps.pop();
        last.undone();
        return { done: 'It was taken back.' };
      },
    ),
    save: tool(
      'Begins to save the video, to where the browser puts what it downloads. How far it is comes with state, under saving. A person can cancel it at the page',
      {
        as: { is: 'choice', of: ['video', 'project'], words: 'An MP4, which is usual, or a .cutup, which another browser can open' }, // prettier-ignore
        shapes: { is: 'texts', words: `For a video, one file for each: ${Object.keys(FRAMES).join(', ')}. The one that is worked on, if it is left out` }, // prettier-ignore
        size: { is: 'choice', of: ['best', 'smaller'], words: 'How large the file is. What is not said here is as the person chose it last' }, // prettier-ignore
        under: { is: 'number', least: UNDER.least, most: UNDER.most, words: 'In place of size: each file is to stay under so many megabytes' }, // prettier-ignore
        cover: { is: 'choice', of: COVERS, words: 'A picture beside each video: of its title card, or of what is on show now' }, // prettier-ignore
        captions: { is: 'choice', of: WORDS, words: 'On the picture, as a file of subtitles beside it, or both' }, // prettier-ignore
        hide: { is: 'texts', words: 'The ids of layers whose picture is not to be in this file. They stay in the project, and their sound is heard' }, // prettier-ignore
        mute: { is: 'texts', words: 'The ids of layers whose sound is not to be in this file. They stay in the project, and their picture is seen' }, // prettier-ignore
      },
      async ({ as = 'video', shapes, size, under, cover, captions, hide = [], mute = [] }) => {
        if (as === 'project') return { done: await projects.export() };
        if (!lengthOf(project())) refuse('There is nothing on the timeline to save.');
        if (saver.on) refuse(`A video is being saved already. ${saver.words}.`);
        const odd = shapes?.find((one) => !Object.hasOwn(FRAMES, one));
        if (odd !== undefined) refuse(`There is no shape ${shown(odd)}. There is: ${listed(Object.keys(FRAMES))}.`);
        const tracks = tracksIn(project());
        for (const [ids, has, what] of [
          [hide, 'seen', 'picture'],
          [mute, 'heard', 'sound'],
        ] as const) {
          const none = ids.find((id) => !tracks.some((one) => one.id === id && one[has]));
          if (none !== undefined) refuse(`There is no layer ${shown(none)} with a ${what} to leave out. There is: ${listed(tracks.filter((one) => one[has]).map(({ id }) => id)) || 'none'}.`); // prettier-ignore
        }
        const frames = lengthOf(project());
        if (under !== undefined && under < leastFor(frames)) refuse(`It is too long to be a file of ${under} MB. The least it can be is ${leastFor(frames)} MB.`); // prettier-ignore
        saver.begin(
          shapes?.length ? [...new Set(shapes as FrameId[])] : [project().frame],
          {
            ...(size ? { size } : {}),
            ...(under === undefined ? {} : { size: 'under', under }),
            ...(cover ? { cover } : {}),
            ...(captions ? { words: captions } : {}),
          },
          { unseen: hide, unheard: mute },
        );
        return { done: 'It is being saved. Ask state how far it is, under saving, and what the file is called once it is there. Somebody has to watch it and listen to it before it is posted.' }; // prettier-ignore
      },
    ),
  };

  /** What comes of a call, whatever goes wrong with it, with what is different now. */
  const answered = async (name: string, tool: Tool, input: unknown): Promise<Answer> => {
    const [from, since] = [project(), told];
    let answer: Answer;
    try {
      answer = await tool.work(input);
    } catch (error) {
      if (!(error instanceof Refused || error instanceof Unheard)) console.warn(error);
      answer = { refused: error instanceof Refused || error instanceof Unheard ? error.message : `It went wrong: ${error instanceof Error ? error.message : 'nobody knows why'}.` }; // prettier-ignore
    }
    const [now, its] = [project(), name === 'undo' ? [] : step()];
    told = now;
    // Somebody at the page can have gone on until the first of its own changes.
    const begun = its[0]?.before ?? (name === 'undo' ? from : now);
    return {
      ...answer,
      ...(now === begun ? {} : { changed: differs(begun, now) }),
      ...(since === begun ? {} : { changed_by_somebody_else: differs(since, begun) }),
    };
  };

  async function call(name: string, input?: unknown): Promise<Answer> {
    const its = Object.hasOwn(TOOLS, name) ? TOOLS[name]! : undefined;
    if (!its) return { refused: `There is no tool ${shown(name)}. There is: ${listed(Object.keys(TOOLS))}.` };
    panel.show();
    if (its.now) return answered(name, its, input);
    let begun = false;
    let given = false;
    const work = before.then(async () => {
      if (given) return undefined;
      begun = true;
      ended = undefined;
      going = `${name} goes on`;
      const answer = await answered(name, its, input).finally(() => (going = ''));
      const words = 'refused' in answer ? `Not done: ${String(answer.refused)}` : String(answer.done);
      // What was looked at is said there, and what there is to choose from is nothing to anyone else.
      if ('refused' in answer || 'changed' in answer || !['choices', 'files', 'look'].includes(name)) panel.log(words); // prettier-ignore
      if (given) ended = answer;
      return answer;
    });
    before = work.catch(() => {});
    const answer = await Promise.race([work, wait(WAITS).then(() => undefined)]);
    if (answer) return answer;
    given = true;
    return begun
      ? { goes_on: `${going}. It goes on by itself. Ask state now and then: it has going_on until it is over, and then came_of_the_last.` } // prettier-ignore
      : { refused: `Something else is still going on: ${going}. Ask state how it stands, and ask this again once it is over. Nothing was changed.` }; // prettier-ignore
  }

  return {
    tools: Object.entries(TOOLS).map(([name, { does, takes }]) => ({
      name,
      does,
      takes: taken(takes),
    })),
    call,
  };
}
