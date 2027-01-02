/**
 * Several clips in one picture: side by side, one over the other, or a small one in a corner. Each lies in a part of the frame
 * as if that were all of it, and is cut off there, so that a zoom, a movement and a place go on as they are within it. Which
 * layout is on is not kept: it is told from where the parts are, so that one that was changed by hand is still what it is.
 */
import { addLayer, findItem, fitFor, idOf, moveLayer, put, remove, trimEnd, trimStart, without } from './edits';
import { panesWith } from './mounts';
import {
  endOf,
  FRAMES,
  MOST_EFFECTS,
  overlapAt,
  USUAL_PLACE,
  type Effect,
  type FrameId,
  type Item,
  type Layer,
  type Pane,
  type Panes,
  type Place,
  type Project,
} from './project';

/** The smallest that one can be, in parts of the frame. */
export const LEAST_PANE = 0.05;
/** One that would be longer than this many times its width, or the reverse, shows next to nothing of most clips. */
const LONGEST_PANE = 2.2;
/** As near as two sides are that meet. They say the same number, but for how a sum is rounded. */
const SAME = 1e-6;

/** What can lie in one. A card is made for all of the frame. */
export const canLayOut = ({ what }: Pick<Item, 'what'>): boolean => ['video', 'image', 'empty'].includes(what.kind);

/** A box as it can be kept, or nothing where it is none. */
export function paneOf({ x, y, wide, high }: Pane): Pane | undefined {
  if (![x, y, wide, high].every(Number.isFinite)) return undefined;
  const fits = (at: number, long: number) => at >= 0 && long >= LEAST_PANE - SAME && at + long <= 1 + SAME;
  return fits(x, wide) && fits(y, high) ? { x: x + 0, y: y + 0, wide, high } : undefined;
}

const box = (x: number, y: number, wide: number, high: number): Pane => ({ x, y, wide, high });
const [BESIDE, OVER] = [
  [box(0, 0, 0.5, 1), box(0.5, 0, 0.5, 1)],
  [box(0, 0, 1, 0.5), box(0, 0.5, 1, 0.5)],
];
const LEFT_LARGE = [box(0, 0, 0.6, 1), box(0.6, 0, 0.4, 0.5), box(0.6, 0.5, 0.4, 0.5)];
const ROWS = [box(0, 0, 1, 1 / 3), box(0, 1 / 3, 1, 1 / 3), box(0, 2 / 3, 1, 1 / 3)];
const QUARTERS = [box(0, 0, 0.5, 0.5), box(0.5, 0, 0.5, 0.5), box(0, 0.5, 0.5, 0.5), box(0.5, 0.5, 0.5, 0.5)];
const all = (boxes: readonly Pane[]) => ({ wide: boxes, tall: boxes, square: boxes, portrait: boxes });
/** The small one is clear of where captions usually are, and of what apps lay over a tall video. */
const corner = (x: number, y: number, wide: number, high: number) => [box(0, 0, 1, 1), box(x, y, wide, high)];

interface Layout {
  readonly name: string;
  /** Where each clip goes, the first of them being the one that was there. */
  readonly places: { readonly [shape in FrameId]: readonly Pane[] };
}
/** An id is kept once given out. In each the parts meet and fill the frame. */
export const LAYOUTS = {
  beside: { name: 'Side by side', places: all(BESIDE) },
  over: { name: 'One over the other', places: all(OVER) },
  corner: {
    name: 'Small in the corner',
    places: {
      wide: corner(0.72, 0.055, 0.25, 0.25),
      tall: corner(0.555, 0.15, 0.385, 0.215),
      square: corner(0.67, 0.04, 0.29, 0.29),
      portrait: corner(0.62, 0.035, 0.34, 0.272),
    },
  },
  three: {
    name: 'Three',
    places: {
      wide: LEFT_LARGE,
      square: LEFT_LARGE,
      portrait: [box(0, 0, 1, 0.6), box(0, 0.6, 0.5, 0.4), box(0.5, 0.6, 0.5, 0.4)],
      tall: ROWS,
    },
  },
  four: { name: 'Four', places: all(QUARTERS) },
} as const satisfies Record<string, Layout>;
/** In `reveal` the second lies over all of the first, and an effect shows it little by little. */
export type LayoutId = keyof typeof LAYOUTS | 'reveal';
export const LAYOUT_NAMES: Readonly<Record<LayoutId, string>> = {
  ...(Object.fromEntries(Object.entries(LAYOUTS).map(([id, { name }]) => [id, name])) as Record<keyof typeof LAYOUTS, string>), // prettier-ignore
  reveal: 'Before and after',
};
export const isLayout = (id: string): id is LayoutId => Object.hasOwn(LAYOUT_NAMES, id);
const manyIn = (id: LayoutId | 'none') => (id === 'none' ? 1 : id === 'reveal' ? 2 : LAYOUTS[id].places.wide.length);

/** The effect of a clip that is shown up to an edge, by its id. */
export const REVEAL = 'Reveal';
/** One that is there from nothing of it to all of it, as long as the item is, whatever that comes to last. */
const revealing = (lasts: number): Effect => ({
  id: REVEAL,
  settings: { edge: [{ at: 0, value: 0, ease: 'straight' }, { at: lasts, value: 1, ease: 'straight', ends: true }] },
  strength: 1,
}); // prettier-ignore
const isRevealed = ({ effects }: Item) => effects.some(({ id }) => id === REVEAL);

/** Where one goes in a shape, where the layout was chosen in another. Two are beside or over each other, whichever suits it. */
function placesIn(id: keyof typeof LAYOUTS, shape: FrameId, chosenIn: FrameId): readonly Pane[] {
  const its = LAYOUTS[id].places[shape];
  if (shape === chosenIn || (id !== 'beside' && id !== 'over')) return its;
  const { width, height } = FRAMES[shape];
  const long = its.some(({ wide, high }) => Math.max((wide * width) / (high * height), (high * height) / (wide * width)) > LONGEST_PANE); // prettier-ignore
  return long ? LAYOUTS[id === 'beside' ? 'over' : 'beside'].places[shape] : its;
}
const panesFor = (id: keyof typeof LAYOUTS, i: number, chosenIn: FrameId): Panes =>
  Object.fromEntries(Object.keys(FRAMES).map((shape) => [shape, placesIn(id, shape as FrameId, chosenIn)[i]!])) as unknown as Panes; // prettier-ignore

const near = (a: number, b: number) => Math.abs(a - b) < SAME;
export const sidesOf = ({ x, y, wide, high }: Pane) => ({ left: x, right: x + wide, top: y, bottom: y + high });
export type Side = keyof ReturnType<typeof sidesOf>;
/** Whether it is over others with something of them all round it, when it has a thin white edge to be told from them by. */
export const hasRim = (pane: Pane): boolean => {
  const { left, right, top, bottom } = sidesOf(pane);
  return left > SAME && top > SAME && right < 1 - SAME && bottom < 1 - SAME;
};
/** Whether these leave nothing of the frame bare, whichever of them are over others. */
export function coverAll(panes: readonly Pane[]): boolean {
  const sides = panes.map(sidesOf);
  const cuts = (ends: readonly number[]) => [...new Set([0, 1, ...ends])].sort((a, b) => a - b);
  const [across, down] = [cuts(sides.flatMap(({ left, right }) => [left, right])), cuts(sides.flatMap(({ top, bottom }) => [top, bottom]))]; // prettier-ignore
  const middles = (all: readonly number[]) => all.slice(1).flatMap((to, i) => (to - all[i]! > SAME ? [(to + all[i]!) / 2] : [])); // prettier-ignore
  return middles(across).every((x) => middles(down).every((y) => sides.some(({ left, right, top, bottom }) => left < x && x < right && top < y && y < bottom))); // prettier-ignore
}

const shared = (a: Item, b: Item) => Math.min(endOf(a), endOf(b)) - Math.max(a.at, b.at);
const pictured = ({ layers }: Project) => layers.filter(({ kind }) => kind === 'picture');
/** What lies in the picture together with an item by a layout, that among it, from the back to the front: one of each layer. */
export function membersOf(project: Project, id: string): readonly Item[] {
  const found = findItem(project, id);
  if (!found || !canLayOut(found.item)) return [];
  const { item, layer } = found;
  const layers = pictured(project);
  const own = layers.indexOf(layer);
  /** That of a layer which is there with it for the longest. */
  const beside = (one: Layer, is: (other: Item) => boolean) =>
    one.items.filter((other) => canLayOut(other) && is(other) && shared(item, other) > 0).toSorted((a, b) => shared(item, b) - shared(item, a))[0]; // prettier-ignore
  if (item.panes)
    return layers.flatMap((one) => (one === layer ? [item] : (beside(one, ({ panes }) => !!panes) ?? [])));
  const others = (from: readonly Layer[], is: (other: Item) => boolean) => from.flatMap((one) => beside(one, (other) => !other.panes && is(other)) ?? []); // prettier-ignore
  if (isRevealed(item)) return [...others(layers.slice(0, own), () => true).slice(-1), item];
  return [item, ...others(layers.slice(own + 1), isRevealed).slice(0, 1)];
}
/**
 * These, and what is in a layout with one of them for no longer than it is: that goes along as one of them is moved, or a
 * part of the picture would be left bare. One that is there for longer, such as one behind several clips, stays.
 */
export function withTheirs(project: Project, ids: readonly string[]): readonly string[] {
  const theirs = ids.flatMap((id) => {
    const item = findItem(project, id)?.item;
    return membersOf(project, id).filter((one) => one.at >= item!.at && endOf(one) <= endOf(item!));
  });
  return [...new Set([...ids, ...theirs.map((one) => one.id)])];
}
/** Has an item begin or end at another frame, with all of its layout that began or ended there as it did, as far as they can. */
export function trimTogether(project: Project, id: string, edge: 'start' | 'end', to: number): Project {
  const [trim, side] = edge === 'start' ? [trimStart, (one: Item) => one.at] : [trimEnd, endOf];
  const next = trim(project, id, to);
  const was = findItem(project, id)?.item;
  const now = findItem(next, id)?.item;
  if (!was || !now || next === project) return project;
  const same = membersOf(project, id).filter((one) => one.id !== id && side(one) === side(was));
  return same.reduce((all, one) => trim(all, one.id, side(now)), next);
}
/** Which layout an item is in, in the shape on show, or `own` where it is in one that was changed to be no other. */
export function layoutOf(project: Project, id: string): LayoutId | 'none' | 'own' {
  const members = membersOf(project, id);
  const { frame } = project;
  // One by itself in a frame is in a part of the picture for that alone.
  if (members.length === 1 && members[0]!.mount) return 'none';
  if (!members.some(({ panes }) => panes)) return members.length > 1 ? 'reveal' : 'none';
  const same = (a: Pane, b: Pane) => near(a.x, b.x) && near(a.y, b.y) && near(a.wide, b.wide) && near(a.high, b.high);
  const is = (places: readonly Pane[]) => places.length === members.length && members.every(({ panes }, i) => same(panes![frame], places[i]!)); // prettier-ignore
  return (Object.keys(LAYOUTS) as (keyof typeof LAYOUTS)[]).find((one) => is(LAYOUTS[one].places[frame])) ?? 'own';
}

/** One that was made small or put aside by hand would be so within its part too, which is what that was done for. */
const isSmall = ({ size }: Place) =>
  (typeof size === 'number' ? size : Math.min(...size.map(({ value }) => value))) < 1;
const centred = (item: Item): Item =>
  [item.place, ...Object.values(item.shapes ?? {}).map(({ place }) => place)].some(isSmall)
    ? { ...without(item, 'shapes'), place: USUAL_PLACE }
    : item;
/** With what is round it, which it has in the middle of the picture where it is in no layout, and which goes by the form of its file. */
export function inFrame(project: Project, item: Item): Item {
  if (!item.mount) return item;
  const { what, mount, panes } = item;
  const file = 'media' in what ? project.media.find(({ id }) => id === what.media) : undefined;
  const its = panesWith(mount.kind, file ?? { width: 0, height: 0 }, panes);
  return { ...(panes ? item : centred(without(item, 'shapes'))), fit: 'cover', panes: its };
}
/**
 * An item in its part of the frame, which it covers, or in all of it, where it lies as one does that is new. Two that are
 * seen one after the other in one place both cover it, or the edges of one would go on round where the other is not.
 */
export function inPane(project: Project, item: Item, panes: Panes | 'all' | undefined, was: boolean): Item {
  const effects = item.effects.filter(({ id }) => id !== REVEAL);
  const bare = { ...without(item, 'panes'), effects };
  if (panes === 'all') return bare.fit === 'fill' ? { ...bare, fit: 'cover' } : bare;
  if (panes) return { ...(item.panes ? bare : centred(bare)), fit: 'cover', panes };
  if (item.mount) return inFrame(project, bare);
  if (!was) return bare;
  const fit = bare.fit === 'cover' ? fitFor(project, item.what.kind === 'empty' ? { kind: 'video', media: '', from: 0, speed: 100 } : item.what) : {}; // prettier-ignore
  return { ...(bare.fit === 'cover' ? without(bare, 'fit') : bare), ...fit };
}

/** All that is on the layers, each thing in one order: one that was changed since and is the same again says it in another. */
const said = ({ layers }: Project): string =>
  JSON.stringify(layers, (_, its: unknown) => (its && typeof its === 'object' && !Array.isArray(its) ? Object.fromEntries(Object.entries(its).sort(([a], [b]) => (a < b ? -1 : 1))) : its)); // prettier-ignore

type Laying = { readonly project: Project } | { readonly why: string };
/** From where and up to where the others are there: half way through what it comes by and goes by, as it is half there then. */
function timesOf(project: Project, id: string): readonly [number, number] {
  const { item, items, i } = findItem(project, id)!;
  const half = (k: number) => Math.floor(overlapAt(items, k) / 2);
  const [from, to] = [item.at + half(i), endOf(item) - half(i + 1)];
  return to > from ? [from, to] : [item.at, endOf(item)];
}
/** With an empty place in front of an item of the layout, on the nearest layer that has room for all of it. It is `idOf` what comes of it. */
function withPlace(
  project: Project,
  behind: string,
  [from, to]: readonly [number, number],
  like: Item,
): Project | undefined {
  const layers = pictured(project);
  const own = layers.findIndex(({ items }) => items.some(({ id }) => id === behind));
  const isFree = ({ items }: Layer) => !items.some((one) => one.at < to && endOf(one) > from);
  // Not past something that lies over it, such as a name strip, unless there is no other way.
  const before = layers.slice(own + 1);
  const taken = before.findIndex((one) => !isFree(one));
  let next = project;
  let layer = (taken < 0 ? before : before.slice(0, taken)).find(isFree)?.id;
  if (!layer) {
    const more = addLayer(project, 'picture');
    if (more === project) layer = before.find(isFree)?.id;
    else {
      layer = idOf(more);
      next = moveLayer(more, layer, project.layers.indexOf(layers[own]!) + 1);
    }
  }
  if (!layer) return undefined;
  const made = next.made + 1;
  const { fit, place, shot } = like;
  const item: Item = {
    ...{ id: `n${made}`, at: from, lasts: to - from, what: { kind: 'empty', of: 'video' } },
    ...{ place, opacity: 1, volume: 0, effects: [], ...(fit ? { fit } : {}), ...(shot ? { shot } : {}) },
  };
  const { items } = next.layers.find(({ id }) => id === layer)!;
  const done = put({ ...next, made }, { [layer]: [...items, item].sort((a, b) => a.at - b.at) });
  return findItem(done, item.id) ? done : undefined;
}
function laying(project: Project, id: string, layout: LayoutId | 'none'): Laying {
  const members = membersOf(project, id);
  if (!members.length) return { why: 'Only a clip or a picture can be in a layout.' };
  const many = manyIn(layout);
  if (layout === 'reveal' && members.some(({ mount }) => mount)) return { why: 'One with a frame round it cannot be before and after. Take the frame off first.' }; // prettier-ignore
  // Places that are still empty go, the last of them first, and no file ever does.
  const spare = members.filter(({ what }) => what.kind === 'empty').sort((a, b) => Number(a.id === id) - Number(b.id === id) || members.indexOf(b) - members.indexOf(a)).slice(0, Math.max(0, members.length - many)); // prettier-ignore
  const stay = members.filter((one) => !spare.includes(one));
  if (stay.length > many)
    return { why: `There are ${stay.length} clips in this layout. Delete ${stay.length - many === 1 ? 'one' : stay.length - many} of them first.` }; // prettier-ignore
  let next = remove(project, spare.map(({ id }) => id)); // prettier-ignore
  const ids = stay.map((one) => one.id);
  const times = timesOf(project, ids[0]!);
  const was = layoutOf(project, id) !== 'none';
  const first = inPane(project, stay[0]!, undefined, was);
  const like = typeof first.place.size === 'number' && typeof first.place.x === 'number' && typeof first.place.y === 'number' ? first : { ...first, place: USUAL_PLACE }; // prettier-ignore
  while (ids.length < many) {
    const more = withPlace(next, ids.at(-1)!, times, like);
    if (!more) return { why: 'All four picture layers are in use here. Move what is on one of them, or delete it.' };
    next = more;
    ids.push(idOf(more));
  }
  const changed: Record<string, readonly Item[]> = {};
  for (const [i, one] of ids.entries()) {
    const { item, items, layer } = findItem(next, one)!;
    let its = inPane(project, item, layout === 'none' ? undefined : layout === 'reveal' ? 'all' : panesFor(layout, i, project.frame), was); // prettier-ignore
    if (layout === 'reveal' && i) {
      const had = item.effects.find(({ id }) => id === REVEAL);
      if (its.effects.length >= MOST_EFFECTS) return { why: `It has ${MOST_EFFECTS} effects, which is the most there can be.` }; // prettier-ignore
      its = { ...its, effects: [...its.effects, had ?? revealing(its.lasts)] };
    }
    changed[layer.id] = items.map((other) => (other === item ? its : other));
  }
  const done = put(next, changed);
  return { project: said(done) === said(project) ? project : done };
}
/**
 * Has a clip be in a layout with others, or in none: the clip is the first of it, what is in one with it already goes along,
 * and for the rest there are empty places that last as long as it does.
 */
export function layOut(project: Project, id: string, layout: LayoutId | 'none'): Project {
  const its = laying(project, id, layout);
  return 'why' in its ? project : its.project;
}
/** Why that cannot be, or nothing where it can. */
export function whyNot(project: Project, id: string, layout: LayoutId | 'none'): string | undefined {
  const its = laying(project, id, layout);
  return 'why' in its ? its.why : undefined;
}

// What is done to one by hand, in the shape on show alone.

const LINES = { left: ['left', 'right'], right: ['left', 'right'], top: ['top', 'bottom'], bottom: ['top', 'bottom'] } as const; // prettier-ignore
const isInner = (at: number) => at > SAME && at < 1 - SAME;
/** The sides of others in the layout that are where this one of an item is, and go along with it. None goes along at the edge of the frame. */
function withSide(project: Project, id: string, side: Side): readonly (readonly [Item, Side])[] {
  const members = membersOf(project, id);
  const mine = members.find((one) => one.id === id);
  if (!mine?.panes) return [];
  const at = sidesOf(mine.panes[project.frame])[side];
  const others = isInner(at) ? members.filter((one) => one !== mine && one.panes) : [];
  return [[mine, side], ...others.flatMap((one) => LINES[side].filter((its) => near(sidesOf(one.panes![project.frame])[its], at)).map((its) => [one, its] as const))]; // prettier-ignore
}
/** Whether the part an item lies in can be moved as it is, as it meets no other. */
export function isLoose(project: Project, id: string): boolean {
  const pane = findItem(project, id)?.item.panes?.[project.frame];
  if (!pane || (near(pane.wide, 1) && near(pane.high, 1))) return false;
  return (['left', 'right', 'top', 'bottom'] as const).every((side) => withSide(project, id, side).length < 2);
}
function withPanes(project: Project, to: ReadonlyMap<string, Pane>): Project {
  const { frame } = project;
  const layers = project.layers.map((layer) => {
    if (!layer.items.some(({ id }) => to.has(id))) return layer;
    return { ...layer, items: layer.items.map((one) => (to.has(one.id) ? { ...one, panes: { ...one.panes!, [frame]: to.get(one.id)! } } : one)) }; // prettier-ignore
  });
  return JSON.stringify(layers) === JSON.stringify(project.layers) ? project : { ...project, layers };
}
/** Has one side of a part be elsewhere, in parts of the frame, as near to there as leaves something of each that it is a side of. */
export function setSide(project: Project, id: string, side: Side, to: number): Project {
  const all = withSide(project, id, side);
  if (!all.length || !Number.isFinite(to)) return project;
  const { frame } = project;
  let [least, most] = [0, 1];
  for (const [{ panes }, its] of all) {
    const { left, right, top, bottom } = sidesOf(panes![frame]);
    if (its === 'left' || its === 'top') most = Math.min(most, (its === 'left' ? right : bottom) - LEAST_PANE);
    else least = Math.max(least, (its === 'right' ? left : top) + LEAST_PANE);
  }
  if (least > most) return project;
  const at = Math.max(least, Math.min(most, to)) + 0;
  const next = new Map<string, Pane>();
  for (const [{ id, panes }, its] of all) {
    const pane = next.get(id) ?? panes![frame];
    const { right, bottom } = sidesOf(pane);
    const now = { left: { x: at, wide: right - at }, right: { wide: at - pane.x }, top: { y: at, high: bottom - at }, bottom: { high: at - pane.y } }[its]; // prettier-ignore
    next.set(id, { ...pane, ...now });
  }
  return withPanes(project, next);
}
/** Has the part that an item lies in begin elsewhere, as large as it is, and all of it in the frame. */
export function movePane(project: Project, id: string, x: number, y: number): Project {
  const pane = findItem(project, id)?.item.panes?.[project.frame];
  if (!pane || !Number.isFinite(x) || !Number.isFinite(y)) return project;
  const held = (at: number, long: number) => Math.max(0, Math.min(1 - long, at)) + 0;
  return withPanes(project, new Map([[id, { ...pane, x: held(x, pane.wide), y: held(y, pane.high) }]]));
}
