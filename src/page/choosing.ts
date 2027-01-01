/** What is chosen, what lies beside it, and what a transition that is picked would be for. */
import { nameOfTitle } from '../core/cards';
import { findItem, setJoin, setTransition } from '../core/edits';
import { planOf } from '../core/plan';
import { mainOf } from '../core/shots';
import { isMusic } from '../core/tools';
import { endOf, overlapAt, type Item, type Layer, type Look, type Project } from '../core/project';

/** A join goes by the id of the item that is come to, and a part of the plan by that of `planOf`. */
export interface Chosen {
  readonly kind: 'item' | 'join' | 'layer' | 'part';
  readonly id: string;
  /** The other items that are chosen with it, where there are any. What is for one alone is for the first. */
  readonly also?: readonly string[];
}
/** Whether it is something on a layer, which can be moved or taken out. */
export const isOn = (chosen: Chosen | undefined): chosen is Chosen =>
  chosen?.kind === 'item' || chosen?.kind === 'join';
/** Whether it is the same one, whatever is chosen with it. */
export const same = (a: Chosen | undefined, b: Chosen | undefined) => a?.kind === b?.kind && a?.id === b?.id;

/** The items that are chosen, of which there are none where that is a layer, or how one becomes another. */
export const idsOf = (chosen: Chosen | undefined): readonly string[] =>
  chosen?.kind === 'item' ? [chosen.id, ...(chosen.also ?? [])] : [];
/** All of these items, the first of them before the rest. */
export const allOf = ([id, ...also]: readonly string[]): Chosen | undefined =>
  id === undefined ? undefined : { kind: 'item', id, ...(also.length ? { also } : {}) };
/** Whether one is chosen, alone or among others. */
export const isAmong = (chosen: Chosen | undefined, one: Chosen): boolean =>
  one.kind === 'item' ? idsOf(chosen).includes(one.id) : same(chosen, one);
/** The same with one item more, or without it where it was chosen. */
export function toggled(chosen: Chosen | undefined, id: string): Chosen | undefined {
  const ids = idsOf(chosen);
  return allOf(ids.includes(id) ? ids.filter((one) => one !== id) : [id, ...ids]);
}

/** Whether it is still there. */
export function isThere(project: Project, { kind, id }: Chosen): boolean {
  if (kind === 'part') return planOf(project).some((one) => one.id === id);
  if (kind === 'layer') return project.layers.some((layer) => layer.id === id);
  const found = findItem(project, id);
  return !!found && (kind === 'item' || overlapAt(found.items, found.i) > 0);
}

/** What of it is still there. */
export function stillThere(project: Project, chosen: Chosen | undefined): Chosen | undefined {
  if (!chosen?.also) return chosen && isThere(project, chosen) ? chosen : undefined;
  const ids = idsOf(chosen);
  const left = ids.filter((id) => findItem(project, id));
  return left.length === ids.length ? chosen : allOf(left);
}

/** The layers from the top of the timeline down: what is in front first, and the sounds under all that is seen. */
export const listed = ({ layers }: Project): Layer[] => [
  ...layers.filter(({ kind }) => kind === 'picture').reverse(),
  ...layers.filter(({ kind }) => kind === 'sound'),
];
const named = new WeakMap<Project, ReadonlyMap<string, string>>();
/**
 * What a layer is called: what somebody named it, or after what is on it. Those that would have one name are counted from the
 * back, so that one that is added does not give the others new ones.
 */
export function layerName(project: Project, id: string): string {
  let names = named.get(project);
  if (!names) named.set(project, (names = namesOf(project)));
  return names.get(id) ?? '';
}
function namesOf(project: Project): ReadonlyMap<string, string> {
  const { layers, media, script = [] } = project;
  const main = mainOf(project);
  const shots = new Set(script.map((shot) => shot.id));
  const voices = new Set(media.flatMap(({ id, voice }) => (voice ? [id] : [])));
  const usual = (layer: Layer, i: number) => {
    if (layer.kind === 'picture')
      return layer === main ? 'Main video' : i < layers.indexOf(main!) ? 'Behind' : 'Overlay';
    const says = ({ shot, what }: Item) => shots.has(shot ?? '') || ('media' in what && voices.has(what.media));
    if (layer.items.some(says)) return 'Narration';
    return layer.items.some((one) => isMusic(project, one)) ? 'Music' : 'Sound';
  };
  const all = layers.map((layer, i) => ({ id: layer.id, own: layer.name, name: layer.name ?? usual(layer, i) }));
  return new Map(
    all.map(({ id, own, name }) => {
      const same = all.filter((one) => one.own === undefined && one.name === name);
      const nth = same.findIndex((one) => one.id === id) + 1;
      return [id, own ?? (same.length > 1 ? `${name} ${nth}` : name)];
    }),
  );
}
/** Where a layer is to be put, among all of them, to go one up or down in the list. */
export function layerBeside(project: Project, id: string, by: -1 | 1): number | undefined {
  const list = listed(project);
  const i = list.findIndex((layer) => layer.id === id);
  const other = list[i + by];
  return other && other.kind === list[i]?.kind ? project.layers.indexOf(other) : undefined;
}

/**
 * The name of its file without its ending, or the words of a title. A voice that was read or recorded for a shot goes by what
 * it says, as its file is named after the place that shot had then, which is another once it is moved.
 */
export function itemName({ media, pack }: Project, { what }: Item): string {
  if (what.kind === 'title') return nameOfTitle(what, pack);
  if (what.kind === 'empty') return what.of === 'image' ? 'Empty, for a picture' : 'Empty, for a clip';
  const file = media.find(({ id }) => id === what.media);
  const says = file?.voice?.parts.map(({ says }) => says).join(' ');
  return says?.trim() || (file?.name ?? 'A file that is not here').replace(/\.\w{2,4}$/, '');
}

/** What there is on a layer to go through, in order: each item, and before it how it is come to. */
export const along = ({ items }: Layer): Chosen[] =>
  items.flatMap(({ id }, i) => [...(overlapAt(items, i) ? [{ kind: 'join', id } as const] : []), { kind: 'item', id }]);

/** What is next to it: along its layer, or on the nearest layer up or down that has anything, by where they are in time. */
export function beside(project: Project, from: Chosen, way: 'before' | 'after' | 'up' | 'down'): Chosen | undefined {
  const list = listed(project);
  const row = list.findIndex(({ items }) => items.some(({ id }) => id === from.id));
  const layer = list[row];
  if (!layer) return undefined;
  if (way === 'before' || way === 'after') {
    const all = along(layer);
    return all[all.findIndex((one) => same(one, from)) + (way === 'after' ? 1 : -1)];
  }
  const { at, lasts } = layer.items.find(({ id }) => id === from.id)!;
  const middle = from.kind === 'join' ? at : at + lasts / 2;
  const rows = way === 'up' ? list.slice(0, row).reverse() : list.slice(row + 1);
  const items = rows.find(({ items }) => items.length)?.items ?? [];
  const off = (one: Item) => Math.max(one.at - middle, middle - endOf(one), 0);
  const [nearest] = [...items].sort((a, b) => off(a) - off(b));
  return nearest && { kind: 'item', id: nearest.id };
}

/** The item that is come to in the transition someone means: the one chosen, that of the item chosen, or the nearest. */
export function meant(project: Project, chosen: Chosen | undefined, frame: number): string | undefined {
  const pictures = project.layers.filter(({ kind }) => kind === 'picture');
  if (isOn(chosen)) {
    const items = pictures.find(({ items }) => items.some(({ id }) => id === chosen.id))?.items ?? [];
    const i = items.findIndex(({ id }) => id === chosen.id);
    return i > 0 ? chosen.id : items[1]?.id;
  }
  const all = pictures.flatMap(({ items }) => items.slice(1));
  const off = ({ at }: Item) => Math.abs(at - frame);
  return [...all].sort((a, b) => off(a) - off(b))[0]?.id;
}

/** The image or video that an effect would be put on: the one chosen, that a chosen transition comes to, or the one in front. */
export function bearing(project: Project, chosen: Chosen | undefined, frame: number): Item | undefined {
  const pictures = project.layers.filter(({ kind }) => kind === 'picture');
  const own = pictures.flatMap(({ items }) => items).find(({ id }) => id === chosen?.id);
  if (own) return own;
  const there = pictures.flatMap(({ items }) => items.filter((item) => item.at <= frame && frame < endOf(item)));
  return there.at(-1);
}

/** How long a transition is that is put where there was none, in frames. */
const JOIN = 30;
/** Has the one before become this one by a transition, which is made where there was only a cut, or a gap. */
export function joinBy(project: Project, id: string, look: Look): Project {
  const found = findItem(project, id);
  if (!found) return project;
  const { items, i } = found;
  let next = project;
  // As long as goes, and no more than half of either is spent in it.
  if (!overlapAt(items, i) && items[i - 1])
    next = setJoin(project, id, Math.max(1, Math.min(JOIN, Math.floor(Math.min(items[i - 1]!.lasts, items[i]!.lasts) / 2)))); // prettier-ignore
  return setTransition(next, id, look);
}
