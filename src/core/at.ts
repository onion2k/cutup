/**
 * What there is to see at a frame of the video, and what there is to hear in all of it. The preview, the file and the
 * tests all go by these two, so that they cannot differ.
 */
import { backdropShown } from './backdrop';
import { arrivingAt, comingOf, leavingAt, movingAt, type Arriving } from './appearing';
import { spokenAt } from './captions';
import { captionCard } from './cards';
import { cuesHeard } from './cues';
import { followingAt, type Following } from './following';
import type { Shape } from './figuring';
import { gradingOf } from './grading';
import { marksOn } from './marks';
import { fadeAt } from './fades';
import {
  endOf,
  FRAMES,
  overlapAt,
  PARTS,
  RATE,
  SPEEDS,
  USUAL_PLACE,
  type Fit,
  type Item,
  type Look,
  type Media,
  type Pane,
  type Place,
  type Project,
  type What,
} from './project';
import { mountOn, type Mounted } from './mounts';
import { seenIn } from './recordings';
import { placeIn } from './shapes';
import { sitsOf, type Sitting } from './sitting';
import { settingsAt, valueAt, type Varying } from './varying';
import { zoomedAt } from './zoom';

/** One item as it is at a frame, with each number that varies as it is then. */
export interface Shown {
  readonly item: string;
  readonly what: What;
  /** How far into its file, in seconds. Of an image and a title it is how long that has been there. */
  readonly seconds: number;
  /** How far into the video it is, in seconds, by which an effect moves. It goes on through a cut. */
  readonly clock: number;
  readonly place: { readonly [key in keyof Place]: number };
  /** How many times as large that is as it would be, where a part of it is gone in to. */
  readonly larger?: number;
  readonly fit?: Fit;
  /** The part of the frame that it lies in, where that is not all of it. */
  readonly pane?: Pane;
  /** What is round that, where anything is. It is all of it, and the part is what is left in it. */
  readonly mount?: Mounted;
  readonly opacity: number;
  /** Of a card whose words are still on their way. */
  readonly arriving?: Arriving;
  /** Of a caption that goes by the words as they are said. */
  readonly following?: Following;
  /** Where a caption is. */
  readonly sits?: Sitting;
  /** What is drawn on it, in pixels of the whole frame, where there is anything. */
  readonly marks?: readonly Shape[];
  readonly effects: readonly (Look & { readonly strength: number })[];
}
/** What one layer shows: an item, or one that is becoming another. */
export type Seen =
  | { readonly layer: string; readonly one: Shown }
  | {
      readonly layer: string;
      readonly from: Shown;
      readonly to: Shown;
      readonly transition: Look;
      /** Over 0 and under 1: the frame before is all the one, and the frame after all the other. */
      readonly progress: number;
    };

/** The middle of a frame is asked for, and a little over, as files round their times to a thousandth or so. */
const OVER = 0.001;

function secondsInto(what: What, into: number, media: readonly Media[]): number {
  if (!('speed' in what)) return into / RATE;
  const its = media.find(({ id }) => id === what.media)?.lasts ?? 0;
  // Past the end of its file its last frame is held.
  // Before its start, where it was begun later than what it is another recording of, its first is.
  return Math.max(0, Math.min(its, what.from + (into + 0.5) * what.speed)) / (RATE * PARTS) + OVER;
}

/** `comes` is for how many frames it becomes what is seen, before which its words are not to be missed, and `goes` the same as it ends. */
function shown(one: Item, frame: number, project: Project, comes: number, goes: number): Shown {
  const { media, frame: shape } = project;
  const item = seenIn(project, one);
  const into = frame - item.at;
  const now = (varying: Varying) => valueAt(varying, into);
  const { place, fit } = placeIn(item, shape);
  const { x, y, size, turn } = place;
  const arriving =
    item.what.kind === 'title'
      ? (movingAt(item.what.appears, into, comes, item.lasts) ??
        leavingAt(item.what.leaves, item.lasts - goes - 1 - into))
      : undefined;
  const stands = { kind: item.what.kind, fit, place: { x: now(x), y: now(y), size: now(size), turn: now(turn) } };
  const { what, zooms, marks } = item;
  const all = item.panes?.[shape];
  const mount = item.mount && all && mountOn(item.mount, all, FRAMES[shape]);
  const pane = mount?.pane ?? all;
  const file = (zooms ?? marks) && 'media' in what ? media.find(({ id }) => id === what.media) : undefined;
  const zoomed = zoomedAt(zooms, stands, file, FRAMES[shape], into, pane);
  const drawn = marksOn(marks, zoomed ? { ...stands, ...zoomed } : stands, size, file, FRAMES[shape], into, pane);
  return {
    item: item.id,
    what: item.what,
    seconds: secondsInto(item.what, into, media),
    clock: frame / RATE,
    place: stands.place,
    ...zoomed,
    ...(fit ? { fit } : {}),
    ...(pane ? { pane } : {}),
    ...(mount ? { mount } : {}),
    opacity: now(item.opacity),
    ...(arriving ? { arriving } : {}),
    ...(drawn ? { marks: drawn } : {}),
    effects: [
      ...item.effects.map(({ id, settings, strength }) => ({
        id,
        settings: settingsAt(settings, into),
        strength: now(strength),
      })),
      ...gradingOf(project, item),
    ],
  };
}

/** The caption of what is said at a frame, as a card, where there is one. */
export function captionShown(project: Project, frame: number): Shown | undefined {
  const spoken = spokenAt(project, frame);
  if (!spoken) return undefined;
  const { caption, into, lasts } = spoken;
  const following = followingAt(project, spoken);
  const arriving = following ? undefined : arrivingAt(project.appears, into, comingOf(project.appears, lasts));
  // By a name of its own, so that the next can be drawn before it is seen.
  const item = `caption ${caption.media} ${caption.i}`;
  const what = captionCard(caption.says, project.pack);
  const place = USUAL_PLACE as Shown['place'];
  return {
    item,
    what,
    seconds: 0,
    clock: frame / RATE,
    place,
    opacity: 1,
    ...(arriving ? { arriving } : {}),
    ...(following ? { following } : {}),
    sits: sitsOf(project, caption.sits),
    effects: [],
  };
}
/** All there is to see at a frame, from the back to the front: what the layers have, behind it what is there where they have nothing, and over it the caption. */
export function seenAt(project: Project, frame: number): Seen[] {
  const [behind, one] = [backdropShown(project, frame), captionShown(project, frame)];
  return [
    ...(behind ? [{ layer: 'backdrop', one: behind }] : []),
    ...layersAt(project, frame),
    ...(one ? [{ layer: 'captions', one }] : []),
  ];
}
/** What is on the layers alone, as nothing else can be chosen. One with nothing on it then is not among them. */
export function layersAt(project: Project, frame: number): Seen[] {
  return project.layers.flatMap(({ id: layer, kind, items }): Seen[] => {
    if (kind !== 'picture') return [];
    const i = items.findIndex((item) => item.at <= frame && frame < endOf(item));
    const [one, next] = [items[i], items[i + 1]];
    if (!one) return [];
    const comes = overlapAt(items, i);
    const over = overlapAt(items, i + 1);
    const alone = (item: Item, comes: number, goes: number): Seen[] =>
      item.what.kind === 'empty' ? [] : [{ layer, one: shown(item, frame, project, comes, goes) }];
    if (!next?.transition || next.at > frame || next.what.kind === 'empty') return alone(one, comes, over);
    // Nothing becomes an empty place, or comes out of one: what is beside it is there whole, and is cut to or from.
    if (one.what.kind === 'empty') return alone(next, over, overlapAt(items, i + 2));
    const progress = (frame - next.at + 1) / (over + 1);
    const { transition } = next;
    return [
      {
        layer,
        from: shown(one, frame, project, comes, over),
        to: shown(next, frame, project, over, overlapAt(items, i + 2)),
        transition,
        progress,
      },
    ];
  });
}

/** A stretch of the video in which a file is heard. */
export interface Heard {
  readonly item: string;
  readonly media: string;
  /** In frames of the video. */
  readonly at: number;
  readonly lasts: number;
  /** Where in the file it begins, in seconds, and how much of that goes by in one. */
  readonly from: number;
  readonly speed: number;
  /** By the frames of the item. */
  readonly volume: Varying;
  /** For how many frames it comes in, by itself or as another goes, and goes out. */
  readonly comes: number;
  readonly goes: number;
  /** How many of those were over before it begins, and how many are still to come as it ends. */
  readonly gone: number;
  readonly left: number;
  /** How much of it is left while something is heard that is not itself to make way. */
  readonly under?: number;
  /** Whether it goes on from the one before as if there were no cut, and the next from it. */
  readonly carriesOn: boolean;
  readonly carriedOn: boolean;
  /** That it is heard by itself as a shot or a card comes, and is on no layer. */
  readonly cue?: true;
}

/** Whether one is the rest of another that was cut in two, and as loud there. */
function carries(before: Item | undefined, one: Item | undefined): boolean {
  if (!before || !one || !('speed' in before.what) || !('speed' in one.what) || endOf(before) !== one.at) return false;
  const [was, is] = [before.what, one.what];
  if (was.media !== is.media || was.speed !== is.speed || was.from + before.lasts * was.speed !== is.from) return false;
  const [out, into] = [fadeAt(before, before.lasts), fadeAt(one, 0)];
  return valueAt(before.volume, before.lasts) === valueAt(one.volume, 0) && out === into;
}

/** All there is to hear: what the layers have, and what comes by itself with shots and cards. */
export const heardIn = (project: Project): Heard[] => [...layersHeard(project), ...cuesHeard(project)];
function layersHeard({ layers, media }: Project): Heard[] {
  return layers.flatMap(({ items, under }) =>
    items.flatMap((item, i): Heard[] => {
      const { id, what, at, lasts, volume, fades = { in: 0, out: 0 } } = item;
      const { gone = 0, left = 0 } = fades;
      if (!('speed' in what) || !media.some((one) => one.id === what.media && one.heard)) return [];
      // Of a fade of its own and one that comes of the shot beside it, the longer holds.
      const [before, after] = [overlapAt(items, i), overlapAt(items, i + 1)];
      const comes = fades.in - gone > before ? fades.in : before;
      const goes = fades.out - left > after ? fades.out : after;
      return [
        {
          item: id,
          media: what.media,
          at,
          lasts,
          from: what.from / (RATE * PARTS),
          speed: what.speed / SPEEDS.usual,
          volume,
          ...{ comes, goes },
          gone: comes === fades.in ? gone : 0,
          left: goes === fades.out ? left : 0,
          ...(under === undefined ? {} : { under }),
          carriesOn: carries(items[i - 1], item),
          carriedOn: carries(item, items[i + 1]),
        },
      ];
    }),
  );
}
