/**
 * The timeline: a row for each layer, with what is on it, the times along the top and the line where it stands. It is
 * dragged by a pointer and worked by the keyboard, and all that comes of either goes through the editor.
 */
import { backdropsIn, isWaiting, placesIn } from '../core/backdrop';
import { mainOf, stretches, type Stretch } from '../core/shots';
import { moveAll } from '../core/blocks';
import { captionsIn, endCaption, shiftCaption, startCaption, type Captioned, type Which } from '../core/captions';
import { findItem, move, remove, split, trimEnd, trimStart } from '../core/edits';
import { allMarks, movePoints } from '../core/motion';
import { marksSeen, setMark } from '../core/marks';
import { seenIn, seenOf } from '../core/recordings';
import { setZoom, zoomsOf } from '../core/zoom';
import { hasSound } from '../core/tools';
import { beatsOn, type Beat } from '../core/onbeat';
import { turnsOn } from '../core/onturn';
import { trimTogether, withTheirs } from '../core/panes';
import { endOf, lengthOf, LONGEST, overlapAt, RATE, suits, type Item, type Project } from '../core/project';
import { transitionBy } from '../draw/transitions';
import {
  allOf,
  along,
  beside,
  idsOf,
  isAmong,
  isOn,
  itemName,
  layerName,
  listed,
  toggled,
  type Chosen,
} from './choosing';
import type { Drag, Editor } from './editor';
import { isOpen, setOpen } from './folds';
import { gently, light as lightAll, type Lit } from './lively';
import { canFold, createFront, type Front } from './fronts';
import {
  beatsShown,
  CATCHES,
  caught,
  caughtOn,
  edgesIn,
  fitting,
  lasting,
  marksAlong,
  NEAREST,
  spoken,
  stepFor,
  whole,
  type Pulses,
} from './scale';
import { createPlanRow } from './planrow';
import { drawStrip, type Drawn } from './strip';
import { timeOf } from './times';

export interface Timeline {
  /** Shows the project as it now is. */
  show(): void;
  /** Puts the line at a frame. While it plays the line is kept in sight, and goes evenly, by where it is between two frames. */
  at(frame: number, plays: boolean, exact?: number): void;
  /** What lies under a place on the screen: a layer, and a frame of the video. */
  under(x: number, y: number): { readonly layer: string; readonly frame: number } | undefined;
  /** The same frame, or one beside it for something so long to be caught by an edge. */
  near(frame: number, lasts: number, but?: readonly string[]): number;
  zoom(by: number): void;
  fit(): void;
  /** Goes to what is chosen, for the keyboard to go on from. */
  focus(): void;
  split(): void;
  remove(close?: boolean): void;
  snaps: boolean;
  /** Whether the beats of music are marked and caught by too, and not only where it changes. */
  beats: boolean;
  /** Whether each press chooses one more, as with the shift key, for a finger to choose several. */
  several: boolean;
}

export interface Around extends Omit<Drawn, 'beats' | 'turns'> {
  readonly editor: Editor;
  readonly frame: () => number;
  go(frame: number): void;
  playPause(): void;
  /** Does what a key is for that is not known here, and says if there was anything. */
  readonly tool: (key: string, shift: boolean) => boolean;
  /** Has an item that was pressed in sight. */
  see(id: string): void;
  /** Goes to a part of the plan, or to what is to be done for there to be one. */
  part(id: string): void;
  /** Whether a layer is not heard here, and has it so or not. */
  isMuted(layer: string): boolean;
  mute(layer: string): void;
  /** Has the box of a zoom on the picture, to be changed. */
  zoom(id: string, zoom: string): void;
  /** The same of what is drawn on one. */
  mark(id: string, mark: string): void;
  /** Goes on with a caption where captions are worked on. */
  caption(which: Which): void;
  /** Says what came of something to someone who does not see it. */
  readonly say: (words: string) => void;
}

/** How far a pointer goes before it is a drag and not a press, in pixels. */
const STIRS = 4;
/** How long what an edit moved takes to its new place, in milliseconds, as the style has it, and a little more. */
const GLIDES = 260;
/** From so many pixels on the line is seen to go to where it is put, and not only to be there. */
const LEAPS = 24;
/** How soon after one it can turn to what comes next again, as it plays. */
const TURNS = 800;
/** So near the edge of what is in sight a drag has it go on, by so many pixels each time. */
const BRINK = 28;
const CREEP = 14;
/** How far apart the times are at least, in pixels. */
const APART = 64;
/** How wide what a mark is pressed by is, for a mouse and where fingers are. The style has how high. */
const AIM = { mouse: 20, finger: 44 } as const;
/** Narrower than this a caption shows none of its words, as the first letters of one say nothing. */
const READ = 44;
/** Whether somebody has the captions folded to a strip. */
const SHUT = 'shut captions';
const icon = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 5v10l7-5zM17 5v10l-7-5z" /></svg>';

export function createTimeline(around: Around): Timeline {
  const { editor, say } = around;
  const find = (id: string) => document.getElementById(id)!;
  const [scroll, rows, ruler, line] = [find('scroll'), find('rows'), find('ruler'), find('line')];
  let scale = 1;
  /** Until somebody says otherwise all of it is kept in sight. */
  let fits = true;
  let snaps = true;
  let steady = false;
  let several = false;
  /** What is being drawn round those to be chosen. */
  let box: HTMLElement | undefined;
  let frame = 0;
  /** The marks on the item that is chosen, by the frame of the video each is at, and the one the line is at. */
  const marks = new Map<number, HTMLElement>();
  let lit: HTMLElement | undefined;
  /** Where music changes, or a beat is, that what is dragged has come to. */
  const pulse = document.createElement('div');
  pulse.className = 'pulse';
  pulse.hidden = true;
  /** Where the mouse is on the ruler, and the time there. */
  const ghost = document.createElement('div');
  ghost.className = 'ghost';
  ghost.hidden = true;
  ghost.append(document.createElement('span'));
  /** What is there for a while, to be marked while the line is over it. */
  let spans: Lit[] = [];
  /** Where the line is as it plays, which may be between two frames. */
  let exact = 0;
  /** And where it was last put, in pixels. */
  let stood = -1;
  /** What was last shown, and how large, to tell what an edit moved from what is only seen from nearer. */
  let [showed, scaled, gliding, turned] = [undefined as Project | undefined, 0, 0, 0];
  /** Each head, lane, item and join, by what it shows, so that one that has the keyboard keeps it. */
  const shown = new Map<string, HTMLElement>();

  /** How much of the video, in pixels, is out of sight to the left. */
  const gone = () => scroll.scrollLeft;
  /** The layers that are folded to a strip, for as long as this project is open. */
  const shut = new Set<string>();
  const isShut = (id: string) => shut.has(id) && canFold();
  const fronts = new Map<string, Front>();
  /** What stands before a row, which is folded and unfolded by what is there. */
  const frontOf = (key: string, head: () => HTMLElement, press: () => void, mute?: () => void): Front => {
    let front = fronts.get(key);
    if (!front) fronts.set(key, (front = createFront(head(), press, mute)));
    shown.set(key, front.element);
    return front;
  };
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
    // It is seen to come, once: it may be put in another row later, which is no coming.
    const made = button('item comes');
    made.addEventListener('animationend', () => made.classList.remove('comes'));
    const nth = document.createElement('span');
    nth.className = 'nth';
    made.append(document.createElement('canvas'), nth, document.createElement('span'));
    nth.nextElementSibling!.className = 'name';
    // Under the ends, by which it is trimmed wherever its marks are. The details have them for the keyboard.
    const its = document.createElement('span');
    its.className = 'marks';
    its.setAttribute('aria-hidden', 'true');
    made.append(its);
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
    one.setAttribute('aria-pressed', String(isAmong(editor.chosen, chosen)));
  };

  /** Puts these in it, in this order, and nothing else, and moves none that is there already. */
  const fill = (into: HTMLElement, all: readonly HTMLElement[]) => {
    all.forEach((one, i) => {
      if (into.children[i] !== one) into.insertBefore(one, into.children[i] ?? null);
    });
    while (into.children.length > all.length) into.lastElementChild!.remove();
  };

  // The captions, over all else as they are in the picture. They are worked on in their panel, and are here to be timed.
  let words: { readonly of: Project; readonly all: readonly Captioned[] } | undefined;
  const showCaptions = (project: Project): HTMLElement[] => {
    if (words?.of !== project) words = { of: project, all: captionsIn(project) };
    const { all } = words;
    if (!all.length) return [];
    const front = frontOf('head captions', () => {
      const made = button('head');
      made.textContent = 'Captions';
      made.addEventListener('click', (event) => {
        event.stopPropagation();
        around.caption(words!.all[0]!);
      });
      return made;
    }, () => {
      setOpen(SHUT, !isOpen(SHUT));
      show();
    }); // prettier-ignore
    const isShut = isOpen(SHUT) && canFold();
    front.show('the captions', isShut);
    const lane = element('lane captions', () => {
      const made = document.createElement('div');
      made.className = 'lane captions';
      made.setAttribute('role', 'group');
      made.setAttribute('aria-label', 'Captions');
      return made;
    });
    lane.classList.toggle('shut', isShut);
    fill(lane, all.map((caption, k) => {
      const one = element(`caption ${k}`, () => {
        const made = button('caption');
        // The panel has all of them for the keyboard.
        made.tabIndex = -1;
        made.append(document.createElement('span'));
        for (const edge of ['start', 'end']) {
          const grip = document.createElement('span');
          grip.dataset.edge = edge;
          made.append(grip);
        }
        made.addEventListener('pointerdown', (event) => holdCaption(event, k));
        made.addEventListener('click', (event) => {
          event.stopPropagation();
          const one = words!.all[k];
          if (one && !dragged) around.caption(one);
        });
        return made;
      });
      const { says, at, ends } = caption;
      one.firstElementChild!.textContent = says;
      one.title = says;
      one.setAttribute('aria-label', `Caption ${k + 1}, ${says}, from ${spoken(at)}, lasts ${lasting(ends - at)}`);
      one.style.left = `${at * scale}px`;
      one.style.width = `${(ends - at) * scale}px`;
      one.classList.toggle('slight', (ends - at) * scale < READ);
      return one;
    })); // prettier-ignore
    return [front.element, lane];
  };
  const holdCaption = (event: PointerEvent, k: number) =>
    hold(event, () => words?.all[k], `Caption ${k + 1}`, (from, one, edge, by, to) => {
      if (edge === 'start') return startCaption(from, one, to(one.at));
      // Its last frame is the one before that at which it is gone.
      if (edge === 'end') return endCaption(from, one, to(one.ends) - 1);
      return shiftCaption(from, one, by);
    }); // prettier-ignore
  /** Has what lies on a row by itself begin or end somewhere else, or all of it be there sooner or later, as it is dragged. */
  const hold = <T extends { readonly at: number; readonly ends: number }>(
    event: PointerEvent,
    its: () => T | undefined,
    called: string,
    change: (from: Project, one: T, edge: string | undefined, by: number, to: (was: number) => number) => Project,
  ) => {
    event.stopPropagation();
    dragged = false;
    const one = its();
    // A finger goes over the timeline to move it.
    if (!one || event.button || event.pointerType !== 'mouse') return;
    const edge = (event.target as HTMLElement).dataset.edge;
    const [startX, grabbed] = [event.clientX, frameAt(event.clientX)];
    let drag: Drag | undefined;
    const { signal, abort } = ((one) => ({ signal: one.signal, abort: () => one.abort() }))(new AbortController());
    const finish = (how: 'end' | 'cancel') => {
      abort();
      over = undefined;
      drag?.[how]();
      const now = its();
      if (drag && how === 'end' && now) say(`${called}, from ${spoken(now.at)}, lasts ${lasting(now.ends - now.at)}`); // prettier-ignore
    };
    window.addEventListener('pointermove', (move) => {
      if (!drag && Math.abs(move.clientX - startX) < STIRS) return;
      dragged = true;
      drag ??= editor.drag();
      over = () => finish('cancel');
      const by = Math.round(frameAt(move.clientX) - grabbed);
      const to = (was: number) => was + by + (snaps ? caught([was + by], [frame], CATCHES / scale) : 0);
      drag.to((from) => change(from, one, edge, by, to));
    }, { signal }); // prettier-ignore
    window.addEventListener('pointerup', () => finish('end'), { signal });
    window.addEventListener('pointercancel', () => finish('cancel'), { signal });
  };

  const plan = createPlanRow(rows, () => show());
  const narrow = () => matchMedia('(max-width: 899px)').matches;
  /** Where a join lies along its layer, wide enough to be pressed, however short it is. */
  const joinAt = (items: readonly Item[], i: number) => {
    const lasts = overlapAt(items, i) * scale;
    const width = Math.max(narrow() ? 44 : 24, lasts);
    return { left: items[i]!.at * scale + lasts / 2 - width / 2, width };
  };
  /** Its points of movement, along its bottom edge, or above what joins it to another where that lies over them. */
  const showMarks = (project: Project, items: readonly Item[], item: Item) => {
    const i = items.indexOf(item);
    const joins = [i, i + 1].flatMap((k) => (overlapAt(items, k) ? [joinAt(items, k)] : []));
    const frames = allMarks(item, project.frame);
    const all = marksAlong(frames, scale, item.lasts, narrow() ? AIM.finger : AIM.mouse).map(({ at, left, width }, k) => {
      const one = element(`mark ${k}`, () => document.createElement('span'));
      one.dataset.mark = String(frames[k]);
      one.style.left = `${left}px`;
      one.style.width = `${width}px`;
      one.style.setProperty('--at', `${at - left}px`);
      const from = item.at * scale + left;
      one.classList.toggle('above', joins.some((join) => from < join.left + join.width && join.left < from + width));
      marks.set(item.at + frames[k]!, one);
      return one;
    }); // prettier-ignore
    const zooms = zoomsOf(seenIn(project, item)).map(({ id }, k) => bar(item, 'zoom', id, `Zoom ${k + 1}`));
    /** When each row of them is free again, as those that are there at once lie over each other. */
    const free: number[] = [];
    const drawn = marksSeen(seenIn(project, item)).map(({ id, kind, at, lasts }, k) => {
      const one = bar(item, 'drawn', id, `${kind[0]!.toUpperCase()}${kind.slice(1)} ${k + 1}`);
      const first = free.findIndex((end) => end <= at);
      const row = first < 0 ? free.length : first;
      free[row] = at + lasts;
      one.style.setProperty('--row', String(row % 2));
      return one;
    });
    fill(shown.get(`item ${item.id}`)!.querySelector<HTMLElement>('.marks')!, [...zooms, ...drawn, ...all]);
  };
  /** One of the zooms of an item, or of what is drawn on it, as a bar for as long as it is there. */
  const bar = (item: Item, kind: 'zoom' | 'drawn', id: string, called: string) => {
    const now = () => {
      const held = seenOf(editor.project, item.id);
      const one = (kind === 'zoom' ? held?.zooms : held?.marks)?.find((one) => one.id === id);
      return one && { at: held!.at + one.at, ends: held!.at + one.at + one.lasts };
    };
    const one = element(`${kind} ${id} of ${item.id}`, () => {
      const made = document.createElement('span');
      made.dataset[kind] = id;
      for (const edge of ['start', 'end']) {
        const grip = document.createElement('span');
        grip.dataset.edge = edge;
        made.append(grip);
      }
      const set = kind === 'zoom' ? setZoom : setMark;
      made.addEventListener('pointerdown', (event) => hold(event, now, made.title, (from, { at, ends }, edge, by, to) => set(from, item.id, id, edge === 'start' ? { from: to(at) } : edge === 'end' ? { to: to(ends) } : { at: at + by }))); // prettier-ignore
      made.addEventListener('click', (event) => {
        event.stopPropagation();
        if (!dragged) around[kind === 'zoom' ? 'zoom' : 'mark'](item.id, id);
      });
      return made;
    });
    const { at, ends } = now()!;
    one.title = called;
    one.style.left = `${(at - item.at) * scale}px`;
    one.style.width = `${(Math.min(endOf(item), ends) - at) * scale}px`;
    return one;
  };
  /** The number in the script of the shot it is of, or -1. */
  const numberOf = (project: Project, items: readonly Item[], i: number) => {
    const { shot } = items[i]!;
    return shot === undefined ? -1 : (project.script ?? []).findIndex(({ id }) => id === shot);
  };
  const showItem = (project: Project, items: readonly Item[], i: number) => {
    const item = items[i]!;
    const key = `item ${item.id}`;
    const one = element(key, makeItem);
    const words = itemName(project, item);
    const nth = numberOf(project, items, i);
    name(one, { kind: 'item', id: item.id }, `${words}, ${item.what.kind}, from ${spoken(item.at)}, lasts ${lasting(item.lasts)}${nth < 0 ? '' : `, shot ${nth + 1}`}`); // prettier-ignore
    const empty = item.what.kind === 'empty';
    one.classList.toggle('empty', empty);
    const shot = empty && project.script?.[nth];
    one.querySelector('.name')!.textContent = (shot && (shot.says || shot.like || shot.sees)) || words;
    const goesOn = nth >= 0 && items[i - 1]?.shot === item.shot;
    one.querySelector('.nth')!.textContent = nth < 0 || goesOn ? '' : String(nth + 1);
    one.title = nth < 0 ? words : `Shot ${nth + 1}: ${words}`;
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
    const { left, width } = joinAt(items, i);
    one.style.left = `${left}px`;
    one.style.width = `${width}px`;
    return one;
  };

  /** What is heard in each piece of music, for as long as it and its file are as they were. */
  const known = new WeakMap<Item, { readonly by: unknown; readonly turns: readonly number[]; readonly beats: readonly Beat[] }>(); // prettier-ignore
  const inMusic = (item: Item) => {
    const { what } = item;
    const by = what.kind === 'sound' ? editor.project.media.find(({ id }) => id === what.media) : undefined;
    let its = known.get(item);
    if (!its || its.by !== by) known.set(item, (its = { by, turns: turnsOn(editor.project, item), beats: beatsOn(editor.project, item) })); // prettier-ignore
    return its;
  };
  const turnsOf = (item: Item) => inMusic(item).turns;
  const beatsOf = (item: Item) => (steady ? inMusic(item).beats : []);
  /** The frames of all that are marked, but for those of what is moved itself. */
  const pulsesAt = (but: readonly string[] = []): Pulses => {
    const all = editor.project.layers.flatMap(({ items }) => items.filter(({ id }) => !but.includes(id)));
    return { turns: all.flatMap(turnsOf), beats: all.flatMap((item) => beatsShown(beatsOf(item), scale).map(({ at }) => at)) }; // prettier-ignore
  };
  /** Goes to where music next changes, or did last, or to the next beat where those are marked, also where they are too close to be. */
  const goPulse = (way: 1 | -1) => {
    const items = editor.project.layers.flatMap(({ items }) => items);
    const turns = items.flatMap(turnsOf);
    const all = [...turns, ...items.flatMap((item) => beatsOf(item).map(({ at }) => at))];
    const on = all.filter((at) => (at - frame) * way > 0 && at < lengthOf(editor.project));
    if (!on.length)
      return say(all.length ? 'The music does not change any farther on.' : 'There is no music here that changes.');
    const to = way > 0 ? Math.min(...on) : Math.max(...on);
    goTo(to);
    say(`${turns.includes(to) ? 'The music changes' : 'Beat'} at ${spoken(to)}`);
  };
  /** Shows that what is dragged has come to be on one of those, all the way down to the music, or that nothing is. */
  const showCaught = (ends: readonly number[], but?: readonly string[]) => {
    const { turns, beats } = pulsesAt(but);
    const on = snaps ? [...turns, ...beats].find((at) => ends.includes(at)) : undefined;
    pulse.hidden = on === undefined;
    if (on !== undefined) pulse.style.transform = `translateX(${on * scale}px)`;
  };

  /** What is drawn on each item, of which only the part in sight is. */
  let asked = 0;
  const strip: Drawn = { ...around, turns: turnsOf, beats: (item) => beatsShown(beatsOf(item), scale) };
  const draw = () => {
    asked ||= requestAnimationFrame(() => {
      asked = 0;
      const [left, right] = [gone(), gone() + wide()];
      for (const { id, items } of editor.project.layers) {
        if (isShut(id)) continue;
        for (const item of items) {
          const canvas = shown.get(`item ${item.id}`)?.querySelector('canvas');
          if (!canvas) continue;
          const [at, lasts] = [item.at * scale, item.lasts * scale];
          drawStrip(
            canvas,
            seenIn(editor.project, item),
            scale,
            Math.max(0, left - at),
            Math.min(lasts, right - at),
            strip,
          );
        }
      }
    });
  };

  const showRuler = () => {
    const step = stepFor(scale, APART);
    const from = Math.floor(Math.max(0, gone()) / scale / step) * step;
    const times: HTMLElement[] = [];
    for (let at = from; at * scale < gone() + wide() && at <= LONGEST; at += step) {
      const one = element(`time ${times.length}`, () => document.createElement('span'));
      // Whole seconds need no frames said with them.
      one.textContent = step % RATE ? timeOf(at) : whole(at);
      one.style.left = `${at * scale}px`;
      times.push(one);
    }
    fill(ruler, times);
  };
  /** Fills the mark the line is at. It is done with each frame as it plays, so only the two that change are touched. */
  const light = () => {
    const now = marks.get(frame);
    if (now === lit) return;
    lit?.classList.remove('on');
    now?.classList.add('on');
    lit = now;
  };
  const showLine = () => {
    light();
    lightAll(spans, frame);
    // By no less than can be seen, as the screen shows twice as many pictures as the video has frames, and each costs something.
    const to = exact * scale;
    if (Math.abs(to - stood) >= 0.5 || exact === frame) line.style.transform = `translateX(${(stood = to)}px)`;
    const length = lengthOf(editor.project);
    ruler.setAttribute('aria-valuemax', String(Math.max(0, length - 1)));
    ruler.setAttribute('aria-valuenow', String(frame));
    ruler.setAttribute('aria-valuetext', `${spoken(frame)}, of ${spoken(length)}`);
  };

  /** Where the picture is the background of the pack, as nothing was filmed. There is nothing to press: a clip takes its place. An empty place says so itself. */
  const showBackdrops = (project: Project) => {
    const places = placesIn(project);
    return backdropsIn(project)
      .filter((one) => !isWaiting(places, one))
      .map(({ from, to }, i) => {
        const one = element(`backdrop ${i}`, () => {
          const made = document.createElement('div');
          made.className = 'backdrop';
          made.textContent = 'Background';
          return made;
        });
        one.style.left = `${from * scale}px`;
        one.style.width = `${(to - from) * scale}px`;
        return one;
      });
  };

  /** Every other shot lies on another ground, on all layers, so that what belongs together is seen to. */
  const showBands = (all: readonly Stretch[]) => {
    const stops = all.flatMap(({ from, to }, i) => i % 2 ? [`transparent ${from * scale}px`, `var(--band) ${from * scale}px ${to * scale}px`, `transparent ${to * scale}px`] : []); // prettier-ignore
    rows.style.setProperty('--bands', stops.length ? `linear-gradient(to right, ${stops.join(', ')})` : 'none');
  };

  const show = () => {
    const { project, chosen } = editor;
    const length = lengthOf(project);
    // Nothing is made larger or smaller under a pointer that drags it.
    // With nothing in it yet all of the plan is in sight. From then on all of the video is, with as much of the plan after it as
    // leaves that large enough to work on, and on a phone with none, as there is no width to spare.
    const guide = plan.ends(project);
    if (fits && !editor.busy)
      scale = fitting(length ? Math.max(length, narrow() ? 0 : Math.min(guide, length * 1.5)) : guide, wide());
    const long = Math.max(wide(), Math.ceil((length + 5 * RATE) * scale), Math.ceil(guide * scale));
    rows.style.setProperty('--long', `${long}px`);
    // What the keyboard is at may be moved to another row, which would let go of it.
    const held = document.activeElement;
    // What is dragged is where the pointer has it, and what is seen from nearer is at once. What an edit moved glides there.
    if (editor.busy || (showed === project && scaled !== scale)) rows.classList.remove('glides');
    else if (showed && showed !== project) {
      rows.classList.add('glides');
      clearTimeout(gliding);
      gliding = window.setTimeout(() => rows.classList.remove('glides'), GLIDES);
    }
    [showed, scaled] = [project, scale];
    marks.clear();
    const main = mainOf(project)?.id;
    showBands(stretches(project));
    const planned = plan.show(project, editor.chosen, scale);
    const all: HTMLElement[] = [
      rows.querySelector<HTMLElement>('.corner')!,
      ruler,
      ...planned.row,
      ...showCaptions(project),
    ];
    for (const { id, kind, items } of listed(project)) {
      const words = layerName(project, id);
      const front = frontOf(`head ${id}`, () => button('head'), () => {
        if (!shut.delete(id)) shut.add(id);
        show();
      }, () => around.mute(id)); // prettier-ignore
      const muted = kind === 'sound' || hasSound(project, { items }) ? around.isMuted(id) : undefined;
      front.show(words, isShut(id), muted);
      const head = front.element.firstElementChild as HTMLElement;
      head.textContent = head.title = words;
      name(head, { kind: 'layer', id }, `${words}, layer${muted ? ', muted' : ''}`);
      const lane = element(`lane ${id}`, () => {
        const made = document.createElement('div');
        made.className = 'lane';
        made.setAttribute('role', 'group');
        return made;
      });
      lane.dataset.layer = id;
      lane.setAttribute('aria-label', words);
      lane.classList.toggle('muted', !!muted);
      lane.classList.toggle('shut', isShut(id));
      const its = along({ id, items, kind: 'picture' });
      const behind = id === main ? showBackdrops(project) : [];
      fill(lane, [...behind, ...its.map((one) => {
        const i = items.findIndex((item) => item.id === one.id);
        return one.kind === 'join' ? showJoin(project, items, i) : showItem(project, items, i);
      })]); // prettier-ignore
      // One that is chosen alone has its marks, and no other.
      const alone = chosen?.kind === 'item' && !chosen.also?.length ? chosen.id : undefined;
      for (const item of items) {
        if (item.id === alone) showMarks(project, items, item);
        else shown.get(`item ${item.id}`)!.querySelector('.marks')!.replaceChildren();
      }
      all.push(front.element, lane);
    }
    spans = [
      ...project.layers.flatMap(({ items }) => items.map((item) => ({ from: item.at, to: endOf(item), element: shown.get(`item ${item.id}`)! }))),
      ...(words?.all ?? []).flatMap(({ at, ends }, k) => ({ from: at, to: ends, element: shown.get(`caption ${k}`)! })),
      ...planned.spans,
    ]; // prettier-ignore
    fill(rows, [...all, ...planned.over, pulse, ghost, line, ...(box ? [box] : [])]);
    plan.lie();
    for (const [key, one] of shown)
      if (!one.isConnected && !key.startsWith('time')) {
        shown.delete(key);
        fronts.delete(key);
      }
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
    const middle = at * scale - gone();
    const [least, was] = [fitting(LONGEST, wide()), scale];
    scale = Math.max(least, Math.min(NEAREST, next));
    fits = false;
    if (scale === was) return;
    show();
    // What it goes closer to stays where it was, or comes to the middle if it was out of sight.
    scroll.scrollLeft = at * scale - (middle >= 0 && middle <= wide() ? middle : wide() / 2);
    draw();
  };

  /** Goes as near to a shot as has all of it in sight, or to an item that is of none. From there it goes back to all of the video. */
  const zoomOn = (id: string) => {
    const { item } = findItem(editor.project, id)!;
    const its = stretches(editor.project).find(
      ({ shot, from, to }) => shot === item.shot && from < endOf(item) && item.at < to,
    );
    const { from, to } = its ?? { from: item.at, to: endOf(item) };
    const next = Math.min(NEAREST, (wide() * 0.9) / (to - from));
    if (!fits && Math.abs(next / scale - 1) < 0.01) return fit();
    zoomTo(next, from);
    scroll.scrollLeft = ((from + to) * scale - wide()) / 2;
    draw();
  };
  const fit = () => {
    fits = true;
    show();
    scroll.scrollLeft = 0;
  };

  const near = (at: number, lasts: number, but?: readonly string[]) =>
    snaps ? at + caughtOn([at, at + lasts], edgesIn(editor.project, but, frame), pulsesAt(but), scale) : at;
  const under = (x: number, y: number) => {
    const within = scroll.getBoundingClientRect();
    if (x < within.left + headWide() || x > within.right || y < within.top || y > within.bottom) return undefined;
    for (const lane of rows.querySelectorAll<HTMLElement>('.lane[data-layer]')) {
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
  /** Which frame of its item the mark is at that is pressed. */
  const markOf = (target: EventTarget | null): number | undefined => {
    const mark = target instanceof Element && target.closest<HTMLElement>('[data-mark]')?.dataset.mark;
    return mark ? Number(mark) : undefined;
  };
  let over: (() => void) | undefined;
  let dragged = false;
  rows.addEventListener('pointerdown', (event) => {
    const target = event.target as Element;
    dragged = false;
    if (event.button || ruler.contains(target)) return;
    const chosen = chosenOf(target);
    // A place for what is to come is as good as nothing under the mouse, until it is let go of right there.
    if (event.pointerType === 'mouse' && (target.closest('.place') || (!chosen && target.closest('.lane')))) return drawBox(event); // prettier-ignore
    // It is chosen with the others as it is let go of, and moves nothing.
    if (adds(event)) return;
    // A finger goes over the timeline to move it, and has to choose something first to move that.
    const ready = event.pointerType === 'mouse' || (!!chosen && isAmong(editor.chosen, chosen));
    if (!chosen || chosen.kind !== 'item' || !ready) return;
    const edge = target.closest<HTMLElement>('[data-edge]')?.dataset.edge as 'start' | 'end' | undefined;
    // A finger moves the whole item, wherever on it that begins.
    const mark = event.pointerType === 'mouse' ? markOf(target) : undefined;
    const { project } = editor;
    const { item } = findItem(project, chosen.id)!;
    /** Where the line was before a mark took it along, and where that mark is now. */
    const stood = frame;
    let stands = mark ?? 0;
    // Taken hold of by one of them, all that are chosen come along.
    const own = isAmong(editor.chosen, chosen) ? idsOf(editor.chosen) : [chosen.id];
    // So do those of its layout, unless the key is held that has it go alone.
    const ids = event.altKey ? own : withTheirs(project, own);
    const grabbed = frameAt(event.clientX);
    const [startX, startY] = [event.clientX, event.clientY];
    let [x, y] = [startX, startY];
    let drag: Drag | undefined;
    /** Those of music stay where they are as its own ends are moved. */
    const pulses = pulsesAt();

    const goMark = (from: number) => {
      // No farther than what is in sight, or the line would have the timeline jump to it.
      const [first, last] = [Math.ceil(gone() / scale), Math.floor((gone() + wide()) / scale)];
      const seen = Math.max(first, Math.min(last, item.at + from + Math.round(frameAt(inSight(x)) - grabbed)));
      const to = Math.max(0, Math.min(item.lasts - 1, seen - item.at));
      drag!.to((project) => {
        const next = movePoints(project, item.id, from, to);
        // Over another it stays beside it, until it is past that.
        if (next === project && to !== from) return movePoints(project, item.id, from, stands);
        stands = to;
        return next;
      });
      goTo(item.at + stands);
    };
    const go = () => {
      if (mark !== undefined) return goMark(mark);
      const by = Math.round(frameAt(x) - grabbed);
      if (edge) {
        const was = edge === 'start' ? item.at : endOf(item);
        const edges = edgesIn(project, event.altKey ? [item.id] : ids, frame);
        const to = was + by + (snaps ? caughtOn([was + by], edges, pulses, scale) : 0);
        const alone = edge === 'start' ? trimStart : trimEnd;
        drag!.to((from) => (event.altKey ? alone(from, item.id, to) : trimTogether(from, item.id, edge, to)));
        // As it came out, as there may be no more of its file.
        const now = findItem(editor.project, item.id)?.item;
        showCaught(now ? [edge === 'start' ? now.at : endOf(now)] : []);
        return;
      }
      const to = under(x, y)?.layer;
      const layer = project.layers.find(({ id }) => id === to);
      const at = near(item.at + by, item.lasts, ids);
      const other = layer && suits(item.what, layer.kind) ? layer.id : undefined;
      drag!.to((from) => {
        if (ids.length < 2) return move(from, item.id, at, other);
        const all = moveAll(from, ids, at - item.at, other);
        // Those of several layers stay each on its own.
        return all === from ? moveAll(from, ids, at - item.at) : all;
      });
      const now = findItem(editor.project, item.id)?.item;
      showCaught(now ? [now.at, endOf(now)] : [], ids);
    };
    const creeping = setInterval(() => {
      if (!drag) return;
      const { left, right } = scroll.getBoundingClientRect();
      const by = x > right - BRINK ? CREEP : x < left + headWide() + BRINK ? -CREEP : 0;
      const was = scroll.scrollLeft;
      // A mark goes no farther than its item does.
      if (mark !== undefined && stands === (by > 0 ? item.lasts - 1 : 0)) return;
      if (by) scroll.scrollLeft += by;
      if (scroll.scrollLeft !== was) go();
    }, 30);
    const { signal, abort } = ((one) => ({ signal: one.signal, abort: () => one.abort() }))(new AbortController());
    const finish = (how: 'end' | 'cancel') => {
      clearInterval(creeping);
      abort();
      over = undefined;
      pulse.hidden = true;
      drag?.[how]();
      if (drag && mark !== undefined) {
        if (how === 'end') say(`Point at ${spoken(item.at + stands)}`);
        else goTo(stood);
      } else if (drag && how === 'end') tellAll(ids);
    };
    over = () => finish('cancel');
    window.addEventListener('pointermove', (move) => {
      if (move.pointerId !== event.pointerId) return;
      [x, y] = [move.clientX, move.clientY];
      if (!drag && Math.hypot(x - startX, y - startY) < STIRS) return;
      if (!drag) {
        if (own.length < 2) editor.choose(chosen);
        drag = editor.drag();
        dragged = true;
      }
      go();
    }, { signal }); // prettier-ignore
    window.addEventListener('pointerup', (up) => up.pointerId === event.pointerId && finish('end'), { signal });
    window.addEventListener('pointercancel', (up) => up.pointerId === event.pointerId && finish('cancel'), { signal });
  });
  rows.addEventListener('click', (event) => {
    // The press that ended a drag may have come up over anything, and one to go somewhere else leaves chosen what is.
    if (dragged || ruler.contains(event.target as Element)) return;
    const chosen = chosenOf(event.target);
    const mark = markOf(event.target);
    if (chosen?.kind === 'part') return around.part(chosen.id);
    if (!adds(event)) {
      if (chosen && mark !== undefined) return goTo(findItem(editor.project, chosen.id)!.item.at + mark);
      editor.choose(chosen);
      if (chosen?.kind === 'item') around.see(chosen.id);
    } else if (chosen?.kind === 'item') choose(toggled(editor.chosen, chosen.id));
  });
  rows.addEventListener('dblclick', (event) => {
    const chosen = chosenOf(event.target);
    if (chosen?.kind === 'item' && markOf(event.target) === undefined && !adds(event)) zoomOn(chosen.id);
  });
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !over) return;
    event.preventDefault();
    over();
  });

  const adds = ({ shiftKey, ctrlKey, metaKey }: MouseEvent) => several || shiftKey || ctrlKey || metaKey;
  const choose = (chosen: Chosen | undefined) => {
    editor.choose(chosen);
    const many = idsOf(chosen).length;
    say(many === 1 ? '1 item is chosen' : `${many} items are chosen`);
  };
  /** Has the mouse draw a box, and chooses all that it goes over, with what was chosen before where that is to stay. */
  const drawBox = (event: PointerEvent) => {
    const before = editor.chosen;
    const kept = adds(event) ? idsOf(before) : [];
    const from = { x: frameAt(event.clientX), y: event.clientY - rows.getBoundingClientRect().top };
    const { signal, abort } = ((one) => ({ signal: one.signal, abort: () => one.abort() }))(new AbortController());
    const finish = () => {
      abort();
      box?.remove();
      over = box = undefined;
    };
    window.addEventListener('pointermove', (move) => {
      if (move.pointerId !== event.pointerId) return;
      if (!dragged && Math.hypot(move.clientX - event.clientX, move.clientY - event.clientY) < STIRS) return;
      dragged = true;
      if (!box) {
        box = document.createElement('div');
        box.className = 'drawn';
      }
      over = () => {
        finish();
        editor.choose(before);
      };
      const { top } = rows.getBoundingClientRect();
      const [start, end] = [from.x, frameAt(inSight(move.clientX))].sort((a, b) => a - b) as [number, number];
      const [high, low] = [from.y, move.clientY - top].sort((a, b) => a - b) as [number, number];
      Object.assign(box.style, { left: `${headWide() + Math.max(0, start) * scale}px`, width: `${(end - Math.max(0, start)) * scale}px`, top: `${high}px`, height: `${low - high}px` }); // prettier-ignore
      const lanes = [...rows.querySelectorAll<HTMLElement>('.lane')].filter((lane) => lane.offsetTop < low && lane.offsetTop + lane.offsetHeight > high); // prettier-ignore
      const under = lanes.flatMap((lane) => editor.project.layers.find(({ id }) => id === lane.dataset.layer)?.items ?? []);
      const ids = under.filter((one) => one.at < end && endOf(one) > start).map(({ id }) => id);
      editor.choose(allOf([...new Set([...kept, ...ids])]));
      if (!box.isConnected) rows.append(box);
    }, { signal }); // prettier-ignore
    const done = (up: PointerEvent) => {
      if (up.pointerId !== event.pointerId) return;
      finish();
      if (dragged) choose(editor.chosen);
    };
    window.addEventListener('pointerup', done, { signal });
    window.addEventListener('pointercancel', done, { signal });
  };

  const tellAll = (ids: readonly string[]) => {
    if (ids.length < 2) return tell(ids[0]!);
    const first = Math.min(...ids.map((id) => findItem(editor.project, id)!.item.at));
    say(`${ids.length} items, from ${spoken(first)}`);
  };
  /** Where something has come to. */
  const tell = (id: string) => {
    const found = findItem(editor.project, id);
    if (found) say(`${layerName(editor.project, found.layer.id)}, from ${spoken(found.item.at)}, lasts ${lasting(found.item.lasts)}`); // prettier-ignore
  };

  // The line.

  const within = (to: number) => Math.max(0, Math.min(lengthOf(editor.project) - 1, Math.round(to)));
  const goTo = (to: number) => around.go(within(to));
  const inSight = (x: number) => {
    const { left, right } = scroll.getBoundingClientRect();
    return Math.max(left + headWide(), Math.min(right, x));
  };
  /** To what is under a place on the ruler, or where music changes right beside it, for something to be cut there. */
  const nearest = (x: number) => {
    const at = frameAt(inSight(x)) - 0.5;
    return within(at + (snaps ? caughtOn([at], [], pulsesAt(), scale) : 0));
  };
  const goNear = (x: number) => goTo(nearest(x));
  /** Shows where a press on the ruler would go to, or nothing once the mouse is not over it. */
  const showGhost = (event?: PointerEvent) => {
    ghost.hidden = !event || event.pointerType !== 'mouse' || ruler.hasPointerCapture(event.pointerId);
    if (!event || ghost.hidden) return;
    const at = nearest(event.clientX);
    ghost.firstElementChild!.textContent = timeOf(at);
    ghost.style.transform = `translateX(${at * scale}px)`;
    // At the end of what is in sight its time is on the other side of it.
    ghost.classList.toggle('back', at * scale - gone() > wide() - 72);
  };
  ruler.addEventListener('pointerleave', () => showGhost());
  ruler.addEventListener('pointerup', (event) => showGhost(event));
  ruler.addEventListener('pointerdown', (event) => {
    if (event.button) return;
    ghost.hidden = true;
    // What is being typed is for the moment that it was typed at, and is done before the line goes on.
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
    ruler.setPointerCapture(event.pointerId);
    goNear(event.clientX);
  });
  ruler.addEventListener('pointermove', (event) => {
    if (ruler.hasPointerCapture(event.pointerId)) goNear(event.clientX);
    else showGhost(event);
  });
  ruler.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key.toLowerCase() === 'b') return goPulse(event.shiftKey ? -1 : 1);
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
    if (!one || !isOn(chosen)) return;
    const [left, right] = [one.offsetLeft, one.offsetLeft + one.offsetWidth];
    if (left < gone() || right > gone() + wide()) scroll.scrollLeft = left - 24;
    one.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  const edit = (change: (project: Project) => Project, ids: readonly string[], no: string) => {
    if (editor.edit(change)) tellAll(ids);
    else say(no);
  };
  const splitNow = () => {
    const { chosen, project } = editor;
    const there = ({ items }: { items: readonly Item[] }) => items.find((one) => one.at < frame && frame < endOf(one));
    const id = isOn(chosen) ? chosen.id : listed(project).map(there).find(Boolean)?.id;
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
    if (!isOn(chosen)) return say('Nothing is chosen.');
    const { project } = editor;
    const ids = chosen.kind === 'join' ? [chosen.id] : idsOf(chosen);
    const stays = (way: 'before' | 'after') => {
      let next = beside(project, { kind: 'item', id: chosen.id }, way);
      while (next && ids.includes(next.id)) next = beside(project, next, way);
      return next;
    };
    const next = stays('after') ?? stays('before');
    const was = rows.contains(document.activeElement);
    const words = itemName(project, findItem(project, chosen.id)!.item);
    editor.edit((from) => remove(from, ids, close), { choose: () => next && { kind: 'item', id: next.id } });
    say(ids.length > 1 ? `${ids.length} items deleted` : `${words} deleted`);
    if (was) focus();
  };
  /** Chooses all there is, or what is beside this with it. Back over one that is chosen, this is let go of. */
  const chooseBy = (from: Chosen, key: string, more: boolean): boolean => {
    const { project, chosen } = editor;
    if (key.toLowerCase() === 'a' && !more) {
      const all = project.layers.flatMap(({ items }) => items.map(({ id }) => id));
      choose(allOf([from.id, ...all.filter((id) => id !== from.id)]));
      focus();
      return true;
    }
    const way = ({ ArrowLeft: 'before', ArrowRight: 'after', ArrowUp: 'up', ArrowDown: 'down' } as const)[key];
    if (!way || !more) return false;
    const ids = isAmong(chosen, from) ? idsOf(chosen) : [from.id];
    let next = beside(project, from, way);
    while (next?.kind === 'join') next = beside(project, next, way);
    if (next) {
      const { id } = next;
      choose(allOf([id, ...ids.filter((one) => one !== id && !(ids.includes(id) && one === from.id))]));
      focus();
    }
    return true;
  };
  rows.addEventListener('keydown', (event) => {
    const chosen = chosenOf(event.target);
    if (!isOn(chosen) || event.altKey) return;
    const { key, shiftKey } = event;
    if (event.ctrlKey || event.metaKey) {
      if (chooseBy(chosen, key, shiftKey)) event.preventDefault();
      return;
    }
    // Come to by some other way than a press or the Tab key, it may not be chosen yet.
    if (!isAmong(editor.chosen, chosen)) editor.choose(chosen);
    const { project } = editor;
    const ids = idsOf(editor.chosen);
    const { item, layer } = findItem(project, chosen.id)!;
    const way = ({ ArrowLeft: 'before', ArrowRight: 'after', ArrowUp: 'up', ArrowDown: 'down' } as const)[key];
    const { id } = chosen;
    const own = chosen.kind === 'item';
    if (way && !shiftKey) {
      const next = beside(project, chosen, way);
      editor.choose(next ?? chosen);
      focus();
    } else if (way && own && (way === 'before' || way === 'after')) {
      const by = way === 'after' ? 1 : -1;
      const all = withTheirs(project, ids);
      edit(
        (from) => (all.length > 1 ? moveAll(from, all, by) : move(from, id, item.at + by)),
        all,
        'It cannot go farther.',
      );
    } else if (way && own) {
      const list = listed(project);
      const to = list[list.indexOf(layer) + (way === 'up' ? -1 : 1)];
      edit(
        (from) => (!to ? from : ids.length > 1 ? moveAll(from, ids, 0, to.id) : move(from, id, item.at, to.id)),
        ids,
        'There is no layer there that it can be on.',
      );
      focus();
    } else if (key === '[' && own) {
      edit((from) => trimTogether(from, id, 'start', frame), [id], 'It cannot begin here.');
    } else if (key === ']' && own) {
      edit((from) => trimTogether(from, id, 'end', frame), [id], 'It cannot end here.');
    } else if (key === 's' || key === 'S') {
      splitNow();
      focus();
    } else if (key === 'Delete' || key === 'Backspace') removeNow(shiftKey);
    else if (key === 'm' || key === 'M') around.mute(layer.id);
    else if (key === 'b' || key === 'B') goPulse(shiftKey ? -1 : 1);
    else if (key === ' ') around.playPause();
    else if (key === 'Enter') editor.choose(chosen);
    else if (own && around.tool(key, shiftKey)) focus();
    else return;
    event.preventDefault();
  });
  // A button is pressed by the space bar as it is let go of, which here has played it already.
  rows.addEventListener('keyup', (event) => {
    if (event.key === ' ' && isOn(chosenOf(event.target))) event.preventDefault();
  });
  rows.addEventListener('focusin', (event) => {
    const chosen = chosenOf(event.target);
    // Come to by the keyboard. A pointer that comes down chooses by itself.
    if (isOn(chosen) && (event.target as Element).matches(':focus-visible') && !isAmong(editor.chosen, chosen))
      editor.choose(chosen);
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
    // It has no width while the page of settings is there in its place, and is as it was after it.
    if (scroll.clientWidth === width || !scroll.clientWidth) return;
    width = scroll.clientWidth;
    show();
  }).observe(scroll);

  return {
    show,
    at(next, plays, to = next) {
      // Under a pointer it is where that is, as it plays it goes by itself, and out of sight nobody sees it go.
      const seen = next * scale >= gone() && next * scale <= gone() + wide();
      const leaps = !plays && seen && Math.abs(next - exact) * scale > LEAPS && !ruler.matches(':active');
      line.classList.toggle('leaps', leaps);
      rows.classList.toggle('plays', plays);
      exact = plays ? to : next;
      if (next === frame && !plays) return showLine();
      frame = next;
      const at = frame * scale - gone();
      if (plays && at >= 0 && at <= wide()) {
        // It turns to what comes next a little before the line is there, and only once for each time.
        const now = performance.now();
        if (at > wide() - 24 && now - turned > TURNS) {
          turned = now;
          scroll.scrollTo({ left: frame * scale - 24, behavior: gently() });
        }
      } else if (at < 0 || at > wide()) scroll.scrollLeft = frame * scale - (plays ? 24 : wide() / 2);
      showLine();
    },
    under,
    near,
    zoom: (by) => zoomTo(scale * by),
    fit,
    focus,
    split: splitNow,
    remove: removeNow,
    get beats() {
      return steady;
    },
    set beats(is) {
      steady = is;
      draw();
    },
    get snaps() {
      return snaps;
    },
    set snaps(is) {
      snaps = is;
    },
    get several() {
      return several;
    },
    set several(is) {
      several = is;
    },
  };
}
