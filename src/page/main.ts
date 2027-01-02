/** The page: files go in, are put together on the timeline, and play. Here all of its parts are brought together. */
import { setAloud } from '../core/aloud';
import { setCues } from '../core/cues';
import { add, addLayer, addMediaAs, findItem, setFrame, setTitle } from '../core/edits';
import {
  endOf,
  FRAMES,
  lengthOf,
  MOST_LAYERS,
  newProject,
  overlapAt,
  PARTS,
  RATE,
  type FrameId,
  type Media,
  type Project,
  type Span,
} from '../core/project';
import { partShown } from '../core/library';
import { comingOf, wayOf, isThroughout } from '../core/appearing';
import { setEvened } from '../core/grading';
import { captionsIn } from '../core/captions';
import { bestOf } from '../core/going';
import { CLOSING, isTitleOf } from '../core/cards';
import { planOf } from '../core/plan';
import { lengthAfter } from '../core/outcome';
import { placesIn } from '../core/backdrop';
import { fill, film, firstEmpty, itemsOf, nextToFilm, stops, withTitles } from '../core/shots';
import { addEffect, addSound, missing, scoreWith, withMusic } from '../core/tools';
import { unknownEffects } from '../draw/effects';
import { unknownTransitions } from '../draw/transitions';
import { giveApi } from './api';
import type { Assistant } from './assistant';
import type { Heard } from './writing';
import { idsOf, isOn, layerName } from './choosing';
import { createBin } from './bin';
import type { Captioning } from './captioning';
import { createCardButtons } from './carding';
import { checksDrawn } from './checking';
import { createCueing } from './cueing';
import { type Choice, createChoosers } from './choosers';
import { createClipboard } from './clipboard';
import { createDresser } from './dresser';
import { createSides } from './divider';
import { createEditor, OPEN } from './editor';
import { look, Unreadable } from './files';
import { createFaces } from './face';
import { createGuide } from './guide';
import { folds, isOpen, setOpen } from './folds';
import { createGuiding } from './guiding';
import { createHandles } from './handles';
import { createHushing } from './hushing';
import { createInspector } from './inspector';
import { createPlanning } from './planning';
import { HIDDEN } from './planrow';
import { createPointing } from './pointing';
import type { Keeping } from './keeping';
import { fileNameOf, isBlank, type KeptFile } from './kept';
import type { Library } from './library';
import type { Packs } from './packs';
import { createPicker } from './picker';
import { createMuting } from './muting';
import { createPlaying } from './playing';
import { createProjects, download, isBundle, type Projects } from './projects';
import { createPreviews } from './previews';
import { createLayouts } from './layouts';
import { createLining } from './lining';
import { beatsFrom } from '../core/onbeat';
import { turnsFrom } from '../core/onturn';
import { createToMusic } from './tomusic';
import { timeOf } from './times';
import { createWaiting } from './waiting';
import type { Posting } from './posting';
import type { Scripting } from './scripting';
import type { Sounding } from './sounding';
import { createSaved } from './saved';
import { createSaver } from './saver';
import { createSettings } from './settingspage';
import { createShaping } from './shaping';
import { stepsOf } from '../core/steps';
import { createSound } from './sound';
import { createStage } from './stage';
import { beginsAs, isTour, remember } from './starting';
import { openStore, type Store } from './store';
import { createTabs } from './tabs';
import { createThumbs } from './thumbs';
import { levelAt } from './lively';
import { createTimeline } from './timeline';
import { createBeating } from './beating';
import { createTones } from './tones';
import { createTools } from './tools';
import { createOnClip } from './onclip';
import { createMarking } from './marking';
import { createFormats } from './formats';
import { createZooming } from './zooming';
import { createWearing } from './wearing';
import { createWorth, type Lead } from './worth';

const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = find<HTMLCanvasElement>('stage');
const [play, time, status, said] = [find<HTMLButtonElement>('play'), find('time'), find('status'), find('said')];
const input = find<HTMLInputElement>('files');
const shape = find<HTMLSelectElement>('frame');

const OPENING = 'Opening…';
/** What everyone is to see, and what only someone who cannot see it has to be told. */
const tell = (words: string) => {
  status.textContent = words;
  undoes = undefined;
  takeBack.hidden = true;
};
/** What can be taken back by the button beside the words that say it was done, and only until something else is. */
let undoes: { readonly step: unknown } | undefined;
const takeBack = find<HTMLButtonElement>('take-back');
/** Says what was done to more than one thing at once, with a way back from it beside the words. */
const done = (words: string) => {
  tell(words);
  undoes = { step: editor.step };
  takeBack.hidden = false;
};
takeBack.addEventListener('click', () => {
  editor.undo();
  say('Undone');
  play.focus({ preventScroll: true });
});
const say = (words: string) => {
  // The same words again are only said where they are not quite the same.
  said.textContent = said.textContent === words ? `${words}\u00a0` : words;
};

/** Once it is known what there is to keep it in. Until then nobody can do anything. */
let keeping: Keeping | undefined;
let assistant: Promise<Assistant> | undefined;
let projects: Projects | undefined;
const files = new Map<string, File>();
const fileOf = (media: string) => files.get(media);
const editor = createEditor(newProject(), changed, withMusic);
const sound = createSound(
  (media) => {
    const names = editor.project.media.filter(({ id }) => media.includes(id)).map(({ name }) => name);
    tell(`The sound of ${names.join(', ')} could not be read.`);
  },
  () => later(),
);
/** The cards whose words are smaller than they are meant to be read at. */
let small: readonly string[] = [];
const stage = createStage(canvas, fileOf, tell, (items) => {
  small = items;
  later();
});
const playing = createPlaying(stage, sound, moved, (project) => muting.heard(project));
/** The same project to be seen or heard here in another way. */
const again = () => {
  void playing.set(onclip.plain(editor.project), editor.busy);
  show();
};
const muting = createMuting(again);
/** Mutes a layer while one edits, or has it heard again, and says what that is not. */
const mute = (id: string) => {
  const [is, words] = [!muting.has(id), layerName(editor.project, id)];
  muting.set(id, is);
  tell(is ? `${words} is muted while you edit. The video you export still has it.` : `${words} is heard again.`);
};
const plays = () => playing.on;
const frame = () => Math.max(0, Math.min(lengthOf(editor.project) - 1, Math.floor(playing.seconds * RATE + 1e-6)));
const go = (to: number) => void playing.go(to);
const playPause = () => {
  if (playing.on) void playing.pause();
  else {
    library?.quiet();
    playing.play();
  }
};
/** Up to where it plays by itself, to show how something comes on, and is then held. */
let until = Infinity;
const watch = (from: number, to: number) => {
  void playing.pause().then(async () => {
    await playing.go(from);
    until = to;
    library?.quiet();
    playing.play();
  });
};
/**
 * The first frame at which the words of a card are in their place, or the last it has. Of one that moves for as long as
 * it is there `bestOf` has which, and it is seen `throughout`.
 */
const cardFrom = (id: string) => {
  const { item, items, i } = findItem(editor.project, id)!;
  const from = item.at + overlapAt(items, i);
  const { what } = item;
  const its = what.kind === 'title' ? what.appears : undefined;
  if (its && isThroughout(its.id)) return { from: item.at, whole: item.at + bestOf(its.id, item.lasts), throughout: true }; // prettier-ignore
  return { from, whole: Math.min(from + (its && wayOf(its.id) ? its.lasts - (its.gone ?? 0) : 0), endOf(item) - 1) };
};
const thumbs = createThumbs(fileOf, plays, () => later());
const tones = createTones(editor, thumbs);
const beating = createBeating(editor, {
  fit: () => toMusic(),
  beats: (media, lasts) => sound.beats(media, lasts),
  has: (media) => files.has(media),
  say,
  steady: {
    is: () => timeline.beats,
    set(is) {
      setOpen('beat', is);
      timeline.beats = is;
    },
  },
});
const cueing = createCueing(editor, { library: () => withLibrary(), on: () => !!keeping, say });
const onclip = createOnClip(editor, { frame, go, plays, pause: () => void playing.pause(), again, tell });
const zooming = createZooming(editor, { onclip, frame, go, watch, say, tell });
const marking = createMarking(editor, { onclip, frame, go, watch, say, tell });
const formats = createFormats(editor, { onclip, frame, take: (all, after) => takeFiles(all, after), say, tell });
const tools = createTools(editor, { frame, say, tell, silences: () => hushing.press(), zoom: (id) => zooming.open(id) }); // prettier-ignore
const framesOf = (media: string) =>
  Math.ceil((editor.project.media.find(({ id }) => id === media)?.lasts ?? 0) / PARTS);
const hushing = createHushing(editor, {
  ...{ say, tell, done, changed: () => later() },
  loud: (media) => sound.allLoud(media, framesOf(media)),
});
const timeline = createTimeline({
  tool: (key, shift) => tools.key(key, shift),
  marks: (item) => hushing.marks(item),
  see(id) {
    // What is changed of it is to be seen as it is changed, and not something else.
    const found = findItem(editor.project, id);
    if (!found || plays()) return;
    const { item, layer } = found;
    const { from, whole, throughout } = cardFrom(id);
    // Not at a card whose words are not there yet either.
    if (
      layer.kind === 'picture' &&
      (frame() < (whole > from && !throughout ? whole : item.at) || frame() >= endOf(item))
    )
      go(whole);
  },
  isMuted: (id) => muting.has(id),
  mute,
  zoom: (id, zoom) => zooming.open(id, zoom),
  mark: (id, mark) => marking.open(id, mark),
  part: (id) => toPart(id),
  caption(which) {
    toWords('captions');
    void written?.then(() => captioning?.choose(which));
    const one = captionsIn(editor.project).find(({ media, i }) => media === which.media && i === which.i);
    if (one) go(one.at + comingOf(editor.project.appears, one.ends - one.at));
  },
  ...{ editor, frame, go, playPause, say, thumbs },
  loud(media) {
    const frames = framesOf(media);
    return frames ? sound.loud(media, frames) : undefined;
  },
});
timeline.beats = isOpen('beat');
const sides = createSides();
const tabs = createTabs(
  () => {
    withScript();
    showWorked();
  },
  (side) => sides.open(side),
);
const around = { editor, thumbs, previews: createPreviews(), frame, go, plays, say };
const picker = createPicker(around);
const dresser = createDresser(around);
const choosers = createChoosers(
  editor,
  () => {
    picker.show();
    dresser.show();
  },
  () => tabs.go('details'),
);
const clipboard = createClipboard(editor, { frame, go, say, changed: () => later() });
const shaping = createShaping(editor, { fileOf, frame, plays, say, tell });
/** Puts in the title and the credits, or whichever is not there. */
function addThem(): void {
  const [first] = missing(editor.project);
  const its = (project: Project) =>
    project.layers.flatMap(({ items }) => items).find(({ what }) => what.kind === 'title' && what.style === first)?.id;
  const before = editor.project;
  const put = editor.edit(withTitles, {
    choose: (next) => ({ kind: 'item', id: its(next)! }),
  });
  if (!put) return tell('There is no room for them.');
  const came = missing(before).filter((one) => !missing(editor.project).includes(one));
  done(`${came.length > 1 ? 'Title and credits are' : first === 'title' ? 'A title is' : 'Credits are'} in, and can be changed in the details.${lengthAfter(before, editor.project)}`); // prettier-ignore
  const item = findItem(editor.project, its(editor.project)!);
  if (!item) return;
  go(item.item.at + overlapAt(item.items, item.i));
  tabs.go('details');
  // What is there is to be typed over at once. On a phone the keyboard would come up over the card.
  const says = find('details-panel').querySelector('textarea');
  if (matchMedia('(min-width: 900px)').matches) says?.select();
}
/** Goes to where something is put right that the checks have found. */
const lead = (to: Lead) => {
  if (to === 'hook') return toPart(to);
  if (to === 'files') tabs.go(to);
  else toWords(to);
  find('panels').scrollIntoView({ block: 'nearest' });
  // One that is added again by the same name comes back to its place.
  if (to === 'files') input.click();
};
const worth = createWorth(editor, { go, watch, lead, has: (media) => files.has(media), say, tell });
const guiding = createGuiding(() => editor.project, {
  look: () => checksDrawn(editor.project, fileOf).catch((error: unknown) => console.warn(error)),
  silences: () => hushing.all(),
  cards: () => addThem(),
  music: () => find('music').click(),
  sounds: () => openSounds(),
  even() {
    editor.edit((from) => setEvened(from, {}));
    done('The light and the colours of your clips are being made more alike. How is under Settings, Colour.');
  },
  tour: () => projects?.tour(),
  earlier: () => (projects?.others ? () => find('projects').click() : undefined),
  prompter: () => {
    toWords('script');
    void written?.then(() => find('read').click());
  },
  step(id) {
    if (id === 'pack') find('packs').click();
    else if (id === 'clips') {
      // Once all are there it only leads to them, and nobody is asked for more.
      tabs.go('files');
      if (!stepsOf(editor.project).find((one) => one.id === id)?.done) return input.click();
    } else if (id === 'save') find('save').click();
    else if (id === 'post') return writePost();
    else if (id === 'script') {
      toWords('script');
      // Where there is nothing yet, whoever comes can type at once.
      void written?.then(() => (editor.project.script?.length ? find('script-panel').querySelector('textarea')?.focus() : scripting?.start())); // prettier-ignore
    } else if (id === 'voice') {
      // What comes after it is said while nothing is chosen.
      editor.choose(undefined);
      toWords('script');
      void written?.then(() => find('read-all').click());
    } else {
      toWords('captions');
      void written?.then(() => {
        if (captionsIn(editor.project).length) return;
        const [begins, hears] = [find<HTMLButtonElement>('begin-captions'), find('hear-captions')];
        // By the words that were written, where there are any.
        if (!begins.disabled) begins.click();
        else if (!captioning?.listening) hears.click();
      });
    }
    if (id !== 'save' && id !== 'pack') find('panels').scrollIntoView({ block: 'nearest' });
  },
}, worth); // prettier-ignore
/** Its row in the script, where the parts of the plan that have no shot yet lie among those that do. */
const rowOf = (id: string) => find('shots').querySelectorAll('.shot')[(editor.project.script ?? []).findIndex((one) => one.id === id)]; // prettier-ignore
/** Goes on with a shot where the script is written. */
const toShot = (id: string) => {
  toWords('script');
  void written?.then(() => {
    rowOf(id)?.querySelector('textarea')?.focus();
    rowOf(id)?.scrollIntoView({ block: 'nearest' });
  });
};
/** Goes to a part of the plan. A card that is there is chosen itself, as all there is to say of it is said of that. */
const toPart = (id: string) => {
  const part = planOf(editor.project).find((one) => one.id === id);
  if (!part) return;
  const { kind, spans } = part;
  if (spans[0]) go(spans[0].from);
  const styles: readonly string[] = kind === 'title' ? ['title'] : kind === 'credits' ? CLOSING : [];
  const card = editor.project.layers.flatMap(({ items }) => items).find(({ what }) => styles.some((style) => isTitleOf(what, style))); // prettier-ignore
  editor.choose(card ? { kind: 'item', id: card.id } : { kind: 'part', id });
  tabs.go('details');
  // On a phone the details are under the timeline, and what is still to do is done there.
  if (!spans.length) find('panels').scrollIntoView({ block: 'nearest' });
};
/** Goes to a shot in the script, and presses what is there for it to be seen or heard. */
const make = (id: string, by: 'film' | 'voice') => {
  toShot(id);
  void written?.then(() => {
    rowOf(id)
      ?.querySelector<HTMLElement>(by === 'film' ? '.film input' : '.voice [data-does="read"]')
      ?.click();
  });
};
const lining = createLining(editor, done);
const toMusic = createToMusic(editor, done);
const planning = createPlanning(editor, { say, toShot, make, cards: () => addThem(), lineUp: () => lining(false) });
const pointing = createPointing(editor, { frame, go, say, tell });
const layouts = createLayouts(editor, { pick: (place) => pick(place), again: () => handles.show(), say, tell });
const inspector = createInspector(editor, {
  ...{ open: (choice: Choice) => choosers.open(choice), say },
  small: (id) => small.includes(id),
  pick: (place) => pick(place),
  muting: { has: (id) => muting.has(id), toggle: mute },
  ...{
    clipboard,
    tools,
    hushing,
    beating,
    shaping,
    guiding,
    planning,
    pointing,
    formats,
    zooming,
    marking,
    layouts,
    frame,
  },
  shelve(id) {
    const item = findItem(editor.project, id)?.item;
    const of = item && 'media' in item.what ? item.what.media : undefined;
    const media = editor.project.media.find((one) => one.id === of);
    if (item && media) shelve(media, partShown(item, media));
  },
  more: {
    pictures: () => packs?.pictures() ?? [],
    take: async (id) => packs?.take(id),
    fileOf,
    choose: (id, file) =>
      void takeFiles([file], (from, media) => (media.kind === 'image' ? setTitle(from, id, { picture: media.id }) : undefined)), // prettier-ignore
    say,
    watch(id, leaves) {
      const { from, whole, throughout } = cardFrom(id);
      if (leaves && !throughout) {
        const { item } = findItem(editor.project, id)!;
        const takes = item.what.kind === 'title' ? (item.what.leaves?.lasts ?? 0) : 0;
        return watch(Math.max(item.at, endOf(item) - takes - RATE), Math.min(endOf(item), lengthOf(editor.project)) - 1); // prettier-ignore
      }
      // A little more, for it to be seen at rest.
      watch(
        from,
        Math.min(
          throughout ? endOf(findItem(editor.project, id)!.item) - 1 : whole + RATE / 2,
          lengthOf(editor.project) - 1,
        ),
      );
    },
  },
});
const handles = createHandles(editor, {
  frame,
  plays: () => plays() || !!onclip.on,
  place: shaping.place,
  press: (id, at) => marking.press(id, at),
  inside: (id) => layouts.inside(id),
});
const pick = (place: string) => {
  wanted = place;
  input.click();
};
const waiting = createWaiting(editor, frame, pick);
const saver = createSaver({
  ...{ project: () => editor.project, frame, fileOf, sound, say, worth },
  posted: () => projects?.posted(),
  written: () => writePost(),
  muted: () => muting.quiet(editor.project),
  // As it is called at the top. One that has no name by anything in it goes by that of the app.
  name: (shape, ending = 'mp4') =>
    fileNameOf([keeping?.title.replace(/^Untitled$/, '') || 'Cutup', shape].filter(Boolean).join(' '), ending),
});
const guide = createGuide(() => editor.project);
const bin = createBin(editor, timeline, thumbs, say, (media) => !!packs?.lists(media), (media) => shelve(media), (media) => sound.loud(media, framesOf(media))); // prettier-ignore
/** Keeps a file, or part of one, in the library. */
function shelve(media: Media, part?: Span): void {
  withLibrary()
    .then((library) => library.keep(media, part))
    .then(tell, noLibrary);
}
/** The words that go with the video where it is posted, once somebody wants them. */
let posting: Posting | undefined;
let writing: Promise<Posting> | undefined;
function writePost(): void {
  writing ??= import('./posting').then(({ createPosting }) =>
    createPosting(editor, { journal: (words) => projects?.posted(words) }),
  );
  writing.then(
    (its) => (posting = its).open(),
    (error: unknown) => {
      console.warn(error);
      writing = undefined;
      tell('The post could not be opened. Reload the page to try again.');
    },
  );
}
const faces = createFaces({
  ...{ project: () => editor.project, fileOf },
  busy: () => plays() || saver.on || editor.busy,
  had: () => keeping?.pictured,
  made: async (picture) => keeping?.picture(picture),
});
const worn = createWearing(find<HTMLButtonElement>('wearing'));
const showCards = createCardButtons(find('cards'), editor, {
  frame,
  go,
  say,
  edited: () => tabs.go('details'),
  fileOf,
});

/** Makes a file known everywhere by the id it is to have, before the project has it. */
async function ready(id: string, { kind, heard, lasts }: Omit<Media, 'id'>, file: File, had: KeptFile | undefined) {
  if (heard) await sound.open(id, file, lasts / PARTS / RATE);
  if (kind === 'video') await stage.open(id, file);
  files.set(id, file);
  keeping?.add(id, file, had);
}

/** What is to be kept with the project as soon as it is known where that is. */
const regained: (() => void)[] = [];
/** All there is of packs is fetched once somebody wants one, or has one on. */
let packs: Packs | undefined;
let packing: Promise<Packs> | undefined;
let store: Store | undefined;
const withPacks = (): Promise<Packs> =>
  (packing ??= import('./packs').then(async ({ createPacks }) => {
    const made = createPacks({
      ...{ store, editor, fileOf, download, tell, say, changed: later, keeping: () => keeping },
      // It is listened to under a name that no file of a project has, and let go of.
      look: (file) => look(file, (lasts) => sound.open('a pack', file, lasts)).finally(() => sound.close('a pack')),
      ready,
    });
    await made.begin();
    packs = made;
    later();
    return made;
  }));
const noPacks = (error: unknown) => {
  console.warn(error);
  tell('Packs could not be opened.');
};

/** The library, once it is opened, or something is to be kept in it. It has the clips of all packs too. */
let library: Library | undefined;
let shelved: Promise<Library> | undefined;
const withLibrary = (): Promise<Library> =>
  (shelved ??= Promise.all([import('./library'), withPacks()]).then(([{ createLibrary }, packs]) => {
    library = createLibrary({
      ...{ store, editor, packs, fileOf, ready, say, timeline, busy: plays },
      keeping: () => keeping,
      forget(id) {
        sound.close(id);
        files.delete(id);
      },
      look: (file) =>
        look(file, (lasts) => sound.open('the library', file, lasts)).finally(() => sound.close('the library')),
      hush: () => void playing.pause(),
      more: () => cueing.renew(),
    });
    return library;
  }));
const noLibrary = (error: unknown) => {
  console.warn(error);
  // Only where it never came, or there would be two of it.
  if (!library) shelved = undefined;
  tell('The library could not be opened. Reload the page to try again.');
};

/** The page that music and effects are made on, which is over the rest. What was made on it stays until the page is loaded again. */
let sounding: Promise<Sounding> | undefined;
/** Whether the page came from this computer, which alone can have what makes sounds: `build/maker.ts` answers nobody else. */
const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const noSounds = find<HTMLDialogElement>('no-sounds');
find('no-sounds-close').addEventListener('click', () => noSounds.close());
function openSounds(): void {
  if (!isLocal) return noSounds.showModal();
  (sounding ??= Promise.all([import('./sounding'), withLibrary(), withPacks()]).then(
    ([{ createSounding }, library, packs]) =>
      createSounding({
        ...{ library, packs, say },
        project: () => editor.project,
        use: async (file, music) => {
          const at = frame();
          let id: string | undefined;
          await takeFiles([file], (from, media) => {
            const next = music ? scoreWith(from, media.id) : addEffect(from, media.id, at);
            if (next !== from) id = media.id;
            return next === from ? undefined : next;
          });
          return id;
        },
        look: (file) => look(file, (lasts) => sound.open('a take', file, lasts)).finally(() => sound.close('a take')),
        // By a name of its own, as the next may be looked at meanwhile.
        listen: async (file, lasts) => {
          const id = 'music that was made';
          const long = lasts / PARTS / RATE;
          try {
            if ((await sound.open(id, file, long)) !== 'some') return undefined;
            const [found, loud] = await Promise.all([sound.beats(id, long), sound.wholeLoud(id, Math.ceil(long * RATE))]); // prettier-ignore
            return found && loud && { lasts, loud, beats: beatsFrom(found.beats, lasts), turns: turnsFrom(found.turns, lasts) }; // prettier-ignore
          } finally {
            sound.close(id);
          }
        },
      }),
  ))
    .then((its) => {
      library?.quiet();
      void playing.pause();
      its.open();
    })
    .catch((error: unknown) => {
      console.warn(error);
      sounding = undefined;
      tell('The page for sounds could not be opened. Reload the page to try again.');
    });
}
document.addEventListener('click', ({ target }) => {
  if ((target as Element).closest('[data-sounds]')) openSounds();
});

/**
 * What is pressed in a panel before its own code has come, which would do nothing and say nothing. It is done once the code is
 * here, by what this gives, or let go of if that never comes.
 */
function early(panel: string): (here: boolean) => void {
  const pressed: HTMLButtonElement[] = [];
  const hear = ({ target }: Event) => {
    const one = (target as Element).closest('button');
    if (one) pressed.push(one);
  };
  find(panel).addEventListener('click', hear);
  return (here) => {
    find(panel).removeEventListener('click', hear);
    if (here) for (const one of pressed) one.click();
  };
}

/** How what is said in a file is come by. */
const heard: Heard = {
  speech: (media, from, to) => sound.speech(media, from, to),
  loud(media) {
    const its = editor.project.media.find(({ id }) => id === media);
    return its?.heard && files.has(media) ? sound.allLoud(media, framesOf(media)) : 'none';
  },
};
/** Files that come by another way than being dropped, each lot after the last, with all of a lot as one step back. */
async function takeFiles(all: readonly File[], after?: (project: Project, media: Media) => Project | undefined) {
  const first = !lengthOf(editor.project);
  const work = opening.then(() => open(all, after));
  opening = work.catch(() => undefined);
  const done = await work;
  if (first && lengthOf(editor.project)) timeline.fit();
  return done;
}

/** The script and the captions, which are woven together, once their panel is opened. */
let scripting: Scripting | undefined;
let captioning: Captioning | undefined;
let written: Promise<void> | undefined;
function withScript(wanted = find('panels').dataset.tab === 'script'): void {
  captioning?.show();
  scripting?.show();
  if (!wanted) return;
  if (written) return;
  const done = early('script-panel');
  written = Promise.all([import('./scripting'), import('./captioning')])
    .then(([{ createScripting }, { createCaptioning }]) => {
      captioning = createCaptioning(editor, {
        ...{ frame, go, say, watch, small: (name) => small.includes(name) },
        ...heard,
        weave: () => scripting?.show(),
        follows: () => !!scripting?.follows,
      });
      scripting = createScripting(editor, say, {
        go,
        quiet: () => void playing.pause(),
        take: takeFiles,
        part: toPart,
        captions: () => captioning!.rows(),
        on: (shot) => {
          worked = shot;
          showWorked();
        },
        lineUp: () => lining(true),
      });
      captioning.show();
      scripting.show();
      done(true);
    })
    .catch((error: unknown) => {
      console.warn(error);
      written = undefined;
      done(false);
      tell('The script could not be opened. Reload the page to try again.');
    });
}
/** Has the script or the captions in sight. */
function toWords(what: 'script' | 'captions'): void {
  tabs.go('script');
  void written?.then(() => scripting?.see(what));
}
/** The shot that is worked on in the script, all of which is marked on the timeline for as long as its panel is open. */
let worked: string | undefined;
function showWorked(): void {
  const shot = find('script-panel').checkVisibility() ? worked : undefined;
  const its = new Set(shot === undefined ? [] : itemsOf(editor.project, shot).map(({ id }) => id));
  for (const one of find('rows').querySelectorAll<HTMLElement>('.item'))
    one.classList.toggle('worked', its.has(one.dataset.id!));
}

/** What is set once, or seldom, away from the timeline. Some of it comes with the script and the captions. */
const settings = createSettings(editor, {
  opened() {
    withScript(true);
    show();
  },
  closed: () => show(),
  timed: () => moved(),
});

/** All that shows the project, once for however much was changed. */
function show(): void {
  const { project } = editor;
  // What was said of it is as old as the button, once something else is done.
  if (undoes && undoes.step !== editor.step) tell('');
  for (const media of project.media) thumbs.want(media);
  tones.show();
  beating.show();
  cueing.show();
  const { width, height } = FRAMES[project.frame];
  find('picture').style.setProperty('--ratio', String(width / height));
  canvas.style.aspectRatio = `${width} / ${height}`;
  shape.value = project.frame;
  find<HTMLButtonElement>('undo').disabled = !editor.canUndo;
  find<HTMLButtonElement>('redo').disabled = !editor.canRedo;
  const own = isOn(editor.chosen);
  find<HTMLButtonElement>('delete').disabled = !own;
  // It is about placing something, so there has to be something to place.
  const only = find('only');
  only.hidden = only.getAttribute('aria-pressed') !== 'true' && !idsOf(editor.chosen).some((id) => findItem(project, id)?.layer.kind === 'picture'); // prettier-ignore
  clipboard.show();
  if (keeping) projects?.show();
  posting?.show();
  worn.show(project);
  saver.show();
  guide.show();
  guiding.show();
  find<HTMLButtonElement>('split').disabled = !lengthOf(project);
  for (const [id, kind, most] of [
    ['add-picture', 'picture', MOST_LAYERS.picture],
    ['add-sound', 'sound', MOST_LAYERS.sound],
  ] as const)
    // prettier-ignore
    find<HTMLButtonElement>(id).disabled = project.layers.filter((one) => one.kind === kind).length >= most;
  timeline.show();
  if (project.pack?.from && keeping && !packing) withPacks().catch(noPacks);
  packs?.show();
  library?.show();
  showCards();
  bin.show();
  choosers.show();
  picker.show();
  dresser.show();
  captioning?.show();
  scripting?.show();
  const item = editor.chosen && findItem(project, editor.chosen.id)?.item;
  scripting?.choose(item?.shot);
  showWorked();
  inspector.show();
  settings.show();
  moved();
}
let ways: { readonly of: Project; readonly all: readonly number[] } | undefined;
/** Where the next shot begins, or the one before. Well into a shot that is its own beginning, as with songs. */
const shotBy = (by: -1 | 1): number | undefined => {
  const { project } = editor;
  if (ways?.of !== project) ways = { of: project, all: [0, ...stops(project)] };
  const at = frame();
  return by > 0 ? ways.all.find((one) => one > at) : ways.all.findLast((one) => one < (at > RATE ? at - RATE + 1 : at));
};
const [before, after] = [find<HTMLButtonElement>('before'), find<HTMLButtonElement>('after')];
for (const [one, by] of [[before, -1], [after, 1]] as const) one.addEventListener('click', () => go(shotBy(by) ?? 0)); // prettier-ignore
let asked = 0;
/** Not at once, as much can come of one press, or of many small pictures. */
function later(): void {
  asked ||= requestAnimationFrame(() => {
    asked = 0;
    show();
  });
}
function changed(): void {
  void playing.set(onclip.plain(editor.project), editor.busy);
  keeping?.changed();
  // How it begins is not known yet, and is not to be forgotten for that.
  if (keeping && !find('app').inert && !isTour(keeping.id)) remember(editor.project);
  faces.changed();
  show();
}
let [loud, heardAt] = [0, -1];
/** Told with each frame as it plays, so it does no more than it has to. */
function moved(): void {
  if (!playing.on) until = Infinity;
  else if (frame() >= until) {
    until = Infinity;
    void playing.pause();
    return;
  }
  const length = lengthOf(editor.project);
  const words = playing.on ? 'Pause' : 'Play';
  if (play.title !== words) {
    play.title = words;
    play.setAttribute('aria-label', words);
    play.querySelector('use')!.setAttribute('href', `#i-${words.toLowerCase()}`);
  }
  play.disabled = !length;
  const at = `${timeOf(frame())} of ${timeOf(length)}`;
  if (time.textContent !== at) time.textContent = at;
  [before.disabled, after.disabled] = [!length || !frame(), !length || shotBy(1) === undefined];
  timeline.at(frame(), playing.on, playing.seconds * RATE);
  // How loud it is, on the button that plays it, once for each frame.
  if (!playing.on || frame() !== heardAt) {
    heardAt = frame();
    loud = playing.on ? levelAt(playing.mix, playing.seconds, loud) : 0;
    play.style.setProperty('--loud', loud.toFixed(2));
  }
  onclip.show();
  handles.show();
  waiting.show();
  // As it plays nobody sets anything, and the rows wait.
  if (!playing.on) inspector.at();
  captioning?.at(frame(), playing.on);
  scripting?.at(frame(), playing.on);
  shaping.show();
}

/** Goes on with a project from elsewhere, and says what of it is not here, after `more`. */
async function use(next: Project, more: readonly string[] = []): Promise<void> {
  const [unknown, odd] = [unknownTransitions(next), unknownEffects(next)];
  const lost = next.media.filter(({ id }) => !files.has(id)).map(({ name }) => name);
  const words = [
    ...more,
    unknown.length ? `${unknown.join(', ')} is not known here, so there is a fade in its place.` : '',
    odd.length ? `${odd.join(', ')} is not known here, and is left out.` : '',
    lost.length ? `${lost.join(', ')} is not here, and is left out. Add it again to have it back.` : '',
  ];
  tell(words.filter(Boolean).join(' '));
  editor.load(next);
  await playing.set(next);
}
/** The same of one whose files come with it, and are what it says of them. */
async function takeUp(next: Project, kept: ReadonlyMap<string, File>, more: readonly string[]): Promise<void> {
  const its = new Map(kept);
  const lost = next.media.filter(({ id }) => !its.has(id)).map(({ id }) => id);
  // What came with its pack is had from there again, as a font that is gone would change every card.
  if (lost.length && next.pack?.from)
    try {
      for (const [id, { file, had }] of await (await withPacks()).found(next, lost)) {
        its.set(id, file);
        regained.push(() => keeping?.add(id, file, had));
      }
    } catch (error) {
      noPacks(error);
    }
  await Promise.all(
    next.media.map(async ({ id, kind, heard, lasts }) => {
      const file = its.get(id);
      if (!file) return;
      if (heard) await sound.open(id, file, lasts / PARTS / RATE);
      if (kind === 'video') await stage.open(id, file);
      files.set(id, file);
    }),
  );
  await use(next, more);
  timeline.fit();
}

/**
 * The files, each known to the project, or named as one that is not. `after` goes on from each in the same step, and gives
 * nothing where there is no room for it.
 */
async function open(all: readonly File[], after?: (project: Project, media: Media) => Project | undefined) {
  const [ids, wrong]: string[][] = [[], []];
  for (const file of all) {
    // It is asked for in many places by this id before the project has it, and others may be given out meanwhile.
    // One that is missing from the project comes back to its place.
    const lost = editor.project.media.find((one) => !files.has(one.id) && one.name === file.name);
    const id = lost?.id ?? editor.reserve();
    try {
      const about = await look(file, (lasts) => sound.open(id, file, lasts));
      if (lost) {
        const same = (['kind', 'lasts', 'width', 'height', 'heard'] as const).every((key) => about[key] === lost[key]);
        if (!same) throw new Unreadable(`${file.name} is not the one that is missing. Give it another name to add it.`);
        if (about.kind === 'video') await stage.open(id, file);
        files.set(id, file);
        keeping?.add(id, file);
        playing.renew();
        changed();
        ids!.push(id);
        continue;
      }
      if (about.kind === 'video') await stage.open(id, file);
      files.set(id, file);
      const done = editor.edit((from) => {
        const next = addMediaAs(from, about, id);
        const media = next.media.find((one) => one.id === id);
        if (!media) return from;
        return after ? (after(next, media) ?? from) : next;
      }, { doing: OPEN }); // prettier-ignore
      if (!done) throw new Unreadable(`There is no room for ${file.name}.`);
      keeping?.add(id, file);
      ids!.push(id);
    } catch (error) {
      sound.close(id);
      files.delete(id);
      wrong!.push(error instanceof Unreadable ? error.message : `${file.name} could not be opened.`);
    }
  }
  editor.settle(OPEN);
  bin.came(ids!);
  return { ids: ids!, wrong: wrong!.join(' ') };
}

let opening: Promise<unknown> = Promise.resolve();
/** One lot after another, as each is lined up after the last. All of a lot is one step back. */
function bring(all: readonly File[], place?: string): void {
  if (!all.length) return;
  const pack = all.find(({ name }) => /\.cutuppack$/i.test(name));
  if (pack) {
    void withPacks()
      .then((packs) => packs.bring(pack))
      .catch(noPacks);
    bring(all.filter((one) => one !== pack));
    return;
  }
  const clips = all.find(({ name }) => /\.cutupclips$/i.test(name));
  if (clips) {
    tell(OPENING);
    withLibrary()
      .then((library) => library.unpack(clips))
      .then(tell, noLibrary);
    bring(all.filter((one) => one !== clips));
    return;
  }
  const whole = all.find(isBundle);
  if (whole) {
    projects?.bring(whole);
    return;
  }
  opening = opening.then(async () => {
    tell(OPENING);
    const first = !lengthOf(editor.project);
    // Sounds come last, as music is as long as the picture.
    const sounds = all.filter(({ type }) => type.startsWith('audio/'));
    const others = all.filter((one) => !sounds.includes(one));
    // For the shots, as they were filmed, by the numbers that a camera or a phone gives them.
    if (nextToFilm(editor.project) || firstEmpty(editor.project))
      others.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const [filmed, filled]: [string[], string[]] = [[], []];
    let scored = '';
    const { wrong } = await open([...others, ...sounds], (project, media) => {
      if (media.kind === 'font') return project;
      if (media.kind === 'sound') {
        const next = addSound(project, media.id);
        const its = next.layers.find(({ items }) =>
          items.some(({ what }) => 'media' in what && what.media === media.id),
        );
        // The first is taken for its music, which is as long as the picture, and nobody asked for that in so many words.
        if (its?.under !== undefined && !project.layers.some(({ id, under }) => id === its.id && under !== undefined)) scored = media.name; // prettier-ignore
        return next;
      }
      // Where it was dropped, and then wherever something is still to come.
      const given = place === undefined ? undefined : findItem(project, place)?.item;
      const empty = given?.what.kind === 'empty' ? given : firstEmpty(project);
      if (empty) {
        const next = fill(project, empty.id, media.id);
        if (next === project) return undefined;
        filled.push(`${media.name} is at ${timeOf(empty.at)}`);
        return next;
      }
      const shot = media.kind === 'video' ? nextToFilm(project) : undefined;
      if (shot) {
        const next = film(project, shot.id, media.id);
        if (next === project) return undefined;
        filmed.push(`${media.name} is shot ${project.script!.indexOf(shot) + 1}`);
        return next;
      }
      return add(project, project.layers.find((layer) => layer.kind === 'picture')!.id, { media: media.id });
    });
    const left = placesIn(editor.project).length;
    const did = [filled.length ? `${filled.join(', ')}, where it was empty.${left ? ` ${left} more to fill.` : ''}` : '', filmed.length ? `${filmed.join(', ')}.` : '', scored ? `${scored} is under the picture, ends with it, and goes quieter under speech.` : ''].filter(Boolean); // prettier-ignore
    const words = [wrong, ...did].filter(Boolean).join(' ');
    // A pack that came with them may have been put on meanwhile, and what was said of that is not to go unread.
    if (did.length) done(words);
    else if (words || status.textContent === OPENING) tell(words);
    if (first) timeline.fit();
  });
}

/** The place that a file is being chosen for. */
let wanted: string | undefined;
input.addEventListener('change', () => {
  bring([...(input.files ?? [])], wanted);
  [input.value, wanted] = ['', undefined];
});
input.addEventListener('cancel', () => (wanted = undefined));
const music = find<HTMLInputElement>('music');
music.addEventListener('change', () => {
  bring([...(music.files ?? [])]);
  music.value = '';
});
document.addEventListener('dragover', (event) => event.preventDefault());
document.addEventListener('drop', (event) => {
  event.preventDefault();
  const on = event.target as HTMLElement;
  const place = waiting.at(event) ?? on.closest<HTMLElement>('#rows .item')?.dataset.id; // prettier-ignore
  bring([...(event.dataTransfer?.files ?? [])], place);
});

play.addEventListener('click', playPause);
const press = (id: string, by: () => void) => find(id).addEventListener('click', by);
for (const id of ['packs', 'wearing'])
  press(
    id,
    () =>
      void withPacks()
        .then((packs) => packs.open())
        .catch(noPacks),
  );
press('to-library', () => void withLibrary().then((library) => library.open(true)).catch(noLibrary)); // prettier-ignore
press('these', () => void library?.open(false));
press('undo', () => editor.undo());
press('redo', () => editor.redo());
press('split', () => timeline.split());
press('delete', () => timeline.remove());
press('in', () => timeline.zoom(1.5));
press('out', () => timeline.zoom(1 / 1.5));
press('fit', () => timeline.fit());
press('snap', () => {
  timeline.snaps = !timeline.snaps;
  find('snap').setAttribute('aria-pressed', String(timeline.snaps));
});
const showPlan = () => find('plan').setAttribute('aria-pressed', String(!isOpen(HIDDEN)));
press('plan', () => {
  setOpen(HIDDEN, !isOpen(HIDDEN));
  if (editor.chosen?.kind === 'part') editor.choose(undefined);
  showPlan();
  timeline.show();
  scripting?.show();
});
showPlan();
press('several', () => {
  timeline.several = !timeline.several;
  find('several').setAttribute('aria-pressed', String(timeline.several));
});
const showMore = () => {
  find('more-tools').hidden = !isOpen('tools');
  find('more').setAttribute('aria-expanded', String(isOpen('tools')));
  find('more').textContent = isOpen('tools') ? 'Less' : 'More';
};
press('more', () => {
  setOpen('tools', !isOpen('tools'));
  showMore();
});
showMore();
for (const one of document.querySelectorAll<HTMLDetailsElement>('details[data-fold]')) folds(one, one.dataset.fold!);
for (const kind of ['picture', 'sound'] as const)
  press(`add-${kind}`, () => {
    editor.edit((from) => addLayer(from, kind), { choose: (next) => ({ kind: 'layer', id: `n${next.made}` }) });
    say(`A ${kind} layer was added`);
  });
shape.addEventListener('change', () => editor.edit((from) => setFrame(from, shape.value as FrameId)));

/**
 * Whether what has the keyboard was come to by it. A browser says so as it is come to, and says it of anything at all once a key
 * is pressed, which is too late to ask.
 */
let byKeys = false;
document.addEventListener('focusin', ({ target }) => (byKeys = (target as HTMLElement).matches(':focus-visible')));
document.addEventListener('pointerdown', () => (byKeys = false), true);
window.addEventListener('keydown', (event) => {
  const target = event.target as HTMLElement;
  // What is being typed has a way back of its own.
  const types = target.matches('input[type="number"], input[type="text"], textarea');
  if (document.querySelector('dialog[open]')) return;
  const { key, ctrlKey, metaKey, shiftKey } = event;
  if ((ctrlKey || metaKey) && !types && /^[zy]$/i.test(key)) {
    event.preventDefault();
    if (shiftKey || key.toLowerCase() === 'y') editor.redo();
    else editor.undo();
  } else if ((ctrlKey || metaKey) && !types && clipboard.key(key, shiftKey)) event.preventDefault();
  else if (key === ' ' && !types && !event.defaultPrevented && !event.repeat) {
    // Whoever came to a control by the keyboard presses it so. One that was pressed by a pointer has had what it was for.
    if (target.matches('select') || (byKeys && target.matches('button, a, input, summary, [role="slider"]'))) return;
    event.preventDefault();
    playsBySpace = true;
    playPause();
  }
});
let playsBySpace = false;
// Or a button that a pointer has pressed would be pressed again as the space bar comes up.
window.addEventListener('keyup', (event) => {
  if (event.key !== ' ' || !playsBySpace) return;
  playsBySpace = false;
  event.preventDefault();
});
// Only for what would be lost. All else is kept as the page goes.
window.addEventListener('beforeunload', (event) => {
  void keeping?.flush();
  if (saver.on || keeping?.risky || packs?.risky) event.preventDefault();
});
document.addEventListener('visibilitychange', () => void keeping?.flush());
window.addEventListener('pagehide', () => void keeping?.flush());
const fit = (width: number) => stage.resize(Math.round(width * devicePixelRatio));
new ResizeObserver(([entry]) => fit(entry!.contentRect.width)).observe(canvas);

/** Has a new project begin in the shape, with the pack and by the voice of the last one, or as it is where those are not to be had. */
async function begin(): Promise<void> {
  const { frame, pack, aloud, cues } = beginsAs();
  let next = setCues(setFrame(editor.project, frame), cues?.volume);
  if (aloud) next = setAloud(next, aloud);
  try {
    if (pack) next = (await (await withPacks()).worn(next, pack)) ?? next;
  } catch (error) {
    noPacks(error);
  }
  // Something may have been dropped on the page meanwhile.
  if (next !== editor.project && isBlank(editor.project)) editor.load(next);
}

/** Goes on with what this tab had open, or has whoever comes choose. */
async function start(): Promise<void> {
  const app = find('app');
  app.inert = true;
  store = await openStore().catch((error: unknown) => {
    console.warn(error);
    return undefined;
  });
  projects = createProjects({
    ...{ store, say, fileOf, takeUp, project: () => editor.project, pictured: () => faces.now() },
    write: () => writePost(),
    saving: () => saver.on,
    blank: () => isBlank(editor.project),
    trouble: (words) => (find('trouble').textContent = words),
    told: (its) => saved.show(its),
  });
  const saved = createSaved({ backup: () => projects!.export() });
  try {
    const its = await projects.begin();
    // It is there first, or the files of the pack that it begins with would be in no copy of it.
    keeping = its;
    if (its.fresh) await begin();
    for (const one of regained.splice(0)) one();
    muting.open(its.id);
    saved.show(its);
  } finally {
    app.inert = false;
  }
  // It is told of its size only as the page is next drawn, and would draw all of it in full until then.
  fit(canvas.getBoundingClientRect().width);
  // One that it has on already.
  later();
  // What there is to try is said there, shot by shot.
  if (projects.touring) toWords('script');
  faces.changed();
  giveApi(
    {
      open: async (all) => (await open(all)).ids,
      project: () => editor.project,
      playing,
      stage,
      editor,
      saver,
      shaping,
      keeping,
      assistant: () =>
        (assistant ??= import('./assistant')
          .then(({ createAssistant }) =>
            createAssistant({
              ...{ editor, fileOf, heard, saver, take: takeFiles, packs: withPacks, library: withLibrary },
              evened: async () => {
                await tones.ready();
                await beating.ready();
                await cueing.ready();
              },
              projects: projects!,
              keeping: keeping!,
            }),
          )
          .catch((error: unknown) => {
            assistant = undefined;
            throw error;
          })),
    },
    use,
  );
}
changed();
void start();
