/**
 * The small picture by which a project is known in the list. It is drawn by a stage of its own, as the preview draws it, once
 * the project has been left alone for a moment, and only where it would not be the same as the one there is.
 */
import { layersAt } from '../core/at';
import { filesOfCards } from '../core/cards';
import { faceOf, lookOf, type Face } from '../core/face';
import type { Project } from '../core/project';
import { createStage } from './stage';

/** How wide it is, in pixels. */
const WIDE = 160;
/** How long nothing is to have changed, or to be too busy, before it is made, and how long it may take, in milliseconds. */
const QUIET = 1500;
const PATIENCE = 15_000;
/** Goes up where the same project is drawn differently from before, so that all are made again. */
const DRAWN = 1;

export interface Faces {
  /** The project may have changed. */
  changed(): void;
  /** Makes it at once, if it is to be made and there is time for it, and waits for that. */
  now(): Promise<void>;
}

/** What it is of, short enough to be kept with it. */
async function nameOfLook(face: Face): Promise<string> {
  const sum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(lookOf(face)));
  const start = [...new Uint8Array(sum, 0, 12)].map((one) => one.toString(16).padStart(2, '0')).join('');
  return `${DRAWN}-${start}`;
}

/** Draws the one moment, so wide, as a JPEG. Of what is said it has only what `seen` has. */
export async function draw(
  { project, frame }: Face,
  fileOf: (media: string) => Blob | undefined,
  wide = WIDE,
  quality = 0.8,
  seen = layersAt,
): Promise<Blob> {
  const stage = createStage(document.createElement('canvas'), fileOf, () => {});
  const work = async () => {
    stage.resize(wide);
    const whats = project.layers.flatMap(({ items }) => items.map(({ what }) => what));
    const videos = new Set(whats.flatMap((what) => (what.kind === 'video' ? [what.media] : [])));
    for (const media of videos) {
      const file = fileOf(media);
      if (file) await stage.open(media, file);
    }
    await stage.set(project);
    // A video that turns out to need a player is only there from the second time on.
    await stage.still(frame);
    const { width, height, data } = await stage.see(seen(project, frame));
    if (!data.length) throw new Error('It could not be drawn.');
    const canvas = new OffscreenCanvas(width, height);
    canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0);
    return canvas.convertToBlob({ type: 'image/jpeg', quality });
  };
  try {
    // Without a graphics card it would be waited for for ever.
    return await Promise.race([
      work(),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('It took too long.')), PATIENCE)),
    ]);
  } finally {
    stage.close();
  }
}

export function createFaces({
  project,
  fileOf,
  busy,
  had,
  made,
}: {
  readonly project: () => Project;
  readonly fileOf: (media: string) => Blob | undefined;
  /** Whether the graphics card has something better to do. */
  readonly busy: () => boolean;
  /** What the one that is kept is of. */
  readonly had: () => string | undefined;
  /** Given a new one, and what it is of, or nothing where there is nothing to see any more. */
  readonly made: (picture?: { readonly file: Blob; readonly of: string }) => Promise<void>;
}): Faces {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let before: Promise<void> = Promise.resolve();
  /** One that could not be made is not tried for over and over. */
  let failed = '';

  const make = async () => {
    const face = faceOf(project());
    if (!face) {
      if (had()) await made();
      return;
    }
    const of = await nameOfLook(face);
    if (of === had() || of === failed) return;
    const used = face.project.layers.flatMap(({ items }) => items.flatMap(({ what }) => ('media' in what ? [what.media] : []))); // prettier-ignore
    // The one from when all of it was here is better than one without.
    if ([...used, ...filesOfCards(face.project)].some((media) => !fileOf(media))) return;
    try {
      await made({ file: await draw(face, fileOf), of });
    } catch (error) {
      console.warn(error);
      failed = of;
    }
  };
  const now = () => {
    clearTimeout(timer);
    before = before.then(make).catch((error: unknown) => console.warn(error));
    return before;
  };
  const changed = () => {
    clearTimeout(timer);
    timer = setTimeout(() => (busy() ? changed() : void now()), QUIET);
  };
  return { changed, now: () => (busy() ? Promise.resolve() : now()) };
}
