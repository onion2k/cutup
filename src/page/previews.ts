/**
 * Small pictures of what can be picked, each on a button. They stand still, and move while they are pointed at, come to by the
 * keyboard, or just picked. For someone who asked their system for less motion none does.
 */
import { RATE, USUAL_TRANSITION, type Item } from '../core/project';
import type { Sample, ToPicker, Wanted } from '../draw/picks';
import type { Shader } from '../draw/shader';
import { transitionBy } from '../draw/transitions';
import type { Thumbs } from './thumbs';

const SIZE = { width: 224, height: 126 };
/** How long one moves for each time, in milliseconds, and how often before it stands again. */
const THROUGH = 1400;
const TIMES = 3;

export interface Previews {
  draw(wanted: Wanted): void;
  /** What they are shown on from now on. Without one it is a drawing. */
  sample(as: Sample, picture: ImageBitmap | undefined): void;
  add(shaders: readonly Shader[], canvases: readonly HTMLCanvasElement[]): void;
}
/** All are drawn by one worker, which there is none of until something is in sight. */
export function createPreviews(): Previews {
  let worker: Worker | undefined;
  const post = (message: ToPicker, transfer: Transferable[] = []) => {
    if (!worker) {
      worker = new Worker(new URL('../draw/draw.worker.ts', import.meta.url), { type: 'module' });
      post({ type: 'start', size: SIZE, plain: transitionBy(USUAL_TRANSITION.id) });
    }
    worker.postMessage({ picks: message }, transfer);
  };
  const newest = new Map<Sample, number>();
  let count = 0;
  return {
    draw: (wanted) => post({ type: 'draw', wanted }),
    sample(as, picture) {
      const mine = ++count;
      newest.set(as, mine);
      void createImageBitmap(picture ?? drawn(as === 'to')).then((copy) => {
        // Another was chosen meanwhile.
        if (newest.get(as) === mine) post({ type: 'sample', as, picture: copy }, [copy]);
        else copy.close();
      });
    },
    add(shaders, canvases) {
      const all = shaders.map((shader, i) => ({ shader, canvas: canvases[i]!.transferControlToOffscreen() }));
      post({ type: 'add', all }, all.map(({ canvas }) => canvas)); // prettier-ignore
    },
  };
}
/** Something to show them on where there is nothing yet: a light picture and a dark one. */
function drawn(dark: boolean): OffscreenCanvas {
  const canvas = new OffscreenCanvas(SIZE.width, SIZE.height);
  const context = canvas.getContext('2d')!;
  const { width, height } = SIZE;
  context.fillStyle = dark ? '#3a3a3a' : '#d9d9d9';
  context.fillRect(0, 0, width, height);
  context.fillStyle = dark ? '#d9d9d9' : '#3a3a3a';
  context.beginPath();
  if (dark) context.rect(width * 0.6, height * 0.2, width * 0.2, height * 0.6);
  else context.arc(width * 0.3, height / 2, height * 0.28, 0, 7);
  context.fill();
  return canvas;
}

/** What an item shows so many frames in, small, once there is one of it. */
export const thumbOf = (thumbs: Thumbs, item: Item | undefined, into: number): ImageBitmap | undefined =>
  item && 'media' in item.what
    ? thumbs.at(item.what.media, 'speed' in item.what ? (item.what.from + into * item.what.speed) / 100 / RATE : 0)
    : undefined;

export interface Grid {
  /** Whether there is anything to press them for, which are chosen, and which are on offer, where not all are. */
  show(able: boolean, chosen: ReadonlySet<string>, offered?: ReadonlySet<string>): void;
  /** Draws all of them again but one that moves. False while they are out of sight, where nothing is drawn. */
  draw(): void;
  readonly inSight: boolean;
  run(id: string): void;
}
export function createGrid({
  box,
  shaders,
  previews,
  plays,
  press,
  draw,
}: {
  box: HTMLElement;
  /** In the order they are shown in. */
  shaders: readonly Shader[];
  previews: Previews;
  plays: () => boolean;
  press: (id: string) => void;
  /** Draws one as it stands, or as it is so far on its way: from 0 to 1, and how many times it has gone through before. */
  draw: (id: string, moves?: { readonly part: number; readonly times: number }) => void;
}): Grid {
  const less = matchMedia('(prefers-reduced-motion: reduce)');
  const buttons = new Map<string, HTMLButtonElement>();
  for (const { id, name } of shaders) {
    // prettier-ignore
    const [button, canvas, label] = [document.createElement('button'), document.createElement('canvas'), document.createElement('span')]; // prettier-ignore
    [button.type, label.textContent, canvas.width, canvas.height] = ['button', name, SIZE.width, SIZE.height];
    button.append(canvas, label);
    button.addEventListener('click', () => press(id));
    button.addEventListener('pointerenter', (event) => event.pointerType === 'mouse' && run(id));
    button.addEventListener('pointerleave', () => rest(id));
    button.addEventListener('focus', () => button.matches(':focus-visible') && run(id));
    button.addEventListener('blur', () => rest(id));
    box.append(button);
    buttons.set(id, button);
  }
  let begun = false;
  let running: { readonly id: string; readonly from: number } | undefined;
  const rest = (id: string) => {
    if (running?.id !== id) return;
    running = undefined;
    draw(id);
  };
  const tick = (now: number) => {
    if (!running) return;
    const { id, from } = running;
    const gone = Math.max(0, (now - from) / THROUGH);
    if (gone >= TIMES) return rest(id);
    if (!plays()) draw(id, { part: gone % 1, times: Math.floor(gone) });
    requestAnimationFrame(tick);
  };
  const run = (id: string) => {
    if (less.matches || running?.id === id || buttons.get(id)!.disabled) return;
    const going = running;
    running = { id, from: performance.now() };
    // The one that moved stands, and what moves goes on in its place.
    if (going) draw(going.id);
    else requestAnimationFrame(tick);
  };
  return {
    show(able, chosen, offered) {
      for (const [id, button] of buttons) {
        button.hidden = !!offered && !offered.has(id);
        button.disabled = !able;
        button.setAttribute('aria-pressed', String(able && chosen.has(id)));
      }
    },
    get inSight() {
      return !!box.offsetParent;
    },
    draw() {
      if (!begun) previews.add(shaders, [...buttons.values()].map((button) => button.querySelector('canvas')!)); // prettier-ignore
      begun = true;
      for (const id of buttons.keys()) if (running?.id !== id) draw(id);
    },
    run,
  };
}
