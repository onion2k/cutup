/**
 * How an item moves and how its effects change as it plays. All of it is points, as `varying.ts` has them: a ready-made
 * movement is no more than points that go all through the item, which is what it is known by. Whoever puts points of their own
 * has them on what goes together: where an item is and how solid, or one effect. All that varies in one of those has its points at
 * the same moments, so that a point is one thing to add, to move and to take out.
 */
import { findItem, limited, put, setEffects, type Change } from './edits';
import type { Effect, Fit, FrameId, Item, Own, Place, Project } from './project';
import { placed, placeIn } from './shapes';
import { through, valueAt, type Point, type Varying } from './varying';

export type Movement = 'still' | 'in' | 'out' | 'left' | 'right' | 'up' | 'down' | 'own';
export type Coming = 'steady' | 'on' | 'off' | 'both' | 'own';
/** Where it is with how solid it is, or one of its effects by its number. */
export type Track = 'place' | number;
type Ease = Point['ease'];
type Tracks = Readonly<Record<string, Varying>>;

/** How much larger a picture gets, or how far it goes, in parts of the frame. */
export const FAR = { least: 0.02, most: 1, usual: 0.15 } as const;
/** How strong an effect that comes on is at least, or it could not be told from one that goes. */
const LEAST = 0.01;
const PLACED = ['x', 'y', 'size', 'turn'] as const;
/** Without what is lost in a sum, or there and back again would not be as it was. */
const near = (value: number) => Math.round(value * 1e6) / 1e6 + 0;
const alike = (a: number, b: number) => Math.abs(a - b) < 1e-4;
const varies = (one: Varying): one is readonly Point[] => typeof one !== 'number';
const whole = (from: number, to: number, lasts: number): Varying => [
  { at: 0, value: near(from), ease: 'straight' },
  { at: lasts, value: near(to), ease: 'straight', ends: true },
];
/** Whether it is ready-made, or what a cut left of that. */
const isMade = (one: Varying): one is readonly Point[] => varies(one) && !!one.at(-1)!.ends;
/** The first and the last of what goes straight on, ready-made. */
const endsOf = (one: Varying): readonly [number, number] | undefined =>
  isMade(one) && one.length === 2 && one[0]!.ease === 'straight' ? [one[0]!.value, one[1]!.value] : undefined;

interface Moves {
  readonly kind: Movement;
  /** How far, by `FAR`. */
  readonly by: number;
  /** Where it would be if it stood still. */
  readonly place: Place;
}
const still = (place: Place): Moves => ({ kind: 'still', by: FAR.usual, place });
function movesOf(place: Place): Moves {
  const { x, y, size } = place;
  const moving = PLACED.filter((key) => varies(place[key]));
  if (!moving.length) return still(place);
  const [key] = moving;
  const ends = moving.length === 1 && key !== 'turn' ? endsOf(place[key!]) : undefined;
  if (ends && key === 'size' && !alike(...ends)) {
    const [small, large] = [Math.min(...ends), Math.max(...ends)];
    return { kind: ends[0] < ends[1] ? 'in' : 'out', by: near(large / small - 1), place: { ...place, size: small } };
  }
  if (ends && key !== 'size' && !alike(...ends)) {
    const by = near(Math.abs(ends[1] - ends[0]));
    const middle = near((ends[0] + ends[1]) / 2);
    const kind = key === 'x' ? (ends[0] > ends[1] ? 'left' : 'right') : ends[0] > ends[1] ? 'up' : 'down';
    return { kind, by, place: { ...place, size: near((size as number) / (1 + by)), [key === 'x' ? 'x' : 'y']: middle } }; // prettier-ignore
  }
  return { kind: 'own', by: FAR.usual, place: { ...place, x, y, size } };
}
/** How it moves in a shape, and how far. */
export function movementOf(item: Item, frame: FrameId): Pick<Moves, 'kind' | 'by'> {
  const { kind, by } = movesOf(placeIn(item, frame).place);
  // How solid it is goes for every shape, and points of it put in another are no reason for this one to be told otherwise.
  return kind === 'still' && varies(item.opacity) ? { kind: 'own', by } : { kind, by };
}

/** A place that moves so. It is larger by as much as it goes, or what is beside the picture would come in sight. */
function moving(place: Place, kind: Movement, by: number, lasts: number): Place {
  const [x, y, size] = [place.x, place.y, place.size] as [number, number, number];
  const larger = near(size * (1 + by));
  switch (kind) {
    case 'in':
      return { ...place, size: whole(size, larger, lasts) };
    case 'out':
      return { ...place, size: whole(larger, size, lasts) };
    case 'left':
      return { ...place, size: larger, x: whole(x + by / 2, x - by / 2, lasts) };
    case 'right':
      return { ...place, size: larger, x: whole(x - by / 2, x + by / 2, lasts) };
    case 'up':
      return { ...place, size: larger, y: whole(y + by / 2, y - by / 2, lasts) };
    case 'down':
      return { ...place, size: larger, y: whole(y - by / 2, y + by / 2, lasts) };
    case 'still':
    case 'own':
      return place;
  }
}
/**
 * What was ready-made, as points that are all at frames there are, where they can be gone to and moved. What a cut left out of
 * sight has one in its place at the edge.
 */
const within = (one: Varying, lasts: number): Varying => {
  if (!isMade(one)) return one;
  const ease = one[0]!.ease;
  const last = through(one, lasts) ? one.at(-1)!.value : near(valueAt(one, lasts - 1));
  const all = one.filter(({ at }) => at > 0 && at < lasts - 1).map(({ at, value, ease }) => ({ at, value, ease }));
  const first = { at: 0, value: near(valueAt(one, 0)), ease };
  return lasts > 1 ? [first, ...all, { at: lasts - 1, value: last, ease }] : [first];
};
const pictureOf = (project: Project, id: string) => {
  const found = findItem(project, id);
  return found?.layer.kind === 'picture' ? found : undefined;
};
const swapped = (project: Project, item: Item): Project => {
  const { layer, items } = findItem(project, item.id)!;
  return put(project, { [layer.id]: items.map((one) => (one.id === item.id ? item : one)) });
};
/** The very same project where nothing came of it, or there would be a step back to nowhere. */
const other = (project: Project, next: Project): Project =>
  JSON.stringify(next.layers) === JSON.stringify(project.layers) ? project : next;

/**
 * Has an item move so all through itself, in every shape but one that has points of its own, from where it is in each. What moved by points of its own stands
 * as it does at this frame of the video. With `own` what it does already is there as points, or there is a first one.
 */
export function setMovement(project: Project, id: string, kind: Movement, line: number, by?: number): Project {
  const found = pictureOf(project, id);
  if (!found || (by !== undefined && !Number.isFinite(by))) return project;
  const { item } = found;
  const { lasts } = item;
  const into = intoOf(item, line);
  const was = movementOf(item, project.frame);
  if (kind === 'own' && was.kind === 'own') return project;
  if (kind === 'own' && was.kind === 'still') return addPoint(project, id, 'place', line);
  const far = Math.max(FAR.least, Math.min(FAR.most, by ?? was.by));
  const to = (own: Own): Own => {
    const { place } = own;
    if (kind === 'own') return { ...own, place: eachOf(place, (one) => within(one, lasts)) };
    const moves = movesOf(place);
    const stands = moves.kind === 'own' ? eachOf(place, (one) => valueAt(one, into)) : moves.place;
    const next = moving(stands, kind, far, lasts);
    // At the limits of how large a thing can be it goes no farther.
    return { ...own, place: eachOf(next, (one, key) => limited(one, key) ?? one) };
  };
  const { place, opacity } = item;
  // Another shape in which it goes by points of its own keeps them, and only what is on show is made into points.
  const on = item.shapes?.[project.frame] ? project.frame : undefined;
  const stays = (shape: string | undefined, { place }: Own) =>
    shape !== on && (kind === 'own' || movesOf(place).kind === 'own');
  const goes = (shape: string | undefined, own: Own) => (stays(shape, own) ? own : to(own));
  const shapes = Object.entries(item.shapes ?? {}).map(([shape, own]) => [shape, goes(shape, own)] as const);
  const every = { place: goes(undefined, { place }).place, ...(shapes.length ? { shapes: Object.fromEntries(shapes) } : {}) }; // prettier-ignore
  // Points of how solid it is go with those that are left, but where it is to stand still here. What is ready-made is asked of
  // how it was before, as at the limit of how large a thing can be it does not look like that any more.
  const solid = stays(undefined, item) || Object.entries(item.shapes ?? {}).some(([shape, own]) => stays(shape, own));
  return other(project, swapped(project, {
    ...item,
    ...every,
    opacity: kind === 'own' || (kind !== 'still' && solid) ? opacity : valueAt(opacity, into),
  })); // prettier-ignore
}
const eachOf = ({ x, y, size, turn }: Place, go: (one: Varying, key: keyof Place) => Varying): Place => ({
  ...{ x: go(x, 'x'), y: go(y, 'y'), size: go(size, 'size'), turn: go(turn, 'turn') },
});
/** Which of its frames is shown at one of the video, or the nearest it has. */
const intoOf = ({ at, lasts }: Item, line: number) => Math.max(0, Math.min(lasts - 1, line - at));

// Effects.

/** What an effect does as its item plays, and how strong it is where it is strongest. */
export function comingOf({ strength, settings }: Effect): { readonly kind: Coming; readonly most: number } {
  const all = varies(strength) ? strength.map(({ value }) => value) : [strength];
  const most = Math.max(...all);
  if (Object.values(settings).some(varies)) return { kind: 'own', most };
  if (!varies(strength)) return { kind: 'steady', most };
  const ends = endsOf(strength);
  if (ends?.[0] === 0) return { kind: 'on', most };
  if (ends?.[1] === 0) return { kind: 'off', most };
  // In a few frames the two in the middle come to one.
  const [first, last, middle] = [all[0], all.at(-1), all.slice(1, -1)];
  const flat = (middle.length === 1 || middle.length === 2) && middle.every((value) => value === most);
  const both = flat && isMade(strength) && !first && !last;
  return { kind: both ? 'both' : 'own', most };
}
function coming(kind: Coming, most: number, lasts: number): Varying {
  if (kind === 'on') return whole(0, most, lasts);
  if (kind === 'off') return whole(most, 0, lasts);
  if (kind !== 'both') return most;
  const quarter = Math.max(1, Math.round(lasts / 4));
  const all = [[0, 0], [quarter, most], [lasts - quarter, most], [lasts, 0]] as const; // prettier-ignore
  const points = all
    .map(([at, value]): Point => ({ at, value, ease: 'soft', ...(at === lasts ? { ends: true } : {}) }))
    .filter(({ at }, i) => all[i + 1]?.[0] !== at);
  return points;
}
/** What comes or goes with another most to it, at the same moments, as it may be a piece of what does. */
const stronger = (one: Varying, was: number, is: number): Varying =>
  varies(one) ? one.map((point) => ({ ...point, value: point.value === was ? Math.max(LEAST, is) : point.value })) : is;
/** Has an effect come on, go off, or do both, all through its item. */
export function setComing(project: Project, id: string, i: number, kind: Coming, line: number): Project {
  const item = pictureOf(project, id)?.item;
  const effect = item?.effects[i];
  if (!item || !effect) return project;
  const { lasts } = item;
  const was = comingOf(effect);
  if (was.kind === kind) return project;
  if (kind === 'own' && was.kind === 'steady') return addPoint(project, id, i, line);
  const strength = kind === 'own' ? within(effect.strength, lasts) : coming(kind, was.most || 1, lasts);
  const at = intoOf(item, line);
  const settings = Object.fromEntries(Object.entries(effect.settings).map(([key, one]) => [key, valueAt(one, at)]));
  return withEffect(project, item, i, { ...effect, strength, settings });
}
const withEffect = (project: Project, { id, effects }: Item, i: number, effect: Effect): Project =>
  other(project, setEffects(project, id, effects.map((one, k) => (k === i ? effect : one)))); // prettier-ignore

// Points.

function tracksOf(item: Item, track: Track, frame: FrameId): Tracks {
  if (track === 'place') return { ...placeIn(item, frame).place, opacity: item.opacity };
  const effect = item.effects[track];
  // Its strength is told from a setting that is called the same.
  return effect ? { ...effect.settings, [STRENGTH]: effect.strength } : {};
}
const STRENGTH = ' strength';
/** Puts all of these in place of what they were. What is past its limits is brought within them, or refused. */
function withTracks(project: Project, item: Item, track: Track, tracks: Tracks): Project {
  if (track === 'place') return other(project, placed(project, item.id, tracks, false));
  const { [STRENGTH]: strength, ...settings } = tracks;
  return withEffect(project, item, track, { ...item.effects[track]!, settings, strength: strength! });
}
const each = (tracks: Tracks, go: (one: Varying, key: string) => Varying): Tracks =>
  Object.fromEntries(Object.entries(tracks).map(([key, one]) => [key, go(one, key)]));
const framesIn = (tracks: Tracks): readonly number[] =>
  [...new Set(Object.values(tracks).flatMap((one) => (varies(one) ? one.map(({ at }) => at) : [])))].sort((a, b) => a - b); // prettier-ignore

/** Whether it goes by points of its own, and not all through by what is ready-made. */
const byOwn = (item: Item, track: Track, frame: FrameId): boolean => {
  const effect = track === 'place' ? undefined : item.effects[track];
  if (track === 'place') return movementOf(item, frame).kind === 'own';
  return !!effect && comingOf(effect).kind === 'own';
};
export interface Mark {
  /** In frames from the start of its item, all of them in sight. */
  readonly at: number;
  /** How it goes from there to the next. */
  readonly ease: Ease;
}
/** The points somebody put, in order. Those that a trim left outside the item are not among them, nor is what is ready-made. */
export function marksOf(item: Item, track: Track, frame: FrameId): readonly Mark[] {
  if (!byOwn(item, track, frame)) return [];
  const tracks = tracksOf(item, track, frame);
  return framesIn(tracks).flatMap((at) => (at < 0 || at >= item.lasts ? [] : [{ at, ease: easeIn(tracks, at) }]));
}
/** The moments at which it has any at all, of its place or of any effect. */
export const allMarks = (item: Item, frame: FrameId): readonly number[] =>
  [...new Set(tracksIn(item).flatMap((track) => marksOf(item, track, frame).map(({ at }) => at)))].sort((a, b) => a - b); // prettier-ignore
const tracksIn = ({ effects }: Item): readonly Track[] => ['place', ...effects.keys()];

/** How it goes on from a point, or from the last before a moment. Points are gentle where nobody said. */
function easeIn(tracks: Tracks, at: number): Ease {
  const before = Object.values(tracks).flatMap((one) => (varies(one) ? one.filter((point) => point.at <= at) : []));
  return before.sort((a, b) => a.at - b.at).at(-1)?.ease ?? 'soft';
}
/** One of them worth this at a frame, and what it was at all the other moments of its track. */
function pinned(tracks: Tracks, one: Varying, at: number, value: number): Varying {
  if (!varies(one) && one === value) return one;
  const points = varies(one)
    ? one
    : framesIn(tracks).map((at): Point => ({ at, value: one, ease: easeIn(tracks, at) }));
  // It goes on as it did itself, where it was on its way already.
  const before = varies(one) && one[0]!.at <= at;
  const all = [
    ...points.filter((point) => point.at !== at),
    { at, value, ease: easeIn(before ? { one } : tracks, at) },
  ];
  return all.sort((a, b) => a.at - b.at);
}

/** The same, with what is ready-made as the points of somebody who goes on from there. */
const ownOf = (item: Item, track: Track, frame: FrameId): Tracks =>
  each(tracksOf(item, track, frame), (one) => within(one, item.lasts));

/** All that varies, with a point at a frame, or a point there would be of one thing alone and the rest go on past it. */
const there = (tracks: Tracks, at: number): Tracks =>
  Object.fromEntries(Object.entries(tracks).flatMap(([key, one]) => varies(one) && !one.some((point) => point.at === at) ? [[key, pinned(tracks, one, at, valueAt(one, at))]] : [])); // prettier-ignore

/** Puts a point at a frame of the video, where all is as it was there. */
export function addPoint(project: Project, id: string, track: Track, line: number): Project {
  const item = pictureOf(project, id)?.item;
  if (!item) return project;
  const tracks = ownOf(item, track, project.frame);
  const at = intoOf(item, line);
  // Where nothing varies yet there has to be something to have it.
  const first = !Object.values(tracks).some(varies);
  const carrier = track === 'place' ? 'x' : STRENGTH;
  if (!Object.keys(tracks).length) return project;
  return withTracks(project, item, track, each(tracks, (one, key) => {
    if (first && key === carrier) return [{ at, value: one as number, ease: 'soft' }];
    return there(tracks, at)[key] ?? one;
  })); // prettier-ignore
}
/** Takes a point out, at a frame of its item. As the last one goes, all stays as it was at that. */
export function removePoint(project: Project, id: string, track: Track, at: number): Project {
  const item = pictureOf(project, id)?.item;
  if (!item) return project;
  const tracks = tracksOf(item, track, project.frame);
  return withTracks(project, item, track, each(tracks, (one) => {
    if (!varies(one)) return one;
    const left = one.filter((point) => point.at !== at);
    return left.length ? left : one[0]!.value;
  })); // prettier-ignore
}
/** Has all go on from a point in another way. */
export function setEase(project: Project, id: string, track: Track, at: number, ease: Ease): Project {
  const item = pictureOf(project, id)?.item;
  if (!item || !marksOf(item, track, project.frame).some((mark) => mark.at === at)) return project;
  const tracks = tracksOf(item, track, project.frame);
  return withTracks(project, item, track, each(tracks, (one) => varies(one) ? one.map((point) => (point.at === at ? { ...point, ease } : point)) : one)); // prettier-ignore
}
/** Moves all the points somebody put at one frame of an item to another, where it has none yet. */
export function movePoints(project: Project, id: string, from: number, to: number): Project {
  const found = pictureOf(project, id)?.item;
  if (!found || !Number.isInteger(to) || to < 0 || to >= found.lasts || from === to) return project;
  const its = tracksIn(found).filter((track) => marksOf(found, track, project.frame).some(({ at }) => at === from));
  if (its.some((track) => framesIn(tracksOf(found, track, project.frame)).includes(to))) return project;
  return its.reduce((all, track) => {
    const { item } = findItem(all, id)!;
    const go = (one: Varying) => varies(one) ? one.map((point) => (point.at === from ? { ...point, at: to } : point)).sort((a, b) => a.at - b.at) : one; // prettier-ignore
    return withTracks(all, item, track, each(tracksOf(item, track, all.frame), go));
  }, project);
}

// What is set of it, at a moment.

/** Each number that is asked for, as what there is to write: at the moment alone, or of all that goes on. */
function asked(tracks: Tracks, own: boolean, at: number, key: string, to: number): Varying {
  const one = tracks[key]!;
  if (own) return pinned(tracks, one, at, to);
  if (!varies(one)) return to;
  const now = valueAt(one, at);
  // A size goes by times, so that it zooms as far as it did.
  return one.map((point) => ({ ...point, value: near(key === 'size' ? (point.value * to) / now : point.value + to - now) })); // prettier-ignore
}
/** Changes an item as `placed` does, as it is seen at a frame of the video. */
export function placedAt(project: Project, id: string, changes: Change, alone: boolean, line: number): Project {
  const item = pictureOf(project, id)?.item;
  const { kind } = item ? movementOf(item, project.frame) : { kind: 'still' };
  if (!item || kind === 'still') return placed(project, id, changes, alone);
  const tracks = tracksOf(item, 'place', project.frame);
  const at = intoOf(item, line);
  const put = kind === 'own' && [...PLACED, 'opacity' as const].some((key) => typeof changes[key] === 'number' && changes[key] !== valueAt(tracks[key]!, at)); // prettier-ignore
  const next: { -readonly [key in keyof Change]: Change[key] } = { ...(put ? there(tracks, at) : {}), ...changes };
  for (const key of [...PLACED, 'opacity'] as const) {
    const to = changes[key];
    if (typeof to === 'number') next[key] = asked(tracks, kind === 'own', intoOf(item, line), key, to);
  }
  return placed(project, id, next, alone);
}
/** Has it lie in the middle of the frame, whole or filling it. What moves ready-made goes on doing so from there. */
export function laid(project: Project, id: string, fit: 'whole' | Fit, alone: boolean, line: number): Project {
  const item = pictureOf(project, id)?.item;
  if (!item) return project;
  const { kind, by } = movementOf(item, project.frame);
  const to = { x: 0.5, y: 0.5, turn: 0, size: 1 };
  if (kind === 'own') return placedAt(project, id, { ...to, fit }, alone, line);
  const { x, y, size, turn } = moving(to, kind, by, item.lasts);
  return placed(project, id, { x, y, size, turn, fit }, alone);
}
/**
 * Changes how strong an effect is, or its settings, at a frame of the video. `usual` is what the shader has for each setting
 * that nothing was said of, which it goes on being at the other points.
 */
export function effectAt(
  project: Project,
  id: string,
  i: number,
  changes: { readonly strength?: number; readonly settings?: Readonly<Record<string, number>> },
  usual: Readonly<Record<string, number>>,
  line: number,
  /** Of what cannot go from one to the other, such as a switch. It is so at all of the points. */
  steady = false,
): Project {
  const item = pictureOf(project, id)?.item;
  const effect = item?.effects[i];
  if (!item || !effect) return project;
  const { kind, most } = comingOf(effect);
  const own = kind === 'own';
  const tracks = { ...tracksOf(item, i, project.frame) };
  const at = intoOf(item, line);
  const { strength, settings = {} } = changes;
  const next: Record<string, Varying> = { ...tracks, ...(own && !steady ? there(tracks, at) : {}) };
  for (const [key, to] of Object.entries(settings))
    next[key] = own && !steady ? pinned(tracks, tracks[key] ?? usual[key] ?? to, at, to) : to;
  // One that comes and goes is set as it is where it is strongest.
  if (strength !== undefined) next[STRENGTH] = own ? pinned(tracks, tracks[STRENGTH]!, at, strength) : stronger(tracks[STRENGTH]!, most, strength); // prettier-ignore
  return withTracks(project, item, i, next);
}
