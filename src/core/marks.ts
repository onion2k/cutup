/**
 * Arrows, circles, boxes and lines that are drawn on a clip to point at something in it, as if by hand. What is kept of one is
 * where it goes from and to in the picture itself and when it is there. Where that is in the frame is worked out for each frame,
 * so it stays on the same thing through a zoom, in every shape and however the clip is moved.
 */
import { curve, ellipse, line, rectangle } from 'roughjs/bin/renderer';
import type { ResolvedOptions } from 'roughjs/bin/core';
import { findItem, put } from './edits';
import { seenIn, withOwn } from './recordings';
import type { Shape } from './figuring';
import { inSight, newMoment, over, timed, type When } from './moments';
import { COLOURS, type Colour } from './pack';
import { MOST_MARKS, RATE, type Item, type Mark, type Project } from './project';
import {
  ALL,
  boxFrom,
  boxOf,
  fromSpot,
  laidIn,
  type Ends,
  type Pane,
  type Sides,
  type Spot,
  type Stands,
} from './spots';
import type { Point, Varying } from './varying';
import { canZoom } from './zoom';

export const MARKS = ['arrow', 'circle', 'box', 'underline'] as const satisfies readonly Mark['kind'][];
/** How wide each is, in pixels of a frame, whose shorter side is 1,080 in every shape. */
export const WIDTHS = { thin: 6, usual: 10, thick: 16 } as const;
/** How much wider what is beneath it is, by which it can be told from a clip of its own colour. */
const EDGE = 5;
/** How uneven its lines are and how bent, and those of the head of an arrow, which would have no point otherwise. */
const [ROUGH, BENT, HEAD] = [3, 2, 1.8];
/** How long the two lines of a head are, in widths of the line, and no more than this of all of the arrow. */
const [LONG, OF_ALL] = [4.8, 0.6];
/** How far the middle of an arrow is from the straight line, in parts of how long it is. */
const BEND = 0.18;
/** How much larger a circle is than the box that was drawn, or it would be over what is in the corners. */
const ROUND = 1.08;
/** How long it draws itself on, and how long it fades, in frames, where there is time for both. */
const [COMES, GOES] = [RATE / 2, RATE / 5];
/** Of no length that anything could be seen in, in parts of the picture. */
const LEAST = 0.02;

/** One as it is drawn, whenever that is. */
export type Drawn = Omit<Mark, 'id' | 'at' | 'lasts'>;

/** What one may be drawn on. */
export const canMark = canZoom;
export const isMark = (value: unknown): value is Mark['kind'] => MARKS.some((one) => one === value);
/** Whether it is drawn from one end to the other, and not round all that is between them. */
export const isLine = (kind: Mark['kind']): boolean => kind === 'arrow' || kind === 'underline';

// What is drawn.

type Stroke = readonly Spot[];
/** Into how many straight pieces each curve is made, which nobody can tell from it. */
const PIECES = 10;
function strokesOf({ ops }: ReturnType<typeof line>): Stroke[] {
  const all: Spot[][] = [];
  for (const { op, data } of ops) {
    if (op === 'move') {
      all.push([[data[0]!, data[1]!]]);
      continue;
    }
    const its = all.at(-1)!;
    const [x, y] = its.at(-1)!;
    const [a, b, c, d, e, f] = data as [number, number, number, number, number, number];
    for (let i = 1; i <= PIECES; i++) {
      const [t, s] = [i / PIECES, 1 - i / PIECES];
      const by = (p: number, q: number, r: number, u: number) => s ** 3 * p + 3 * s * s * t * q + 3 * s * t * t * r + t ** 3 * u; // prettier-ignore
      its.push([by(x, a, c, e), by(y, b, d, f)]);
    }
  }
  return all;
}
/** One is drawn after the other, and not each part of it twice before the next is begun. */
const inTurns = (all: readonly Stroke[]): readonly Stroke[] => [0, 1].flatMap((odd) => all.filter((_, i) => i % 2 === odd)); // prettier-ignore

/** How its lines are uneven, which comes of its id and of nothing else. A number that is near another's would begin as that does. */
const unevenBy = (id: string, nth: number, roughness: number): ResolvedOptions => ({
  ...{ roughness, bowing: BENT, seed: (Math.imul(Number(id.slice(1)) * 8 + nth, 2654435761) >>> 1) | 1 },
  ...{ maxRandomnessOffset: 2, curveFitting: 0.95, curveTightness: 0, curveStepCount: 9 },
  ...{ disableMultiStroke: false, disableMultiStrokeFill: false, preserveVertices: false },
  // What it would fill something by, which it is never asked to.
  ...{ stroke: '', strokeWidth: 1, fillStyle: '', fillWeight: 0, hachureAngle: 0, hachureGap: 0, dashOffset: 0, dashGap: 0, zigzagOffset: 0, fillShapeRoughnessGain: 0 }, // prettier-ignore
});
const middleOf = ([x, y]: Spot, [u, v]: Spot): Spot => [(x + u) / 2 - BEND * (v - y), (y + v) / 2 + BEND * (u - x)];

/** All of one but the head of an arrow, on a picture so large, from its top left. */
function drawnOn({ id, kind, from, to }: Mark, width: number, height: number): readonly Stroke[] {
  const [a, b]: Ends = [[from[0] * width, from[1] * height], [to[0] * width, to[1] * height]]; // prettier-ignore
  const how = unevenBy(id, 0, ROUGH);
  const [x, y, wide, high] = boxFrom(a, b);
  switch (kind) {
    case 'circle':
      return strokesOf(ellipse(x + wide / 2, y + high / 2, ROUND * wide, ROUND * high, how));
    case 'box':
      return inTurns(strokesOf(rectangle(x, y, wide, high, how)));
    case 'underline':
      return strokesOf(line(...a, ...b, how));
    case 'arrow':
      // Its end is where it points, however uneven the rest of it is.
      return strokesOf(curve([[...a], [...middleOf(a, b)], [...b]], how)).map((its) => {
        const [x, y] = its.at(-1)!;
        return its.map(([u, v], i): Spot => {
          const part = (i / (its.length - 1)) ** 3;
          return [u + (b[0] - x) * part, v + (b[1] - y) * part];
        });
      });
  }
}
/** Each as it was last worked out, for as long as there is a project that has it. */
const known = new WeakMap<Mark, { readonly on: string; readonly strokes: readonly Stroke[] }>();
function strokesOn(mark: Mark, [width, height]: Spot): readonly Stroke[] {
  const on = `${width} ${height}`;
  const was = known.get(mark);
  if (was?.on === on) return was.strokes;
  const strokes = drawnOn(mark, width, height);
  known.set(mark, { on, strokes });
  return strokes;
}
/** The two lines of a head, which are as large as the line is wide and not as the picture is large. */
function headOf({ id }: Mark, [x, y]: Spot, far: number, turn: number): readonly Stroke[] {
  const how = unevenBy(id, 1, HEAD);
  // Not quite as far to either side, as a hand has it.
  const [[a, b], [c, d]] = [turn - 0.38, turn + 0.62].map((by) => [x - far * Math.cos(by), y - far * Math.sin(by)]) as [[number, number], [number, number]]; // prettier-ignore
  return [...strokesOf(line(a, b, x, y, how)), ...strokesOf(line(x, y, c, d, how))];
}
const farOf = (one: Stroke) => one.slice(1).reduce((far, at, i) => far + Math.hypot(at[0] - one[i]![0], at[1] - one[i]![1]), 0); // prettier-ignore
/** As much of them as a part of all they are long. */
function upTo(all: readonly Stroke[], part: number): readonly Stroke[] {
  if (part >= 1) return all;
  let left = part * all.reduce((far, one) => far + farOf(one), 0);
  const some: Stroke[] = [];
  for (const one of all) {
    if (left <= 0) break;
    const far = farOf(one);
    if (far <= left) some.push(one);
    else {
      const its: Spot[] = [one[0]!];
      let rest = left;
      for (let i = 1; rest > 0; i++) {
        const [[x, y], [u, v]] = [one[i - 1]!, one[i]!];
        const long = Math.hypot(u - x, v - y);
        const by = Math.min(1, rest / (long || 1));
        its.push([x + (u - x) * by, y + (v - y) * by]);
        rest -= long || 1e-9;
      }
      some.push(its);
    }
    left -= far;
  }
  return some;
}
/** For how many frames one comes, and goes. Of a short one it is half of it, and a quarter. */
const timesOf = ({ lasts }: Mark) => [Math.min(COMES, Math.ceil(lasts / 2)), Math.min(GOES, Math.floor(lasts / 4))] as const; // prettier-ignore

/**
 * All that is drawn on a clip at a frame of its item, in the frame, or nothing where that is nothing. `rests` is how large it is
 * with nothing done to that, by which its lines are made uneven, or they would be others at each frame of a zoom.
 */
export function marksOn(
  marks: readonly Mark[] | undefined,
  stands: Stands,
  rests: Varying,
  file: Sides | undefined,
  frame: Sides,
  into: number,
  pane: Pane = ALL,
): readonly Shape[] | undefined {
  const there = marks?.filter((one) => one.at <= into && into < over(one));
  if (!there?.length || !file?.width || !file.height) return undefined;
  const laid = laidIn(stands, file, frame, pane);
  const size = typeof rests === 'number' ? rests : 1;
  const { half } = laidIn({ ...stands, place: { ...stands.place, size } }, file, frame, pane);
  const [width, height]: Spot = [2 * half[0], 2 * half[1]];
  const inside = [pane.x * frame.width, pane.y * frame.height, pane.wide * frame.width, pane.high * frame.height] as const; // prettier-ignore
  return there.flatMap((one): Shape[] => {
    const [comes, goes] = timesOf(one);
    const wide = WIDTHS[one.wide ?? 'usual'];
    const placed: Stroke[] = strokesOn(one, [width, height]).map((its) => its.map(([x, y]) => fromSpot(laid, [x / width, y / height]))); // prettier-ignore
    if (one.kind === 'arrow') {
      const [tail, tip] = [fromSpot(laid, one.from), fromSpot(laid, one.to)];
      const last = middleOf(tail, tip);
      const far = Math.min(LONG * wide, OF_ALL * Math.hypot(tip[0] - tail[0], tip[1] - tail[1]));
      placed.push(...headOf(one, tip, far, Math.atan2(tip[1] - last[1], tip[0] - last[0])));
    }
    const part = Math.min(1, (into - one.at + 1) / comes);
    const strokes = upTo(placed, part * part * (3 - 2 * part));
    const on = Math.min(1, (over(one) - into) / (goes + 1));
    const colour = one.colour ?? 'accent';
    const its = { strokes, inside, ...(on < 1 ? { on } : {}) };
    return [
      { ...its, colour: colour === 'paper' ? 'ink' : 'paper', wide: wide + EDGE },
      { ...its, colour, wide },
    ];
  });
}
/** A number that is another whenever one of them comes or goes, by which alone it is asked whether a picture stands still. */
export function marking(marks: readonly Mark[] | undefined): number | readonly Point[] {
  const spans = (marks ?? []).flatMap((one) => {
    const [comes, goes] = timesOf(one);
    return [{ from: one.at, to: one.at + comes - 1 }, { from: over(one) - goes, to: over(one) }]; // prettier-ignore
  });
  const apart: { from: number; to: number }[] = [];
  for (const one of spans.sort((a, b) => a.from - b.from)) {
    const last = apart.at(-1);
    if (last && one.from < last.to) last.to = Math.max(last.to, one.to);
    else apart.push(one);
  }
  const all = new Map<number, Point>();
  // Before the first there is none, which one that is there all at once would not tell by itself.
  if (apart[0]) all.set(apart[0].from - 1, { at: apart[0].from - 1, value: 0, ease: 'hold' });
  apart.forEach(({ from, to }, i) => {
    all.set(from, { at: from, value: i + 0.5, ease: 'straight' });
    all.set(to, { at: to, value: i + 1, ease: 'hold' });
  });
  return all.size ? [...all.values()] : 0;
}

// What is done to them.

const near = (value: number) => Math.round(Math.max(0, Math.min(1, value)) * 1e4) / 1e4 + 0;
/** Both ends in the picture, or nothing where there would be nothing to see from the one to the other. */
export function endsOf(kind: Mark['kind'], [from, to]: Ends): Ends | undefined {
  if (![...from, ...to].every(Number.isFinite)) return undefined;
  const [a, b]: Ends = [[near(from[0]), near(from[1])], [near(to[0]), near(to[1])]]; // prettier-ignore
  const long = isLine(kind) ? Math.hypot(b[0] - a[0], b[1] - a[1]) >= LEAST : !!boxOf(boxFrom(a, b));
  return long ? [a, b] : undefined;
}
/** One as it is kept, saying nothing of what is as usual, or nothing where it is none. */
export function markOf(given: Readonly<Record<keyof Drawn, unknown>>): Drawn | undefined {
  const { kind, from, to, colour, wide } = given;
  const isSpot = (one: unknown): one is Spot => Array.isArray(one) && one.length === 2 && one.every((value) => typeof value === 'number'); // prettier-ignore
  const ends = isMark(kind) && isSpot(from) && isSpot(to) ? endsOf(kind, [from, to]) : undefined;
  if (!ends) return undefined;
  const its = COLOURS.find((one) => one === colour && one !== 'accent');
  return {
    ...{ kind: kind as Mark['kind'], from: ends[0], to: ends[1] },
    ...(its ? { colour: its } : {}),
    ...(wide === 'thin' || wide === 'thick' ? { wide } : {}),
  };
}

const pictured = (project: Project, id: string): Item | undefined => {
  const found = findItem(project, id);
  return found && found.layer.kind === 'picture' && canMark(found.item) ? seenIn(project, found.item) : undefined;
};
const withMarks = (project: Project, id: string, marks: readonly Mark[]): Project => {
  const { item, items, layer } = findItem(project, id)!;
  const next = withOwn(project, item, 'marks', marks);
  return put(project, { [layer.id]: items.map((one) => (one === item ? next : one)) });
};
/** In the order that they come in, and of two that come at once as they were made. */
const inOrder = (marks: readonly Mark[]) => marks.toSorted((a, b) => a.at - b.at);
/** The one that is in front at a frame of the video. */
export const markIn = ({ at, lasts, marks = [] }: Item, line: number): Mark | undefined =>
  line >= at && line < at + lasts ? marks.findLast((one) => at + one.at <= line && line < at + over(one)) : undefined;
/** Those that somebody can see anything of. */
export const marksSeen = ({ marks = [], lasts }: Item): readonly Mark[] => inSight(marks, lasts);
/** When all of one is there, from the start of its item. */
export const wholeAt = (mark: Mark): number => mark.at + timesOf(mark)[0] - 1;

/** Draws one on an item from a frame of the video on. It is `idOf` the project that comes of it. */
export function addMark(project: Project, id: string, lineAt: number, drawn: Drawn): Project {
  const item = pictured(project, id);
  const its = markOf({ colour: undefined, wide: undefined, ...drawn });
  // Any may be there with any other.
  const when = item && newMoment([], lineAt - item.at, item.lasts);
  const marks = item?.marks ?? [];
  if (!its || !when || marks.length >= MOST_MARKS) return project;
  const made = project.made + 1;
  return withMarks({ ...project, made }, id, inOrder([...marks, { id: `n${made}`, ...when, ...its }]));
}
/** When it begins, as long as it is, or where one of its ends in time is to be, each in frames of the video. */
export interface MarkChange extends When {
  readonly kind?: Mark['kind'];
  /** Where it goes from and to, in the picture. */
  readonly ends?: Ends;
  readonly colour?: Colour;
  readonly wide?: keyof typeof WIDTHS;
}
export function setMark(
  project: Project,
  id: string,
  mark: string,
  { kind, ends, colour, wide, ...when }: MarkChange,
): Project {
  const item = pictured(project, id);
  const was = item?.marks?.find((one) => one.id === mark);
  if (!was || !Object.values(when).every((one) => one === undefined || Number.isFinite(one))) return project;
  if (colour && !COLOURS.includes(colour)) return project;
  const its = markOf({ kind: kind ?? was.kind, from: ends?.[0] ?? was.from, to: ends?.[1] ?? was.to, colour: colour ?? was.colour, wide: wide ?? was.wide }); // prettier-ignore
  if (!its) return project;
  const inItem = Object.fromEntries(Object.entries(when).flatMap(([key, one]) => (one === undefined ? [] : [[key, (one) - item!.at]]))); // prettier-ignore
  const { at, lasts } = timed(was, [], item!.lasts, inItem);
  const next: Mark = { id: was.id, at, lasts, ...its };
  if (JSON.stringify(next) === JSON.stringify(was)) return project;
  return withMarks(project, id, inOrder(item!.marks!.map((one) => (one === was ? next : one))));
}
export function removeMark(project: Project, id: string, mark: string): Project {
  const marks = pictured(project, id)?.marks;
  if (!marks?.some((one) => one.id === mark)) return project;
  return withMarks(project, id, marks.filter((one) => one.id !== mark)); // prettier-ignore
}
/** The same with one on it that is still being drawn, all of it, and as it will be once it is put in. */
export function drawnSo(project: Project, id: string, line: number, drawn: Drawn): Project {
  const item = pictured(project, id);
  const its = markOf({ colour: undefined, wide: undefined, ...drawn });
  if (!item || !its) return project;
  const mark: Mark = { id: `n${project.made + 1}`, at: line - item.at - COMES, lasts: 4 * COMES, ...its };
  return withMarks(project, id, [...(item.marks ?? []), mark]);
}
/** How far a place is from a straight piece of a line. */
function offBy([x, y]: Spot, [a, b]: Spot, [c, d]: Spot): number {
  const [u, v] = [c - a, d - b];
  const part = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v || 1)));
  return Math.hypot(a + u * part - x, b + v * part - y);
}
/** Which of them is drawn so near to a place in the frame, where `shapes` is what `marksOn` has of them there. */
export function pressed(
  marks: readonly Mark[],
  into: number,
  shapes: readonly Shape[],
  at: Spot,
  near: number,
): Mark | undefined {
  // Each has two: its edge, and itself.
  const there = marks.filter((one) => one.at <= into && into < over(one));
  return there.findLast((_, i) => {
    const its = shapes[2 * i + 1];
    return !!its && 'strokes' in its && its.strokes.some((all) => all.some((end, i) => offBy(at, all[i - 1] ?? end, end) < near + its.wide / 2)); // prettier-ignore
  });
}
