/**
 * One pack on many videos: what it does to each of them. It is put on as `wear` does, and then the pictures become each other
 * as it says. What was changed is told, so that whoever asks beforehand is told just what will be done.
 */
import { wear } from './dress';
import { put } from './edits';
import type { Joins, Pack, Packed, Ready } from './pack';
import { endOf, lengthOf, overlapAt, type Item, type Layer, type Look, type Project } from './project';
import { laid, lineUp, mainOf, roomFor, sameAs } from './shots';
import { withMusic } from './tools';

export interface Alike {
  /** The very same one where there was nothing to change. */
  readonly project: Project;
  /** How many pictures come of the one before by another transition, or by one that is set otherwise. */
  readonly transitions: number;
  /** How many of them take longer or shorter for it than they did, or are a cut now. */
  readonly lengths: number;
  /** By how many frames the video got longer, which is less than 0 where it got shorter. */
  readonly longer: number;
  /** Whether it would have been too long, so that all lengths are as they were. */
  readonly full: boolean;
}

/** One such still can make room for the next, but never for long. */
const TRIES = 20;
const fileOf = ({ what }: Item) => ('media' in what ? what.media : undefined);
const isCard = ({ what }: Item) => what.kind === 'title';
const pictures = ({ layers }: Project) => layers.filter(({ kind }) => kind === 'picture');

/** What the settings are is not a matter of the order they are in. */
const sameLook = (a: Look, b: Look): boolean => {
  const [its, others] = [Object.entries(a.settings), Object.keys(b.settings)];
  return a.id === b.id && its.length === others.length && its.every(([name, value]) => b.settings[name] === value);
};
/** The transition that a pack has in place of one: the same, as it sets it, or its first. One that says none has them all. */
function lookFor({ transitions = [] }: Pack, look: Look): Look {
  const its = transitions.find(({ id }) => id === look.id) ?? transitions[0];
  return !its || sameLook(its, look) ? look : its;
}
function withLooks(project: Project, pack: Pack): Project {
  let some = false;
  const layers = project.layers.map((layer): Layer => {
    if (layer.kind !== 'picture') return layer;
    const items = layer.items.map((item) => {
      const next = item.transition && lookFor(pack, item.transition);
      return next === item.transition ? item : { ...item, transition: next! };
    });
    if (items.every((one, i) => one === layer.items[i])) return layer;
    some = true;
    return { ...layer, items };
  });
  return some ? { ...project, layers } : project;
}

/**
 * The pictures of a layer, each over the one before for as long as the pack has it, but for no longer than it was where words
 * would be lost, or where the two are pieces of one video. A gap stays as it is.
 */
function joined(project: Project, items: readonly Item[], joins: Joins): readonly Item[] {
  const done: Item[] = [];
  items.forEach((one, i) => {
    const [before, last] = [items[i - 1], done.at(-1)];
    if (!before || !last) return done.push(one);
    const was = overlapAt(items, i);
    const asked = joins[[before, one].some(isCard) ? 'cards' : 'shots'];
    const gap = Math.max(0, one.at - endOf(before));
    let over = was;
    if (asked !== undefined && !gap) {
      const pieces = one.what.kind === 'video' && fileOf(one) === fileOf(before);
      const most = pieces ? 0 : roomFor(project, before, one);
      // Half of the shorter, as the one before and the one after may each take as much.
      const room = Math.floor(Math.min(before.lasts, one.lasts) / 2);
      over = Math.min(asked, Math.max(most, was), room);
    }
    // The one before can be spent in becoming that before it, or three would be there at once.
    const left = last.lasts - overlapAt(done, i - 1);
    const at = endOf(last) + gap - Math.min(over, left);
    return done.push(at === one.at ? one : { ...one, at });
  });
  return done;
}

/** What the lengths come to in all of a project: what lies over a picture goes along with it, but for the music. */
function withLengths(project: Project, joins: Joins): { readonly next: Project; readonly full: boolean } {
  const main = mainOf(project);
  const items = main && joined(project, main.items, joins);
  if (!items || items.every((one, i) => one === main.items[i])) return { next: project, full: false };
  const changed: Record<string, readonly Item[]> = { [main.id]: items };
  for (const layer of project.layers) {
    if (layer === main || layer.under !== undefined) continue;
    const to = new Map<Item, number>();
    for (const one of layer.items) {
      const under = (is: (other: Item) => boolean) => main.items.findLastIndex((other) => other.at <= one.at && is(other)); // prettier-ignore
      // A sound that was taken off its picture goes with that, also where the next has begun already.
      const its = layer.kind === 'sound' ? under((other) => fileOf(other) === fileOf(one) && endOf(other) > one.at) : -1; // prettier-ignore
      const i = its < 0 ? under(() => true) : its;
      if (i >= 0) to.set(one, one.at + items[i]!.at - main.items[i]!.at);
    }
    changed[layer.id] = laid(layer.items, to, () => false);
  }
  const next = put(project, changed);
  return { next, full: next === project };
}

/** `joins` is whether the transitions and their lengths are changed as well, and not only how it looks. */
export function alike(project: Project, packed: Packed, ready: Ready, { joins }: { readonly joins: boolean }): Alike {
  const worn = wear(project, packed, ready);
  const nothing = { transitions: 0, lengths: 0, longer: 0, full: false };
  const { pack } = worn;
  // Where there was no room for its files it is not on, and how it cuts is not half of it to be had alone.
  if (!joins || !pack || pack.from?.id !== packed.from.id) return { ...nothing, project: worn };

  const looks = withLooks(worn, pack);
  const lined = lineUp(project, { cards: false }) === project;
  let [cut, full] = [looks, false];
  // A still that is held for longer as all is lined up again has room for more than it had, so it is gone through once more.
  for (let i = 0; pack.joins && i < TRIES; i++) {
    const got = withLengths(cut, pack.joins);
    if (got.full) [cut, full] = [looks, true];
    // Where a voice is waited for, lining up has the last word.
    const next = lined ? sameAs(cut, lineUp(got.next, { cards: false })) : got.next;
    // What is seen stays where it was, as a voice holds it there, so what goes along with it is not to be moved either.
    if (next === cut || got.full || JSON.stringify(pictures(next)) === JSON.stringify(pictures(cut))) break;
    cut = next;
  }
  const next = withMusic(looks, cut);

  const [was, is] = [pictures(project), pictures(next)].map((layers) => new Map(layers.flatMap(({ items }) => items.map((one, i) => [one.id, { look: one.transition, over: overlapAt(items, i) }])))); // prettier-ignore
  const both = [...is!].map(([id, now]) => [was!.get(id)!, now] as const);
  return {
    project: next,
    transitions: both.filter(([a, b]) => a.look && b.look && !sameLook(a.look, b.look)).length,
    lengths: both.filter(([a, b]) => a.over !== b.over).length,
    longer: lengthOf(next) - lengthOf(project),
    full,
  };
}
