/**
 * How a script that was written without a thought to the plan could fill it: which shots would be the hook, which each chapter
 * and which the close. It goes by where a shot is, how long it takes to say and how long the plan has for each part, and by
 * nothing of what the words mean, so it is only ever offered. Neither the plan nor the order of the shots is changed by it.
 */
import { clean, isLetBe, letBe } from './letting';
import { outlineOf } from './outline';
import { keptInLine, KINDS, titledAfter } from './plan';
import type { Project, Shot, Spared } from './project';
import { asChapter, asPart, runs, withScript } from './script';

/** One part of the plan, with the shots that would be in it: from one up to another, counted from 0. None where the two are the same. */
export interface Place {
  readonly kind: 'hook' | 'chapter' | 'close';
  readonly name: string;
  readonly from: number;
  readonly to: number;
}
/** All of them in order, with every shot of the script in one of them. */
export type Fit = readonly Place[];

/** With fewer there is nothing to put anywhere: one to begin with, one to end with, and one between. */
const LEAST = 3;
/** A script that is shorter than this to say, in seconds, is all but a hook itself, or is only being begun. */
const BRIEF = 15;

/** How many shots from the first are an opening of about so many seconds: one, and more only where that is over at once. */
function opening(shots: readonly Shot[], seconds: number): number {
  let many = 1;
  while (many < shots.length && runs(shots.slice(0, many)) < seconds / 2 && runs(shots.slice(0, many + 1)) <= seconds) many++; // prettier-ignore
  return many;
}
/** Where each of these parts begins among shots that take so long, so that each is as near as can be to its share of all of it. */
function shared(takes: readonly number[], parts: readonly number[]): readonly number[] {
  const sum = (all: readonly number[]) => all.reduce((so, one) => so + one, 0);
  const scale = sum(takes) / Math.max(1, sum(parts));
  /** The best way for the first so many parts to end before each shot: how far off it is, and where they begin. */
  let best: readonly ({ readonly off: number; readonly at: readonly number[] } | undefined)[] = takes.map(() => undefined); // prettier-ignore
  best = [{ off: 0, at: [] }, ...best];
  for (const part of parts)
    best = best.map((_, end) => {
      let found: { off: number; at: readonly number[] } | undefined;
      for (let from = 0; from < end; from++) {
        const before = best[from];
        if (!before) continue;
        const off = before.off + (sum(takes.slice(from, end)) - part * scale) ** 2;
        if (!found || off < found.off) found = { off, at: [...before.at, from] };
      }
      return found;
    });
  return best.at(-1)?.at ?? [];
}

/** How its shots could fill the plan. What is the hook or the close already stays that. Nothing where there is too little to fill it with. */
export function fitOf(project: Project): Fit | undefined {
  const { script = [], without = [] } = project;
  if (script.length < LEAST) return undefined;
  const outline = outlineOf(project);
  const end = (kind: Spared, shots: readonly Shot[]) => {
    const [is, planned] = [script.filter(({ part }) => part === kind).length, outline.find((one) => one.kind === kind)];
    const wanted = !!planned && !without.includes(kind);
    const many = is || (wanted ? opening(shots, planned.seconds) : 0);
    return { many, place: is || wanted ? [{ kind, name: planned?.name || KINDS[kind].name }] : [] };
  };
  // One is always left between the two.
  const close = end('close', script.slice(1).toReversed().slice(0, -1));
  const hook = end('hook', script.slice(0, Math.max(1, script.length - close.many - 1)));
  const body = script.slice(hook.many, script.length - close.many);
  const planned = outline.filter(({ kind }) => kind === 'chapter');
  const chapters = (planned.length ? planned : [{ name: '', seconds: 1 }]).map(({ name, seconds }, i) => ({ kind: 'chapter' as const, seconds, name: name || `Chapter ${i + 1}` })); // prettier-ignore
  const at = shared(body.map((shot) => runs([shot])), chapters.slice(0, body.length).map(({ seconds }) => seconds)); // prettier-ignore
  const last = script.length - close.many;
  const starts = [
    ...hook.place.map(() => 0),
    ...chapters.map((_, i) => (at[i] === undefined ? last : hook.many + at[i])),
    ...close.place.map(() => last),
  ];
  const places = [...hook.place, ...chapters.map(({ kind, name }) => ({ kind, name })), ...close.place];
  return places.map((place, i) => ({ ...place, from: starts[i]!, to: starts[i + 1] ?? script.length }));
}
/** Whether that is to be offered: where no shot says what it is for yet but the hook and the close, and nobody has said to leave it. */
export function isOffered(project: Project): boolean {
  const { script = [] } = project;
  if (isLetBe(project, 'plan') || runs(script) < BRIEF || script.some(({ chapter }) => chapter !== undefined)) return false; // prettier-ignore
  // One with nothing in it is still to be written.
  const fit = script.every(({ says, sees }) => says.trim() || sees.trim()) && fitOf(project);
  if (!fit) return false;
  const news = fit.some(({ kind, from, to }) => kind !== 'chapter' && to > from && script[from]!.part !== kind);
  return news || fit.filter(({ kind, from, to }) => kind === 'chapter' && to > from).length > 1;
}

/**
 * The same with a part beginning with another shot, or having none. Those before it end there, and those after it make way. A
 * chapter that is left with nothing is the last of them, as chapters are known by their number.
 */
export function begun(fit: Fit, i: number, at: number | undefined): Fit {
  const all = fit.at(-1)?.to ?? 0;
  if (!fit[i]) return fit;
  const starts = fit.map(({ from }) => from);
  const first = Math.max(0, Math.min(all - 1, i ? (at ?? 0) : 0));
  const moved = starts.map((from, k) => {
    // What it had goes to the one before it, or where there is none to the next.
    if (at === undefined) return i ? (k === i ? fit[i]!.to : from) : k === 1 ? 0 : from;
    return k < i ? Math.min(from, first) : k === i ? first : Math.max(from, Math.min(all, first + 1));
  });
  // The first of them always begins with the first shot, whatever it is.
  const places = fit.map((one, k) => ({ ...one, from: k ? moved[k]! : 0, to: moved[k + 1] ?? all }));
  const chapters = places.filter(({ kind }) => kind === 'chapter');
  const end = chapters.at(-1)?.to ?? 0;
  const held = chapters.filter(({ from, to }) => to > from);
  return places.map((one) => {
    if (one.kind !== 'chapter') return one;
    const { from, to } = held[chapters.indexOf(one)] ?? { from: end, to: end };
    return { ...one, from, to };
  });
}

/** With its shots in the parts of the plan as that has them. A chapter that had a name of its own keeps it. */
export function fitted(project: Project, fit: Fit): Project {
  const { script = [], without = [] } = project;
  // It was made of another script.
  if (!fit.length || fit.at(-1)!.to !== script.length || fit.some(({ from, to }, i) => to < from || from !== (fit[i - 1]?.to ?? 0))) return project; // prettier-ignore
  const first = fit.find(({ kind, from, to }) => kind === 'chapter' && to > from);
  const shots = script.map((shot, i) => {
    const { kind, from } = fit.find((one) => one.from <= i && i < one.to)!;
    if (kind !== 'chapter') return asPart(asChapter(shot, undefined), kind);
    const its = asPart(shot, undefined);
    return asChapter(its, i === from ? (its.chapter ?? (from === first!.from ? undefined : '')) : undefined);
  });
  const spared = without.filter((one) => !shots.some(({ part }) => part === one));
  const next = letBe(clean(withScript(project, shots), 'without', spared), 'plan');
  return keptInLine(project, titledAfter(project, next));
}
