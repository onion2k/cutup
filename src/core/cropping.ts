/**
 * The part of a clip that is shown in one shape, by a box on it: what suits a tall video has to be cut off for a square one,
 * and only whoever made it knows where. It is kept as where the clip is in that shape alone, so that everything else there is
 * to do with that goes on from it.
 */
import { findItem } from './edits';
import { roomOf } from './mounts';
import { FRAMES, type Box, type Item, type Media, type Project } from './project';
import { seenIn } from './recordings';
import { placed, placeIn } from './shapes';
import { ALL, boxOf, laidIn, toSpot, type Pane, type Sides, type Spot, type Stands } from './spots';
import { valueAt } from './varying';
import { canZoom, unzoomed, viewOf } from './zoom';

interface Cut {
  readonly item: Item;
  readonly file: Media;
  readonly frame: Sides;
  readonly pane: Pane;
  readonly room: Sides;
  readonly middle: Spot;
  readonly stands: Stands;
}
/** What is known of a clip in the shape on show, where a part of it can be chosen. */
function cutOf(project: Project, id: string): Cut | undefined {
  const found = findItem(project, id);
  if (!found || found.layer.kind !== 'picture' || !canZoom(found.item)) return undefined;
  const item = seenIn(project, found.item);
  const file = project.media.find((one) => 'media' in item.what && one.id === item.what.media);
  if (!file?.width || !file.height) return undefined;
  const frame = FRAMES[project.frame];
  const pane = roomOf(item, project.frame) ?? ALL;
  const room = { width: pane.wide * frame.width, height: pane.high * frame.height };
  const { place, fit } = placeIn(item, project.frame);
  const [x, y, size, turn] = [place.x, place.y, place.size, place.turn].map((one) => valueAt(one, 0)) as [number, number, number, number]; // prettier-ignore
  return {
    ...{ item, file, frame, pane, room },
    middle: [pane.x * frame.width + room.width / 2, pane.y * frame.height + room.height / 2],
    stands: { kind: item.what.kind, fit, place: { x, y, size, turn } },
  };
}
/** Whether it lies more on its side than upright. */
const isOnSide = ({ stands }: Cut) => {
  const turn = (stands.place.turn * Math.PI) / 180;
  return Math.abs(Math.sin(turn)) > Math.abs(Math.cos(turn));
};
/** How many times as wide as it is high a box has to be to have the form of the frame, where both are in parts of the clip. */
function form(cut: Cut): number {
  const { file, room } = cut;
  const ratio = room.width / room.height;
  return ((isOnSide(cut) ? 1 / ratio : ratio) * file.height) / file.width;
}
export const formIn = (project: Project, id: string): number | undefined => {
  const cut = cutOf(project, id);
  return cut && form(cut);
};
/** What is seen of it, where it covers all there is for it, or else the largest box of that form, in its middle. */
export function partIn(project: Project, id: string): { readonly box: Box; readonly covers: boolean } | undefined {
  const cut = cutOf(project, id);
  if (!cut) return undefined;
  const { stands, file, frame, pane, room, middle } = cut;
  const laid = laidIn(stands, file, frame, pane);
  const [across, down] = isOnSide(cut) ? [room.height, room.width] : [room.width, room.height];
  const [wide, high] = [across / laid.half[0] / 2, down / laid.half[1] / 2];
  const [x, y] = toSpot(laid, middle);
  const box: Box = [x - wide / 2, y - high / 2, wide, high];
  const covers = box.every((one) => one >= -1e-6) && box[0] + wide <= 1 + 1e-6 && box[1] + high <= 1 + 1e-6; // prettier-ignore
  if (covers) return { box: boxOf(box) ?? box, covers };
  const its = form(cut);
  const [most, tall] = [Math.min(1, its), Math.min(1, 1 / its)];
  return { box: [(1 - most) / 2, (1 - tall) / 2, most, tall], covers };
}
/** Has the part of it that is in a box be all that is seen of it, in the shape on show alone. */
export function crop(project: Project, id: string, box: Box): Project {
  const cut = cutOf(project, id);
  const its = boxOf(box);
  if (!cut || !its) return project;
  const { stands, file, frame, pane, room, middle } = cut;
  const { turn } = stands.place;
  const laid = laidIn({ kind: stands.kind, fit: 'cover', place: { x: 0.5, y: 0.5, size: 1, turn } }, file, frame, pane);
  const { larger, from } = viewOf(laid, its, room, middle, true);
  const to = { x: 0.5 + from[0] / room.width, y: 0.5 + from[1] / room.height, size: larger, turn };
  return placed(project, id, { ...to, fit: 'cover' }, true);
}
/** A project in which all of a clip is to be seen, as large as goes, for a part of it to be chosen. */
export function uncropped(project: Project, id: string): Project {
  const cut = cutOf(project, id);
  if (!cut) return project;
  const { turn } = cut.stands.place;
  return placed(unzoomed(project, id), id, { x: 0.5, y: 0.5, size: 1, turn, fit: 'whole' }, true);
}
