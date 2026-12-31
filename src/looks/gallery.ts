/** One picture on a white wall, and beside it in small thin letters what it is. */
import { all, type Card } from '../core/cards';
import { captions, duotone, inside, label, looks, mark, middling, OVER, ready, rolling, row, saying, STRIP, TEXTS, TOOLS, words } from './kit'; // prettier-ignore

const COLOURS = { paper: '#f6f7f6', ink: '#1a1c1e', accent: '#1f4fc4', second: '#dfe2e1', subject: '#5b6064' };
const floor = mark('second', all([0, 980, 1920, 100], [0, 1010, 1080, 70], [0, 1262, 1080, 88], [0, 1560, 1080, 360]));
const hung = all([1010, 110, 780, 780], [270, 50, 540, 540], [190, 70, 700, 700], [250, 278, 580, 520]);
const CARDS: Readonly<Record<string, Card>> = {
  title: {
    name: 'Title',
    ground: 'paper',
    marks: [floor],
    picture: hung,
    lines: [
      label('series', 'accent', all([130, 116, 780, 50], [80, 622, 920, 44], [80, 804, 920, 48], [72, 830, 936, 44])),
      words('text', 'heading', 'ink', [140, 44], all([130, 190, 780, 570], [80, 672, 920, 260], [80, 860, 920, 300], [72, 882, 936, 270]), middling), // prettier-ignore
      label('topic', 'subject', all([130, 784, 780, 50], [80, 946, 450, 44], [80, 1180, 450, 48], [72, 1172, 460, 46])),
      label('name', 'subject', all([130, 840, 780, 50], [550, 946, 450, 44], [550, 1180, 450, 48], [548, 1172, 460, 46]), { across: 'left' }), // prettier-ignore
    ],
    asks: { topic: 'Subject' },
  },
  credits: {
    name: 'Credits',
    ground: 'paper',
    marks: [floor],
    picture: all([130, 110, 780, 780], [270, 40, 540, 430], [190, 60, 700, 560], [290, 278, 500, 420]),
    lines: [
      words('text', 'heading', 'ink', [130, 44], all([1010, 110, 780, 400], [80, 490, 920, 210], [80, 650, 920, 270], [72, 720, 936, 220]), middling), // prettier-ignore
      words('link', 'body', 'accent', [54, 28], all([1010, 540, 780, 90], [80, 716, 920, 80], [80, 936, 920, 84], [72, 952, 936, 80])), // prettier-ignore
      label('name', 'subject', all([1010, 690, 370, 42], [80, 830, 440, 42], [80, 1056, 440, 42], [72, 1056, 440, 42]), { says: 'Made by' }), // prettier-ignore
      words('name', 'body', 'ink', [44, 24], all([1010, 736, 370, 130], [80, 876, 440, 120], [80, 1102, 440, 130], [72, 1102, 440, 130])), // prettier-ignore
      label('music', 'subject', all([1420, 690, 370, 42], [560, 830, 440, 42], [560, 1056, 440, 42], [560, 1056, 440, 42]), { says: 'Music' }), // prettier-ignore
      words('music', 'body', 'ink', [44, 24], all([1420, 736, 370, 130], [560, 876, 440, 120], [560, 1102, 440, 130], [560, 1102, 440, 130])), // prettier-ignore
    ],
    asks: { music: 'Music' },
  },
  strip: {
    name: 'Name strip',
    marks: [mark('paper', STRIP)],
    lines: [
      words('name', 'heading', 'ink', [62, 28], row(STRIP, 32, 14, 86), middling),
      label('role', 'accent', row(STRIP, 32, 106, 46)),
    ],
    asks: {},
  },
  captions: captions('ink', 'paper', 54),
  list: rolling('ink', 'paper'),
  plaque: {
    name: 'Plaque',
    marks: [mark('paper', OVER)],
    lines: [
      words('text', 'heading', 'ink', [80, 34], inside(OVER, 48, 40, 160)),
      words('about', 'label', 'subject', [30, 20], row(OVER, 48, -140, 100)),
    ],
    asks: { about: 'A line about it' },
  },
};
export const gallery = ready(
  'gallery',
  'Gallery',
  'White and quiet, for one good picture',
  { heading: 'Roboto-Light', body: 'Roboto-Light', label: 'RobotoCondensed-Bold' },
  {
    colours: COLOURS,
    cards: saying(CARDS, { ...TEXTS, plaque: 'What this is' }, 'Painting.svg'),
    transitions: looks(
      'Fade',
      { id: 'FadeColor', settings: { color_r: 0.965, color_g: 0.969, color_b: 0.965 } },
      ...['DefocusBlur', 'LensPush', 'Silk'],
    ),
    effects: looks(...TOOLS, 'Vignette', duotone(COLOURS.ink, COLOURS.paper), 'OilPaint'),
    joins: { shots: 20, cards: 28 },
    follows: 'colour',
  },
  [['Painting.svg', 800, 800]],
);
