/**
 * What a project is: the files it is made of, and layers of items that each show one of them for a while. This is the
 * shape that is saved, so a key, a kind or an id that has been given out is kept, and what is added has a default in
 * `reading.ts`. Everything in it is counted in whole numbers where it can be, or a cut would drift a little with each edit.
 */
import type { Colour, Pack } from './pack';
import type { Varying } from './varying';

export const VERSION = 1;
/** Frames to a second. */
export const RATE = 30;
/** How long a video can be, in frames: five minutes, as its file is made in memory. */
export const LONGEST = 5 * 60 * RATE;
/** How long one shot can take to become another, in frames. */
export const LONGEST_TRANSITION = 5 * RATE;
/** How long a sound can take to come in from nothing, or to go, in frames. */
export const LONGEST_FADE = 10 * RATE;
export const MOST_LAYERS = { picture: 4, sound: 2 } as const;
/** On one layer. */
export const MOST_ITEMS = 300;
export const MOST_MEDIA = 200;
export const MOST_EFFECTS = 8;
export const MOST_POINTS = 100;
export const MOST_ZOOMS = 20;
export const MOST_MARKS = 12;
/** Of one item, beside its first: one for each of the other shapes. */
export const MOST_RECORDINGS = 3;
export const LONGEST_TEXT = 500;
/** In the address of a browser that is round a clip. */
export const LONGEST_ADDRESS = 80;
export const MOST_SHOTS = 100;
/** In what is said in one shot, and in what is seen in it. */
export const LONGEST_SAID = 2000;
/** In the name of a chapter. */
export const LONGEST_NAME = 60;
export const SPARED = ['hook', 'close'] as const;
export type Spared = (typeof SPARED)[number];
/** In one file, and in one of them. */
export const MOST_CAPTIONS = 1000;
export const LONGEST_CAPTION = 200;
/** Of words whose times are known, in one file: over an hour of talk. */
export const MOST_HEARD = 20_000;

export const FRAMES = {
  wide: { width: 1920, height: 1080 },
  tall: { width: 1080, height: 1920 },
  square: { width: 1080, height: 1080 },
  portrait: { width: 1080, height: 1350 },
} as const;
export type FrameId = keyof typeof FRAMES;

/** Places in a file are counted in hundredths of a frame, and speeds in hundredths, so that one times the other is whole. */
export const PARTS = 100;
export const SPEEDS = { least: 25, most: 400, usual: 100 } as const;
/** How fast a voice reads, in hundredths of how fast it is by itself, and how long it stops after a sentence, in hundredths of a second. */
export const TEMPO = { least: 70, most: 140, usual: 100 } as const;
export const PAUSES = { least: 10, most: 150, usual: 30 } as const;

/** The least and the most each number can be. */
export const LIMITS = {
  x: [-2, 3],
  y: [-2, 3],
  size: [0.01, 10],
  turn: [-3600, 3600],
  opacity: [0, 1],
  volume: [0, 2],
  strength: [0, 1],
} as const;
export type Limited = keyof typeof LIMITS;

export interface Media {
  readonly id: string;
  /** A font is on no layer. It is for the words of cards. */
  readonly kind: 'video' | 'image' | 'sound' | 'font';
  readonly name: string;
  /** How long it is, in hundredths of a frame. An image or a font has no length, and says 0. */
  readonly lasts: number;
  /** In pixels, and 0 for a sound or a font. */
  readonly width: number;
  readonly height: number;
  /** Whether there is sound in it. */
  readonly heard: boolean;
  /** Of a sound that is what a shot says. */
  readonly voice?: Voice;
  /** What is put on the picture as it is said, in order and none over another, where there is any. */
  readonly captions?: readonly Caption[];
  /** When each word in it is said, in order and none over another, where that is known. */
  readonly words?: readonly Caption[];
  /** Of a video, how light it is and which way its colours lean, once that was measured. See `grading.ts`. */
  readonly tone?: Tone;
  /** Of music, where its beats are, once it was listened to for them. See `onbeat.ts`. */
  readonly beats?: Beats;
  /** And where it changes. See `onturn.ts`. */
  readonly turns?: Turns;
  /** Of a sound that is heard by itself as a shot or a card comes. See `cues.ts`. */
  readonly cue?: Cue;
}
/** Where in a file each beat is, in hundredths of a frame and in order, and which of them is the first of a bar. None means that none are clear. */
export interface Beats {
  readonly at: readonly number[];
  readonly bar: number;
}
/** Where in a file music changes, as beats are, how much each stands out, in hundredths, and how many of those that do so most are marked. */
export interface Turns {
  readonly at: readonly number[];
  readonly size: readonly number[];
  readonly marked: number;
}
export const MOST_TURNS = 1000;
export const LARGEST_TURN = 10_000;
/** In one file: some half an hour of them. */
export const MOST_BEATS = 5000;
/** Which kind of effect a sound is, where in it, in hundredths of a frame, is what is to fall on the cut, and how loud it is played, in hundredths. */
export interface Cue {
  readonly of: string;
  readonly hit: number;
  readonly gain: number;
}
export const MOST_GAIN = 3200;
/** Hundredths of a stop: how many there are to one, and the most that any of these is from the middle. */
export const STOP = 100;
export const MOST_TONE = 1500;
/** In hundredths of a stop, from what is half as light as can be, and from grey. What has nothing grey in it says how light it is alone. */
export interface Tone {
  readonly light: number;
  /** Towards orange, or below nought towards blue. */
  readonly warmth?: number;
  /** Towards magenta, or below nought towards green. */
  readonly tint?: number;
}
/** Some of a file: from where in it, and up to where, in hundredths of a frame. */
export interface Span {
  readonly from: number;
  readonly to: number;
}
/** From where in its file it is seen, and up to where, in hundredths of a frame. */
export interface Caption {
  readonly says: string;
  readonly from: number;
  readonly to: number;
  /** Where it is on the picture, where that is not as all of them are. */
  readonly sits?: Sits;
}
/** Where captions are: how their lines lie, and how far down they are. What is not said is as it is without. */
export interface Sits {
  readonly across?: Across;
  readonly down?: Down;
}
/** The same of all of them, which can be at any height, by itself in each shape: 0 is as high as they go, and 100 as low. */
export interface AllSit extends Sits {
  readonly heights?: { readonly [shape in FrameId]?: number };
}
export type Across = 'left' | 'centre' | 'right';
export type Down = 'top' | 'middle' | 'bottom';
/** How a voice reads, by `TEMPO` and `PAUSES`. What is as usual is not said. */
export interface Manner {
  readonly speed?: number;
  readonly pause?: number;
}
/** A voice by its id, and how it reads. */
export interface Aloud extends Manner {
  readonly by: string;
}
/** Who says it, by the name of a voice or `me`, and what, in the parts it was said in. */
export interface Voice extends Aloud {
  readonly parts: readonly Said[];
}
export interface Said {
  readonly says: string;
  /** Where in the file it ends, in hundredths of a frame. The next begins there. */
  readonly ends: number;
}

/** Part of a video or a sound: from where in the file, in hundredths of a frame, and how fast, 100 being as it is. */
interface Part {
  readonly media: string;
  readonly from: number;
  readonly speed: number;
}
export type What =
  | ({ readonly kind: 'video' | 'sound' } & Part)
  | { readonly kind: 'image'; readonly media: string }
  | {
      readonly kind: 'title';
      readonly text: string;
      /** Which card it is. */
      readonly style: string;
      /** What else it says, by name, and a picture on it, where there are any. */
      readonly words?: Readonly<Record<string, string>>;
      readonly picture?: string;
      /** How its words come on, where they are not there at once. */
      readonly appears?: Appearing;
      /** How they leave, where they are not there to the end. `gone` of it is how much is still to come after the item. */
      readonly leaves?: Appearing;
    }
  /** A place on a picture layer that waits for a file, and what was there: a clip or a picture. It is never seen. See `again.ts`. */
  | { readonly kind: 'empty'; readonly of: 'video' | 'image' };

/** How words come on. `appearing.ts` has which ways there are, and one that is not known is as none. */
export interface Appearing {
  readonly id: string;
  readonly by: By;
  /** How long it is from the first of them to the last being at rest, in frames. */
  readonly lasts: number;
  /** How much of that was over before the item begins, where it was cut in the middle of it. */
  readonly gone?: number;
  /** How long the card was before it was cut, by which one that goes on throughout goes on in each of the two. */
  readonly whole?: number;
}
export type By = 'letter' | 'word' | 'all';

/** A shader and what is chosen for it. Which there are is not known here, and one that is not is said by who draws. */
export interface Look {
  readonly id: string;
  readonly settings: Readonly<Record<string, number>>;
}
/** A look over all of a video, and how strong it is. */
export interface Graded extends Look {
  readonly strength: number;
}
/** One of these on an item, where all that is chosen can go from point to point. */
export interface Effect {
  readonly id: string;
  readonly settings: Readonly<Record<string, Varying>>;
  readonly strength: Varying;
}

export interface Place {
  /** Where its middle is, in parts of the frame from the left and from the top. */
  readonly x: Varying;
  readonly y: Varying;
  /** 1 is as large as goes in the frame whole, or as covers it, by `fit`. */
  readonly size: Varying;
  /** In degrees, clockwise. */
  readonly turn: Varying;
}

/**
 * How it lies in the frame at a size of 1, where that is not simply whole. One that is to `cover` is as small as does, whatever
 * is cut off. A video that is to `fill` covers it too, but only in a shape near enough to its own: in any other it is whole, and
 * its edges go on to those of the frame, as `liesIn` has it. Of an image both are the same.
 */
export type Fit = 'fill' | 'cover';
export const isFit = (value: unknown): value is Fit => value === 'fill' || value === 'cover';

/** Where an item is in one shape of frame alone, and how it lies there. All of it is said, so that it stays put there. */
export type Own = Pick<Item, 'place' | 'fit'>;

/** For how many frames a sound comes in, and goes. */
export interface Fades {
  readonly in: number;
  readonly out: number;
  /** How much of the one was over before the item begins, and how much of the other is still to come as it ends. */
  readonly gone?: number;
  readonly left?: number;
}

/**
 * Another recording of what an item shows, by a file of the same kind, which is seen where it suits the shape better. `by` is how
 * much further into its own file it is than the item is into its first, in hundredths of a frame. What is gone in to and
 * drawn on it is its own, as the same thing is elsewhere in another. See `recordings.ts`.
 */
export interface Recording {
  readonly media: string;
  readonly by?: number;
  readonly zooms?: readonly Zoom[];
  readonly marks?: readonly Mark[];
}

/** What an item has for a while, in frames from its start, as points are. It may lie outside the item, once that has been trimmed. */
export interface Moment {
  /** No other of its item has it. A piece that was cut off has the same ones. */
  readonly id: string;
  readonly at: number;
  readonly lasts: number;
}
/** A box in a picture of its own, and not in the frame: from its left, from its top, how wide and how high, in parts of it. */
export type Box = readonly [left: number, top: number, wide: number, high: number];
/** For how long a box of a picture is what is seen of it. See `zoom.ts`. */
export interface Zoom extends Moment {
  readonly box: Box;
}

/** Something drawn on a picture to point at something in it. See `marks.ts`. Both its ends are in parts of the picture itself. */
export interface Mark extends Moment {
  readonly kind: 'arrow' | 'circle' | 'box' | 'underline';
  /** An arrow points at where it goes to. Of a circle and a box they are two corners of what it goes round. */
  readonly from: readonly [across: number, down: number];
  readonly to: readonly [across: number, down: number];
  /** One of the pack, where it is not its accent. */
  readonly colour?: Colour;
  readonly wide?: 'thin' | 'thick';
}
/** A box in the frame, in parts of it from the left and from the top. */
export interface Pane {
  readonly x: number;
  readonly y: number;
  readonly wide: number;
  readonly high: number;
}
export type Panes = { readonly [shape in FrameId]: Pane };
export type MountKind = 'plain' | 'browser' | 'phone';
/** What is round a clip, in its part of the frame, and what stands in the address of a browser. See `mounts.ts`. */
export interface Mount {
  readonly kind: MountKind;
  readonly says?: string;
}

/** What is on one layer for a while. A sound has a place, an opacity and effects too, which nothing reads. */
export interface Item {
  readonly id: string;
  /** Which frame of the video it begins at, and for how many it is there. */
  readonly at: number;
  readonly lasts: number;
  readonly what: What;
  readonly place: Place;
  readonly fit?: Fit;
  /** Those shapes in which it lies otherwise. See `placeIn`, by which alone it is asked where it is. */
  readonly shapes?: { readonly [key in FrameId]?: Own };
  /** The part of the frame that it is laid in as if that were all of it, one for each shape, and cut off at. See `panes.ts`. */
  readonly panes?: Panes;
  /** What is round it there. One that has this has a part of the frame as well. */
  readonly mount?: Mount;
  readonly opacity: Varying;
  readonly volume: Varying;
  readonly fades?: Fades;
  readonly effects: readonly Effect[];
  /** Of a video or an image, in order and none over another, where there are any. */
  readonly zooms?: readonly Zoom[];
  /** The same of what is drawn on it, by when each comes. Any may be there with any other. */
  readonly marks?: readonly Mark[];
  /** The same thing in another form, for the shapes that suits, where there is any. */
  readonly recordings?: readonly Recording[];
  /** How the one before becomes this one. It is there exactly where the two overlap. */
  readonly transition?: Look;
  /** Which shot of the script it was filmed for. That can be gone since. */
  readonly shot?: string;
  /** That what is said of the colours of all the video is not for this one. */
  readonly ungraded?: true;
  /** Of what has a picture, what is heard as it comes: the kind of a sound, or `none`, where that is not as usual. */
  readonly cue?: string;
}

export interface Layer {
  readonly id: string;
  readonly kind: 'picture' | 'sound';
  /** In order. See `fits`. */
  readonly items: readonly Item[];
  /** Of a sound layer that makes way for whatever is said on the others: how much of it is left meanwhile, from 0 to 1. */
  readonly under?: number;
  /** What somebody calls it. One with no name is called after what is on it. */
  readonly name?: string;
}
/** The longest that the name of a layer can be, in letters. */
export const LONGEST_LAYER_NAME = 30;

/** One shot of a script: what is said in it, and what is seen. */
export interface Shot {
  readonly id: string;
  readonly says: string;
  readonly sees: string;
  /** What it is for, where that is not to be in a chapter. The hook is always first in a script, and the close last. */
  readonly part?: 'hook' | 'close';
  /** That a chapter begins with it, and what that is called, which can be nothing. The first in no hook begins one anyway. */
  readonly chapter?: string;
  /** What was said here in the video that this one began as, until it says something of its own. */
  readonly like?: string;
}

/** Everything that is looked for before a video is saved. An id is kept once given out, as what was let be goes by it. `checks.ts` has what each says. */
export const CHECKS = ['missing', 'hook', 'long-hook', 'plan', 'shots', 'black', 'backdrop', 'card', 'picture', 'hush', 'uneven', 'silent', 'captions', 'over', 'bare', 'place', 'unpictured', 'empty-place', 'recording'] as const; // prettier-ignore
export type CheckId = (typeof CHECKS)[number];
/** One of them that somebody has let be, and how much there was of it then: so many times, or so many seconds. */
export interface LetBe {
  readonly check: CheckId;
  readonly much: number;
}

/** Where the words of a post can be set out for, and how many letters each can have. An id is kept once given out. */
export type PostPlace = 'linkedin' | 'youtube';
export const LONGEST_POST = 5000;

export interface Project {
  readonly version: typeof VERSION;
  readonly frame: FrameId;
  /** How many ids have been given out. None is given twice, or undoing could bring back two of one. */
  readonly made: number;
  readonly media: readonly Media[];
  /** From the back to the front. */
  readonly layers: readonly Layer[];
  /** How its cards look, where that was ever said. */
  readonly pack?: Pack;
  /** What is to be said and seen, in order, where any of it was written. */
  readonly script?: readonly Shot[];
  /** The parts of the plan that somebody has said it is to do without. See `plan.ts`. */
  readonly without?: readonly Spared[];
  /** What the checks found that somebody wants as it is. See `letting.ts`. */
  readonly letBe?: readonly LetBe[];
  /** How it is read aloud, where that is not as usual. See `aloudOf`. */
  readonly aloud?: Aloud;
  /** How the words of its captions come on, where they are not there at once. */
  readonly appears?: Appearing;
  /** How its captions go by the words as they are said, where it is not for its pack to say. `following.ts` has which there are. */
  readonly follows?: string;
  /** Where its captions are, where it is not for its pack to say. */
  readonly sits?: AllSit;
  /** The look over all its pictures, where it is not for its pack to say. See `gradeOf`. */
  readonly grade?: Graded;
  /** That its clips are evened out, with each other or to look like the one that is named. */
  readonly evened?: { readonly to?: string };
  /** That something is heard as shots become others and titles come, and how loud all of it is, 1 being as usual. */
  readonly cues?: { readonly volume: number };
  /** The words that go with it where it is posted, once somebody has changed them. Until then `post.ts` has them by the script. */
  readonly post?: { readonly [place in PostPlace]?: string };
}

export const USUAL_PLACE: Place = { x: 0.5, y: 0.5, size: 1, turn: 0 };
export const USUAL_TRANSITION: Look = { id: 'Fade', settings: {} };

export const newProject = (frame: FrameId = 'wide'): Project => ({
  version: VERSION,
  frame,
  made: 2,
  media: [],
  layers: [
    { id: 'n1', kind: 'sound', items: [] },
    { id: 'n2', kind: 'picture', items: [] },
  ],
});

/** Every file that an item is seen or heard by, in whichever shape. A card has its picture beside that. */
export const filesOf = ({ what, recordings = [] }: Item): readonly string[] =>
  'media' in what ? [what.media, ...recordings.map(({ media }) => media)] : [];
export const endOf = ({ at, lasts }: Item): number => at + lasts;
export const lengthOf = ({ layers }: Project): number =>
  Math.max(0, ...layers.flatMap(({ items }) => items.slice(-1).map(endOf)));

/** How long the one before it goes on beside this one, in frames. */
export const overlapAt = (items: readonly Item[], i: number): number => {
  const [before, one] = [items[i - 1], items[i]];
  return before && one ? Math.max(0, endOf(before) - one.at) : 0;
};

/**
 * The one rule of a layer: its items begin and end in their order, never three at once, and none takes too long to become
 * the next. All of one may be spent in becoming another.
 */
export const fits = (items: readonly Item[]): boolean =>
  items.every((one, i) => {
    const [before, second] = [items[i - 1], items[i - 2]];
    return (
      (!before || (before.at <= one.at && endOf(before) <= endOf(one))) &&
      (!second || endOf(second) <= one.at) &&
      overlapAt(items, i) <= LONGEST_TRANSITION
    );
  });

/** No longer than a title can be, or than `most`, and with no half of a letter at its end, as those made of two could leave. */
export const cutShort = (text: string, most: number = LONGEST_TEXT): string =>
  text.slice(0, most).replace(/[\uD800-\uDBFF]$/, '');

/** Whether this can be on a layer of that kind. The sound of a video can be on one of its own. */
export const suits = (what: What, kind: Layer['kind']): boolean => (what.kind === 'sound') === (kind === 'sound');

/** How many frames there are of its file from where it begins, or no end of them. */
export function footageOf(what: What, media: readonly Media[]): number {
  if (!('speed' in what)) return Infinity;
  const lasts = media.find(({ id }) => id === what.media)?.lasts ?? 0;
  return Math.max(0, Math.floor((lasts - what.from) / what.speed));
}
