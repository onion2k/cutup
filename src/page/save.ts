/**
 * Saves a project as a video. Each frame is drawn by a stage of its own, just as the preview draws it, so that the two
 * cannot differ, and the one on the page is free to be gone on with meanwhile.
 */
import { lengthOf, type Project } from '../core/project';
import type { Sound } from './sound';
import { createStage, type Stage } from './stage';

/** Said, in words for whoever asked for it, where there can be no video. */
export class Unsaved extends Error {}

export interface Saved {
  readonly file: Blob;
  /** What is not in it that ought to be. */
  readonly notes: string;
}

export async function saveVideo({
  project,
  fileOf,
  sound,
  progress,
  signal,
  begun,
}: {
  readonly project: Project;
  readonly fileOf: (media: string) => Blob | undefined;
  readonly sound: Sound;
  /** How much of it is made, from 0 to 1. */
  readonly progress: (part: number) => void;
  /** Calls it off, at once, and what was asked for is refused. */
  readonly signal: AbortSignal;
  /** Given the stage it is drawn on, for the tests. */
  readonly begun?: (stage: Stage) => void;
}): Promise<Saved> {
  let problem = '';
  const stage = createStage(document.createElement('canvas'), fileOf, (words) => {
    problem = words;
  });
  begun?.(stage);
  // Whatever goes wrong with either, the other is to stop as well.
  const over = new AbortController();
  const stop = () => over.abort();
  signal.addEventListener('abort', stop);
  const stopped = new Promise<never>((_, reject) => {
    over.signal.addEventListener('abort', () => reject(new DOMException('It was called off.', 'AbortError')));
  });
  stopped.catch(() => {});
  const make = async (): Promise<Saved> => {
    const track = sound.track(project, over.signal);
    // It is waited for only once every frame is made, and is not to be lost sight of before that.
    track.catch(() => {});
    const used = new Set(project.layers.flatMap(({ items }) => items.flatMap(({ what }) => (what.kind === 'video' ? [what.media] : [])))); // prettier-ignore
    const opened = [...used].map(async (media) => {
      const file = fileOf(media);
      if (file) await stage.open(media, file);
    });
    await Promise.all(opened);
    await stage.set(project);
    // What a transition that cannot be made here says of itself is as true of the file.
    const notes = problem ? [problem] : [];
    const file = await stage.film(async () => (await track).track, (frame) => progress(frame / lengthOf(project))); // prettier-ignore
    const { failed, able } = await track;
    const names = project.media.filter(({ id }) => failed.includes(id)).map(({ name }) => name);
    if (names.length) notes.push(`The sound of ${names.join(', ')} could not be read, and is not in it.`);
    if (!able) notes.push('This browser cannot write sound, so it has none.');
    return { file, notes: notes.join(' ') };
  };
  try {
    if (signal.aborted) stop();
    return await Promise.race([stopped, make()]);
  } catch (error) {
    if (signal.aborted) throw error;
    console.warn(error);
    throw error instanceof Unsaved ? error : new Unsaved(`The video could not be saved. ${problem}`.trim());
  } finally {
    signal.removeEventListener('abort', stop);
    stop();
    stage.close();
  }
}
