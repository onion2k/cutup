/**
 * Where the music of a project changes, by the frames of its video: what cuts are caught by before anything else of it. They are
 * kept as `onbeat.ts` has the beats, by their places in the file. All that were found are, those that hardly stand out among them,
 * as how many are wanted is for whoever cuts to say.
 */
import { endOf, LARGEST_TURN, MOST_TURNS, PARTS, RATE, type Item, type Project, type Turns } from './project';
import type { Turn } from './turns';

/** What was found, which is in seconds, as a file has it, with a mark for each that is worth one. */
export function turnsFrom(found: readonly Turn[], lasts: number): Turns {
  const [at, size]: [number[], number[]] = [[], []];
  for (const one of found) {
    const place = Math.round(one.at * RATE * PARTS);
    if (place <= (at.at(-1) ?? -1) || place > lasts || at.length === MOST_TURNS) continue;
    at.push(place);
    size.push(Math.max(1, Math.min(LARGEST_TURN, Math.round(one.size * 100))));
  }
  return { at, size, marked: size.filter((one) => one >= 100).length };
}
/** The places of those that are marked, in order. */
export function markedOf({ at, size, marked }: Turns): readonly number[] {
  const all = at.map((place, i) => ({ place, size: size[i]! })).sort((a, b) => b.size - a.size || a.place - b.place);
  return all.slice(0, marked).map(({ place }) => place).sort((a, b) => a - b); // prettier-ignore
}

const mark = (project: Project, id: string, to: (turns: Turns) => number): Project => {
  const its = project.media.find((one) => one.id === id)?.turns;
  const marked = its && Math.max(0, Math.min(its.at.length, to(its)));
  if (!its || marked === its.marked) return project;
  return { ...project, media: project.media.map((one) => (one.id === id ? { ...one, turns: { ...its, marked: marked! } } : one)) }; // prettier-ignore
};
/** Marks half as many again, or a third fewer, always those that stand out most. */
export const more = (project: Project, id: string): Project =>
  mark(project, id, ({ marked }) => Math.max(marked + 1, Math.round(marked * 1.5)));
export const fewer = (project: Project, id: string): Project =>
  mark(project, id, ({ marked }) => Math.min(marked - 1, Math.round(marked / 1.5)));

/** The frames of the video at which one is heard that is marked, in an item. */
export function turnsOn({ media }: Pick<Project, 'media'>, item: Item): readonly number[] {
  const { what } = item;
  const its = what.kind === 'sound' ? media.find(({ id }) => id === what.media)?.turns : undefined;
  if (!its || what.kind !== 'sound') return [];
  return markedOf(its).flatMap((place) => {
    const at = item.at + Math.round((place - what.from) / what.speed);
    return place < what.from || at > endOf(item) ? [] : [at];
  });
}
