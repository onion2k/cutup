/** The page as it is so far: files go in and are lined up with a transition between each, and it plays. */
import { add, addMedia, idOf } from '../core/edits';
import { lengthOf, newProject, RATE, type Project } from '../core/project';
import { transitionsIn } from '../draw/transitions';
import { giveApi } from './api';
import { look, Unreadable } from './files';
import { createPlaying } from './playing';
import { createSound } from './sound';
import { createStage } from './stage';

const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = find<HTMLCanvasElement>('stage');
const [play, at, time, status] = [find<HTMLButtonElement>('play'), find<HTMLInputElement>('at'), find('time'), find('status')]; // prettier-ignore
const input = find<HTMLInputElement>('files');

const say = (words: string) => {
  status.textContent = words;
};
const files = new Map<string, File>();
let project = newProject();

const sound = createSound((media) => {
  const names = project.media.filter(({ id }) => media.includes(id)).map(({ name }) => name);
  say(`The sound of ${names.join(', ')} could not be read.`);
});
const stage = createStage(canvas, (media) => files.get(media), say);
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(1).padStart(4, '0')}`;
const playing = createPlaying(stage, sound, show);

function show(): void {
  const length = lengthOf(project);
  play.textContent = playing.on ? 'Pause' : 'Play';
  play.disabled = at.disabled = !length;
  at.max = String(Math.max(0, length - 1));
  at.value = String(Math.floor(playing.seconds * RATE + 1e-6));
  const words = `${clock(playing.seconds)} of ${clock(length / RATE)}`;
  if (time.textContent !== words) time.textContent = words;
  at.setAttribute('aria-valuetext', words);
}

async function use(next: Project): Promise<void> {
  project = next;
  const { unknown } = transitionsIn(project);
  const lost = project.media.filter(({ id }) => !files.has(id)).map(({ name }) => name);
  const words = [
    unknown.length ? `${unknown.join(', ')} is not known here, so there is a fade in its place.` : '',
    lost.length ? `${lost.join(', ')} is not here, and is left out.` : '',
  ];
  say(words.filter(Boolean).join(' '));
  await playing.set(project);
}

/** The files, each known to the project, or named as one that is not. */
async function open(all: readonly File[]): Promise<string[]> {
  const ids: string[] = [];
  const wrong: string[] = [];
  for (const file of all) {
    // The sound goes by the id that the file is about to be given.
    const id = `n${project.made + 1}`;
    try {
      const media = await look(file, (lasts) => sound.open(id, file, lasts));
      const next = addMedia(project, media);
      if (next === project) throw new Unreadable(`There is no room for ${file.name}.`);
      if (media.kind === 'video') await stage.open(id, file);
      project = next;
      files.set(idOf(project), file);
      ids.push(idOf(project));
    } catch (error) {
      sound.close(id);
      wrong.push(error instanceof Unreadable ? error.message : `${file.name} could not be opened.`);
    }
  }
  problems = wrong.join(' ');
  return ids;
}

/** What was wrong with the last files that were opened, in words. */
let problems = '';
let opening: Promise<unknown> = Promise.resolve();
/** One lot after another, as each is lined up after the last. */
function bring(all: readonly File[]): void {
  opening = opening.then(async () => {
    say('Opening…');
    const ids = await open(all);
    let next = project;
    for (const media of ids) {
      const kind = project.media.find(({ id }) => id === media)!.kind === 'sound' ? 'sound' : 'picture';
      next = add(next, next.layers.find((layer) => layer.kind === kind)!.id, { media });
    }
    await use(next);
    if (problems) say(problems);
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
play.addEventListener('click', () => {
  if (playing.on) void playing.pause();
  else playing.play();
});
at.addEventListener('input', () => void playing.go(Number(at.value)));
new ResizeObserver(([entry]) => stage.resize(Math.round(entry!.contentRect.width * devicePixelRatio))).observe(canvas);

giveApi({ open, project: () => project, playing, stage }, use);
void use(project);
