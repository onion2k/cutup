/** What is drawn on an item in the timeline: small pictures of it side by side, or how loud it is, for the part in sight. */
import { BAR, type Beat } from '../core/onbeat';
import { fadeAt } from '../core/fades';
import { PARTS, RATE, type Item } from '../core/project';
import type { Span } from '../core/silences';
import type { Thumbs } from './thumbs';

/** How far to each side of a change its flag goes, in pixels. */
const FLAG = 6;

export interface Drawn {
  readonly thumbs: Thumbs;
  /** How loud a file is at each of its frames, from 0 to 1, as far as is known. */
  readonly loud: (media: string) => Float32Array | undefined;
  /** Where it changes, and those beats of it that are marked. */
  readonly turns: (item: Item) => readonly number[];
  readonly beats: (item: Item) => readonly Beat[];
  /** What of an item is about to be cut out of it. */
  readonly marks: (item: Item) => readonly Span[];
}

/** From `left` to `right` are the pixels of the item in sight. */
export function drawStrip(
  canvas: HTMLCanvasElement,
  item: Item,
  scale: number,
  left: number,
  right: number,
  around: Drawn,
): void {
  // prettier-ignore
  const { what } = item;
  const [width, high] = [Math.max(0, Math.ceil(right - left)), canvas.parentElement!.clientHeight];
  canvas.hidden = !width || !high || what.kind === 'title';
  if (canvas.hidden || what.kind === 'title') return;
  const dots = devicePixelRatio;
  const [w, h] = [Math.round(width * dots), Math.round(high * dots)];
  if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
  canvas.style.left = `${left}px`;
  canvas.style.width = `${width}px`;
  const context = canvas.getContext('2d')!;
  context.setTransform(dots, 0, 0, dots, 0, 0);
  context.clearRect(0, 0, width, high);
  drawWhat(context, item, scale, left, right, high, around);
  const { color } = getComputedStyle(canvas);
  const ground = getComputedStyle(canvas).getPropertyValue('--ground');
  // Beats from the top down, no farther than they have to be seen, and somewhat more where a bar begins.
  for (const { at, each } of around.beats(item)) {
    const x = (at - item.at) * scale - left;
    if (x < -1 || x > width) continue;
    [context.fillStyle, context.globalAlpha] = [color, 0.6];
    context.fillRect(x, 0, 1, each < BAR ? 5 : 10);
  }
  // Where it changes all the way, over how loud it is, with a flag at the top.
  for (const at of around.turns(item)) {
    const x = (at - item.at) * scale - left;
    if (x < -FLAG || x > width + FLAG) continue;
    [context.fillStyle, context.globalAlpha] = [ground, 1];
    context.fillRect(x - 2, 0, 5, high);
    [context.fillStyle, context.globalAlpha] = [color, 1];
    context.fillRect(x - 0.5, 0, 2, high);
    context.beginPath();
    context.moveTo(x + 0.5 - FLAG, 0);
    context.lineTo(x + 0.5 + FLAG, 0);
    context.lineTo(x + 0.5, FLAG + 2);
    context.fill();
  }
  for (const { from, to } of around.marks(item)) {
    const [x, wide] = [from * scale - left, (to - from) * scale];
    // As good as gone, with a line through it.
    [context.fillStyle, context.globalAlpha] = [ground, 0.85];
    context.fillRect(x, 0, wide, high);
    [context.fillStyle, context.globalAlpha] = [color, 1];
    context.fillRect(x, high / 2 - 1, wide, 2);
  }
}

function drawWhat(
  context: CanvasRenderingContext2D,
  item: Item,
  scale: number,
  left: number,
  right: number,
  high: number,
  { thumbs, loud }: Drawn,
): void {
  const { what } = item;
  const width = context.canvas.width / devicePixelRatio;
  /** How far into its file it is at so many pixels into the item, in frames. */
  const into = (x: number) => ('speed' in what ? Math.max(0, what.from + (x / scale) * what.speed) / PARTS : 0);
  if (what.kind === 'sound') {
    const all = loud(what.media);
    if (!all) return;
    context.fillStyle = getComputedStyle(context.canvas).color;
    context.globalAlpha = 0.6;
    for (let x = 0; x < width; x += 3) {
      const [from, to] = [Math.floor(into(left + x)), Math.ceil(into(left + x + 3))];
      let most = 0;
      for (let i = from; i < to; i++) most = Math.max(most, all[i] ?? 0);
      const tall = Math.max(1, most * fadeAt(item, (left + x) / scale) * (high - 8));
      context.fillRect(x, (high - tall) / 2, 2, tall);
    }
    return;
  }
  if (!('media' in what)) return;
  const first = thumbs.at(what.media, into(0) / RATE);
  if (!first) return;
  const each = Math.max(8, Math.round((first.width * high) / first.height));
  for (let i = Math.floor(left / each); i * each < right; i++) {
    const picture = thumbs.at(what.media, into((i + 0.5) * each) / RATE);
    if (picture) context.drawImage(picture, i * each - left, 0, each, high);
  }
}
