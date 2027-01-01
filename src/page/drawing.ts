/**
 * A box that is drawn on the picture, by the mouse, a finger or the arrows, round a part of a clip. It is in the clip itself and
 * so is turned as that is. What the box is for is known by whoever asks for it, and this is fetched as one is first drawn.
 */
import type { Box } from '../core/project';
import { boxFrom, boxOf, toSpot, type Lying, type Sides, type Spot } from '../core/spots';
import { button } from './rows';

export interface Drawing {
  /** Shows the box where it is now, on the clip where that is now. */
  show(): void;
  close(): void;
}
export interface Drawn {
  /** What it is read out as, and what is written over the picture until somebody begins. */
  readonly name: string;
  readonly hint: string;
  readonly frame: () => Sides;
  readonly lies: () => Lying;
  /** The box that is there, or nothing where one is still to be drawn. */
  readonly now: () => Box | undefined;
  /** It is another, and somebody may not be done with it yet. */
  readonly to: (box: Box) => void;
  /** They are, by letting go of it or by Enter, or would have it as it was. */
  readonly done: (how: 'end' | 'cancel') => void;
  /** It is to be put away. */
  readonly close: () => void;
}

/** What the keyboard begins with, and by how much a press of it goes, in parts of the clip, and with Shift. */
const MIDDLE: Box = [0.3, 0.3, 0.4, 0.4];
const [STEP, LEAP] = [0.01, 0.1];

export function openDrawing({ name, hint, frame, lies, now, to, done, close }: Drawn): Drawing {
  const layer = document.createElement('div');
  layer.id = 'drawing';
  layer.tabIndex = 0;
  layer.setAttribute('role', 'group');
  layer.setAttribute('aria-label', `${name}. Arrows move the box, plus and minus change its size, Enter is done and Escape puts it away.`); // prettier-ignore
  const [on, box, bar, words] = ['div', 'div', 'div', 'span'].map((tag) => document.createElement(tag)) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement]; // prettier-ignore
  on.className = 'on';
  box.className = 'box';
  bar.className = 'bar';
  words.textContent = hint;
  for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    const grip = document.createElement('span');
    grip.className = 'grip';
    grip.dataset.corner = `${x}${y}`;
    [grip.style.left, grip.style.top] = [`${x! * 100}%`, `${y! * 100}%`];
    box.append(grip);
  } // prettier-ignore
  on.append(box);
  bar.append(words, button(now() ? 'Done' : 'Cancel', close));
  layer.append(on, bar);
  document.getElementById('handles')!.after(layer);

  /** One that is being drawn and is nowhere else yet. */
  let mine: Box | undefined;
  const show = () => {
    const { middle, half, turn } = lies();
    const { width, height } = frame();
    const part = (value: number) => `${value * 100}%`;
    Object.assign(on.style, { left: part((middle[0] - half[0]) / width), top: part((middle[1] - half[1]) / height), width: part((half[0] * 2) / width), height: part((half[1] * 2) / height), transform: `rotate(${turn}rad)` }); // prettier-ignore
    const is = mine ?? now();
    box.hidden = !is;
    bar.classList.toggle('low', !!is && is[1] + is[3] / 2 < 0.5);
    if (is) ['left', 'top', 'width', 'height'].forEach((side, i) => box.style.setProperty(side, part(is[i]!)));
  };
  const set = (next: Box) => {
    mine = next;
    to(next);
    show();
  };
  const spotOf = ({ clientX, clientY }: PointerEvent): Spot => {
    const { left, top, width, height } = layer.getBoundingClientRect();
    const whole = frame();
    return toSpot(lies(), [((clientX - left) / width) * whole.width, ((clientY - top) / height) * whole.height]);
  };
  /** The same box somewhere else, and no farther than the clip goes. */
  const moved = ([x, y, wide, high]: Box, across: number, down: number): Box => [Math.max(0, Math.min(1 - wide, x + across)), Math.max(0, Math.min(1 - high, y + down)), wide, high]; // prettier-ignore

  let held: { readonly pointer: number; stop(how: 'end' | 'cancel'): void } | undefined;
  layer.addEventListener('pointerdown', (event) => {
    const target = event.target as HTMLElement;
    if (event.button || held || target.closest('button')) return;
    event.preventDefault();
    layer.focus({ preventScroll: true });
    layer.setPointerCapture(event.pointerId);
    const [from, was, corner] = [spotOf(event), now(), target.dataset.corner];
    // What is taken hold of by a corner goes by the one across from it.
    const fixed: Spot | undefined = was && corner ? [was[0] + (corner[0] === '1' ? 0 : was[2]), was[1] + (corner[1] === '1' ? 0 : was[3])] : undefined; // prettier-ignore
    const moves = !fixed && target === box ? was : undefined;
    const go = (at: Spot) => set(moves ? moved(moves, at[0] - from[0], at[1] - from[1]) : boxFrom(fixed ?? from, at));
    const listening = new AbortController();
    const { signal } = listening;
    const stop = (how: 'end' | 'cancel') => {
      listening.abort();
      held = undefined;
      const drew = mine && boxOf(mine);
      mine = undefined;
      bar.hidden = false;
      // A press alone draws nothing, and changes none that is there.
      done(drew ? how : 'cancel');
      if (layer.isConnected) show();
    };
    held = { pointer: event.pointerId, stop };
    bar.hidden = true;
    const ours = (then: (one: PointerEvent) => void) => (one: PointerEvent) => one.pointerId === event.pointerId && then(one); // prettier-ignore
    layer.addEventListener('pointermove', ours((one) => go(spotOf(one))), { signal }); // prettier-ignore
    layer.addEventListener('pointerup', ours(() => stop('end')), { signal }); // prettier-ignore
    layer.addEventListener('pointercancel', ours(() => stop('cancel')), { signal }); // prettier-ignore
  });
  layer.addEventListener('keydown', (event) => {
    const { key, shiftKey } = event;
    if (event.ctrlKey || event.metaKey || event.altKey || (event.target !== layer && key !== 'Escape')) return;
    const step = shiftKey ? LEAP : STEP;
    const by = { ArrowLeft: [-step, 0, 0], ArrowRight: [step, 0, 0], ArrowUp: [0, -step, 0], ArrowDown: [0, step, 0], '+': [0, 0, step], '=': [0, 0, step], '-': [0, 0, -step], Enter: [0, 0, 0] }[key]; // prettier-ignore
    if (key !== 'Escape' && !by) return;
    event.preventDefault();
    event.stopPropagation();
    if (!by) return held ? held.stop('cancel') : close();
    if (held) return;
    const was = mine ?? now();
    if (key === 'Enter' && was) {
      if (mine) to(mine);
      mine = undefined;
      return now() ? close() : done('end');
    }
    const [x, y, wide, high] = was ?? MIDDLE;
    // By as much at each side, and it stays of the same form.
    const grown = Math.max(0.05 / Math.min(wide, high), Math.min(1 / Math.max(wide, high), 1 + (2 * by[2]!) / Math.max(wide, high))); // prettier-ignore
    const size = [wide * grown, high * grown] as const;
    const there = was ? moved([x - (size[0] - wide) / 2, y - (size[1] - high) / 2, ...size], by[0]!, by[1]!) : MIDDLE;
    set(there);
    if (now()) {
      mine = undefined;
      done('end');
    }
  });
  layer.focus({ preventScroll: true });
  // On a phone it may have been asked for from far below the picture.
  layer.scrollIntoView({ block: 'nearest' });
  show();
  return { show, close: () => layer.remove() };
}
