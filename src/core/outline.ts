/**
 * What the videos of a series are to be made of, in order: a hook, the title, chapters, a close and the credits, with what goes
 * in each and about how long it is. It belongs to a pack, so that it is the same for every video made with that, and nothing that
 * is done to a video changes it. One with no pack, or whose pack says nothing of it, goes by `STANDARD`.
 */
import { packOf, USUAL_PACK, type Planned, type PlannedKind } from './pack';
import { cutShort, LONGEST_NAME, type Project } from './project';

/** The order they come in, which is that of every video, as the script has the hook first and the close last. */
export const KINDS_IN_ORDER = ['hook', 'title', 'chapter', 'close', 'credits'] as const;
/** More chapters than anybody would sit through, and the longest that one part can be, in seconds. */
export const MOST_CHAPTERS = 12;
export const LONGEST_PART = 120;
/** How much can be said of what goes in one. */
export const LONGEST_HINT = 200;

/** How long each is where nobody has said, in seconds. They are a judgement, and nothing that was measured. */
const USUAL: Readonly<Record<PlannedKind, number>> = { hook: 8, title: 2, chapter: 20, close: 8, credits: 3 };
const plain = (kind: PlannedKind): Planned => ({ kind, seconds: USUAL[kind] });
export const STANDARD: readonly Planned[] = ['hook', 'title', 'chapter', 'chapter', 'chapter', 'close', 'credits'].map((kind) => plain(kind as PlannedKind)); // prettier-ignore

/** What a project goes by. */
export const outlineOf = (project: Project): readonly Planned[] => packOf(project).plan ?? STANDARD;
/** How long all of it is, in seconds. */
export const lengthOfPlan = (plan: readonly Planned[]): number => plan.reduce((sum, { seconds }) => sum + seconds, 0);

const isKind = (value: unknown): value is PlannedKind => KINDS_IN_ORDER.some((one) => one === value);
/** A text in one line with nothing round it, no longer than that. */
const lineOf = (value: unknown, most: number) =>
  typeof value === 'string' ? cutShort(value.replace(/\s+/g, ' ').trimStart(), most) : '';
/** One with only what it says, each within its limits. */
function partOf({ kind, name, says, seconds }: { readonly [key in keyof Planned]?: unknown }): Planned | undefined {
  if (!isKind(kind)) return undefined;
  const [called, hint] = [lineOf(name, LONGEST_NAME), lineOf(says, LONGEST_HINT)];
  const long = typeof seconds === 'number' && Number.isFinite(seconds) ? Math.max(1, Math.min(LONGEST_PART, Math.round(seconds))) : USUAL[kind]; // prettier-ignore
  return { kind, ...(called ? { name: called } : {}), ...(hint ? { says: hint } : {}), seconds: long };
}
/** A plan from what anyone could have written: in its order, with one of each but the chapters. Nothing where there is no list. */
export function planFrom(value: unknown): readonly Planned[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const all = value.slice(0, 100).flatMap((one) => (one && typeof one === 'object' ? (partOf(one as Planned) ?? []) : [])); // prettier-ignore
  return KINDS_IN_ORDER.flatMap((kind) => all.filter((one) => one.kind === kind).slice(0, kind === 'chapter' ? MOST_CHAPTERS : 1)); // prettier-ignore
}

/** One more: a chapter after all others, or what it was to do without. */
export function addPlanned(plan: readonly Planned[], kind: PlannedKind): readonly Planned[] {
  const many = plan.filter((one) => one.kind === kind).length;
  if (many >= (kind === 'chapter' ? MOST_CHAPTERS : 1)) return plan;
  return planFrom([...plan, plain(kind)])!;
}
export const dropPlanned = (plan: readonly Planned[], i: number): readonly Planned[] =>
  plan[i] ? plan.toSpliced(i, 1) : plan;
/** What one is called, what goes in it, or how long it is. */
export function changePlanned(
  plan: readonly Planned[],
  i: number,
  change: Partial<Omit<Planned, 'kind'>>,
): readonly Planned[] {
  // prettier-ignore
  const was = plan[i];
  const next = was && partOf({ ...was, ...change });
  return !next || JSON.stringify(next) === JSON.stringify(was) ? plan : plan.with(i, next);
}
/** A chapter one place nearer the front or the back of them. All else has its one place. */
export function shiftPlanned(plan: readonly Planned[], i: number, by: -1 | 1): readonly Planned[] {
  const [one, other] = [plan[i], plan[i + by]];
  return one?.kind === 'chapter' && other?.kind === 'chapter' ? plan.with(i, other).with(i + by, one) : plan;
}

/** Has a project go by another plan, or by the standard one where none is given. */
export function setPlan(project: Project, plan: readonly Planned[] | undefined): Project {
  const { plan: was, ...pack } = project.pack ?? USUAL_PACK;
  const next = planFrom(plan);
  if (JSON.stringify(next) === JSON.stringify(was)) return project;
  return { ...project, pack: { ...pack, ...(next ? { plan: next } : {}) } };
}
