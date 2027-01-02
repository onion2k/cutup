/**
 * Other recordings of the same thing, for a video that is to be had in several shapes: what is filmed for a tall one has too
 * little in it for a wide one, however it is cut off. An item goes on being one thing, with the times, the sound and the words of
 * its first file, and only which file is seen differs from shape to shape. Whatever asks what is seen of an item, or is drawn
 * on it, has to ask `seenIn`, or it would speak of a file that is not on show.
 */
import { findItem, put, without } from './edits';
import { isOwn } from './mounts';
import { inFrame } from './panes';
import {
  endOf,
  FRAMES,
  MOST_RECORDINGS,
  type FrameId,
  type Item,
  type Media,
  type Project,
  type Recording,
} from './project';

interface Sides {
  readonly width: number;
  readonly height: number;
}
const formOf = ({ width, height }: Sides) => Math.log(width / height);
/** Two forms that differ by less than this are the same to the eye. */
const SAME = 0.02;
/** One that ends so much sooner than its item, in frames, is not worth a word. */
const LITTLE = 6;

/** Which of its others an item has in a shape: the nearest in form to where it lies, or -1 where that is its first. */
function nearestIn(media: readonly Media[], { what, recordings = [], panes, mount }: Item, frame: FrameId): number {
  if (!('media' in what) || !recordings.length) return -1;
  const { width, height } = FRAMES[frame];
  const pane = panes?.[frame];
  // A part that was made to go round a file goes by the form of that, and can say nothing of which file it is to be.
  const part = pane && !(mount && isOwn(pane)) ? pane : { wide: 1, high: 1 };
  const room = formOf({ width: width * part.wide, height: height * part.high });
  const far = (id: string) => {
    const file = media.find((one) => one.id === id);
    return file?.width && file.height ? Math.abs(formOf(file) - room) : Infinity;
  };
  let [best, least] = [-1, far(what.media)];
  recordings.forEach((one, i) => {
    const its = far(one.media);
    if (its < least - 1e-9) [best, least] = [i, its];
  });
  return best;
}
/** The file that an item is seen by in a shape. */
export function fileIn(media: readonly Media[], item: Item, frame: FrameId): Media | undefined {
  const { what, recordings } = item;
  const id = recordings?.[nearestIn(media, item, frame)]?.media ?? ('media' in what ? what.media : undefined);
  return media.find((one) => one.id === id);
}
/** An item as it is seen in the shape on show: with the file it has there, and what is gone in to and drawn on that. */
export function seenIn({ media, frame }: Pick<Project, 'media' | 'frame'>, item: Item): Item {
  const its = item.recordings?.[nearestIn(media, item, frame)];
  if (!its) return item;
  const { what } = item;
  return {
    ...without(item, 'zooms', 'marks'),
    what: 'speed' in what ? { ...what, media: its.media, from: what.from + (its.by ?? 0) } : ({ ...what, media: its.media } as typeof what), // prettier-ignore
    ...(its.zooms ? { zooms: its.zooms } : {}),
    ...(its.marks ? { marks: its.marks } : {}),
  };
}
/** The same of one by its id, where there is one. */
export const seenOf = (project: Project, id: string): Item | undefined => {
  const item = findItem(project, id)?.item;
  return item && seenIn(project, item);
};
/** An item with these zooms or marks on the recording that is on show. */
export function withOwn<K extends 'zooms' | 'marks'>(
  { media, frame }: Project,
  item: Item,
  key: K,
  all: NonNullable<Item[K]>,
): Item {
  const at = nearestIn(media, item, frame);
  const own = all.length ? { [key]: all } : {};
  if (at < 0) return { ...without(item, key), ...own };
  const bare: { -readonly [key in keyof Recording]: Recording[key] } = { ...item.recordings![at]! };
  delete bare[key];
  return { ...item, recordings: item.recordings!.map((one, i) => (i === at ? { ...bare, ...own } : one)) };
}

const SHAPES = Object.keys(FRAMES) as FrameId[];
/** In which shapes a file of an item is the one that is seen. */
export const shapesOf = (media: readonly Media[], item: Item, file: string): readonly FrameId[] =>
  SHAPES.filter((shape) => fileIn(media, item, shape)?.id === file);

/** An item with these. Where another is seen than was, it no longer lies by itself, as that was for what is not seen there now. */
function withAll(project: Project, item: Item, recordings: readonly Recording[]): Item {
  const next: Item = recordings.length ? { ...item, recordings } : without(item, 'recordings');
  const own = Object.entries(item.shapes ?? {}).filter(([shape]) => fileIn(project.media, item, shape as FrameId)?.id === fileIn(project.media, next, shape as FrameId)?.id); // prettier-ignore
  const placed = own.length ? { ...next, shapes: Object.fromEntries(own) } : without(next, 'shapes');
  const framed = inFrame(project, placed);
  // What is round it may go by another form now, and how it lies in there stays as it was set.
  return placed.fit === framed.fit ? framed : { ...without(framed, 'fit'), ...(placed.fit ? { fit: placed.fit } : {}) };
}
/** Without those of its others that are not `there`. */
export const withThese = (project: Project, item: Item, there: (media: string) => boolean): Item =>
  item.recordings?.every(({ media }) => there(media)) === false
    ? withAll(project, item, item.recordings.filter(({ media }) => there(media))) // prettier-ignore
    : item;

/** All pieces that a clip of one shot was cut in, in order, which hold the same ones. */
const piecesOf = ({ layers }: Project, { what, shot }: Item): readonly Item[] =>
  layers
    .filter(({ kind }) => kind === 'picture')
    .flatMap(({ items }) =>
      items.filter(
        (one) => 'media' in what && 'media' in one.what && one.what.media === what.media && one.shot === shot,
      ),
    ) // prettier-ignore
    .sort((a, b) => a.at - b.at);
function onPieces(project: Project, item: Item, to: (one: Item) => readonly Recording[]): Project {
  const pieces = new Set(piecesOf(project, item));
  const layers = project.layers.filter(({ items }) => items.some((one) => pieces.has(one)));
  return put(project, Object.fromEntries(layers.map(({ id, items }) => [id, items.map((one) => (pieces.has(one) ? withAll(project, one, to(one)) : one))]))); // prettier-ignore
}
const pictured = (project: Project, id: string): Item | undefined => {
  const found = findItem(project, id);
  return found?.layer.kind === 'picture' && 'media' in found.item.what ? found.item : undefined;
};

/** How far into its file another begins: where the first does, or from its start where it was made for this shot alone and is too short for that. */
function beginsBy(project: Project, item: Item, { lasts }: Media): number {
  const [first, ...rest] = piecesOf(project, item).flatMap(({ what, lasts }) => ('speed' in what ? [{ from: what.from, to: what.from + lasts * what.speed }] : [])); // prettier-ignore
  if (!first) return 0;
  const [from, to] = [Math.min(first.from, ...rest.map((one) => one.from)), Math.max(first.to, ...rest.map((one) => one.to))]; // prettier-ignore
  return to > lasts ? 0 - from : 0;
}
type Adding = { readonly project: Project } | { readonly why: string };
function adding(project: Project, id: string, media: string): Adding {
  const item = pictured(project, id);
  const file = project.media.find((one) => one.id === media);
  if (!item || !file) return { why: 'Only a clip or a picture can have another recording.' };
  const { what, recordings = [] } = item;
  if (file.kind !== what.kind) return { why: `Another recording of ${what.kind === 'image' ? 'a picture is a picture' : 'a clip is a clip'}.` }; // prettier-ignore
  if (('media' in what && what.media === media) || recordings.some((one) => one.media === media)) return { why: 'It has that one already.' }; // prettier-ignore
  const by = what.kind === 'video' ? beginsBy(project, item, file) : 0;
  // One of the same form takes the place of the one there was.
  const isLike = (one: Recording) => {
    const other = project.media.find(({ id }) => id === one.media);
    return !!other && Math.abs(formOf(other) - formOf(file)) < SAME;
  };
  const made: Recording = { media, ...(by ? { by } : {}) };
  const next = onPieces(project, item, ({ recordings = [] }) => [...recordings.filter((one) => !isLike(one)), made]);
  const now = findItem(next, id)!.item;
  if (now.recordings!.length > MOST_RECORDINGS) return { why: `It can have no more than ${MOST_RECORDINGS} others.` };
  if (!shapesOf(project.media, now, media).length) return { why: 'It is no nearer to any format than what is there, and would never be seen.' }; // prettier-ignore
  return { project: next };
}
/** Gives a clip, and all pieces it was cut in, another recording of the same thing, for the shapes that it suits better. */
export function addRecording(project: Project, id: string, media: string): Project {
  const its = adding(project, id, media);
  return 'why' in its ? project : its.project;
}
/** Why it cannot be, or nothing where it can. */
export function whyNoRecording(project: Project, id: string, media: string): string | undefined {
  const its = adding(project, id, media);
  return 'why' in its ? its.why : undefined;
}
export function removeRecording(project: Project, id: string, media: string): Project {
  const item = pictured(project, id);
  if (!item?.recordings?.some((one) => one.media === media)) return project;
  return onPieces(project, item, ({ recordings = [] }) => recordings.filter((one) => one.media !== media));
}
/** Puts one in step with the first: how much further into its file it is than that is into its own, in hundredths of a frame. */
export function setRecordingBy(project: Project, id: string, media: string, by: number): Project {
  const item = pictured(project, id);
  const was = item?.recordings?.find((one) => one.media === media);
  const most = project.media.find((one) => one.id === media)?.lasts ?? 0;
  const first = item && 'speed' in item.what ? (project.media.find((one) => 'media' in item.what && one.id === item.what.media)?.lasts ?? 0) : 0; // prettier-ignore
  const to = Math.round(Math.max(-first, Math.min(most, by))) + 0;
  if (!item || item.what.kind !== 'video' || !was || !Number.isFinite(by) || to === (was.by ?? 0)) return project;
  const set = ({ media: its, zooms, marks }: Recording): Recording => ({ media: its, ...(to ? { by: to } : {}), ...(zooms ? { zooms } : {}), ...(marks ? { marks } : {}) }); // prettier-ignore
  return onPieces(project, item, ({ recordings = [] }) => recordings.map((one) => (one.media === media ? set(one) : one))); // prettier-ignore
}

/** Where one is seen that has ended already, or has not begun, by when that is in the video. */
export function shortIn({
  layers,
  media,
}: Project): readonly { readonly file: Media; readonly from: number; readonly to: number }[] {
  // prettier-ignore
  return layers.flatMap(({ items }) => items.flatMap((item) => (item.recordings ?? []).flatMap(({ media: id, by = 0 }) => {
    const [{ what, at, lasts }, file] = [item, media.find((one) => one.id === id)];
    if (!('speed' in what) || !file || !shapesOf(media, item, id).length) return [];
    const from = what.from + by;
    const [before, after] = [Math.min(lasts, Math.ceil(-from / what.speed)), Math.min(lasts, Math.ceil((from + lasts * what.speed - file.lasts) / what.speed))];
    return [
      ...(before > LITTLE ? [{ file, from: at, to: at + before }] : []),
      ...(after > LITTLE ? [{ file, from: endOf(item) - after, to: endOf(item) }] : []),
    ];
  }))); // prettier-ignore
}
