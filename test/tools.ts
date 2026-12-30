/** What the editing tools do, at random, for the fuzzer, with what ought to be true of each alone. */
import { copied, duplicated, lookLike, moveAll, pasted } from '../src/core/blocks';
import type { Item, Project } from '../src/core/project';
import { between, oneOf, type Random } from './random';

export interface Done {
  readonly name: string;
  readonly next: Project;
  /** What ought to be true of this edit alone, or what is wrong. */
  readonly check?: () => string | undefined;
}
const all = ({ layers }: Project) => layers.flatMap(({ items }) => items);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** All of an item but where it is, which it is, and how it comes of the one before. */
const self = (item: Item) => ({ ...item, id: 0, at: 0, transition: 0 });

/** Whether all these are as they were to each other, and all others as they were, and none of those sooner. */
function together(before: Project, after: Project, mine: readonly Item[], now: readonly Item[]): string | undefined {
  if (now.length !== mine.length || !now.every((one, i) => same(self(one), self(mine[i]!)))) return 'they are not the same shots'; // prettier-ignore
  if (now.some((one, i) => one.at - mine[i]!.at !== now[0]!.at - mine[0]!.at)) return 'they are not as they were to each other'; // prettier-ignore
  for (const one of all(before)) {
    if (mine.some(({ id }) => id === one.id && now.some((its) => its.id === id))) continue;
    const its = all(after).find(({ id }) => id === one.id);
    if (!its || its.at < one.at || !same(self(its), self(one))) return `${one.id} was changed`;
  }
  return undefined;
}

/** The names of all of them, which are to have been done often. */
export const TOOLS = ['moveAll', 'paste', 'duplicate', 'look'];

export function useTool(project: Project, items: readonly Item[], random: Random): Done {
  const some = items.filter(() => random() < 0.4);
  const mine = some.length ? some : [oneOf(random, items)];
  const ids = mine.map(({ id }) => id);
  const by = (next: Project) => ids.map((id) => all(next).find((one) => one.id === id)!);
  const fresh = (next: Project) => all(next).filter(({ id }) => !items.some((one) => one.id === id));
  const layer = random() < 0.2 ? oneOf(random, project.layers).id : undefined;
  switch (oneOf(random, TOOLS)) {
    case 'moveAll': {
      const far = between(random, -200, 200);
      const next = moveAll(project, ids, far, layer);
      return { name: `moveAll ${ids.join()} by ${far} to ${layer}`, next, check: () => together(project, next, mine, by(next)) }; // prettier-ignore
    }
    case 'paste': {
      const at = between(random, 0, 1500);
      const next = pasted(project, copied(project, ids), at, layer);
      return { name: `paste ${ids.join()} at ${at} on ${layer}`, next, check: () => together(project, next, mine, fresh(next)) }; // prettier-ignore
    }
    case 'duplicate': {
      const next = duplicated(project, ids);
      return { name: `duplicate ${ids.join()}`, next, check: () => together(project, next, mine, fresh(next)) };
    }
    default: {
      const next = lookLike(project, ids, oneOf(random, items));
      const kept = ({ id, at, lasts, what, transition }: Item) => ({ id, at, lasts, what, transition });
      const check = () => (same(items.map(kept), all(next).map(kept)) ? undefined : 'more than the look was changed');
      return { name: `look of ${ids.join()}`, next, check };
    }
  }
}
