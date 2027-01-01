/** Toys on a floor, in the colours they come in, with letters that bounce. */
import { all, type Card } from '../core/cards';
import { captions, centred, duotone, inside, label, looks, mark, middling, moving, OVER, ready, rolling, row, saying, STRIP, TEXTS, TOOLS, words } from './kit'; // prettier-ignore

const COLOURS = { paper: '#fff4dc', ink: '#2b2350', accent: '#c92a63', second: '#ffd23f', subject: '#9fe3d6' };
/** The floor is right under the toys, which stand on it. */
const floor = (...[wide, square, portrait, tall]: readonly [number, number, number, number]) =>
  mark('subject', all([0, wide, 1920, 1080 - wide], [0, square, 1080, 1080 - square], [0, portrait, 1080, 1350 - portrait], [0, tall, 1080, 1920 - tall])); // prettier-ignore
const CARDS: Readonly<Record<string, Card>> = {
  title: {
    name: 'Title',
    ground: 'paper',
    marks: [floor(868, 872, 1096, 1070), mark('second', all([0, 0, 1920, 40], [0, 0, 1080, 30], [0, 0, 1080, 36], [0, 0, 1080, 250]))], // prettier-ignore
    picture: all([1060, 280, 765, 595], [355, 500, 482, 375], [290, 640, 591, 460], [350, 774, 383, 298]),
    lines: [
      label('series', 'ink', all([120, 90, 1680, 64], [80, 60, 920, 54], [80, 76, 920, 60], [72, 276, 936, 54]), { most: 44 }), // prettier-ignore
      words('text', 'heading', 'accent', [210, 56], all([120, 180, 900, 650], [80, 126, 920, 360], [80, 150, 920, 470], [72, 340, 936, 410]), middling), // prettier-ignore
      label('topic', 'ink', all([120, 900, 900, 60], [80, 900, 920, 54], [80, 1126, 920, 60], [72, 1098, 936, 54]), { most: 44 }), // prettier-ignore
      label('name', 'ink', all([120, 964, 900, 60], [80, 960, 920, 54], [80, 1190, 920, 60], [72, 1160, 936, 54]), { most: 44 }), // prettier-ignore
    ],
    asks: { topic: 'Subject' },
  },
  credits: {
    name: 'Credits',
    ground: 'paper',
    marks: [floor(700, 690, 890, 890)],
    lines: [
      words('text', 'heading', 'accent', [190, 50], all([160, 90, 1600, 420], [80, 70, 920, 430], [80, 90, 920, 590], [72, 290, 936, 420]), { ...centred, ...middling }), // prettier-ignore
      words('link', 'body', 'ink', [64, 30], all([160, 540, 1600, 110], [80, 530, 920, 110], [80, 720, 920, 120], [72, 740, 936, 110]), { block: 'second', ...centred }), // prettier-ignore
      label('name', 'ink', all([160, 760, 760, 46], [80, 740, 440, 46], [80, 940, 440, 46], [72, 930, 448, 46]), { says: 'Made by', ...centred }), // prettier-ignore
      words('name', 'body', 'ink', [60, 28], all([160, 814, 760, 170], [80, 794, 440, 200], [80, 994, 440, 250], [72, 984, 448, 250]), centred), // prettier-ignore
      label('music', 'ink', all([1000, 760, 760, 46], [560, 740, 440, 46], [560, 940, 440, 46], [560, 930, 448, 46]), { says: 'Music', ...centred }), // prettier-ignore
      words('music', 'body', 'ink', [60, 28], all([1000, 814, 760, 170], [560, 794, 440, 200], [560, 994, 440, 250], [560, 984, 448, 250]), centred), // prettier-ignore
    ],
    asks: { music: 'Music' },
  },
  strip: {
    name: 'Name strip',
    marks: [mark('second', STRIP), mark('accent', row(STRIP, 0, -14, 14))],
    lines: [
      words('name', 'heading', 'ink', [72, 32], row(STRIP, 34, 10, 90), middling),
      label('role', 'ink', row(STRIP, 34, 102, 46)),
    ],
    asks: {},
  },
  captions: captions('ink', 'second', 60),
  list: rolling('ink', 'paper'),
  wow: {
    name: 'Big word',
    marks: [mark('accent', OVER), mark('second', inside(OVER, 18, 18, 18))],
    lines: [words('text', 'heading', 'ink', [210, 50], inside(OVER, 50, 50, 50), { ...centred, ...middling })],
    asks: {},
  },
};
const HOPS = [['bounce', 'letter', 45], ['pop', 'letter', 20]] as const; // prettier-ignore
export const playground = ready(
  'playground',
  'Playground',
  'Bright and bouncing, for something fun',
  { heading: 'Chewy', body: 'Chewy', label: 'Chewy' },
  {
    colours: COLOURS,
    cards: moving(saying(CARDS, { ...TEXTS, wow: 'Wow!' }, 'Toys.svg'), { title: HOPS, credits: HOPS, strip: [['pop', 'word', 15], ['pop', 'word', 10]], wow: [['pop', 'letter', 15], ['spin', 'all', 12]] }), // prettier-ignore
    transitions: looks('Bubbles', 'ColourPanels', 'StretchSlide', 'CircleOpen', 'Fade'),
    effects: looks(...TOOLS, 'ToyBricks', duotone(COLOURS.ink, COLOURS.second), 'Kaleidoscope'),
    joins: { shots: 12, cards: 16 },
    follows: 'single',
  },
  [['Toys.svg', 900, 700]],
);
