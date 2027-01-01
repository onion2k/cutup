/**
 * The cuts of a video moved to where its music changes, all at once. A cut is moved by having the one before it end, and the one after
 * it begin, that much sooner or later, so that the video stays as long as it is and nothing that is heard moves. Where a clip has no
 * more to show it goes a little slower, as one that is read over by a slower voice does, but never one that is heard.
 */
import { enoughOf, footageAt, lasting, paced, put, refit } from './edits';
import { turnsOn } from './onturn';
import { endOf, overlapAt, RATE, SPEEDS, type Item, type Project } from './project';
import { mainOf, opening } from './shots';
import { canBeHeard, isMusic } from './tools';

export interface Wish {
  /** The most that a cut is moved, in frames. */
  readonly reach: number;
  /** Whether those beside a clip that is heard are moved too, with which some of what is said in it may be lost. */
  readonly heard: boolean;
}
export const USUAL_WISH: Wish = { reach: 2 * RATE, heard: false };
export const REACHES = { least: 3, most: 5 * RATE } as const;
/** How slow a clip can get, as a part of how fast it was, before anybody sees it. */
const SLOWEST = 0.75;
/** A shot is there for a second by itself, or for half as long as it was, if it was. */
const LEAST = RATE;
/** Of more changes than this that one cut could go to, only the nearest are tried. */
const MOST_TRIED = 12;
/** In how many steps each way one that is on no change can make way for another that goes to one. */
const STEPS = 6;
/** To have a clip go slower is as bad as to move a cut so many frames farther. */
const SLOWER = 15;

export interface Fitted {
  /** The very same one where no cut is moved. */
  readonly project: Project;
  /** How many go to a change, and how many others make way for those. */
  readonly moved: number;
  readonly gave: number;
  /** By how many frames those go that go to one, at most. */
  readonly farthest: number;
  /** How many clips go slower, and how fast the slowest of them is, as a part of what it was. */
  readonly slower: number;
  readonly slowest: number;
  /** How many cuts are on a change already, and how many there are. */
  readonly on: number;
  readonly cuts: number;
  /** How many could go to one but are beside a clip that is heard, and how many but for how long their shots are. */
  readonly heard: number;
  readonly tight: number;
  /** How many changes are marked in the music. */
  readonly turns: number;
}

/** The frame at which one is taken to become the next, which is the middle of a transition, where its sound falls too. */
export const cutAt = (items: readonly Item[], i: number): number => items[i]!.at + Math.floor(overlapAt(items, i) / 2);

/** The frames at which music that is heard changes, each once and in order. */
export const turnsIn = (project: Project): readonly number[] =>
  [...new Set(project.layers.flatMap(({ kind, items }) =>
    kind === 'sound' ? items.filter((one) => one.volume !== 0 && isMusic(project, one)).flatMap((one) => turnsOn(project, one)) : []))].sort((a, b) => a - b); // prettier-ignore

const isHeard = (project: Project, one: Item) => canBeHeard(project, one) && one.volume !== 0;
/** Whether one goes on where the other leaves off in the same file, so that nobody sees or hears where they are cut. */
const goesOn = ({ what: a, volume, lasts }: Item, { what: b, volume: after }: Item): boolean =>
  'speed' in a && 'speed' in b && a.media === b.media && a.speed === b.speed && a.from + lasts * a.speed === b.from && typeof volume === 'number' && volume === after; // prettier-ignore

/** What an item shows that begins and ends otherwise: which of its frames, as they were counted before, and how fast. */
interface Part {
  readonly from: number;
  readonly to: number;
  /** Of one that goes slower than it did. */
  readonly speed?: number;
}
/** That of one that begins and ends so many frames later, or sooner, where it can be had. */
function partOf(project: Project, items: readonly Item[], i: number, from: number, to: number): Part | undefined {
  const item = items[i]!;
  const ends = item.lasts + to;
  if (!from && !to) return { from, to: ends };
  const { what } = item;
  const beside = overlapAt(items, i) + overlapAt(items, i + 1);
  const [was, lasts] = [item.lasts - beside, ends - from];
  if (lasts - beside < Math.max(Math.min(LEAST, was), was / 2)) return undefined;
  // A card that is shorter than it was has to be read all the same.
  if (what.kind === 'title' && lasts < Math.min(item.lasts, Math.max(opening(item), enoughOf(project, item.id) ?? 0)))
    return undefined;
  const { before, after } = footageAt(item, project.media);
  const [a, b] = [Math.max(from, -before), Math.min(ends, item.lasts + after)];
  if (a === from && b === ends) return { from, to: ends };
  if (!('speed' in what) || a >= b) return undefined;
  const speed = Math.floor(((b - a) * what.speed) / lasts);
  if (speed < Math.max(SPEEDS.least, what.speed * SLOWEST)) return undefined;
  // Its sound would be lower, or no longer go with it where that was taken off it.
  const apart = ({ what: its, at, lasts }: Item) => its.kind === 'sound' && its.media === what.media && at < endOf(item) && at + lasts > item.at; // prettier-ignore
  if (isHeard(project, item) || project.layers.some((layer) => layer.items.some(apart))) return undefined;
  return { from: a, to: b, speed };
}
/** An item that shows that, and begins and ends so many frames later. */
function refitted(item: Item, { from: a, to: b, speed }: Part, from: number, to: number): Item {
  const part = a || b !== item.lasts ? refit(item, a, b - a) : item;
  const { what } = item;
  if (speed === undefined || !('speed' in what)) return part;
  return {
    ...paced(part, what.speed / speed, item.lasts + to - from),
    at: item.at + from,
    what: { ...what, from: what.from + a * what.speed, speed },
  };
}

/** What lies over a shot goes on lying over it alone, moved no farther than it has to be. What lay over two is left where it is. */
function along(others: readonly Item[], was: readonly Item[], now: readonly Item[]): readonly Item[] {
  return others.map((one) => {
    const i = was.findIndex((its) => its.at <= one.at && endOf(its) >= endOf(one));
    const [old, its] = [was[i], now[i]];
    if (!old || !its || (old.at === its.at && old.lasts === its.lasts)) return one;
    const still = !('speed' in one.what);
    if (still && (one.lasts > its.lasts || (one.at === old.at && one.lasts === old.lasts)))
      return { ...lasting(one, its.lasts), at: its.at };
    const at = Math.max(its.at, Math.min(endOf(its) - one.lasts, one.at));
    return one.lasts > its.lasts || at === one.at ? one : { ...one, at };
  });
}

interface Way {
  /** How many cuts are on a change, and what that cost: how far they were moved. */
  readonly on: number;
  readonly cost: number;
  /** By how much each cut is moved, so far. */
  readonly by: readonly number[];
}
const better = (a: Way, b: Way | undefined) => !b || a.on > b.on || (a.on === b.on && a.cost < b.cost);

/** Moves as many cuts to changes as can be, by as little as can be, and others only to leave room for those. One that is on a change already stays there. */
export function fitToMusic(project: Project, { reach, heard }: Wish = USUAL_WISH): Fitted {
  const main = mainOf(project);
  const items = main?.items ?? [];
  const turns = turnsIn(project);
  const its = new Set(turns);
  const count = { on: 0, cuts: 0, heard: 0 };
  /** Those that have somewhere to go. */
  const could = new Set<number>();
  /** By how much each can be moved, by the item it leads to. */
  const step = Math.max(1, Math.floor(reach / STEPS));
  const others = Array.from({ length: STEPS }, (_, k) => [(k + 1) * step, -(k + 1) * step]).flat().filter((by) => Math.abs(by) <= reach); // prettier-ignore
  const choices = items.map((one, i): readonly number[] => {
    const before = items[i - 1];
    if (!before || endOf(before) < one.at) return [0];
    count.cuts++;
    const at = cutAt(items, i);
    if (its.has(at)) {
      count.on++;
      return [0];
    }
    const near = turns.map((turn) => turn - at).filter((by) => Math.abs(by) <= reach);
    if (!heard && [before, one].some((its) => isHeard(project, its)) && !goesOn(before, one)) {
      if (near.length) count.heard++;
      return [0];
    }
    if (near.length) could.add(i);
    return [...new Set([0, ...near.sort((a, b) => Math.abs(a) - Math.abs(b)).slice(0, MOST_TRIED), ...others])];
  });

  const isOn = (i: number, by: number) => by !== 0 && its.has(cutAt(items, i) + by);

  // From shot to shot, the best way to have come to each place that the cut after it can be at.
  let ways = new Map<number, Way>([[0, { on: 0, cost: 0, by: [0] }]]);
  items.forEach((_, i) => {
    const next = new Map<number, Way>();
    for (const to of choices[i + 1] ?? [0])
      for (const [from, way] of ways) {
        const done = partOf(project, items, i, from, to);
        if (!done) continue;
        const on = way.on + (isOn(i + 1, to) ? 1 : 0);
        const all = {
          on,
          cost: way.cost + Math.abs(to) + (done.speed === undefined ? 0 : SLOWER),
          by: [...way.by, to],
        };
        if (better(all, next.get(to))) next.set(to, all);
      }
    ways = next;
  });
  const by = ways.get(0)?.by ?? [];
  const gone = by.filter((one, i) => isOn(i, one));
  const none = { ...count, project, moved: 0, gave: 0, farthest: 0, slower: 0, slowest: 1, tight: could.size, turns: turns.length }; // prettier-ignore
  if (!main || !gone.length) return none;

  const parts = items.map((_, i) => partOf(project, items, i, by[i]!, by[i + 1]!)!);
  const now = items.map((item, i) => refitted(item, parts[i]!, by[i]!, by[i + 1]!));
  let next = put(project, { [main.id]: now });
  if (next === project) return none;
  for (const { id, kind, items: others } of project.layers) {
    if (kind !== 'picture' || id === main.id) continue;
    const moved = along(others, items, now);
    // Where there is no room for that they stay.
    if (moved.some((one, i) => one !== others[i])) next = put(next, { [id]: moved });
  }
  const paces = parts.flatMap(({ speed }, i) => (speed === undefined ? [] : [speed / (items[i]!.what as { speed: number }).speed])); // prettier-ignore
  return {
    ...none,
    project: next,
    moved: gone.length,
    gave: by.filter((one) => one).length - gone.length,
    farthest: Math.max(...gone.map(Math.abs)),
    slower: paces.length,
    slowest: Math.min(1, ...paces),
    tight: [...could].filter((i) => !by[i]).length,
  };
}

const many = (count: number, what: string) => `${count} ${what}${count === 1 ? '' : 's'}`;
/** What that comes to, a sentence each. */
export function fittedSaid({
  moved,
  gave,
  farthest,
  slower,
  slowest,
  on,
  cuts,
  heard,
  tight,
  turns,
}: Fitted): readonly string[] {
  if (!turns) return ['No change is marked in the music.'];
  if (!cuts) return ['There are no cuts yet: put one clip after another.'];
  const left = cuts - moved - gave - on - heard - tight;
  return [
    moved
      ? `${many(moved, 'cut')} ${moved === 1 ? 'goes' : 'go'} to ${moved === 1 ? 'a change' : 'changes'} in the music, ${moved === 1 ? 'by' : 'none by more than'} ${(farthest / RATE).toFixed(1)} s.` // prettier-ignore
      : on === cuts ? 'Every cut is on a change already.' : 'No cut can be moved to a change like this.', // prettier-ignore
    ...(gave
      ? [
          `${many(gave, 'other cut')} ${gave === 1 ? 'moves' : 'move'} too, to leave room for ${moved === 1 ? 'it' : 'those'}.`,
        ]
      : []),
    ...(slower ? [`${many(slower, 'clip')} ${slower === 1 ? 'goes' : 'go'} slower, at ${Math.round(slowest * 100)}%${slower === 1 ? '' : ' or more'} of the speed, as there is no more to show.`] : []), // prettier-ignore
    ...(on && on < cuts ? [`${many(on, 'cut')} ${on === 1 ? 'is' : 'are'} on one already.`] : []),
    ...(heard ? [`${many(heard, 'cut')} ${heard === 1 ? 'stays' : 'stay'}, beside a clip with sound of its own.`] : []),
    ...(tight ? [`${many(tight, 'cut')} ${tight === 1 ? 'stays' : 'stay'}, as a shot would be too short or has no more to show.`] : []), // prettier-ignore
    ...(left ? [`${many(left, 'cut')} ${left === 1 ? 'has' : 'have'} no change near enough.`] : []),
    ...(moved ? ['The video stays as long as it is, and nothing that is heard on its own layer moves.'] : []),
  ];
}
