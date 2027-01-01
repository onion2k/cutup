/** A dark stage, one thing said on it in thin letters, and a light that comes up behind. */
import { all, type Card } from '../core/cards';
import { captions, centred, duotone, inked, inside, label, looks, mark, middling, moving, OVER, ready, rolling, row, saying, STRIP, TEXTS, TOOLS, words } from './kit'; // prettier-ignore

const COLOURS = { paper: '#08090d', ink: '#f4f6fb', accent: '#8fb4ff', second: '#1a1e2b', subject: '#a3acc0' };
const CARDS: Readonly<Record<string, Card>> = {
  title: {
    name: 'Title',
    ground: 'paper',
    marks: [],
    picture: all([0, 680, 1920, 400], [0, 830, 1080, 225], [0, 1100, 1080, 225], [72, 1045, 936, 195]),
    lines: [
      label('series', 'accent', all([210, 90, 1500, 52], [80, 70, 920, 50], [80, 110, 920, 52], [72, 284, 936, 50]), centred), // prettier-ignore
      words('text', 'heading', 'ink', [170, 48], all([160, 156, 1600, 400], [80, 136, 920, 540], [80, 180, 920, 740], [72, 346, 936, 540]), { ...centred, ...middling }), // prettier-ignore
      label('topic', 'subject', all([210, 568, 1500, 46], [80, 700, 920, 46], [80, 950, 920, 48], [72, 910, 936, 46]), centred), // prettier-ignore
      label('name', 'subject', all([210, 622, 1500, 46], [80, 756, 920, 46], [80, 1010, 920, 48], [72, 966, 936, 46]), centred), // prettier-ignore
    ],
    asks: { topic: 'Subject' },
  },
  credits: {
    name: 'Credits',
    ground: 'paper',
    marks: [mark('accent', all([860, 640, 200, 3], [440, 620, 200, 3], [440, 800, 200, 3], [440, 830, 200, 3]))],
    lines: [
      words('text', 'heading', 'ink', [150, 48], all([160, 110, 1600, 370], [80, 80, 920, 390], [80, 120, 920, 520], [72, 300, 936, 390]), { ...centred, ...middling }), // prettier-ignore
      words('link', 'body', 'accent', [56, 28], all([160, 510, 1600, 90], [80, 490, 920, 90], [80, 670, 920, 96], [72, 710, 936, 90]), centred), // prettier-ignore
      label('name', 'subject', all([160, 720, 760, 44], [80, 690, 440, 44], [80, 880, 440, 44], [72, 900, 448, 44]), { says: 'Made by', ...centred }), // prettier-ignore
      words('name', 'body', 'ink', [52, 26], all([160, 774, 760, 170], [80, 744, 440, 200], [80, 934, 440, 250], [72, 954, 448, 240]), centred), // prettier-ignore
      label('music', 'subject', all([1000, 720, 760, 44], [560, 690, 440, 44], [560, 880, 440, 44], [560, 900, 448, 44]), { says: 'Music', ...centred }), // prettier-ignore
      words('music', 'body', 'ink', [52, 26], all([1000, 774, 760, 170], [560, 744, 440, 200], [560, 934, 440, 250], [560, 954, 448, 240]), centred), // prettier-ignore
    ],
    asks: { music: 'Music' },
  },
  strip: {
    name: 'Name strip',
    marks: [mark('paper', STRIP), mark('accent', row(STRIP, 0, 0, 4))],
    lines: [
      words('name', 'heading', 'ink', [64, 28], row(STRIP, 34, 16, 84), middling),
      label('role', 'accent', row(STRIP, 34, 108, 44), { most: 30 }),
    ],
    asks: {},
  },
  captions: captions('ink', 'paper', 56),
  list: rolling('ink', 'paper'),
  feature: {
    name: 'One more thing',
    marks: [mark('second', OVER), mark('paper', inside(OVER, 3, 3, 3))],
    lines: [
      label('what', 'accent', row(OVER, 44, 40, 50), centred),
      words('text', 'heading', 'ink', [120, 36], inside(OVER, 44, 110, 50), { ...centred, ...middling }),
    ],
    asks: { what: 'What it is of' },
  },
};
const CLEARS = [['focus', 'word', 40], ['focus', 'all', 18]] as const; // prettier-ignore
export const keynote = ready(
  'keynote',
  'Keynote',
  'A dark stage, to announce one thing',
  { heading: 'Roboto-Light', body: 'Roboto-Light', label: 'RobotoCondensed-Bold' },
  {
    colours: COLOURS,
    cards: moving(saying(CARDS, { ...TEXTS, feature: 'One more thing' }, 'Horizon.svg'), { title: CLEARS, credits: CLEARS, strip: [['reveal', 'word', 15], ['reveal', 'word', 12]], feature: [['focus', 'word', 24], ['fade', 'all', 12]] }), // prettier-ignore
    transitions: looks('LensFlare', { id: 'LightStreaks', settings: inked('tint', COLOURS.accent) }, 'DefocusBlur', 'EndlessZoom', 'Fade'), // prettier-ignore
    effects: looks(...TOOLS, 'Glow', duotone(COLOURS.paper, COLOURS.accent), 'LightRays', 'Vignette'),
    joins: { shots: 16, cards: 24 },
    follows: 'arrive',
  },
  [['Horizon.svg', 1920, 400]],
);
