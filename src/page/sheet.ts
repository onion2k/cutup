/**
 * Several moments of the video in one picture, each with its time under it, drawn as they will be in the file by a stage of
 * their own. An assistant is given only words by what it calls, and sees this as anyone at the page does.
 */
import { seenAt } from '../core/at';
import { setFrame } from '../core/edits';
import { FRAMES, RATE, type FrameId, type Project } from '../core/project';
import { createStage, type Stage } from './stage';

/** How large the whole of it can be, in pixels, between two of them, and what the time under each takes. */
const [WIDE, HIGH, GAP, UNDER] = [1240, 860, 8, 22] as const;
/** The most that are in one, or none could be made out. */
export const MOST_SEEN = 12;

/** How many go in a row for each to be as large as can be, and how wide that is. */
export function rowsFor(many: number, ratio: number): { readonly across: number; readonly width: number } {
  let best = { across: 1, width: 0 };
  for (let across = 1; across <= many; across++) {
    const down = Math.ceil(many / across);
    const wide = (WIDE - GAP * (across - 1)) / across;
    const high = (HIGH - GAP * (down - 1)) / down - UNDER;
    const width = Math.floor(Math.min(wide, high * ratio));
    if (width > best.width) best = { across, width };
  }
  return best;
}

/** Has something done with a stage of its own, where this project is at hand at these frames, and lets go of that after it. */
export async function onStage<T>(
  project: Project,
  width: number,
  fileOf: (media: string) => Blob | undefined,
  frames: readonly number[],
  work: (stage: Stage) => Promise<T>,
  {
    said = () => {},
    small = () => {},
  }: { said?: (problem: string) => void; small?: (ids: readonly string[]) => void } = {},
): Promise<T> {
  const stage = createStage(document.createElement('canvas'), fileOf, said, small);
  try {
    stage.resize(width);
    const shown = frames.flatMap((frame) => seenAt(project, frame)).flatMap((one) => ('one' in one ? [one.one] : [one.from, one.to])); // prettier-ignore
    const videos = new Set(shown.flatMap(({ what }) => (what.kind === 'video' ? [what.media] : [])));
    for (const media of videos) {
      const file = fileOf(media);
      if (file) await stage.open(media, file);
    }
    await stage.set(project);
    // A video that turns out to need a player is only there from the second time on.
    if (videos.size) for (const frame of frames) await stage.still(frame);
    return await work(stage);
  } finally {
    stage.close();
  }
}

export interface Looked {
  /** Items whose words are smaller than they are meant to be read at. */
  readonly small: readonly string[];
  readonly problem: string;
}
/** Draws these frames on a canvas. Nothing where there is no graphics card to do it now, and then the canvas is as it was. */
export async function drawSheet(
  canvas: HTMLCanvasElement,
  given: Project,
  frames: readonly number[],
  shape: FrameId,
  fileOf: (media: string) => Blob | undefined,
): Promise<Looked | undefined> {
  const project = setFrame(given, shape);
  const ratio = FRAMES[shape].width / FRAMES[shape].height;
  const { across, width } = rowsFor(frames.length, ratio);
  const height = Math.round(width / ratio);
  const small = new Set<string>();
  let problem = '';
  const pictures = await onStage(project, width, fileOf, frames, async (stage) => {
    const all: ImageData[] = [];
    for (const frame of frames) {
      const its = await stage.see(seenAt(project, frame));
      if (!its.data.length) return undefined;
      all.push(new ImageData(new Uint8ClampedArray(its.data), its.width, its.height));
    }
    return all;
  }, { said: (words) => (problem = words), small: (ids) => ids.forEach((id) => small.add(id)) }); // prettier-ignore
  if (!pictures) return undefined;
  const rows = Math.ceil(frames.length / across);
  canvas.width = Math.min(across, frames.length) * (width + GAP) - GAP;
  canvas.height = rows * (height + UNDER + GAP) - GAP;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#000';
  context.font = '600 15px system-ui, sans-serif';
  pictures.forEach((picture, i) => {
    const [x, y] = [(i % across) * (width + GAP), Math.floor(i / across) * (height + UNDER + GAP)];
    context.putImageData(picture, x, y);
    context.fillText(`${(frames[i]! / RATE).toFixed(2)} s`, x + 2, y + height + 16);
  });
  return { small: [...small], problem };
}
