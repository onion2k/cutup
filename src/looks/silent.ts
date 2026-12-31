/** What a silent film said between its scenes: words by themselves in a frame, under a fan. */
import { all, type Box, type Boxes, type Card } from '../core/cards';
import { captions, centred, duotone, inside, label, looks, mark, middling, OVER, ready, rolling, row, saying, STRIP, TEXTS, TOOLS, words } from './kit'; // prettier-ignore

const COLOURS = { paper: '#0f0f10', ink: '#f2f0ea', accent: '#a9a69e', second: '#d2cfc6', subject: '#2c2c2e' };
const frame = all([60, 50, 1800, 980], [40, 40, 1000, 1000], [40, 40, 1000, 1270], [40, 40, 1000, 1840]);
/** A block in a corner of the frame, from its left or its right, and its top or its bottom. */
const corner = (right: boolean, bottom: boolean) => {
  const at = ([x, y, w, h]: Box): Box => [right ? x + w - 34 : x - 14, bottom ? y + h - 34 : y - 14, 48, 48];
  return mark('second', all(at(frame.wide), at(frame.square), at(frame.portrait), at(frame.tall)));
};
const framed = [
  mark('paper', frame, 'second'),
  mark('paper', inside(frame, 22, 22, 22), 'accent'),
  corner(false, false),
  corner(true, false),
  corner(false, true),
  corner(true, true),
];
const fan = all([785, 100, 350, 196], [390, 92, 300, 170], [370, 100, 340, 190], [390, 276, 300, 170]);
const middleOf = (...[wide, square, portrait, tall]: readonly (readonly [number, number])[]): Boxes => {
  const at = (x: number, w: number, [y, h]: readonly [number, number]): Box => [x, y, w, h];
  return all(at(200, 1520, wide!), at(100, 880, square!), at(100, 880, portrait!), at(100, 880, tall!));
};
const series = label('series', 'second', middleOf([312, 50], [278, 48], [312, 50], [464, 48]), centred);
const CARDS: Readonly<Record<string, Card>> = {
  title: {
    name: 'Title',
    ground: 'paper',
    marks: [...framed, mark('accent', all([880, 846, 160, 4], [460, 872, 160, 4], [460, 1108, 160, 4], [460, 1064, 160, 4]))], // prettier-ignore
    picture: fan,
    lines: [
      series,
      words('text', 'heading', 'ink', [190, 48], middleOf([374, 450], [336, 490], [374, 700], [522, 500]), { ...centred, ...middling }), // prettier-ignore
      label('topic', 'second', middleOf([866, 50], [890, 48], [1130, 50], [1084, 50]), centred),
      label('name', 'accent', middleOf([926, 48], [946, 46], [1196, 48], [1144, 48]), centred),
    ],
    asks: { topic: 'Subject' },
  },
  credits: {
    name: 'Credits',
    ground: 'paper',
    marks: framed,
    picture: fan,
    lines: [
      series,
      words('text', 'heading', 'ink', [180, 48], middleOf([374, 220], [336, 250], [374, 400], [522, 230]), { ...centred, ...middling }), // prettier-ignore
      words('link', 'body', 'paper', [60, 30], middleOf([610, 108], [600, 104], [800, 108], [764, 104]), { block: 'second', ...centred }), // prettier-ignore
      label('name', 'accent', middleOf([744, 42], [734, 42], [950, 42], [896, 42]), { says: 'Directed by', ...centred }), // prettier-ignore
      words('name', 'body', 'ink', [58, 28], middleOf([786, 78], [776, 78], [992, 78], [938, 78]), centred),
      label('music', 'accent', middleOf([876, 42], [874, 42], [1100, 42], [1034, 42]), { says: 'Music', ...centred }),
      words('music', 'body', 'ink', [50, 28], middleOf([918, 70], [916, 70], [1142, 70], [1076, 70]), centred),
    ],
    asks: { music: 'Music' },
  },
  strip: {
    name: 'Name strip',
    marks: [mark('paper', STRIP, 'second'), mark('paper', inside(STRIP, 12, 12, 12), 'accent')],
    lines: [
      words('name', 'heading', 'ink', [66, 28], row(STRIP, 36, 20, 84), { ...centred, ...middling }),
      label('role', 'second', row(STRIP, 36, 104, 44), { most: 30, ...centred }),
    ],
    asks: {},
  },
  captions: captions('ink', 'paper', 62),
  list: rolling('ink', 'paper'),
  meanwhile: {
    name: 'Meanwhile',
    marks: [mark('paper', OVER, 'second'), mark('paper', inside(OVER, 16, 16, 16), 'accent')],
    lines: [words('text', 'heading', 'ink', [120, 40], inside(OVER, 56, 44, 44), { ...centred, ...middling })],
    asks: {},
  },
};
export const silent = ready(
  'silent-film',
  'Silent film',
  'Black and white, for drama told with a wink',
  { heading: 'Redressed', body: 'Redressed', label: 'RobotoCondensed-Bold' },
  {
    colours: COLOURS,
    cards: saying(CARDS, { ...TEXTS, meanwhile: 'Meanwhile, in another place…' }, 'Fan.svg'),
    transitions: looks({ id: 'CircleOpen', settings: { smoothness: 0.05 } }, 'FadeColor', 'FilmBurn', 'Dust', 'Fade'),
    effects: looks(duotone(COLOURS.paper, COLOURS.ink), 'FilmLook', 'Vignette', 'Grain', ...TOOLS),
    joins: { shots: 15, cards: 24 },
    follows: 'arrive',
  },
  [['Fan.svg', 700, 390]],
);
