/** A sign in a window at night, which flickers as it is switched on. */
import { all, type Card } from '../core/cards';
import { captions, centred, duotone, inked, inside, label, looks, mark, middling, moving, OVER, ready, rolling, row, saying, STRIP, TEXTS, TOOLS, words } from './kit'; // prettier-ignore

const COLOURS = { paper: '#140b24', ink: '#fdf0ff', accent: '#ff6ac8', second: '#2b1a4a', subject: '#49e6f2' };
const sill = mark('second', all([0, 1000, 1920, 80], [0, 1010, 1080, 70], [0, 1270, 1080, 80], [0, 1500, 1080, 420]));
const sign = all([1130, 150, 680, 680], [300, 40, 480, 480], [220, 50, 640, 640], [300, 275, 480, 480]);
const CARDS: Readonly<Record<string, Card>> = {
  title: {
    name: 'Title',
    ground: 'paper',
    marks: [sill],
    picture: sign,
    lines: [
      label('series', 'subject', all([130, 130, 920, 56], [80, 540, 920, 48], [80, 716, 920, 52], [72, 770, 936, 46]), { most: 40 }), // prettier-ignore
      words('text', 'heading', 'accent', [230, 60], all([130, 210, 940, 560], [80, 600, 920, 290], [80, 786, 920, 330], [72, 826, 936, 280]), middling), // prettier-ignore
      label('topic', 'ink', all([130, 800, 920, 54], [80, 908, 450, 48], [80, 1146, 450, 50], [72, 1126, 460, 46])),
      label('name', 'ink', all([130, 864, 920, 54], [550, 908, 450, 48], [550, 1146, 450, 50], [548, 1126, 460, 46])),
    ],
    asks: { topic: 'Subject' },
  },
  credits: {
    name: 'Credits',
    ground: 'paper',
    marks: [sill],
    lines: [
      words('text', 'heading', 'accent', [230, 60], all([160, 110, 1600, 420], [80, 70, 920, 420], [80, 110, 920, 560], [72, 300, 936, 400]), { ...centred, ...middling }), // prettier-ignore
      words('link', 'body', 'subject', [64, 30], all([160, 560, 1600, 100], [80, 530, 920, 96], [80, 710, 920, 100], [72, 730, 936, 96]), centred), // prettier-ignore
      label('name', 'subject', all([160, 740, 760, 46], [80, 710, 440, 46], [80, 910, 440, 46], [72, 910, 448, 46]), { says: 'Made by', ...centred }), // prettier-ignore
      words('name', 'body', 'ink', [56, 28], all([160, 794, 760, 150], [80, 764, 440, 190], [80, 964, 440, 230], [72, 964, 448, 220]), centred), // prettier-ignore
      label('music', 'subject', all([1000, 740, 760, 46], [560, 710, 440, 46], [560, 910, 440, 46], [560, 910, 448, 46]), { says: 'Music', ...centred }), // prettier-ignore
      words('music', 'body', 'ink', [56, 28], all([1000, 794, 760, 150], [560, 764, 440, 190], [560, 964, 440, 230], [560, 964, 448, 220]), centred), // prettier-ignore
    ],
    asks: { music: 'Music' },
  },
  strip: {
    name: 'Name strip',
    marks: [mark('paper', STRIP), mark('accent', row(STRIP, 0, 0, 6)), mark('subject', row(STRIP, 0, -6, 6))],
    lines: [
      words('name', 'heading', 'accent', [76, 32], row(STRIP, 34, 12, 92), middling),
      label('role', 'ink', row(STRIP, 34, 108, 46)),
    ],
    asks: {},
  },
  captions: captions('ink', 'paper', 56),
  list: rolling('ink', 'paper'),
  open: {
    name: 'Small sign',
    marks: [mark('subject', OVER), mark('paper', inside(OVER, 8, 8, 8)), mark('accent', inside(OVER, 26, 26, 26)), mark('paper', inside(OVER, 32, 32, 32))], // prettier-ignore
    lines: [words('text', 'heading', 'accent', [190, 50], inside(OVER, 64, 60, 60), { ...centred, ...middling })],
    asks: {},
  },
};
const LIT = [['flicker', 'letter', 36], ['flicker', 'word', 16]] as const; // prettier-ignore
export const neon = ready(
  'neon',
  'Neon',
  'Lit up at night, for games and going out',
  { heading: 'Yellowtail', body: 'RobotoCondensed-Bold', label: 'RobotoCondensed-Bold' },
  {
    colours: COLOURS,
    cards: moving(saying(CARDS, { ...TEXTS, open: 'New' }, 'Bolt.svg'), { title: LIT, credits: LIT, strip: [['slide', 'all', 12], ['slide', 'all', 10]], open: [['pulse', 'all', 30]] }), // prettier-ignore
    transitions: looks({ id: 'NeonTrace', settings: { ...inked('neon', COLOURS.subject), ...inked('second', COLOURS.accent) } }, 'LightStreaks', 'Lightning', 'BokehDissolve', 'Fade'), // prettier-ignore
    effects: looks(...TOOLS, 'Glow', 'NeonEdges', duotone(COLOURS.paper, COLOURS.accent), 'RainOnGlass', 'Vignette'),
    joins: { shots: 12, cards: 18 },
    follows: 'colour',
  },
  [['Bolt.svg', 800, 800]],
);
