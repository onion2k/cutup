/**
 * A pack made by whatever writes from a description: the text to give it, and what comes back. The page asks nobody: both
 * go by way of the clipboard. An answer is read as if anyone had written it. It can be in the middle of other words, and
 * have only what is to change.
 */
import { canLeave, COMING, wayOf, WAYS } from './appearing';
import { ALWAYS, cardOf, type Card } from './cards';
import { LEAST_BOX, lookFrom, MOST_PARTS, SHAPES, SIZES } from './look';
import { listOf, loose, nameOf, type Loose } from './loose';
import { COLOURS, FONTS, isColour, joinsFrom, MOST_CARDS, type Packed } from './pack';
import { cardsOf } from './packing';
import { FRAMES, LONGEST_TEXT, LONGEST_TRANSITION, RATE, VERSION, type Look } from './project';
import { readPack } from './reading';

/** A transition or an effect that is known here, which only the page can say. */
export interface Known {
  readonly id: string;
  readonly name: string;
  /** What can be set of it, in words. */
  readonly settings: string;
}
export interface AllKnown {
  readonly transitions: readonly Known[];
  readonly effects: readonly Known[];
}
/** More than any answer is. What is longer is no answer, and is not gone through. */
const LONGEST = 400_000;
const PARTS = ['name', 'colours', 'fonts', 'always', 'cards', 'transitions', 'effects', 'joins'] as const;

/** The pack as an answer would have it: files by their names, and every card as it looks. */
function written(pack: Packed): unknown {
  const called = (id: string | undefined) => pack.media.find((one) => one.id === id)?.name;
  const cards = Object.entries(cardsOf(pack)).map(([style, { text, picture, appears, leaves }]) => {
    const look: Card = cardOf({ style }, pack);
    return [
      style,
      {
        text,
        ...(picture ? { picture: called(picture) } : {}),
        ...(appears ? { appears } : {}),
        ...(leaves ? { leaves } : {}),
        look: { ...look, text: undefined },
      },
    ];
  });
  return {
    name: pack.from.name,
    colours: pack.colours,
    fonts: Object.fromEntries(Object.entries(pack.fonts).map(([name, id]) => [name, called(id)])),
    always: pack.always,
    cards: Object.fromEntries(cards) as object,
    ...(pack.transitions ? { transitions: pack.transitions } : {}),
    ...(pack.effects ? { effects: pack.effects } : {}),
    ...(pack.joins ? { joins: pack.joins } : {}),
  };
}

/** The text to copy. */
export function briefFor(pack: Packed, wish: string, known: AllKnown): string {
  const files = (kind: string) => pack.media.filter((one) => one.kind === kind).map(({ name }) => JSON.stringify(name)).join(', ') || 'none'; // prettier-ignore
  const list = (all: readonly Known[]) => all.map(({ id, name, settings }) => `- ${id}: ${name}${settings ? `. Settings: ${settings}` : ''}`).join('\n'); // prettier-ignore
  const sizes = SHAPES.map((shape) => `${shape} ${FRAMES[shape].width} x ${FRAMES[shape].height}`).join(', ');
  return `You are designing a pack for a video editor. A pack makes one person's videos look alike: its colours, its fonts, the words that are on every card, the cards themselves, and which transitions and effects are on offer.

What is wanted:
${wish.trim() || 'Something plain and easy to read.'}

Answer with one JSON object and nothing else. Its keys are those of the pack below, which is the pack as it is now. Leave out any key, colour, font or card that is to stay as it is.

- "name": what the pack is called.
- "colours": each of ${COLOURS.join(', ')} as "#rrggbb". "paper" is behind most words and "ink" is most words, so those two have to be far apart in lightness. "accent", "second" and "subject" are for marks and blocks.
- "fonts": which file is used for each of ${FONTS.join(', ')}. The font files at hand are: ${files('font')}. Leave a font out where no file fits. The device's own is used for it.
- "always": words that every card can use, by name: ${Object.keys(ALWAYS).join(', ')}.
- "cards": each by its id, ${MOST_CARDS} at most. "title" is put before the video, "credits" after it, "captions" is what every caption is on as it is said, with no ground and "text" alone, and "list" is credits that roll by after it, "ticker" is a line that runs along over it, and any other id is put over the video. An id has letters and digits alone. "text" is what the card says until somebody types, and "picture" is a file: ${files('image')}. "appears" is how its words come on, and "leaves" how they go, each as {"id": ..., "by": "letter", "word" or "all", "lasts": frames, ${COMING.least} to ${COMING.most}}, and neither where they are just there. The ids are ${Object.keys(WAYS).join(', ')}. "look" is how it looks:
  - "name" is what its button says. "ground" is the colour that fills the frame. Without one, the video is seen behind the card.
  - "marks" are filled boxes, ${MOST_PARTS} at most, each with "colour", "at", and "edge" for the colour of a line round it. A later one lies over an earlier one.
  - "picture" says where the picture goes. It is shown whole, and stands on the bottom of its box.
  - "lines" are words, ${MOST_PARTS} at most, and lie over all else. "name" says which words: "text" is the card's own, ${Object.keys(ALWAYS).join(', ')} are those of every card, and any other name is asked for each time. "says" is a fixed text shown in place of those words, wherever there are any. "font" is one of ${FONTS.join(', ')}; "label" is set in capitals. "most" and "least" are how large the words may be, from ${SIZES.least} to ${SIZES.most}: they are made as large as fits the box. "colour" is that of the words, and "block" of a block behind them. "list" is true for the "text" of a card that is laid as credits, who did what, a line each. "across" is left, centre or right, for how the words lie in the box, and "middle" is true for words halfway down it and not at its top.
  - "asks" says how each of those other names is asked for.
- "at", and "picture" in a look, have a box for each shape of video, as [left, top, width, height] in pixels. The shapes are ${sizes}. Every box has to be inside its frame and at least ${LEAST_BOX} each way, and no words may share room with other words or with the picture. In the tall shape keep all words between 14% and 65% of the height, as phones lay buttons over the rest.
- "transitions": those on offer, the first of which is the usual one, each as {"id": ..., "settings": {...}}.
- "effects": the same.
- "joins": how long a transition takes, as {"shots": ..., "cards": ...}. "shots" is from one shot to the next, and "cards" is between a card and whatever is beside it. Each is a whole number of frames, of which there are ${RATE} in a second, from 0, which is a cut, to ${LONGEST_TRANSITION}. null has it as is usual here.

Text is ${LONGEST_TEXT} characters at most anywhere. A colour on a card is always one of the five names, never a number.

The transitions there are:
${list(known.transitions)}

The effects there are:
${list(known.effects)}

The pack as it is now:
${JSON.stringify(written(pack))}
`;
}

/** Each stretch from a brace to the one that closes it, that is not inside another that could be read. */
function objectIn(text: string): Loose | 'cut short' | undefined {
  let short = false;
  let tries = 0;
  for (let from = text.indexOf('{'); from >= 0 && tries < 100; from = text.indexOf('{', from + 1), tries++) {
    let [depth, quoted, to] = [0, false, from];
    for (; to < text.length; to++) {
      const one = text[to];
      if (quoted) {
        if (one === '\\') to++;
        else if (one === '"') quoted = false;
      } else if (one === '"') quoted = true;
      else if (one === '{') depth++;
      else if (one === '}' && !--depth) break;
    }
    if (to >= text.length) {
      short ||= PARTS.some((part) => text.slice(from).includes(`"${part}"`));
      continue;
    }
    try {
      const read = loose(JSON.parse(text.slice(from, to + 1)));
      if (read && PARTS.some((part) => Object.hasOwn(read, part))) return read;
      // It was a whole object of something else, with nothing in it to look at.
      if (read) from = to;
    } catch {
      // It was only something in braces.
    }
  }
  return short ? 'cut short' : undefined;
}

/** A name as whoever is not sure of it might write it. */
const bare = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

export type Answer =
  | { readonly pack: Packed; /** What was left out. */ readonly problems: readonly string[] }
  | { readonly refused: string };

/** The pack with what an answer says of it. */
export function readAnswer(text: string, pack: Packed, known: AllKnown): Answer {
  const given = text.length > LONGEST ? undefined : objectIn(text);
  if (given === 'cut short')
    return { refused: 'The answer is not all there. Copy the whole of it, to its last brace.' };
  if (!given) return { refused: 'There is no pack in that. It is to have the answer as it came, braces and all.' };
  const problems: string[] = [];
  const say = (what: string) => problems.push(what);
  for (const key of Object.keys(given))
    if (!PARTS.some((part) => part === key) && key !== 'version') say(`${key.slice(0, 60)} is no part of a pack.`);
  /** The id of a file by its name, or by the id itself. */
  const file = (value: unknown, kind: string) =>
    pack.media.find((one) => one.kind === kind && (one.name === value || one.id === value))?.id;
  const part = (key: (typeof PARTS)[number]) => {
    if (given[key] === undefined) return {};
    const its = loose(given[key]);
    if (!its) say(`The ${key} could not be read.`);
    return its ?? {};
  };

  const colours: Record<string, string> = { ...pack.colours };
  for (const [name, value] of Object.entries(part('colours'))) {
    const its = typeof value === 'string' ? value.toLowerCase() : value;
    if (COLOURS.some((one) => one === name) && isColour(its)) colours[name] = its;
    else say(`The colour ${name.slice(0, 60)} could not be read.`);
  }
  const fonts: Record<string, string> = { ...pack.fonts };
  for (const [name, value] of Object.entries(part('fonts'))) {
    const its = file(value, 'font');
    if (FONTS.some((one) => one === name) && its) fonts[name] = its;
    // One that is said to be none is the device's own.
    else if (FONTS.some((one) => one === name) && (value === null || value === '')) delete fonts[name];
    else say(`The font for ${name.slice(0, 60)} is not in the pack.`);
  }
  const before = cardsOf(pack);
  const cards: Record<string, unknown> = { ...before };
  for (const [style, value] of Object.entries(part('cards'))) {
    const its = loose(value);
    const was = Object.hasOwn(before, style) ? before[style] : undefined;
    const look = its?.look === undefined ? was?.look : (lookFrom(its.look, style, problems) ?? was?.look);
    if (!nameOf(style) || !its || (!was && !look)) {
      say(`The card ${style.slice(0, 60)} could not be read.`);
      continue;
    }
    if (!was && Object.keys(cards).length >= MOST_CARDS) {
      say(`There is no room for the card ${style}.`);
      continue;
    }
    const picture = its.picture === undefined ? was?.picture : file(its.picture, 'image');
    if (its.picture && !picture) say(`The picture of the card ${style} is not in the pack.`);
    const words = typeof its.text === 'string' ? its.text : (was?.text ?? '');
    /** How its words move. One that is said to be none is there at once, or to the end. */
    const moves = (key: 'appears' | 'leaves') => {
      if (its[key] === null) return {};
      const id = loose(its[key])?.id;
      const can = typeof id === 'string' && (key === 'leaves' ? canLeave(id) : !!wayOf(id));
      if (its[key] !== undefined && !can) say(`How the words of the card ${style} ${key === 'leaves' ? 'leave' : 'come on'} could not be read.`); // prettier-ignore
      const one = can ? its[key] : was?.[key];
      return one ? { [key]: one } : {};
    };
    cards[style] = { text: words, ...(picture ? { picture } : {}), ...moves('appears'), ...moves('leaves'), look };
  }
  const always: Record<string, unknown> = { ...pack.always };
  for (const [name, value] of Object.entries(part('always'))) {
    if (nameOf(name) && typeof value === 'string') always[name] = value;
    else say(`The words ${name.slice(0, 60)} could not be read.`);
  }
  const joins: Record<string, unknown> = { ...pack.joins };
  for (const [name, value] of Object.entries(part('joins'))) {
    const which = name === 'shots' || name === 'cards';
    // One that is said to be none is as usual.
    if (which && value === null) delete joins[name];
    else if (which && joinsFrom({ [name]: value })) joins[name] = value;
    else say(`How long ${name.slice(0, 60)} take could not be read.`);
  }
  const looks = (kind: 'transitions' | 'effects'): { [key in typeof kind]?: readonly Look[] } => {
    if (given[kind] === undefined) return pack[kind] ? { [kind]: pack[kind] } : {};
    if (!Array.isArray(given[kind])) say(`The ${kind} could not be read.`);
    const all = listOf(given[kind]).flatMap((one, i) => {
      const { id, settings } = loose(one) ?? { id: one };
      const its = typeof id === 'string' ? known[kind].find((other) => [other.id, other.name].some((name) => bare(name) === bare(id))) : undefined; // prettier-ignore
      if (!its)
        say(`${typeof id === 'string' ? id.slice(0, 60) : `Number ${i + 1} of the ${kind}`} is not known here.`);
      return its ? [{ id: its.id, settings: (loose(settings) ?? {}) as Look['settings'] }] : [];
    });
    // Twice would be two of the same on show.
    return { [kind]: Array.isArray(given[kind]) ? all.filter(({ id }, i) => all.findIndex((one) => one.id === id) === i) : pack[kind] }; // prettier-ignore
  };
  const name = typeof given.name === 'string' && given.name.trim() ? given.name.trim() : pack.from.name;
  const read = readPack({
    ...{
      version: VERSION,
      colours,
      fonts,
      always,
      cards,
      media: pack.media,
      ...looks('transitions'),
      ...looks('effects'),
      joins,
      // An answer says nothing of these, so they stay as they are.
      grade: pack.grade,
      plan: pack.plan,
    },
    from: { ...pack.from, name },
  });
  if ('refused' in read) return { refused: 'There is no pack in that.' };
  const kept = pack.cards || given.cards !== undefined ? read.pack : { ...read.pack, cards: undefined };
  const { cards: all, ...rest } = kept;
  return { pack: { ...rest, ...(all ? { cards: all } : {}) }, problems: [...problems, ...read.problems] };
}
