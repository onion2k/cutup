/**
 * What is drawn on the picture, by the mouse, a finger or the arrows: a box round a part of a clip, or a line from one place in it to
 * another. It is in the clip itself and so is turned as that is. What it is for is known by whoever asks for it, and this is fetched as
 * the first is drawn.
 */
import { boxFrom, endsFrom, toSpot, type Ends, type Lying, type Sides, type Spot } from '../core/spots';
import { button } from './rows';

export interface Drawing {
  /** Shows it where it is now, on the clip where that is now. */
  show(): void;
  close(): void;
}
/** How it is drawn. */
export interface Looks {
  /** What it is read out as, and what is written over the picture until somebody begins. */
  readonly name: string;
  readonly hint: string;
  /** What its two ends are called, where it goes from the one to the other and is no box. */
  readonly line?: readonly [string, string] | undefined;
  /** What the keyboard begins with, where that is no box in the middle. */
  readonly begins?: Ends;
  /** All that is not in the box is darker. */
  readonly darkens?: true;
  /** How many times as wide as it is high a box is always to be, where both are in parts of the clip. */
  readonly form?: () => number;
  /** Whether it is large enough to be one. */
  readonly holds: (ends: Ends) => boolean;
}
export interface Drawn extends Looks {
  readonly frame: () => Sides;
  readonly lies: () => Lying;
  /** The one that is there, or nothing where it is still to be drawn. */
  readonly now: () => Ends | undefined;
  /** It is another, and somebody may not be done with it yet. */
  readonly to: (ends: Ends) => void;
  /** They are, by letting go of it or by Enter, or would have it as it was. */
  readonly done: (how: 'end' | 'cancel') => void;
  /** It is to be put away. */
  readonly close: () => void;
}

/** What the keyboard begins with by itself, and by how much a press of it goes, in parts of the clip, and with Shift. */
const MIDDLE: Ends = [[0.3, 0.3], [0.7, 0.7]]; // prettier-ignore
const [STEP, LEAP] = [0.01, 0.1];
const ARROWS: Readonly<Record<string, Spot>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }; // prettier-ignore

const within = (value: number) => Math.max(0, Math.min(1, value));
/** The same somewhere else, and no farther than the clip goes. */
function moved([a, b]: Ends, by: Spot): Ends {
  const far = [0, 1].map((i) => Math.max(-Math.min(a[i]!, b[i]!), Math.min(1 - Math.max(a[i]!, b[i]!), by[i]!))) as [number, number]; // prettier-ignore
  return [[a[0] + far[0], a[1] + far[1]], [b[0] + far[0], b[1] + far[1]]]; // prettier-ignore
}
/** The same box from its first corner, as large as either side of it asks for, in that form and in the picture. */
function formed([from, to]: Ends, form: number): Ends {
  const a = from.map(within) as unknown as Spot;
  const [right, down] = [to[0] >= a[0], to[1] >= a[1]];
  const [most, tall] = [right ? 1 - a[0] : a[0], down ? 1 - a[1] : a[1]];
  const wide = Math.min(Math.max(Math.abs(to[0] - a[0]), Math.abs(to[1] - a[1]) * form), most, tall * form);
  return [a, [a[0] + (right ? wide : -wide), a[1] + ((down ? wide : -wide) / form)]]; // prettier-ignore
}
/** The same larger by as much at each side, or smaller, and of the same form. */
function grown([a, b]: Ends, by: number, line: boolean): Ends {
  const [wide, high] = [Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])];
  const long = Math.max(wide, high);
  const least = 0.05 / (line ? long : Math.min(wide, high));
  const times = Math.max(least, Math.min(1 / long, 1 + (2 * by) / long));
  const [x, y] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const its = [a, b].map(([u, v]) => [x + (u - x) * times, y + (v - y) * times]) as unknown as Ends;
  // Back into the picture, where a side of it has gone out.
  const back = [0, 1].map((i) => Math.max(0, -Math.min(its[0][i]!, its[1][i]!)) - Math.max(0, Math.max(its[0][i]!, its[1][i]!) - 1)); // prettier-ignore
  return its.map(([u, v]) => [u + back[0]!, v + back[1]!]) as unknown as Ends;
}

export function openDrawing({
  name,
  hint,
  line,
  begins = MIDDLE,
  darkens,
  form,
  holds,
  frame,
  lies,
  now,
  to,
  done,
  close,
}: Drawn): Drawing {
  const layer = document.createElement('div');
  layer.id = 'drawing';
  layer.tabIndex = 0;
  layer.setAttribute('role', 'group');
  layer.setAttribute('aria-label', `${name}. Arrows move ${line ? 'it' : 'the box'}, plus and minus change its size, Enter is done and Escape puts it away.`); // prettier-ignore
  const [on, box, bar, words] = ['div', 'div', 'div', 'span'].map((tag) => document.createElement(tag)) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement]; // prettier-ignore
  on.className = 'on';
  box.className = `box${line ? ' line' : darkens ? ' dark' : ''}`;
  bar.className = 'bar';
  words.textContent = hint;
  const grips = (line ? ['0', '1'] : ['00', '10', '11', '01']).map((corner) => {
    const grip = document.createElement('span');
    grip.className = 'grip';
    grip.dataset.corner = corner;
    if (line) {
      grip.tabIndex = 0;
      grip.setAttribute('role', 'button');
      grip.setAttribute('aria-label', `${line[Number(corner)]!}. Arrows move it.`);
    }
    box.append(grip);
    return grip;
  });
  on.append(box);
  bar.append(words, button(now() ? 'Done' : 'Cancel', close));
  layer.append(on, bar);
  document.getElementById('handles')!.after(layer);

  /** One that is being drawn and is nowhere else yet. */
  let mine: Ends | undefined;
  const show = () => {
    const { middle, half, turn } = lies();
    const { width, height } = frame();
    const part = (value: number) => `${value * 100}%`;
    Object.assign(on.style, { left: part((middle[0] - half[0]) / width), top: part((middle[1] - half[1]) / height), width: part((half[0] * 2) / width), height: part((half[1] * 2) / height), transform: `rotate(${turn}rad)` }); // prettier-ignore
    const is = mine ?? now();
    box.hidden = !is;
    if (!is) return bar.classList.remove('low');
    const [x, y, wide, high] = boxFrom(...is);
    bar.classList.toggle('low', y + high / 2 < 0.5);
    [x, y, wide, high].forEach((value, i) =>
      box.style.setProperty(['left', 'top', 'width', 'height'][i]!, part(value)),
    );
    grips.forEach((grip, i) => {
      const at = line ? [is[i]![0] > x ? 1 : 0, is[i]![1] > y ? 1 : 0] : [...grip.dataset.corner!].map(Number);
      [grip.style.left, grip.style.top] = [part(at[0]!), part(at[1]!)];
    });
  };
  const set = (next: Ends) => {
    mine = next;
    to(next);
    show();
  };
  const spotOf = ({ clientX, clientY }: PointerEvent): Spot => {
    const { left, top, width, height } = layer.getBoundingClientRect();
    const whole = frame();
    return toSpot(lies(), [((clientX - left) / width) * whole.width, ((clientY - top) / height) * whole.height]);
  };
  const withEnd = (was: Ends, end: string, at: Spot): Ends => (end === '0' ? [at, was[1]] : [was[0], at]);

  let held: { readonly pointer: number; stop(how: 'end' | 'cancel'): void } | undefined;
  layer.addEventListener('pointerdown', (event) => {
    const target = event.target as HTMLElement;
    if (event.button || held || target.closest('button')) return;
    event.preventDefault();
    const [from, was, corner] = [spotOf(event), now(), target.dataset.corner];
    (line && corner ? target : layer).focus({ preventScroll: true });
    layer.setPointerCapture(event.pointerId);
    const go = (at: Spot): Ends => {
      if (was && corner && line) return withEnd(was, corner, at);
      // What is taken hold of by a corner goes by the one across from it.
      const as = (ends: Ends) => (form ? formed(ends, form()) : ends);
      if (was && corner) {
        const [[left, top], [right, low]] = endsFrom(boxFrom(...was));
        return as([[corner[0] === '1' ? left : right, corner[1] === '1' ? top : low], at]);
      }
      return was && target === box ? moved(was, [at[0] - from[0], at[1] - from[1]]) : as([from, at]);
    };
    const listening = new AbortController();
    const { signal } = listening;
    const stop = (how: 'end' | 'cancel') => {
      listening.abort();
      held = undefined;
      const drew = mine && holds(mine);
      mine = undefined;
      bar.hidden = false;
      // A press alone draws nothing, and changes none that is there.
      done(drew ? how : 'cancel');
      if (layer.isConnected) show();
    };
    held = { pointer: event.pointerId, stop };
    bar.hidden = true;
    const ours = (then: (one: PointerEvent) => void) => (one: PointerEvent) => one.pointerId === event.pointerId && then(one); // prettier-ignore
    layer.addEventListener('pointermove', ours((one) => set(go(spotOf(one)))), { signal }); // prettier-ignore
    layer.addEventListener('pointerup', ours(() => stop('end')), { signal }); // prettier-ignore
    layer.addEventListener('pointercancel', ours(() => stop('cancel')), { signal }); // prettier-ignore
  });
  layer.addEventListener('keydown', (event) => {
    const { key, shiftKey } = event;
    const target = event.target as HTMLElement;
    const end = line && target.dataset.corner;
    if (event.ctrlKey || event.metaKey || event.altKey || (target !== layer && !end && key !== 'Escape')) return;
    const step = shiftKey ? LEAP : STEP;
    const [way, size] = [ARROWS[key], { '+': step, '=': step, '-': -step }[key]];
    if (!way && !size && key !== 'Enter' && key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    if (key === 'Escape') return held ? held.stop('cancel') : close();
    if (held) return;
    const was = mine ?? now();
    if (key === 'Enter' && was) {
      if (mine) to(mine);
      mine = undefined;
      return now() ? close() : done('end');
    }
    const by: Spot = [(way?.[0] ?? 0) * step, (way?.[1] ?? 0) * step];
    const to1 = ([x, y]: Spot): Spot => [within(x + by[0]), within(y + by[1])];
    const next = !was ? begins : size ? grown(was, size, !!line) : end ? withEnd(was, end, to1(was[Number(end)]!)) : moved(was, by); // prettier-ignore
    if (!holds(next)) return;
    set(next);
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
