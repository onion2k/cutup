/**
 * What is chosen, on the picture itself: a box round it to drag it by, corners for its size and a knob to turn it. The
 * details have a number for each of them, for whoever does not drag.
 */
import { layersAt, type Shown } from '../core/at';
import { waitingIn } from '../core/backdrop';
import { findItem } from '../core/edits';
import { isLoose, movePane, setSide, sidesOf, type Side } from '../core/panes';
import { endOf, FRAMES, type Pane, type Project } from '../core/project';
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
/** Where a side that is dragged is caught, in parts of the frame. */
const CATCHES = [0, 1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4, 1];
const SIDES = ['left', 'right', 'top', 'bottom'] as const satisfies readonly Side[];
const ALL: Pane = { x: 0, y: 0, wide: 1, high: 1 };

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
  {
    frame,
    plays,
    place: placed,
    inside,
    press,
  }: {
    frame: () => number;
    plays: () => boolean;
    place: Shaping['place'];
    /** Whether a clip that lies in a part of the picture is moved within it, and not the part. */
    inside: (id: string) => boolean;
    /** Whether something that is drawn on an item was pressed there. */
    press: (item: string, at: Spot) => boolean;
  },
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
  /** Round the part of the picture that a clip lies in, with sides to drag. */
  const part = button('', () => {});
  part.className = 'box part-box';
  for (const side of SIDES) {
    const grip = document.createElement('span');
    [grip.className, grip.dataset.side] = ['side-grip', side];
    part.append(grip);
  }

  const inSight = () => picturesIn(editor.project, frame());
  const mine = () => inSight().find(({ shown }) => editor.chosen?.kind === 'item' && shown.item === editor.chosen.id);
  /** The part that what is chosen lies in, where that is what is changed here: it has a side to drag, or can be moved. */
  const partOf = () => {
    const { project, chosen } = editor;
    const item = chosen?.kind === 'item' && !chosen.also ? findItem(project, chosen.id)?.item : undefined;
    const pane = item?.panes?.[project.frame];
    if (!item || !pane || inside(item.id) || frame() < item.at || frame() >= endOf(item)) return undefined;
    const loose = isLoose(project, item.id);
    const sides = SIDES.filter((side) => loose || (sidesOf(pane)[side] > 1e-6 && sidesOf(pane)[side] < 1 - 1e-6));
    return sides.length ? { id: item.id, pane, loose, sides } : undefined;
  };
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
  const holds = ({ x, y, wide, high }: Pane, spot: readonly [number, number]) => {
    const { width, height } = FRAMES[editor.project.frame];
    const [u, v] = [spot[0] / width, spot[1] / height];
    return x <= u && u < x + wide && y <= v && v < y + high;
  };
  /** Whether something that is seen is there. One that lies in a part is not beyond it, and has all of it. */
  const isAt = ({ shown, pass }: ReturnType<typeof inSight>[number], spot: readonly [number, number]) =>
    shown.pane ? holds(shown.pane, spot) : within(pass, spot);
  /** What is pressed there: the foremost that is seen, or a part that waits for its clip. */
  const frontAt = (spot: readonly [number, number]): string | undefined => {
    const { project } = editor;
    const ids = [
      ...inSight().filter((one) => isAt(one, spot)).map(({ shown }) => shown.item),
      ...waitingIn(project, frame()).filter(({ item, pane }) => item.panes && holds(pane, spot)).map(({ item }) => item.id),
    ]; // prettier-ignore
    return project.layers.flatMap(({ items }) => items).findLast(({ id }) => ids.includes(id))?.id;
  };

  let drag: Drag | undefined;
  /** Has `to` told of each place a pointer goes to, as one step, until it is let go of. */
  const follow = (
    { pointerId }: PointerEvent,
    to: (drag: Drag, spot: readonly [number, number], moved: PointerEvent) => void,
  ) => {
    over.setPointerCapture(pointerId);
    const listening = new AbortController();
    const { signal } = listening;
    const mineNow = (drag = editor.drag());
    const move = (moved: PointerEvent) => {
      if (moved.pointerId === pointerId) to(mineNow, at(moved), moved);
    };
    const stop = (how: 'end' | 'cancel') => (ended: PointerEvent) => {
      if (ended.pointerId !== pointerId) return;
      listening.abort();
      mineNow[how]();
      drag = undefined;
    };
    over.addEventListener('pointermove', move, { signal });
    over.addEventListener('pointerup', stop('end'), { signal });
    over.addEventListener('pointercancel', stop('cancel'), { signal });
  };
  const dragPart = (event: PointerEvent, { id, pane }: NonNullable<ReturnType<typeof partOf>>, spot: readonly [number, number], side: Side | undefined) => {
    event.preventDefault();
    part.focus({ preventScroll: true });
    const { width, height } = FRAMES[editor.project.frame];
    follow(event, (drag, to) => {
      const [dx, dy] = [(to[0] - spot[0]) / width, (to[1] - spot[1]) / height];
      if (!side) return drag.to((from) => movePane(from, id, pane.x + dx, pane.y + dy));
      const by = sidesOf(pane)[side] + (side === 'left' || side === 'right' ? dx : dy);
      drag.to((from) => setSide(from, id, side, CATCHES.find((one) => Math.abs(one - by) < NEAR) ?? by));
    });
  }; // prettier-ignore
  over.addEventListener('pointerdown', (event) => {
    if (event.button || plays()) return;
    const spot = at(event);
    const grip = (event.target as HTMLElement).dataset.grip;
    const side = (event.target as HTMLElement).dataset.side as Side | undefined;
    const isMine = () => (partOf() ? holds(partOf()!.pane, spot) : !!mine() && isAt(mine()!, spot));
    // What is drawn on one goes before it, and before all that is behind that. A finger has to have chosen it first.
    const shownAt = frontAt(spot);
    if (!grip && !side && inSight().some(({ shown }) => shownAt === undefined || shown.item === shownAt))
      for (const one of inSight().toReversed()) {
        const { item } = one.shown;
        const chosen = editor.chosen?.kind === 'item' && editor.chosen.id === item;
        const cutOff = one.shown.pane && !holds(one.shown.pane, spot);
        if (!cutOff && (chosen || event.pointerType === 'mouse') && press(item, spot)) return event.preventDefault();
        if (isAt(one, spot)) break;
      }
    // The small one in the corner lies over the part of another, and is what is pressed there.
    if (!grip && !side && (!isMine() || (mine()?.shown.pane && frontAt(spot) !== mine()!.shown.item))) {
      const front = frontAt(spot);
      editor.choose(front === undefined ? undefined : { kind: 'item', id: front });
      // A finger may be going over the page, and moves nothing by its first touch.
      if (event.pointerType !== 'mouse') return;
    }
    const lies = partOf();
    if (lies && (side || lies.loose)) return dragPart(event, lies, spot, side);
    const its = mine();
    // One that is gone in to lies where its zoom has it, and not where it would be dragged to.
    if (!its || its.shown.larger) return;
    event.preventDefault();
    (lies ? part : box).focus({ preventScroll: true });
    const { place, item } = its.shown;
    const { middle } = its.pass;
    // Within its part a clip is placed as if that were all of the frame.
    const [{ width, height }, { wide, high }] = [FRAMES[editor.project.frame], its.shown.pane ?? ALL];
    const whole = { width: width * wide, height: height * high };
    const far = (to: readonly [number, number]) => Math.hypot(to[0] - middle[0], to[1] - middle[1]);
    const angle = (to: readonly [number, number]) => (Math.atan2(to[1] - middle[1], to[0] - middle[0]) * 180) / Math.PI;
    follow(event, (mineNow, to, moved) => {
      const middled = (value: number) => (Math.abs(value - 0.5) < NEAR ? 0.5 : value);
      if (grip === 'turn') {
        const turned = place.turn + angle(to) - angle(spot);
        // Between half a turn either way, and in even steps with the shift key.
        const near = Math.round(turned / (moved.shiftKey ? 15 : 1)) * (moved.shiftKey ? 15 : 1);
        mineNow.to((from) => placed(from, item, { turn: ((((near + 180) % 360) + 360) % 360) - 180 }));
      } else if (grip) mineNow.to((from) => placed(from, item, { size: (place.size * far(to)) / Math.max(1, far(spot)) })); // prettier-ignore
      else mineNow.to((from) => placed(from, item, { x: middled(place.x + (to[0] - spot[0]) / whole.width), y: middled(place.y + (to[1] - spot[1]) / whole.height) })); // prettier-ignore
    });
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && drag) drag.cancel();
  });
  const byKeys = (event: KeyboardEvent) => {
    const lies = partOf();
    const its = mine();
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const step = event.shiftKey ? STEP * 10 : STEP;
    const way = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    const more = { '+': step, '=': step, '-': -step }[event.key];
    if (way && lies?.loose) {
      event.preventDefault();
      const { id, pane } = lies;
      editor.edit((from) => movePane(from, id, pane.x + way[0]!, pane.y + way[1]!), { doing: `${id} by keys` });
      return;
    }
    if (!its || (!way && !more)) return;
    event.preventDefault();
    const { place, item } = its.shown;
    const to = way ? { ...(way[0] ? { x: place.x + way[0] } : {}), ...(way[1] ? { y: place.y + way[1] } : {}) } : { size: place.size + more! }; // prettier-ignore
    editor.edit((from) => placed(from, item, to), { doing: `${item} by keys` });
  };
  for (const one of [box, part]) {
    one.addEventListener('keydown', byKeys);
    one.addEventListener('blur', () => editor.settle());
  }

  return {
    show() {
      const lies = plays() ? undefined : partOf();
      const held = document.activeElement === box || document.activeElement === part;
      if (!lies) part.remove();
      else {
        box.remove();
        if (!part.isConnected) over.append(part);
        const { x, y, wide, high } = lies.pane;
        const item = findItem(editor.project, lies.id)!.item;
        part.setAttribute('aria-label', `The part of the picture that ${itemName(editor.project, item)} is in. ${lies.loose ? 'Arrows move it' : 'Arrows move the clip inside it'}. Its sides are numbers on the page of settings.`); // prettier-ignore
        [part.style.left, part.style.top, part.style.width, part.style.height] = [x, y, wide, high].map((one) => `${one * 100}%`) as [string, string, string, string]; // prettier-ignore
        for (const grip of part.children as Iterable<HTMLElement>)
          grip.hidden = !lies.sides.includes(grip.dataset.side as Side);
        if (held && document.activeElement !== part) part.focus({ preventScroll: true });
        return;
      }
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
      if (held && document.activeElement !== box) box.focus({ preventScroll: true });
    },
  };
}
