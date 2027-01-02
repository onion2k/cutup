/**
 * Several items at once, kept as they are to each other: moved, copied, and put down again. What was one after another
 * stays so, and what was seen while something was heard still is, on however many layers they are.
 */
import { withThese } from './recordings';
import { unpictured } from './cards';
import { among, findItem, lasting, put } from './edits';
import { endOf, suits, type Item, type Layer, type Project } from './project';

/** Items as they were when they were copied, each with the layer it was on. */
export type Copied = readonly { readonly layer: string; readonly kind: Layer['kind']; readonly item: Item }[];

const later = (items: readonly Item[], by: number) => items.map((one) => ({ ...one, at: one.at + by }));

/**
 * Puts runs of items among the others on their layers, all of them so many frames later than they say. Where one has no
 * room there, all go as much farther as it needs, or they would no longer be as they were to each other.
 */
function placed(
  project: Project,
  others: Readonly<Record<string, readonly Item[]>>,
  runs: readonly { readonly layer: string; readonly items: readonly Item[] }[],
  by: number,
  drop: boolean,
): Project {
  // It goes farther each time, and `put` says no to what is past the longest video.
  for (let far = by; ;) {
    const all: Record<string, readonly Item[]> = { ...others };
    let more = 0;
    for (const { layer, items } of runs) {
      const next = among(all[layer]!, later(items, far), drop);
      more = Math.max(more, next.find(({ id }) => id === items[0]!.id)!.at - items[0]!.at - far);
      all[layer] = next;
    }
    if (!more) return put(project, all);
    far += more;
  }
}

/**
 * Moves items by as many frames, all of them together, and where all are on one layer to another too. What is not among
 * them makes way as it does for one that is moved.
 */
export function moveAll(project: Project, ids: readonly string[], by: number, to?: string): Project {
  const mine = project.layers.map(({ id, items }) => ({
    layer: id,
    items: items.filter((one) => ids.includes(one.id)),
  }));
  const from = mine.filter(({ items }) => items.length);
  const items = from.flatMap(({ items }) => items);
  if (!items.length || !Number.isFinite(by)) return project;
  const target = to === undefined || (from.length === 1 && to === from[0]!.layer) ? undefined : to;
  const kind = project.layers.find(({ id }) => id === target)?.kind;
  if (target !== undefined && (from.length > 1 || !kind || !items.every(({ what }) => suits(what, kind))))
    return project;
  const far = Math.max(Math.round(by), -Math.min(...items.map(({ at }) => at)));
  if (!far && target === undefined) return project;
  const others: Record<string, readonly Item[]> = {};
  const runs = from.flatMap(({ layer }) => {
    const all = project.layers.find(({ id }) => id === layer)!.items;
    others[layer] = all.filter((one) => !ids.includes(one.id));
    // Those with another between them go each to its own place, and that one may stay where it is.
    const runs: Item[][] = [];
    all.forEach((one, i) => {
      if (!ids.includes(one.id)) return;
      if (i && ids.includes(all[i - 1]!.id)) runs.at(-1)!.push(one);
      else runs.push([one]);
    });
    return runs.map((items) => ({ layer: target ?? layer, items }));
  });
  if (target !== undefined) others[target] = project.layers.find(({ id }) => id === target)!.items;
  const next = placed(project, others, runs, far, true);
  // Sent back to where they were, nothing has been done.
  return target === undefined && findItem(next, items[0]!.id)!.item.at === items[0]!.at ? project : next;
}

export const copied = (project: Project, ids: readonly string[]): Copied =>
  project.layers.flatMap(({ id: layer, kind, items }) =>
    items.filter(({ id }) => ids.includes(id)).map((item) => ({ layer, kind, item })),
  );

/** What was copied, but for what shows a file that has gone since, and for the picture of a card that has. */
const whatIsLeft = (project: Project, all: Copied): Copied =>
  all.flatMap((one) => {
    const { what } = one.item;
    const there = (media: string | undefined) => project.media.some(({ id }) => id === media);
    if (what.kind !== 'title') return !('media' in what) || there(what.media) ? [{ ...one, item: withThese(project, one.item, there) }] : []; // prettier-ignore
    if (!what.picture || there(what.picture)) return [one];
    return [{ ...one, item: { ...one.item, what: unpictured(what) } }];
  });

/**
 * Puts down what was copied, with the first of it at a frame, or right before or after what is there, whichever is
 * nearer. What comes after makes way. It goes on the layers it is from, or on `layerId` where all of it can.
 */
export function pasted(project: Project, all: Copied, at: number, layerId?: string): Project {
  const left = whatIsLeft(project, all);
  if (!left.length || !Number.isInteger(at) || at < 0) return project;
  const [start] = [...left].sort((a, b) => a.item.at - b.item.at);
  const first = onto(project, left, start!, layerId);
  const over = first?.items.find((one) => one.at < at && 2 * at < one.at + endOf(one));
  return laidDown(project, left, over?.at ?? at, layerId);
}
/** The same items once more, right after the last of them. How it became what follows, its copy now does. */
export function duplicated(project: Project, ids: readonly string[]): Project {
  const all = copied(project, ids);
  return laidDown(project, all, Math.max(0, ...all.map(({ item }) => endOf(item))));
}

function onto({ layers }: Project, all: Copied, { layer, kind }: Copied[number], layerId?: string): Layer | undefined {
  const asked = layers.find(({ id }) => id === layerId);
  if (asked && all.every((one) => one.layer === all[0]!.layer && one.kind === asked.kind)) return asked;
  return layers.find(({ id }) => id === layer) ?? layers.find((one) => one.kind === kind);
}
function laidDown(project: Project, all: Copied, at: number, layerId?: string): Project {
  if (!all.length) return project;
  let { made } = project;
  const runs = new Map<string, Item[]>();
  for (const one of all) {
    const layer = onto(project, all, one, layerId);
    if (!layer) return project;
    runs.set(layer.id, [...(runs.get(layer.id) ?? []), { ...one.item, id: `n${++made}` }]);
  }
  const others = Object.fromEntries(project.layers.map(({ id, items }) => [id, items]));
  const by = at - Math.min(...all.map(({ item }) => item.at));
  const from = { ...project, made };
  const next = placed(from, others, [...runs].map(([layer, items]) => ({ layer, items })), by, false); // prettier-ignore
  return next === from ? project : next;
}

/** Where it is in each shape as another is, and how it lies there as that does, or where one is a card as it does itself. */
function shapesLike(from: Item['shapes'], fit: Item['fit'], lies: boolean): Item['shapes'] {
  if (!from || lies) return from;
  return Object.fromEntries(Object.entries(from).map(([frame, { place }]) => [frame, { place, ...(fit ? { fit } : {}) }])); // prettier-ignore
}
/**
 * Has items look as another does: where it is in the frame and how it lies there, how solid, how loud, and its effects. A
 * sound gives and takes only how loud it is, and what cannot be heard says nothing of that.
 */
export function lookLike(project: Project, ids: readonly string[], given: Item): Project {
  const heard = ({ what }: Item) =>
    'speed' in what && project.media.some(({ id, heard }) => id === what.media && heard);
  const seen = ({ what }: Item) => what.kind !== 'sound';
  return ids.reduce((all, id) => {
    const found = findItem(all, id);
    if (!found) return all;
    const { item, items, layer } = found;
    const { fit, shapes, ...rest } = item;
    const from = lasting(given, item.lasts);
    // A card always fills the frame, and does not say so.
    const both = [from, item].every((one) => seen(one) && one.what.kind !== 'title');
    const lies = both ? from.fit : fit;
    const own = seen(from) && seen(item) ? shapesLike(from.shapes, fit, both) : shapes;
    const next: Item = {
      ...rest,
      ...(seen(from) && seen(item) ? { place: from.place, opacity: from.opacity, effects: from.effects } : {}),
      ...(heard(from) && heard(item) ? { volume: from.volume } : {}),
      ...(lies ? { fit: lies } : {}),
      ...(own ? { shapes: own } : {}),
    };
    const same = (['place', 'opacity', 'effects', 'volume', 'fit', 'shapes'] as const).every((key) => JSON.stringify(next[key]) === JSON.stringify(item[key])); // prettier-ignore
    return same ? all : put(all, { [layer.id]: items.map((one) => (one === item ? next : one)) });
  }, project);
}
