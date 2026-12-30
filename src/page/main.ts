/** The page: files go in, are put together on the timeline, and play. Here all of its parts are brought together. */
import { add, addLayer, addMedia, setFrame, setName } from '../core/edits';
import {
  FRAMES,
  lengthOf,
  MOST_LAYERS,
  newProject,
  PARTS,
  RATE,
  type FrameId,
  type Media,
  type Project,
} from '../core/project';
import { unknownEffects } from '../draw/effects';
import { unknownTransitions } from '../draw/transitions';
import { giveApi } from './api';
import { createBin } from './bin';
import { ENDING, fileName } from './bundle';
import { createDresser } from './dresser';
import { createCardButtons } from './carding';
import { createEditor } from './editor';
import { look, Unreadable } from './files';
import { createGuide } from './guide';
import { createHandles } from './handles';
import { createInspector } from './inspector';
import { addressOf, claim, createKeeper, open as opened } from './keeper';
import { createPicker } from './picker';
import { createPlaying } from './playing';
import { createPreviews } from './previews';
import { createProjects, exportProject, UNNAMED } from './projects';
import { readProject } from '../core/reading';
import { clock } from './scale';
import { createSaver } from './saver';
import { createSound } from './sound';
import { createStage } from './stage';
import { openStore } from './store';
import { createTabs } from './tabs';
import { createThumbs } from './thumbs';
import { createTimeline } from './timeline';

const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = find<HTMLCanvasElement>('stage');
const [play, time, status, said] = [find<HTMLButtonElement>('play'), find('time'), find('status'), find('said')];
const input = find<HTMLInputElement>('files');
const shape = find<HTMLSelectElement>('frame');
const named = find<HTMLInputElement>('name');

/** What everyone is to see, and what only someone who cannot see it has to be told. */
const tell = (words: string) => {
  status.textContent = words;
};
const say = (words: string) => {
  // The same words again are only said where they are not quite the same.
  said.textContent = said.textContent === words ? `${words}\u00a0` : words;
};

const store = await openStore();
const files = new Map<string, File>();
const fileOf = (media: string) => files.get(media);
const editor = createEditor(newProject(), changed);
const sound = createSound(
  (media) => {
    // Of one that is not here that was said already.
    const names = editor.project.media.filter(({ id }) => media.includes(id) && files.has(id)).map(({ name }) => name);
    if (names.length) tell(`The sound of ${names.join(', ')} could not be read.`);
  },
  () => later(),
);
/** The cards whose words are smaller than they are meant to be read at. */
let small: readonly string[] = [];
const stage = createStage(canvas, fileOf, tell, (items) => {
  small = items;
  later();
});
const playing = createPlaying(stage, sound, moved);
const plays = () => playing.on;
const frame = () => Math.max(0, Math.min(lengthOf(editor.project) - 1, Math.floor(playing.seconds * RATE + 1e-6)));
const go = (to: number) => void playing.go(to);
const playPause = () => {
  if (playing.on) void playing.pause();
  else playing.play();
};
const thumbs = createThumbs(fileOf, plays, () => later());
const timeline = createTimeline({
  ...{ editor, frame, go, playPause, say, thumbs },
  loud(media) {
    const its = editor.project.media.find(({ id }) => id === media);
    return its && sound.loud(media, Math.ceil(its.lasts / 100));
  },
});
const tabs = createTabs(() => {
  picker.show();
  dresser.show();
});
const around = { editor, thumbs, previews: createPreviews(), frame, go, plays, say };
const picker = createPicker(around);
const dresser = createDresser(around);
const inspector = createInspector(editor, {
  ...{ open: (tab) => tabs.go(tab), say },
  small: (id) => small.includes(id),
});
const handles = createHandles(editor, { frame, plays });
const saver = createSaver({
  ...{ project: () => editor.project, fileOf, sound, say },
  name: (shape) => `${fileName([editor.project.name || 'Cutup', shape].filter(Boolean).join(' '), 'Cutup')}.mp4`,
});
const guide = createGuide(() => editor.project);
const bin = createBin(editor, timeline, thumbs, say);
const keeper = createKeeper({
  ...{ store, project: () => editor.project, fileOf },
  picture() {
    const its = editor.project.layers.flatMap(({ kind, items }) => (kind === 'picture' ? items.slice(0, 1) : []))[0];
    return its && 'media' in its.what ? thumbs.at(its.what.media, 0) : undefined;
  },
  shown: kept,
});
const send = (tell: (words: string) => void) => exportProject(editor.project, editor.project.name, files, tell);
const projects = createProjects({
  ...{ store, send, now: () => keeper.id, freed: () => keeper.again(), left: () => keeper.leave() },
  busy: () =>
    saver.on ? 'A video is being saved. Wait for it, or cancel it first.' : keeper.copying ? `${keeper.copying} is still being kept. Wait a moment.` : '', // prettier-ignore
  keep: () => keeper.now(),
  async go(id) {
    await keeper.now();
    location.assign(addressOf(id));
  },
});

/** What of the project is kept, in words under its name. */
function kept(): void {
  if (find('keeping').textContent !== keeper.words) find('keeping').textContent = keeper.words;
}
createCardButtons(find('cards'), editor, { frame, go, say, edited: () => tabs.go('details') });

/** All that shows the project, once for however much was changed. */
function show(): void {
  const { project } = editor;
  for (const media of project.media) thumbs.want(media);
  const { width, height } = FRAMES[project.frame];
  find('picture').style.setProperty('--ratio', String(width / height));
  canvas.style.aspectRatio = `${width} / ${height}`;
  shape.value = project.frame;
  // Not as it is typed in, or what is typed would leap to its end.
  if (named.value !== project.name) named.value = project.name;
  document.title = `${project.name || UNNAMED}, Cutup`;
  find<HTMLButtonElement>('export').disabled = !project.media.length;
  keeper.changed();
  kept();
  find<HTMLButtonElement>('undo').disabled = !editor.canUndo;
  find<HTMLButtonElement>('redo').disabled = !editor.canRedo;
  const own = editor.chosen !== undefined && editor.chosen.kind !== 'layer';
  find<HTMLButtonElement>('delete').disabled = !own;
  saver.show();
  guide.show();
  find('add').classList.toggle('strong', !project.media.length);
  find<HTMLButtonElement>('split').disabled = !lengthOf(project);
  for (const [id, kind, most] of [
    ['add-picture', 'picture', MOST_LAYERS.picture],
    ['add-sound', 'sound', MOST_LAYERS.sound],
  ] as const)
    // prettier-ignore
    find<HTMLButtonElement>(id).disabled = project.layers.filter((one) => one.kind === kind).length >= most;
  timeline.show();
  bin.show();
  picker.show();
  dresser.show();
  inspector.show();
  moved();
}
let asked = 0;
/** Not at once, as much can come of one press, or of many small pictures. */
function later(): void {
  asked ||= requestAnimationFrame(() => {
    asked = 0;
    show();
  });
}
function changed(): void {
  void playing.set(editor.project, editor.busy);
  show();
}
/** Told with each frame as it plays, so it does no more than it has to. */
function moved(): void {
  const length = lengthOf(editor.project);
  const words = playing.on ? 'Pause' : 'Play';
  if (play.title !== words) {
    play.title = words;
    play.setAttribute('aria-label', words);
    play.querySelector('use')!.setAttribute('href', `#i-${words.toLowerCase()}`);
  }
  play.disabled = !length;
  const at = `${clock(frame())} of ${clock(length)}`;
  if (time.textContent !== at) time.textContent = at;
  timeline.at(frame(), playing.on);
  handles.show();
}

/** Goes on with a project from elsewhere, and says what of it is not here. */
async function use(next: Project, problems: readonly string[] = []): Promise<void> {
  const [unknown, odd] = [unknownTransitions(next), unknownEffects(next)];
  const lost = next.media.filter(({ id }) => !files.has(id)).map(({ name }) => name);
  const words = [
    ...problems,
    unknown.length ? `${unknown.join(', ')} is not known here, so there is a fade in its place.` : '',
    odd.length ? `${odd.join(', ')} is not known here, and is left out.` : '',
    lost.length ? `${lost.join(', ')} is not here, and is left out. Add it again to have it back.` : '',
  ];
  tell(words.filter(Boolean).join(' '));
  editor.load(next);
  await playing.set(next);
}
/** The files, each known to the project, or named as one that is not. `after` goes on from each in the same step. */
async function open(all: readonly File[], after?: (project: Project, media: Media) => Project) {
  const [ids, wrong]: string[][] = [[], []];
  for (const file of all) {
    // It is asked for in many places by this id before the project has it, and others may be given out meanwhile.
    // One that is missing from the project comes back to its place.
    const lost = editor.project.media.find((one) => !files.has(one.id) && one.name === file.name);
    const id = lost?.id ?? editor.reserve();
    try {
      const about = await look(file, (lasts) => sound.open(id, file, lasts));
      if (lost) {
        const { kind, lasts, width, height } = about;
        if (kind !== lost.kind || lasts !== lost.lasts || width !== lost.width || height !== lost.height)
          throw new Unreadable(`${file.name} is not the one that is missing. Give it another name to add it.`);
        if (kind === 'video') await stage.open(id, file);
        files.set(id, file);
        playing.renew();
        changed();
        ids!.push(id);
        continue;
      }
      if (about.kind === 'video') await stage.open(id, file);
      files.set(id, file);
      const done = editor.edit((from) => {
        const next = addMedia({ ...from, made: Number(id.slice(1)) - 1 }, about);
        const media = next.media.find((one) => one.id === id);
        if (!media) return from;
        const all = { ...next, made: Math.max(from.made, next.made) };
        return after ? after(all, media) : all;
      }, { doing: 'open' }); // prettier-ignore
      if (!done) throw new Unreadable(`There is no room for ${file.name}.`);
      ids!.push(id);
    } catch (error) {
      sound.close(id);
      files.delete(id);
      wrong!.push(error instanceof Unreadable ? error.message : `${file.name} could not be opened.`);
    }
  }
  editor.settle();
  return { ids: ids!, wrong: wrong!.join(' ') };
}

let opening: Promise<unknown> = Promise.resolve();
/** One lot after another, as each is lined up after the last. All of a lot is one step back. */
function bring(all: readonly File[]): void {
  const project = all.find(({ name }) => name.toLowerCase().endsWith(ENDING));
  if (project) void projects.bring(project, project.name);
  if (project || !all.length) return;
  opening = opening.then(async () => {
    tell('Opening…');
    const first = !lengthOf(editor.project);
    const { wrong } = await open(all, (project, media) => {
      if (media.kind === 'font') return project;
      const kind = media.kind === 'sound' ? 'sound' : 'picture';
      return add(project, project.layers.find((layer) => layer.kind === kind)!.id, { media: media.id });
    });
    tell(wrong);
    if (first) timeline.fit();
  });
}

input.addEventListener('change', () => {
  bring([...(input.files ?? [])]);
  input.value = '';
});
document.addEventListener('dragover', (event) => event.preventDefault());
document.addEventListener('drop', (event) => {
  event.preventDefault();
  bring([...(event.dataTransfer?.files ?? [])]);
});

play.addEventListener('click', playPause);
const press = (id: string, by: () => void) => find(id).addEventListener('click', by);
press('undo', () => editor.undo());
press('redo', () => editor.redo());
press('split', () => timeline.split());
press('delete', () => timeline.remove());
press('in', () => timeline.zoom(1.5));
press('out', () => timeline.zoom(1 / 1.5));
press('to-projects', () => projects.open());
press('export', () => void send(tell));
named.addEventListener('input', () => editor.edit((from) => setName(from, named.value), { doing: 'name' }));
named.addEventListener('change', () => editor.settle());
press('fit', () => timeline.fit());
press('snap', () => {
  timeline.snaps = !timeline.snaps;
  find('snap').setAttribute('aria-pressed', String(timeline.snaps));
});
for (const kind of ['picture', 'sound'] as const)
  press(`add-${kind}`, () => {
    editor.edit((from) => addLayer(from, kind), { choose: (next) => ({ kind: 'layer', id: `n${next.made}` }) });
    say(`A ${kind} layer was added`);
  });
shape.addEventListener('change', () => editor.edit((from) => setFrame(from, shape.value as FrameId)));

window.addEventListener('keydown', (event) => {
  const target = event.target as HTMLElement;
  // What is being typed has a way back of its own.
  const types = target.matches('input[type="number"], input[type="text"], input:not([type]), textarea');
  if (document.querySelector('dialog[open]')) return;
  const { key, ctrlKey, metaKey, shiftKey } = event;
  if ((ctrlKey || metaKey) && !types && /^[zy]$/i.test(key)) {
    event.preventDefault();
    if (shiftKey || key.toLowerCase() === 'y') editor.redo();
    else editor.undo();
  } else if (key === ' ' && target === document.body && !event.defaultPrevented) {
    event.preventDefault();
    playPause();
  }
});
window.addEventListener('beforeunload', (event) => {
  if (saver.on || keeper.behind) event.preventDefault();
});
new ResizeObserver(([entry]) => stage.resize(Math.round(entry!.contentRect.width * devicePixelRatio))).observe(canvas);

giveApi(
  { open: async (all) => (await open(all)).ids, project: () => editor.project, playing, stage, editor, saver, keeper },
  use,
);

/** Opens a project that is kept, or says why not, in words. */
async function resume(id: string): Promise<string> {
  const its = await store?.get(id);
  if (!its) return 'That project is not kept in this browser.';
  const name = its.name || UNNAMED;
  const read = readProject(its.project);
  if ('refused' in read)
    return `${name} ${read.refused === 'newer' ? 'was made by a newer version of this.' : 'is damaged, and cannot be read.'}`; // prettier-ignore
  // Not before it is known that it can be opened, or this tab would have one that it does not show, and nobody could delete it.
  if (!(await claim(id))) return `${name} is open in another tab.`;
  const { media } = read.project;
  // Before anything of it is kept again. Where there is no room for that it is not opened, and stays as it was.
  await store!.settle(id);
  const there = await store!.files(id);
  // What was undone and never came back, or was taken away.
  for (const one of there.keys()) if (!media.some(({ id }) => id === one)) void store!.dropFile(id, one);
  const opens = media.map(async ({ id, kind, lasts, heard }) => {
    const file = there.get(id);
    // One can be in the list and yet have been cleared away.
    const whole = await file?.slice(0, 1).arrayBuffer().then(({ byteLength }) => byteLength, () => 0); // prettier-ignore
    if (!file || !whole) return;
    if (heard) await sound.open(id, file, lasts / PARTS / RATE);
    if (kind === 'video') await stage.open(id, file);
    files.set(id, file);
  });
  await Promise.all(opens);
  keeper.take(its, read.project, files.keys());
  await use(read.project, read.problems);
  timeline.fit();
  return '';
}

changed();
const asks = new URLSearchParams(location.search);
const wanted = asks.get('project');
if (wanted) {
  tell('Opening…');
  const problem = await resume(wanted).catch((error: unknown) => {
    console.warn(error);
    return 'That project could not be opened.';
  });
  if (problem) {
    tell('');
    // What is made here from now on is another.
    history.replaceState(null, '', addressOf(''));
    projects.open(problem);
  }
} else if (!asks.has('new') && (await store?.list().catch(() => []))?.length) projects.open();
void opened().then((is) => store?.sweep(is)).catch((error: unknown) => console.warn(error)); // prettier-ignore
