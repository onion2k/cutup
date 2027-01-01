/**
 * A picture with what its parts are called, as they are typed on its card: a line for each, such as `30, 20: The handle`, which is
 * how far across the picture it points and how far down, in hundredths. Beside a wide picture the names have a line to what they
 * point at, and under a narrow one they are numbers.
 */
import type { Box } from './cards';
import { COMES, eased, headed, inTurn, isWide, linesOf, rowsIn, type Draws, type Shape, type Size } from './figuring'; // prettier-ignore

const WRITTEN = /^(-?\d+(?:\.\d+)?)\s*%?\s*,\s*(-?\d+(?:\.\d+)?)\s*%?\s*:\s*(.*)$/;
export interface Pointed {
  readonly says: string;
  /** In hundredths of the picture, from the left and from the top. */
  readonly across: number;
  readonly down: number;
  /** Whether that was said, and not only guessed until it is. */
  readonly placed: boolean;
}
/** What a picture is of, and its names with where each points. One that says nothing of that goes somewhere of its own. */
export function readLabels(text: string): { readonly heading: string; readonly labels: readonly Pointed[] } {
  const all = linesOf(text);
  const isHeading = all.length > 1 && !WRITTEN.test(all[0]!);
  const rows = isHeading ? all.slice(1) : all;
  const within = (value: string) => Math.max(0, Math.min(100, Number(value)));
  const labels = rows.map((line, i): Pointed => {
    const [, across, down, says = ''] = WRITTEN.exec(line) ?? [];
    if (across !== undefined) return { says: says.trim(), across: within(across), down: within(down!), placed: true };
    return { says: line, across: i % 2 ? 65 : 35, down: Math.round((100 * (i + 1)) / (rows.length + 1)), placed: false }; // prettier-ignore
  });
  return { heading: isHeading ? all[0]! : '', labels };
}
/** The same text with one of its names pointing somewhere else. */
export function pointedTo(text: string, nth: number, across: number, down: number): string {
  const { heading } = readLabels(text);
  let at = heading ? -2 : -1;
  return text.split('\n').map((line) => {
    if (!line.trim() || ++at !== nth) return line;
    const [, , , says = line.trim()] = WRITTEN.exec(line.trim()) ?? [];
    const whole = (value: number) => Math.round(Math.max(0, Math.min(100, value)));
    return `${whole(across)}, ${whole(down)}: ${says}`;
  }).join('\n'); // prettier-ignore
}

/** All of a picture in a box, in the middle of that. */
function fitted({ width, height }: Size, [x, y, w, h]: Box): Box {
  const scale = Math.min(w / Math.max(1, width), h / Math.max(1, height));
  const [wide, high] = [width * scale, height * scale];
  return [x + (w - wide) / 2, y + (h - high) / 2, wide, high];
}
/** What stands where no picture was chosen yet. */
const NONE: Size = { width: 4, height: 3 };

export const labels: Draws = (text, all, into, lasts, picture) => {
  const { heading, labels } = readLabels(text);
  const { shapes, room } = heading ? headed(`${heading}\n.`, all) : { shapes: [] as Shape[], room: all };
  const [x, y, w, h] = room;
  const beside = isWide(room);
  /** How large a dot is, which at the very edge of the picture lies half beside it. */
  const far = beside ? 14 : Math.min(30, 0.14 * h);
  const edge = far + 5;
  const held: Box = beside ? [x + 0.25 * w, y + edge, 0.5 * w, h - 2 * edge] : [x + edge, y + edge, w - 2 * edge, (labels.length ? 0.6 * h : h) - 2 * edge]; // prettier-ignore
  const box = fitted(picture ?? NONE, held);
  const [left, top, wide, high] = box;
  if (picture) shapes.push({ picture: box });
  else
    shapes.push(
      { box, round: 24, colour: 'ink', on: 0.1 },
      { words: 'Your picture', at: [left + 0.1 * wide, top + 0.4 * high, 0.8 * wide, 0.2 * high], font: 'body', most: 60, least: 24, colour: 'ink', across: 'centre', on: 0.6 }, // prettier-ignore
    );
  const begins = inTurn(lasts, labels.length);
  const spots = labels.map(({ across, down }) => [left + (across * wide) / 100, top + (down * high) / 100] as const);
  const dot = (at: readonly [number, number], far: number, on: number): Shape[] =>
    ([[far + 5, 'paper'], [far, 'accent']] as const).map(([far, colour]) => ({ ring: [...at, (far * on) / 2], part: 1, wide: far * on, colour, on })); // prettier-ignore
  if (!beside) {
    const list: Box = [x, y + 0.6 * h + 30, w, 0.4 * h - 30];
    rowsIn(list, labels.length, 130).forEach(([lx, ly, lw, lh], i) => {
      const on = eased(into, begins(i), COMES);
      const small = Math.min(far, 0.4 * lh);
      const number = (at: readonly [number, number], far: number): Shape => ({ words: String(i + 1), at: [at[0] - 0.7 * far, at[1] - 0.7 * far, 1.4 * far, 1.4 * far], font: 'heading', most: 44, least: 20, over: 'accent', across: 'centre', like: far === small ? 'number' : 'spot', on }); // prettier-ignore
      const beneath = [lx + far, ly + lh / 2] as const;
      shapes.push(
        ...dot(spots[i]!, far, on),
        number(spots[i]!, far),
        ...dot(beneath, small, on),
        number(beneath, small),
        { words: labels[i]!.says, at: [lx + 2 * far + 30, ly, lw - 2 * far - 30, lh], font: 'body', most: 64, least: 26, colour: 'ink', like: 'says', on }, // prettier-ignore
      );
    });
    return shapes;
  }
  // As many on each side, those on the left by what is at the left, and from the top down as what they point at, so that few lines cross.
  const order = labels.map((_, i) => i).toSorted((a, b) => labels[a]!.across - labels[b]!.across);
  const half = labels.length === 1 ? (labels[0]!.across < 50 ? 1 : 0) : Math.ceil(labels.length / 2);
  const lines: Shape[] = [];
  const dots: Shape[] = [];
  for (const [side, its] of [order.slice(0, half), order.slice(half)].entries()) {
    const at = side ? left + wide : left;
    const column: Box = side ? [at + 70, y, x + w - at - 70, h] : [x, y, at - 70 - x, h];
    const sorted = its.toSorted((a, b) => labels[a]!.down - labels[b]!.down);
    rowsIn(column, sorted.length, 260).forEach(([lx, ly, lw, lh], k) => {
      const i = sorted[k]!;
      const on = eased(into, begins(i), COMES);
      const part = eased(into, begins(i) + COMES / 3, COMES);
      const from = spots[i]!;
      const to = [side ? lx - 16 : lx + lw + 16, ly + lh / 2] as const;
      const now = [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part] as const;
      // Edged, as what it goes over can be of any colour.
      if (part > 0) lines.push({ line: [from, now], wide: 12, colour: 'paper' }, { line: [from, now], wide: 5, colour: 'accent' }); // prettier-ignore
      dots.push(...dot(from, far, on));
      shapes.push({ words: labels[i]!.says, at: [lx, ly + 0.06 * lh, lw, 0.88 * lh], font: 'body', most: 64, least: 26, colour: 'ink', like: 'says', on: eased(into, begins(i) + COMES / 2, COMES), ...(side ? {} : { across: 'right' }) }); // prettier-ignore
    });
  }
  return [...shapes, ...lines, ...dots];
};
