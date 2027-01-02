/**
 * The video in every shape at once, small and in a row, so that what is cut off in one of them is seen before it is saved.
 * They are drawn one after another by a stage of their own, as the preview draws them, with it held still. This is fetched
 * once somebody wants to see them.
 */
import { seenAt } from '../core/at';
import { setFrame } from '../core/edits';
import { FRAMES, type FrameId, type Project } from '../core/project';
import { button } from './rows';
import { createStage, type Stage } from './stage';

/** How wide each is drawn, in pixels, and the least time from one round of them to the next, in milliseconds. */
const WIDE = 360;
const REST = 80;

export interface Sizes {
  /** The project, the frame or the shape may be another. */
  show(): void;
  close(): void;
  readonly stage: Stage;
}

export function createSizes(
  held: HTMLElement,
  {
    project,
    fileOf,
    frame,
    plays,
    shapes,
    press,
  }: {
    readonly project: () => Project;
    readonly fileOf: (media: string) => Blob | undefined;
    readonly frame: () => number;
    readonly plays: () => boolean;
    /** Every shape there is, in order, by what it is called. */
    readonly shapes: readonly (readonly [FrameId, string])[];
    readonly press: (shape: FrameId) => void;
  },
): Sizes {
  const all = shapes.map(([shape, words]) => {
    const { width, height } = FRAMES[shape];
    const [one, canvas, name] = [button('', () => press(shape)), document.createElement('canvas'), document.createElement('span')]; // prettier-ignore
    one.style.setProperty('--ratio', String(width / height));
    canvas.setAttribute('aria-hidden', 'true');
    name.textContent = words;
    one.append(canvas, name);
    return { shape, one, canvas };
  });
  held.replaceChildren(...all.map(({ one }) => one));

  // Told of nothing once the graphics card is there again, when all of it is to be drawn anew.
  const stage = createStage(document.createElement('canvas'), fileOf, (problem) => {
    if (problem) return;
    drawn = undefined;
    show();
  });
  stage.resize(WIDE);
  const opened = new Set<string>();
  let over = false;
  let busy = false;
  let drawn: { readonly project: Project; readonly frame: number; readonly files: number } | undefined;

  const now = () => {
    const its = project();
    return { project: its, frame: frame(), files: its.media.filter(({ id }) => fileOf(id)).length };
  };
  const round = async ({ project, frame }: ReturnType<typeof now>) => {
    // Each can show another file.
    const whats = all.flatMap(({ shape }) => seenAt(setFrame(project, shape), frame)).flatMap((one) => ('one' in one ? [one.one.what] : [one.from.what, one.to.what])); // prettier-ignore
    let fresh = false;
    for (const what of whats) {
      const file = what.kind === 'video' && !opened.has(what.media) ? fileOf(what.media) : undefined;
      if (!file || what.kind !== 'video') continue;
      opened.add(what.media);
      await stage.open(what.media, file);
      fresh = true;
    }
    for (const { shape, canvas } of all) {
      const its = setFrame(project, shape);
      await stage.set(its);
      // A video that turns out to need a player is only there from the second time on.
      if (fresh) await stage.still(frame);
      fresh = false;
      const { width, height, data } = await stage.see(seenAt(its, frame));
      // Without a graphics card there is nothing, and what was there before is better than that.
      if (over || !data.length) return;
      [canvas.width, canvas.height] = [width, height];
      canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0);
    }
  };
  /** The newest there is, again and again until nothing is new. What came between is never drawn. */
  const work = async () => {
    if (busy) return;
    busy = true;
    while (!over && !plays()) {
      const next = now();
      if (drawn?.project === next.project && drawn.frame === next.frame && drawn.files === next.files) break;
      drawn = next;
      await round(next).catch((error: unknown) => console.warn(error));
      await new Promise((resolve) => setTimeout(resolve, REST));
    }
    busy = false;
  };
  const show = () => {
    for (const { shape, one } of all) one.setAttribute('aria-pressed', String(shape === project().frame));
    void work();
  };
  return {
    show,
    stage,
    close() {
      over = true;
      stage.close();
      held.replaceChildren();
    },
  };
}
