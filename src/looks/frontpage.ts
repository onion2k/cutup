/** The front page of a newspaper: whose it is across the top, a headline, and an engraving of the world beside it. */
import { all, type Boxes, type Card } from '../core/cards';
import { captions, centred, duotone, inside, label, looks, mark, middling, OVER, ready, rolling, row, saying, STRIP, TEXTS, TOOLS, words } from './kit'; // prettier-ignore

const COLOURS = { paper: '#eceeec', ink: '#141516', accent: '#a5101e', second: '#d2d6d3', subject: '#4a4f52' };
const top = [
  mark('ink', all([112, 144, 1696, 8], [72, 124, 936, 8], [72, 142, 936, 8], [72, 372, 936, 8])),
  mark('ink', all([112, 158, 1696, 2], [72, 138, 936, 2], [72, 156, 936, 2], [72, 386, 936, 2])),
  mark('ink', all([112, 220, 1696, 2], [72, 194, 936, 2], [72, 214, 936, 2], [72, 442, 936, 2])),
  mark('ink', all([112, 1024, 1696, 8], [72, 1036, 936, 8], [72, 1306, 936, 8], [72, 1262, 936, 8])),
];
const parted = (at: Boxes) => mark('ink', at);
const masthead = words('series', 'heading', 'ink', [84, 34], all([112, 36, 1696, 100], [72, 26, 936, 90], [72, 36, 936, 98], [72, 276, 936, 90]), { ...centred, ...middling }); // prettier-ignore
const CARDS: Readonly<Record<string, Card>> = {
  title: {
    name: 'Title',
    ground: 'paper',
    marks: [...top, parted(all([1184, 250, 2, 750], [72, 626, 936, 2], [72, 764, 936, 2], [72, 878, 936, 2]))],
    picture: all([1220, 250, 588, 750], [72, 642, 936, 378], [72, 784, 936, 500], [72, 894, 936, 346]),
    lines: [
      masthead,
      label('topic', 'accent', all([112, 170, 1100, 44], [72, 146, 540, 42], [72, 164, 540, 44], [72, 394, 540, 42]), { most: 32 }), // prettier-ignore
      label('name', 'ink', all([1240, 170, 568, 44], [640, 146, 368, 42], [640, 164, 368, 44], [640, 394, 368, 42]), { most: 32, across: 'right' }), // prettier-ignore
      words('text', 'heading', 'ink', [190, 44], all([112, 250, 1040, 750], [72, 212, 936, 400], [72, 236, 936, 512], [72, 464, 936, 400]), middling), // prettier-ignore
    ],
    asks: { topic: 'Subject' },
  },
  credits: {
    name: 'Credits',
    ground: 'paper',
    marks: [
      ...top.slice(0, 2),
      ...top.slice(3),
      parted(all([1184, 250, 2, 750], [72, 536, 936, 2], [72, 700, 936, 2], [72, 850, 936, 2])),
    ],
    picture: all([1220, 250, 588, 750], [560, 560, 448, 460], [488, 740, 520, 544], [640, 880, 368, 360]),
    lines: [
      masthead,
      words('text', 'heading', 'ink', [150, 40], all([112, 250, 1040, 370], [72, 212, 936, 190], [72, 236, 936, 310], [72, 464, 936, 250]), middling), // prettier-ignore
      words('link', 'body', 'paper', [54, 28], all([112, 640, 1040, 104], [72, 420, 936, 98], [72, 572, 936, 104], [72, 730, 936, 98]), { block: 'accent' }), // prettier-ignore
      label('name', 'accent', all([112, 800, 500, 42], [72, 580, 460, 42], [72, 760, 390, 42], [72, 890, 540, 40]), { says: 'Written by' }), // prettier-ignore
      words('name', 'body', 'ink', [52, 26], all([112, 844, 500, 76], [72, 624, 460, 76], [72, 804, 390, 76], [72, 932, 540, 72])), // prettier-ignore
      label('music', 'accent', all([640, 800, 512, 42], [72, 730, 460, 42], [72, 920, 390, 42], [72, 1040, 540, 40]), { says: 'Music' }), // prettier-ignore
      words('music', 'body', 'ink', [52, 26], all([640, 844, 512, 76], [72, 774, 460, 76], [72, 964, 390, 76], [72, 1082, 540, 72])), // prettier-ignore
    ],
    asks: { music: 'Music' },
  },
  strip: {
    name: 'Name strip',
    marks: [mark('paper', STRIP), mark('ink', row(STRIP, 0, 0, 10)), mark('ink', row(STRIP, 24, 104, 2))],
    lines: [
      words('name', 'heading', 'ink', [62, 28], row(STRIP, 24, 16, 84), middling),
      label('role', 'accent', row(STRIP, 24, 112, 48)),
    ],
    asks: {},
  },
  captions: captions('ink', 'paper', 58),
  list: rolling('ink', 'paper'),
  quote: {
    name: 'Pull quote',
    marks: [mark('paper', OVER), mark('accent', row(OVER, 0, 0, 14)), mark('ink', row(OVER, 40, -86, 2))],
    lines: [
      words('text', 'heading', 'ink', [84, 34], inside(OVER, 40, 36, 104), middling),
      label('who', 'accent', row(OVER, 40, -72, 48)),
    ],
    asks: { who: 'Who said it' },
  },
};
export const frontpage = ready(
  'front-page',
  'Front page',
  'A newspaper, for news and big claims',
  { heading: 'Tinos-Bold', body: 'Tinos-Bold', label: 'RobotoCondensed-Bold' },
  {
    colours: COLOURS,
    cards: saying(CARDS, { ...TEXTS, quote: '“Something worth quoting”' }, 'Globe.svg'),
    transitions: looks('BookFlip', 'PaperTear', 'Directional', 'Blinds', 'Fade'),
    effects: looks(...TOOLS, duotone(COLOURS.ink, COLOURS.paper), { id: 'Halftone', settings: { oneInk: 1 } }, 'Grain'),
    joins: { shots: 12, cards: 20 },
    follows: 'colour',
  },
  [['Globe.svg', 800, 800]],
);
