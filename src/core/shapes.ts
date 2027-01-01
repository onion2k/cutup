/**
 * Where an item is in a frame of each shape. It lies the same way in all of them until it is said to lie otherwise in one,
 * as what is in the middle of a wide picture may be cut off in a tall one. From then on it stays put there, whatever is done
 * with it in the others.
 */
import { change, findItem, limited, put, type Change } from './edits';
import { isFit, type Fit, type FrameId, type Item, type Own, type Place, type Project, type What } from './project';

/** Where it is in this shape, and how it lies there. Whatever shows an item goes by this. */
export const placeIn = (item: Item, frame: FrameId): Own => item.shapes?.[frame] ?? item;

/**
 * How much of a video can be cut off where it is to fill the frame. Words are kept a twentieth away from each edge by whoever
 * makes them for a screen, so that much at either side has none.
 */
const MOST_CUT = 0.1;
interface Sides {
  readonly width: number;
  readonly height: number;
}
/** How a picture of this size lies in a frame: whole, covering it, or whole with its edges going on round it. */
export function liesIn(
  kind: What['kind'],
  fit: Fit | undefined,
  size: Sides,
  frame: Sides,
): 'whole' | 'cover' | 'around' {
  if (!fit) return 'whole';
  const [across, down] = [frame.width / size.width, frame.height / size.height];
  // Worked out as what is seen of it, and a little over, or one at the very limit would go by how a sum is rounded.
  const seen = Math.min(across, down) / Math.max(across, down);
  return fit === 'cover' || kind !== 'video' || seen >= 1 - MOST_CUT - 1e-9 ? 'cover' : 'around';
}
/** What was chosen of how it lies, by the names it is chosen by. An image that is to fill the frame covers it. */
export const fitOf = (what: What, fit: Fit | undefined): Fit | 'whole' =>
  fit === 'fill' && ('of' in what ? what.of : what.kind) !== 'video' ? 'cover' : (fit ?? 'whole');

/** Whether it lies in this shape by itself. */
export const isAlone = ({ shapes }: Item, frame: FrameId): boolean => shapes?.[frame] !== undefined;

const written = (project: Project, item: Item): Project => {
  const { layer, items } = findItem(project, item.id)!;
  return put(project, { [layer.id]: items.map((one) => (one.id === item.id ? item : one)) });
};

/**
 * Changes an item as `change` does, as it is seen in the shape the project has now. Where it is goes for that shape alone
 * with `alone`, and also where the item is by itself there already, as it could not be seen to move otherwise.
 */
export function placed(project: Project, id: string, changes: Change, alone: boolean): Project {
  const found = findItem(project, id);
  if (!found) return project;
  const { item, layer } = found;
  const { frame } = project;
  if (layer.kind !== 'picture' || !(alone || isAlone(item, frame))) return change(project, id, changes);
  const was = placeIn(item, frame);
  const place: { -readonly [key in keyof Place]: Place[key] } = { ...was.place };
  const { fit = was.fit, x, y, size, turn, ...rest } = changes;
  for (const [key, asked] of Object.entries({ x, y, size, turn }) as [keyof Place, Place['x'] | undefined][]) {
    if (asked === undefined) continue;
    const to = limited(asked, key);
    if (to === undefined) return project;
    place[key] = to;
  }
  const own: Own = { place, ...(isFit(fit) ? { fit } : {}) };
  // One that is put where it is already goes on lying as in the others.
  const same = own.fit === was.fit && JSON.stringify(place) === JSON.stringify(was.place);
  const next = same ? project : written(project, { ...item, shapes: { ...item.shapes, [frame]: own } });
  if (!Object.keys(rest).length) return next;
  // What is no number changes nothing at all, and not only half of what was asked.
  const all = change(next, id, rest);
  return all === next ? project : all;
}

/** Has an item lie in this shape as it does in the others. */
export function asOthers(project: Project, id: string, frame: FrameId): Project {
  const found = findItem(project, id);
  if (!found || !isAlone(found.item, frame)) return project;
  const { shapes, ...item } = found.item;
  const left = Object.entries(shapes!).filter(([shape]) => shape !== frame);
  return written(project, { ...item, ...(left.length ? { shapes: Object.fromEntries(left) } : {}) });
}
