/** A screen with green letters on it, which are typed as one watches. */
import { all, type Box, type Boxes, type Card } from '../core/cards';
import { captions, duotone, inked, inside, label, looks, mark, middling, moving, OVER, ready, rolling, row, saying, STRIP, TEXTS, TOOLS, words } from './kit'; // prettier-ignore

const COLOURS = { paper: '#0b100d', ink: '#d9f5de', accent: '#4be37a', second: '#1b3524', subject: '#f5b942' };
/** A window: its edge, what it is on, and a bar along its top with three things to press. */
const window = (at: Boxes, bar: number) => {
  const press = (i: number): Boxes => {
    const by = ([x, y]: Box): Box => [x + 24 + 40 * i, y + bar / 2 - 9, 18, 18];
    return all(by(at.wide), by(at.square), by(at.portrait), by(at.tall));
  };
  return [mark('second', at), mark('paper', inside(at, 6, bar, 6)), mark('accent', press(0)), mark('subject', press(1)), mark('ink', press(2))]; // prettier-ignore
};
const SCREEN = all([112, 90, 1696, 900], [70, 60, 940, 960], [70, 76, 940, 1198], [70, 274, 940, 970]);
const series = label('series', 'ink', all([300, 90, 1480, 76], [240, 60, 740, 76], [240, 76, 740, 76], [240, 274, 740, 76]), middling); // prettier-ignore
const CARDS: Readonly<Record<string, Card>> = {
  title: {
    name: 'Title',
    ground: 'paper',
    marks: [...window(SCREEN, 76), mark('accent', all([172, 890, 30, 54], [124, 920, 28, 52], [124, 1164, 28, 52], [124, 1148, 28, 52]))], // prettier-ignore
    lines: [
      series,
      label('topic', 'subject', all([172, 210, 1576, 60], [124, 180, 832, 56], [124, 204, 832, 60], [124, 394, 832, 56]), { most: 42 }), // prettier-ignore
      words('text', 'heading', 'accent', [150, 44], all([172, 290, 1576, 570], [124, 250, 832, 640], [124, 280, 832, 850], [124, 464, 832, 660]), middling), // prettier-ignore
      label('name', 'ink', all([230, 890, 1500, 54], [176, 920, 780, 52], [176, 1164, 780, 52], [176, 1148, 780, 52]), { most: 40, ...middling }), // prettier-ignore
    ],
    asks: { topic: 'Subject' },
  },
  credits: {
    name: 'Credits',
    ground: 'paper',
    marks: window(SCREEN, 76),
    lines: [
      series,
      words('text', 'heading', 'accent', [120, 44], all([172, 210, 1576, 370], [124, 180, 832, 380], [124, 204, 832, 480], [124, 394, 832, 370]), middling), // prettier-ignore
      words('link', 'body', 'paper', [52, 28], all([172, 610, 1576, 100], [124, 590, 832, 100], [124, 716, 832, 100], [124, 790, 832, 96]), { block: 'accent' }), // prettier-ignore
      label('name', 'subject', all([172, 770, 760, 44], [124, 750, 400, 44], [124, 900, 400, 44], [124, 930, 400, 44]), { says: 'Made by' }), // prettier-ignore
      words('name', 'body', 'ink', [48, 24], all([172, 820, 760, 130], [124, 800, 400, 170], [124, 950, 400, 220], [124, 980, 400, 190])), // prettier-ignore
      label('music', 'subject', all([980, 770, 760, 44], [556, 750, 400, 44], [556, 900, 400, 44], [556, 930, 400, 44]), { says: 'Music' }), // prettier-ignore
      words('music', 'body', 'ink', [48, 24], all([980, 820, 760, 130], [556, 800, 400, 170], [556, 950, 400, 220], [556, 980, 400, 190])), // prettier-ignore
    ],
    asks: { music: 'Music' },
  },
  strip: {
    name: 'Name strip',
    marks: [mark('second', STRIP), mark('paper', inside(STRIP, 6, 6, 6)), mark('accent', row(STRIP, 6, -14, 8))],
    lines: [
      words('name', 'heading', 'accent', [54, 26], row(STRIP, 34, 16, 82), middling),
      label('role', 'ink', row(STRIP, 34, 102, 46), { most: 30, least: 18 }),
    ],
    asks: {},
  },
  captions: captions('ink', 'paper', 48),
  list: rolling('ink', 'paper'),
  message: {
    name: 'Message',
    marks: window(OVER, 64),
    lines: [
      label('from', 'ink', all([1220, 100, 560, 64], [580, 90, 400, 64], [580, 100, 400, 64], [580, 300, 400, 64]), { most: 30, least: 18, ...middling }), // prettier-ignore
      words('text', 'heading', 'accent', [84, 30], inside(OVER, 44, 96, 40), middling),
    ],
    asks: { from: 'What it is from' },
  },
};
const TYPED = [['type', 'letter', 45], ['scramble', 'letter', 20]] as const; // prettier-ignore
export const terminal = ready(
  'terminal',
  'Terminal',
  'Typed on a screen, for how a thing was built',
  { heading: 'RobotoMono-Bold', body: 'RobotoMono-Medium', label: 'RobotoMono-Medium' },
  {
    colours: COLOURS,
    cards: moving(saying(CARDS, { ...TEXTS, message: 'All tests passed' }), { title: TYPED, credits: TYPED, strip: [['type', 'letter', 20]], message: [['type', 'letter', 30]] }), // prettier-ignore
    transitions: looks('GlitchMemories', 'PixelSort', 'VhsTracking', 'Fade', { id: 'Directional', settings: { direction_x: 0, direction_y: -1 } }), // prettier-ignore
    effects: looks(...TOOLS, 'OldScreen', duotone(COLOURS.paper, COLOURS.accent), 'Glitch', { id: 'Hologram', settings: inked('light', COLOURS.accent) }), // prettier-ignore
    joins: { shots: 8, cards: 12 },
    follows: 'box',
  },
);
