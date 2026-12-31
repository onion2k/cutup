/** A page of a comic: panels with thick lines round them, and something going off in one. */
import { all, type Card } from '../core/cards';
import { captions, centred, duotone, inside, label, looks, middling, OVER, panel, ready, rolling, row, saying, STRIP, TEXTS, TOOLS, words } from './kit'; // prettier-ignore
import type { Colour } from '../core/pack';

const COLOURS = { paper: '#ffffff', ink: '#14111d', accent: '#b50e5e', second: '#ffe23d', subject: '#3cc6f0' };
const large = all([50, 50, 1200, 980], [40, 40, 1000, 610], [40, 40, 1000, 810], [40, 40, 1000, 810]);
const left = all([1280, 50, 590, 620], [40, 680, 485, 360], [40, 880, 485, 430], [40, 880, 485, 1000]);
const right = all([1280, 700, 590, 330], [555, 680, 485, 360], [555, 880, 485, 430], [555, 880, 485, 1000]);
const page = (one: Colour, two: Colour, three: Colour) => [
  ...panel(one, 'ink', large),
  ...panel(two, 'ink', left),
  ...panel(three, 'ink', right),
];
const bang = all([1310, 80, 530, 560], [66, 706, 433, 308], [66, 906, 433, 378], [70, 906, 425, 330]);
const series = label('series', 'ink', all([90, 90, 1100, 76], [76, 72, 900, 72], [76, 76, 900, 74], [76, 284, 900, 72]), { block: 'paper', most: 38 }); // prettier-ignore
const CARDS: Readonly<Record<string, Card>> = {
  title: {
    name: 'Title',
    ground: 'paper',
    marks: page('subject', 'accent', 'second'),
    picture: bang,
    lines: [
      series,
      words('text', 'heading', 'ink', [220, 44], all([110, 190, 1080, 800], [80, 156, 920, 470], [80, 164, 920, 656], [80, 372, 920, 450]), middling), // prettier-ignore
      words('topic', 'heading', 'ink', [64, 28], all([1320, 734, 510, 170], [590, 710, 415, 180], [590, 912, 415, 210], [590, 912, 415, 180])), // prettier-ignore
      label('name', 'ink', all([1320, 930, 510, 60], [590, 940, 415, 60], [590, 1200, 415, 60], [590, 1120, 415, 60]), { most: 38 }), // prettier-ignore
    ],
    asks: { topic: 'Subject' },
  },
  credits: {
    name: 'Credits',
    ground: 'paper',
    marks: page('accent', 'subject', 'second'),
    picture: bang,
    lines: [
      series,
      words('text', 'heading', 'paper', [200, 44], all([110, 190, 1080, 640], [80, 156, 920, 340], [80, 164, 920, 520], [80, 372, 920, 330]), middling), // prettier-ignore
      words('link', 'body', 'ink', [60, 28], all([110, 856, 1080, 120], [80, 516, 920, 106], [80, 706, 920, 112], [80, 718, 920, 106]), { block: 'second' }), // prettier-ignore
      label('name', 'accent', all([1320, 724, 510, 40], [590, 706, 415, 38], [590, 910, 415, 40], [590, 906, 415, 38]), { says: 'Made by' }), // prettier-ignore
      words('name', 'body', 'ink', [54, 24], all([1320, 768, 510, 76], [590, 746, 415, 74], [590, 952, 415, 76], [590, 946, 415, 74])), // prettier-ignore
      label('music', 'accent', all([1320, 866, 510, 40], [590, 850, 415, 38], [590, 1080, 415, 40], [590, 1070, 415, 38]), { says: 'Music' }), // prettier-ignore
      words('music', 'body', 'ink', [54, 24], all([1320, 910, 510, 76], [590, 890, 415, 74], [590, 1122, 415, 76], [590, 1110, 415, 74])), // prettier-ignore
    ],
    asks: { music: 'Music' },
  },
  strip: {
    name: 'Name strip',
    marks: panel('second', 'ink', STRIP, 10),
    lines: [
      words('name', 'heading', 'ink', [64, 28], row(STRIP, 32, 22, 80), middling),
      label('role', 'ink', row(STRIP, 32, 106, 46)),
    ],
    asks: {},
  },
  captions: captions('ink', 'paper', 54),
  list: rolling('ink', 'subject'),
  shout: {
    name: 'Shout',
    marks: panel('second', 'ink', OVER, 14),
    lines: [words('text', 'heading', 'accent', [230, 44], inside(OVER, 44, 34, 34), { ...centred, ...middling })],
    asks: {},
  },
};
export const comic = ready(
  'comic',
  'Comic',
  'Panels and a bang, for fun and surprises',
  { heading: 'LuckiestGuy', body: 'LuckiestGuy', label: 'RobotoCondensed-Bold' },
  {
    colours: COLOURS,
    cards: saying(CARDS, { ...TEXTS, shout: 'Wow!' }, 'Bang.svg'),
    transitions: looks('Dots', 'WhipPan', 'CircleOpen', 'Cards', 'Flash', 'Fade'),
    effects: looks(...TOOLS, 'Halftone', duotone(COLOURS.ink, COLOURS.subject), 'OilPaint'),
    joins: { shots: 10, cards: 15 },
    follows: 'box',
  },
  [['Bang.svg', 800, 800]],
);
