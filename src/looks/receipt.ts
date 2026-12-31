/** What a till prints: a strip of paper with the sum of it all, and a torn end with bars on it. */
import { all, type Box, type Card } from '../core/cards';
import { captions, centred, duotone, inside, label, looks, mark, middling, OVER, ready, rolling, row, saying, STRIP, TEXTS, TOOLS, words } from './kit'; // prettier-ignore

const COLOURS = { paper: '#fcfcfa', ink: '#1d2026', accent: '#b3123f', second: '#ffd9e0', subject: '#ff7f98' };
/** The strip goes on into the picture under it, which is five times as wide as it is high. */
const paper = mark('paper', all([460, 0, 1000, 846], [90, 0, 900, 856], [90, 0, 900, 1126], [90, 0, 900, 1066]));
const torn = all([460, 844, 1000, 200], [90, 854, 900, 180], [90, 1124, 900, 180], [90, 1064, 900, 180]);
const rule = (...[wide, square, portrait, tall]: readonly [number, number, number, number]) => {
  const at = (x: number, y: number, long: number): Box => [x, y, long, 4];
  return mark('ink', all(at(520, wide, 880), at(140, square, 800), at(140, portrait, 800), at(140, tall, 800)));
};
const series = label('series', 'ink', all([520, 46, 880, 56], [140, 38, 800, 54], [140, 48, 800, 56], [140, 284, 800, 54]), centred); // prettier-ignore
/** What was bought to the left of a row, and what it came to at the right. */
const item = (name: string, says: string, ...[wide, square, portrait, tall]: readonly [number, number, number, number]) => [
  label(name, 'ink', all([520, wide, 290, 54], [140, square, 260, 54], [140, portrait, 260, 54], [140, tall, 260, 54]), { says, ...middling }), // prettier-ignore
  words(name, 'body', 'ink', [40, 20], all([820, wide, 580, 54], [410, square, 530, 54], [410, portrait, 530, 54], [410, tall, 530, 54]), { across: 'right', ...middling }), // prettier-ignore
]; // prettier-ignore
const CARDS: Readonly<Record<string, Card>> = {
  title: {
    name: 'Title',
    ground: 'subject',
    marks: [paper, rule(116, 104, 118, 350), rule(700, 706, 956, 908)],
    picture: torn,
    lines: [
      series,
      words('text', 'heading', 'ink', [130, 40], all([520, 140, 880, 540], [140, 126, 800, 562], [140, 142, 800, 794], [140, 372, 800, 518]), { ...centred, ...middling }), // prettier-ignore
      label('topic', 'accent', all([520, 722, 880, 50], [140, 728, 800, 50], [140, 984, 800, 50], [140, 930, 800, 50]), centred), // prettier-ignore
      label('name', 'ink', all([520, 780, 880, 48], [140, 788, 800, 48], [140, 1048, 800, 48], [140, 990, 800, 48]), centred), // prettier-ignore
    ],
    asks: { topic: 'Subject' },
  },
  credits: {
    name: 'Credits',
    ground: 'subject',
    marks: [paper, rule(116, 104, 118, 350), rule(630, 620, 820, 830), rule(806, 800, 1030, 1010)],
    picture: torn,
    lines: [
      series,
      words('text', 'heading', 'ink', [110, 40], all([520, 140, 880, 330], [140, 126, 800, 340], [140, 142, 800, 500], [140, 372, 800, 310]), { ...centred, ...middling }), // prettier-ignore
      words('link', 'body', 'paper', [48, 24], all([520, 496, 880, 104], [140, 490, 800, 100], [140, 676, 800, 104], [140, 706, 800, 100]), { block: 'ink', ...centred }), // prettier-ignore
      ...item('name', 'Made by', 652, 642, 856, 852),
      ...item('music', 'Music', 726, 718, 940, 926),
    ],
    asks: { music: 'Music' },
  },
  strip: {
    name: 'Name strip',
    marks: [mark('paper', STRIP), mark('ink', row(STRIP, 24, 102, 4)), mark('subject', row(STRIP, 0, -10, 10))],
    lines: [
      words('name', 'heading', 'ink', [50, 24], row(STRIP, 24, 14, 80), middling),
      label('role', 'accent', row(STRIP, 24, 112, 46), { most: 28, least: 18 }),
    ],
    asks: {},
  },
  captions: captions('ink', 'paper', 48),
  list: rolling('ink', 'paper'),
  total: {
    name: 'Total',
    marks: [mark('paper', OVER), mark('ink', row(OVER, 40, 110, 4)), mark('ink', row(OVER, 40, -40, 4)), mark('ink', row(OVER, 40, -30, 4))], // prettier-ignore
    lines: [
      label('what', 'accent', row(OVER, 40, 34, 60), middling),
      words('text', 'heading', 'ink', [230, 48], inside(OVER, 40, 126, 56), { across: 'right', ...middling }),
    ],
    asks: { what: 'What it counts' },
  },
};
export const receipt = ready(
  'receipt',
  'Receipt',
  'What it cost, for numbers and lists',
  { heading: 'RobotoMono-Bold', body: 'RobotoMono-Medium', label: 'RobotoMono-Medium' },
  {
    colours: COLOURS,
    cards: saying(CARDS, { ...TEXTS, total: '37%' }, 'Torn end.svg'),
    transitions: looks(
      { id: 'SlideOver', settings: { direction_x: 0, direction_y: 1 } },
      { id: 'Directional', settings: { direction_x: 0, direction_y: 1 } },
      ...['PaperTear', 'Tiles', 'Fade'],
    ),
    effects: looks(...TOOLS, duotone(COLOURS.accent, COLOURS.second), 'Pixelate'),
    joins: { shots: 10, cards: 15 },
    follows: 'box',
  },
  [['Torn end.svg', 1000, 200]],
);
