/**
 * Where a video stands still: stretches in which nothing at all that is seen moves or becomes something else, though what is
 * said over it may go on. It is what people swipe away from, and whoever made the video knows it too well to see it.
 */
import { canLeave, isThroughout, wayOf } from './appearing';
import { cardOf, saidBy } from './cards';
import { marking } from './marks';
import { packOf } from './pack';
import { endOf, overlapAt, RATE, type Item, type Project } from './project';
import { seenIn } from './recordings';
import { placeIn } from './shapes';
import { valueAt, type Varying } from './varying';
import { stirring } from './zoom';

export interface Still {
  readonly from: number;
  readonly to: number;
  /** Whether there are words of a card in it, which are to be read. */
  readonly card: boolean;
}
/** How long a card, and a picture, can stand still, in frames, before it is long. Both are guesses. */
const [CARD, PICTURE] = [5 * RATE, 8 * RATE];
/** How long a word takes to be read, in frames, with time to read all of them again half way through. */
const WORD = 0.5 * RATE;

/** Whether it is worth the same at every frame from one up to another. */
const steady = (varying: Varying, from: number, to: number): boolean =>
  typeof varying === 'number' ||
  [...varying.map(({ at }) => at).filter((at) => at > from && at < to), to - 1].every(
    (at) => valueAt(varying, at) === valueAt(varying, from),
  );

/** All that is worth one thing or goes from point to point in how an item is seen, but for its effects. */
function varyingsOf(item: Item, project: Project): readonly Varying[] {
  const { x, y, size, turn } = placeIn(item, project.frame).place;
  const { zooms, marks } = seenIn(project, item);
  return [x, y, size, turn, item.opacity, stirring(zooms), marking(marks)];
}
/** Whether a card covers all there is behind it. Of a picture that is not known, as it can be clear in places. */
function covers({ what, place, opacity, shapes, effects }: Item, project: Project): boolean {
  if (what.kind !== 'title' || shapes || effects.length || opacity !== 1) return false;
  const { x, y, size, turn } = place;
  return x === 0.5 && y === 0.5 && size === 1 && turn === 0 && !!cardOf(what, project.pack).ground;
}
const wordsOn = (item: Item, project: Project): number =>
  item.what.kind === 'title' ? cardOf(item.what, project.pack).lines.reduce((sum, line) => sum + (saidBy(line, item.what as Extract<Item['what'], { kind: 'title' }>, packOf(project)).match(/\S+/g)?.length ?? 0), 0) : 0; // prettier-ignore

/** Every stretch that stands still, however short, in order. One with an effect on it is taken to move, as many do. */
export function stillsIn(project: Project): readonly (Still & { readonly items: readonly Item[] })[] {
  const layers = project.layers.filter(({ kind }) => kind === 'picture').map(({ items }) => items.flatMap((item, i) => {
    const { what } = item;
    // An empty place is not seen, and nothing is long in becoming it or comes out of it.
    if (what.kind === 'empty') return [];
    const comes = item.at + overlapAt(items, i);
    // The words of a card come once it is wholly there, or are there at once where the way is not known.
    const appears = what.kind === 'title' && wayOf(what.appears?.id ?? '') ? what.appears : undefined;
    const rests = appears ? comes + appears.lasts - (appears.gone ?? 0) : items[i - 1]?.what.kind === 'empty' ? item.at : comes;
    // They are on their way again from so long before its end, where they leave.
    const leaves = what.kind === 'title' && canLeave(what.leaves?.id ?? '') ? what.leaves : undefined;
    const leaving = leaves ? endOf(item) - overlapAt(items, i + 1) - leaves.lasts + (leaves.gone ?? 0) : endOf(item);
    const moves = 'speed' in what || item.effects.length > 0 || (!!appears && isThroughout(appears.id));
    return [{ item, rests, leaving, moves, ends: endOf(item), varies: varyingsOf(item, project) }];
  })); // prettier-ignore
  const cuts = layers.flat().flatMap(({ item, rests, leaving, ends, varies }) => [
    ...[item.at, rests, leaving, ends],
    ...varies.flatMap((one) => typeof one === 'number' ? [] : one.map(({ at }) => item.at + at)).filter((at) => at > item.at && at < ends),
  ]); // prettier-ignore
  const all: (Still & { items: readonly Item[] })[] = [];
  const times = [...new Set(cuts)].sort((a, b) => a - b);
  times.forEach((from, i) => {
    const to = times[i + 1];
    if (to === undefined) return;
    const seen: Item[] = [];
    // From the front, down to what lets nothing through.
    for (const items of layers.toReversed()) {
      const there = items.filter(({ item, ends }) => item.at < to && ends > from);
      if (!there[0]) continue;
      const { item, rests, leaving, moves, varies } = there[0];
      if (there.length > 1 || moves || from < rests || from >= leaving) return;
      if (!varies.every((one) => steady(one, from - item.at, to - item.at))) return;
      seen.push(item);
      if (covers(item, project)) break;
    }
    if (!seen.length) return;
    const last = all.at(-1);
    const goesOn = last?.to === from && last.items.length === seen.length && last.items.every((one, k) => one === seen[k]) && seen.every((item) => varyingsOf(item, project).every((one) => steady(one, last.from - item.at, to - item.at))); // prettier-ignore
    if (goesOn) all[all.length - 1] = { ...last, to };
    else all.push({ from, to, items: seen, card: seen.some(({ what }) => what.kind === 'title') });
  });
  return all;
}
/** Those that are long for what is on them. */
export const longStills = (project: Project): readonly Still[] =>
  stillsIn(project)
    .filter(({ from, to, card, items }) => {
      const words = items.reduce((sum, item) => sum + wordsOn(item, project), 0);
      return to - from > (card ? Math.max(CARD, words * WORD) : PICTURE);
    })
    .map(({ from, to, card }) => ({ from, to, card }));
