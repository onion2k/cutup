/**
 * What makes the videos of one person look alike: colours, fonts, and the words that never change. A project carries its
 * own copy, so that nothing it was not told of can change how it looks. One that carries none goes by `USUAL_PACK`.
 */
import { LONGEST_TEXT, type Project } from './project';

export const COLOURS = ['paper', 'ink', 'accent', 'second', 'subject'] as const;
export type Colour = (typeof COLOURS)[number];
export const FONTS = ['heading', 'body', 'label'] as const;
export type Font = (typeof FONTS)[number];

export interface Pack {
  /** Each as `#rrggbb`. */
  readonly colours: Readonly<Record<Colour, string>>;
  /** Each by the id of a file. Where there is none, it is the browser's own. */
  readonly fonts: Readonly<Partial<Record<Font, string>>>;
  /** Words by name, that every card can use: `series`, `name`, `role` and `link`. */
  readonly always: Readonly<Record<string, string>>;
}

export const USUAL_PACK: Pack = {
  colours: { paper: '#f3f3f2', ink: '#0a0a0a', accent: '#002fa7', second: '#ffe500', subject: '#ffb0a3' },
  fonts: {},
  always: {},
};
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
const cut = (text: string) => text.slice(0, LONGEST_TEXT).replace(/[\uD800-\uDBFF]$/, '');
