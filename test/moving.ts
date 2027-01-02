/**
 * How items move and how their effects change, at random, for the fuzzer, with what ought to be true of each edit alone. What
 * goes all through an item is told here by its points, and stretched here, the long way round.
 */
import { isDeepStrictEqual as same } from 'node:util';
import * as motion from '../src/core/motion';
import { findItem, setEffects } from '../src/core/edits';
import type { Effect, FrameId, Item, Mark, Place, Project, Zoom } from '../src/core/project';
import { valueAt, type Point, type Varying } from '../src/core/varying';
import { between, oneOf, type Random } from './random';
import { lies } from './rules';
import type { Done } from './tools';

/** The names of all of them, which are to have been done often. */
export const MOVING = [
  'movement',
  'coming',
  'addPoint',
  'removePoint',
  'movePoints',
  'ease',
  'placedAt',
  'laid',
  'effectAt',
];

// What becomes of points as an item gets another length.

/** An item with something else done to each number in it that can vary. */
function mapped(item: Item, go: (one: Varying) => Varying): Item {
  const place = (from: Place): Place => ({ x: go(from.x), y: go(from.y), size: go(from.size), turn: go(from.turn) });
  const shapes = Object.entries(item.shapes ?? {}).map(([shape, own]) => [shape, { ...own, place: place(own.place) }]);
  const effect = ({ id, settings, strength }: Effect): Effect => ({ id, settings: Object.fromEntries(Object.entries(settings).map(([key, one]) => [key, go(one)])), strength: go(strength) }); // prettier-ignore
  return {
    ...item,
    ...{ place: place(item.place), opacity: go(item.opacity), volume: go(item.volume) },
    effects: item.effects.map(effect),
    ...(item.shapes ? { shapes: Object.fromEntries(shapes) as NonNullable<Item['shapes']> } : {}),
    ...(item.zooms ? { zooms: gone(item.zooms, go) } : {}),
    ...(item.marks ? { marks: gone(item.marks, go, true) } : {}),
    ...(item.recordings ? { recordings: item.recordings.map(({ zooms, marks, ...one }) => ({ ...one, ...(zooms ? { zooms: gone(zooms, go) } : {}), ...(marks ? { marks: gone(marks, go, true) } : {}) })) } : {}), // prettier-ignore
  };
}
/** Zooms with each of their ends where a point there would be. One that would begin before the last is over is gone, which marks are not. */
function gone<T extends Zoom | Mark>(
  zooms: readonly T[],
  go: (one: Varying) => Varying,
  together = false,
): readonly T[] {
  const to = (at: number) => pointsOf(go([{ at, value: 1, ease: 'hold' }]))[0]!.at;
  let free = -Infinity;
  return zooms.flatMap((one) => {
    const [from, until] = [to(one.at), to(one.at + one.lasts)];
    if (from < free && !together) return [];
    free = Math.max(from + 1, until);
    return [{ ...one, at: from, lasts: free - from }];
  });
}
/** Every point at another frame. Of two that come to one there is only the later. */
function at(one: readonly Point[], to: (at: number) => number): Varying {
  const all = new Map<number, Point>();
  for (const point of one) all.set(to(point.at) + 0, { ...point, at: to(point.at) + 0 });
  return [...all.values()];
}
/** What has points from the first frame to the one after the last goes all through, and any other by `rest`. */
const over = (was: number, is: number, rest: (one: readonly Point[]) => Varying) => (one: Varying) => {
  if (typeof one === 'number') return one;
  const all = one.length > 1 && one[0]!.at === 0 && one[one.length - 1]!.at === was && !!one[one.length - 1]!.ends;
  return all ? at(one, (frame) => Math.round(frame * (is / was))) : rest(one);
};
/** An item as it ought to be with its end somewhere else. */
export const longer = (item: Item, lasts: number): Item => ({ ...mapped(item, over(item.lasts, lasts, (one) => one)), lasts }); // prettier-ignore
/** What varies in it as it ought to be with its start so many frames later. */
export const later = (item: Item, by: number): Item =>
  mapped(
    item,
    over(item.lasts, item.lasts - by, (one) => at(one, (frame) => frame - by)),
  );
/** And as it is gone through in `by` of the time, where a point at a frame there is goes to one that there is. */
export const quicker = (item: Item, lasts: number, by: number): Item =>
  mapped(
    item,
    over(item.lasts, lasts, (one) =>
      at(one, (frame) => {
        const to = Math.round(frame * by);
        return frame < item.lasts && to >= lasts ? lasts - 1 : to;
      }),
    ),
  );
const VARIED = ['place', 'opacity', 'volume', 'effects', 'shapes', 'zooms', 'marks', 'recordings'] as const;
/** Whether all that varies in one is as in the other. */
export const variesAs = (one: Item, other: Item): boolean => VARIED.every((key) => same(one[key], other[key]));

// The edits.

const KINDS = ['still', 'in', 'out', 'left', 'right', 'up', 'down', 'own'] as const;
const PLACED = ['x', 'y', 'size', 'turn'] as const;
const LIMITS = { x: [-2, 3], y: [-2, 3], size: [0.01, 10], turn: [-3600, 3600], opacity: [0, 1], strength: [0, 1] };
const within = (value: number, [least, most]: readonly number[]) => Math.min(most!, Math.max(least!, value));
const close = (a: number, b: number) => Math.abs(a - b) < 1e-4;
const pointsOf = (one: Varying) => (typeof one === 'number' ? [] : one);

/** All that goes together: where it is in a shape with how solid it is, or one effect. */
function numbersOf(item: Item, track: motion.Track, frame: FrameId): Record<string, Varying> {
  if (track === 'place') return { ...(item.shapes?.[frame] ?? item).place, opacity: item.opacity };
  const effect = item.effects[track];
  return effect ? { ...effect.settings, ' strength': effect.strength } : {};
}
const framesOf = (all: Record<string, Varying>) => Object.values(all).flatMap((one) => pointsOf(one).map(({ at }) => at)); // prettier-ignore
/** At which frames a number is to stay as it was: at its own points, or at those of its track where it has none yet. */
const pointsBy = (one: Varying | undefined, all: Record<string, Varying>) =>
  framesOf(typeof one === 'object' ? { one } : all);
/** An item with nothing in it of a track, to tell whether anything else was changed. */
function bare(item: Item, track: motion.Track, frame: FrameId, alone = false): unknown {
  if (track !== 'place') return { ...item, effects: item.effects.map((one, i) => (i === track ? 0 : one)) };
  if (!alone && !item.shapes?.[frame]) return { ...item, place: 0, fit: 0, opacity: 0 };
  const rest = Object.entries(item.shapes ?? {}).filter(([shape]) => shape !== frame);
  return { ...item, opacity: 0, shapes: rest };
}

export function useMotion(project: Project, items: readonly Item[], random: Random): Done {
  const { frame } = project;
  const pictures = items.filter(({ what }) => what.kind !== 'sound');
  const pointed = pictures.filter((one) => motion.allMarks(one, frame).length);
  const moved = pictures.filter((one) => framesOf(numbersOf(one, 'place', frame)).length || one.effects.length);
  // What has points already is where most can go wrong. A sound has none of this, and is tried all the same.
  const from =
    pointed.length && random() < 0.6
      ? pointed
      : moved.length && random() < 0.7
        ? moved
        : pictures.length && random() < 0.95
          ? pictures
          : items;
  const item = oneOf(random, from);
  const { id, lasts } = item;
  const line = oneOf(random, [item.at, item.at + lasts - 1, item.at + between(random, -20, lasts + 20), item.at + between(random, 0, lasts - 1)]); // prettier-ignore
  const into = Math.min(lasts - 1, Math.max(0, line - item.at));
  const now = (next: Project) => findItem(next, id)!.item;
  if (!item.effects.length && random() < 0.4) {
    const radius = [0, 1, 2].map((i): Point => ({ at: i * 13 - 5, value: random(), ease: oneOf(random, ['straight', 'soft', 'hold']) })); // prettier-ignore
    const effects: Effect[] = [{ id: 'Blur', settings: { radius: random() < 0.3 ? radius : 0.4 }, strength: random() }, { id: 'Grain', settings: {}, strength: 1 }]; // prettier-ignore
    const next = setEffects(project, id, effects);
    return { name: `effects of ${id}`, next, check: () => (same(now(next), { ...item, effects }) ? undefined : 'it is not as it was told to') }; // prettier-ignore
  }
  const tracks = ['place', 'place', ...item.effects.keys(), ...(random() < 0.05 ? [7] : [])] as const;
  const marked = tracks.filter((track) => motion.marksOf(item, track, frame).length);
  const track = oneOf(random, marked.length && random() < 0.7 ? marked : tracks);
  const was = numbersOf(item, track, frame);
  const marks = motion.marksOf(item, track, frame).map((mark) => mark.at);
  const mark = marks.length && random() < 0.85 ? oneOf(random, marks) : between(random, -5, lasts + 5);
  const ready = motion.movementOf(item, frame);
  const all = Array.from({ length: Math.ceil(lasts / 5) }, (_, i) => i * 5).concat(lasts - 1);
  /** That nothing else was changed, neither of another item nor of this. */
  const only = (next: Project, track: motion.Track, alone = false): string | undefined => {
    const rest = (from: Project) => from.layers.map((layer) => ({ ...layer, items: layer.items.map((one) => (one.id === id ? bare(one, track, frame, alone) : one)) })); // prettier-ignore
    return same(rest(project), rest(next)) && same({ ...project, layers: 0 }, { ...next, layers: 0 }) ? undefined : 'something else was changed'; // prettier-ignore
  };
  /** That each number of a track is what it is said to be. */
  const each = (next: Project, to: (one: Varying, key: string) => Varying) => {
    const its = numbersOf(now(next), track, frame);
    for (const key of new Set([...Object.keys(was), ...Object.keys(its)]))
      if (!same(its[key], to(was[key]!, key))) return `${key} is ${JSON.stringify(its[key])}, and not as it ought to be`; // prettier-ignore
    return undefined;
  };
  /** The first of these frames at which a track is not worth what it was. */
  const differs = (
    next: Project,
    frames: readonly number[],
    usual: Record<string, number> = {},
    track_ = track,
    made = false,
  ) => {
    // Those out of sight are gone from it then, and it is as it was at all that is seen but the last.
    if (made)
      frames =
        into < lasts - 1 && !Object.values(was).some((one) => pointsOf(one).some(({ ease }) => ease !== 'straight'))
          ? [into]
          : [];
    const [a, b] = [numbersOf(item, track_, frame), numbersOf(now(next), track_, frame)];
    for (const key of Object.keys(b))
      for (const at of [...frames, ...(made ? [] : pointsBy(a[key], a))]) {
        const [is, before] = [valueAt(b[key]!, at), valueAt(a[key] ?? usual[key]!, at)];
        // As it comes to its end a frame sooner, it may be as far on as it was a frame later, and no farther.
        const all = pointsOf(a[key] ?? 0).map(({ value }) => value);
        const step = made && all.length ? (Math.max(...all) - Math.min(...all)) / (lasts - 1) : 0;
        if (!close(is, before) && Math.abs(is - before) > step) return `${key} is another at ${at} of it`;
      }
    return undefined;
  };
  const heard = item.what.kind === 'sound';
  // Where there is no point most of the time one is put there, and where there is, something is done to it.
  const onPoints = ['removePoint', 'movePoints', 'movePoints', 'ease', 'ease'];
  const asked = marks.length ? [...MOVING, ...onPoints] : random() < 0.1 ? MOVING : [...MOVING.filter((name) => !onPoints.includes(name)), 'addPoint', 'addPoint']; // prettier-ignore
  switch (oneOf(random, asked)) {
    case 'movement': {
      const kind = oneOf(random, KINDS);
      const by = oneOf(random, [undefined, undefined, 0.02, 0.3, 1, -1, 5, random(), NaN]);
      const next = motion.setMovement(project, id, kind, line, by);
      const check = () => {
        if (Number.isNaN(by)) return 'it goes as far as no number';
        const far = within(by ?? ready.by, [0.02, 1]);
        if (heard) return 'a sound moves';
        const still = (one: Item) => ({ ...one, place: 0, opacity: 0, shapes: 0 });
        const [{ shapes }, { opacity, shapes: its }] = [item, now(next)];
        if (!same(still(item), still(now(next))) || !same(Object.keys(shapes ?? {}), Object.keys(its ?? {}))) return 'more was changed than where it is'; // prettier-ignore
        if (kind === 'own') {
          if (ready.kind === 'still') return differs(next, all, {}, 'place');
          const [from, to] = [numbersOf(item, 'place', frame), numbersOf(now(next), 'place', frame)];
          for (const key of Object.keys(from)) {
            // A piece of what goes all through ends where it is seen to.
            const [first, last] = [pointsOf(from[key]!)[0], pointsOf(from[key]!).at(-1)];
            const end = first?.at === 0 && last?.ends && last.at === lasts ? lasts : lasts - 1;
            if (lasts > 1 && !close(valueAt(to[key]!, lasts - 1), valueAt(from[key]!, end))) return `${key} does not get to its end`; // prettier-ignore
            if (!close(valueAt(to[key]!, 0), valueAt(from[key]!, 0))) return `${key} begins somewhere else`;
          }
          return motion.marksOf(now(next), 'place', frame).length ? undefined : 'it has no points';
        }
        // One that somebody put points in keeps them, but for that on show, and so does how solid it is.
        const on = item.shapes?.[frame] ? frame : undefined;
        const kept = (shape: FrameId | undefined) =>
          shape !== on && motion.movementOf({ ...item, opacity: 1, ...(shape ? {} : { shapes: undefined! }) }, shape ?? frame).kind === 'own'; // prettier-ignore
        const names = [undefined, ...Object.keys(its ?? {})] as (FrameId | undefined)[];
        if (names.some((shape) => kept(shape) && !same(shape ? its![shape]!.place : now(next).place, shape ? shapes![shape]!.place : item.place))) return 'the points of another shape were changed'; // prettier-ignore
        const left = kind !== 'still' && names.some(kept);
        if (!same(opacity, left ? item.opacity : valueAt(item.opacity, into))) return 'it is not as solid as it was';
        for (const shape of names.filter((one) => !kept(one))) {
          const of = (one: Item) => (shape ? one.shapes![shape]! : one).place;
          const [before, after] = [of(item), of(now(next))];
          const when = (at: number) => Object.fromEntries(PLACED.map((key) => [key, valueAt(after[key], at)])) as Record<keyof Place, number>; // prettier-ignore
          const [first, last] = [when(0), when(lasts)];
          // At the limits of where and how large a thing can be it goes no farther.
          if ([first, last].some((one) => PLACED.some((key) => one[key] === LIMITS[key][0] || one[key] === LIMITS[key][1]))) continue; // prettier-ignore
          if (!close(first.turn, last.turn)) return 'it turns';
          const ways = { still: [0, 0, 1], in: [0, 0, 1 + far], out: [0, 0, 1 / (1 + far)], left: [-far, 0, 1], right: [far, 0, 1], up: [0, -far, 1], down: [0, far, 1] } as const; // prettier-ignore
          const [x, y, size] = ways[kind];
          for (const at of all) {
            const [part, one] = [at / lasts, when(at)];
            const grown = first.size * (1 + (size - 1) * part);
            if (!close(one.x, first.x + x * part) || !close(one.y, first.y + y * part)) return `it is somewhere else at ${at} of it`; // prettier-ignore
            if (Math.abs(one.size / grown - 1) > 2e-3)
              return `it is ${one.size} large at ${at} of it, and not ${grown}`;
          }
          // Where it stood still, or by its own points at the line, it is in the middle of going, and least large.
          const how = motion.movementOf({ ...item, opacity: 1 }, shape ?? 'wide').kind;
          const own = PLACED.some((key) => typeof before[key] !== 'number');
          if (own && (how !== 'own' || (!shape && item.shapes?.wide))) continue;
          const stood = (key: keyof Place) => valueAt(before[key], into);
          const least = kind === 'in' || kind === 'out' || kind === 'still' ? stood('size') : stood('size') * (1 + far);
          if (!close((first.x + last.x) / 2, stood('x')) || !close((first.y + last.y) / 2, stood('y')) || !close(first.turn, stood('turn'))) return 'it does not go about where it was'; // prettier-ignore
          if (!close(Math.min(first.size, last.size), least)) return 'it is not as large as it was';
        }
        return undefined;
      };
      return { name: `movement of ${id} ${kind} ${by} at ${line}`, next, check };
    }
    case 'coming': {
      const i = track === 'place' ? 0 : track;
      const kind = oneOf(random, ['steady', 'on', 'off', 'both', 'own'] as const);
      const next = motion.setComing(project, id, i, kind, line);
      const check = () => {
        const wrong = only(next, i);
        if (wrong) return wrong;
        const [before, after] = [item.effects[i]!, now(next).effects[i]!];
        const strong = (at: number) => valueAt(after.strength, at);
        const steady = typeof before.strength === 'number';
        const most = Math.max(...(typeof before.strength === 'number' ? [before.strength] : before.strength.map(({ value }) => value))) || 1; // prettier-ignore
        if (kind === 'own') {
          if (steady) return differs(next, all, {}, i);
          // What goes all through it has come there by its last frame. One that was cut has only come as far as it had.
          const its = pointsOf(before.strength);
          const end = valueAt(before.strength, its[0]?.at === 0 && its.at(-1)!.at === lasts ? lasts : lasts - 1);
          return lasts < 2 || close(strong(lasts - 1), end) ? undefined : 'it does not get to its end';
        }
        for (const [key, one] of Object.entries(after.settings))
          if (one !== valueAt(before.settings[key]!, into)) return `${key} is not as it was at the line`;
        const quarter = Math.max(1, Math.round(lasts / 4));
        for (const at of all) {
          const part = Math.min(at, lasts - at) / quarter;
          const gentle = part >= 1 ? 1 : part * part * (3 - 2 * part);
          const to = { steady: 1, on: at / lasts, off: 1 - at / lasts, both: gentle }[kind] * most;
          if (!close(strong(at), kind === 'steady' && steady ? before.strength : to)) return `it is ${strong(at)} strong at ${at} of it, and not ${to}`; // prettier-ignore
        }
        return undefined;
      };
      return { name: `coming of ${id} ${i} ${kind} at ${line}`, next, check };
    }
    case 'addPoint': {
      // What is ready-made comes to its end a frame sooner, as the points of somebody.
      const made = Object.values(was).some((one) => pointsOf(one).at(-1)?.ends);
      const next = motion.addPoint(project, id, track, line);
      const check = () => {
        const soft = Object.values(was).some((one) => pointsOf(one).some(({ ease }) => ease === 'soft'));
        const there = motion.marksOf(now(next), track, frame).some(({ at }) => at === into);
        if (!there) return `there is no point at ${into} of it`;
        return only(next, track) ?? differs(next, made ? [] : [into, ...(soft ? [] : all)], {}, track, made);
      };
      return { name: `addPoint to ${id} ${track} at ${line}`, next, check };
    }
    case 'removePoint': {
      const next = motion.removePoint(project, id, track, mark);
      const without = (one: Varying) => {
        const left = pointsOf(one).filter(({ at }) => at !== mark);
        return typeof one === 'number' ? one : left.length ? left : one[0]!.value;
      };
      return { name: `removePoint of ${id} ${track} at ${mark}`, next, check: () => only(next, track) ?? each(next, without) }; // prettier-ignore
    }
    case 'movePoints': {
      const to = oneOf(random, [between(random, 0, lasts - 1), between(random, 0, lasts - 1), mark + 1, oneOf(random, [-1, lasts, 2.5, NaN])]); // prettier-ignore
      const next = motion.movePoints(project, id, mark, to);
      const check = () => {
        if (!(to >= 0 && to < lasts && Number.isInteger(to))) return 'it was moved to where there is nothing';
        for (const one of ['place', ...item.effects.keys()] as const) {
          const goes = motion.marksOf(item, one, frame).some(({ at }) => at === mark);
          const its = numbersOf(now(next), one, frame);
          for (const [key, before] of Object.entries(numbersOf(item, one, frame))) {
            const moved = pointsOf(before).map((point) => (goes && point.at === mark ? { ...point, at: to } : point));
            if (!same(its[key], typeof before === 'number' ? before : moved.sort((a, b) => a.at - b.at))) return `${key} is not as it ought to be`; // prettier-ignore
          }
        }
        const rest = (one: Item) => ({ ...one, effects: one.effects.map(({ id }) => id) });
        const before = { ...project, layers: project.layers.map((layer) => ({ ...layer, items: layer.items.map((one) => (one.id === id ? { ...one, effects: now(next).effects } : one)) })) }; // prettier-ignore
        return same(rest(item).effects, rest(now(next)).effects) && same(bareIn(before), bareIn(next)) ? undefined : 'something else was changed'; // prettier-ignore
      };
      const bareIn = (from: Project) => from.layers.flatMap(({ items }) => items.map((one) => (one.id === id ? bare(one, 'place', frame) : one))); // prettier-ignore
      return { name: `movePoints of ${id} from ${mark} to ${to}`, next, check };
    }
    case 'ease': {
      const ease = oneOf(random, ['straight', 'soft', 'hold'] as const);
      const next = motion.setEase(project, id, track, mark, ease);
      const eased = (one: Varying) => typeof one === 'number' ? one : one.map((point) => (point.at === mark ? { ...point, ease } : point)); // prettier-ignore
      return { name: `ease of ${id} ${track} at ${mark} ${ease}`, next, check: () => only(next, track) ?? each(next, eased) }; // prettier-ignore
    }
    case 'placedAt': {
      const value = () => (random() < 0.05 ? oneOf(random, [NaN, 99, -Infinity]) : random() * 2);
      const some = ([...PLACED, 'opacity'] as const).filter(() => random() < 0.35);
      const changes = Object.fromEntries(some.map((key) => [key, value()])) as Partial<Record<keyof Place | 'opacity', number>>; // prettier-ignore
      const alone = random() < 0.3;
      const next = motion.placedAt(project, id, changes, alone, line);
      const check = () => {
        if (Object.values(changes).some((one) => !Number.isFinite(one))) return 'it was put at no number';
        // A sound is in no place, and whatever is said of that is only kept.
        const other = only(next, 'place', alone && !heard);
        if (heard) return other;
        if (other) return other;
        const [before, after] = [numbersOf(item, 'place', frame), numbersOf(now(next), 'place', frame)];
        for (const key of [...PLACED, 'opacity'] as const) {
          const [one, its, asked] = [before[key]!, after[key]!, changes[key]];
          if (asked === undefined) {
            // By points of its own, there is one of all that varies where one of anything is put.
            const put = ready.kind === 'own' && typeof one !== 'number' && close(valueAt(one, into), valueAt(its, into)) && !one.some(({ at }) => at === into); // prettier-ignore
            const left = put ? pointsOf(its).filter(({ at }) => at !== into) : its;
            if (!same(one, left)) return `${key} was changed, which nobody asked for`;
            continue;
          }
          const to = within(asked, LIMITS[key]);
          if (ready.kind === 'own') {
            if (!close(valueAt(its, into), to)) return `${key} is not ${to} at ${into} of it`;
            const wrong = pointsBy(one, before).find((at) => at !== into && !close(valueAt(one, at), valueAt(its, at)));
            if (wrong !== undefined) return `${key} is another at ${wrong} of it`;
          } else if (typeof one === 'number') {
            if (its !== to) return `${key} is not ${to}`;
          } else {
            const was = valueAt(one, into);
            for (const at of [0, lasts]) {
              const goes = within(key === 'size' ? (valueAt(one, at) * asked) / was : valueAt(one, at) + asked - was, LIMITS[key]); // prettier-ignore
              if (!close(valueAt(its, at), goes)) return `${key} is not ${goes} at ${at} of it`;
            }
          }
        }
        return undefined;
      };
      return { name: `placedAt ${id} ${JSON.stringify(changes)} at ${line} ${alone ? 'alone' : ''}`, next, check };
    }
    case 'laid': {
      const fit = oneOf(random, ['whole', 'fill', 'cover'] as const);
      const alone = random() < 0.3;
      const next = motion.laid(project, id, fit, alone, line);
      const check = () => {
        const how = lies(now(next), item.at + into, frame) as unknown as Record<string, number | string>;
        if (how.fit !== fit) return 'it does not lie as it was told to';
        const still = ready.kind === 'still' || ready.kind === 'own';
        if (still && !same([how.x, how.y, how.size, how.turn], [0.5, 0.5, 1, 0])) return 'it is not in the middle';
        for (const at of still ? [] : all) {
          const { x, y, size } = lies(now(next), item.at + at, frame) as unknown as Record<string, number>;
          if ([x!, y!].some((middle) => Math.abs(middle - 0.5) > size! / 2 - 0.5 + 1e-5)) return `it leaves some of the frame at ${at} of it`; // prettier-ignore
        }
        return only(next, 'place', alone) ?? ([into, ...pointsOf(item.opacity).map(({ at }) => at)].every((at) => close(valueAt(now(next).opacity, at), valueAt(item.opacity, at))) ? undefined : 'it is not as solid'); // prettier-ignore
      };
      return { name: `laid ${id} ${fit} at ${line} ${alone ? 'alone' : ''}`, next, check };
    }
    default: {
      const i = track === 'place' ? 0 : track;
      const value = () => (random() < 0.05 ? oneOf(random, [NaN, Infinity]) : random() * 1.4 - 0.2);
      const settings = Object.fromEntries(['radius', 'soft'].filter(() => random() < 0.4).map((key) => [key, value()]));
      const changes = { settings, ...(random() < 0.5 ? { strength: value() } : {}) };
      const usual = { radius: 0.3, soft: 1 };
      const next = motion.effectAt(project, id, i, changes, usual, line);
      const check = () => {
        const asked = [...Object.values(settings), ...('strength' in changes ? [changes.strength!] : [])];
        if (!asked.every(Number.isFinite)) return 'it was set to no number';
        const other = only(next, i);
        if (other) return other;
        const effect = item.effects[i]!;
        const [before, after] = [numbersOf(item, i, frame), numbersOf(now(next), i, frame)];
        const { kind } = motion.comingOf(effect);
        for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
          const strong = key === ' strength';
          const [its, one] = [after[key]!, before[key]];
          const to = strong ? changes.strength : settings[key];
          if (to === undefined) {
            const put = kind === 'own' && one !== undefined && typeof one !== 'number' && close(valueAt(one, into), valueAt(its, into)) && !one.some(({ at }) => at === into); // prettier-ignore
            const left = put ? pointsOf(its).filter(({ at }) => at !== into) : its;
            if (!same(left, one)) return `${key} was changed, which nobody asked for`;
          } else if (kind === 'own') {
            if (!close(valueAt(its, into), strong ? within(to, [0, 1]) : to))
              return `${key} is not ${to} at ${into} of it`;
            const wrong = pointsBy(one, before).find((at) => at !== into && !close(valueAt(its, at), valueAt(one ?? usual[key as 'soft'], at))); // prettier-ignore
            if (wrong !== undefined) return `${key} is another at ${wrong} of it`;
          } else if (!strong || kind === 'steady') {
            if (its !== (strong ? within(to, [0, 1]) : to)) return `${key} is not ${to} all through`;
          } else {
            const how = motion.comingOf(now(next).effects[i]!);
            if (how.kind !== kind || !close(how.most, within(to, [0.01, 1]))) return `it goes ${how.kind} up to ${how.most}`; // prettier-ignore
          }
        }
        return undefined;
      };
      return { name: `effectAt ${id} ${i} ${JSON.stringify(changes)} at ${line}`, next, check };
    }
  }
}
