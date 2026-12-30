/**
 * The timeline: a row for each layer, with what is on it, the times along the top and the line where it stands. It is
 * dragged by a pointer and worked by the keyboard, and all that comes of either goes through the editor.
 */
import { findItem, move, remove, split, trimEnd, trimStart } from '../core/edits';
import { endOf, lengthOf, LONGEST, RATE, suits, type Item, type Project } from '../core/project';
import { transitionBy } from '../draw/transitions';
import { along, beside, itemName, layerName, listed, same, type Chosen } from './choosing';
import type { Drag, Editor } from './editor';
import { CATCHES, caught, clock, edgesIn, fitting, lasting, NEAREST, spoken, stepFor } from './scale';
import { drawStrip, type Drawn } from './strip';

export interface Timeline {
  /** Shows the project as it now is. */
  show(): void;
  /** Puts the line at a frame. While it plays the line is kept in sight. */
  at(frame: number, plays: boolean): void;
  /** What lies under a place on the screen: a layer, and a frame of the video. */
  under(x: number, y: number): { readonly layer: string; readonly frame: number } | undefined;
  /** The same frame, or one beside it for something so long to be caught by an edge. */
  near(frame: number, lasts: number, but?: string): number;
  zoom(by: number): void;
  fit(): void;
  /** Goes to what is chosen, for the keyboard to go on from. */
  focus(): void;
  split(): void;
  remove(close?: boolean): void;
  snaps: boolean;
}

export interface Around extends Drawn {
  readonly editor: Editor;
  readonly frame: () => number;
  go(frame: number): void;
  playPause(): void;
  /** Does what a key is for that is not known here, and says if there was anything. */
  readonly tool: (key: string, shift: boolean) => boolean;
  /** Says what came of something to someone who does not see it. */
  readonly say: (words: string) => void;
}

/** How far a pointer goes before it is a drag and not a press, in pixels. */
const STIRS = 4;
/** So near the edge of what is in sight a drag has it go on, by so many pixels each time. */
const BRINK = 28;
const CREEP = 14;
/** How far apart the times are at least, in pixels. */
const APART = 64;
const icon = '<svg aria-hidden="true"><path d="M3 5v10l7-5zM17 5v10l-7-5z" /></svg>';

export function createTimeline(around: Around): Timeline {
  const { editor, say } = around;
  const find = (id: string) => document.getElementById(id)!;
  const [scroll, rows, ruler, line] = [find('scroll'), find('rows'), find('ruler'), find('line')];
  let scale = 1;
  /** Until somebody says otherwise all of it is kept in sight. */
  let fits = true;
  let snaps = true;
  let frame = 0;
  /** Each head, lane, item and join, by what it shows, so that one that has the keyboard keeps it. */
  const shown = new Map<string, HTMLElement>();

  const headWide = () => rows.querySelector<HTMLElement>('.corner')!.offsetWidth;
  const wide = () => Math.max(1, scroll.clientWidth - headWide());
  const frameAt = (x: number) => (x - ruler.getBoundingClientRect().left) / scale;

  const element = (key: string, make: () => HTMLElement): HTMLElement => {
    const known = shown.get(key);
    if (known) return known;
    const made = make();
    shown.set(key, made);
    return made;
  };
  const button = (kind: string) => {
    const made = document.createElement('button');
    made.type = 'button';
    made.className = kind;
    return made;
  };
  const makeItem = () => {
    const made = button('item');
    made.append(document.createElement('canvas'), document.createElement('span'));
    made.querySelector('span')!.className = 'name';
    for (const edge of ['start', 'end']) {
      const grip = document.createElement('span');
      grip.dataset.edge = edge;
      made.append(grip);
    }
    return made;
  };
  const makeJoin = () => {
    const made = button('join');
    // Written here and nowhere else, and never from what a project says.
    made.innerHTML = icon;
    return made;
  };
  const name = (one: HTMLElement, chosen: Chosen, words: string) => {
    one.dataset.kind = chosen.kind;
    one.dataset.id = chosen.id;
    one.setAttribute('aria-label', words);
    one.setAttribute('aria-pressed', String(same(chosen, editor.chosen)));
  };

  /** Puts these in it, in this order, and nothing else, and moves none that is there already. */
  const fill = (into: HTMLElement, all: readonly HTMLElement[]) => {
    all.forEach((one, i) => {
      if (into.children[i] !== one) into.insertBefore(one, into.children[i] ?? null);
    });
    while (into.children.length > all.length) into.lastElementChild!.remove();
  };

  const showItem = (project: Project, item: Item) => {
    const key = `item ${item.id}`;
    const one = element(key, makeItem);
    const words = itemName(project, item);
    name(one, { kind: 'item', id: item.id }, `${words}, ${item.what.kind}, from ${spoken(item.at)}, lasts ${lasting(item.lasts)}`); // prettier-ignore
    one.querySelector('.name')!.textContent = words;
    one.style.left = `${item.at * scale}px`;
    one.style.width = `${item.lasts * scale}px`;
    return one;
  };
  const showJoin = (project: Project, items: readonly Item[], i: number) => {
    const [before, item] = [items[i - 1]!, items[i]!];
    const one = element(`join ${item.id}`, makeJoin);
    const lasts = endOf(before) - item.at;
    const what = item.what.kind === 'sound' ? 'Crossfade' : transitionBy(item.transition!.id).name;
    name(one, { kind: 'join', id: item.id }, `${what}, ${itemName(project, before)} into ${itemName(project, item)}, lasts ${lasting(lasts)}`); // prettier-ignore
    // Wide enough to be pressed, however short it is.
    const width = Math.max(matchMedia('(max-width: 899px)').matches ? 44 : 24, lasts * scale);
    one.style.left = `${(item.at + lasts / 2) * scale - width / 2}px`;
    one.style.width = `${width}px`;
    return one;
  };

  /** What is drawn on each item, of which only the part in sight is. */
  let asked = 0;
  const draw = () => {
    asked ||= requestAnimationFrame(() => {
      asked = 0;
      const [left, right] = [scroll.scrollLeft, scroll.scrollLeft + wide()];
      for (const { items } of editor.project.layers)
        for (const item of items) {
          const canvas = shown.get(`item ${item.id}`)?.querySelector('canvas');
          if (!canvas) continue;
          const [at, lasts] = [item.at * scale, item.lasts * scale];
          drawStrip(canvas, item, scale, Math.max(0, left - at), Math.min(lasts, right - at), around);
        }
    });
  };

  const showRuler = () => {
    const step = stepFor(scale, APART);
    const from = Math.floor(scroll.scrollLeft / scale / step) * step;
    const times: HTMLElement[] = [];
    for (let at = from; at * scale < scroll.scrollLeft + wide() && at <= LONGEST; at += step) {
      const one = element(`time ${times.length}`, () => document.createElement('span'));
      // Whole seconds need no frames said with them.
      one.textContent = step % RATE ? clock(at) : clock(at).slice(0, -3);
      one.style.left = `${at * scale}px`;
      times.push(one);
    }
    fill(ruler, times);
  };
  const showLine = () => {
    line.style.transform = `translateX(${frame * scale}px)`;
    const length = lengthOf(editor.project);
    ruler.setAttribute('aria-valuemax', String(Math.max(0, length - 1)));
    ruler.setAttribute('aria-valuenow', String(frame));
    ruler.setAttribute('aria-valuetext', `${spoken(frame)}, of ${spoken(length)}`);
  };

  const show = () => {
    const { project, chosen } = editor;
    const length = lengthOf(project);
    // Nothing is made larger or smaller under a pointer that drags it.
    if (fits && !editor.busy) scale = fitting(length, wide());
    rows.style.setProperty('--long', `${Math.max(wide(), Math.ceil((length + 5 * RATE) * scale))}px`);
    // What the keyboard is at may be moved to another row, which would let go of it.
    const held = document.activeElement;
    const all: HTMLElement[] = [rows.querySelector<HTMLElement>('.corner')!, ruler];
    for (const { id, items } of listed(project)) {
      const words = layerName(project, id);
      const head = element(`head ${id}`, () => button('head'));
      head.textContent = words;
      name(head, { kind: 'layer', id }, `${words}, layer`);
      const lane = element(`lane ${id}`, () => {
        const made = document.createElement('div');
        made.className = 'lane';
        made.setAttribute('role', 'group');
        return made;
      });
      lane.dataset.layer = id;
      lane.setAttribute('aria-label', words);
      const its = along({ id, items, kind: 'picture' });
      fill(lane, its.map((one) => {
        const i = items.findIndex((item) => item.id === one.id);
        return one.kind === 'join' ? showJoin(project, items, i) : showItem(project, items[i]!);
      })); // prettier-ignore
      all.push(head, lane);
    }
    fill(rows, [...all, line]);
    for (const [key, one] of shown) if (!one.isConnected && !key.startsWith('time')) shown.delete(key);
    // The keyboard comes to one of them, and goes on from there by the arrows.
    const every = [...rows.querySelectorAll<HTMLElement>('.item, .join')];
    const stop = every.find((one) => one.dataset.kind === chosen?.kind && one.dataset.id === chosen?.id) ?? every[0];
    for (const one of every) one.tabIndex = one === stop ? 0 : -1;
    if (held instanceof HTMLElement && held !== document.activeElement && held.isConnected) held.focus();
    showRuler();
    showLine();
    draw();
  };

  const zoomTo = (next: number, at = frame) => {
    const middle = at * scale - scroll.scrollLeft;
    const [least, was] = [fitting(LONGEST, wide()), scale];
    scale = Math.max(least, Math.min(NEAREST, next));
    fits = false;
    if (scale === was) return;
    show();
    // What it goes closer to stays where it was, or comes to the middle if it was out of sight.
    scroll.scrollLeft = at * scale - (middle >= 0 && middle <= wide() ? middle : wide() / 2);
    draw();
  };

  const near = (at: number, lasts: number, but?: string) =>
    snaps ? at + caught([at, at + lasts], edgesIn(editor.project, but, frame), CATCHES / scale) : at;
  const under = (x: number, y: number) => {
    const within = scroll.getBoundingClientRect();
    if (x < within.left + headWide() || x > within.right || y < within.top || y > within.bottom) return undefined;
    for (const lane of rows.querySelectorAll<HTMLElement>('.lane')) {
      const { top, bottom } = lane.getBoundingClientRect();
      if (y >= top - 2 && y <= bottom + 2) return { layer: lane.dataset.layer!, frame: Math.round(frameAt(x)) };
    }
    return undefined;
  };

  // Dragging.

  const chosenOf = (target: EventTarget | null): Chosen | undefined => {
    const one = target instanceof Element ? target.closest<HTMLElement>('[data-kind]') : null;
    return one ? { kind: one.dataset.kind as Chosen['kind'], id: one.dataset.id! } : undefined;
  };
  let over: (() => void) | undefined;
  let dragged = false;
  rows.addEventListener('pointerdown', (event) => {
    const target = event.target as Element;
    dragged = false;
    if (event.button || ruler.contains(target)) return;
    const chosen = chosenOf(target);
    // A finger goes over the timeline to move it, and has to choose something first to move that.
    const ready = event.pointerType === 'mouse' || same(chosen, editor.chosen);
    if (!chosen || chosen.kind !== 'item' || !ready) return;
    const edge = target.closest<HTMLElement>('[data-edge]')?.dataset.edge;
    const { project } = editor;
    const { item } = findItem(project, chosen.id)!;
    const grabbed = frameAt(event.clientX);
    const [startX, startY] = [event.clientX, event.clientY];
    let [x, y] = [startX, startY];
    let drag: Drag | undefined;

    const go = () => {
      const by = Math.round(frameAt(x) - grabbed);
      if (edge) {
        const was = edge === 'start' ? item.at : endOf(item);
        const edges = edgesIn(project, item.id, frame);
        const to = was + by + (snaps ? caught([was + by], edges, CATCHES / scale) : 0);
        drag!.to((from) => (edge === 'start' ? trimStart(from, item.id, to) : trimEnd(from, item.id, to)));
        return;
      }
      const to = under(x, y)?.layer;
      const layer = project.layers.find(({ id }) => id === to);
      const at = near(item.at + by, item.lasts, item.id);
      drag!.to((from) => move(from, item.id, at, layer && suits(item.what, layer.kind) ? layer.id : undefined));
    };
    const creeping = setInterval(() => {
      if (!drag) return;
      const { left, right } = scroll.getBoundingClientRect();
      const by = x > right - BRINK ? CREEP : x < left + headWide() + BRINK ? -CREEP : 0;
      const was = scroll.scrollLeft;
      if (by) scroll.scrollLeft += by;
      if (scroll.scrollLeft !== was) go();
    }, 30);
    const { signal, abort } = ((one) => ({ signal: one.signal, abort: () => one.abort() }))(new AbortController());
    const finish = (how: 'end' | 'cancel') => {
      clearInterval(creeping);
      abort();
      over = undefined;
      drag?.[how]();
      if (drag && how === 'end') tell(item.id);
    };
    over = () => finish('cancel');
    window.addEventListener('pointermove', (move) => {
      if (move.pointerId !== event.pointerId) return;
      [x, y] = [move.clientX, move.clientY];
      if (!drag && Math.hypot(x - startX, y - startY) < STIRS) return;
      if (!drag) {
        editor.choose(chosen);
        drag = editor.drag();
        dragged = true;
      }
      go();
    }, { signal }); // prettier-ignore
    window.addEventListener('pointerup', (up) => up.pointerId === event.pointerId && finish('end'), { signal });
    window.addEventListener('pointercancel', (up) => up.pointerId === event.pointerId && finish('cancel'), { signal });
  });
  rows.addEventListener('click', (event) => {
    // The press that ended a drag may have come up over anything.
    if (!dragged) editor.choose(chosenOf(event.target));
  });
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !over) return;
    event.preventDefault();
    over();
  });

  /** Where something has come to. */
  const tell = (id: string) => {
    const found = findItem(editor.project, id);
    if (found) say(`${layerName(editor.project, found.layer.id)}, from ${spoken(found.item.at)}, lasts ${lasting(found.item.lasts)}`); // prettier-ignore
  };

  // The line.

  const goTo = (to: number) => around.go(Math.max(0, Math.min(lengthOf(editor.project) - 1, Math.round(to))));
  const inSight = (x: number) => {
    const { left, right } = scroll.getBoundingClientRect();
    return Math.max(left + headWide(), Math.min(right, x));
  };
  ruler.addEventListener('pointerdown', (event) => {
    if (event.button) return;
    ruler.setPointerCapture(event.pointerId);
    goTo(frameAt(inSight(event.clientX)) - 0.5);
  });
  ruler.addEventListener('pointermove', (event) => {
    if (ruler.hasPointerCapture(event.pointerId)) goTo(frameAt(inSight(event.clientX)) - 0.5);
  });
  ruler.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const step = event.shiftKey ? RATE : 1;
    const to = { ArrowLeft: frame - step, ArrowDown: frame - step, ArrowRight: frame + step, ArrowUp: frame + step, PageUp: frame + 5 * RATE, PageDown: frame - 5 * RATE, Home: 0, End: LONGEST }[event.key]; // prettier-ignore
    if (to === undefined) return;
    event.preventDefault();
    goTo(to);
  });

  // The keyboard, on an item or a join.

  const focus = () => {
    const { chosen } = editor;
    const one = chosen && [...rows.querySelectorAll<HTMLElement>('[data-kind]')].find((one) => one.dataset.kind === chosen.kind && one.dataset.id === chosen.id); // prettier-ignore
    one?.focus({ preventScroll: true });
    // Beside the heads, which lie over what is under them.
    if (!one || chosen.kind === 'layer') return;
    const [left, right] = [one.offsetLeft, one.offsetLeft + one.offsetWidth];
    if (left < scroll.scrollLeft || right > scroll.scrollLeft + wide()) scroll.scrollLeft = left - 24;
    one.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  const edit = (change: (project: Project) => Project, id: string, no: string) => {
    if (editor.edit(change)) tell(id);
    else say(no);
  };
  const splitNow = () => {
    const { chosen, project } = editor;
    const there = ({ items }: { items: readonly Item[] }) => items.find((one) => one.at < frame && frame < endOf(one));
    const id = chosen && chosen.kind !== 'layer' ? chosen.id : listed(project).map(there).find(Boolean)?.id;
    if (!id) return say('There is nothing here to split.');
    const done = editor.edit((from) => split(from, id, frame), { choose: (next) => ({ kind: 'item', id: `n${next.made}` }) }); // prettier-ignore
    say(
      done
        ? `Split at ${spoken(frame)}`
        : 'It cannot be split here: the line is not over it, or it is in a transition.',
    );
  };
  const removeNow = (close = false) => {
    const { chosen } = editor;
    if (!chosen || chosen.kind === 'layer') return say('Nothing is chosen.');
    const { project } = editor;
    const next = beside(project, { kind: 'item', id: chosen.id }, 'after') ?? beside(project, { kind: 'item', id: chosen.id }, 'before'); // prettier-ignore
    const was = rows.contains(document.activeElement);
    const words = itemName(project, findItem(project, chosen.id)!.item);
    editor.edit((from) => remove(from, [chosen.id], close), { choose: () => next && { kind: 'item', id: next.id } });
    say(`${words} deleted`);
    if (was) focus();
  };
  rows.addEventListener('keydown', (event) => {
    const chosen = chosenOf(event.target);
    if (!chosen || chosen.kind === 'layer' || event.ctrlKey || event.metaKey || event.altKey) return;
    const { key, shiftKey } = event;
    // Come to by some other way than a press or the Tab key, it may not be chosen yet.
    editor.choose(chosen);
    const { project } = editor;
    const { item, layer } = findItem(project, chosen.id)!;
    const way = ({ ArrowLeft: 'before', ArrowRight: 'after', ArrowUp: 'up', ArrowDown: 'down' } as const)[key];
    const { id } = chosen;
    const own = chosen.kind === 'item';
    if (way && !shiftKey) {
      const next = beside(project, chosen, way);
      editor.choose(next ?? chosen);
      focus();
    } else if (way && own && (way === 'before' || way === 'after')) {
      edit((from) => move(from, id, item.at + (way === 'after' ? 1 : -1)), id, 'It cannot go farther.');
    } else if (way && own) {
      const list = listed(project);
      const to = list[list.indexOf(layer) + (way === 'up' ? -1 : 1)];
      edit((from) => (to ? move(from, id, item.at, to.id) : from), id, 'There is no layer there that it can be on.');
      focus();
    } else if (key === '[' && own) {
      edit((from) => trimStart(from, id, frame), id, 'It cannot begin here.');
    } else if (key === ']' && own) {
      edit((from) => trimEnd(from, id, frame), id, 'It cannot end here.');
    } else if (key === 's' || key === 'S') {
      splitNow();
      focus();
    } else if (key === 'Delete' || key === 'Backspace') removeNow(shiftKey);
    else if (key === ' ') around.playPause();
    else if (key === 'Enter') editor.choose(chosen);
    else if (own && around.tool(key, shiftKey)) focus();
    else return;
    event.preventDefault();
  });
  // A button is pressed by the space bar as it is let go of, which here has played it already.
  rows.addEventListener('keyup', (event) => {
    if (event.key === ' ' && chosenOf(event.target)?.kind !== 'layer') event.preventDefault();
  });
  rows.addEventListener('focusin', (event) => {
    const chosen = chosenOf(event.target);
    // Come to by the keyboard. A pointer that comes down chooses by itself.
    if (chosen && chosen.kind !== 'layer' && (event.target as Element).matches(':focus-visible')) editor.choose(chosen);
  });

  scroll.addEventListener('scroll', () => {
    showRuler();
    draw();
  });
  scroll.addEventListener('wheel', (event) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    zoomTo(scale * Math.exp(-event.deltaY / 200), frameAt(event.clientX));
  }, { passive: false }); // prettier-ignore
  let width = 0;
  new ResizeObserver(() => {
    if (scroll.clientWidth === width) return;
    width = scroll.clientWidth;
    show();
  }).observe(scroll);

  return {
    show,
    at(next, plays) {
      if (next === frame && !plays) return showLine();
      frame = next;
      const at = frame * scale - scroll.scrollLeft;
      if (at < 0 || at > wide()) scroll.scrollLeft = frame * scale - (plays ? 24 : wide() / 2);
      showLine();
    },
    under,
    near,
    zoom: (by) => zoomTo(scale * by),
    fit() {
      fits = true;
      show();
      scroll.scrollLeft = 0;
    },
    focus,
    split: splitNow,
    remove: removeNow,
    get snaps() {
      return snaps;
    },
    set snaps(is) {
      snaps = is;
    },
  };
}
