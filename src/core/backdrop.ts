/**
 * What is behind a voice where nothing was filmed for it, which would be heard over black. It is worked out from the layers
 * and is nowhere in the project, so that it goes by itself as soon as there is a clip, and nobody has it to take away.
 */
import { BACKDROP, BEHIND, cardOf } from './cards';
import { coverAll, REVEAL } from './panes';
import { endOf, lengthOf, RATE, USUAL_PLACE, type Item, type Pane, type Project } from './project';
import { isVoice } from './voice';
import type { Shown } from './at';

export interface Stretch {
  readonly from: number;
  readonly to: number;
  /** That there is something to see all through it, in parts of the frame that leave some of it bare. */
  readonly part?: true;
}
/** One that is there for less than this, in frames, would be a flash between two clips, and worse than none. */
const LEAST = RATE / 2;

/** Every place on the picture layers that waits for a file, in the order they come. */
export const placesIn = ({ layers }: Project): readonly Item[] =>
  layers.flatMap(({ items }) => items.filter(({ what }) => what.kind === 'empty')).sort((a, b) => a.at - b.at);
/** Whether one of them is in a stretch. */
export const isWaiting = (places: readonly Item[], { from, to }: Stretch): boolean =>
  places.some((one) => one.at < to && endOf(one) > from);

/** Stretches in which not all of the frame has a picture on any layer. What only lies over one, as a name strip does, is none. */
export function emptyIn(project: Project): readonly Stretch[] {
  const fills = ({ what }: Item) =>
    what.kind === 'title' ? !!cardOf(what, project.pack).ground : what.kind !== 'empty';
  /** `bare` is of one with a frame round it, beside which there is always something of what is behind. */
  const all: (Stretch & { readonly pane?: Pane | undefined; readonly bare?: boolean })[] = [];
  const ends = lengthOf(project);
  const cuts = new Set([0, ends]);
  for (const { kind, items } of project.layers) {
    if (kind !== 'picture') continue;
    items.forEach((one, i) => {
      if (!fills(one)) return;
      const pane = one.panes?.[project.frame];
      // Where one becomes another that is in a part of the frame alone, what is behind is seen as it goes.
      const beside = (other: Item | undefined) => !pane && other && fills(other) && other.panes;
      const from = beside(items[i - 1]) ? Math.max(one.at, endOf(items[i - 1]!)) : one.at;
      const to = beside(items[i + 1]) ? Math.min(endOf(one), items[i + 1]!.at) : endOf(one);
      if (to <= from) return;
      all.push({ from, to, pane, bare: !!one.mount });
      cuts.add(from).add(to);
    });
  }
  const empty: Stretch[] = [];
  const sorted = [...cuts].sort((a, b) => a - b);
  all.sort((a, b) => a.from - b.from);
  let begun = 0;
  let there: typeof all = [];
  sorted.slice(0, -1).forEach((from, i) => {
    while (begun < all.length && all[begun]!.from <= from) there.push(all[begun++]!);
    there = there.filter((one) => one.to > from);
    if (there.some(({ pane }) => !pane)) return;
    const part = there.length > 0;
    if (part && coverAll(there.flatMap(({ pane, bare }) => (bare ? [] : [pane!])))) return;
    const [last, to] = [empty.at(-1), sorted[i + 1]!];
    if (last?.to === from && !!last.part === part) empty[empty.length - 1] = { ...last, to };
    else empty.push({ from, to, ...(part ? { part } : {}) });
  });
  return empty;
}

const known = new WeakMap<Project, readonly Stretch[]>();
/** Those of them that have a background: all of each in which a voice is heard, so that it does not come and go in one, that has an empty place in it, or that has something in a part of the frame. */
export function backdropsIn(project: Project): readonly Stretch[] {
  const had = known.get(project);
  if (had) return had;
  const voices = project.layers.flatMap(({ items }) =>
    items.filter((one) => one.volume !== 0 && isVoice(project, one)),
  );
  const places = placesIn(project);
  const its =
    voices.length || places.length || project.layers.some(({ items }) => items.some(({ panes }) => panes))
      ? emptyIn(project).filter(
          (one) => one.part || isWaiting(places, one) || (one.to - one.from >= LEAST && isWaiting(voices, one)),
        )
      : [];
  known.set(project, its);
  return its;
}

const ALL: Pane = { x: 0, y: 0, wide: 1, high: 1 };
/** Where the second of two is that an edge goes over, as that is half way through. */
const HALF: Pane = { x: 0.5, y: 0, wide: 0.5, high: 1 };
/** The places that are empty and can be seen to be at a frame, from the back to the front, and in which part of the frame each is. */
export function waitingIn(project: Project, frame: number): readonly { readonly item: Item; readonly pane: Pane }[] {
  const all = project.layers.flatMap(({ items }) => items.filter((one) => one.what.kind === 'empty' && one.at <= frame && frame < endOf(one))); // prettier-ignore
  const parts = all.flatMap((item) => {
    const pane = item.panes?.[project.frame] ?? (item.effects.some(({ id }) => id === REVEAL) ? HALF : undefined);
    return pane ? [{ item, pane }] : [];
  });
  // One that would take all of the frame is only said where nothing but the background is seen.
  const last = all.findLast((item) => !parts.some((one) => one.item === item));
  const bare = last && backdropsIn(project).some(({ from, to, part }) => !part && from <= frame && frame < to);
  return [...(bare ? [{ item: last, pane: ALL }] : []), ...parts];
}
/** The background as it is seen at a frame, or at the first in the `soon` after it that has one. */
export function backdropShown(project: Project, frame: number, soon = 0): Shown | undefined {
  const its = backdropsIn(project).find(({ from, to }) => from <= frame + soon && frame < to);
  if (!its) return undefined;
  const which = its.part ? BEHIND : BACKDROP;
  return {
    // The same all through a video, so that it is drawn once.
    item: which,
    what: { kind: 'title', text: '', style: which },
    seconds: 0,
    clock: frame / RATE,
    place: USUAL_PLACE as Shown['place'],
    opacity: 1,
    effects: [],
  };
}
