/**
 * Where nobody says anything in an item, by how loud its file is at each frame, and those stretches cut out of it. How
 * quiet that is goes by how loud the item usually gets, as one recording is far quieter than another.
 */
import { findItem, pieceOf, put } from './edits';
import { endOf, overlapAt, PARTS, type Item, type Project } from './project';
import { lineUp } from './shots';

/** Frames of an item, from the first to the one after the last. */
export interface Span {
  readonly from: number;
  readonly to: number;
}
export interface Hush {
  /** What part of how loud it usually gets is still a silence. */
  readonly level: number;
  /** For how many frames it has to be so quiet. */
  readonly least: number;
  /** How many of those are left beside what is said, so that no word is cut short. */
  readonly spare: number;
}
export const USUAL_HUSH: Hush = { level: 0.1, least: 15, spare: 4 };
/** Nothing in a file that never gets as loud as this is taken for speech. */
const NOTHING = 0.002;

/** `loud` is how loud its file is at each frame of that, from 0 to 1. */
export function silencesIn({ what, lasts }: Item, loud: ArrayLike<number>, { level, least, spare }: Hush): Span[] {
  if (!('speed' in what)) return [];
  // At another speed a frame of the video is more of one in the file, or less.
  const its = Array.from({ length: lasts }, (_, on) => {
    let most = 0;
    const [from, to] = [on, on + 1].map((at) => (what.from + at * what.speed) / PARTS) as [number, number];
    for (let i = Math.floor(from); i < Math.ceil(to); i++) most = Math.max(most, loud[i] ?? 0);
    return most;
  });
  // One in twenty is louder, which a cough or a knock on the table may be.
  const usual = [...its].sort((a, b) => a - b)[Math.floor((lasts - 1) * 0.95)]!;
  if (usual < NOTHING) return [];
  const spans: Span[] = [];
  for (let from = 0; from < lasts; from++) {
    let to = from;
    while (to < lasts && its[to]! < level * usual) to++;
    if (to - from >= least) {
      const span = { from: from ? from + spare : 0, to: to < lasts ? to - spare : lasts };
      if (span.to > span.from) spans.push(span);
    }
    from = Math.max(from, to);
  }
  return spans;
}

/** An item, and with it that of the same part of the same file on another layer, which is its picture, or its sound. */
export function withPair(project: Project, id: string): string[] {
  const item = findItem(project, id)?.item;
  if (!item) return [];
  const { at, lasts, what } = item;
  const same = (one: Item) => one !== item && one.at === at && one.lasts === lasts && 'speed' in what && 'speed' in one.what && one.what.media === what.media && one.what.from === what.from && one.what.speed === what.speed; // prettier-ignore
  return [id, ...project.layers.flatMap(({ items }) => items.filter(same).map((one) => one.id))];
}

/** The spans that can be cut out of all of these alike: none of one in which it becomes another. */
export function cuttable(project: Project, ids: readonly string[], spans: readonly Span[]): Span[] {
  const all = ids.flatMap((id) => findItem(project, id) ?? []);
  const least = Math.max(0, ...all.map(({ items, i }) => overlapAt(items, i)));
  const most = Math.min(...all.map(({ items, i, item }) => item.lasts - overlapAt(items, i + 1)));
  return spans.flatMap(({ from, to }) => {
    const span = { from: Math.max(from, least), to: Math.min(to, most) };
    return span.to > span.from ? [span] : [];
  });
}

/**
 * Cuts spans, which are in order, out of items that are there at the same time, each on a layer of its own, and brings
 * what is left together, with all that follows on those layers. The first piece goes on being that item.
 */
export function cutAway(project: Project, ids: readonly string[], spans: readonly Span[]): Project {
  const all = ids.flatMap((id) => findItem(project, id) ?? []);
  const [first] = all;
  const cuts = cuttable(project, ids, spans);
  if (!first || !cuts.length) return project;
  const { at, lasts } = first.item;
  if (all.some(({ item }) => item.at !== at || item.lasts !== lasts)) return project;
  if (new Set(all.map(({ layer }) => layer.id)).size < all.length) return project;
  const kept: Span[] = [];
  let from = 0;
  for (const cut of [...cuts, { from: lasts, to: lasts }]) {
    if (cut.from < from) return project;
    if (cut.from > from) kept.push({ from, to: cut.from });
    from = cut.to;
  }
  if (!kept.length) return project;
  let { made } = project;
  const changed: Record<string, readonly Item[]> = {};
  for (const { item, items, i, layer } of all) {
    let end = at;
    const pieces = kept.map(({ from, to }, k): Item => {
      const piece = { ...pieceOf(item, from, to), at: end, ...(k ? { id: `n${++made}` } : {}) };
      end = endOf(piece);
      return piece;
    });
    const by = end - endOf(item);
    changed[layer.id] = [...items.slice(0, i), ...pieces, ...items.slice(i + 1).map((one) => ({ ...one, at: one.at + by }))]; // prettier-ignore
  }
  const next = { ...project, made };
  const done = put(next, changed);
  return done === next ? project : done;
}

/** What somebody says something in: clips that are heard and voices, but no music. */
export function spokenIn({ layers, media }: Project): readonly Item[] {
  const files = new Map(media.map((one) => [one.id, one]));
  return layers.flatMap(({ items, under }) =>
    items.filter(({ what, volume }) => {
      const file = 'speed' in what ? files.get(what.media) : undefined;
      return under === undefined && volume !== 0 && !!file?.heard && (file.kind === 'video' || !!file.voice);
    }),
  );
}
/**
 * Cuts what is silent out of as many items as there are. What lies on the other layers goes along with what it lay over, and
 * what was lined up by the script is so after it. Music goes by its own rule, `withMusic`.
 */
export function cutAll(project: Project, all: ReadonlyMap<string, readonly Span[]>): Project {
  const lined = lineUp(project, { cards: false }) === project;
  let next = project;
  const cuts: Span[] = [];
  const touched = new Set<string>();
  const pictures = new Set<string>();
  for (const [id, spans] of all) {
    const pair = withPair(project, id);
    const item = findItem(project, id)?.item;
    if (!item || touched.has(id)) continue;
    const its = cuttable(project, pair, spans);
    const done = cutAway(next, pair, its);
    if (done === next) continue;
    next = done;
    for (const one of pair) touched.add(one);
    const { layer } = findItem(project, id)!;
    if (layer.kind !== 'picture') continue;
    pictures.add(layer.id);
    cuts.push(...its.map(({ from, to }) => ({ from: item.at + from, to: item.at + to })));
  }
  if (next === project) return project;
  /** The layers that were cut have moved what is on them already. */
  const own = new Set([...touched].map((id) => findItem(project, id)!.layer.id));
  const gone = (at: number) => cuts.reduce((sum, { from, to }) => sum + Math.max(0, Math.min(at, to) - from), 0);
  const changed: Record<string, readonly Item[]> = {};
  if (pictures.size === 1)
    for (const { id, items, under } of next.layers) {
      if (own.has(id) || under !== undefined || !items.length) continue;
      const moved: Item[] = [];
      items.forEach((one, i) => {
        const last = moved.at(-1);
        moved.push({ ...one, at: Math.max(one.at - gone(one.at), last ? endOf(last) - overlapAt(items, i) : 0) });
      });
      changed[id] = moved;
    }
  const along = Object.keys(changed).length ? put(next, changed) : next;
  return lined ? lineUp(along, { cards: false }) : along;
}
