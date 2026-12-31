/** The board in a station: flaps with a seam across them, what is next, and a clock. */
import { all, type Boxes, type Card } from '../core/cards';
import { captions, duotone, inside, label, looks, mark, middling, OVER, ready, rolling, row, saying, STRIP, TEXTS, TOOLS, words } from './kit'; // prettier-ignore

const COLOURS = { paper: '#131518', ink: '#ffc63a', accent: '#4fd39a', second: '#f3f4f0', subject: '#262a30' };
const board = all([80, 160, 1420, 640], [60, 146, 960, 510], [60, 156, 960, 690], [70, 388, 940, 480]);
const first = all([80, 830, 1760, 92], [60, 686, 680, 110], [60, 876, 670, 124], [70, 896, 680, 100]);
const second = all([80, 940, 1760, 92], [60, 814, 680, 110], [60, 1018, 670, 124], [70, 1010, 680, 100]);
const last = all([1540, 480, 300, 320], [60, 942, 960, 90], [60, 1160, 960, 130], [70, 1124, 940, 100]);
const flaps = (at: Boxes) => mark('subject', at);
/** The seam, on which the letters lie. */
const seam = ({ wide, square, portrait, tall }: Boxes) => {
  const its = ([x, y, w, h]: Boxes['wide']): Boxes['wide'] => [x, y + Math.round(h / 2) - 2, w, 4];
  return mark('paper', all(its(wide), its(square), its(portrait), its(tall)));
};
const marks = [
  mark('ink', all([0, 0, 1920, 120], [0, 0, 1080, 112], [0, 0, 1080, 120], [0, 0, 1080, 356])),
  ...[board, first, second, last].map(flaps),
  ...[board, first, second, last].map(seam),
  mark('accent', all([106, 854, 44, 44], [86, 719, 44, 44], [86, 916, 44, 44], [96, 924, 44, 44])),
];
const clock = all([1540, 160, 300, 300], [770, 686, 250, 238], [760, 876, 260, 266], [775, 896, 235, 214]);
const series = label('series', 'paper', all([80, 30, 1760, 60], [60, 28, 960, 56], [60, 32, 960, 56], [70, 282, 940, 56]), { most: 44 }); // prettier-ignore
const [ONE, TWO] = [inside(first, 96, 16, 16), inside(second, 96, 16, 16)];
const part = ({ wide, square, portrait, tall }: Boxes, says: boolean): Boxes => {
  const its = ([x, y, w, h]: Boxes['wide']): Boxes['wide'] => (says ? [x, y, 150, h] : [x + 160, y, w - 160, h]);
  return all(its(wide), its(square), its(portrait), its(tall));
};
const CARDS: Readonly<Record<string, Card>> = {
  title: {
    name: 'Title',
    ground: 'paper',
    marks,
    picture: clock,
    lines: [
      series,
      words('text', 'heading', 'ink', [220, 44], inside(board, 50, 24, 24), middling),
      label('topic', 'second', ONE, { most: 46, ...middling }),
      label('name', 'ink', TWO, { most: 46, ...middling }),
    ],
    asks: { topic: 'Subject' },
  },
  credits: {
    name: 'Credits',
    ground: 'paper',
    marks,
    picture: clock,
    lines: [
      series,
      words('text', 'heading', 'ink', [190, 44], inside(board, 50, 24, 170), middling),
      words('link', 'body', 'paper', [60, 30], row(board, 50, -140, 110), { block: 'second' }),
      label('name', 'accent', part(ONE, true), { says: 'By', most: 40, ...middling }),
      words('name', 'body', 'second', [48, 24], part(ONE, false), middling),
      label('music', 'accent', part(TWO, true), { says: 'Music', most: 40, ...middling }),
      words('music', 'body', 'second', [48, 24], part(TWO, false), middling),
    ],
    asks: { music: 'Music' },
  },
  strip: {
    name: 'Name strip',
    marks: [mark('paper', STRIP), flaps(row(STRIP, 8, 8, 92)), flaps(row(STRIP, 8, 106, 58)), mark('paper', row(STRIP, 8, 52, 4))], // prettier-ignore
    lines: [
      words('name', 'heading', 'ink', [66, 28], row(STRIP, 28, 12, 84), middling),
      label('role', 'second', row(STRIP, 28, 111, 48), middling),
    ],
    asks: {},
  },
  captions: captions('second', 'paper', 58),
  list: rolling('ink', 'paper'),
  next: {
    name: 'Next stop',
    marks: [mark('paper', OVER), mark('ink', row(OVER, 0, 0, 96)), flaps(inside(OVER, 24, 120, 24)), mark('accent', row(OVER, 24, -30, 6))], // prettier-ignore
    lines: [
      label('stage', 'paper', row(OVER, 24, 18, 60), { most: 46, ...middling }),
      words('text', 'heading', 'ink', [130, 40], inside(OVER, 52, 136, 48), middling),
    ],
    asks: { stage: 'Which stage it is' },
  },
};
export const departures = ready(
  'departures',
  'Departures',
  'A station board, for steps and what comes next',
  { heading: 'RobotoCondensed-Bold', body: 'RobotoCondensed-Bold', label: 'RobotoCondensed-Bold' },
  {
    colours: COLOURS,
    cards: saying(CARDS, { ...TEXTS, next: 'What comes next' }, 'Clock.svg'),
    transitions: looks(
      { id: 'Blinds', settings: { direction_x: 0, direction_y: -1, count: 10 } },
      ...['Tiles', 'Doors', 'Directional', 'LightStreaks', 'Fade'],
    ),
    effects: looks(...TOOLS, duotone(COLOURS.paper, COLOURS.ink), 'Handheld'),
    joins: { shots: 12, cards: 20 },
    follows: 'colour',
  },
  [['Clock.svg', 600, 600]],
);
