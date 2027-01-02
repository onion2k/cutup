/**
 * The cards there are: what a title in a project looks like, by its `style`. Each is a ground with marks on it, a picture
 * and lines of words, and says where each of them goes in each shape. Only the words differ from one video to the next. A
 * pack can have a look of its own for any of them, and cards that are not here at all.
 * Places are in pixels of the whole frame, from the left and the top: how far, how wide and how high.
 */
import { MORE, moreOf, type Figure } from './figures';
import { offered, packOf, type CardStart, type Colour, type Font, type Pack } from './pack';
import { FRAMES, type Across, type FrameId, type Project, type What } from './project';

export type Box = readonly [left: number, top: number, width: number, height: number];
export type Boxes = { readonly [shape in FrameId]: Box };
export type Title = Extract<What, { kind: 'title' }>;

export interface Mark {
  readonly colour: Colour;
  readonly at: Boxes;
  /** The colour of a line all round it. */
  readonly edge?: Colour;
}
export interface Line {
  /** Which words: `text` is what the title itself says. The rest are its own by that name, or else the pack's. */
  readonly name: string;
  /** What it says instead, where there are words by that name at all. */
  readonly says?: string;
  readonly font: Font;
  readonly most: number;
  readonly least: number;
  readonly colour: Colour;
  /** The colour of a block behind the words, just as wide as they are. */
  readonly block?: Colour;
  readonly at: Boxes;
  /** Laid as credits are, by `listing.ts`: who did what, a line each. */
  readonly list?: true;
  /** How it lies in its box, whichever way it is read. Where nothing is said it begins at the side it is read from. */
  readonly across?: Across;
  /** Whether it is in the middle between the top and the bottom of its box, and not at the top. */
  readonly middle?: true;
}
export interface Card {
  readonly name: string;
  /** Nothing behind it, for one that lies over a video. */
  readonly ground?: Colour;
  readonly marks: readonly Mark[];
  readonly picture?: Boxes;
  readonly lines: readonly Line[];
  /** What is drawn of its own text, by `figures.ts`. No card of a pack has any. */
  readonly figure?: Figure;
  /** What is typed for each video beside its text, by name, and how that is asked for. */
  readonly asks: Readonly<Record<string, string>>;
}

/** A box in each of the four shapes. */
export const all = (wide: Box, square: Box, portrait: Box, tall: Box): Boxes => ({ wide, square, portrait, tall });
/** The bar along the top, whose series it is of, and the rule under that. */
const TOP: Pick<Card, 'marks' | 'lines'> = {
  marks: [
    { colour: 'ink', at: all([0, 0, 1920, 16], [0, 0, 1080, 16], [0, 0, 1080, 16], [0, 0, 1080, 16]) },
    { colour: 'ink', at: all([0, 144, 1920, 6], [0, 124, 1080, 6], [0, 144, 1080, 6], [0, 368, 1080, 6]) },
  ],
  lines: [{ name: 'series', font: 'heading', most: 50, least: 30, colour: 'ink', at: all([112, 52, 1696, 64], [80, 44, 920, 56], [80, 52, 920, 64], [80, 284, 920, 64]) }], // prettier-ignore
};
const label = (name: string, at: Boxes, more: Partial<Line> = {}): Line => ({ name, font: 'label', most: 34, least: 24, colour: 'ink', at, ...more }); // prettier-ignore

export const CARDS = {
  title: {
    name: 'Title',
    text: 'Your title',
    ground: 'paper',
    marks: [
      ...TOP.marks,
      { colour: 'subject', at: all([112, 224, 1000, 12], [80, 160, 920, 12], [80, 200, 920, 12], [80, 410, 920, 12]) },
    ],
    picture: all([1180, 220, 660, 800], [540, 620, 460, 420], [440, 740, 580, 580], [560, 850, 440, 390]),
    lines: [
      ...TOP.lines,
      label('topic', all([112, 256, 1000, 50], [80, 188, 920, 50], [80, 232, 920, 50], [80, 436, 920, 50])),
      { name: 'text', font: 'heading', most: 136, least: 44, colour: 'ink', at: all([112, 330, 1040, 580], [80, 250, 920, 360], [80, 300, 920, 420], [80, 500, 920, 340]) }, // prettier-ignore
      label('name', all([112, 950, 1000, 50], [80, 980, 440, 50], [80, 1250, 340, 50], [80, 1180, 440, 50])),
    ],
    asks: { topic: 'Subject' },
  },
  credits: {
    name: 'Credits',
    text: 'Thanks for watching',
    ground: 'paper',
    marks: [
      ...TOP.marks,
      { colour: 'ink', at: all([0, 780, 1920, 300], [0, 720, 1080, 360], [0, 930, 1080, 420], [0, 880, 1080, 1040]) },
    ],
    picture: all([880, 170, 980, 590], [240, 380, 600, 330], [80, 470, 920, 445], [240, 630, 600, 240]),
    lines: [
      ...TOP.lines,
      { name: 'text', font: 'heading', most: 136, least: 44, colour: 'ink', at: all([112, 190, 740, 380], [80, 144, 920, 120], [80, 176, 920, 160], [80, 390, 920, 120]) }, // prettier-ignore
      { name: 'link', font: 'body', most: 50, least: 30, colour: 'paper', block: 'accent', at: all([112, 600, 740, 100], [80, 276, 920, 90], [80, 350, 920, 100], [80, 526, 920, 90]) }, // prettier-ignore
      label('name', all([112, 850, 760, 46], [80, 758, 920, 42], [80, 980, 920, 46], [80, 920, 920, 42]), { says: 'Written and filmed by', colour: 'second' }), // prettier-ignore
      { name: 'name', font: 'body', most: 50, least: 30, colour: 'paper', at: all([112, 900, 760, 70], [80, 804, 920, 66], [80, 1030, 920, 70], [80, 966, 920, 66]) }, // prettier-ignore
      label('music', all([960, 850, 848, 46], [80, 898, 920, 42], [80, 1150, 920, 46], [80, 1060, 920, 42]), { says: 'Music', colour: 'second' }), // prettier-ignore
      { name: 'music', font: 'body', most: 50, least: 30, colour: 'paper', at: all([960, 900, 848, 70], [80, 944, 920, 66], [80, 1200, 920, 70], [80, 1106, 920, 66]) }, // prettier-ignore
    ],
    asks: { music: 'Music' },
  },
  strip: {
    name: 'Name strip',
    text: '',
    marks: [{ colour: 'paper', edge: 'ink', at: all([112, 700, 620, 168], [80, 700, 560, 168], [80, 900, 560, 168], [80, 900, 560, 168]) }], // prettier-ignore
    lines: [
      { name: 'name', font: 'heading', most: 60, least: 34, colour: 'ink', at: all([148, 720, 548, 74], [116, 720, 488, 74], [116, 920, 488, 74], [116, 920, 488, 74]) }, // prettier-ignore
      label('role', all([148, 802, 548, 44], [116, 802, 488, 44], [116, 1002, 488, 44], [116, 1002, 488, 44]), { most: 30, least: 22 }), // prettier-ignore
    ],
    asks: {},
  },
  // Under the name strip, so that both can be there at once.
  captions: {
    name: 'Captions',
    text: 'What is said, as it is said',
    marks: [],
    lines: [{ name: 'text', font: 'body', most: 54, least: 34, colour: 'ink', block: 'second', at: all([112, 884, 1696, 164], [80, 892, 920, 164], [80, 1120, 920, 164], [80, 1084, 920, 164]) }], // prettier-ignore
    asks: {},
  },
  list: {
    name: 'Rolling credits',
    text: 'Written by: Your name\nFilmed by: Your name\n\nMusic\nName of the song\n\nThanks for watching',
    moves: 'roll',
    ground: 'ink',
    marks: [],
    lines: [{ name: 'text', font: 'body', most: 64, least: 30, colour: 'paper', list: true, at: all([160, 90, 1600, 900], [80, 60, 920, 960], [80, 80, 920, 1190], [80, 290, 920, 940]) }], // prettier-ignore
    asks: {},
  },
  // Along the top, as captions and a name strip are at the bottom.
  ticker: {
    name: 'Running line',
    text: 'What everybody ought to know, running along the top',
    moves: 'ticker',
    marks: [{ colour: 'ink', at: all([0, 0, 1920, 96], [0, 0, 1080, 96], [0, 0, 1080, 96], [0, 280, 1080, 96]) }],
    lines: [{ name: 'text', font: 'body', most: 50, least: 30, colour: 'paper', at: all([40, 14, 1840, 68], [40, 14, 1000, 68], [40, 14, 1000, 68], [70, 294, 940, 68]) }], // prettier-ignore
    asks: {},
  },
} as const satisfies Record<
  string,
  Card & {
    /** What it is to say before anyone has typed. */ readonly text: string;
    /** How it moves from the start. */ readonly moves?: string;
  }
>;
export type CardId = keyof typeof CARDS;
/**
 * Those that came after there were packs. One made before them could not say whether it has them, so they are always on
 * offer, in its colours and its fonts.
 */
export const LATER = ['list', 'ticker'] as const satisfies readonly CardId[];
/** The cards that end a video. What is put at its end goes before them. */
export const CLOSING = ['credits', 'list'] as const satisfies readonly CardId[];
export const isTitleOf = (what: What, style: string): boolean => what.kind === 'title' && what.style === style;
/** Where those of these cards begin that a layer ends with, which is past its last item where it ends with none. */
export function closingAt(items: readonly { readonly what: What }[], styles: readonly string[]): number {
  let at = items.length;
  while (at > 0 && styles.some((style) => isTitleOf(items[at - 1]!.what, style))) at--;
  return at;
}
export const CARD_IDS = Object.keys(CARDS) as CardId[];

/** As much of the frame as this is from one side to the other, as the lines of a frame a little way in are. */
const ACROSS = 0.9;
/** What is behind a voice with nothing filmed for it. No card of a pack can be called this, as it is no name. */
export const BACKDROP = 'no clip';
/** The same where there is something in parts of the frame. Lines that run on behind clips would look like a fault, unless a pack has them. */
export const BEHIND = 'behind parts';
/**
 * The title card with nothing of any one video on it: its ground, what goes from one side of the frame to the other,
 * and whose series it is. A line under a title that is not there would only look as if something were missing.
 */
function backdropOf(pack: Pack | undefined, behind: boolean): Card {
  const title = cardOf({ style: 'title' }, pack);
  const { ground = 'paper', lines } = title;
  const marks = behind && title === CARDS.title ? [] : title.marks;
  const crosses = ({ at }: Mark) =>
    Object.entries(FRAMES).every(([shape, { width, height }]) => {
      const [, , wide, high] = at[shape as FrameId];
      return wide >= ACROSS * width || high >= ACROSS * height;
    });
  return { name: 'Background', ground, marks: marks.filter(crosses), lines: lines.filter(({ name }) => name === 'series'), asks: {} }; // prettier-ignore
}

/** What a title looks like: as its pack says, or as the card of its name here, or as the plainest where there is neither. */
export function cardOf({ style }: Pick<Title, 'style'>, pack: Pack | undefined): Card {
  if (style === BACKDROP || style === BEHIND) return backdropOf(pack, style === BEHIND);
  const its = pack?.cards && Object.hasOwn(pack.cards, style) ? pack.cards[style]!.look : undefined;
  return its ?? (Object.hasOwn(CARDS, style) ? CARDS[style as CardId] : (moreOf(style) ?? CARDS.title));
}
/** A title without the picture on it. */
export function unpictured(title: Title): Title {
  const next: { -readonly [key in keyof Title]: Title[key] } = { ...title };
  delete next.picture;
  return next;
}
/** What a card is to say as it is put in, and with which picture. */
export const startOf = (style: string, pack: Pack | undefined): Omit<CardStart, 'look'> => {
  const its = pack?.cards && Object.hasOwn(pack.cards, style) ? pack.cards[style]! : undefined;
  if (!its) return { text: Object.hasOwn(CARDS, style) ? CARDS[style as CardId].text : (moreOf(style)?.text ?? '') };
  const { text, picture, appears, leaves } = its;
  return { text, ...(picture ? { picture } : {}), ...(appears ? { appears } : {}), ...(leaves ? { leaves } : {}) };
};
/** The card that every caption is on, which nobody puts in by hand. */
export const CAPTIONS: CardId = 'captions';
/** A caption as a title. */
export const captionCard = (text: string, pack: Pack | undefined): Title => {
  const { picture } = startOf(CAPTIONS, pack);
  return { kind: 'title', text, style: CAPTIONS, ...(picture ? { picture } : {}) };
};
/**
 * Every card that can be put in: those that are here, but for what the pack leaves out, those that are drawn in the style of any
 * pack, and those that only it has.
 */
export function cardsIn(project: Project): readonly string[] {
  const { cards } = offered(project);
  const own = Object.entries(project.pack?.cards ?? {}).flatMap(([id, { look }]) => (look && !Object.hasOwn(CARDS, id) ? [id] : [])); // prettier-ignore
  return [
    ...CARD_IDS.filter((id) => id !== CAPTIONS && (!cards || cards.has(id) || LATER.some((one) => one === id))),
    ...Object.keys(MORE).filter((id) => !own.includes(id)),
    ...own,
  ];
}
/** What a line of a card says, which can be nothing. */
export function saidBy({ name, says, font }: Line, title: Title, pack: Pack): string {
  const text = name === 'text' ? title.text : (title.words?.[name] ?? pack.always[name] ?? '');
  if (!text.trim()) return '';
  // Only what is typed over several lines is laid in them.
  const said = says ?? (name === 'text' ? text : text.replace(/\s+/g, ' '));
  return font === 'label' ? said.toUpperCase() : said;
}
/** The words by which a title is known among others. */
export const nameOfTitle = (title: Title, pack: Pack | undefined): string =>
  (cardOf(title, pack).figure ? title.text.trim().split('\n')[0]! : title.text).replace(/\s+/g, ' ').trim() ||
  cardOf(title, pack).name;
/** What a card says that is the same on every card, by name, and how that is asked for. */
export const ALWAYS: Readonly<Record<string, string>> = { series: 'Series', name: 'Your name', role: 'What you do', link: 'Link' }; // prettier-ignore

/**
 * What is typed for each video of the words that some lines have: by name, and how each is asked for. What a card says of
 * itself is asked for already, as are the words of every card.
 */
export function asked(lines: readonly Line[], words: Readonly<Record<string, unknown>>): Record<string, string> {
  const names = new Set(
    lines.map(({ name }) => name).filter((name) => name !== 'text' && !Object.hasOwn(ALWAYS, name)),
  );
  return Object.fromEntries([...names].map((name) => {
    const its = Object.hasOwn(words, name) ? words[name] : undefined;
    return [name, (typeof its === 'string' && its.trim() && its.slice(0, 60)) || name[0]!.toUpperCase() + name.slice(1)];
  })); // prettier-ignore
}

/** The files that the cards of a project are drawn from: its fonts, and the pictures on them. */
export function filesOfCards(project: Project): readonly string[] {
  const titles = project.layers.flatMap(({ items }) => items.flatMap(({ what }) => (what.kind === 'title' ? [what] : []))); // prettier-ignore
  if (project.media.some(({ captions }) => captions)) titles.push(captionCard('', project.pack));
  // A voice may have nothing filmed for it, or a place still be empty, and what is behind it then has words too.
  if (
    project.media.some(({ voice }) => voice) ||
    project.layers.some(({ items }) => items.some(({ what }) => what.kind === 'empty'))
  )
    titles.push({ kind: 'title', text: '', style: BACKDROP });
  if (!titles.length) return [];
  return [...new Set([...Object.values(packOf(project).fonts), ...titles.flatMap(({ picture }) => picture ?? [])])];
}
