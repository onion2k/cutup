/** The page: files go in, are put together on the timeline, and play. Here all of its parts are brought together. */
import { add, addLayer, addMedia, setFrame } from '../core/edits';
import {
  FRAMES,
  lengthOf,
  MOST_LAYERS,
  newProject,
  RATE,
  type FrameId,
  type Media,
  type Project,
} from '../core/project';
import { unknownEffects } from '../draw/effects';
import { unknownTransitions } from '../draw/transitions';
import { giveApi } from './api';
import { createBin } from './bin';
import { createDresser } from './dresser';
import { createEditor } from './editor';
import { look, Unreadable } from './files';
import { createHandles } from './handles';
import { createInspector } from './inspector';
import { createPicker } from './picker';
import { createPlaying } from './playing';
import { createPreviews } from './previews';
import { clock } from './scale';
import { createSaver } from './saver';
import { createSound } from './sound';
import { createStage } from './stage';
import { createTabs } from './tabs';
import { createThumbs } from './thumbs';
import { createTimeline } from './timeline';

const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = find<HTMLCanvasElement>('stage');
const [play, time, status, said] = [find<HTMLButtonElement>('play'), find('time'), find('status'), find('said')];
const input = find<HTMLInputElement>('files');
const shape = find<HTMLSelectElement>('frame');

/** What everyone is to see, and what only someone who cannot see it has to be told. */
const tell = (words: string) => {
  status.textContent = words;
};
const say = (words: string) => {
  // The same words again are only said where they are not quite the same.
  said.textContent = said.textContent === words ? `${words}\u00a0` : words;
};

const files = new Map<string, File>();
const fileOf = (media: string) => files.get(media);
const editor = createEditor(newProject(), changed);
const sound = createSound(
  (media) => {
    const names = editor.project.media.filter(({ id }) => media.includes(id)).map(({ name }) => name);
    tell(`The sound of ${names.join(', ')} could not be read.`);
  },
  () => later(),
);
const stage = createStage(canvas, fileOf, tell);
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
const inspector = createInspector(editor, { open: (tab) => tabs.go(tab), say });
const handles = createHandles(editor, { frame, plays });
const saver = createSaver({ project: () => editor.project, fileOf, sound, say });
const bin = createBin(editor, timeline, thumbs, say);

/** All that shows the project, once for however much was changed. */
function show(): void {
  const { project } = editor;
  for (const media of project.media) thumbs.want(media);
  const { width, height } = FRAMES[project.frame];
  find('picture').style.setProperty('--ratio', String(width / height));
  canvas.style.aspectRatio = `${width} / ${height}`;
  shape.value = project.frame;
  find<HTMLButtonElement>('undo').disabled = !editor.canUndo;
  find<HTMLButtonElement>('redo').disabled = !editor.canRedo;
  const own = editor.chosen !== undefined && editor.chosen.kind !== 'layer';
  find<HTMLButtonElement>('delete').disabled = !own;
  saver.show();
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
async function use(next: Project): Promise<void> {
  const [unknown, odd] = [unknownTransitions(next), unknownEffects(next)];
  const lost = next.media.filter(({ id }) => !files.has(id)).map(({ name }) => name);
  const words = [
    unknown.length ? `${unknown.join(', ')} is not known here, so there is a fade in its place.` : '',
    odd.length ? `${odd.join(', ')} is not known here, and is left out.` : '',
    lost.length ? `${lost.join(', ')} is not here, and is left out.` : '',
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
    const id = editor.reserve();
    try {
      const about = await look(file, (lasts) => sound.open(id, file, lasts));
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
  if (!all.length) return;
  opening = opening.then(async () => {
    tell('Opening…');
    const first = !lengthOf(editor.project);
    const { wrong } = await open(all, (project, media) => {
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
  const types = target.matches('input[type="number"], textarea');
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
// Nothing is kept yet when the page is closed, so it is not to be closed by mistake.
window.addEventListener('beforeunload', (event) => {
  if (saver.on || (editor.canUndo && lengthOf(editor.project))) event.preventDefault();
});
new ResizeObserver(([entry]) => stage.resize(Math.round(entry!.contentRect.width * devicePixelRatio))).observe(canvas);

giveApi(
  { open: async (all) => (await open(all)).ids, project: () => editor.project, playing, stage, editor, saver },
  use,
);
changed();
