/**
 * Draws each transition small, between two pictures, for whoever picks one: by the same code as the video, and in the same
 * file, so that it is only downloaded once, but as a second worker with a context of its own, never in the way of the first.
 */
import type { Look } from '../core/project';
import { createCompositor, type Compositor } from './compositor';
import type { Pass, Size } from './passes';

export type ToPicker =
  | { readonly type: 'start'; readonly size: Size; readonly canvases: readonly { readonly id: string; readonly canvas: OffscreenCanvas }[] } // prettier-ignore
  /** The two there are to go between from now on. */
  | { readonly type: 'shots'; readonly from: ImageBitmap; readonly to: ImageBitmap }
  | { readonly type: 'draw'; readonly look: Look; readonly progress: number };

let compositor: Compositor | undefined;
let gl: OffscreenCanvas | undefined;
let size: Size = { width: 16, height: 9 };
const canvases = new Map<string, OffscreenCanvas>();
/** What each is to show, of which only the newest is drawn. */
const wanted = new Map<string, { readonly look: Look; readonly progress: number }>();
let busy = false;

/** Over all of the frame, whatever its own proportions are. */
function over(source: 'from' | 'to', of: Size): Pass {
  const scale = Math.max(size.width / of.width, size.height / of.height) / 2;
  return { kind: 'place', source, to: source, middle: [size.width / 2, size.height / 2], half: [of.width * scale, of.height * scale], turn: 0, opacity: 1 }; // prettier-ignore
}
async function draw(): Promise<void> {
  if (busy) return;
  busy = true;
  for (const [id, { look, progress }] of wanted) {
    const [from, to] = [compositor?.sizes.get('from'), compositor?.sizes.get('to')];
    if (!compositor || !from || !to) break;
    wanted.delete(id);
    // One is made as it is first drawn, and between any two others can be heard of.
    compositor.ready([id]);
    compositor.draw([over('from', from), over('to', to), { kind: 'join', transition: look, progress }], size);
    canvases.get(id)?.getContext('2d')?.drawImage(gl!, 0, 0);
    await new Promise((resolve) => setTimeout(resolve));
  }
  busy = false;
}

export function pick(data: ToPicker): void {
  switch (data.type) {
    case 'start':
      ({ size } = data);
      gl = new OffscreenCanvas(size.width, size.height);
      for (const { id, canvas } of data.canvases) canvases.set(id, canvas);
      try {
        compositor = createCompositor(gl);
      } catch (error) {
        // They go by their names alone.
        console.warn(error);
      }
      return;
    case 'shots':
      for (const key of ['from', 'to'] as const) {
        const { width, height } = data[key];
        compositor?.forget(key);
        compositor?.take(key, data[key], { width, height, turn: 0 });
        data[key].close();
      }
      return;
    case 'draw':
      wanted.set(data.look.id, data);
      void draw();
  }
}
