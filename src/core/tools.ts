/** The tools that are each a few edits in one: a fade, the sound taken off its picture, and closer in from the line on. */
import { heardIn, type Heard } from './at';
import { cardsIn } from './cards';
import { add, addCard, addLayer, eachShape, findItem, idOf, limited, put, remove, split, without } from './edits';
import { fading } from './fades';
import {
  endOf,
  LONGEST_FADE,
  overlapAt,
  PARTS,
  RATE,
  type Item,
  type Layer,
  type Place,
  type Project,
  type Span,
} from './project';
import type { Varying } from './varying';

/** Whether there is any sound in what an item shows. */
export const canBeHeard = ({ media }: Project, { what }: Item): boolean =>
  'speed' in what && media.some((one) => one.id === what.media && one.heard);

/** Whether there is anything on a layer that has a sound. */
export const hasSound = (project: Project, { items }: Pick<Layer, 'items'>): boolean =>
  items.some((item) => canBeHeard(project, item));
/** A project in which nothing on these layers is heard, and all else is as it was. It is as long, and looks the same. */
export function withoutSound(project: Project, ids: readonly string[]): Project {
  const layers = project.layers.map((layer) =>
    ids.includes(layer.id) && hasSound(project, layer)
      ? { ...layer, items: layer.items.map((item) => (canBeHeard(project, item) ? { ...item, volume: 0 } : item)) }
      : layer,
  );
  return layers.every((layer, i) => layer === project.layers[i]) ? project : { ...project, layers };
}

/** Has a sound take so many frames to come in, or to go. What is not said stays. */
export function setFades(project: Project, id: string, to: { readonly in?: number; readonly out?: number }): Project {
  const found = findItem(project, id);
  if (!found || !canBeHeard(project, found.item)) return project;
  const { fades: was = { in: 0, out: 0 }, ...item } = found.item;
  const next = { ...was };
  for (const [key, begun] of [
    ['in', 'gone'],
    ['out', 'left'],
  ] as const) {
    const frames = to[key];
    if (frames === undefined) continue;
    if (!Number.isFinite(frames)) return project;
    next[key] = Math.max(0, Math.min(LONGEST_FADE, Math.round(frames)));
    delete next[begun];
  }
  const { fades } = fading(next);
  if (JSON.stringify(fades) === JSON.stringify(found.item.fades)) return project;
  const changed: Item = { ...item, ...(fades ? { fades } : {}) };
  return put(project, { [found.layer.id]: found.items.map((one) => (one === found.item ? changed : one)) });
}

/**
 * Puts the sound of a video on a layer of its own, at the same place in its file, and has the video say nothing. All of it
 * sounds as it did: what faded as one shot became another does so by itself. It is `idOf` the project that comes of it.
 */
export function soundApart(project: Project, id: string): Project {
  const found = findItem(project, id);
  const heard = heardIn(project).find(({ item }) => item === id);
  if (!found || !heard || found.item.what.kind !== 'video' || found.item.volume === 0) return project;
  const { items, item, layer: own } = found;
  const { comes, goes, gone, left } = heard;
  const more = addLayer(project, 'sound');
  for (const { id: to } of more.layers.filter(({ kind }) => kind === 'sound')) {
    const from = project.layers.some((layer) => layer.id === to) ? project : more;
    const next = { ...from, made: from.made + 1 };
    const sound: Item = {
      ...without(
        item,
        'fades',
        'transition',
        'fit',
        'shapes',
        'ungraded',
        'cue',
        'zooms',
        'marks',
        'panes',
        'mount',
        'recordings',
      ),
      ...{ id: idOf(next), what: { ...found.item.what, kind: 'sound' }, effects: [] },
      ...fading({ in: comes, out: goes, gone, left }),
    };
    const there = from.layers.find((layer) => layer.id === to)!.items;
    const at = there.filter((one) => one.at <= item.at && endOf(one) <= endOf(item)).length;
    const done = put(next, {
      [own.id]: items.map((one) => (one === item ? { ...without(item, 'fades'), volume: 0 } : one)),
      [to]: [...there.slice(0, at), sound, ...there.slice(at)],
    });
    // The sound of the shot beside it may overlap it, as those two do. Anything else there would fade as it comes.
    if (done !== next && sameFades(heardIn(from), heardIn(done), id, sound.id)) return done;
  }
  return project;
}
/** Whether each that is heard comes in and goes as it did, by its id or by the one it now has. */
function sameFades(before: readonly Heard[], after: readonly Heard[], was: string, is: string): boolean {
  const said = (all: readonly Heard[], but: string, as: string) =>
    all.filter(({ item }) => item !== but).map(({ item, comes, goes, gone, left }) => [item === as ? '' : item, comes, goes, gone, left].join()).sort().join(' '); // prettier-ignore
  return said(before, '', was) === said(after, was, is);
}

/** How much is left of a sound that makes way for speech, before anyone says. */
export const USUAL_UNDER = 0.25;
/** Has a sound layer make way for whatever is said on the others, with so much of it left meanwhile, or no longer. */
export function setUnder(project: Project, layerId: string, to: number | undefined): Project {
  const layer = project.layers.find(({ id }) => id === layerId);
  if (layer?.kind !== 'sound' || (to !== undefined && !Number.isFinite(to))) return project;
  const under = to === undefined ? undefined : Math.max(0, Math.min(1, to)) + 0;
  if (under === layer.under) return project;
  const { id, kind, items, name } = layer;
  const next = { id, kind, items, ...(name ? { name } : {}), ...(under === undefined ? {} : { under }) };
  return { ...project, layers: project.layers.map((one) => (one === layer ? next : one)) };
}

/** How long music takes to go where it is cut off with the picture, in frames. */
const GOES = 2 * RATE;
/** Whether it is a sound that nobody says anything in, as far as is known. */
export const isMusic = ({ media }: Project, { what }: Item): boolean => {
  const file = 'media' in what ? media.find(({ id }) => id === what.media) : undefined;
  return file?.kind === 'sound' && !file.voice;
};
/**
 * Puts a sound file on the timeline. The first that comes to a video with something to see is taken for its music: it is on a
 * layer by itself from the start, ends with the picture, and makes way for speech. Any other goes after what there is, unless it
 * is known to be `music`.
 */
export function addSound(project: Project, media: string, part?: Span, music = false): Project {
  const given = { media, ...(part ? { part } : {}) };
  const sounds = project.layers.filter(({ kind }) => kind === 'sound');
  const pictures = project.layers.filter(({ kind }) => kind === 'picture');
  const ends = Math.max(0, ...pictures.flatMap(({ items }) => items.slice(-1).map(endOf)));
  const from = sounds.some(({ items }) => !items.length) ? project : addLayer(project, 'sound');
  const layer = from.layers.find(({ kind, items }) => kind === 'sound' && !items.length);
  // After other sounds it would be no music.
  if (music && ends && !layer) return project;
  if (!ends || !layer || (!music && sounds.some(({ items }) => items.some((one) => isMusic(project, one)))))
    return sounds[0] ? add(project, sounds[0].id, given) : project;
  const next = add(from, layer.id, given, 0);
  if (next === from) return project;
  const [item] = next.layers.find(({ id }) => id === layer.id)!.items;
  const cut = item!.lasts > ends ? put(next, { [layer.id]: [{ ...item!, lasts: ends }] }) : next;
  const faded = cut === next ? next : setFades(cut, item!.id, { out: Math.min(GOES, ends >> 1) });
  return setUnder(faded, layer.id, USUAL_UNDER);
}
/** Has this be the music, in the place of what was: that from the start of a layer that makes way for speech. */
export function scoreWith(project: Project, media: string): Project {
  const was = project.layers.flatMap(({ kind, under, items }) => kind === 'sound' && under !== undefined && items[0]?.at === 0 ? items.filter((one) => isMusic(project, one)).map(({ id }) => id) : []); // prettier-ignore
  const without = was.length ? remove(project, was) : project;
  const next = addSound(without, media, undefined, true);
  return next === without ? project : next;
}
/** Puts an effect where the line is, on a sound layer that has room for it there and is not for music, or on one of its own. */
export function addEffect(project: Project, media: string, at: number): Project {
  const file = project.media.find(({ id }) => id === media);
  if (!file) return project;
  const ends = at + Math.ceil(file.lasts / PARTS);
  const free = ({ layers }: Project) => layers.find(({ kind, under, items }) => kind === 'sound' && under === undefined && items.every((one) => endOf(one) <= at || one.at >= ends)); // prettier-ignore
  const from = free(project) ? project : addLayer(project, 'sound');
  const layer = free(from);
  const next = layer ? add(from, layer.id, { media }, at) : from;
  return next === from ? project : next;
}

/** How much larger a picture is once it is gone in to. */
export const CLOSER = 1.2;
/**
 * Has an image or a video be so many times as large from a frame on, about its own middle, which is a cut that looks meant
 * where one is needed. At its first frame it is all of it, with nothing to cut. It is so
 * in every shape, also in one where the item lies by itself.
 */
export function punch(project: Project, id: string, at: number, by = CLOSER): Project {
  const found = findItem(project, id);
  if (!found || found.layer.kind !== 'picture' || found.item.what.kind === 'title' || found.item.what.kind === 'empty')
    return project;
  const whole = at === found.item.at;
  const cut = whole ? project : split(project, id, at);
  if (!whole && cut === project) return project;
  const its = whole ? id : idOf(cut);
  const { items, item, layer } = findItem(cut, its)!;
  // Without what is lost in the sum, or in and out again would not be as it was.
  const larger = (value: number) => Math.round(value * by * 1e6) / 1e6;
  const grown = (size: Varying): Varying =>
    limited(typeof size === 'number' ? larger(size) : size.map((one) => ({ ...one, value: larger(one.value) })), 'size') ?? size; // prettier-ignore
  const closer = (place: Place): Place => ({ ...place, size: grown(place.size) });
  const next: Item = {
    ...item,
    place: closer(item.place),
    ...(item.shapes ? { shapes: eachShape(item.shapes, closer) } : {}),
  };
  if (JSON.stringify(next) === JSON.stringify(item)) return project;
  return put(cut, { [layer.id]: items.map((one) => (one === item ? next : one)) });
}

/** When the last picture is gone. */
export const picturesEnd = ({ layers }: Project): number =>
  Math.max(0, ...layers.flatMap(({ kind, items }) => (kind === 'picture' ? items.slice(-1).map(endOf) : [])));
/**
 * Has music that ended with the picture before a change do so after it, or go on for as long as its file does. That which
 * was changed itself, or that ended somewhere else, is left alone.
 */
export function withMusic(from: Project, next: Project): Project {
  const [was, ends] = [picturesEnd(from), picturesEnd(next)];
  if (!was || !ends || was === ends) return next;
  const before = new Map(from.layers.flatMap(({ under, items }) => (under === undefined ? [] : items.slice(-1))).map((one) => [one.id, one])); // prettier-ignore
  const changed: Record<string, readonly Item[]> = {};
  for (const { id, items, under } of next.layers) {
    const [item, file] = [items.at(-1), next.media.find((one) => one.id === (items.at(-1)?.what as { media?: string } | undefined)?.media)]; // prettier-ignore
    if (!item || under === undefined || before.get(item.id) !== item || item.what.kind !== 'sound') continue;
    if (file?.kind !== 'sound' || file.voice || item.at >= ends) continue;
    const most = Math.floor((file.lasts - item.what.from) / item.what.speed);
    const last = endOf(item);
    if (last !== was && !(last < was && item.lasts === most)) continue;
    const lasts = Math.min(most, ends - item.at);
    if (lasts !== item.lasts && lasts > overlapAt(items, items.length - 1)) changed[id] = items.with(-1, { ...item, lasts }); // prettier-ignore
  }
  return Object.keys(changed).length ? put(next, changed) : next;
}

/** The cards a video begins and ends with that this one could have and does not. One with nothing in it has none to miss. */
export const missing = (project: Project): readonly string[] => {
  const items = project.layers.flatMap((layer) => layer.items);
  return ['title', 'credits'].filter(
    (style) => items.length && cardsIn(project).includes(style) && !items.some(({ what }) => what.kind === 'title' && what.style === style), // prettier-ignore
  );
};
/** A title before all there is and credits after it, or whichever of the two is not there. */
export const addCards = (project: Project): Project =>
  missing(project).reduce((from, style) => addCard(from, style, 0), project);
