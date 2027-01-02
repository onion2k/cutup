/**
 * Going in to a part of a picture for a while, and out again. What is kept of it is a box in the picture itself and when it is
 * there, and where that puts the picture is worked out for each frame, on top of where it is anyway. So the same box is right in
 * every shape of frame, and what moves already goes on moving beneath it.
 */
import { findItem, put } from './edits';
import { inSight, momentAt, newMoment, over, timed } from './moments';
import { MOST_ZOOMS, RATE, type Box, type Item, type Project, type Zoom } from './project';
import { seenIn, withOwn } from './recordings';
import {
  ALL,
  boxOf,
  fromSpot,
  laidIn,
  turned,
  type Laid,
  type Pane,
  type Sides,
  type Spot,
  type Stands,
} from './spots';
import type { Point } from './varying';

/** How long it takes to go there, in frames, where the zoom is long enough. */
const GLIDE = 0.7 * RATE;
/** With less than this from one to the next, in frames, it does not go out in between. */
const NEXT = RATE;
/** How many times as large as it is anyway a picture can get, or a box of nearly nothing would be a few dots. */
const MOST = 6;

/** Whether there is anything to go in to. A card is as large as the frame, and its words are as large as they go. */
export const canZoom = ({ what }: Pick<Item, 'what'>): boolean => what.kind === 'video' || what.kind === 'image';

interface Glide {
  readonly from: number;
  readonly to: number;
  /** The box it goes from and the one it goes to. With none it is where it would be without. */
  readonly was: Box | undefined;
  readonly is: Box | undefined;
}
/** How long it takes to go in to one, and as long to go out. */
const glideOf = ({ lasts }: Zoom) => Math.max(1, Math.round(Math.min(GLIDE, lasts / 3)));
/** Every time it goes from one box to another, or in or out, in order. In between it stays. */
function glidesOf(zooms: readonly Zoom[]): readonly Glide[] {
  return zooms.flatMap((one, i) => {
    const [before, after] = [zooms[i - 1], zooms[i + 1]];
    const comes = { from: one.at, to: one.at + glideOf(one), was: before && one.at - over(before) < NEXT ? before.box : undefined, is: one.box }; // prettier-ignore
    if (after && after.at - over(one) < NEXT) return [comes];
    return [comes, { from: Math.max(comes.to, over(one) - glideOf(one)), to: over(one), was: one.box, is: undefined }];
  });
}
/** When it is wholly there, from the start of its item. */
export const thereFrom = (zoom: Zoom): number => zoom.at + glideOf(zoom);
/** A number that is another whenever any of that goes on, by which alone it is asked whether a picture stands still. */
export function stirring(zooms: readonly Zoom[] | undefined): number | readonly Point[] {
  const all = new Map<number, Point>();
  glidesOf(zooms ?? []).forEach(({ from, to }, i) => {
    for (const [at, value] of [[from, i], [to, i + 1]] as const) all.set(at, { at, value, ease: 'straight' }); // prettier-ignore
  });
  return all.size ? [...all.values()] : 0;
}

/** How many times as large it is, and where its middle is from that of its pane. */
interface View {
  readonly larger: number;
  readonly from: Spot;
}
/** What has a box whole in the pane, as large as goes and in its middle, or as near to that as leaves nothing beside the picture where there was nothing. */
export function viewOf(laid: Laid, box: Box | undefined, room: Sides, middle: Spot, part: boolean): View {
  const rests: Spot = [laid.middle[0] - middle[0], laid.middle[1] - middle[1]];
  if (!box) return { larger: 1, from: rests };
  const { half, turn } = laid;
  const [cos, sin] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
  const [wide, high] = [box[2] * 2 * half[0], box[3] * 2 * half[1]];
  const [across, down] = [wide * cos + high * sin, wide * sin + high * cos];
  const [rest, goes] = [
    turned(rests, -turn),
    [(room.width * cos + room.height * sin) / 2, (room.width * sin + room.height * cos) / 2],
  ];
  // A part of the frame that it covered stays covered, though not all of a wide box goes in a narrow one.
  const least = part && [0, 1].every((i) => Math.abs(rest[i]!) <= half[i]! - goes[i]! + 1e-6) ? 1 : 0;
  const larger = Math.max(least, Math.min(MOST, room.width / across, room.height / down));
  const at = fromSpot(laid, [box[0] + box[2] / 2, box[1] + box[3] / 2]);
  const centred: Spot = [(laid.middle[0] - at[0]) * larger, (laid.middle[1] - at[1]) * larger];
  // By the sides of the picture itself, however it is turned: how far from its middle the pane goes.
  const own = turned(centred, -turn);
  const held = own.map((value, i) => {
    if (Math.abs(rest[i]!) > half[i]! - goes[i]! + 1e-6) return value;
    // One that has become too small to cover it lies within it.
    const most = Math.abs(half[i]! * larger - goes[i]!);
    return Math.max(-most, Math.min(most, value));
  });
  const to = turned(held as [number, number], turn);
  // Turned, it may be that not both can be had, and then the box is whole.
  const spare = [(room.width - across * larger) / 2, (room.height - down * larger) / 2];
  // Where it is not whole anyway, what was covered comes first.
  const gone = spare.some((one) => one < -1e-6) ? 1 : Math.min(1, ...[0, 1].map((i) => {
    const by = Math.abs(to[i]! - centred[i]!);
    return by < 1e-6 ? 1 : Math.max(0, spare[i]! + 1e-6) / by;
  })); // prettier-ignore
  return { larger, from: [centred[0] + (to[0] - centred[0]) * gone, centred[1] + (to[1] - centred[1]) * gone] };
}

/**
 * Where a picture is at a frame of its item, and how many times as large as it would be, or nothing where no zoom has any part in
 * it. It goes evenly to the eye: each moment by as many times as the last, and all that is seen in a straight line.
 */
export function zoomedAt(
  zooms: readonly Zoom[] | undefined,
  stands: Stands,
  file: Sides | undefined,
  frame: Sides,
  into: number,
  pane: Pane = ALL,
): { readonly place: Stands['place']; readonly larger: number } | undefined {
  const glide = zooms && glidesOf(zooms).findLast(({ from }) => from <= into);
  if (!glide || !file?.width || !file.height) return undefined;
  const part = into < glide.to ? (into - glide.from) / (glide.to - glide.from) : 1;
  const gone = part * part * (3 - 2 * part);
  if ((gone === 0 && !glide.was) || (gone === 1 && !glide.is)) return undefined;
  const laid = laidIn(stands, file, frame, pane);
  const room = { width: pane.wide * frame.width, height: pane.high * frame.height };
  const middle: Spot = [pane.x * frame.width + room.width / 2, pane.y * frame.height + room.height / 2];
  const inPart = pane.wide < 1 || pane.high < 1;
  const [a, b] = [viewOf(laid, glide.was, room, middle, inPart), viewOf(laid, glide.is, room, middle, inPart)];
  const larger = a.larger ** (1 - gone) * b.larger ** gone;
  const far = b.larger - a.larger;
  const along = Math.abs(far) < 1e-6 ? gone : (larger - a.larger) / far;
  const from = [0, 1].map((i) => a.from[i]! + (b.from[i]! - a.from[i]!) * along) as [number, number];
  const { place } = stands;
  return {
    place: { ...place, x: 0.5 + from[0] / room.width, y: 0.5 + from[1] / room.height, size: place.size * larger },
    larger,
  };
}

// What is done to them.

const pictured = (project: Project, id: string) => {
  const found = findItem(project, id);
  return found && found.layer.kind === 'picture' && canZoom(found.item)
    ? { item: seenIn(project, found.item) }
    : undefined;
};
const withZooms = (project: Project, id: string, zooms: readonly Zoom[]): Project => {
  const { item, items, layer } = findItem(project, id)!;
  const next = withOwn(project, item, 'zooms', zooms);
  return put(project, { [layer.id]: items.map((one) => (one === item ? next : one)) });
};
/** The zoom that is there at a frame of the video. */
export const zoomIn = ({ at, lasts, zooms = [] }: Item, line: number): Zoom | undefined =>
  line >= at && line < at + lasts ? momentAt(zooms, line - at) : undefined;
/** Those that somebody can see anything of. */
export const zoomsOf = ({ zooms = [], lasts }: Item): readonly Zoom[] => inSight(zooms, lasts);

/** Goes in to a box of an item from a frame of the video on. It is `idOf` the project that comes of it. */
export function addZoom(project: Project, id: string, line: number, box: Box): Project {
  const item = pictured(project, id)?.item;
  const [its, zooms] = [boxOf(box), item?.zooms ?? []];
  const when = item && newMoment(zooms, line - item.at, item.lasts);
  if (!its || !when || zooms.length >= MOST_ZOOMS) return project;
  const made = project.made + 1;
  const all = [...zooms, { id: `n${made}`, ...when, box: its }].sort((a, b) => a.at - b.at);
  return withZooms({ ...project, made }, id, all);
}
export interface ZoomChange {
  readonly box?: Box;
  /** When it begins, as long as it is, or where one of its ends is to be, each in frames of the video. */
  readonly at?: number;
  readonly from?: number;
  readonly to?: number;
}
export function setZoom(project: Project, id: string, zoom: string, { box, ...when }: ZoomChange): Project {
  const item = pictured(project, id)?.item;
  const was = item?.zooms?.find((one) => one.id === zoom);
  const its = box ? boxOf(box) : was?.box;
  if (!item || !was || !its || !Object.values(when).every((one) => one === undefined || Number.isFinite(one))) return project; // prettier-ignore
  const inItem = Object.fromEntries(Object.entries(when).flatMap(([key, one]) => (one === undefined ? [] : [[key, one - item.at]]))); // prettier-ignore
  const next = { ...timed(was, item.zooms!, item.lasts, inItem), box: its };
  if (JSON.stringify(next) === JSON.stringify(was)) return project;
  return withZooms(project, id, item.zooms!.map((one) => (one === was ? next : one))); // prettier-ignore
}
export function removeZoom(project: Project, id: string, zoom: string): Project {
  const zooms = pictured(project, id)?.item.zooms;
  if (!zooms?.some((one) => one.id === zoom)) return project;
  return withZooms(project, id, zooms.filter((one) => one.id !== zoom)); // prettier-ignore
}
/** A project in which nothing is gone in to on one item, for a box to be drawn on all of it. */
export function unzoomed(project: Project, id: string): Project {
  return pictured(project, id)?.item.zooms ? withZooms(project, id, []) : project;
}
/** At how many times its own dots a file is shown, where a zoom is wholly there. */
export function dotsAt(item: Item, zoom: Zoom, stands: Stands, file: Sides, frame: Sides, pane?: Pane): number {
  // prettier-ignore
  const larger = zoomedAt(item.zooms, stands, file, frame, thereFrom(zoom), pane)?.larger ?? 1;
  return (larger * 2 * laidIn(stands, file, frame, pane).half[0]) / file.width;
}
