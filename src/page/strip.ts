/** What is drawn on an item in the timeline: small pictures of it side by side, or how loud it is, for the part in sight. */
import { fadeAt } from '../core/fades';
import { PARTS, RATE, type Item } from '../core/project';
import type { Thumbs } from './thumbs';

export interface Drawn {
  readonly thumbs: Thumbs;
  /** How loud a file is at each of its frames, from 0 to 1, as far as is known. */
  readonly loud: (media: string) => Float32Array | undefined;
}

/** From `left` to `right` are the pixels of the item in sight. */
export function drawStrip(
  canvas: HTMLCanvasElement,
  item: Item,
  scale: number,
  left: number,
  right: number,
  { thumbs, loud }: Drawn,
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
  /** How far into its file it is at so many pixels into the item, in frames. */
  const into = (x: number) => ('speed' in what ? (what.from + (x / scale) * what.speed) / PARTS : 0);
  if (what.kind === 'sound') {
    const all = loud(what.media);
    if (!all) return;
    context.fillStyle = getComputedStyle(canvas).color;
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
  const first = thumbs.at(what.media, into(0) / RATE);
  if (!first) return;
  const each = Math.max(8, Math.round((first.width * high) / first.height));
  for (let i = Math.floor(left / each); i * each < right; i++) {
    const picture = thumbs.at(what.media, into((i + 0.5) * each) / RATE);
    if (picture) context.drawImage(picture, i * each - left, 0, each, high);
  }
}
