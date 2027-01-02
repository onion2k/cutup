/**
 * The three clips that the video in the tour is made of: how to make a cup of tea, drawn, a few seconds each. They are drawn
 * here so that nobody's film is given out with Cutup, and each goes round, so that it can be as long as it has to be.
 */
const [INK, CREAM, PINK, TEAL, YELLOW, BLUE, WHITE, TEA] = ['#2a2350', '#fff3dc', '#d6336c', '#2a9d8f', '#ffd23f', '#3f5fd0', '#ffffff', '#b5652a']; // prettier-ignore
const wave = (t, every, from, to) => from + ((to - from) * (1 - Math.cos((2 * Math.PI * t) / every))) / 2;

/** Steam that rises out of a place, and is gone at the top. */
const steam = (x, y, t, many = 3) =>
  Array.from({ length: many * 2 }, (_, i) => {
    const part = (t / 2 + i / (many * 2)) % 1;
    const across = x + ((i % many) - (many - 1) / 2) * 46 + Math.sin(part * 6 + i) * 16;
    return `<circle cx="${across}" cy="${y - part * 210}" r="${12 + part * 26}" fill="${WHITE}" opacity="${0.75 * Math.sin(Math.PI * part)}"/>`;
  }).join('');
const room = (wall, table) => `<rect width="1280" height="720" fill="${wall}"/><rect y="560" width="1280" height="160" fill="${table}"/>`; // prettier-ignore
const shade = (x, width) => `<ellipse cx="${x}" cy="592" rx="${width}" ry="20" fill="${INK}" opacity=".18"/>`;

const kettle = (t) => `${room(TEAL, CREAM)}
  <circle cx="1040" cy="170" r="84" fill="${YELLOW}"/>
  ${shade(620, 250)}${steam(905, 250, t)}
  <g transform="rotate(${wave(t, 0.5, -0.7, 0.7)} 620 590)">
    <path d="M500 250q120-170 240 0" fill="none" stroke="${INK}" stroke-width="30" stroke-linecap="round"/>
    <path d="M780 440l112-170 44 22-96 220z" fill="${PINK}"/>
    <path d="M420 590q-20-330 200-330t200 330z" fill="${PINK}"/>
    <path d="M462 540q-6-200 90-238" fill="none" stroke="${WHITE}" stroke-width="18" stroke-linecap="round" opacity=".5"/>
    <rect x="560" y="236" width="120" height="30" rx="15" fill="${INK}"/><circle cx="620" cy="222" r="20" fill="${YELLOW}"/>
    <rect x="410" y="570" width="420" height="24" rx="12" fill="${INK}"/>
  </g>`;

const pot = (t) => {
  const turn = (t / 4) * 360;
  return `${room(YELLOW, PINK)}
  <circle cx="1010" cy="230" r="130" fill="${WHITE}" stroke="${INK}" stroke-width="18"/>
  <path d="M1010 230V${230 - 88}A88 88 0 ${turn > 180 ? 1 : 0} 1 ${1010 + 88 * Math.sin((turn * Math.PI) / 180)} ${230 - 88 * Math.cos((turn * Math.PI) / 180)}z" fill="${TEAL}" opacity=".45"/>
  <path d="M1010 230v-94" stroke="${INK}" stroke-width="12" stroke-linecap="round" transform="rotate(${turn} 1010 230)"/>
  <circle cx="1010" cy="230" r="13" fill="${INK}"/>
  ${shade(520, 280)}${steam(806, 300, t, 2)}
  <path d="M310 400q-120-20-104 70t130 60" fill="none" stroke="${BLUE}" stroke-width="34"/>
  <path d="M700 470q60-20 76-130l54 6q-4 170-130 210z" fill="${BLUE}"/>
  <path d="M290 430q0-150 230-150t230 150q0 160-130 160H420q-130 0-130-160z" fill="${BLUE}"/>
  <path d="M360 300q160-70 320 0z" fill="${INK}"/><circle cx="520" cy="${246 + wave(t, 1, -4, 4)}" r="24" fill="${WHITE}"/>
  ${[380, 520, 660].map((x) => `<circle cx="${x}" cy="440" r="26" fill="${CREAM}"/>`).join('')}
  <path d="M420 590h200" stroke="${INK}" stroke-width="20" stroke-linecap="round"/>`;
};

const cup = (t) => `${room(PINK, TEAL)}
  ${[0, 1, 2, 3, 4].map((i) => `<circle cx="${120 + i * 260}" cy="${110 + (i % 2) * 60}" r="26" fill="${CREAM}" opacity=".3"/>`).join('')}
  ${shade(640, 330)}${steam(620, 290, t, 4)}
  <ellipse cx="640" cy="584" rx="330" ry="30" fill="${CREAM}"/>
  <path d="M850 380q130-20 112 74t-168 76" fill="none" stroke="${WHITE}" stroke-width="34"/>
  <path d="M390 330h500q0 246-180 246H570q-180 0-180-246z" fill="${WHITE}"/>
  <ellipse cx="640" cy="332" rx="250" ry="48" fill="${CREAM}"/><ellipse cx="640" cy="338" rx="222" ry="36" fill="${TEA}"/>
  <path d="M${560 + wave(t, 2, -16, 16)} 340q80-30 150 0t-80 10" fill="none" stroke="${CREAM}" stroke-width="9" stroke-linecap="round" opacity=".8"/>
  <path d="M640 520c-90-60-74-116-34-116 22 0 34 20 34 20s12-20 34-20c40 0 56 56-34 116z" fill="${PINK}" transform="translate(640 460) scale(${wave(t, 1, 0.96, 1.06)}) translate(-640 -460)"/>`;

/** What each is called, which is also the order they come in, and the picture of it at a moment in seconds. */
export const CLIPS = { '1 Kettle': kettle, '2 Teapot': pot, '3 Cup': cup };
export const WIDTH = 1280;
export const HEIGHT = 720;
/** How long each goes before it is where it began. */
export const ROUND = 4;
/** Two of them are in the tour as well, by themselves, and are there for longer: what each is called there, in seconds. */
export const LONGER = { Kettle: ['1 Kettle', 6], Teapot: ['2 Teapot', 5] };
/** What is said in it, a shot for each of the clips. The first is the hook. */
export const SAYS = [
  'Most tea is ruined in the first minute.',
  'Give it four minutes, and no less.',
  'And the milk goes in last.',
];
