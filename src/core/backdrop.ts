/**
 * What is behind a voice where nothing was filmed for it, which would be heard over black. It is worked out from the layers
 * and is nowhere in the project, so that it goes by itself as soon as there is a clip, and nobody has it to take away.
 */
import { BACKDROP, cardOf } from './cards';
import { endOf, lengthOf, RATE, USUAL_PLACE, type Item, type Project } from './project';
import { isVoice } from './voice';
import type { Shown } from './at';

export interface Stretch {
  readonly from: number;
  readonly to: number;
}
/** One that is there for less than this, in frames, would be a flash between two clips, and worse than none. */
const LEAST = RATE / 2;

/** Every place on the picture layers that waits for a file, in the order they come. */
export const placesIn = ({ layers }: Project): readonly Item[] =>
  layers.flatMap(({ items }) => items.filter(({ what }) => what.kind === 'empty')).sort((a, b) => a.at - b.at);
/** Whether one of them is in a stretch. */
export const isWaiting = (places: readonly Item[], { from, to }: Stretch): boolean =>
  places.some((one) => one.at < to && endOf(one) > from);

/** Stretches in which nothing on any layer has a picture of its own. What only lies over one, as a name strip does, is none. */
export function emptyIn(project: Project): readonly Stretch[] {
  const fills = ({ what }: Item) =>
    what.kind === 'title' ? !!cardOf(what, project.pack).ground : what.kind !== 'empty';
  const all = project.layers.flatMap(({ kind, items }) => (kind === 'picture' ? items.filter(fills) : []));
  const empty: Stretch[] = [];
  let seen = 0;
  for (const { at, ends } of [
    ...all.map((one) => ({ at: one.at, ends: endOf(one) })).sort((a, b) => a.at - b.at),
    { at: lengthOf(project), ends: 0 },
  ]) {
    if (at > seen) empty.push({ from: seen, to: at });
    seen = Math.max(seen, ends);
  }
  return empty;
}

const known = new WeakMap<Project, readonly Stretch[]>();
/** Those of them that have a background: all of each in which a voice is heard, so that it does not come and go in one, or that has an empty place in it. */
export function backdropsIn(project: Project): readonly Stretch[] {
  const had = known.get(project);
  if (had) return had;
  const voices = project.layers.flatMap(({ items }) =>
    items.filter((one) => one.volume !== 0 && isVoice(project, one)),
  );
  const places = placesIn(project);
  const its =
    voices.length || places.length
      ? emptyIn(project).filter(
          (one) => isWaiting(places, one) || (one.to - one.from >= LEAST && isWaiting(voices, one)),
        )
      : [];
  known.set(project, its);
  return its;
}

/** The place that is empty where nothing but the background is seen at a frame. */
export const waitingAt = (project: Project, frame: number): Item | undefined =>
  backdropsIn(project).some(({ from, to }) => from <= frame && frame < to)
    ? placesIn(project).findLast((one) => one.at <= frame && frame < endOf(one))
    : undefined;
/** The background as it is seen at a frame, or at the first in the `soon` after it that has one. */
export function backdropShown(project: Project, frame: number, soon = 0): Shown | undefined {
  if (!backdropsIn(project).some(({ from, to }) => from <= frame + soon && frame < to)) return undefined;
  return {
    // The same all through a video, so that it is drawn once.
    item: BACKDROP,
    what: { kind: 'title', text: '', style: BACKDROP },
    seconds: 0,
    clock: frame / RATE,
    place: USUAL_PLACE as Shown['place'],
    opacity: 1,
    effects: [],
  };
}
