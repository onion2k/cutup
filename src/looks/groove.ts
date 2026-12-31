/** Three stripes that come in from the side and go up the wall, as they were painted in 1974. */
import { all, type Box, type Boxes, type Card } from '../core/cards';
import { captions, duotone, inside, label, looks, mark, middling, OVER, ready, rolling, row, saying, STRIP, TEXTS, TOOLS, words } from './kit'; // prettier-ignore

const COLOURS = { paper: '#3a1530', ink: '#ffeacb', accent: '#ff7d2e', second: '#ffc748', subject: '#f4566e' };
/** Where they turn. The picture there has them come in at its left and go out at its top, each a tenth of it. */
const turn = all([1260, 330, 600, 600], [730, 620, 300, 300], [620, 780, 400, 400], [715, 770, 300, 300]);
const stripes = (['second', 'accent', 'subject'] as const).flatMap((colour, i) => {
  const along = ([x, y, wide]: Box): Box => [0, y + (wide * (7 + i)) / 10, x + 2, wide / 10];
  const up = ([x, y, wide]: Box): Box => [x + (wide * (7 + i)) / 10, 0, wide / 10, y + 2];
  const { wide, square, portrait, tall } = turn;
  return [
    mark(colour, all(along(wide), along(square), along(portrait), along(tall))),
    mark(colour, all(up(wide), up(square), up(portrait), up(tall))),
  ];
});
const series = label('series', 'second', all([112, 64, 1120, 56], [64, 56, 860, 54], [64, 64, 820, 56], [72, 282, 830, 54]), { most: 38 }); // prettier-ignore
const below = (...[wide, square, portrait, tall]: readonly [number, number, number, number]): Boxes =>
  all([112, wide, 1120, 50], [64, square, 940, 50], [64, portrait, 940, 50], [72, tall, 936, 50]);
const part = ({ wide, square, portrait, tall }: Boxes, says: boolean): Boxes => {
  const its = ([x, y, w, h]: Box): Box => (says ? [x, y, 180, h] : [x + 190, y, w - 190, h]);
  return all(its(wide), its(square), its(portrait), its(tall));
};
const [ONE, TWO] = [below(952, 938, 1202, 1086), below(1010, 1000, 1266, 1150)];
const CARDS: Readonly<Record<string, Card>> = {
  title: {
    name: 'Title',
    ground: 'paper',
    marks: stripes,
    picture: turn,
    lines: [
      series,
      words('text', 'heading', 'ink', [170, 44], all([112, 140, 1120, 590], [64, 124, 860, 480], [64, 136, 820, 630], [72, 346, 830, 414]), middling), // prettier-ignore
      label('topic', 'ink', ONE, { most: 40, ...middling }),
      label('name', 'second', TWO, middling),
    ],
    asks: { topic: 'Subject' },
  },
  credits: {
    name: 'Credits',
    ground: 'paper',
    marks: stripes,
    picture: turn,
    lines: [
      series,
      words('text', 'heading', 'ink', [150, 44], all([112, 140, 1120, 420], [64, 124, 860, 350], [64, 136, 820, 480], [72, 346, 830, 280]), middling), // prettier-ignore
      words('link', 'body', 'paper', [52, 26], all([112, 600, 1120, 110], [64, 496, 860, 104], [64, 646, 820, 108], [72, 650, 830, 104]), { block: 'second' }), // prettier-ignore
      label('name', 'second', part(ONE, true), { says: 'Made by', ...middling }),
      words('name', 'body', 'ink', [36, 20], part(ONE, false), middling),
      label('music', 'second', part(TWO, true), { says: 'Music', ...middling }),
      words('music', 'body', 'ink', [36, 20], part(TWO, false), middling),
    ],
    asks: { music: 'Music' },
  },
  strip: {
    name: 'Name strip',
    marks: [mark('paper', STRIP), mark('second', row(STRIP, 0, -30, 10)), mark('accent', row(STRIP, 0, -20, 10)), mark('subject', row(STRIP, 0, -10, 10))], // prettier-ignore
    lines: [
      words('name', 'heading', 'ink', [54, 26], row(STRIP, 28, 8, 80), middling),
      label('role', 'second', row(STRIP, 28, 90, 46)),
    ],
    asks: {},
  },
  captions: captions('ink', 'paper', 50),
  list: rolling('ink', 'paper'),
  number: {
    name: 'Big number',
    marks: [mark('second', OVER), mark('accent', row(OVER, 0, -60, 30)), mark('subject', row(OVER, 0, -30, 30))],
    lines: [
      words('text', 'heading', 'paper', [280, 48], inside(OVER, 44, 24, 160), middling),
      label('what', 'paper', row(OVER, 44, -142, 66), { most: 44, ...middling }),
    ],
    asks: { what: 'What it counts' },
  },
};
export const groove = ready(
  'groove',
  'Groove',
  'Stripes from the seventies, for good news',
  { heading: 'Aclonica', body: 'Aclonica', label: 'RobotoCondensed-Bold' },
  {
    colours: COLOURS,
    cards: saying(CARDS, { ...TEXTS, number: '1974' }, 'Turn.svg'),
    transitions: looks('StretchSlide', 'Swirl', 'WaterDrop', 'LiquidFill', 'ColourPanels', 'Fade'),
    effects: looks(...TOOLS, duotone(COLOURS.paper, COLOURS.second), 'LightLeak', 'Kaleidoscope'),
    joins: { shots: 14, cards: 20 },
    follows: 'box',
  },
  [['Turn.svg', 600, 600]],
);
