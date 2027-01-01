/** A folder out of a cabinet: a sheet that was typed on, and a stamp with the print of a finger. */
import { all, type Card } from '../core/cards';
import { captions, duotone, inside, label, looks, mark, middling, moving, OVER, ready, rolling, row, saying, STRIP, TEXTS, TOOLS, words } from './kit'; // prettier-ignore

const COLOURS = { paper: '#f6f0dd', ink: '#2a2320', accent: '#a81c1c', second: '#d9bd84', subject: '#6a4d27' };
const folder = [
  mark('second', all([90, 40, 620, 100], [40, 24, 460, 90], [40, 30, 460, 100], [40, 262, 460, 90])),
  mark('second', all([90, 110, 1740, 900], [40, 84, 1000, 950], [40, 100, 1000, 1210], [40, 332, 1000, 1500])),
  mark('paper', all([130, 160, 1660, 800], [70, 124, 940, 860], [70, 146, 940, 1110], [66, 372, 948, 1420])),
];
const tab = label('series', 'ink', all([130, 52, 550, 54], [70, 34, 410, 48], [70, 42, 410, 54], [70, 274, 410, 54]), { most: 36, ...middling }); // prettier-ignore
const CARDS: Readonly<Record<string, Card>> = {
  title: {
    name: 'Title',
    ground: 'subject',
    marks: [...folder, mark('accent', all([190, 300, 1000, 5], [120, 250, 500, 5], [120, 280, 500, 5], [120, 500, 500, 5]))], // prettier-ignore
    picture: all([1260, 200, 480, 480], [680, 140, 300, 300], [660, 160, 320, 320], [690, 384, 300, 300]),
    lines: [
      tab,
      label('topic', 'accent', all([190, 214, 1000, 70], [120, 170, 500, 66], [120, 196, 500, 70], [120, 416, 500, 70]), { most: 46, ...middling }), // prettier-ignore
      words('text', 'heading', 'ink', [140, 44], all([190, 330, 1030, 480], [120, 456, 840, 400], [120, 500, 840, 590], [120, 700, 840, 420])), // prettier-ignore
      label('name', 'subject', all([190, 850, 1500, 60], [120, 890, 840, 56], [120, 1150, 840, 60], [120, 1160, 840, 60]), { most: 42 }), // prettier-ignore
    ],
    asks: { topic: 'Subject' },
  },
  credits: {
    name: 'Credits',
    ground: 'subject',
    marks: folder,
    picture: all([1300, 200, 440, 440], [690, 140, 290, 290], [660, 160, 320, 320], [710, 384, 270, 270]),
    lines: [
      tab,
      words('text', 'heading', 'ink', [120, 40], all([190, 210, 1050, 320], [120, 170, 540, 330], [120, 200, 520, 380], [120, 416, 560, 300])), // prettier-ignore
      words('link', 'body', 'accent', [50, 26], all([190, 560, 1050, 90], [120, 530, 840, 90], [120, 640, 840, 100], [120, 750, 840, 90])), // prettier-ignore
      label('name', 'subject', all([190, 710, 700, 46], [120, 680, 400, 46], [120, 830, 400, 46], [120, 890, 400, 46]), { says: 'Made by' }), // prettier-ignore
      words('name', 'body', 'ink', [46, 24], all([190, 762, 700, 150], [120, 732, 400, 200], [120, 882, 400, 260], [120, 942, 400, 260])), // prettier-ignore
      label('music', 'subject', all([960, 710, 740, 46], [560, 680, 400, 46], [560, 830, 400, 46], [560, 890, 400, 46]), { says: 'Music' }), // prettier-ignore
      words('music', 'body', 'ink', [46, 24], all([960, 762, 740, 150], [560, 732, 400, 200], [560, 882, 400, 260], [560, 942, 400, 260])), // prettier-ignore
    ],
    asks: { music: 'Music' },
  },
  strip: {
    name: 'Name strip',
    marks: [mark('second', STRIP), mark('paper', inside(STRIP, 10, 10, 10))],
    lines: [
      words('name', 'heading', 'ink', [56, 26], row(STRIP, 34, 20, 80), middling),
      label('role', 'accent', row(STRIP, 34, 108, 44)),
    ],
    asks: {},
  },
  captions: captions('ink', 'paper', 50),
  list: rolling('ink', 'paper'),
  evidence: {
    name: 'Evidence',
    marks: [mark('paper', OVER), mark('second', row(OVER, 0, 0, 90)), mark('accent', row(OVER, 40, -110, 4))],
    lines: [
      label('number', 'ink', row(OVER, 40, 16, 62), { most: 40, ...middling }),
      words('text', 'heading', 'ink', [90, 34], inside(OVER, 40, 120, 130), middling),
      label('found', 'accent', row(OVER, 40, -92, 60), { most: 32, ...middling }),
    ],
    asks: { number: 'Which it is', found: 'Where it was found' },
  },
};
const TYPED = [['type', 'letter', 50]] as const;
export const casefile = ready(
  'case-file',
  'Case file',
  'Typed and stamped, to look into what went wrong',
  { heading: 'SpecialElite', body: 'SpecialElite', label: 'SpecialElite' },
  {
    colours: COLOURS,
    cards: moving(saying(CARDS, { ...TEXTS, evidence: 'What was left behind' }, 'Print.svg'), { title: TYPED, credits: TYPED, strip: [['type', 'letter', 20]], evidence: [['drop', 'all', 10], ['rise', 'all', 10]] }), // prettier-ignore
    transitions: looks('PaperTear', { id: 'SlideOver', settings: { direction_x: 1, direction_y: 0 } }, 'BookFlip', 'PhotoDevelop', 'Fade'), // prettier-ignore
    effects: looks(...TOOLS, duotone(COLOURS.ink, COLOURS.paper), 'Grain', 'Vignette', 'Engraving'),
    joins: { shots: 10, cards: 15 },
    follows: 'box',
  },
  [['Print.svg', 600, 600]],
);
