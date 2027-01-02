/**
 * Small pictures of what can be picked, each on a button. They stand still, and move while they are pointed at, come to by the
 * keyboard, or just picked. For someone who asked their system for less motion none does.
 */
import { RATE, USUAL_TRANSITION, type Item } from '../core/project';
import type { Sample, ToPicker, Wanted } from '../draw/picks';
import { GROUPS, type Shader } from '../draw/shader';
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
    ? thumbs.at(
        item.what.media,
        'speed' in item.what ? Math.max(0, item.what.from + into * item.what.speed) / 100 / RATE : 0,
      )
    : undefined;

export interface Grid {
  /** Whether there is anything to press them for, which are chosen, and which are on offer, where not all are. */
  show(able: boolean, chosen: ReadonlySet<string>, offered?: ReadonlySet<string>): void;
  /** Draws all of them again but one that moves, each once it is in sight. Nothing is drawn while none is. */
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
  /** In the order they are shown in, each in its group. */
  shaders: readonly Shader[];
  previews: Previews;
  plays: () => boolean;
  press: (id: string) => void;
  /** Draws one as it stands, or as it is so far on its way: from 0 to 1, and how many times it has gone through before. */
  draw: (id: string, moves?: { readonly part: number; readonly times: number }) => void;
}): Grid {
  const less = matchMedia('(prefers-reduced-motion: reduce)');
  const buttons = new Map<string, HTMLButtonElement>();
  const groups = GROUPS[shaders[0]!.kind].map((name) => ({ name, its: shaders.filter(({ group }) => group === name) }));
  const seek = document.createElement('input');
  const none = document.createElement('p');
  [seek.type, seek.placeholder, none.textContent] = ['text', `Find ${shaders[0]!.kind === 'effect' ? 'an effect' : 'a transition'}`, 'None is called that.']; // prettier-ignore
  seek.setAttribute('aria-label', seek.placeholder);
  none.setAttribute('role', 'status');
  box.append(seek, none);
  const heads = new Map<string, HTMLElement>();
  /** Which there are to pick from, whatever is sought, and after that only those that it finds. */
  let there: ReadonlySet<string> | undefined;
  const sift = () => {
    const words = seek.value.toLowerCase().split(/\s+/).filter(Boolean);
    let any = false;
    for (const { name: group, its } of groups) {
      let some = false;
      for (const { id, name } of its) {
        const found =
          (!there || there.has(id)) && words.every((word) => `${name} ${group}`.toLowerCase().includes(word));
        buttons.get(id)!.hidden = !found;
        some ||= found;
      }
      heads.get(group)!.hidden = !some;
      any ||= some;
    }
    none.hidden = any;
  };
  seek.addEventListener('input', sift);
  seek.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !seek.value) return;
    event.stopPropagation();
    seek.value = '';
    sift();
  });
  for (const { id, name, group } of groups.flatMap(({ its }) => its)) {
    if (!heads.has(group)) {
      const head = document.createElement('h3');
      head.textContent = group;
      heads.set(group, head);
      box.append(head);
    }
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
  /** Those in sight, or nearly, and those to be drawn once they are: some shaders take long to be made ready. */
  const seen = new Set<string>();
  const stale = new Set<string>();
  const fresh = (id: string) => {
    if (begun && seen.has(id) && running?.id !== id && stale.delete(id)) draw(id);
  };
  const ids = new Map<Element, string>([...buttons].map(([id, button]) => [button, id]));
  const sight = new IntersectionObserver((all) => {
    for (const { target, isIntersecting } of all) {
      const id = ids.get(target)!;
      if (isIntersecting) seen.add(id);
      else seen.delete(id);
      fresh(id);
    }
  }, { rootMargin: '100px' }); // prettier-ignore
  for (const button of buttons.values()) sight.observe(button);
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
      there = offered;
      sift();
      for (const [id, button] of buttons) {
        button.disabled = !able;
        button.setAttribute('aria-pressed', String(able && chosen.has(id)));
      }
    },
    get inSight() {
      return !!box.offsetParent;
    },
    draw() {
      if (!begun) previews.add(shaders, shaders.map(({ id }) => buttons.get(id)!.querySelector('canvas')!)); // prettier-ignore
      begun = true;
      for (const id of buttons.keys()) {
        stale.add(id);
        fresh(id);
      }
    },
    run,
  };
}
