/**
 * Draws each transition and each effect small, on pictures out of the project, for whoever picks one: by the same code as the
 * video, and in the same file, so that it is only downloaded once, but as a second worker with a context of its own, never in
 * the way of the first.
 */
import type { Look } from '../core/project';
import { createCompositor, type Compositor } from './compositor';
import { SHOT, type Pass, type Size } from './passes';
import type { Shader } from './shader';

/** What pictures are shown by: a transition goes from one to another, and an effect is on one. */
export type Sample = 'from' | 'to' | 'on';
export type Wanted =
  | { readonly kind: 'transition'; readonly look: Look; readonly progress: number }
  | { readonly kind: 'effect'; readonly look: Look; readonly strength: number; readonly seconds: number };
export type ToPicker =
  | { readonly type: 'start'; readonly size: Size; readonly plain: Shader }
  /** Ones to draw, and what each is drawn on. */
  | { readonly type: 'add'; readonly all: readonly { readonly shader: Shader; readonly canvas: OffscreenCanvas }[] }
  | { readonly type: 'sample'; readonly as: Sample; readonly picture: ImageBitmap }
  | { readonly type: 'draw'; readonly wanted: Wanted };

let compositor: Compositor | undefined;
let gl: OffscreenCanvas | undefined;
let size: Size = { width: 16, height: 9 };
const there = new Map<string, { readonly shader: Shader; readonly canvas: OffscreenCanvas }>();
/** What each is to show, of which only the newest is drawn. */
const waiting = new Map<string, Wanted>();
/** And what each was last asked for, to be drawn again on another picture. */
const newest = new Map<string, Wanted>();
let busy = false;

/** How large a picture is that covers all there is, whatever its own proportions are. */
function covering(of: Size): Size {
  const scale = Math.max(size.width / of.width, size.height / of.height);
  return { width: of.width * scale, height: of.height * scale };
}
function over(source: string, to: 'from' | 'to' | 'screen', of: Size): Pass {
  const { width, height } = covering(of);
  return { kind: 'place', source, to, middle: [size.width / 2, size.height / 2], half: [width / 2, height / 2], turn: 0, opacity: 1 }; // prettier-ignore
}
/** Nothing where its pictures have not come yet. */
function passesOf(wanted: Wanted): Pass[] | undefined {
  const [from, to, on] = (['from', 'to', 'on'] as const).map((as) => compositor?.sizes.get(as));
  if (wanted.kind === 'transition') {
    if (!from || !to) return undefined;
    return [over('from', 'from', from), over('to', 'to', to), { kind: 'join', transition: wanted.look, progress: wanted.progress }]; // prettier-ignore
  }
  return on && [{ kind: 'take', source: 'on', ...covering(on) }, wanted, over(SHOT, 'screen', on)];
}
async function draw(): Promise<void> {
  if (busy) return;
  busy = true;
  for (const [key, wanted] of waiting) {
    const passes = passesOf(wanted);
    const its = there.get(key);
    if (!passes || !its) continue;
    waiting.delete(key);
    // One is made as it is first drawn, and between any two others can be heard of.
    compositor!.ready([its.shader]);
    compositor!.draw(passes, size);
    its.canvas.getContext('2d')?.drawImage(gl!, 0, 0);
    await new Promise((resolve) => setTimeout(resolve));
  }
  busy = false;
}

export function pick(data: ToPicker): void {
  switch (data.type) {
    case 'start':
      ({ size } = data);
      gl = new OffscreenCanvas(size.width, size.height);
      try {
        compositor = createCompositor(gl);
        compositor.ready([data.plain]);
      } catch (error) {
        // They go by their names alone.
        console.warn(error);
      }
      return;
    case 'add':
      for (const one of data.all) there.set(`${one.shader.kind} ${one.shader.id}`, one);
      return;
    case 'sample': {
      const { width, height } = data.picture;
      compositor?.forget(data.as);
      compositor?.take(data.as, data.picture, { width, height, turn: 0 });
      data.picture.close();
      for (const [key, wanted] of newest)
        if ((wanted.kind === 'effect') === (data.as === 'on')) waiting.set(key, wanted);
      void draw();
      return;
    }
    case 'draw': {
      const key = `${data.wanted.kind} ${data.wanted.look.id}`;
      newest.set(key, data.wanted);
      waiting.set(key, data.wanted);
      void draw();
    }
  }
}
