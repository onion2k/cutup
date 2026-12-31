/**
 * The looks that come with Cutup: whole packs, for whoever has none of their own, so that a first video is not left with
 * plain cards. One that is put on is kept among the packs from then on, and is changed, exported and deleted as they are.
 * An id given out is kept. Nothing else in the app knows of these three but `packs.ts`, which offers them.
 */
import { all, type Box, type Card, type Line, type Mark } from '../core/cards';
import { READY, type Colour, type Font, type Packed } from '../core/pack';
import type { Look, Media } from '../core/project';

export interface Ready {
  readonly pack: Packed;
  /** What it is good for, in a few words. */
  readonly about: string;
}

const mark = (colour: Colour, at: Mark['at'], edge?: Colour): Mark => ({ colour, at, ...(edge ? { edge } : {}) });
const label = (name: string, colour: Colour, at: Line['at'], more: Partial<Line> = {}): Line => ({ name, font: 'label', most: 34, least: 22, colour, at, ...more }); // prettier-ignore
const looks = (...ids: readonly (string | Look)[]): Look[] =>
  ids.map((one) => (typeof one === 'string' ? { id: one, settings: {} } : one));
/** A colour as the settings of a shader have it. */
const inked = (name: string, colour: string) =>
  Object.fromEntries(['r', 'g', 'b'].map((part, i) => [`${name}_${part}`, Math.round((parseInt(colour.slice(1 + 2 * i, 3 + 2 * i), 16) / 255) * 1000) / 1000])); // prettier-ignore
/** The effects that are of use in any video, whatever it looks like. */
const TOOLS = ['Blur', 'Colour', 'Corners', 'Focus', 'GreenScreen', 'Highlight', 'Sharpen'];

/** One of them, with its fonts by the names of their files in `fonts/`. */
function ready(
  id: string,
  name: string,
  about: string,
  fonts: Readonly<Record<Font, string>>,
  rest: Omit<Packed, 'from' | 'fonts' | 'media' | 'always'>,
): Ready {
  const names = [...new Set(Object.values(fonts))];
  const media = names.map((name, i): Media => ({ id: `n${i + 1}`, kind: 'font', name: `${name}.woff2`, lasts: 0, width: 0, height: 0, heard: false })); // prettier-ignore
  const its = (font: Font) => `n${names.indexOf(fonts[font]) + 1}`;
  return {
    about,
    pack: {
      ...rest,
      from: { id: `${READY}${id}`, name, made: 1, files: {} },
      fonts: { heading: its('heading'), body: its('body'), label: its('label') },
      always: {},
      media,
    },
  };
}

// A poster off a printing press: fat letters in the middle, between bands of ink.
const POSTER = { paper: '#f9c80e', ink: '#1b100c', accent: '#c0201a', second: '#fff1c9', subject: '#0f6b6b' };
const centred = { across: 'centre' } as const;
const posterBand = mark('ink', all([0, 0, 1920, 132], [0, 0, 1080, 116], [0, 0, 1080, 128], [0, 0, 1080, 360]));
const posterSeries = all([160, 38, 1600, 60], [80, 32, 920, 56], [80, 38, 920, 56], [80, 288, 920, 56]);
const POSTER_CARDS = {
  title: {
    name: 'Title',
    ground: 'paper',
    marks: [
      posterBand,
      mark('ink', all([0, 148, 1920, 10], [0, 130, 1080, 10], [0, 142, 1080, 10], [0, 374, 1080, 10])),
      mark('ink', all([0, 874, 1920, 10], [0, 876, 1080, 10], [0, 1126, 1080, 10], [0, 1080, 1080, 10])),
      mark('accent', all([0, 900, 1920, 180], [0, 900, 1080, 180], [0, 1150, 1080, 200], [0, 1104, 1080, 816])),
    ],
    lines: [
      label('series', 'paper', posterSeries, { most: 44, ...centred }),
      { name: 'text', font: 'heading', most: 220, least: 44, colour: 'ink', at: all([120, 186, 1680, 660], [70, 168, 940, 680], [70, 180, 940, 918], [70, 410, 940, 644]), middle: true, ...centred }, // prettier-ignore
      label('topic', 'second', all([120, 922, 1680, 64], [70, 920, 940, 62], [70, 1180, 940, 62], [70, 1124, 940, 60]), { most: 46, ...centred }), // prettier-ignore
      label('name', 'second', all([120, 994, 1680, 52], [70, 992, 940, 50], [70, 1258, 940, 50], [70, 1190, 940, 50]), centred), // prettier-ignore
    ],
    asks: { topic: 'Subject' },
  },
  credits: {
    name: 'Credits',
    ground: 'accent',
    marks: [
      posterBand,
      mark('ink', all([0, 148, 1920, 10], [0, 130, 1080, 10], [0, 142, 1080, 10], [0, 374, 1080, 10])),
      mark('ink', all([0, 770, 1920, 310], [0, 750, 1080, 330], [0, 990, 1080, 360], [0, 926, 1080, 994])),
    ],
    lines: [
      label('series', 'paper', posterSeries, { most: 44, ...centred }),
      { name: 'text', font: 'heading', most: 190, least: 44, colour: 'second', at: all([120, 186, 1680, 410], [70, 166, 940, 420], [70, 180, 940, 620], [70, 410, 940, 350]), middle: true, ...centred }, // prettier-ignore
      { name: 'link', font: 'body', most: 60, least: 30, colour: 'ink', block: 'paper', at: all([120, 628, 1680, 110], [70, 616, 940, 104], [70, 846, 940, 104], [70, 792, 940, 100]), ...centred }, // prettier-ignore
      label('name', 'paper', all([120, 800, 1680, 44], [70, 778, 940, 42], [70, 1022, 940, 44], [70, 950, 940, 42]), { says: 'Made by', ...centred }), // prettier-ignore
      { name: 'name', font: 'body', most: 56, least: 30, colour: 'second', at: all([120, 846, 1680, 76], [70, 822, 940, 74], [70, 1068, 940, 74], [70, 994, 940, 74]), ...centred }, // prettier-ignore
      label('music', 'paper', all([120, 946, 1680, 40], [70, 926, 940, 40], [70, 1176, 940, 40], [70, 1088, 940, 40]), { says: 'Music', ...centred }), // prettier-ignore
      { name: 'music', font: 'body', most: 42, least: 26, colour: 'second', at: all([120, 986, 1680, 60], [70, 966, 940, 60], [70, 1218, 940, 60], [70, 1130, 940, 60]), ...centred }, // prettier-ignore
    ],
    asks: { music: 'Music' },
  },
  strip: {
    name: 'Name strip',
    marks: [
      mark('ink', all([112, 690, 640, 108], [80, 690, 600, 108], [80, 910, 600, 108], [80, 890, 600, 108])),
      mark('accent', all([112, 798, 640, 64], [80, 798, 600, 64], [80, 1018, 600, 64], [80, 998, 600, 64])),
    ],
    lines: [
      { name: 'name', font: 'heading', most: 60, least: 28, colour: 'paper', at: all([140, 704, 584, 80], [108, 704, 544, 80], [108, 924, 544, 80], [108, 904, 544, 80]), middle: true }, // prettier-ignore
      label('role', 'second', all([140, 806, 584, 48], [108, 806, 544, 48], [108, 1026, 544, 48], [108, 1006, 544, 48]), { middle: true }), // prettier-ignore
    ],
    asks: {},
  },
  captions: {
    name: 'Captions',
    marks: [],
    lines: [{ name: 'text', font: 'body', most: 58, least: 34, colour: 'paper', block: 'ink', at: all([112, 880, 1696, 176], [80, 884, 920, 176], [80, 1112, 920, 176], [80, 1072, 920, 176]) }], // prettier-ignore
    asks: {},
  },
} as const satisfies Record<string, Card>;

// A drawing of something that is to be built: squared paper, a line that says how high, and a block in the corner for who drew it.
const PLAN = { paper: '#163f8c', ink: '#f4f8ff', accent: '#ff9d5c', second: '#b4cfff', subject: '#2553a6' };
const across = (y: Box[1], from: Box[0], wide: Box[2]): Box => [from, y, wide, 3];
const down = (x: Box[0], from: Box[1], high: Box[3]): Box => [x, from, 3, high];
const drawn = [
  mark('paper', all([48, 48, 1824, 984], [36, 36, 1008, 1008], [36, 36, 1008, 1278], [36, 36, 1008, 1848]), 'ink'),
  ...[1, 2, 3].map(
    (n) =>
    mark('subject', all(down(48 + n * 456, 54, 972), down(36 + n * 252, 42, 996), down(36 + n * 252, 42, 1266), down(36 + n * 252, 42, 1836))), // prettier-ignore
  ),
  ...[1, 2, 3].map(
    (n) =>
    mark('subject', all(across(48 + n * 246, 54, 1812), across(36 + n * 252, 42, 996), across(36 + n * 320, 42, 996), across(36 + n * 462, 42, 996))), // prettier-ignore
  ),
  mark('paper', all([1120, 838, 752, 194], [420, 860, 624, 184], [420, 1130, 624, 184], [420, 1052, 624, 184]), 'ink'),
  mark('ink', all([1120, 932, 752, 6], [420, 949, 624, 6], [420, 1219, 624, 6], [420, 1141, 624, 6])),
];
const planSeries = label('series', 'second', all([120, 92, 1680, 56], [84, 74, 912, 52], [84, 78, 912, 52], [84, 284, 912, 52])); // prettier-ignore
/** The upper and the lower half of the block in the corner. */
const [UPPER, LOWER] = [
  all([1150, 862, 692, 52], [446, 880, 560, 50], [446, 1150, 560, 50], [446, 1072, 560, 50]),
  all([1150, 958, 692, 52], [446, 974, 560, 50], [446, 1244, 560, 50], [446, 1166, 560, 50]),
];
/** The same, with what is there said before it. */
const half = (at: Line['at'], words: boolean): Line['at'] => {
  const part = ([x, y, wide, high]: Box): Box => (words ? [x, y, 230, high] : [x + 246, y, wide - 246, high]);
  return all(part(at.wide), part(at.square), part(at.portrait), part(at.tall));
};
const PLAN_CARDS = {
  title: {
    name: 'Title',
    ground: 'paper',
    marks: [
      ...drawn,
      mark('accent', all([112, 196, 4, 580], [80, 164, 4, 650], [80, 170, 4, 910], [80, 370, 4, 640])),
      mark('accent', all([96, 196, 36, 4], [64, 164, 36, 4], [64, 170, 36, 4], [64, 370, 36, 4])),
      mark('accent', all([96, 772, 36, 4], [64, 810, 36, 4], [64, 1076, 36, 4], [64, 1006, 36, 4])),
    ],
    lines: [
      planSeries,
      { name: 'text', font: 'heading', most: 160, least: 44, colour: 'ink', at: all([180, 196, 1620, 580], [130, 164, 866, 650], [130, 170, 866, 910], [130, 370, 866, 640]), middle: true }, // prettier-ignore
      label('topic', 'second', UPPER, { most: 30, least: 18, middle: true }),
      label('name', 'ink', LOWER, { most: 30, least: 18, middle: true }),
    ],
    asks: { topic: 'Subject' },
  },
  credits: {
    name: 'Credits',
    ground: 'paper',
    marks: drawn,
    lines: [
      planSeries,
      { name: 'text', font: 'heading', most: 140, least: 44, colour: 'ink', at: all([120, 190, 1680, 400], [84, 164, 912, 460], [84, 180, 912, 690], [84, 370, 912, 440]), middle: true }, // prettier-ignore
      { name: 'link', font: 'body', most: 56, least: 28, colour: 'paper', block: 'accent', at: all([120, 640, 1680, 110], [84, 680, 912, 104], [84, 930, 912, 104], [84, 870, 912, 104]) }, // prettier-ignore
      label('name', 'second', half(UPPER, true), { says: 'Drawn by', most: 26, least: 18, middle: true }),
      { name: 'name', font: 'body', most: 38, least: 20, colour: 'ink', at: half(UPPER, false), middle: true },
      label('music', 'second', half(LOWER, true), { says: 'Music', most: 26, least: 18, middle: true }),
      { name: 'music', font: 'body', most: 38, least: 20, colour: 'ink', at: half(LOWER, false), middle: true },
    ],
    asks: { music: 'Music' },
  },
  strip: {
    name: 'Name strip',
    marks: [
      mark('paper', all([112, 690, 660, 176], [80, 690, 620, 176], [80, 910, 620, 176], [80, 890, 620, 176]), 'ink'),
      mark('ink', all([112, 794, 660, 6], [80, 794, 620, 6], [80, 1014, 620, 6], [80, 994, 620, 6])),
    ],
    lines: [
      { name: 'name', font: 'heading', most: 54, least: 28, colour: 'ink', at: all([142, 704, 600, 82], [110, 704, 560, 82], [110, 924, 560, 82], [110, 904, 560, 82]), middle: true }, // prettier-ignore
      label('role', 'second', all([142, 806, 600, 48], [110, 806, 560, 48], [110, 1026, 560, 48], [110, 1006, 560, 48]), { most: 26, least: 18, middle: true }), // prettier-ignore
    ],
    asks: {},
  },
  captions: {
    name: 'Captions',
    marks: [],
    lines: [{ name: 'text', font: 'body', most: 48, least: 32, colour: 'ink', block: 'paper', at: all([112, 884, 1696, 168], [80, 888, 920, 168], [80, 1116, 920, 168], [80, 1078, 920, 168]) }], // prettier-ignore
    asks: {},
  },
  list: {
    name: 'Rolling credits',
    ground: 'paper',
    marks: [],
    lines: [{ name: 'text', font: 'body', most: 60, least: 28, colour: 'ink', list: true, at: all([160, 90, 1600, 900], [80, 60, 920, 960], [80, 80, 920, 1190], [80, 290, 920, 940]) }], // prettier-ignore
    asks: {},
  },
} as const satisfies Record<string, Card>;

// A page with a wide margin: whose it is stands in that, and what it is about has all the rest to itself.
const PAGE = { paper: '#f3f5ef', ink: '#143029', accent: '#0d5645', second: '#cfe9d8', subject: '#f2874b' };
const PAGE_CARDS = {
  title: {
    name: 'Title',
    ground: 'paper',
    marks: [
      mark('accent', all([0, 0, 560, 1080], [0, 0, 1080, 250], [0, 0, 1080, 300], [0, 0, 1080, 480])),
      mark('subject', all([560, 0, 14, 1080], [0, 250, 1080, 12], [0, 300, 1080, 12], [0, 480, 1080, 12])),
    ],
    lines: [
      { name: 'series', font: 'heading', most: 60, least: 28, colour: 'paper', at: all([80, 100, 420, 420], [72, 52, 936, 84], [72, 70, 936, 90], [72, 290, 936, 84]) }, // prettier-ignore
      label('name', 'second', all([80, 890, 420, 90], [72, 158, 936, 48], [72, 194, 936, 50], [72, 394, 936, 48])),
      { name: 'text', font: 'heading', most: 150, least: 44, colour: 'ink', at: all([680, 100, 1140, 750], [72, 310, 936, 610], [72, 370, 936, 800], [72, 540, 936, 600]), middle: true }, // prettier-ignore
      label('topic', 'accent', all([680, 890, 1140, 90], [72, 960, 936, 50], [72, 1222, 936, 50], [72, 1176, 936, 50])),
    ],
    asks: { topic: 'Subject' },
  },
  credits: {
    name: 'Credits',
    ground: 'accent',
    marks: [
      mark('paper', all([1360, 0, 560, 1080], [0, 800, 1080, 280], [0, 1040, 1080, 310], [0, 960, 1080, 960])),
      mark('subject', all([1346, 0, 14, 1080], [0, 788, 1080, 12], [0, 1028, 1080, 12], [0, 948, 1080, 12])),
    ],
    lines: [
      { name: 'text', font: 'heading', most: 150, least: 44, colour: 'paper', at: all([100, 100, 1140, 640], [72, 72, 936, 560], [72, 80, 936, 770], [72, 290, 936, 480]), middle: true }, // prettier-ignore
      { name: 'link', font: 'body', most: 52, least: 28, colour: 'ink', block: 'subject', at: all([100, 800, 1140, 110], [72, 656, 936, 104], [72, 880, 936, 104], [72, 804, 936, 104]) }, // prettier-ignore
      label('name', 'accent', all([1440, 640, 400, 44], [72, 832, 452, 44], [72, 1080, 452, 44], [72, 990, 452, 44]), { says: 'Made by' }), // prettier-ignore
      { name: 'name', font: 'body', most: 46, least: 26, colour: 'ink', at: all([1440, 686, 400, 130], [72, 880, 452, 130], [72, 1128, 452, 130], [72, 1038, 452, 130]) }, // prettier-ignore
      label('music', 'accent', all([1440, 840, 400, 44], [556, 832, 452, 44], [556, 1080, 452, 44], [556, 990, 452, 44]), { says: 'Music' }), // prettier-ignore
      { name: 'music', font: 'body', most: 46, least: 26, colour: 'ink', at: all([1440, 886, 400, 130], [556, 880, 452, 130], [556, 1128, 452, 130], [556, 1038, 452, 130]) }, // prettier-ignore
    ],
    asks: { music: 'Music' },
  },
  strip: {
    name: 'Name strip',
    marks: [
      mark('accent', all([112, 690, 640, 164], [80, 690, 600, 164], [80, 910, 600, 164], [80, 890, 600, 164])),
      mark('subject', all([112, 854, 640, 10], [80, 854, 600, 10], [80, 1074, 600, 10], [80, 1054, 600, 10])),
    ],
    lines: [
      { name: 'name', font: 'heading', most: 58, least: 28, colour: 'paper', at: all([148, 706, 568, 82], [116, 706, 528, 82], [116, 926, 528, 82], [116, 906, 528, 82]), middle: true }, // prettier-ignore
      label('role', 'second', all([148, 790, 568, 48], [116, 790, 528, 48], [116, 1010, 528, 48], [116, 990, 528, 48])),
    ],
    asks: {},
  },
  captions: {
    name: 'Captions',
    marks: [],
    lines: [{ name: 'text', font: 'body', most: 52, least: 32, colour: 'ink', block: 'paper', at: all([112, 884, 1696, 168], [80, 888, 920, 168], [80, 1116, 920, 168], [80, 1078, 920, 168]) }], // prettier-ignore
    asks: {},
  },
} as const satisfies Record<string, Card>;

/** What each card says until somebody types, with how it looks. One with no look of its own is as usual, in these colours. */
const saying = (cards: Readonly<Record<string, Card>>, texts: Readonly<Record<string, string>>): Packed['cards'] =>
  Object.fromEntries(Object.entries(texts).map(([style, text]) => [style, { text, ...(cards[style] ? { look: cards[style] } : {}) }])); // prettier-ignore
const TEXTS = {
  title: 'Your title',
  credits: 'Thanks for watching',
  strip: '',
  captions: 'What is said, as it is said',
  list: 'Written by: Your name\nFilmed by: Your name\n\nMusic\nName of the song\n\nThanks for watching',
  ticker: 'What everybody ought to know, running along the top',
};
const duotone = (dark: string, light: string): Look => ({ id: 'Duotone', settings: { ...inked('shadows', dark), ...inked('highlights', light) } }); // prettier-ignore

export const LOOKS: readonly Ready[] = [
  ready(
    'playbill',
    'Playbill',
    'Loud, for a strong opinion or a story',
    { heading: 'Ultra', body: 'RobotoCondensed-Bold', label: 'RobotoCondensed-Bold' },
    {
      colours: POSTER,
      cards: saying(POSTER_CARDS, TEXTS),
      transitions: looks(
        { id: 'Directional', settings: { direction_x: -1, direction_y: 0 } },
        ...['WhipPan', 'PaperTear', 'Dots', 'Flash', 'Fade'],
      ),
      effects: looks(...TOOLS, duotone(POSTER.ink, POSTER.paper), 'Halftone', 'Grain'),
      joins: { shots: 10, cards: 12 },
      follows: 'box',
    },
  ),
  ready(
    'blueprint',
    'Blueprint',
    'Technical, for how something is built',
    { heading: 'RobotoMono-Bold', body: 'RobotoMono-Medium', label: 'Syncopate-Bold' },
    {
      colours: PLAN,
      cards: saying(PLAN_CARDS, TEXTS),
      transitions: looks(
        { id: 'DirectionalWipe', settings: { smoothness: 0.02 } },
        { id: 'NeonTrace', settings: { ...inked('neon', PLAN.second), ...inked('second', PLAN.accent) } },
        ...['Blinds', 'Tiles', 'LensPush', 'Fade'],
      ),
      effects: looks(...TOOLS, duotone(PLAN.paper, PLAN.ink), 'NeonEdges'),
      joins: { shots: 12, cards: 15 },
      follows: 'colour',
    },
  ),
  ready(
    'margin',
    'Margin',
    'Calm, for advice and explaining',
    { heading: 'RobotoSlab-SemiBold', body: 'RobotoSlab-SemiBold', label: 'RobotoCondensed-Bold' },
    {
      colours: PAGE,
      cards: saying(PAGE_CARDS, TEXTS),
      transitions: looks(
        'Fade',
        'SlideOver',
        'Doors',
        { id: 'ColourPanels', settings: { ...inked('firstColour', PAGE.accent), ...inked('secondColour', PAGE.subject) } }, // prettier-ignore
        { id: 'FadeColor', settings: inked('color', PAGE.paper) },
      ),
      effects: looks(...TOOLS, duotone(PAGE.ink, PAGE.second), 'Vignette'),
      joins: { shots: 10, cards: 18 },
      follows: 'colour',
    },
  ),
];
