/** Which parts of which files have to be decoded for what is heard, so that an hour of sound is not, for a minute of it. */
import type { Heard } from '../core/at';
import { RATE } from '../core/project';

export interface Span {
  readonly media: string;
  /** In seconds of the file. */
  readonly from: number;
  readonly to: number;
}
/** How much more is decoded at each end, for a trim to move by before it is to be done again, and a faster one to reach. */
const SPARE = 1;
/** Two parts nearer than this are had as one. */
const NEAR = 5;

/** The parts, and all that is heard, each of which now names the part it is from by its place in that list. */
export function spansOf(heard: readonly Heard[]): { readonly spans: Span[]; readonly heard: Heard[] } {
  const spans: Span[] = [];
  const by = new Map<Heard, number>();
  const all = [...heard].sort((a, b) => a.media.localeCompare(b.media) || a.from - b.from);
  for (const one of all) {
    const [from, to] = [Math.max(0, one.from - SPARE), one.from + (one.lasts / RATE) * one.speed + SPARE];
    const last = spans.at(-1);
    if (last?.media === one.media && from - last.to < NEAR)
      spans[spans.length - 1] = { ...last, to: Math.max(last.to, to) };
    else spans.push({ media: one.media, from, to });
    by.set(one, spans.length - 1);
  }
  return { spans, heard: heard.map((one) => ({ ...one, media: String(by.get(one)) })) };
}
