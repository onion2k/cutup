/**
 * What is chosen, on the picture itself: a box round it to drag it by, corners for its size and a knob to turn it. The
 * details have a number for each of them, for whoever does not drag.
 */
import { layersAt, type Shown } from '../core/at';
import { FRAMES, type Project } from '../core/project';
import type { Spot } from '../core/spots';
import { passesFor, sourceOf, type Pass } from '../draw/passes';
import { itemName } from './choosing';
import type { Drag, Editor } from './editor';
import { button } from './rows';
import type { Shaping } from './shaping';

export interface Handles {
  show(): void;
}
type Placed = Pass & { kind: 'place' };
/** How near the middle it is caught by it, in parts of the frame, and by how much an arrow moves it. */
const NEAR = 0.012;
const STEP = 0.01;

/** All that is in sight at a frame, from the back to the front, with where it is laid. */
export const picturesIn = (project: Project, frame: number): { readonly shown: Shown; readonly pass: Placed }[] => {
  const seen = layersAt(project, frame).flatMap((one) => ('one' in one ? [one.one] : [one.from, one.to]));
  return seen.flatMap((shown) => {
    const { what } = shown;
    const file = 'media' in what ? project.media.find(({ id }) => id === what.media) : undefined;
    // A card is as large as the frame.
    const size = what.kind === 'title' ? FRAMES[project.frame] : file;
    const sizes = new Map(size ? [[sourceOf(shown)!, size]] : []);
    // Its effects and the look of the video come before it is laid.
    const pass = passesFor([{ layer: '', one: shown }], sizes, FRAMES[project.frame]).find((one) => one.kind === 'place'); // prettier-ignore
    return pass ? [{ shown, pass }] : [];
  });
};

export function createHandles(
  editor: Editor,
  { frame, plays, place: placed, press }: { frame: () => number; plays: () => boolean; place: Shaping['place']; /** Whether something that is drawn on an item was pressed there. */ press: (item: string, at: Spot) => boolean }, // prettier-ignore
): Handles {
  // prettier-ignore
  const over = document.getElementById('handles')!;
  const box = button('', () => {});
  box.className = 'box';
  for (const kind of ['nw', 'ne', 'se', 'sw', 'turn']) {
    const grip = document.createElement('span');
    grip.className = kind === 'turn' ? 'grip turn' : 'grip';
    grip.dataset.grip = kind;
    const [x, y] = { nw: [0, 0], ne: [100, 0], se: [100, 100], sw: [0, 100], turn: [50, 0] }[kind]!;
    [grip.style.left, grip.style.top] = [`${x}%`, `${y}%`];
    box.append(grip);
  }

  const inSight = () => picturesIn(editor.project, frame());
  const mine = () => inSight().find(({ shown }) => editor.chosen?.kind === 'item' && shown.item === editor.chosen.id);
  /** Where a pointer is, in pixels of the frame. */
  const at = (event: PointerEvent) => {
    const { left, top, width, height } = over.getBoundingClientRect();
    const whole = FRAMES[editor.project.frame];
    return [((event.clientX - left) / width) * whole.width, ((event.clientY - top) / height) * whole.height] as const;
  };
  const within = ({ middle, half, turn }: Placed, [x, y]: readonly [number, number]) => {
    const [dx, dy] = [x - middle[0], y - middle[1]];
    const [across, down] = [dx * Math.cos(turn) + dy * Math.sin(turn), dy * Math.cos(turn) - dx * Math.sin(turn)];
    return Math.abs(across) <= half[0] && Math.abs(down) <= half[1];
  };

  let drag: Drag | undefined;
  over.addEventListener('pointerdown', (event) => {
    if (event.button || plays()) return;
    const spot = at(event);
    const grip = (event.target as HTMLElement).dataset.grip;
    if (!grip)
      // What is drawn on one goes before it, and before all that is behind that. A finger has to have chosen it first.
      for (const { shown, pass } of inSight().toReversed()) {
        const isMine = editor.chosen?.kind === 'item' && editor.chosen.id === shown.item;
        if ((isMine || event.pointerType === 'mouse') && press(shown.item, spot)) return event.preventDefault();
        if (within(pass, spot)) break;
      }
    if (!grip && !(mine() && within(mine()!.pass, spot))) {
      const front = inSight().filter(({ pass }) => within(pass, spot)).at(-1); // prettier-ignore
      editor.choose(front && { kind: 'item', id: front.shown.item });
      // A finger may be going over the page, and moves nothing by its first touch.
      if (event.pointerType !== 'mouse') return;
    }
    const its = mine();
    // One that is gone in to lies where its zoom has it, and not where it would be dragged to.
    if (!its || its.shown.larger) return;
    event.preventDefault();
    box.focus({ preventScroll: true });
    over.setPointerCapture(event.pointerId);
    const { place, item } = its.shown;
    const { middle } = its.pass;
    const whole = FRAMES[editor.project.frame];
    const far = (to: readonly [number, number]) => Math.hypot(to[0] - middle[0], to[1] - middle[1]);
    const angle = (to: readonly [number, number]) => (Math.atan2(to[1] - middle[1], to[0] - middle[0]) * 180) / Math.PI;
    const listening = new AbortController();
    const { signal } = listening;
    const mineNow = (drag = editor.drag());
    const move = (moved: PointerEvent) => {
      if (moved.pointerId !== event.pointerId) return;
      const to = at(moved);
      const middled = (value: number) => (Math.abs(value - 0.5) < NEAR ? 0.5 : value);
      if (grip === 'turn') {
        const turned = place.turn + angle(to) - angle(spot);
        // Between half a turn either way, and in even steps with the shift key.
        const near = Math.round(turned / (moved.shiftKey ? 15 : 1)) * (moved.shiftKey ? 15 : 1);
        mineNow.to((from) => placed(from, item, { turn: ((((near + 180) % 360) + 360) % 360) - 180 }));
      } else if (grip) mineNow.to((from) => placed(from, item, { size: (place.size * far(to)) / Math.max(1, far(spot)) })); // prettier-ignore
      else mineNow.to((from) => placed(from, item, { x: middled(place.x + (to[0] - spot[0]) / whole.width), y: middled(place.y + (to[1] - spot[1]) / whole.height) })); // prettier-ignore
    };
    const stop = (how: 'end' | 'cancel') => (ended: PointerEvent) => {
      if (ended.pointerId !== event.pointerId) return;
      listening.abort();
      mineNow[how]();
      drag = undefined;
    };
    over.addEventListener('pointermove', move, { signal });
    over.addEventListener('pointerup', stop('end'), { signal });
    over.addEventListener('pointercancel', stop('cancel'), { signal });
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && drag) drag.cancel();
  });
  box.addEventListener('keydown', (event) => {
    const its = mine();
    if (!its || event.ctrlKey || event.metaKey || event.altKey) return;
    const { place, item } = its.shown;
    const step = event.shiftKey ? STEP * 10 : STEP;
    const to = { ArrowLeft: { x: place.x - step }, ArrowRight: { x: place.x + step }, ArrowUp: { y: place.y - step }, ArrowDown: { y: place.y + step }, '+': { size: place.size + step }, '=': { size: place.size + step }, '-': { size: place.size - step } }[event.key]; // prettier-ignore
    if (!to) return;
    event.preventDefault();
    editor.edit((from) => placed(from, item, to), { doing: `${item} by keys` });
  });
  box.addEventListener('blur', () => editor.settle());

  return {
    show() {
      const its = plays() ? undefined : mine();
      if (!its || its.shown.larger) {
        box.remove();
        return;
      }
      if (!box.isConnected) over.append(box);
      const { middle, half, turn } = its.pass;
      const { width, height } = FRAMES[editor.project.frame];
      const item = editor.project.layers.flatMap(({ items }) => items).find(({ id }) => id === its.shown.item)!;
      box.setAttribute('aria-label', `Place of ${itemName(editor.project, item)}. Arrows move it, plus and minus change its size.`); // prettier-ignore
      box.style.left = `${((middle[0] - half[0]) / width) * 100}%`;
      box.style.top = `${((middle[1] - half[1]) / height) * 100}%`;
      box.style.width = `${((half[0] * 2) / width) * 100}%`;
      box.style.height = `${((half[1] * 2) / height) * 100}%`;
      box.style.transform = `rotate(${turn}rad)`;
    },
  };
}
