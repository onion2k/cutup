/** Notes stuck on a whiteboard, in marker, with an idea drawn beside them and the pens left lying under it. */
import { all, type Card } from '../core/cards';
import type { Colour } from '../core/pack';
import { captions, duotone, inside, label, looks, mark, middling, OVER, ready, rolling, row, saying, STRIP, TEXTS, TOOLS, words } from './kit'; // prettier-ignore

const COLOURS = { paper: '#e8eef2', ink: '#1b2a56', accent: '#c22f22', second: '#ffd94f', subject: '#ffb0c6' };
const large = all([130, 110, 1140, 810], [70, 80, 940, 570], [70, 90, 940, 780], [70, 300, 940, 560]);
const small = all([1340, 500, 430, 420], [580, 690, 410, 280], [580, 910, 410, 320], [580, 900, 410, 320]);
const tray = [
  mark('ink', all([0, 1024, 1920, 56], [0, 1034, 1080, 46], [0, 1300, 1080, 50], [0, 1700, 1080, 60])),
  mark('accent', all([220, 1004, 230, 20], [110, 1016, 200, 18], [110, 1282, 200, 18], [110, 1680, 200, 20])),
  mark('ink', all([500, 1004, 230, 20], [350, 1016, 200, 18], [350, 1282, 200, 18], [350, 1680, 200, 20])),
];
const tape = (colour: Colour) =>
  mark(colour, all([580, 88, 240, 50], [430, 60, 220, 46], [430, 68, 220, 48], [430, 278, 220, 46]));
const bulb = all([1370, 90, 370, 370], [110, 676, 400, 320], [110, 896, 400, 360], [100, 890, 420, 340]);
const series = label('series', 'ink', row(large, 56, 46, 56), { most: 38 });
const CARDS: Readonly<Record<string, Card>> = {
  title: {
    name: 'Title',
    ground: 'paper',
    marks: [...tray, mark('second', large), mark('subject', small), tape('subject')],
    picture: bulb,
    lines: [
      series,
      words('text', 'heading', 'ink', [180, 44], inside(large, 56, 116, 36), middling),
      words('topic', 'heading', 'ink', [58, 26], inside(small, 34, 30, 100)),
      label('name', 'ink', row(small, 34, -76, 50)),
    ],
    asks: { topic: 'Subject' },
  },
  credits: {
    name: 'Credits',
    ground: 'paper',
    marks: [...tray, mark('subject', large), mark('second', small), tape('second')],
    picture: bulb,
    lines: [
      series,
      words('text', 'heading', 'ink', [160, 44], inside(large, 56, 116, 176), middling),
      words('link', 'body', 'paper', [54, 28], row(large, 56, -156, 112), { block: 'ink' }),
      label('name', 'ink', row(small, 34, 22, 40), { says: 'Made by' }),
      words('name', 'body', 'ink', [46, 22], row(small, 34, 62, 64)),
      label('music', 'ink', row(small, 34, 146, 40), { says: 'Music' }),
      words('music', 'body', 'ink', [46, 22], row(small, 34, 186, 64)),
    ],
    asks: { music: 'Music' },
  },
  strip: {
    name: 'Name strip',
    marks: [mark('second', STRIP)],
    lines: [
      words('name', 'heading', 'ink', [60, 28], row(STRIP, 32, 14, 90), middling),
      label('role', 'ink', row(STRIP, 32, 108, 48)),
    ],
    asks: {},
  },
  captions: captions('ink', 'paper', 54),
  list: rolling('ink', 'paper'),
  note: {
    name: 'Sticky note',
    marks: [mark('subject', OVER), mark('paper', all([1330, 78, 190, 44], [610, 68, 190, 44], [610, 78, 190, 44], [610, 278, 190, 44]))], // prettier-ignore
    lines: [words('text', 'heading', 'ink', [110, 36], inside(OVER, 48, 60, 40), middling)],
    asks: {},
  },
};
export const whiteboard = ready(
  'whiteboard',
  'Whiteboard',
  'Sticky notes, for ideas and how you got there',
  { heading: 'PermanentMarker', body: 'PermanentMarker', label: 'RobotoCondensed-Bold' },
  {
    colours: COLOURS,
    cards: saying(CARDS, { ...TEXTS, note: 'Remember this' }, 'Idea.svg'),
    transitions: looks(
      'Cards',
      'SlideOver',
      'PaperTear',
      { id: 'DirectionalWipe', settings: { smoothness: 0.05 } },
      'Fade',
    ),
    effects: looks(...TOOLS, duotone(COLOURS.ink, COLOURS.second), 'Handheld'),
    joins: { shots: 12, cards: 18 },
    follows: 'colour',
  },
  [['Idea.svg', 600, 600]],
);
