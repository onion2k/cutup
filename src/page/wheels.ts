/** Two rows for grading: a wheel of colours, and a curve. Each is dragged, or gone about on by the arrows, as a slider is. */
import { curveAt } from '../draw/curve';
import { button, type Row } from './rows';

/** How far one press of an arrow goes, and with Shift. */
const STEP = 0.02;
const LEAP = 0.1;
const ARROWS: Readonly<Record<string, readonly [number, number]>> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }; // prettier-ignore
const arrowOf = ({ key, shiftKey }: KeyboardEvent): readonly [number, number] | undefined => {
  const by = Object.hasOwn(ARROWS, key) ? ARROWS[key]! : undefined;
  const far = shiftKey ? LEAP : STEP;
  return by && [by[0] * far, by[1] * far];
};
const hundredths = (value: number) => Math.round(value * 100) / 100 + 0;

/** What there is a sixth of the way round after another, from the right and against the clock. */
const COLOURS = ['red', 'yellow', 'green', 'cyan', 'blue', 'magenta'];
/** Where it is on the wheel, for whoever cannot see it. */
export function placeOnWheel([x, y]: readonly number[]): string {
  const far = Math.min(1, Math.hypot(x!, y!));
  if (far < 0.005) return 'No colour';
  const sixths = Math.round((Math.atan2(y!, x!) / Math.PI) * 3 + 6) % 6;
  return `${Math.round(far * 100)}% towards ${COLOURS[sixths]}`;
}

interface Setting {
  readonly words: string;
  readonly set: (values: readonly number[]) => void;
  readonly settle: () => void;
}
/** The name, what it is set on, and the way back to nothing, which is there only once there is something. */
function framed(name: string, words: string, on: Element, back: () => void) {
  const element = document.createElement('fieldset');
  element.title = words;
  const legend = document.createElement('legend');
  legend.textContent = name;
  const reset = button('Reset', back);
  reset.setAttribute('aria-label', `Reset ${name.toLowerCase()}`);
  element.append(legend, on, reset);
  return { element, reset };
}

export function wheelRow(name: string, { words, set, settle }: Setting): Row<readonly number[]> {
  const [pad, dot] = [document.createElement('div'), document.createElement('span')];
  pad.className = 'wheel';
  pad.tabIndex = 0;
  pad.setAttribute('role', 'slider');
  pad.setAttribute('aria-label', name);
  [pad.ariaValueMin, pad.ariaValueMax] = ['0', '100'];
  pad.append(dot);
  let now: readonly number[] = [0, 0];
  /** No farther out than the edge, which way ever. */
  const put = (x: number, y: number) => {
    const far = Math.max(1, Math.hypot(x, y));
    set([hundredths(x / far), hundredths(y / far)]);
  };
  const { element, reset } = framed(name, words, pad, () => {
    set([0, 0]);
    settle();
    pad.focus();
  });
  element.classList.add('graded');
  const from = ({ clientX, clientY }: PointerEvent) => {
    const { left, top, width, height } = pad.getBoundingClientRect();
    put(((clientX - left) / width) * 2 - 1, 1 - ((clientY - top) / height) * 2);
  };
  pad.addEventListener('pointerdown', (event) => {
    if (event.button) return;
    pad.setPointerCapture(event.pointerId);
    from(event);
  });
  pad.addEventListener('pointermove', (event) => pad.hasPointerCapture(event.pointerId) && from(event));
  pad.addEventListener('lostpointercapture', settle);
  pad.addEventListener('keydown', (event) => {
    const by = arrowOf(event);
    if (!by) return;
    event.preventDefault();
    put(now[0]! + by[0], now[1]! + by[1]);
  });
  pad.addEventListener('keyup', settle);
  return {
    element,
    show(to) {
      now = to;
      const far = Math.max(1, Math.hypot(to[0]!, to[1]!));
      dot.style.left = `${50 + (to[0]! / far) * 50}%`;
      dot.style.top = `${50 - (to[1]! / far) * 50}%`;
      pad.ariaValueNow = String(Math.round(Math.min(1, Math.hypot(to[0]!, to[1]!)) * 100));
      pad.ariaValueText = placeOnWheel(to);
      reset.hidden = !to[0] && !to[1];
    },
  };
}

const POINTS = ['Black', 'Dark', 'Light', 'White'];
/** How many parts of the drawing there are to all of it each way, with room round it for what lies at its edge. */
const WIDE = 100;
const ROOM = 8;

export function curveRow(
  name: string,
  { words, set, settle, least, most }: Setting & { least: number; most: number },
): Row<readonly number[]> {
  // prettier-ignore
  const drawn = <T extends keyof SVGElementTagNameMap>(tag: T, with_: Record<string, string>) => {
    const one = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(with_)) one.setAttribute(key, value);
    return one;
  };
  const board = drawn('svg', { class: 'curve', viewBox: `${-ROOM} ${-ROOM} ${WIDE + 2 * ROOM} ${WIDE + 2 * ROOM}` });
  const line = drawn('path', { class: 'line' });
  board.append(drawn('rect', { width: String(WIDE), height: String(WIDE) }), drawn('path', { class: 'plain', d: `M0 ${WIDE}L${WIDE} 0` }), line); // prettier-ignore
  let now: readonly number[] = [0, 0, 0, 0];
  const put = (i: number, off: number) =>
    set(now.map((one, j) => (i === j ? hundredths(Math.max(least, Math.min(most, off))) : one)));
  const points = POINTS.map((called, i) => {
    const point = drawn('g', { tabindex: '0', role: 'slider', 'aria-orientation': 'vertical', 'aria-label': `${name}: ${called.toLowerCase()}`, 'aria-valuemin': String(least * 100), 'aria-valuemax': String(most * 100) }); // prettier-ignore
    point.append(drawn('circle', { class: 'hold', r: '14' }), drawn('circle', { r: '4' }));
    point.addEventListener('pointerdown', (event) => {
      if (event.button) return;
      point.setPointerCapture(event.pointerId);
    });
    point.addEventListener('pointermove', (event) => {
      if (!point.hasPointerCapture(event.pointerId)) return;
      const { top, height } = board.getBoundingClientRect();
      const up = WIDE + ROOM - ((event.clientY - top) / height) * (WIDE + 2 * ROOM);
      put(i, up / WIDE - i / 3);
    });
    point.addEventListener('lostpointercapture', settle);
    point.addEventListener('keydown', (event) => {
      const by = arrowOf(event);
      if (!by) return;
      event.preventDefault();
      put(i, now[i]! + by[0] + by[1]);
    });
    point.addEventListener('keyup', settle);
    board.append(point);
    return point;
  });
  const { element, reset } = framed(name, words, board, () => {
    set([0, 0, 0, 0]);
    settle();
    points[0]!.focus();
  });
  element.classList.add('graded');
  const down = (value: number) => (1 - Math.max(0, Math.min(1, value))) * WIDE;
  return {
    element,
    show(to) {
      now = to;
      line.setAttribute('d', `M${Array.from({ length: 41 }, (_, i) => `${((i / 40) * WIDE).toFixed(1)} ${down(curveAt(to, i / 40)).toFixed(1)}`).join('L')}`); // prettier-ignore
      points.forEach((point, i) => {
        point.setAttribute('transform', `translate(${(i / 3) * WIDE} ${down(to[i]! + i / 3)})`);
        point.setAttribute('aria-valuenow', String(Math.round(to[i]! * 100)));
      });
      reset.toggleAttribute('hidden', to.every((one) => !one)); // prettier-ignore
    },
  };
}
