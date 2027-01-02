/**
 * What is said, on the picture as it is said. A caption belongs to the file it is said in, by its place there, so that
 * whatever is done to an item takes its captions along. Here is which one is seen at a frame, and every change to them, each
 * a function from one project to a new one as in `edits.ts`.
 */
import {
  cutShort,
  endOf,
  LONGEST_CAPTION,
  MOST_CAPTIONS,
  PARTS,
  type Caption,
  type Item,
  type Media,
  type Project,
} from './project';
import { valueAt } from './varying';

/** Which caption it is: of which file, and how many come before it there. */
export interface Which {
  readonly media: string;
  readonly i: number;
}
/** One that is seen, from which frame of the video up to which. */
export interface Captioned extends Which {
  readonly says: string;
  readonly at: number;
  readonly ends: number;
}
/** How long one lasts that is put in by hand, where there is room, in hundredths of a frame. */
const USUAL = 60 * PARTS;

const mediaBy = ({ media }: Project, id: string): Media | undefined => media.find((one) => one.id === id);
/** Whether what is said in it can be heard at one of its frames. Of a file with no sound at all it is enough to see it. */
const speaksAt = ({ volume }: Item, into: number, { heard }: Media) => !heard || valueAt(volume, into) > 0;

/**
 * Every item that plays a file, with that file. Of two that are there at once the later here goes first: sounds before
 * videos, then what is in front, and then what the other becomes.
 */
function playing(project: Project) {
  const files = new Map(project.media.map((one) => [one.id, one]));
  const all = project.layers.flatMap(({ items }) =>
    items.flatMap((item) => {
      const { what } = item;
      const file = 'speed' in what ? files.get(what.media) : undefined;
      return file && 'speed' in what ? [{ item, what, file }] : [];
    }),
  );
  return [...all.filter(({ what }) => what.kind === 'video'), ...all.filter(({ what }) => what.kind === 'sound')];
}

export const captionOf = (project: Project, { media, i }: Which): Caption | undefined => mediaBy(project, media)?.captions?.[i]; // prettier-ignore

export interface Spoken {
  readonly caption: Which & Caption;
  readonly into: number;
  readonly lasts: number;
  /** Where in the file the frame is, and how fast that goes by. */
  readonly place: number;
  readonly speed: number;
}
/** The caption at a frame, how many frames it has been there by what is said, and for how many it is, if there is one. */
export function spokenAt(project: Project, frame: number): Spoken | undefined {
  if (!project.media.some(({ captions }) => captions)) return undefined;
  let found: ReturnType<typeof spokenAt>;
  for (const { item, what, file } of playing(project)) {
    const { captions } = file;
    if (!captions || frame < item.at || frame >= endOf(item) || !speaksAt(item, frame - item.at, file)) continue;
    // By the middle of the frame, as the picture is.
    const place = what.from + (frame - item.at + 0.5) * what.speed;
    const i = captions.findIndex(({ from, to }) => from <= place && place < to);
    const caption = captions[i];
    if (!caption?.says.trim()) continue;
    // By its place in the file, so that whatever is cut before it is the same in what is left.
    const [into, lasts] = [place - caption.from, caption.to - caption.from].map((one) => Math.floor(one / what.speed));
    found = { caption: { ...caption, media: file.id, i }, into: into!, lasts: lasts!, place, speed: what.speed };
  }
  return found;
}
/** The caption at a frame, if there is one. */
export const captionAt = (project: Project, frame: number): (Which & Caption) | undefined =>
  spokenAt(project, frame)?.caption;

/** All the captions that the video has, in the order they come. One that comes more than once is there once, as it first comes. */
export function captionsIn(project: Project): Captioned[] {
  const all = new Map<string, Captioned>();
  for (const { item, what, file } of playing(project))
    file.captions?.forEach(({ says, from, to }, i) => {
      // The first frame whose middle is in it, and the first after that whose middle is not.
      const on = (place: number) =>
        Math.max(0, Math.min(item.lasts, Math.ceil((place - what.from) / what.speed - 0.5)));
      let [start, end] = [on(from), on(to)];
      while (start < end && !speaksAt(item, start, file)) start++;
      while (start < end && !speaksAt(item, end - 1, file)) end--;
      if (start >= end) return;
      const [at, ends] = [item.at + start, item.at + end];
      const was = all.get(`${file.id} ${i}`);
      // The rest of one that was cut in the middle goes on from where it was cut.
      if (was && was.ends === at) all.set(`${file.id} ${i}`, { ...was, ends });
      else if (!was || at < was.at) all.set(`${file.id} ${i}`, { media: file.id, i, says, at, ends });
    });
  return [...all.values()].sort((a, b) => a.at - b.at || a.ends - b.ends);
}

/** A file with these for its captions, which are not there at all where there are none. */
export function putCaptions(project: Project, id: string, captions: readonly Caption[]): Project {
  const media = project.media.map((one): Media => {
    if (one.id !== id) return one;
    const next: { -readonly [key in keyof Media]: Media[key] } = { ...one };
    delete next.captions;
    return captions.length ? { ...next, captions } : next;
  });
  return { ...project, media };
}
const captionsOf = (project: Project, id: string) => mediaBy(project, id)?.captions ?? [];

/** With one in place of another. */
export const withCaption = (project: Project, { media, i }: Which, next: Caption): Project =>
  putCaptions(project, media, captionsOf(project, media).with(i, next));

export function setCaption(project: Project, { media, i }: Which, says: string): Project {
  const all = captionsOf(project, media);
  const [was, text] = [all[i], cutShort(says, LONGEST_CAPTION)];
  return !was || was.says === text ? project : putCaptions(project, media, all.with(i, { ...was, says: text }));
}
export function removeCaption(project: Project, { media, i }: Which): Project {
  const all = captionsOf(project, media);
  return all[i] ? putCaptions(project, media, all.toSpliced(i, 1)) : project;
}
/** Takes away every caption of every file. */
export function clearCaptions(project: Project): Project {
  const its = project.media.filter(({ captions }) => captions);
  return its.reduce((all, { id }) => putCaptions(all, id, []), project);
}

/** How much of a text there is to say, by its letters. */
export const letters = (text: string) => text.match(/[\p{L}\p{N}]/gu)?.length ?? 0;

/** Makes two of one at a place in its words, without those up to `to`. Each has as much of its time as it has of its letters. */
export function splitCaption(project: Project, { media, i }: Which, at: number, to = at): Project {
  const all = captionsOf(project, media);
  const was = all[i];
  if (!was || all.length >= MOST_CAPTIONS || was.to - was.from < 2 * PARTS) return project;
  // Not in the middle of a letter that is made of two.
  const whole = (place: number) => (/^[\uD800-\uDBFF][\uDC00-\uDFFF]/.test(was.says.slice(Math.max(0, place - 1))) && place > 0 ? place - 1 : place); // prettier-ignore
  const [first, last] = [was.says.slice(0, whole(at)).trimEnd(), was.says.slice(whole(to)).trimStart()];
  if (!first || !last) return project;
  const share = (letters(first) + 1) / (letters(first) + letters(last) + 2);
  const middle = Math.max(
    was.from + PARTS,
    Math.min(was.to - PARTS, Math.round(was.from + (was.to - was.from) * share)),
  );
  return putCaptions(project, media, all.toSpliced(i, 1, { ...was, says: first, to: middle }, { ...was, says: last, from: middle })); // prettier-ignore
}
/** Makes one of it and that before it in its file, unless the two are too long to be one. */
export function joinCaption(project: Project, { media, i }: Which): Project {
  const all = captionsOf(project, media);
  const [before, was] = [all[i - 1], all[i]];
  if (!before || !was) return project;
  const says = [before.says, was.says].filter(Boolean).join(' ');
  if (says.length > LONGEST_CAPTION) return project;
  return putCaptions(project, media, all.toSpliced(i - 1, 2, { ...before, says, to: was.to }));
}

/** A frame of the video in a file: which, and where it begins and ends there. */
interface Spot {
  readonly media: string;
  readonly from: number;
  readonly to: number;
}
/** Where a frame is in this file, or in the one that is heard then. */
export function placeAt(project: Project, frame: number, media?: string): Spot | undefined {
  let [found, best]: [Spot | undefined, number] = [undefined, -1];
  // Music and speech can be heard at once, and what is said belongs to the speech.
  const music = new Set(project.layers.flatMap(({ under, items }) => (under === undefined ? [] : items.map(({ id }) => id)))); // prettier-ignore
  const speaks = ({ item, file }: ReturnType<typeof playing>[number]) => (file.voice ? 2 : music.has(item.id) ? 0 : 1);
  for (const one of playing(project)) {
    const { item, what, file } = one;
    const into = frame - item.at;
    if ((media !== undefined && file.id !== media) || speaks(one) < best) continue;
    if (into < 0 || into >= item.lasts || !speaksAt(item, into, file)) continue;
    const from = what.from + into * what.speed;
    [found, best] = [{ media: file.id, from, to: from + what.speed }, speaks(one)];
  }
  return found;
}

/** Those from `i` on moved later, as long as they were, and only as far as they must for none to be over another. */
function madeWay(all: readonly Caption[], i: number): readonly Caption[] {
  const next = [...all];
  for (let k = i; k < next.length; k++) {
    const [before, one] = [next[k - 1], next[k]!];
    const by = before ? before.to - one.from : 0;
    if (by <= 0) break;
    next[k] = { ...one, from: one.from + by, to: one.to + by };
  }
  return next;
}
/** The file with these, or as it was where the last would go on past its end. */
const within = (project: Project, id: string, all: readonly Caption[]): Project =>
  all.at(-1)!.to <= mediaBy(project, id)!.lasts ? putCaptions(project, id, all) : project;

/**
 * Has a caption begin at a frame of the video. The one before it ends there where it was right against it, or goes on past
 * that. One that would begin after its own end is moved there whole.
 */
export function startCaption(project: Project, { media, i }: Which, frame: number): Project {
  const all = captionsOf(project, media);
  const [before, was] = [all[i - 1], all[i]];
  const place = placeAt(project, frame, media);
  if (!was || !place || place.from === was.from) return project;
  const { from } = place;
  if (before && from < before.from + PARTS) return project;
  const to = from > was.to - PARTS ? from + was.to - was.from : was.to;
  const next = [...all];
  next[i] = { ...was, from, to };
  if (before && (before.to > from || before.to === was.from)) next[i - 1] = { ...before, to: from };
  return within(project, media, madeWay(next, i + 1));
}
/** Has a caption end with a frame of the video, which is the last that has it. The next goes with it as that before does above. */
export function endCaption(project: Project, { media, i }: Which, frame: number): Project {
  const all = captionsOf(project, media);
  const [was, after] = [all[i], all[i + 1]];
  const place = placeAt(project, frame, media);
  if (!was || !place || place.to === was.to || place.to < was.from + PARTS) return project;
  const { to } = place;
  const next = [...all];
  next[i] = { ...was, to };
  if (after && (after.from < to || after.from === was.to) && to <= after.to - PARTS)
    next[i + 1] = { ...after, from: to };
  return within(project, media, madeWay(next, i + 1));
}
/** Has a caption be there so many frames of the video later, or sooner, for as long as it was, and over no other. */
export function shiftCaption(project: Project, { media, i }: Which, by: number): Project {
  const all = captionsOf(project, media);
  const was = all[i];
  const its = was && playing(project).find(({ file, item, what }) => file.id === media && what.from < was.to && what.from + item.lasts * what.speed > was.from); // prettier-ignore
  if (!was || !its || !Number.isFinite(by)) return project;
  // In sight of its item, or there would be nothing left to take hold of.
  const { what, item } = its;
  const least = Math.max(all[i - 1]?.to ?? 0, Math.min(was.from, what.from));
  const most = Math.min(all[i + 1]?.from ?? Infinity, mediaBy(project, media)!.lasts, Math.max(was.to, what.from + item.lasts * what.speed)); // prettier-ignore
  const go = Math.max(least - was.from, Math.min(most - was.to, Math.round(by) * what.speed));
  return go ? putCaptions(project, media, all.with(i, { ...was, from: was.from + go, to: was.to + go })) : project;
}
/** Puts an empty one in at a frame of the video, up to the next. It gives which that is. */
export function addCaption(
  project: Project,
  frame: number,
): { readonly project: Project; readonly which: Which } | undefined {
  // prettier-ignore
  const place = placeAt(project, frame);
  if (!place) return undefined;
  const { media, from } = place;
  const all = captionsOf(project, media);
  const i = all.filter((one) => one.from <= from).length;
  const to = Math.min(from + USUAL, all[i]?.from ?? Infinity, mediaBy(project, media)!.lasts);
  if (all.length >= MOST_CAPTIONS || (all[i - 1]?.to ?? 0) > from || to < Math.max(place.to, from + PARTS))
    return undefined;
  return { project: putCaptions(project, media, all.toSpliced(i, 0, { says: '', from, to })), which: { media, i } };
}
