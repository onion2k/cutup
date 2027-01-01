/**
 * The one moment that a project is known by among others: its first that shows more than a card, as many videos begin with
 * the same card. It is said as a project of only what is in sight then, so that no more than that has to be made ready.
 */
import { layersAt, type Seen, type Shown } from './at';
import { cardOf } from './cards';
import { baked } from './grading';
import { atRest } from './edits';
import { endOf, lengthOf, overlapAt, type Project } from './project';

export interface Face {
  readonly project: Project;
  readonly frame: number;
}

const shownIn = (seen: readonly Seen[]): Shown[] =>
  seen.flatMap((one) => ('one' in one ? [one.one] : [one.from, one.to]));
const isShot = ({ what, opacity }: Shown) => what.kind !== 'title' && opacity > 0;
/** Whether it is a card that leaves nothing of what is under it to be seen. */
const covers = ({ what }: Shown, pack: Project['pack']) => what.kind === 'title' && !!cardOf(what, pack).ground;

/** Nothing for a project with nothing to see in it. */
export function faceOf(project: Project): Face | undefined {
  const length = lengthOf(project);
  // Only where something has come whole, which out of an empty place is at once, or gone, can there be anything to see that was not there before.
  const frames = project.layers.flatMap(({ kind, items }) =>
    kind === 'picture'
      ? items.flatMap((item, i) => [
          item.at + (items[i - 1]?.what.kind === 'empty' ? 0 : overlapAt(items, i)),
          endOf(item),
        ])
      : [],
  );
  const inOrder = [...new Set(frames)].filter((frame) => frame < length).sort((a, b) => a - b);
  let clear, under, card: number | undefined;
  for (const frame of inOrder) {
    const shown = shownIn(layersAt(project, frame));
    if (!shown.length) continue;
    card ??= frame;
    if (!shown.some(isShot)) continue;
    under ??= frame;
    if (shown.some((one) => covers(one, project.pack))) continue;
    clear = frame;
    break;
  }
  const frame = clear ?? under ?? card;
  if (frame === undefined) return undefined;
  const ids = new Set(shownIn(layersAt(project, frame)).map(({ item }) => item));
  // Its words are all there, or a card would be known by none of them.
  // How its clips are evened out is known only of all of them together.
  const whole = baked(project);
  const layers = whole.layers.map((layer) => ({
    ...layer,
    items: layer.items.flatMap((item) => (ids.has(item.id) ? [atRest(item)] : [])),
  }));
  return { project: { ...whole, layers }, frame };
}

/** All that the picture of it depends on, as text, by which one that would be just the same is not made again. */
export function lookOf({ project, frame }: Face): string {
  const seen = layersAt(project, frame);
  return JSON.stringify([
    project.frame,
    seen,
    shownIn(seen).some(({ what }) => what.kind === 'title') ? { ...project.pack, from: 0 } : 0,
  ]);
}
