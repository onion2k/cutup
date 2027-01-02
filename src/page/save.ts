/**
 * Saves a project as a video. Each frame is drawn by a stage of its own, just as the preview draws it, so that the two
 * cannot differ, and the one on the page is free to be gone on with meanwhile.
 */
import { filesOf } from '../core/project';
import { lengthOf, type Project } from '../core/project';
import { partsOf, type Left } from '../core/tracks';
import { leastFor, makingFor, tighter, withoutCaptions, type Wishes } from '../core/saving';
import type { Sound } from './sound';
import { createStage, type Stage } from './stage';

/** Said, in words for whoever asked for it, where there can be no video. */
export class Unsaved extends Error {}
/** How often a video is made for it to come out as small as it was asked for. */
const TRIES = 4;

export interface Saved {
  readonly file: Blob;
  /** What is not in it that ought to be. */
  readonly notes: string;
}

export async function saveVideo({
  project: given,
  left,
  wishes,
  fileOf,
  sound,
  progress,
  signal,
  begun,
}: {
  readonly project: Project;
  /** What of its layers is not to be in it. */
  readonly left: Left;
  readonly wishes: Wishes;
  readonly fileOf: (media: string) => Blob | undefined;
  readonly sound: Sound;
  /** How much of it is made, from 0 to 1, and which time that is, where it came out too large before. */
  readonly progress: (part: number, time: number) => void;
  /** Calls it off, at once, and what was asked for is refused. */
  readonly signal: AbortSignal;
  /** Given the stage it is drawn on, for the tests. */
  readonly begun?: (stage: Stage) => void;
}): Promise<Saved> {
  const frames = lengthOf(given);
  const making = makingFor(given.frame, frames, wishes);
  if (!making) throw new Unsaved(`It is too long to be a file of ${wishes.under} MB. The least it can be is ${leastFor(frames)} MB.`); // prettier-ignore
  const { seen, heard } = partsOf(given, left);
  const project = wishes.words === 'file' ? withoutCaptions(seen) : seen;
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
    const track = sound.track(heard, over.signal, { bits: making.sound, even: wishes.even });
    // It is waited for only once every frame is made, and is not to be lost sight of before that.
    track.catch(() => {});
    const used = new Set(project.layers.flatMap(({ kind, items }) => (kind === 'sound' ? [] : items).flatMap((item) => (item.what.kind === 'video' ? filesOf(item) : [])))); // prettier-ignore
    const opened = [...used].map(async (media) => {
      const file = fileOf(media);
      if (file) await stage.open(media, file);
    });
    await Promise.all(opened);
    await stage.set(project);
    // What a transition that cannot be made here says of itself is as true of the file.
    const notes = problem ? [problem] : [];
    const film = (how: typeof making, time: number) =>
      stage.film(how, async () => (await track).track, (frame) => progress(frame / frames, time)); // prettier-ignore
    let file = await film(making, 1);
    // An encoder takes how much it may use as a wish, and a limit is one.
    const most = wishes.size === 'under' ? wishes.under * 1e6 : Infinity;
    let how = making;
    for (let time = 2; file.size > most && time <= TRIES; time++) {
      how = tighter(project.frame, how, file.size, most);
      const next = await film(how, time);
      if (next.size < file.size) file = next;
    }
    // What was chosen says how large it is to be, and this is another.
    if (how.width < making.width) notes.push(`To fit, its picture is ${how.width} by ${how.height}.`);
    if (file.size > most) notes.push(`It would not go under ${wishes.under} MB.`);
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
    throw error instanceof Unsaved ? error : new Unsaved(`The video could not be exported. ${problem}`.trim());
  } finally {
    signal.removeEventListener('abort', stop);
    stop();
    stage.close();
  }
}
