/**
 * What makes the videos of one person look alike: colours, fonts, and the words that never change. A project carries its
 * own copy, so that nothing it was not told of can change how it looks. One that carries none goes by `USUAL_PACK`.
 */
import type { Card } from './cards';
import {
  LONGEST_TEXT,
  LONGEST_TRANSITION,
  USUAL_TRANSITION,
  type Across,
  type Graded,
  type Look,
  type Media,
  type Project,
  type Appearing,
} from './project';

export const COLOURS = ['paper', 'ink', 'accent', 'second', 'subject'] as const;
export type Colour = (typeof COLOURS)[number];
export const FONTS = ['heading', 'body', 'label'] as const;
export type Font = (typeof FONTS)[number];

/** Which pack a project's copy was made from. */
export interface From {
  readonly id: string;
  readonly name: string;
  /** Goes up with each change to the pack, by which one that has changed since is known. */
  readonly made: number;
  /** Its files that the project has, each by its id in the pack, and what that is in the project. */
  readonly files: Readonly<Record<string, string>>;
}
/** What a card of one kind has on it when it is put in. */
export interface CardStart {
  readonly text: string;
  readonly picture?: string;
  /** How its words come on and leave, where they do. */
  readonly appears?: Appearing;
  readonly leaves?: Appearing;
  /** What it looks like, where that is not as the card of its name here does. One of a name of its own always says. */
  readonly look?: Card;
}
/** For how many frames one thing becomes the next, where a pack says so. 0 is a cut. */
export interface Joins {
  readonly shots?: number;
  /** A card, and whatever is beside it. */
  readonly cards?: number;
}
export type PlannedKind = 'hook' | 'title' | 'chapter' | 'close' | 'credits';
/** One part of what every video with a pack is to be made of. */
export interface Planned {
  readonly kind: PlannedKind;
  readonly name?: string;
  /** What goes in it. */
  readonly says?: string;
  /** About how long it is. */
  readonly seconds: number;
}
export interface Pack {
  /** Each as `#rrggbb`. */
  readonly colours: Readonly<Record<Colour, string>>;
  /** Each by the id of a file. Where there is none, it is the browser's own. */
  readonly fonts: Readonly<Partial<Record<Font, string>>>;
  /** Words by name, that every card can use: `series`, `name`, `role` and `link`. */
  readonly always: Readonly<Record<string, string>>;
  /** Where it came from. A project that never had a pack has none of this, nor of the next three. */
  readonly from?: From;
  /** The cards that are offered, by which they are. All are where nothing is said. */
  readonly cards?: Readonly<Record<string, CardStart>>;
  /** The transitions that are offered, of which the first is the usual one. */
  readonly transitions?: readonly Look[];
  /** The effects that are offered, and how each is set as it is put on. */
  readonly effects?: readonly Look[];
  /** How long it takes. Where nothing is said it is as usual, and nothing that is there already is changed. */
  readonly joins?: Joins;
  /** How captions go by the words as they are said, in a video that says nothing of it itself. */
  readonly follows?: string;
  /** How the lines of captions lie in such a one. How far down they are is for their card to say. */
  readonly across?: Across;
  /** The look over all the pictures of a video that says nothing of it itself. */
  readonly grade?: Graded;
  /** What a video with it is made of, in order. It is as usual where nothing is said, by `outline.ts`. */
  readonly plan?: readonly Planned[];
}
/** A pack by itself, with files of its own. Those are known by ids of its own, and any of them that is no font is a clip. */
export interface Packed extends Pack {
  readonly from: From;
  readonly media: readonly Media[];
}

/**
 * What the ids of the looks that come with Cutup begin with. Those say no words of their own, so whatever was typed on one is
 * whoever's typed it, and goes along to the next.
 */
export const READY = 'ready-';
export const isReady = (from: From | undefined): boolean => !!from?.id.startsWith(READY);

/** How many cards a pack can have, and how many transitions or effects, which is more than anyone would look through. */
export const MOST_CARDS = 20;
export const MOST_LOOKS = 50;

export const USUAL_PACK: Pack = {
  colours: { paper: '#f3f3f2', ink: '#0a0a0a', accent: '#002fa7', second: '#ffe500', subject: '#ffb0a3' },
  fonts: {},
  always: {},
};
/** How one shot becomes the next before anyone says. */
export const usualIn = ({ pack }: Project): Look => pack?.transitions?.[0] ?? USUAL_TRANSITION;
export const packOf = ({ pack }: Project): Pack => pack ?? USUAL_PACK;

export const isColour = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/.test(value);
/** How many words by name one card, or a pack, can have, and what a name can be. */
export const MOST_WORDS = 20;
export const isName = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z][\w-]{0,60}$/.test(value);

/** Words by name as they are kept: those that are known to be some, none too long, and none that say nothing. */
export function wordsFrom(value: Readonly<Record<string, unknown>>): Record<string, string> {
  const all = Object.entries(value).flatMap(([name, text]) =>
    isName(name) && typeof text === 'string' && text ? [[name, cut(text)] as const] : [],
  );
  return Object.fromEntries(all.slice(0, MOST_WORDS));
}
/** How long things take to become each other as it is kept: each by itself, and nothing at all where neither can be. */
export function joinsFrom({ shots, cards }: { readonly [key in keyof Joins]: unknown }): Joins | undefined {
  const can = (value: unknown): value is number =>
    Number.isInteger(value) && (value as number) >= 0 && (value as number) <= LONGEST_TRANSITION;
  // With 0 added there is no nought below nought, which is not kept as one when it is saved.
  const all = { ...(can(shots) ? { shots: shots + 0 } : {}), ...(can(cards) ? { cards: cards + 0 } : {}) };
  return Object.keys(all).length ? all : undefined;
}
const cut = (text: string) => text.slice(0, LONGEST_TEXT).replace(/[\uD800-\uDBFF]$/, '');

/**
 * The id of the next file of a pack. No other has had it, even one taken out before the pack was last kept, as a project that
 * has the pack on would take the one for the other.
 */
export const nextId = ({ media, from }: Packed): string =>
  `n${Math.max((from.made % 1e9) * 1000, ...media.map(({ id }) => Number(id.slice(1)))) + 1}`;

/** For a file of a pack, by its id there, the id it has in the project, or is to have. */
export type Ready = Readonly<Record<string, string>>;
/** The same by each name, as `to` has it, without those it has nothing for. */
export const mapped = <T, U>(all: Readonly<Record<string, T>>, to: (one: T) => U | undefined): Record<string, U> =>
  Object.fromEntries(Object.entries(all).flatMap(([key, one]) => {
    const its = to(one);
    return its === undefined ? [] : [[key, its]];
  })); // prettier-ignore

/** Which of a pack's files a project has, by their ids there and here. */
export const hadFrom = ({ pack, media }: Project, id: string): Ready =>
  pack?.from?.id === id
    ? mapped(pack.from.files, (its) => (media.some((one) => one.id === its) ? its : undefined))
    : {};

/** What the panels show of all there is: what the pack has, and what is used here all the same. Nothing where all is. */
export function offered(project: Project): {
  readonly transitions?: ReadonlySet<string>;
  readonly effects?: ReadonlySet<string>;
  readonly cards?: ReadonlySet<string>;
} {
  // prettier-ignore
  const { transitions, effects, cards } = packOf(project);
  const items = project.layers.flatMap(({ items }) => items);
  return {
    ...(transitions ? { transitions: new Set([...transitions, ...items.flatMap(({ transition }) => transition ?? [])].map(({ id }) => id)) } : {}), // prettier-ignore
    ...(effects
      ? { effects: new Set([...effects, ...items.flatMap(({ effects }) => effects)].map(({ id }) => id)) }
      : {}),
    ...(cards ? { cards: new Set([...Object.keys(cards), ...items.flatMap(({ what }) => (what.kind === 'title' ? what.style : []))]) } : {}), // prettier-ignore
  };
}
