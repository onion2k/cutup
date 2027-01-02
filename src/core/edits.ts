/**
 * Every change to a project, each a function from one to a new one. What cannot be done gives back the very project it was
 * given, so that whoever asked can tell, and nothing is ever half done. A place asked for that is not to be had is brought
 * to the nearest that is, as someone dragging expects.
 *
 * Items keep to the rule of `fits`. Where two of a layer overlap one becomes the other, so moving one a little over its
 * neighbour's edge is how a transition is made, and moving it far over puts it between.
 */
import { canLeave, comes, comingAfter, cutIn, isThroughout, USUAL_COMING } from './appearing';
import { CARDS, cardOf, closingAt, CLOSING, isTitleOf, LATER, startOf, unpictured, type Title } from './cards';
import { fadesWithin } from './fades';
import { enoughFor } from './going';
import { carried } from './moments';
import { withThese } from './recordings';
import { FONTS, isColour, isName, packOf, usualIn, wordsFrom, type Colour, type Font, type Pack } from './pack';
import {
  cutShort,
  endOf,
  fits,
  FRAMES,
  footageOf,
  lengthOf,
  LIMITS,
  LONGEST,
  LONGEST_LAYER_NAME,
  LONGEST_TRANSITION,
  MOST_EFFECTS,
  MOST_ITEMS,
  MOST_LAYERS,
  MOST_MEDIA,
  MOST_POINTS,
  overlapAt,
  PARTS,
  SPEEDS,
  suits,
  USUAL_PLACE,
  type Appearing,
  type Effect,
  type FrameId,
  isFit,
  type Fit,
  type Item,
  type Layer,
  type Limited,
  type Look,
  type Media,
  type Place,
  type Project,
  type What,
  type Span,
} from './project';
import { fitted, shifted, stretched, through, type Varying } from './varying';

/** How long an image or a title is there, and one shot takes to become the next, before anyone says. */
export const STILL = 120;
const JOIN = 30;
/** The same, or what a pack says of it, for a card and what is beside it or for two shots. Neither says there is room. */
export const joinOf = ({ pack }: Project, a: What, b: What, usual = JOIN): number =>
  pack?.joins?.[a.kind === 'title' || b.kind === 'title' ? 'cards' : 'shots'] ?? usual;

/** With 0 added there is no nought below nought, which is not kept as one when it is saved. */
const within = (value: number, least: number, most: number) => Math.max(least, Math.min(most, value)) + 0;
const whole = (value: number, least: number, most: number) =>
  within(Number.isFinite(value) ? Math.round(value) : least, least, most);

interface Found {
  readonly layer: Layer;
  readonly items: readonly Item[];
  readonly i: number;
  readonly item: Item;
}
export function findItem({ layers }: Project, id: string): Found | undefined {
  for (const layer of layers) {
    const i = layer.items.findIndex((one) => one.id === id);
    if (i >= 0) return { layer, items: layer.items, i, item: layer.items[i]! };
  }
  return undefined;
}

/** The items of some layers put in place of what they were, or nothing changed where they would break a rule. */
export function put(project: Project, changed: Readonly<Record<string, readonly Item[]>>): Project {
  const layers = project.layers.map((layer) => {
    const items = changed[layer.id];
    if (!items) return layer;
    return {
      ...layer,
      items: items.map((item, i): Item => {
        const { transition, ...rest } = item;
        if (!overlapAt(items, i)) return transition ? rest : item;
        return transition ? item : { ...item, transition: usualIn(project) };
      }),
    };
  });
  const next = { ...project, layers };
  const sound = layers.every(
    ({ id, items }) => !changed[id] || (fits(items) && items.length <= MOST_ITEMS && (items[0]?.at ?? 0) >= 0),
  );
  return sound && lengthOf(next) <= LONGEST ? next : project;
}

const later = (items: readonly Item[], by: number) => (by ? items.map((one) => ({ ...one, at: one.at + by })) : items);
/** An item that begins so many frames further into itself, with all that varies in it left where it was. */
function begunLater(item: Item, by: number): Item {
  if (!by) return item;
  const { what, place } = item;
  const go = (varying: Varying) => shifted(varying, by);
  return {
    ...item,
    at: item.at + by,
    lasts: item.lasts - by,
    what: 'speed' in what ? { ...what, from: what.from + by * what.speed } : what,
    ...varied(item, place, go),
  };
}
/** An item that lasts for so many frames, with what goes all through it going on to do so. */
export const lasting = (item: Item, lasts: number): Item =>
  lasts === item.lasts
    ? item
    : { ...item, lasts, ...varied(item, item.place, (varying) => fitted(varying, item.lasts, lasts)) };
/** An item gone through in `by` of the time, which comes to so many frames. What goes all through it goes on doing so. */
export const paced = (item: Item, by: number, lasts: number): Item => ({
  ...item,
  lasts,
  ...varied(item, item.place, (one) =>
    through(one, item.lasts) ? fitted(one, item.lasts, lasts) : stretched(one, by, item.lasts, lasts),
  ),
});
/** What a card says in each of two that it is cut into, so that its words go on in the second and do not come twice. */
function wentOn(
  what: What,
  by: number,
  [over, under]: readonly [number, number],
  lasts: number,
): readonly [What, What] {
  if (what.kind !== 'title') return [what, what];
  const { appears, leaves } = what;
  const [first, second] = appears ? cutIn(appears, by, over, lasts) : [];
  // What is after the cut is still to come for the first of the two.
  return [
    said(said(what, 'appears', first), 'leaves', leaves && comingAfter(leaves, lasts - by - under)),
    said(what, 'appears', second),
  ];
}
/** An item that no longer says these things of itself. */
export function without(
  item: Item,
  ...keys: readonly (
    | 'fades'
    | 'transition'
    | 'fit'
    | 'shapes'
    | 'ungraded'
    | 'cue'
    | 'zooms'
    | 'marks'
    | 'panes'
    | 'mount'
    | 'recordings'
  )[]
): Item {
  const next: { -readonly [key in keyof Item]: Item[key] } = { ...item };
  for (const key of keys) delete next[key];
  return next;
}
/** The part of an item from one of its frames up to another, which looks and sounds as it did in the whole. */
export function pieceOf(item: Item, from: number, to: number): Item {
  // What is heard as it comes is not heard again in the middle of it.
  const its = without(begunLater(item, from), 'fades', ...(from > 0 ? ['cue' as const] : []));
  return { ...its, lasts: to - from, ...fadesWithin(item, from, to) };
}
const moved = ({ x, y, size, turn }: Place, go: (varying: Varying) => Varying): Place => ({
  ...{ x: go(x), y: go(y), size: go(size), turn: go(turn) },
});
const varied = (item: Item, place: Place, go: (varying: Varying) => Varying) => ({
  place: moved(place, go),
  opacity: go(item.opacity),
  volume: go(item.volume),
  effects: item.effects.map((effect) => ({
    ...effect,
    settings: Object.fromEntries(Object.entries(effect.settings).map(([key, one]) => [key, go(one)])),
    strength: go(effect.strength),
  })),
  ...(item.shapes ? { shapes: eachShape(item.shapes, (place) => moved(place, go)) } : {}),
  ...drawnOn(item, go),
  ...(item.recordings ? { recordings: item.recordings.map((one) => ({ ...one, ...drawnOn(one, go) })) } : {}),
});
const drawnOn = ({ zooms, marks }: Pick<Item, 'zooms' | 'marks'>, go: (varying: Varying) => Varying) => ({
  ...(zooms ? { zooms: carried(zooms, go) } : {}),
  ...(marks ? { marks: carried(marks, go, 'together') } : {}),
});
/** What it says of each shape, with it somewhere else in all of them. */
export const eachShape = (
  shapes: NonNullable<Item['shapes']>,
  to: (place: Place) => Place,
): NonNullable<Item['shapes']> =>
  // prettier-ignore
  Object.fromEntries(Object.entries(shapes).map(([frame, own]) => [frame, { ...own, place: to(own.place) }]));

/**
 * A layer with a run of items put among the others, as they are to each other. With `drop` they come as near as can be to
 * where they are wanted: before or after each of the others by where their middles are. Over a neighbour by no more than half
 * of the shorter of them the run overlaps it, and farther over it is laid beside it, or one dropped on another would be spent
 * whole in becoming it. Without, it goes in at its start, and what became the next then has the run become it. Those after it
 * make way only as far as they must, and stay together as they were.
 */
export function among(others: readonly Item[], run: readonly Item[], drop: boolean): readonly Item[] {
  const middle = (one: Item) => 2 * one.at + one.lasts;
  const half = ({ lasts }: Item) => Math.min(LONGEST_TRANSITION, Math.floor(lasts / 2));
  const [first, end] = [run[0]!, endOf(run.at(-1)!)];
  const i = others.filter((one) => middle(one) <= first.at + (drop ? end : first.at)).length;
  const [before, after] = [others.slice(0, i), others.slice(i)];
  const last = before.at(-1);
  let by = 0;
  if (last) {
    const room = drop ? Math.min(half(last), half(first), last.lasts - overlapAt(before, i - 1), first.lasts - overlapAt(run, 1)) : 0; // prettier-ignore
    const over = endOf(last) - first.at;
    if (over > room) by = over;
  }
  const all = [...before, ...later(run, by)];
  after.forEach((one, k) => {
    const [was, i] = [all.at(-1)!, all.length - 1];
    let beside = overlapAt(after, k);
    if (!k) {
      const left = Math.min(was.lasts - overlapAt(all, i), one.lasts - overlapAt(after, 1));
      const room = Math.min(half(was), half(one), left);
      // By where it was wanted, and not where it had to go.
      const over = Math.max(0, end - one.at);
      beside = drop ? (over > room ? 0 : over) : Math.min(overlapAt([...before.slice(-1), one], 1), left);
    }
    all.push({ ...one, at: Math.max(one.at, endOf(was) - beside) });
  });
  return all;
}
const withItem = (others: readonly Item[], item: Item) => among(others, [{ ...item, at: Math.max(0, item.at) }], true);

// The project.

export const setFrame = (project: Project, frame: FrameId): Project =>
  frame === project.frame || !Object.hasOwn(FRAMES, frame) ? project : { ...project, frame };

/** Its id is the project's to give, and is `idOf` the project that comes of it. */
export function addMedia(project: Project, media: Omit<Media, 'id'>): Project {
  if (project.media.length >= MOST_MEDIA || media.lasts < (media.kind === 'image' || media.kind === 'font' ? 0 : PARTS))
    return project;
  const made = project.made + 1;
  return { ...project, made, media: [...project.media, { ...media, id: `n${made}` }] };
}
/** The same by an id that was given out before, as a file is asked for by it in many places before the project has it. */
export function addMediaAs(project: Project, media: Omit<Media, 'id'>, id: string): Project {
  if (project.media.some((one) => one.id === id)) return project;
  const next = addMedia({ ...project, made: Number(id.slice(1)) - 1 }, media);
  return next.media.some((one) => one.id === id) ? { ...next, made: Math.max(project.made, next.made) } : project;
}
/** The id that was given last. */
export const idOf = ({ made }: Project): string => `n${made}`;

function withoutFile(pack: Pack, id: string): Pack {
  const left = <T>(all: Readonly<Record<string, T>>, is: (one: T) => boolean) => Object.fromEntries(Object.entries(all).filter(([, one]) => is(one))); // prettier-ignore
  const { from, cards } = pack;
  return {
    ...pack,
    fonts: left(pack.fonts, (font) => font !== id),
    ...(from ? { from: { ...from, files: left(from.files, (file) => file !== id) } } : {}),
    ...(cards ? { cards: Object.fromEntries(Object.entries(cards).map(([style, { picture, ...rest }]) => [style, { ...rest, ...(picture && picture !== id ? { picture } : {}) }])) } : {}), // prettier-ignore
  };
}
/** Takes a file away, and all that shows it. A card goes on without its picture, or its font. */
export function removeMedia(project: Project, id: string): Project {
  if (!project.media.some((one) => one.id === id)) return project;
  const its = ({ what }: Item) => 'media' in what && what.media === id;
  const ids = project.layers.flatMap(({ items }) => items.filter(its).map((one) => one.id));
  const left = { ...project, media: project.media.filter((one) => one.id !== id) };
  const without = (one: Item): Item => {
    const item = withThese(left, one, (media) => media !== id);
    if (item.what.kind !== 'title' || item.what.picture !== id) return item;
    return { ...item, what: unpictured(item.what) };
  };
  const { pack, ...rest } = remove(project, ids);
  return {
    ...rest,
    media: left.media,
    ...(project.evened?.to === id ? { evened: {} } : {}),
    layers: rest.layers.map((layer) => ({ ...layer, items: layer.items.map(without) })),
    ...(pack ? { pack: withoutFile(pack, id) } : {}),
  };
}

// Layers.

/** A new one goes in front of the others. */
export function addLayer(project: Project, kind: Layer['kind']): Project {
  if (project.layers.filter((layer) => layer.kind === kind).length >= MOST_LAYERS[kind]) return project;
  const made = project.made + 1;
  return { ...project, made, layers: [...project.layers, { id: `n${made}`, kind, items: [] }] };
}
export function removeLayer(project: Project, id: string): Project {
  const layers = project.layers.filter((layer) => layer.id !== id);
  return layers.length === project.layers.length ? project : { ...project, layers };
}
/** What is left of something typed as the name of a layer: one line, and no longer than there is room for. */
export const layerNamed = (name: string): string =>
  cutShort(name.replace(/\s+/g, ' ').trim(), LONGEST_LAYER_NAME).trim();
/** Calls a layer by a name of its own, or with nothing in that after what is on it. */
export function setLayerName(project: Project, id: string, name: string): Project {
  const layer = project.layers.find((one) => one.id === id);
  const next = layerNamed(name);
  if (!layer || next === (layer.name ?? '')) return project;
  const { kind, items, under } = layer;
  const named = { id, kind, items, ...(under === undefined ? {} : { under }), ...(next ? { name: next } : {}) };
  return { ...project, layers: project.layers.map((one) => (one === layer ? named : one)) };
}
/** Puts a layer so many from the back. */
export function moveLayer(project: Project, id: string, to: number): Project {
  const from = project.layers.findIndex((layer) => layer.id === id);
  if (from < 0) return project;
  const place = whole(to, 0, project.layers.length - 1);
  if (place === from) return project;
  const layers = [...project.layers];
  layers.splice(place, 0, ...layers.splice(from, 1));
  return { ...project, layers };
}

// Items.

/** What part of a file to begin with, or a title. */
export type Given =
  { readonly media: string; readonly part?: Span } | Pick<Title, 'text' | 'style' | 'picture' | 'appears' | 'leaves'>;

function whatOf(project: Project, given: Given, kind: Layer['kind']): What | undefined {
  if (!('media' in given)) {
    const { text, style, picture, appears, leaves } = given;
    return { kind: 'title', text: cutShort(text), style, ...(picture ? { picture } : {}), ...(appears ? { appears } : {}), ...(leaves ? { leaves } : {}) }; // prettier-ignore
  }
  const media = project.media.find(({ id }) => id === given.media);
  if (!media) return undefined;
  if (kind === 'sound')
    return media.heard
      ? { kind: 'sound', media: media.id, from: given.part?.from ?? 0, speed: SPEEDS.usual }
      : undefined;
  if (media.kind === 'sound' || media.kind === 'font') return undefined;
  if (media.kind === 'image') return { kind: 'image', media: media.id };
  return { kind: 'video', media: media.id, from: given.part?.from ?? 0, speed: SPEEDS.usual };
}

/**
 * How something new lies in the frame. A video fills it, or each other shape would have bars beside it, but one goes in whole
 * where all the others of the project do, as a video is not to be half the one and half the other.
 */
export function fitFor({ layers }: Project, what: What): Pick<Item, 'fit'> {
  if (what.kind !== 'video') return {};
  const others = layers.flatMap(({ items }) => items.filter((one) => one.what.kind === 'video'));
  return others.length && others.every(({ fit }) => !fit) ? {} : { fit: 'fill' };
}

/**
 * Puts a file or a title on a layer: at a frame, or after all that is there, whose last then becomes it, for as long as the
 * pack says. One that is too long for what is left of the video is cut short.
 */
export function add(project: Project, layerId: string, given: Given, at?: number): Project {
  const layer = project.layers.find(({ id }) => id === layerId);
  const what = layer && whatOf(project, given, layer.kind);
  if (!layer || !what || !suits(what, layer.kind)) return project;
  const { items } = layer;
  const last = items.at(-1);
  const end = closingAt(items, isTitleOf(what, 'list') ? ['credits'] : CLOSING);
  if (at === undefined && end < items.length && !isTitleOf(what, 'credits')) return addBefore(project, layer, given, end); // prettier-ignore
  let lasts = Math.min(
    footageOf(what, project.media),
    what.kind === 'image' || what.kind === 'title' ? STILL : LONGEST,
    // Of a part no more than that, though there is more of its file to be had after.
    'speed' in what && 'media' in given && given.part ? Math.floor((given.part.to - given.part.from) / what.speed) : LONGEST, // prettier-ignore
  );
  let from = whole(at ?? 0, 0, LONGEST - 1);
  if (at === undefined && last) {
    const room = Math.min(last.lasts - overlapAt(items, items.length - 1), last.lasts / 2, lasts / 2);
    from = endOf(last) - (layer.kind === 'sound' ? 0 : Math.min(joinOf(project, last.what, what), Math.floor(room)));
  }
  lasts = Math.min(lasts, LONGEST - from);
  if (lasts < 1) return project;
  const made = project.made + 1;
  const item: Item = {
    id: `n${made}`,
    at: from,
    lasts,
    what,
    place: USUAL_PLACE,
    opacity: 1,
    volume: 1,
    effects: [],
    ...fitFor(project, what),
  };
  const next = put({ ...project, made }, { [layerId]: withItem(items, item) });
  return findItem(next, item.id) ? next : project;
}

/**
 * Puts a card where one of its kind goes: a title before all there is, credits after it, and any other at a frame, on a
 * layer in front of the rest. `layerId` is where the first two go. It is `idOf` the project that comes of it.
 */
/** Puts something before the cards that end a video, which stay last and make way as far as they must. */
function addBefore(project: Project, layer: Layer, given: Given, end: number): Project {
  const [items, rest] = [layer.items.slice(0, end), layer.items.slice(end)];
  const last = rest[0]!;
  const next = add({ ...project, layers: [{ ...layer, items }] }, layer.id, given);
  const all = next.layers[0]!.items;
  const item = all.at(-1);
  if (!item || all.length === items.length) return project;
  const room = Math.min(item.lasts - overlapAt(all, all.length - 1), item.lasts / 2, last.lasts / 2);
  const over = Math.min(
    items.length ? overlapAt(layer.items, items.length) : joinOf(project, item.what, last.what),
    Math.floor(room),
  );
  const made = { ...project, made: next.made };
  const done = put(made, { [layer.id]: [...all, ...later(rest, Math.max(0, endOf(item) - over - last.at))] });
  return done === made ? project : done;
}
export function addCard(project: Project, style: string, at: number, layerId?: string): Project {
  const layers = project.layers.filter(({ kind }) => kind === 'picture');
  const mine = layers.find(({ id }) => id === layerId) ?? layers[0];
  if (!isName(style)) return project;
  // What is labelled is a picture, and the last that came is the likeliest.
  const image = cardOf({ style }, project.pack).figure?.kind === 'labels' && project.media.findLast(({ kind }) => kind === 'image'); // prettier-ignore
  const given = { ...startOf(style, project.pack), style, ...(image ? { picture: image.id } : {}) };
  if (style === 'title' && mine) {
    // Before the first there is, however short that is, and all of them make way together.
    const { items } = mine;
    const alone = { ...project, layers: [{ ...mine, items: [] }] };
    const next = add(alone, mine.id, given, 0);
    const [item] = next.layers[0]!.items;
    if (!item) return project;
    // It is cut from, but where a pack says how long a card takes to become what is beside it.
    const room = items[0] ? Math.min(items[0].lasts - overlapAt(items, 1), items[0].lasts / 2, item.lasts / 2) : 0;
    const over = items[0] ? Math.min(joinOf(project, item.what, items[0].what, 0), Math.floor(room)) : 0;
    const by = items[0] ? Math.max(0, item.lasts - over - items[0].at) : 0;
    const made = { ...project, made: next.made };
    const all = put(made, { [mine.id]: [item, ...later(items, by)] });
    return all === made ? project : all;
  }
  if (style === 'credits' && mine) return add(project, mine.id, given, heardUntil(project, mine));
  if (style === 'list' && mine) return going(add(project, mine.id, given), project);
  const from = layers.length > 1 ? project : addLayer(project, 'picture');
  const next = add(from, from.layers.findLast(({ kind }) => kind === 'picture')!.id, given, at);
  return next === from ? project : going(next, project);
}
/** Where credits go that are to come after all that is said, also where there is nothing to see with it, or nowhere in particular. */
function heardUntil({ layers, media }: Project, { items }: Layer): number | undefined {
  const voices = new Set(media.flatMap(({ id, voice }) => (voice ? [id] : [])));
  const ends = layers.flatMap((one) => one.items.flatMap((item) => ('media' in item.what && voices.has(item.what.media) ? [endOf(item)] : []))); // prettier-ignore
  const last = Math.max(0, ...ends);
  return last > (items.length ? endOf(items.at(-1)!) : 0) ? last : undefined;
}
/** A card that was just put in, moving as one of its kind does from the start, and there for long enough to be read. */
function going(next: Project, before: Project): Project {
  if (next === before) return before;
  const its = findItem(next, idOf(next))?.item.what;
  if (its?.kind !== 'title') return next;
  const style = LATER.find((id) => id === its.style);
  // A pack can have one of its own by the name of one that is drawn, and can have said how any moves.
  const moves = its.appears ? undefined : style ? CARDS[style].moves : cardOf(its, next.pack).figure && 'build';
  const moved = moves ? setAppears(next, idOf(next), { id: moves }) : next;
  return moves || its.appears ? lengthen(moved, idOf(next)) : next;
}
/** How long a card would have to be for all of it to be read as it goes by, or nothing where that is not known. */
export function enoughOf(project: Project, id: string): number | undefined {
  const what = findItem(project, id)?.item.what;
  if (what?.kind !== 'title' || !what.appears || what.appears.whole) return undefined;
  return enoughFor(what.appears.id, what, cardOf(what, project.pack), project.frame);
}
/** Has a card be there for long enough, or as near to it as there is room for. One that is longer stays as it is. */
export function lengthen(project: Project, id: string): Project {
  const lasts = enoughOf(project, id);
  return lasts && lasts > findItem(project, id)!.item.lasts ? setLength(project, id, lasts) : project;
}

/** Moves an item to begin at a frame, on its own layer or on another. */
export function move(project: Project, id: string, at: number, layerId?: string): Project {
  const found = findItem(project, id);
  const to = layerId === undefined ? found?.layer : project.layers.find((layer) => layer.id === layerId);
  if (!found || !to || !suits(found.item.what, to.kind)) return project;
  const item = { ...found.item, at: whole(at, 0, LONGEST) };
  const left = found.items.filter((one) => one !== found.item);
  if (to !== found.layer) return put(project, { [found.layer.id]: left, [to.id]: withItem(to.items, item) });
  return item.at === found.item.at ? project : put(project, { [to.id]: withItem(left, item) });
}

/** Has an item begin at another frame, and show at each that is left what it did. */
export function trimStart(project: Project, id: string, at: number): Project {
  const found = findItem(project, id);
  if (!found) return project;
  const { items, i, item, layer } = found;
  const [before, second, next] = [items[i - 1], items[i - 2], items[i + 1]];
  const least = Math.max(
    0,
    'speed' in item.what ? item.at - Math.floor(item.what.from / item.what.speed) : 0,
    before ? Math.max(before.at, endOf(before) - LONGEST_TRANSITION) : 0,
    second ? endOf(second) : 0,
  );
  const by = whole(at, least, Math.min(endOf(item) - 1, next?.at ?? Infinity)) - item.at;
  if (!by) return project;
  const begun = refit(item, by, item.lasts - by);
  return put(project, { [layer.id]: items.map((one) => (one === item ? begun : one)) });
}
/** An item that begins so many frames later, or sooner, lasts for so many, and shows at each that is left what it did. */
export function refit(item: Item, by: number, lasts: number): Item {
  const go = (one: Varying) => (through(one, item.lasts) ? fitted(one, item.lasts, lasts) : shifted(one, by));
  return { ...begunLater(item, by), lasts, ...varied(item, item.place, go) };
}
/** How many frames there are of its file before it begins, and after it ends. One that is past its end already has no more. */
export const footageAt = (
  item: Item,
  media: readonly Media[],
): { readonly before: number; readonly after: number } => ({
  before: 'speed' in item.what ? Math.floor(item.what.from / item.what.speed) : Infinity,
  after: Math.max(0, footageOf(item.what, media) - item.lasts),
});

/** Has an item end at another frame, with all the others where they are. */
export function trimEnd(project: Project, id: string, end: number): Project {
  const found = findItem(project, id);
  if (!found) return project;
  const { items, i, item, layer } = found;
  const [before, next, second] = [items[i - 1], items[i + 1], items[i + 2]];
  const most = Math.min(
    LONGEST,
    // One that is past the end of its file already may stay so, and holds its last frame.
    Math.max(endOf(item), item.at + footageOf(item.what, project.media)),
    next ? Math.min(endOf(next), next.at + LONGEST_TRANSITION) : Infinity,
    second?.at ?? Infinity,
  );
  const lasts = whole(end, Math.max(item.at + 1, before ? endOf(before) : 0), most) - item.at;
  if (lasts === item.lasts) return project;
  return put(project, { [layer.id]: items.map((one) => (one === item ? lasting(item, lasts) : one)) });
}

/** An item of another length, and all after it on its layer as far from its end as they were. */
function resized(project: Project, { items, i, item, layer }: Found, changed: Item): Project {
  const by = changed.lasts - item.lasts;
  return put(project, { [layer.id]: [...items.slice(0, i), changed, ...later(items.slice(i + 1), by)] });
}
/** The fewest frames it can have, for what is before it and after it to go on becoming it and coming of it. */
const leastOf = ({ items, i }: Found) => Math.max(1, overlapAt(items, i) + overlapAt(items, i + 1));

/** Has an item last for so many frames, and those after it on its layer come sooner or later by as much. */
export function setLength(project: Project, id: string, lasts: number): Project {
  const found = findItem(project, id);
  if (!found) return project;
  const { item, items } = found;
  const most = Math.min(
    Math.max(item.lasts, footageOf(item.what, project.media)),
    item.lasts + LONGEST - endOf(items.at(-1)!),
  );
  const to = whole(lasts, leastOf(found), most);
  return to === item.lasts ? project : resized(project, found, lasting(item, to));
}

/** Has a video or a sound go at another speed, and show the same part of its file in more time or less. */
export function setSpeed(project: Project, id: string, speed: number): Project {
  const found = findItem(project, id);
  if (!found || !('speed' in found.item.what)) return project;
  const { item } = found;
  const to = whole(speed, SPEEDS.least, SPEEDS.most);
  const by = found.item.what.speed / to;
  if (by === 1) return project;
  const what = { ...found.item.what, speed: to };
  const lasts = Math.min(Math.max(1, Math.round(item.lasts * by)), footageOf(what, project.media));
  if (lasts < leastOf(found)) return project;
  // By how long it came to be, which can be a frame less, or it would end a frame too late.
  return resized(project, found, { ...paced(item, by, lasts), what });
}

/** Cuts an item in two at a frame, which nothing that is seen or heard tells of. Where one becomes another it cannot be. */
export function split(project: Project, id: string, at: number): Project {
  const found = findItem(project, id);
  if (!found) return project;
  const { items, i, item, layer } = found;
  if (!Number.isInteger(at) || at <= item.at || at >= endOf(item)) return project;
  const made = project.made + 1;
  const by = at - item.at;
  const [a, b] = [pieceOf(item, 0, by), pieceOf(item, by, item.lasts)];
  // A title has no place in a file, and so both have all of what it says.
  const [was, goes] = wentOn(b.what, by, [overlapAt(items, i), overlapAt(items, i + 1)], item.lasts);
  const first = a.what.kind === 'title' ? { ...a, what: was } : a;
  const second = { ...b, id: `n${made}`, what: goes };
  const all = [...items.slice(0, i), first, second, ...items.slice(i + 1)];
  if (!fits(all)) return project;
  const next = put({ ...project, made }, { [layer.id]: all });
  return next.layers === project.layers ? project : next;
}

/** Takes items away, and with `close` brings those after each on its layer to where it was. */
export function remove(project: Project, ids: readonly string[], close = false): Project {
  return ids.reduce((all, id) => {
    const found = findItem(all, id);
    if (!found) return all;
    const { items, i, item, layer } = found;
    const [before, after] = [items.slice(0, i), items.slice(i + 1)];
    const start = Math.max(item.at, i ? endOf(items[i - 1]!) : 0);
    const by = close && after[0] ? Math.min(0, start - after[0].at) : 0;
    return put(all, { [layer.id]: [...before, ...later(after, by)] });
  }, project);
}

// How one becomes the next.

/**
 * Has the one before take so many frames to become this one, or none, which is a cut. This one and those after it on its
 * layer are moved together, a gap before it is closed, and all of them stay as they were to each other.
 */
export function setJoin(project: Project, id: string, frames: number): Project {
  const found = findItem(project, id);
  const before = found?.items[found.i - 1];
  if (!found || !before) return project;
  const { items, i, item, layer } = found;
  const room = Math.min(
    LONGEST_TRANSITION,
    before.lasts - overlapAt(items, i - 1),
    item.lasts - overlapAt(items, i + 1),
  );
  const by = endOf(before) - whole(frames, 0, room) - item.at;
  return by ? put(project, { [layer.id]: [...items.slice(0, i), ...later(items.slice(i), by)] }) : project;
}
/** The settings of an effect, whose limits are known only to its shader. */
export function settingsFrom(settings: Effect['settings']): Effect['settings'] | undefined {
  const all = Object.entries(settings).map(([key, one]) => [key, held(one, [-Infinity, Infinity])] as const);
  return all.every((one): one is [string, Varying] => one[1] !== undefined) ? Object.fromEntries(all) : undefined;
}
/** Anything but a number in a setting would not be there once it is saved. */
const sound = ({ settings }: Look) => Object.values(settings).every(Number.isFinite);

export function setTransition(project: Project, id: string, transition: Look): Project {
  const found = findItem(project, id);
  if (!found?.item.transition || !sound(transition)) return project;
  return replaced(project, found, { ...found.item, transition });
}

// What an item is like.

const replaced = (project: Project, { items, item, layer }: Found, changed: Item) =>
  put(project, { [layer.id]: items.map((one) => (one === item ? changed : one)) });

/** Within its limits, its points in order and on whole frames, or nothing where it is no number at all. */
export const limited = (varying: Varying, of: Limited): Varying | undefined => held(varying, LIMITS[of]);
function held(varying: Varying, [least, most]: readonly [number, number]): Varying | undefined {
  if (typeof varying === 'number') return Number.isFinite(varying) ? within(varying, least, most) : undefined;
  if (!varying.length || varying.length > MOST_POINTS) return undefined;
  if (varying.some(({ at, value }) => !Number.isInteger(at) || !Number.isFinite(value))) return undefined;
  if (varying.some(({ at }, i) => i && at <= varying[i - 1]!.at)) return undefined;
  return varying.map((point) => ({ ...point, at: point.at + 0, value: within(point.value, least, most) }));
}

export type Change = Partial<Place> & {
  readonly opacity?: Varying;
  readonly volume?: Varying;
  readonly fit?: 'whole' | Fit;
};
/** Where it is, how it lies in the frame, how solid and how loud. What is not said stays, and what is not a number changes nothing at all. */
export function change(project: Project, id: string, changes: Change): Project {
  const found = findItem(project, id);
  if (!found) return project;
  let { place, opacity, volume } = found.item;
  for (const key of ['x', 'y', 'size', 'turn', 'opacity', 'volume'] as const) {
    const asked = changes[key];
    if (asked === undefined) continue;
    const to = limited(asked, key);
    if (to === undefined) return project;
    if (key === 'opacity') opacity = to;
    else if (key === 'volume') volume = to;
    else place = { ...place, [key]: to };
  }
  // What it says stays in the order it was in, or one with nothing changed would be told from what it was.
  const next = { ...found.item, place, opacity, volume };
  const fit = changes.fit ?? next.fit;
  return replaced(project, found, isFit(fit) ? { ...next, fit } : without(next, 'fit'));
}

/** All its effects, from the first that is put on it to the last. */
export function setEffects(project: Project, id: string, effects: readonly Effect[]): Project {
  const found = findItem(project, id);
  if (!found || found.layer.kind === 'sound' || effects.length > MOST_EFFECTS) return project;
  const all = effects.flatMap((effect) => {
    const strength = limited(effect.strength, 'strength');
    const settings = settingsFrom(effect.settings);
    return strength === undefined || !settings ? [] : [{ ...effect, settings, strength }];
  });
  return all.length === effects.length ? replaced(project, found, { ...found.item, effects: all }) : project;
}

export interface TitleChange {
  readonly text?: string;
  readonly style?: string;
  /** Those of its words that are new, by name. One that is empty is taken away. */
  readonly words?: Readonly<Record<string, string>>;
  /** The id of an image, or nothing at all for no picture. */
  readonly picture?: string;
}
/** What a title says, and how. What is not said stays. */
export function setTitle(project: Project, id: string, changes: TitleChange): Project {
  const found = findItem(project, id);
  if (found?.item.what.kind !== 'title') return project;
  const { words: before, picture: was, appears, leaves, ...what } = found.item.what;
  const { text = what.text, style = what.style, picture = was } = changes;
  const pictured = project.media.some((one) => one.id === picture && one.kind === 'image');
  if (!isName(style) || (picture && !pictured)) return project;
  const words = wordsFrom({ ...before, ...changes.words });
  return replaced(project, found, {
    ...found.item,
    what: {
      ...{ kind: 'title', text: cutShort(text), style },
      ...(Object.keys(words).length ? { words } : {}),
      ...(picture ? { picture } : {}),
      ...(appears ? { appears } : {}),
      ...(leaves ? { leaves } : {}),
    },
  });
}

/** A title whose words come on so, or leave so, or are there at once and to the end. */
function said(title: Title, key: 'appears' | 'leaves', its: Appearing | undefined): Title {
  const next: { -readonly [key in keyof Title]: Title[key] } = { ...title };
  delete next.appears;
  delete next.leaves;
  const [appears, leaves] = key === 'appears' ? [its, title.leaves] : [title.appears, its];
  // Always in this order, as what was written the same is known by that.
  return { ...next, ...(appears ? { appears } : {}), ...(leaves ? { leaves } : {}) };
}
/** An item with all of its words there at once. */
export const atRest = (item: Item): Item =>
  item.what.kind === 'title' && (item.what.appears || item.what.leaves)
    ? { ...item, what: said(said(item.what, 'appears', undefined), 'leaves', undefined) }
    : item;
const alike = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Whether a card is drawn from its text, as a chart is. Such a one builds up or stands still, and has no other way to come or leave. */
export const isDrawn = (project: Project, what: Title): boolean => !!cardOf(what, project.pack).figure;
/** How the words of a card come on: some of it, or `none` for all of them at once. A way is by the word before anyone says. */
export function setAppears(project: Project, id: string, changes: Partial<Appearing> | 'none'): Project {
  const found = findItem(project, id);
  if (found?.item.what.kind !== 'title') return project;
  const { item, items, i } = found;
  const was = item.what as Title;
  // No more than half of the time that it is there, or a short one would hardly be read.
  const usual = Math.min(USUAL_COMING.card, Math.floor((item.lasts - overlapAt(items, i)) / 2));
  const appears = changes === 'none' ? undefined : comes(was.appears, changes, usual);
  if ((changes !== 'none' && !appears) || alike(appears, was.appears)) return project;
  // There is nothing to build up on one that is only words, and one that is drawn does nothing else.
  if (appears && (appears.id === 'build') !== isDrawn(project, was)) return project;
  return replaced(project, found, { ...item, what: said(was, 'appears', appears) });
}
/** How they leave, in the same words. They come as those do that come on, one at a time or all at once, until it is said. */
export function setLeaves(project: Project, id: string, changes: Partial<Appearing> | 'none'): Project {
  const found = findItem(project, id);
  if (found?.item.what.kind !== 'title') return project;
  const { item, items, i } = found;
  const was = item.what as Title;
  const room = item.lasts - overlapAt(items, i) - overlapAt(items, i + 1);
  const by = was.appears ? { by: was.appears.by } : {};
  const usual = Math.min(USUAL_COMING.leaves, Math.floor(room / 3));
  const leaves = changes === 'none' ? undefined : comes(was.leaves, { ...(was.leaves ? {} : by), ...changes }, usual);
  if (leaves && isDrawn(project, was)) return project;
  if ((changes !== 'none' && !(leaves && canLeave(leaves.id))) || alike(leaves, was.leaves)) return project;
  return replaced(project, found, { ...item, what: said(was, 'leaves', leaves) });
}
/** Has the words of every card come on, and leave, as those of this one do. */
export function appearAlike(project: Project, id: string): Project {
  const what = findItem(project, id)?.item.what;
  if (what?.kind !== 'title' || isDrawn(project, what) || what.appears?.id === 'build') return project;
  const its = (['appears', 'leaves'] as const).map((key) => what[key] && comes(what[key], {}, what[key].lasts));
  let changed = false;
  const layers = project.layers.map((layer) => ({
    ...layer,
    items: layer.items.map((item) => {
      if (
        item.what.kind !== 'title' ||
        item.id === id ||
        isDrawn(project, item.what) ||
        alike([item.what.appears, item.what.leaves], its)
      )
        return item;
      changed = true;
      return { ...item, what: said(said(item.what, 'appears', its[0]), 'leaves', its[1]) };
    }),
  }));
  return changed ? { ...project, layers } : project;
}
/** How the words of all captions come on, as `setAppears` has it of a card. */
export function setCaptionsAppear(project: Project, changes: Partial<Appearing> | 'none'): Project {
  const { appears: was, ...rest } = project;
  if (changes !== 'none' && isThroughout(changes.id ?? '')) return project;
  const appears = changes === 'none' ? undefined : comes(was, changes, USUAL_COMING.caption);
  if ((changes !== 'none' && !appears) || alike(appears, was)) return project;
  return appears ? { ...rest, appears } : rest;
}

export interface PackChange {
  readonly colours?: Partial<Record<Colour, string>>;
  /** Each the id of a font, or nothing at all for the browser's own. */
  readonly fonts?: Partial<Record<Font, string>>;
  readonly always?: Readonly<Record<string, string>>;
}
/** How every card of the project looks, and what all of them say. What is not said stays. */
export function setPack(project: Project, { colours = {}, fonts = {}, always = {} }: PackChange): Project {
  const was = packOf(project);
  const isFont = (id: string) => project.media.some((one) => one.id === id && one.kind === 'font');
  if (!Object.values(colours).every(isColour) || !Object.values(fonts).every((id) => !id || isFont(id))) return project;
  const all = { ...was.fonts, ...fonts };
  const pack = {
    ...was,
    colours: { ...was.colours, ...colours },
    fonts: Object.fromEntries(FONTS.flatMap((name) => (all[name] ? [[name, all[name]]] : []))),
    always: wordsFrom({ ...was.always, ...always }),
  };
  return { ...project, pack };
}
